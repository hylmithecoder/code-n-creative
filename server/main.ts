// TRPL Coding Camp server (Bun).
//
//   bun server/main.ts --dev   → next dev behind a proxy + WebSocket + API
//   bun server/main.ts         → serve the static export in ./out + WebSocket + API
//   ./dist/codencreatif        → same, with ./out embedded (see scripts/build-binary.ts)

import type { ServerWebSocket } from 'bun'
import { TERMINAL_WS_PATH, WS_PATH } from '@/lib/realtime/protocol'
import { RealtimeHub, type RealtimeSocketData } from './realtime/hub'
import { startChangeFeed } from './realtime/change-feed'
import { createStaticHandler, SECURITY_HEADERS, type AssetMap } from './static'
import { createDevProxy, startNextDev, type ProxySocketData } from './dev-proxy'
import { handleImport } from './http/import'
import { handleUpload } from './http/upload'
import { findFreePort, listenWithFallback } from './ports'
import { handleMcp } from './mcp'
import { handleOAuth, isLoopback } from './oauth'
import { sandbox } from './sandbox/manager'
import { terminalSocket, terminalSocketData, type TerminalSocketData } from './sandbox/terminal'

type SocketData = RealtimeSocketData | ProxySocketData | TerminalSocketData

export interface StartOptions {
  dev: boolean
  /** Embedded static export (compiled binary). Falls back to ./out on disk. */
  assets?: AssetMap
}

const MAX_BODY_BYTES = 6 * 1024 * 1024

function isRealtime(ws: ServerWebSocket<SocketData>): ws is ServerWebSocket<RealtimeSocketData> {
  return ws.data.kind === 'realtime'
}

function isTerminal(ws: ServerWebSocket<SocketData>): ws is ServerWebSocket<TerminalSocketData> {
  return ws.data.kind === 'terminal'
}

export async function start({ dev, assets }: StartOptions) {
  const preferredPort = Number(process.env.PORT || 3000)
  const hostname = process.env.HOST || '0.0.0.0'

  // Dev only: set once `next dev` is up (it starts after we know our own port).
  let proxy: ReturnType<typeof createDevProxy> | null = null
  const serveStatic = dev ? null : createStaticHandler(assets ? { assets } : { dir: 'out' })

  const hub = new RealtimeHub()
  const stopFeed = startChangeFeed(
    (event) => hub.broadcast(event),
    (active) => {
      hub.feedActive = active
    }
  )

  const server = listenWithFallback(preferredPort, (port) => Bun.serve<SocketData>({
    port,
    hostname,
    maxRequestBodySize: MAX_BODY_BYTES,
    // next dev can take a while to compile a route on first hit.
    idleTimeout: dev ? 255 : 30,

    async fetch(req, srv) {
      const url = new URL(req.url)
      const viaLocalProxy = isLoopback(srv.requestIP(req)?.address)
      if (url.pathname === '/mcp') return handleMcp(req, hub, viaLocalProxy)
      const oauth = await handleOAuth(req, url, viaLocalProxy)
      if (oauth) return oauth

      if (url.pathname === WS_PATH) {
        const ok = srv.upgrade(req, { data: { kind: 'realtime', session: null, teamId: null } })
        return ok ? undefined : new Response('Expected WebSocket', { status: 426 })
      }
      if (url.pathname === TERMINAL_WS_PATH) {
        const ok = srv.upgrade(req, { data: terminalSocketData() })
        return ok ? undefined : new Response('Expected WebSocket', { status: 426 })
      }
      if (url.pathname === '/api/import' && req.method === 'POST') return handleImport(req)
      if (url.pathname === '/api/upload' && req.method === 'POST') return handleUpload(req)
      if (url.pathname === '/health' || url.pathname === '/healthz') return new Response('ok', { headers: SECURITY_HEADERS })

      if (dev && !proxy) {
        return new Response('Menyiapkan next dev…', { status: 503, headers: { 'Retry-After': '2' } })
      }
      if (proxy) {
        if (req.headers.get('upgrade')?.toLowerCase() === 'websocket') {
          return srv.upgrade(req, { data: proxy.upgradeData(req, url) })
            ? undefined
            : new Response('Upgrade failed', { status: 400 })
        }
        return proxy.http(req, url)
      }
      return serveStatic!(req, url)
    },

    websocket: {
      maxPayloadLength: 256 * 1024,
      idleTimeout: 120,
      sendPings: true,
      open(ws) {
        if (isRealtime(ws)) hub.open(ws)
        else if (isTerminal(ws)) terminalSocket.open(ws)
        else proxy?.websocket.open(ws as ServerWebSocket<ProxySocketData>)
      },
      message(ws, msg) {
        if (isRealtime(ws)) hub.message(ws, msg)
        else if (isTerminal(ws)) terminalSocket.message(ws, msg)
        else proxy?.websocket.message(ws as ServerWebSocket<ProxySocketData>, msg)
      },
      close(ws) {
        if (isRealtime(ws)) hub.close(ws)
        else if (isTerminal(ws)) terminalSocket.close(ws)
        else proxy?.websocket.close(ws as ServerWebSocket<ProxySocketData>)
      },
    },

    error(err) {
      console.error('[server]', err)
      return new Response('Internal Server Error', { status: 500, headers: SECURITY_HEADERS })
    },
  }))

  let nextDev: Awaited<ReturnType<typeof startNextDev>> | null = null
  if (dev) {
    const nextPort = findFreePort(Number(server.port) + 1)
    nextDev = await startNextDev(nextPort)
    proxy = createDevProxy(nextPort)
  }

  console.log(
    `> TRPL Coding Camp on http://localhost:${server.port} (${dev ? 'development' : 'production'}), WebSocket at ${WS_PATH}`
  )

  // Build the VM image / start MySQL in the background so the first "Jalankan" is fast.
  if (sandbox.enabled) sandbox.prepare().catch((err) => console.warn(`[sandbox] belum aktif: ${err instanceof Error ? err.message : err}`))

  const shutdown = () => {
    stopFeed()
    hub.shutdown()
    sandbox.shutdown()
    nextDev?.kill()
    void server.stop()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

if (import.meta.main) {
  start({ dev: process.argv.includes('--dev') }).catch((err) => {
    console.error(`\n✗ ${err instanceof Error ? err.message : err}`)
    process.exit(1)
  })
}
