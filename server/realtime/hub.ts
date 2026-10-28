import type { ServerWebSocket } from 'bun'
import type { ClientMessage, LiveTable, OpName, ServerMessage } from '@/lib/realtime/protocol'
import { authenticateToken, type AuthSession } from '../auth'
import { handlers, OpError, type OpContext } from './ops'

/** Rows of these tables are private: only their owner and staff hear about changes. */
const OWNED_TABLES = new Set<LiveTable>([
  'profiles',
  'path_enrollments',
  'submissions',
  'certificates',
  'session_attendances',
  'session_attendance_tokens',
])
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
  'session_attendances',
  'session_attendance_tokens',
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
  /** Authenticated sockets per user; a user is online while this is above zero. */
  private readonly online = new Map<string, number>()
  /** True while the Postgres change feed is live; ops then skip manual broadcasts. */
  feedActive = false

  open(ws: Socket) {
    this.sockets.add(ws)
  }

  close(ws: Socket) {
    this.sockets.delete(ws)
    if (ws.data.session) this.setOffline(ws.data.session.userId)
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
    // Token refreshes re-authenticate the same socket; only count it once per user.
    const previous = ws.data.session?.userId ?? null
    try {
      const session = await authenticateToken(token)
      // The socket may have closed while the token was being verified.
      if (!this.sockets.has(ws)) return
      ws.data.session = session
      await this.refreshTeam(ws)
      if (previous !== session.userId) {
        if (previous) this.setOffline(previous)
        this.setOnline(session.userId)
      }
      this.send(ws, { t: 'ready', userId: session.userId })
      this.send(ws, { t: 'presence_sync', userIds: [...this.online.keys()] })
    } catch (err) {
      ws.data.session = null
      ws.data.teamId = null
      if (previous) this.setOffline(previous)
      this.send(ws, { t: 'auth_error', message: err instanceof Error ? err.message : 'Autentikasi gagal.' })
    }
  }

  private setOnline(userId: string) {
    const count = (this.online.get(userId) ?? 0) + 1
    this.online.set(userId, count)
    if (count === 1) this.broadcastPresence(userId, true)
  }

  private setOffline(userId: string) {
    const count = (this.online.get(userId) ?? 0) - 1
    if (count > 0) return void this.online.set(userId, count)
    this.online.delete(userId)
    this.broadcastPresence(userId, false)
  }

  /** Every signed-in participant may see who is online; only user ids are shared. */
  private broadcastPresence(userId: string, online: boolean) {
    const message = JSON.stringify({ t: 'presence', userId, online } satisfies ServerMessage)
    for (const ws of this.sockets) {
      if (ws.data.session && ws.readyState === 1) ws.send(message)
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
