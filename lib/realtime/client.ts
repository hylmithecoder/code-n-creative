'use client'

import { createClient } from '@/lib/supabase/client'
import {
  WS_PATH,
  type ClientMessage,
  type LiveTable,
  type OpArgs,
  type OpName,
  type OpResult,
  type ServerMessage,
} from '@/lib/realtime/protocol'

export type RealtimeStatus = 'idle' | 'connecting' | 'live' | 'offline'

type Pending = { resolve: (data: unknown) => void; reject: (err: Error) => void }
type ChangeListener = (table: LiveTable) => void

const NOBODY_ONLINE: ReadonlySet<string> = new Set()

const MAX_BACKOFF_MS = 10_000
const REQUEST_TIMEOUT_MS = 20_000

class RealtimeClient {
  private ws: WebSocket | null = null
  private status: RealtimeStatus = 'idle'
  private token: string | null = null
  private nextId = 1
  private backoff = 500
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private readonly pending = new Map<number, Pending>()
  private readonly changeListeners = new Set<ChangeListener>()
  private readonly reconnectListeners = new Set<() => void>()
  private readonly statusListeners = new Set<(s: RealtimeStatus) => void>()
  private readonly presenceListeners = new Set<() => void>()
  /** Replaced (never mutated) on every change so React can compare snapshots. */
  private online: ReadonlySet<string> = NOBODY_ONLINE
  private readyWaiters: { resolve: () => void; reject: (err: Error) => void }[] = []
  private hasBeenLive = false
  private started = false
  /** Becomes true once Supabase reported the initial session (or its absence). */
  private authKnown = false

  /** Wires the client to Supabase auth. Safe to call repeatedly. */
  start() {
    if (this.started || typeof window === 'undefined') return
    this.started = true
    createClient().auth.onAuthStateChange((_event, session) => {
      const token = session?.access_token ?? null
      const firstReport = !this.authKnown
      this.authKnown = true
      if (token === this.token && !firstReport) return
      this.token = token
      if (!token) return this.disconnect()
      // Re-authenticate an open socket (token refresh) or open a new one.
      if (this.ws?.readyState === WebSocket.OPEN) this.sendRaw({ t: 'auth', token })
      else this.connect()
    })
  }

  getStatus() {
    return this.status
  }

  /** Current Supabase access token, for sockets that authenticate separately (terminal). */
  getToken() {
    return this.token
  }

  onStatus(listener: (s: RealtimeStatus) => void) {
    this.statusListeners.add(listener)
    return () => void this.statusListeners.delete(listener)
  }

  onChange(listener: ChangeListener) {
    this.changeListeners.add(listener)
    return () => void this.changeListeners.delete(listener)
  }

  /** User ids with an open realtime connection; empty while we are offline. */
  getOnline() {
    return this.online
  }

  onPresence(listener: () => void) {
    this.presenceListeners.add(listener)
    return () => void this.presenceListeners.delete(listener)
  }

  /** Fires after the socket comes back from a disconnect (data may be stale). */
  onReconnect(listener: () => void) {
    this.reconnectListeners.add(listener)
    return () => void this.reconnectListeners.delete(listener)
  }

  async request<K extends OpName>(op: K, ...rest: OpArgs<K> extends void ? [] : [OpArgs<K>]): Promise<OpResult<K>> {
    this.start()
    await this.whenReady()
    const id = this.nextId++
    return new Promise<OpResult<K>>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error('Server tidak merespons. Coba lagi.'))
      }, REQUEST_TIMEOUT_MS)
      this.pending.set(id, {
        resolve: (data) => {
          clearTimeout(timer)
          resolve(data as OpResult<K>)
        },
        reject: (err) => {
          clearTimeout(timer)
          reject(err)
        },
      })
      this.sendRaw({ t: 'req', id, op, args: rest[0] })
    })
  }

  private whenReady() {
    if (this.status === 'live') return Promise.resolve()
    if (this.authKnown && !this.token) return Promise.reject(new Error('Belum login.'))
    if (this.authKnown && !this.ws) this.connect()
    return new Promise<void>((resolve, reject) => this.readyWaiters.push({ resolve, reject }))
  }

  private setStatus(status: RealtimeStatus) {
    this.status = status
    // Presence is only known while connected; the next `presence_sync` restores it.
    if (status !== 'live') this.setOnline(NOBODY_ONLINE)
    this.statusListeners.forEach((l) => l(status))
  }

  private connect() {
    if (!this.token || typeof window === 'undefined') return
    if (this.retryTimer) {
      clearTimeout(this.retryTimer)
      this.retryTimer = null
    }
    this.ws?.close()

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const ws = new WebSocket(`${protocol}//${window.location.host}${WS_PATH}`)
    this.ws = ws
    this.setStatus('connecting')

    ws.onopen = () => {
      if (this.token) this.sendRaw({ t: 'auth', token: this.token })
    }
    ws.onmessage = (event) => this.onMessage(JSON.parse(String(event.data)) as ServerMessage)
    ws.onclose = () => {
      if (this.ws !== ws) return
      this.ws = null
      this.failPending(new Error('Koneksi realtime terputus.'))
      if (!this.token) return this.setStatus('idle')
      this.setStatus('offline')
      this.retryTimer = setTimeout(() => this.connect(), this.backoff)
      this.backoff = Math.min(this.backoff * 2, MAX_BACKOFF_MS)
    }
  }

  private disconnect() {
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.retryTimer = null
    const ws = this.ws
    this.ws = null
    ws?.close()
    this.failPending(new Error('Sesi berakhir.'))
    this.readyWaiters.splice(0).forEach((w) => w.reject(new Error('Belum login.')))
    this.hasBeenLive = false
    this.setStatus('idle')
  }

  private onMessage(msg: ServerMessage) {
    switch (msg.t) {
      case 'ready': {
        const wasReconnect = this.hasBeenLive && this.status !== 'live'
        this.backoff = 500
        this.hasBeenLive = true
        this.setStatus('live')
        this.readyWaiters.splice(0).forEach((w) => w.resolve())
        if (wasReconnect) this.reconnectListeners.forEach((l) => l())
        break
      }
      case 'auth_error':
        this.readyWaiters.splice(0).forEach((w) => w.reject(new Error(msg.message)))
        this.setStatus('offline')
        break
      case 'res': {
        const p = this.pending.get(msg.id)
        if (!p) return
        this.pending.delete(msg.id)
        if (msg.ok) p.resolve(msg.data)
        else p.reject(new Error(msg.error))
        break
      }
      case 'change':
        this.changeListeners.forEach((l) => l(msg.table))
        break
      case 'presence_sync':
        this.setOnline(new Set(msg.userIds))
        break
      case 'presence': {
        if (this.online.has(msg.userId) === msg.online) break
        const next = new Set(this.online)
        if (msg.online) next.add(msg.userId)
        else next.delete(msg.userId)
        this.setOnline(next)
        break
      }
    }
  }

  private setOnline(online: ReadonlySet<string>) {
    if (online === this.online) return
    this.online = online
    this.presenceListeners.forEach((l) => l())
  }

  private failPending(err: Error) {
    this.pending.forEach((p) => p.reject(err))
    this.pending.clear()
  }

  private sendRaw(msg: ClientMessage) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg))
  }
}

export const realtime = new RealtimeClient()
