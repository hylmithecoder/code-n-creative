'use client'

import React, { useState } from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts } from '@/lib/stylex/tokens.stylex'
import { Alert } from '@/components/Alert'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { Modal } from '@/components/Modal'
import { Page, PageHeader } from '@/components/Page'
import { Panel } from '@/components/Panel'
import { RequireAuth } from '@/components/RequireAuth'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { Table, Td } from '@/components/Table'
import { errorMessage } from '@/lib/hooks/useAsync'
import { useLive } from '@/lib/hooks/useLive'
import { realtime } from '@/lib/realtime/client'
import { parseRegistrationData } from '@/lib/import'
import { GitHubIcon } from '@/components/GitHubIcon'
import { importParticipants, type ImportResult, type ImportRow } from '@/lib/api'
import type { ParticipantRow } from '@/lib/realtime/protocol'
import type { Profile } from '@/lib/supabase/scheme'

const PAGE_SIZE = 10

const styles = stylex.create({
  importGrid: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  fileRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
    fontSize: 14,
    color: colors.textDim,
  },
  fileInput: {
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.textDim,
  },
  code: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.sky,
  },
  summary: {
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.textDim,
  },
  skippedList: {
    marginTop: 6,
    paddingLeft: 18,
    fontSize: 13,
  },
  search: {
    width: 260,
    maxWidth: '100%',
  },
  tags: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 4,
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  formActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: 8,
  },
  pager: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
    paddingInline: 16,
    paddingBlock: 12,
  },
  rowActions: {
    display: 'flex',
    gap: 4,
  },
  pagerButtons: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
})

function ImportPanel({ onImported }: { onImported: () => void }) {
  const [text, setText] = useState('')
  const [rows, setRows] = useState<ImportRow[] | null>(null)
  const [parseError, setParseError] = useState<string | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [importing, setImporting] = useState(false)

  function preview(source: string) {
    setText(source)
    setResult(null)
    try {
      setRows(source.trim() ? parseRegistrationData(source) : null)
      setParseError(null)
    } catch (err) {
      setRows(null)
      setParseError(errorMessage(err))
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) preview(await file.text())
    e.target.value = ''
  }

  async function handleImport() {
    if (!rows) return
    setImporting(true)
    let res: ImportResult
    try {
      res = await importParticipants(rows)
    } catch (err) {
      res = { created: 0, skipped: [], error: errorMessage(err) }
    }
    setImporting(false)
    setResult(res)
    if (res.created > 0) {
      setRows(null)
      setText('')
      // Normally the change feed already pushed the new profiles; this covers it being offline.
      onImported()
    }
  }

  return (
    <Panel title="Import peserta">
      <div {...stylex.props(styles.importGrid)}>
        <p {...stylex.props(styles.summary)}>
          Kolom: <span {...stylex.props(styles.code)}>nama, nim, institusi</span> (CSV atau JSON). Kata sandi
          awal = NIM; peserta wajib menggantinya saat login pertama.
        </p>
        <div {...stylex.props(styles.fileRow)}>
          <input type="file" accept=".csv,.json,text/csv,application/json" onChange={handleFile} {...stylex.props(styles.fileInput)} />
          <span>atau tempel isinya:</span>
        </div>
        <Field
          label="Data pendaftaran"
          multiline
          textareaProps={{
            rows: 5,
            spellCheck: false,
            placeholder: 'nama,nim,institusi\nBudi Santoso,2205181001,Politeknik Negeri Medan',
            value: text,
            onChange: (e) => preview(e.target.value),
          }}
        />
        {parseError && <Alert type="error">{parseError}</Alert>}
        {rows && (
          <>
            <Table head={['Nama', 'NIM', 'Institusi']}>
              {rows.slice(0, 5).map((r, i) => (
                <tr key={i}>
                  <Td strong>{r.nama || '—'}</Td>
                  <Td mono>{r.nim || '—'}</Td>
                  <Td>{r.institusi || '—'}</Td>
                </tr>
              ))}
            </Table>
            <div {...stylex.props(styles.fileRow)}>
              <span {...stylex.props(styles.summary)}>
                {rows.length} baris terbaca{rows.length > 5 ? ' (5 pertama ditampilkan)' : ''}
              </span>
              <Button icon="upload" disabled={importing || rows.length === 0} onClick={handleImport}>
                {importing ? 'Membuat akun…' : `Import ${rows.length} peserta`}
              </Button>
            </div>
          </>
        )}
        {result?.error && <Alert type="error">{result.error}</Alert>}
        {result && !result.error && (
          <Alert type={result.skipped.length ? 'info' : 'success'}>
            {result.created} akun dibuat{result.skipped.length ? `, ${result.skipped.length} dilewati:` : '.'}
            {result.skipped.length > 0 && (
              <ul {...stylex.props(styles.skippedList)}>
                {result.skipped.slice(0, 20).map((s, i) => (
                  <li key={i}>
                    {s.nim}: {s.reason}
                  </li>
                ))}
              </ul>
            )}
          </Alert>
        )}
      </div>
    </Panel>
  )
}

function EditParticipantModal({ participant, onClose }: { participant: ParticipantRow; onClose: () => void }) {
  const [fullName, setFullName] = useState(participant.full_name)
  const [nim, setNim] = useState(participant.nim ?? '')
  const [institution, setInstitution] = useState(participant.institution)
  const [githubUrl, setGithubUrl] = useState(participant.github_url ?? '')
  const [phone, setPhone] = useState(participant.phone ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await realtime.request('participant.update', {
        id: participant.id,
        fullName,
        nim,
        institution,
        githubUrl: githubUrl.trim() || null,
        phone: phone.trim() || null,
      })
      onClose()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Modal open title="Edit peserta" maxWidth={480} onClose={busy ? () => {} : onClose}>
      {error && <Alert type="error">{error}</Alert>}
      <form onSubmit={handleSubmit} {...stylex.props(styles.form)}>
        <Field
          label="Nama lengkap"
          icon="badge"
          inputProps={{ value: fullName, onChange: (e) => setFullName(e.target.value), required: true, disabled: busy }}
        />
        <Field
          label="NIM"
          icon="key"
          hint="Dipakai untuk login. Mengubah NIM juga mengubah username login peserta."
          inputProps={{ value: nim, onChange: (e) => setNim(e.target.value), required: true, disabled: busy }}
        />
        <Field
          label="Institusi"
          icon="location_on"
          inputProps={{ value: institution, onChange: (e) => setInstitution(e.target.value), disabled: busy }}
        />
        <Field
          label="Akun GitHub"
          optional
          icon="code"
          inputProps={{
            value: githubUrl,
            onChange: (e) => setGithubUrl(e.target.value),
            placeholder: 'username atau https://github.com/username',
            disabled: busy,
          }}
        />
        <Field
          label="No. WhatsApp / Telepon"
          optional
          icon="link"
          inputProps={{ type: 'tel', value: phone, onChange: (e) => setPhone(e.target.value), disabled: busy }}
        />
        <div {...stylex.props(styles.formActions)}>
          <Button variant="secondary" size="sm" type="button" onClick={onClose} disabled={busy}>
            Batal
          </Button>
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? 'Menyimpan…' : 'Simpan'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function Participants({ profile }: { profile: Profile }) {
  const isAdmin = profile.role === 'admin'
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<ParticipantRow | null>(null)
  const [deleting, setDeleting] = useState<ParticipantRow | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [resetting, setResetting] = useState<ParticipantRow | null>(null)
  const [resetBusy, setResetBusy] = useState(false)
  const [resetResult, setResetResult] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  async function handleResetPassword() {
    if (!resetting) return
    setResetBusy(true)
    setResetResult(null)
    try {
      await realtime.request('participant.resetPassword', { id: resetting.id })
      setResetResult({
        type: 'success',
        message: `Kata sandi ${resetting.full_name} direset ke NIM (${resetting.nim}). Peserta wajib menggantinya saat login.`,
      })
    } catch (err) {
      setResetResult({ type: 'error', message: errorMessage(err) })
    }
    setResetBusy(false)
    setResetting(null)
  }

  async function handleDelete() {
    if (!deleting) return
    setDeleteBusy(true)
    setDeleteError(null)
    try {
      await realtime.request('participant.delete', { id: deleting.id })
    } catch (err) {
      setDeleteError(errorMessage(err))
    }
    setDeleteBusy(false)
    setDeleting(null)
  }
  const state = useLive(
    () => realtime.request('participants.list'),
    ['profiles', 'teams', 'team_members', 'path_enrollments', 'submissions'],
    []
  )

  const q = query.trim().toLowerCase()
  const rows = (state.data ?? []).filter(
    (p) => !q || p.full_name.toLowerCase().includes(q) || (p.nim ?? '').includes(q) || (p.team ?? '').toLowerCase().includes(q)
  )
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const offset = (currentPage - 1) * PAGE_SIZE
  const pageRows = rows.slice(offset, offset + PAGE_SIZE)

  return (
    <Page>
      <PageHeader kicker="panitia" title="Peserta" description="Akun dibuat dari data pendaftaran; tim dibentuk sendiri oleh peserta." />
      <ImportPanel onImported={state.reload} />

      <Panel
        title={`Daftar peserta${state.data ? ` (${state.data.length})` : ''}`}
        actions={
          <div {...stylex.props(styles.search)}>
            <Field
              label="Cari"
              icon="search"
              inputProps={{
                type: 'search',
                placeholder: 'Nama, NIM, atau tim',
                value: query,
                onChange: (e) => {
                  setQuery(e.target.value)
                  setPage(1)
                },
              }}
            />
          </div>
        }
        flush
      >
        {deleteError && <Alert type="error">{deleteError}</Alert>}
        {resetResult && <Alert type={resetResult.type}>{resetResult.message}</Alert>}
        {state.loading ? (
          <LoadingState />
        ) : state.error ? (
          <ErrorState message={state.error} />
        ) : rows.length === 0 ? (
          <EmptyState icon="groups" title={q ? 'Tidak ada yang cocok' : 'Belum ada peserta'} />
        ) : (
          <>
            <Table head={['No', 'Nama', 'NIM', 'Institusi', 'Tim', 'Path', 'Lulus', 'Status', ...(isAdmin ? [''] : [])]}>
              {pageRows.map((p, i) => (
                <tr key={p.id}>
                  <Td mono>{offset + i + 1}</Td>
                  <Td strong>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>{p.full_name}</span>
                      {p.github_url && (
                        <a
                          href={p.github_url.startsWith('http') ? p.github_url : `https://github.com/${p.github_url.replace(/^@/, '')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: '#60a5fa', display: 'inline-flex', alignItems: 'center' }}
                          title={`GitHub: ${p.github_url}`}
                        >
                          <GitHubIcon size={13} />
                        </a>
                      )}
                    </div>
                  </Td>
                  <Td mono>{p.nim ?? '—'}</Td>
                  <Td>{p.institution}</Td>
                  <Td>{p.team ?? <Badge>Belum ada</Badge>}</Td>
                  <Td>
                    <span {...stylex.props(styles.tags)}>
                      {p.paths.length ? p.paths.map((t) => <Badge key={t} tone="brand">{t}</Badge>) : '—'}
                    </span>
                  </Td>
                  <Td mono>{p.approved}</Td>
                  <Td>{p.must_change_password ? <Badge tone="warning">Belum login</Badge> : <Badge tone="success">Aktif</Badge>}</Td>
                  {isAdmin && (
                    <Td>
                      <span {...stylex.props(styles.rowActions)}>
                        <Button variant="ghost" size="sm" icon="edit" onClick={() => setEditing(p)} aria-label={`Edit ${p.full_name}`}>
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon="lock_reset"
                          disabled={!p.nim}
                          onClick={() => setResetting(p)}
                          aria-label={`Reset kata sandi ${p.full_name}`}
                          title="Reset kata sandi ke NIM"
                        />
                        <Button
                          variant="danger"
                          size="sm"
                          icon="delete"
                          onClick={() => setDeleting(p)}
                          aria-label={`Hapus ${p.full_name}`}
                        />
                      </span>
                    </Td>
                  )}
                </tr>
              ))}
            </Table>
            <div {...stylex.props(styles.pager)}>
              <span {...stylex.props(styles.summary)}>
                {offset + 1}–{offset + pageRows.length} dari {rows.length}
              </span>
              <div {...stylex.props(styles.pagerButtons)}>
                <Button
                  variant="secondary"
                  size="sm"
                  icon="chevron_left"
                  disabled={currentPage <= 1}
                  onClick={() => setPage(currentPage - 1)}
                  aria-label="Halaman sebelumnya"
                />
                <span {...stylex.props(styles.summary)}>
                  Hal {currentPage} / {pageCount}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  icon="chevron_right"
                  disabled={currentPage >= pageCount}
                  onClick={() => setPage(currentPage + 1)}
                  aria-label="Halaman berikutnya"
                />
              </div>
            </div>
          </>
        )}
      </Panel>
      <ConfirmDialog
        open={deleting !== null}
        title="Hapus peserta?"
        message={
          deleting && (
            <>
              Akun <strong>{deleting.full_name}</strong> ({deleting.nim}) beserta semua pengumpulan latihan, enrollment path,
              dan sertifikatnya akan dihapus permanen.
              {deleting.team && ' Jika ia ketua tim, posisi ketua pindah ke anggota berikutnya.'}
            </>
          )
        }
        confirmLabel="Ya, hapus"
        cancelLabel="Batal"
        tone="danger"
        icon="delete"
        busy={deleteBusy}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
      <ConfirmDialog
        open={resetting !== null}
        title="Reset kata sandi?"
        message={
          resetting && (
            <>
              Kata sandi <strong>{resetting.full_name}</strong> akan dikembalikan ke NIM-nya ({resetting.nim}). Peserta wajib
              mengganti kata sandi saat login berikutnya.
            </>
          )
        }
        confirmLabel="Ya, reset"
        cancelLabel="Batal"
        tone="primary"
        icon="lock_reset"
        busy={resetBusy}
        onCancel={() => setResetting(null)}
        onConfirm={handleResetPassword}
      />
      {editing && <EditParticipantModal key={editing.id} participant={editing} onClose={() => setEditing(null)} />}
    </Page>
  )
}

export default function ParticipantsRoute() {
  return <RequireAuth staffOnly>{(profile) => <Participants profile={profile} />}</RequireAuth>
}
