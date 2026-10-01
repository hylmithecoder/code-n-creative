import fs from 'node:fs'
import pg from 'pg'
import type { ChangeEvent } from './hub'

const CHANNEL = 'camp_changes'
const MAX_BACKOFF_MS = 30_000

/**
 * Parses a Postgres URL, tolerating unescaped `@`/`:` in the password
 * (the host always follows the *last* `@`).
 */
export function parseDatabaseUrl(raw: string): pg.ClientConfig {
  const match = /^postgres(?:ql)?:\/\/([^:]+):(.*)@([^@/]+?)(?::(\d+))?\/([^?]+)/.exec(raw.trim())
  if (!match) throw new Error('SUPABASE_DB_URL tidak valid')
  const [, user, password, host, port, database] = match
  const decode = (s: string) => {
    try {
      return decodeURIComponent(s)
    } catch {
      return s
    }
  }
  return { user: decode(user), password: decode(password), host, port: Number(port ?? 5432), database }
}

function sslConfig(): pg.ClientConfig['ssl'] {
  const caPath = process.env.SUPABASE_DB_CA_CERT
  if (caPath) return { ca: fs.readFileSync(caPath, 'utf8') }
  // Encrypted, but without CA verification. Set SUPABASE_DB_CA_CERT to the
  // Supabase root certificate (Project Settings → Database → SSL) to verify.
  return { rejectUnauthorized: false }
}

/**
 * Keeps a LISTEN connection open and forwards every notification.
 * Must use a direct or *session* pooler connection (transaction pooling drops LISTEN).
 */
export function startChangeFeed(onChange: (event: ChangeEvent) => void, onStatus: (active: boolean) => void) {
  const url = process.env.SUPABASE_DB_URL
  if (!url) {
    console.warn('[realtime] SUPABASE_DB_URL kosong: hanya perubahan lewat WebSocket yang tersiar.')
    onStatus(false)
    return () => {}
  }

  const config = { ...parseDatabaseUrl(url), ssl: sslConfig(), keepAlive: true }
  let client: pg.Client | null = null
  let stopped = false
  let backoff = 1_000
  let retryTimer: NodeJS.Timeout | null = null

  const scheduleReconnect = () => {
    onStatus(false)
    if (stopped || retryTimer) return
    retryTimer = setTimeout(() => {
      retryTimer = null
      void connect()
    }, backoff)
    backoff = Math.min(backoff * 2, MAX_BACKOFF_MS)
  }

  const connect = async () => {
    const next = new pg.Client(config)
    client = next
    next.on('error', (err) => {
      console.error('[realtime] change feed error:', err.message)
      next.end().catch(() => {})
    })
    next.on('end', () => {
      if (client === next) scheduleReconnect()
    })
    next.on('notification', (msg) => {
      if (msg.channel !== CHANNEL || !msg.payload) return
      try {
        const payload = JSON.parse(msg.payload) as { table: string; owner: string | null; team?: string | null }
        onChange({ table: payload.table, owner: payload.owner, team: payload.team ?? null })
      } catch {
        // ignore malformed payloads
      }
    })

    try {
      await next.connect()
      await next.query(`LISTEN ${CHANNEL}`)
      backoff = 1_000

      // Without the triggers nothing is ever notified; report the feed as inactive so
      // WebSocket mutations keep broadcasting on their own.
      const { rows } = await next.query<{ n: number }>(
        "select count(*)::int as n from pg_trigger where tgname = 'notify_camp_change'"
      )
      const hasTriggers = rows[0]?.n > 0
      onStatus(hasTriggers)
      console.log(
        hasTriggers
          ? '[realtime] change feed connected'
          : '[realtime] change feed connected, but trigger notify_camp_change is missing — run supabase/migrations/20261001000000_realtime_notify.sql'
      )
    } catch (err) {
      console.error('[realtime] change feed connect failed:', err instanceof Error ? err.message : err)
      next.end().catch(() => {})
      if (client === next) scheduleReconnect()
    }
  }

  void connect()

  return () => {
    stopped = true
    if (retryTimer) clearTimeout(retryTimer)
    client?.end().catch(() => {})
  }
}
