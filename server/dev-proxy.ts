// Development only: runs `next dev` on an internal port and forwards HTTP and
// HMR WebSocket traffic to it, so the app, /ws and /api share one public port.

import type { ServerWebSocket } from 'bun'

export interface ProxySocketData {
  kind: 'proxy'
  target: string
  headers: Record<string, string>
  upstream: WebSocket | null
  queue: (string | Buffer)[]
}

type Socket = ServerWebSocket<ProxySocketData>

const HOP_BY_HOP = ['connection', 'keep-alive', 'upgrade', 'transfer-encoding', 'accept-encoding']

export async function startNextDev(port: number) {
  const child = Bun.spawn(['node_modules/.bin/next', 'dev', '--port', String(port)], {
    stdout: 'inherit',
    stderr: 'inherit',
    env: { ...process.env, PORT: String(port) },
  })

  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `next dev berhenti (kode ${child.exitCode}). Next hanya mengizinkan satu dev server per folder — ` +
          'cek apakah `bun run dev` lain masih berjalan.'
      )
    }
    try {
      await fetch(`http://127.0.0.1:${port}/`, { method: 'HEAD' })
      return child
    } catch {
      await Bun.sleep(300)
    }
  }
  child.kill()
  throw new Error('next dev did not start within 60s')
}

export function createDevProxy(nextPort: number) {
  const origin = `http://127.0.0.1:${nextPort}`

  function forwardHeaders(req: Request) {
    const headers = new Headers(req.headers)
    // Ask for an uncompressed body so we can stream it back untouched.
    for (const h of HOP_BY_HOP) headers.delete(h)
    return headers
  }

  async function http(req: Request, url: URL): Promise<Response> {
    const upstream = await fetch(`${origin}${url.pathname}${url.search}`, {
      method: req.method,
      headers: forwardHeaders(req),
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : req.body,
      redirect: 'manual',
    })
    const headers = new Headers(upstream.headers)
    headers.delete('content-encoding')
    headers.delete('content-length')
    return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers })
  }

  function upgradeData(req: Request, url: URL): ProxySocketData {
    const headers: Record<string, string> = {}
    for (const name of ['origin', 'cookie', 'user-agent']) {
      const value = req.headers.get(name)
      if (value) headers[name] = value
    }
    return {
      kind: 'proxy',
      target: `ws://127.0.0.1:${nextPort}${url.pathname}${url.search}`,
      headers,
      upstream: null,
      queue: [],
    }
  }

  const websocket = {
    open(ws: Socket) {
      // Bun's WebSocket client accepts custom headers (not part of the web standard).
      const upstream = new WebSocket(ws.data.target, { headers: ws.data.headers } as unknown as string[])
      ws.data.upstream = upstream
      upstream.binaryType = 'arraybuffer'
      upstream.onopen = () => {
        for (const msg of ws.data.queue.splice(0)) upstream.send(msg)
      }
      upstream.onmessage = (event) => {
        ws.send(typeof event.data === 'string' ? event.data : new Uint8Array(event.data as ArrayBuffer))
      }
      upstream.onclose = () => ws.close()
      upstream.onerror = () => ws.close()
    },
    message(ws: Socket, msg: string | Buffer) {
      const upstream = ws.data.upstream
      if (upstream?.readyState === WebSocket.OPEN) upstream.send(msg)
      else ws.data.queue.push(msg)
    },
    close(ws: Socket) {
      ws.data.upstream?.close()
    },
  }

  return { http, upgradeData, websocket }
}
