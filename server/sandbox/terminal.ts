// WebSocket ↔ PTY bridge for the sandbox VM terminal. The first text frame must
// authenticate; afterwards binary frames are keystrokes / terminal output and text
// frames carry resize requests.

import type { ServerWebSocket, Subprocess } from 'bun'
import type { TerminalClientMessage, TerminalServerMessage } from '@/lib/realtime/protocol'
import { authenticateToken } from '../auth'
import { sandbox, SandboxError } from './manager'

export interface TerminalSocketData {
  kind: 'terminal'
  state: 'new' | 'starting' | 'open' | 'closed'
  proc: Subprocess | null
  terminal: Bun.Terminal | null
  release: (() => void) | null
  touch: (() => void) | null
  authTimer: ReturnType<typeof setTimeout> | null
}

type Socket = ServerWebSocket<TerminalSocketData>

export function terminalSocketData(): TerminalSocketData {
  return { kind: 'terminal', state: 'new', proc: null, terminal: null, release: null, touch: null, authTimer: null }
}

const MODES = new Set(['shell', 'mysql', 'php'])
const clamp = (n: unknown, min: number, max: number, fallback: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback)

function send(ws: Socket, message: TerminalServerMessage) {
  if (ws.readyState === 1) ws.send(JSON.stringify(message))
}

export const terminalSocket = {
  open(ws: Socket) {
    ws.data.authTimer = setTimeout(() => ws.close(4001, 'auth timeout'), 10_000)
  },

  message(ws: Socket, raw: string | Buffer) {
    const d = ws.data
    if (typeof raw !== 'string') {
      if (d.state === 'open') { d.terminal?.write(raw); d.touch?.() }
      return
    }
    let msg: TerminalClientMessage
    try { msg = JSON.parse(raw) } catch { return ws.close(1003, 'invalid json') }
    if (msg.t === 'resize' && d.state === 'open') {
      d.terminal?.resize(clamp(msg.cols, 10, 400, 80), clamp(msg.rows, 4, 200, 24))
      // The PTY is not the docker client's controlling terminal, so tell it to re-read the size.
      d.proc?.kill('SIGWINCH')
    } else if (msg.t === 'auth' && d.state === 'new') void start(ws, msg)
  },

  close(ws: Socket) {
    const d = ws.data
    d.state = 'closed'
    if (d.authTimer) clearTimeout(d.authTimer)
    d.proc?.kill()
    d.release?.()
    d.release = null
  },
}

async function start(ws: Socket, msg: Extract<TerminalClientMessage, { t: 'auth' }>) {
  const d = ws.data
  d.state = 'starting'
  try {
    if (!MODES.has(msg.mode)) throw new SandboxError('Mode terminal tidak dikenal.')
    const session = await authenticateToken(String(msg.token))
    const { command, touch, release } = await sandbox.terminalCommand(session.userId, msg.mode)
    // The browser may have gone away while the VM was starting.
    if ((d.state as TerminalSocketData['state']) === 'closed') return release()
    d.release = release
    d.touch = touch
    const terminal = new Bun.Terminal({
      cols: clamp(msg.cols, 10, 400, 80),
      rows: clamp(msg.rows, 4, 200, 24),
      data(_t, bytes) { if (ws.readyState === 1) ws.sendBinary(bytes) },
    })
    d.terminal = terminal
    d.proc = Bun.spawn(command, { terminal })
    d.state = 'open'
    if (d.authTimer) clearTimeout(d.authTimer)
    send(ws, { t: 'ready' })
    void d.proc.exited.then((code) => {
      terminal.close()
      release()
      d.release = null
      send(ws, { t: 'exit', code })
      if (ws.readyState === 1) ws.close(1000, 'exited')
    })
  } catch (err) {
    send(ws, { t: 'error', message: err instanceof SandboxError ? err.message : 'Terminal gagal dibuka. Coba login ulang.' })
    if (!(err instanceof SandboxError)) console.error('[terminal]', err)
    ws.close(1011, 'failed')
  }
}
