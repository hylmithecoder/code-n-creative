'use client'
import { useState } from 'react'
import dynamic from 'next/dynamic'
import { Button } from './Button'
import { Alert } from './Alert'
import { ConfirmDialog } from './ConfirmDialog'
import { realtime } from '@/lib/realtime/client'
import type { CodeFiles, SandboxResult, TerminalMode } from '@/lib/learning'
import styles from './learning.module.css'
const SandboxTerminal = dynamic(() => import('./SandboxTerminal'), { ssr: false })

// Same network lockdown as the HTML/CSS/JS preview: PHP output must not phone home.
const OUTPUT_CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:">`
const MODES: { value: TerminalMode; label: string }[] = [{ value: 'shell', label: 'Shell' }, { value: 'mysql', label: 'MySQL' }, { value: 'php', label: 'PHP interaktif' }]

/** Runs PHP / SQL in the user's sandbox VM and offers a terminal into the same VM. */
export function SandboxRunner({ runtime, code }: { runtime: 'php' | 'mysql'; code: CodeFiles }) {
  const [view, setView] = useState<'output' | 'html' | 'terminal'>('output')
  const [mode, setMode] = useState<TerminalMode>(runtime === 'mysql' ? 'mysql' : 'shell')
  const [session, setSession] = useState(0)
  const [result, setResult] = useState<SandboxResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reset, setReset] = useState(false)
  async function run() {
    setBusy(true); setError(''); setNotice('')
    try {
      setResult(await realtime.request('sandbox.run', { runtime, php: code.php ?? '', sql: code.sql ?? '' }))
      if (view === 'terminal') setView('output')
    } catch (e) { setError(e instanceof Error ? e.message : 'Gagal menjalankan kode.') }
    finally { setBusy(false) }
  }
  async function resetDatabase() {
    setReset(false); setBusy(true); setError(''); setNotice('')
    try { await realtime.request('sandbox.reset'); setNotice('Database dikosongkan.') }
    catch (e) { setError(e instanceof Error ? e.message : 'Gagal mengosongkan database.') }
    finally { setBusy(false) }
  }
  const status = result && (result.timedOut ? 'Dihentikan: melebihi batas 10 detik' : result.exitCode === 0 ? 'Selesai' : `Keluar dengan kode ${result.exitCode}`)
  return <section className={styles.stack}>
    <div className={styles.row}>
      <Button disabled={busy} onClick={() => void run()}>{busy ? 'Menjalankan…' : 'Jalankan'}</Button>
      <Button variant={view === 'output' ? 'secondary' : 'ghost'} onClick={() => setView('output')}>Output</Button>
      {runtime === 'php' && <Button variant={view === 'html' ? 'secondary' : 'ghost'} onClick={() => setView('html')}>Preview HTML</Button>}
      <Button variant={view === 'terminal' ? 'secondary' : 'ghost'} onClick={() => setView('terminal')}>Terminal VM</Button>
    </div>
    {error && <Alert type="error">{error}</Alert>}
    {notice && <Alert type="success">{notice}</Alert>}
    {view === 'output' && <>
      {status && <span role="status" className={styles.muted}>{status} · {result!.durationMs} ms{result!.truncated ? ' · keluaran dipotong' : ''}</span>}
      <pre className={`${styles.console} ${styles.output}`} aria-label="Keluaran program">{result ? result.output || '(tidak ada keluaran)' : runtime === 'php' ? 'Tekan Jalankan untuk mengeksekusi index.php di VM PHP 8.5.' : 'Tekan Jalankan untuk mengeksekusi query di MySQL 8.4.'}</pre>
    </>}
    {view === 'html' && (result ? <iframe title="Hasil HTML dari PHP" sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={OUTPUT_CSP + result.output} className={styles.preview} /> : <p className={styles.muted}>Jalankan kode dulu untuk melihat keluaran PHP sebagai halaman HTML.</p>)}
    {view === 'terminal' && <>
      <div className={styles.row}>
        {MODES.map(m => <Button key={m.value} variant={mode === m.value ? 'secondary' : 'ghost'} onClick={() => { setMode(m.value); setSession(s => s + 1) }}>{m.label}</Button>)}
        <Button variant="ghost" onClick={() => setSession(s => s + 1)}>Sambung ulang</Button>
      </div>
      <SandboxTerminal key={`${mode}:${session}`} mode={mode} />
      <p className={styles.muted}>File yang dijalankan ada di <code>/workspace</code>{runtime === 'php' ? ' (index.php, setup.sql)' : ' (query.sql)'}. VM tanpa internet dan dimatikan otomatis saat tidak dipakai; database MySQL milikmu tetap tersimpan.</p>
    </>}
    <div className={styles.row}><Button variant="ghost" disabled={busy} onClick={() => setReset(true)}>Kosongkan database</Button></div>
    <ConfirmDialog open={reset} title="Kosongkan database?" message="Semua tabel dan data di database MySQL sandbox milikmu akan dihapus." onCancel={() => setReset(false)} onConfirm={() => void resetDatabase()} />
  </section>
}
