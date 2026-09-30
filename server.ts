// Custom Next.js server: serves the app and a WebSocket API on the same port.
// Next.js route handlers cannot hold WebSocket connections, so realtime lives here.

import { EventEmitter } from 'node:events'
import { createServer, type Server } from 'node:http'
import next from 'next'
import { WS_PATH } from '@/lib/realtime/protocol'
import { RealtimeHub } from './server/realtime/hub'
import { startChangeFeed } from './server/realtime/change-feed'

const port = parseInt(process.env.PORT || '3000', 10)
// Listen on all interfaces like `next dev`; override with HOST.
const host = process.env.HOST
const dev = process.env.NODE_ENV !== 'production'

// Next.js attaches its own `upgrade` listener (dev HMR) to `httpServer`. Handing it
// a stand-in emitter lets us route upgrades ourselves: `/ws` → our hub, the rest → Next.
const nextUpgrades = new EventEmitter()
const app = next({ dev, hostname: 'localhost', port, httpServer: nextUpgrades as unknown as Server })
const handle = app.getRequestHandler()

app.prepare().then(() => {
  const hub = new RealtimeHub()
  const stopFeed = startChangeFeed(
    (event) => hub.broadcast(event),
    (active) => {
      hub.feedActive = active
    }
  )

  const server = createServer((req, res) => {
    void handle(req, res)
  })

  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname
    if (pathname === WS_PATH) hub.handleUpgrade(req, socket, head)
    else nextUpgrades.emit('upgrade', req, socket, head)
  })

  server.listen(port, host, () => {
    console.log(`> Ready on http://localhost:${port} (${dev ? 'development' : 'production'}), WebSocket at ${WS_PATH}`)
  })

  const shutdown = () => {
    stopFeed()
    hub.close()
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 5_000).unref()
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
})
