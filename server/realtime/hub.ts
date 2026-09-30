import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'
import { WebSocketServer, type WebSocket } from 'ws'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { ClientMessage, LiveTable, OpName, ServerMessage } from '@/lib/realtime/protocol'
import { handlers, OpError, type OpContext } from './ops'

const HEARTBEAT_MS = 30_000
const MAX_PAYLOAD_BYTES = 256 * 1024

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
])

interface Session {
  userId: string
  isStaff: boolean
  supabase: SupabaseClient
}

interface Connection {
  ws: WebSocket
  alive: boolean
  session: Session | null
}

export interface ChangeEvent {
  table: string
  owner: string | null
}

function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Missing Supabase environment variables')
  return { url, key }
}

export class RealtimeHub {
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD_BYTES })
  private readonly connections = new Set<Connection>()
  private readonly heartbeat: NodeJS.Timeout
  /** True while the Postgres change feed is connected; ops then skip manual broadcasts. */
  feedActive = false

  constructor() {
    this.wss.on('connection', (ws) => this.onConnection(ws))
    this.heartbeat = setInterval(() => {
      for (const conn of this.connections) {
        if (!conn.alive) {
          conn.ws.terminate()
          continue
        }
        conn.alive = false
        conn.ws.ping()
      }
    }, HEARTBEAT_MS)
  }

  handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    this.wss.handleUpgrade(req, socket, head, (ws) => this.wss.emit('connection', ws, req))
  }

  /** Fan a database change out to every connection allowed to know about it. */
  broadcast({ table, owner }: ChangeEvent) {
    if (!LIVE_TABLES.has(table as LiveTable)) return
    const message: ServerMessage = { t: 'change', table: table as LiveTable }
    for (const conn of this.connections) {
      const s = conn.session
      if (!s) continue
      if (OWNED_TABLES.has(table as LiveTable) && !s.isStaff && s.userId !== owner) continue
      this.send(conn, message)
    }
  }

  close() {
    clearInterval(this.heartbeat)
    for (const conn of this.connections) conn.ws.close(1001, 'server shutting down')
    this.wss.close()
  }

  private onConnection(ws: WebSocket) {
    const conn: Connection = { ws, alive: true, session: null }
    this.connections.add(conn)

    ws.on('pong', () => {
      conn.alive = true
    })
    ws.on('close', () => this.connections.delete(conn))
    ws.on('error', () => ws.terminate())
    ws.on('message', (raw) => {
      let msg: ClientMessage
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage
      } catch {
        return ws.close(1003, 'invalid json')
      }
      if (msg.t === 'auth') void this.authenticate(conn, msg.token)
      else if (msg.t === 'req') void this.handleRequest(conn, msg.id, msg.op, msg.args)
    })
  }

  private async authenticate(conn: Connection, token: string) {
    try {
      const { url, key } = supabaseEnv()
      // Stateless client: the browser keeps refreshing its own token and re-sends it.
      const supabase = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      })
      const { data, error } = await supabase.auth.getUser(token)
      if (error || !data.user) throw new Error(error?.message ?? 'Sesi tidak valid.')

      const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle()
      conn.session = {
        userId: data.user.id,
        isStaff: profile?.role === 'admin' || profile?.role === 'committee',
        supabase,
      }
      this.send(conn, { t: 'ready', userId: data.user.id })
    } catch (err) {
      conn.session = null
      this.send(conn, { t: 'auth_error', message: err instanceof Error ? err.message : 'Autentikasi gagal.' })
    }
  }

  private async handleRequest(conn: Connection, id: number, op: OpName, args: unknown) {
    const session = conn.session
    if (!session) return this.send(conn, { t: 'res', id, ok: false, error: 'Belum terautentikasi.' })

    const handler = handlers[op] as ((ctx: OpContext, args: unknown) => Promise<unknown>) | undefined
    if (!handler) return this.send(conn, { t: 'res', id, ok: false, error: `Operasi tidak dikenal: ${op}` })

    const ctx: OpContext = {
      ...session,
      changed: (table, owner = null) => {
        if (!this.feedActive) this.broadcast({ table, owner })
      },
    }

    try {
      const data = await handler(ctx, args ?? undefined)
      this.send(conn, { t: 'res', id, ok: true, data })
    } catch (err) {
      if (!(err instanceof OpError)) console.error(`[ws] ${op} failed`, err)
      this.send(conn, {
        t: 'res',
        id,
        ok: false,
        error: err instanceof OpError ? err.message : 'Terjadi kesalahan di server.',
      })
    }
  }

  private send(conn: Connection, message: ServerMessage) {
    if (conn.ws.readyState === conn.ws.OPEN) conn.ws.send(JSON.stringify(message))
  }
}
