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
import { errorMessage } from '@/lib/hooks/useAsync'
import { useLive } from '@/lib/hooks/useLive'
import { realtime } from '@/lib/realtime/client'
import type { LearningPath } from '@/lib/supabase/scheme'

const MOBILE = '@media (max-width: 860px)'

const styles = stylex.create({
  grid: {
    display: 'grid',
    gridTemplateColumns: { default: 'minmax(0, 1fr) minmax(0, 1.5fr)', [MOBILE]: '1fr' },
    gap: 20,
    alignItems: 'start',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  item: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    padding: 20,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
  },
  itemFirst: {
    borderTopWidth: 0,
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  title: {
    fontFamily: fonts.mono,
    fontSize: 15,
    fontWeight: 600,
    color: colors.text,
  },
  slug: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  desc: {
    fontSize: 14,
    lineHeight: 1.5,
    color: colors.textDim,
  },
  controls: {
    display: 'flex',
    alignItems: 'flex-end',
    gap: 8,
    flexWrap: 'wrap',
  },
  minField: {
    width: 150,
  },
})

function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function PathRow({ path, first }: { path: LearningPath; first: boolean }) {
  const [min, setMin] = useState(String(path.min_exercises_for_certificate))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function update(values: { minExercises?: number; isActive?: boolean }) {
    setBusy(true)
    setError(null)
    try {
      await realtime.request('path.update', { id: path.id, version: path.version, ...values })
    } catch (err) {
      setError(errorMessage(err))
    }
    setBusy(false)
  }

  const minChanged = Number(min) !== path.min_exercises_for_certificate

  return (
    <div {...stylex.props(styles.item, first && styles.itemFirst)}>
      <div {...stylex.props(styles.row)}>
        <div>
          <div {...stylex.props(styles.title)}>{path.title}</div>
          <div {...stylex.props(styles.slug)}>/{path.slug}</div>
        </div>
        {path.is_active ? <Badge tone="success">Aktif</Badge> : <Badge>Nonaktif</Badge>}
      </div>
      {path.description && <p {...stylex.props(styles.desc)}>{path.description}</p>}
      {error && <Alert type="error">{error}</Alert>}
      <div {...stylex.props(styles.controls)}>
        <Button variant="secondary" size="sm" href={`/admin/editor?entity=path&id=${path.id}`}>Edit lengkap</Button>
        <div {...stylex.props(styles.minField)}>
          <Field
            label="Syarat sertifikat"
            icon="workspace_premium"
            inputProps={{ type: 'number', min: 1, value: min, onChange: (e) => setMin(e.target.value) }}
          />
        </div>
        {minChanged && (
          <Button
            size="sm"
            icon="check"
            disabled={busy || !(Number(min) >= 1)}
            onClick={() => update({ minExercises: Number(min) })}
          >
            Simpan
          </Button>
        )}
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          icon={path.is_active ? 'visibility_off' : 'visibility'}
          onClick={() => update({ isActive: !path.is_active })}
        >
          {path.is_active ? 'Nonaktifkan' : 'Aktifkan'}
        </Button>
      </div>
    </div>
  )
}

function Paths() {
  const paths = useLive(() => realtime.request('paths.list', { activeOnly: false }), ['learning_paths'], [])

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [min, setMin] = useState('5')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await realtime.request('path.create', {
        title,
        slug: slugify(title),
        description,
        minExercises: Number(min),
      })
      setTitle('')
      setDescription('')
    } catch (err) {
      setError(errorMessage(err))
    }
    setSaving(false)
  }

  return (
    <Page>
      <PageHeader
        kicker="panitia"
        title="Learning path"
        description="Syarat sertifikat = jumlah latihan lulus. Latihan di sesi untuk semua path ikut dihitung di setiap path."
      />
      <div {...stylex.props(styles.grid)}>
        <Panel title="Path baru">
          <form onSubmit={handleCreate} {...stylex.props(styles.form)}>
            {error && <Alert type="error">{error}</Alert>}
            <Field
              label="Nama path"
              icon="route"
              inputProps={{ type: 'text', required: true, placeholder: 'Web Frontend', value: title, onChange: (e) => setTitle(e.target.value) }}
            />
            <Field
              label="Deskripsi"
              optional
              multiline
              textareaProps={{ rows: 3, value: description, onChange: (e) => setDescription(e.target.value) }}
            />
            <Field
              label="Syarat sertifikat (latihan lulus)"
              icon="workspace_premium"
              inputProps={{ type: 'number', min: 1, required: true, value: min, onChange: (e) => setMin(e.target.value) }}
            />
            <Button type="submit" icon="add" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Tambah path'}
            </Button>
          </form>
        </Panel>

        <Panel title="Semua path" flush>
          {paths.loading ? (
            <LoadingState />
          ) : paths.error ? (
            <ErrorState message={paths.error} />
          ) : !paths.data?.length ? (
            <EmptyState icon="route" title="Belum ada path" />
          ) : (
            paths.data.map((p, i) => <PathRow key={p.id} path={p} first={i === 0} />)
          )}
        </Panel>
      </div>
    </Page>
  )
}

export default function PathsRoute() {
  return <RequireAuth staffOnly>{() => <Paths />}</RequireAuth>
}
