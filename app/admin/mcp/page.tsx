'use client'
import { useState } from 'react'
import { RequireAuth } from '@/components/RequireAuth'
import { Page, PageHeader } from '@/components/Page'
import { Button } from '@/components/Button'
import { Field } from '@/components/Field'
import { Alert } from '@/components/Alert'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { realtime } from '@/lib/realtime/client'
import { useAsync } from '@/lib/hooks/useAsync'
import type { McpScope } from '@/lib/learning'
import styles from '@/components/learning.module.css'

const origin = () => (typeof window === 'undefined' ? 'https://domain-aplikasi' : window.location.origin)

function Copyable({ label, value, onError }: { label: string; value: string; onError: () => void }) {
  return <div className={styles.stack}>
    <Field label={label} inputProps={{ value, readOnly: true, onFocus: e => e.target.select() }} />
    <Button variant="secondary" size="sm" onClick={() => navigator.clipboard.writeText(value).catch(onError)}>Salin {label.toLowerCase()}</Button>
  </div>
}

function Clients() {
  const list = useAsync(() => realtime.request('mcp.clients'), [])
  const [name, setName] = useState('Gemini')
  const [redirects, setRedirects] = useState('')
  const [scopes, setScopes] = useState<McpScope[]>(['content', 'progress', 'review'])
  const [created, setCreated] = useState<{ clientId: string; clientSecret: string } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revoke, setRevoke] = useState<string | null>(null)
  const redirectUris = redirects.split('\n').map(s => s.trim()).filter(Boolean)
  const copyFailed = () => setError('Salin secara manual.')

  async function create() {
    setBusy(true); setError('')
    try {
      setCreated(await realtime.request('mcp.createClient', { name, redirectUris, scopes }))
      setRedirects('')
      list.reload()
    } catch (e) { setError(e instanceof Error ? e.message : 'Gagal membuat client') } finally { setBusy(false) }
  }

  return <Page narrow>
    <PageHeader kicker="admin" title="Integrasi MCP" description="Hubungkan Gemini, Claude, atau klien MCP lain lewat OAuth untuk mengelola materi, jadwal, latihan, dan review." />
    {(error || list.error) && <Alert type="error">{error || list.error}</Alert>}

    <section className={`${styles.box} ${styles.stack}`}>
      <h2>Cara koneksi</h2>
      <p>1. Buat client di bawah, lalu salin <strong>Client ID</strong> dan <strong>Rahasia klien</strong>.</p>
      <p>2. Di klien MCP (mis. Gemini) isi URL server <code>{origin()}/mcp</code> dan tempel keduanya.</p>
      <p>3. Klien membuka halaman izin di aplikasi ini; masuk sebagai admin lalu klik <strong>Izinkan</strong>.</p>
      <p className={styles.muted}>Redirect URI tidak perlu diisi: URI pertama yang kamu izinkan otomatis dikunci ke client itu. Access token berlaku 1 jam dan diperbarui otomatis (refresh token 30 hari). MCP hanya melayani HTTPS.</p>
    </section>

    <section className={`${styles.box} ${styles.stack}`}>
      <Field label="Nama klien" inputProps={{ value: name, onChange: e => setName(e.target.value) }} />
      <Field label="Redirect URI" optional hint="Boleh kosong. Satu URI per baris jika ingin mengunci dari awal." multiline textareaProps={{ rows: 3, spellCheck: false, value: redirects, placeholder: 'https://…/callback', onChange: e => setRedirects(e.target.value) }} />
      <div className={styles.row}>{(['content', 'progress', 'review'] as McpScope[]).map(scope => <label key={scope} className={styles.check}><input type="checkbox" checked={scopes.includes(scope)} onChange={e => setScopes(old => e.target.checked ? [...old, scope] : old.filter(s => s !== scope))} />{scope}</label>)}</div>
      <Button disabled={busy || !name.trim() || !scopes.length} onClick={() => void create()}>Buat client OAuth</Button>
    </section>

    {created && <section className={`${styles.box} ${styles.stack}`}>
      <Alert type="info">Rahasia klien hanya ditampilkan sekali. Salin sebelum meninggalkan halaman.</Alert>
      <Copyable label="Client ID" value={created.clientId} onError={copyFailed} />
      <Copyable label="Rahasia klien" value={created.clientSecret} onError={copyFailed} />
      <Button variant="ghost" onClick={() => setCreated(null)}>Sembunyikan</Button>
    </section>}

    {list.data?.map(c => <section key={c.id} className={`${styles.box} ${styles.row}`}>
      <div className={styles.stack}>
        <strong>{c.name}</strong>
        <code>{c.client_id}</code>
        <p className={styles.muted}>{c.scopes.join(', ')} · dibuat {new Date(c.created_at).toLocaleDateString('id-ID')} · {c.revoked_at ? 'dicabut' : 'aktif'}</p>
        <p className={styles.muted}>{c.redirect_uris.length ? c.redirect_uris.join(' · ') : 'Redirect URI belum dikunci (menunggu izin pertama)'}</p>
      </div>
      {!c.revoked_at && <Button variant="danger" disabled={busy} onClick={() => setRevoke(c.id)}>Cabut</Button>}
    </section>)}

    <ConfirmDialog open={!!revoke} title="Cabut client?" message="Semua token dari client ini langsung tidak berlaku dan klien harus dibuatkan client baru." tone="danger" busy={busy} onCancel={() => setRevoke(null)} onConfirm={async () => {
      if (!revoke) return
      setBusy(true)
      try { await realtime.request('mcp.revokeClient', { id: revoke }); list.reload(); setRevoke(null) } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
    }} />
  </Page>
}

export default function McpPage() { return <RequireAuth staffOnly>{p => p.role === 'admin' ? <Clients /> : <Page><Alert type="info">Hanya admin yang dapat mengelola integrasi MCP.</Alert></Page>}</RequireAuth> }
