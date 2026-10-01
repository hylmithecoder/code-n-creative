'use client'

import React, { useState } from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts } from '@/lib/stylex/tokens.stylex'
import { Alert } from '@/components/Alert'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { Field } from '@/components/Field'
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

function Participants() {
  const [query, setQuery] = useState('')
  const state = useLive(
    () => realtime.request('participants.list'),
    ['profiles', 'teams', 'team_members', 'path_enrollments', 'submissions'],
    []
  )

  const q = query.trim().toLowerCase()
  const rows = (state.data ?? []).filter(
    (p) => !q || p.full_name.toLowerCase().includes(q) || (p.nim ?? '').includes(q) || (p.team ?? '').toLowerCase().includes(q)
  )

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
              inputProps={{ type: 'search', placeholder: 'Nama, NIM, atau tim', value: query, onChange: (e) => setQuery(e.target.value) }}
            />
          </div>
        }
        flush
      >
        {state.loading ? (
          <LoadingState />
        ) : state.error ? (
          <ErrorState message={state.error} />
        ) : rows.length === 0 ? (
          <EmptyState icon="groups" title={q ? 'Tidak ada yang cocok' : 'Belum ada peserta'} />
        ) : (
          <Table head={['Nama', 'NIM', 'Institusi', 'Tim', 'Path', 'Lulus', 'Status']}>
            {rows.map((p) => (
              <tr key={p.id}>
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
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </Page>
  )
}

export default function ParticipantsRoute() {
  return <RequireAuth staffOnly>{() => <Participants />}</RequireAuth>
}
