'use client'
import { useState } from 'react'
import { RequireAuth } from '@/components/RequireAuth'
import { Page, PageHeader } from '@/components/Page'
import { Button } from '@/components/Button'
import { Alert } from '@/components/Alert'
import { LoadingState } from '@/components/States'
import { realtime } from '@/lib/realtime/client'
import { errorMessage, useAsync } from '@/lib/hooks/useAsync'
import type { McpScope } from '@/lib/learning'
import styles from '@/components/learning.module.css'

const SCOPE_LABEL: Record<McpScope, string> = {
  content: 'Membaca dan mengubah path, jadwal, latihan, dan bank soal',
  progress: 'Melihat ringkasan progres peserta',
  review: 'Melihat pengumpulan dan memberi penilaian',
}

// Consent screen for /oauth/authorize; the server re-validates every parameter.
function Consent() {
  const [params] = useState(() => Object.fromEntries(new URLSearchParams(window.location.search)))
  const request = useAsync(() => realtime.request('mcp.oauth.describe', { params }), [params])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function decide(approve: boolean) {
    setBusy(true); setError('')
    try {
      const { redirect } = await realtime.request(approve ? 'mcp.oauth.approve' : 'mcp.oauth.deny', { params })
      window.location.assign(redirect)
    } catch (e) { setError(errorMessage(e)); setBusy(false) }
  }

  if (request.loading) return <LoadingState />
  return <Page narrow>
    <PageHeader kicker="mcp" title="Izinkan akses?" description="Klien MCP meminta akses ke TRPL Coding Camp atas nama akun admin kamu." />
    {(error || request.error) && <Alert type="error">{error || request.error}</Alert>}
    {request.data && <section className={`${styles.box} ${styles.stack}`}>
      <p><strong>{request.data.clientName}</strong> akan dapat:</p>
      <ul>{request.data.scopes.map(s => <li key={s}>{SCOPE_LABEL[s]}</li>)}</ul>
      <p className={styles.muted}>Setelah diizinkan kamu dialihkan ke <code>{new URL(request.data.redirectUri).origin}</code>. Akses dapat dicabut kapan saja di Admin → Integrasi MCP.</p>
      {!request.data.pinned && <Alert type="info">Ini koneksi pertama client ini. Redirect URI <code>{request.data.redirectUri}</code> akan dikunci; pastikan alamat ini milik aplikasi yang kamu hubungkan (mis. Gemini).</Alert>}
      <div className={styles.row}>
        <Button disabled={busy} onClick={() => void decide(true)}>{busy ? 'Memproses…' : 'Izinkan'}</Button>
        <Button variant="secondary" disabled={busy} onClick={() => void decide(false)}>Tolak</Button>
      </div>
    </section>}
  </Page>
}

export default function OAuthConsentPage() {
  return <RequireAuth>{p => p.role === 'admin' ? <Consent /> : <Page><Alert type="error">Hanya admin yang dapat mengizinkan akses MCP.</Alert></Page>}</RequireAuth>
}
