'use client'
import { useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { realtime } from '@/lib/realtime/client'
import { TERMINAL_WS_PATH, type TerminalClientMessage, type TerminalServerMessage } from '@/lib/realtime/protocol'
import type { TerminalMode } from '@/lib/learning'
import styles from './learning.module.css'

/** Interactive terminal into the user's sandbox VM. Remount (change `key`) to reconnect. */
export default function SandboxTerminal({ mode, onStatus }: { mode: TerminalMode; onStatus?: Status }) {
  const host = useRef<HTMLDivElement>(null)
  const status = useRef(onStatus)
  const [error, setError] = useState('')
  useEffect(() => { status.current = onStatus }, [onStatus])
  useEffect(() => {
    const el = host.current
    if (!el) return
    // xterm measures cells with the font string itself, so a CSS var() would be measured with a
    // fallback font and drawn with another (wide gaps). Resolve next/font's real family and wait
    // for it to load before opening the terminal.
    const font = `${getComputedStyle(document.documentElement).getPropertyValue('--font-jetbrains-mono').trim() || '"JetBrains Mono"'}, monospace`
    let disposed = false
    let cleanup = () => {}
    document.fonts.load(`13px ${font}`).catch(() => []).then(() => { if (!disposed) cleanup = openTerminal(el, font, mode, status, setError) })
    return () => { disposed = true; cleanup() }
  }, [mode])
  return <div className={styles.stack}>
    {error && <p role="alert" className={styles.muted}>{error}</p>}
    <div ref={host} className={styles.terminal} aria-label={`Terminal ${mode}`} />
  </div>
}

type Status = (status: 'connecting' | 'open' | 'closed') => void

const TERMINAL_DARK = { background: '#0e0d18', foreground: '#edebf7', cursor: '#7cc7ee', selectionBackground: '#383359' }
const TERMINAL_LIGHT = { background: '#f2f0fa', foreground: '#17152b', cursor: '#0e74a8', selectionBackground: '#d3cce8' }

function openTerminal(el: HTMLDivElement, font: string, mode: TerminalMode, status: { current?: Status }, setError: (message: string) => void) {
  const mq = window.matchMedia('(prefers-color-scheme: light)')
  const term = new Terminal({ cursorBlink: true, fontSize: 13, lineHeight: 1.15, letterSpacing: 0, fontFamily: font, theme: mq.matches ? TERMINAL_LIGHT : TERMINAL_DARK })
  const onThemeChange = (e: MediaQueryListEvent) => { term.options.theme = e.matches ? TERMINAL_LIGHT : TERMINAL_DARK }
  mq.addEventListener('change', onThemeChange)
  const fit = new FitAddon()
  term.loadAddon(fit)
  term.open(el)
  fit.fit()
  term.writeln('\x1b[2mMenyalakan VM…\x1b[0m')
  status.current?.('connecting')
  const token = realtime.getToken()
  if (!token) { term.writeln('Belum login.'); return () => term.dispose() }
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}${TERMINAL_WS_PATH}`)
  ws.binaryType = 'arraybuffer'
  const send = (m: TerminalClientMessage) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)) }
  const encoder = new TextEncoder()
  ws.onopen = () => send({ t: 'auth', token, mode, cols: term.cols, rows: term.rows })
  ws.onmessage = (e) => {
    if (e.data instanceof ArrayBuffer) return term.write(new Uint8Array(e.data))
    const m = JSON.parse(String(e.data)) as TerminalServerMessage
    if (m.t === 'ready') { status.current?.('open'); term.focus() }
    else if (m.t === 'error') setError(m.message)
    else if (m.t === 'exit') term.writeln(`\r\n\x1b[2m[sesi selesai${m.code ? `, kode ${m.code}` : ''}]\x1b[0m`)
  }
  ws.onclose = () => status.current?.('closed')
  const input = term.onData((data) => { if (ws.readyState === WebSocket.OPEN) ws.send(encoder.encode(data)) })
  const resize = term.onResize(({ cols, rows }) => send({ t: 'resize', cols, rows }))
  const observer = new ResizeObserver(() => { try { fit.fit() } catch { /* Hidden (mobile tab). */ } })
  observer.observe(el)
  return () => { mq.removeEventListener('change', onThemeChange); observer.disconnect(); input.dispose(); resize.dispose(); ws.close(); term.dispose() }
}
