'use client'

import React, { useState } from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Alert } from '@/components/Alert'
import { SubmissionBadge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { Field } from '@/components/Field'
import { Icon } from '@/components/Icon'
import { Page, PageHeader } from '@/components/Page'
import { RequireAuth } from '@/components/RequireAuth'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { errorMessage } from '@/lib/hooks/useAsync'
import { useLive } from '@/lib/hooks/useLive'
import { realtime } from '@/lib/realtime/client'
import type { ReviewItem } from '@/lib/realtime/protocol'
import { formatDateTime } from '@/lib/camp'
import type { SubmissionStatus } from '@/lib/supabase/scheme'
import { CodePreview } from '@/components/CodePreview'
import { SandboxRunner } from '@/components/SandboxRunner'
import { fileLabel, RUNTIME_FILES, runtimeSchema } from '@/lib/learning'

const FILTERS: { status: SubmissionStatus; label: string }[] = [
  { status: 'submitted', label: 'Menunggu' },
  { status: 'revision', label: 'Perlu revisi' },
  { status: 'approved', label: 'Lulus' },
]

const styles = stylex.create({
  tabs: {
    display: 'flex',
    gap: 4,
    padding: 4,
    alignSelf: 'flex-start',
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
  },
  tab: {
    height: 32,
    paddingInline: 14,
    borderWidth: 0,
    borderRadius: radii.sm,
    backgroundColor: 'transparent',
    fontFamily: fonts.mono,
    fontSize: 13,
    color: {
      default: colors.textMuted,
      ':hover': colors.text,
    },
    cursor: 'pointer',
  },
  tabActive: {
    backgroundColor: colors.surfaceRaised,
    color: colors.text,
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
    padding: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.lg,
  },
  head: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    flexWrap: 'wrap',
  },
  who: {
    fontSize: 15,
    fontWeight: 600,
    color: colors.text,
  },
  what: {
    marginTop: 4,
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  link: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    fontFamily: fonts.mono,
    fontSize: 13,
    color: {
      default: colors.sky,
      ':hover': colors.text,
    },
    overflowWrap: 'anywhere',
  },
  content: {
    padding: 14,
    borderRadius: radii.md,
    backgroundColor: colors.bg,
    fontSize: 14,
    lineHeight: 1.6,
    color: colors.textDim,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
  },
  actions: {
    display: 'flex',
    gap: 8,
    flexWrap: 'wrap',
  },
})

function ReviewCard({ item }: { item: ReviewItem }) {
  const [feedback, setFeedback] = useState(item.feedback ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Runtime as of submission; older snapshots predate PHP/MySQL and are web code.
  const runtime = runtimeSchema.catch('web').parse(item.exercise_snapshot?.runtime)

  async function review(status: SubmissionStatus) {
    setSaving(true)
    setError(null)
    try {
      await realtime.request('review.set', { submissionId: item.id, status, feedback, expectedSubmittedAt: item.submitted_at, requestId: crypto.randomUUID() })
    } catch (err) {
      setError(errorMessage(err))
    }
    setSaving(false)
  }

  return (
    <article {...stylex.props(styles.card)}>
      <div {...stylex.props(styles.head)}>
        <div>
          <div {...stylex.props(styles.who)}>
            {item.profile?.full_name ?? '—'}
            {item.profile?.nim ? ` · ${item.profile.nim}` : ''}
          </div>
          <div {...stylex.props(styles.what)}>
            {item.exercise.title}
            {item.exercise.session ? ` · ${item.exercise.session.title}` : ''} · {formatDateTime(item.submitted_at)}
          </div>
        </div>
        <SubmissionBadge status={item.status} />
      </div>

      {item.link_url && (
        <a href={item.link_url} target="_blank" rel="noopener noreferrer" {...stylex.props(styles.link)}>
          <Icon name="open_in_new" size={16} />
          {item.link_url}
        </a>
      )}
      {item.content && <div {...stylex.props(styles.content)}>{item.content}</div>}
      {item.code && <>
        {item.exercise_snapshot && <div {...stylex.props(styles.content)}>Instruksi saat dikumpulkan: {String(item.exercise_snapshot.instructions ?? '')}</div>}
        {RUNTIME_FILES[runtime].map(language => <details key={language}><summary>{fileLabel(language, runtime)}</summary><pre {...stylex.props(styles.content)}>{item.code![language] ?? ''}</pre></details>)}
        {runtime === 'web' ? <CodePreview code={item.code}/> : <SandboxRunner runtime={runtime} code={item.code}/>}
      </>}

      {error && <Alert type="error">{error}</Alert>}
      <Field
        label="Catatan untuk peserta"
        optional
        multiline
        textareaProps={{ rows: 2, value: feedback, onChange: (e) => setFeedback(e.target.value) }}
      />
      <div {...stylex.props(styles.actions)}>
        <Button variant="success" size="sm" icon="check" disabled={saving} onClick={() => review('approved')}>
          Lulus
        </Button>
        <Button variant="danger" size="sm" icon="edit_note" disabled={saving} onClick={() => review('revision')}>
          Minta revisi
        </Button>
      </div>
    </article>
  )
}

function Review() {
  const [status, setStatus] = useState<SubmissionStatus>('submitted')
  const items = useLive(() => realtime.request('review.list', { status }), ['submissions'], [status])

  return (
    <Page narrow>
      <PageHeader
        kicker="panitia"
        title="Review tugas"
        description="Kuis dinilai otomatis; di sini hanya tugas yang perlu dinilai panitia."
      />
      <div {...stylex.props(styles.tabs)} role="tablist">
        {FILTERS.map((f) => (
          <button
            key={f.status}
            type="button"
            role="tab"
            aria-selected={status === f.status}
            {...stylex.props(styles.tab, status === f.status && styles.tabActive)}
            onClick={() => setStatus(f.status)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {items.loading ? (
        <LoadingState />
      ) : items.error ? (
        <ErrorState message={items.error} />
      ) : !items.data?.length ? (
        <EmptyState
          icon="task_alt"
          title={status === 'submitted' ? 'Semua tugas sudah direview' : 'Tidak ada data'}
        />
      ) : (
        <div {...stylex.props(styles.list)}>
          {items.data.map((item) => (
            <ReviewCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </Page>
  )
}

export default function ReviewRoute() {
  return <RequireAuth staffOnly>{() => <Review />}</RequireAuth>
}
