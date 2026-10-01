import type { ServerWebSocket } from 'bun'
import type { ClientMessage, LiveTable, OpName, ServerMessage } from '@/lib/realtime/protocol'
import { authenticateToken, type AuthSession } from '../auth'
import { handlers, OpError, type OpContext } from './ops'

/** Rows of these tables are private: only their owner and staff hear about changes. */
const OWNED_TABLES = new Set<LiveTable>(['profiles', 'path_enrollments', 'submissions', 'certificates'])
const LIVE_TABLES = new Set<LiveTable>([
  'profiles',
  'learning_paths',
  'path_enrollments',
  'teams',
  'team_members',
  'camp_sessions',
  'exercises',
  'quiz_questions',
  'submissions',
  'certificates',
  'team_messages',
  'team_join_requests',
  'session_readings',
])

export interface RealtimeSocketData {
  kind: 'realtime'
  session: AuthSession | null
  /** The user's current team, used to route `team_progress` events. */
  teamId: string | null
}

type Socket = ServerWebSocket<RealtimeSocketData>

export interface ChangeEvent {
  table: string
  owner: string | null
  /** For submissions: the owner's team (from the change feed). */
  team?: string | null
}

export class RealtimeHub {
  private readonly sockets = new Set<Socket>()
  /** True while the Postgres change feed is live; ops then skip manual broadcasts. */
  feedActive = false

  open(ws: Socket) {
    this.sockets.add(ws)
  }

  close(ws: Socket) {
    this.sockets.delete(ws)
  }

  message(ws: Socket, raw: string | Buffer) {
    let msg: ClientMessage
    try {
      msg = JSON.parse(String(raw)) as ClientMessage
    } catch {
      return ws.close(1003, 'invalid json')
    }
    if (msg.t === 'auth') void this.authenticate(ws, msg.token)
    else if (msg.t === 'req') void this.handleRequest(ws, msg.id, msg.op, msg.args)
  }

  /** Fan a database change out to every connection allowed to know about it. */
  broadcast({ table, owner, team }: ChangeEvent) {
    if (!LIVE_TABLES.has(table as LiveTable)) return
    const message = JSON.stringify({ t: 'change', table: table as LiveTable } satisfies ServerMessage)
    for (const ws of this.sockets) {
      const s = ws.data.session
      if (!s) continue
      if (table === 'team_members' && s.userId === owner) void this.refreshTeam(ws)
      if (OWNED_TABLES.has(table as LiveTable) && !s.isStaff && s.userId !== owner) continue
      ws.send(message)
    }

    // Teammates only learn that progress changed, never the submission itself.
    if (table === 'submissions' && owner) {
      const teamId = team ?? this.teamOf(owner)
      if (!teamId) return
      const progress = JSON.stringify({ t: 'change', table: 'team_progress' } satisfies ServerMessage)
      for (const ws of this.sockets) {
        if (ws.data.session && ws.data.teamId === teamId) ws.send(progress)
      }
    }
  }

  /** Team of a connected user (fallback when the event carries no team). */
  private teamOf(userId: string) {
    for (const ws of this.sockets) if (ws.data.session?.userId === userId && ws.data.teamId) return ws.data.teamId
    return null
  }

  private async refreshTeam(ws: Socket) {
    const s = ws.data.session
    if (!s) return
    const { data } = await s.supabase.from('team_members').select('team_id').eq('user_id', s.userId).maybeSingle()
    ws.data.teamId = (data?.team_id as string | undefined) ?? null
  }

  shutdown() {
    for (const ws of this.sockets) ws.close(1001, 'server shutting down')
  }

  private async authenticate(ws: Socket, token: string) {
    try {
      ws.data.session = await authenticateToken(token)
      await this.refreshTeam(ws)
      this.send(ws, { t: 'ready', userId: ws.data.session.userId })
    } catch (err) {
      ws.data.session = null
      ws.data.teamId = null
      this.send(ws, { t: 'auth_error', message: err instanceof Error ? err.message : 'Autentikasi gagal.' })
    }
  }

  private async handleRequest(ws: Socket, id: number, op: OpName, args: unknown) {
    const session = ws.data.session
    if (!session) return this.send(ws, { t: 'res', id, ok: false, error: 'Belum terautentikasi.' })

    const handler = (Object.hasOwn(handlers, op) ? handlers[op] : undefined) as
      | ((ctx: OpContext, args: unknown) => Promise<unknown>)
      | undefined
    if (!handler) return this.send(ws, { t: 'res', id, ok: false, error: `Operasi tidak dikenal: ${op}` })

    const ctx: OpContext = {
      ...session,
      changed: (table, owner = null) => {
        if (!this.feedActive) this.broadcast({ table, owner })
      },
    }

    try {
      const data = await handler(ctx, args ?? undefined)
      this.send(ws, { t: 'res', id, ok: true, data })
    } catch (err) {
      if (!(err instanceof OpError)) console.error(`[ws] ${op} failed`, err)
      this.send(ws, {
        t: 'res',
        id,
        ok: false,
        error: err instanceof OpError || /^(content\.|coding\.|mcp\.)/.test(op) ? (err instanceof Error ? err.message : 'Permintaan gagal.') : 'Terjadi kesalahan di server.',
      })
    }
  }

  private send(ws: Socket, message: ServerMessage) {
    if (ws.readyState === 1) ws.send(JSON.stringify(message))
  }
}
