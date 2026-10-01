'use client'

import React, { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Alert } from '@/components/Alert'
import { SubmissionBadge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { Icon } from '@/components/Icon'
import { Page, PageHeader } from '@/components/Page'
import { Panel } from '@/components/Panel'
import { TeamProgressPanel } from '@/components/TeamProgressPanel'
import { RequireAuth } from '@/components/RequireAuth'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { errorMessage } from '@/lib/hooks/useAsync'
import { useLive } from '@/lib/hooks/useLive'
import { realtime } from '@/lib/realtime/client'
import type { ExerciseDetail } from '@/lib/realtime/protocol'
import { formatDateTime, isPastDue } from '@/lib/camp'
import type { Profile } from '@/lib/supabase/scheme'
import { CodingWorkspace } from '@/components/CodingWorkspace'

const styles = stylex.create({
  meta: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 16,
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  metaItem: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
  },
  instructions: {
    fontSize: 15,
    lineHeight: 1.7,
    color: colors.textDim,
    whiteSpace: 'pre-line',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  statusRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  feedback: {
    display: 'flex',
    gap: 10,
    padding: 14,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    fontSize: 14,
    lineHeight: 1.55,
    color: colors.textDim,
  },
  feedbackIcon: {
    color: colors.textMuted,
  },
  score: {
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.textDim,
  },
  scoreValue: {
    color: colors.text,
    fontWeight: 700,
  },
  question: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    margin: 0,
    padding: 0,
    borderWidth: 0,
  },
  questionPrompt: {
    display: 'flex',
    gap: 10,
    fontSize: 15,
    fontWeight: 500,
    lineHeight: 1.5,
    color: colors.text,
    whiteSpace: 'pre-line',
  },
  questionNum: {
    fontFamily: fonts.mono,
    color: colors.sky,
    flexShrink: 0,
  },
  option: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    paddingInline: 14,
    paddingBlock: 12,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: {
      default: colors.line,
      ':hover': colors.lineStrong,
    },
    borderRadius: radii.md,
    fontSize: 14,
    color: colors.textDim,
    cursor: 'pointer',
  },
  optionChecked: {
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
    color: colors.text,
  },
  radio: {
    accentColor: colors.brand,
    width: 16,
    height: 16,
    flexShrink: 0,
  },
  drawNote: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 13,
    color: colors.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: colors.line,
  },
})

function SubmissionForm({ data }: { data: ExerciseDetail }) {
  const { exercise, submission } = data
  const [content, setContent] = useState(submission?.content ?? '')
  const [link, setLink] = useState(submission?.link_url ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const locked = submission?.status === 'approved' || isPastDue(exercise)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await realtime.request('exercise.submit', { exerciseId: exercise.id, content, linkUrl: link })
    } catch (err) {
      setError(errorMessage(err))
    }
    setSaving(false)
  }

  return (
    <form onSubmit={handleSubmit} {...stylex.props(styles.form)}>
      {error && <Alert type="error">{error}</Alert>}
      <Field
        label="Tautan"
        icon="link"
        optional
        hint="Repositori GitHub, deploy, Figma, dsb."
        inputProps={{
          type: 'url',
          placeholder: 'https://github.com/…',
          disabled: locked,
          value: link,
          onChange: (e) => setLink(e.target.value),
        }}
      />
      <Field
        label="Jawaban / catatan"
        optional
        multiline
        textareaProps={{
          rows: 6,
          disabled: locked,
          value: content,
          onChange: (e) => setContent(e.target.value),
        }}
      />
      {!locked && (
        <Button type="submit" icon="upload" disabled={saving}>
          {saving ? 'Mengirim…' : submission ? 'Kirim ulang' : 'Kumpulkan'}
        </Button>
      )}
    </form>
  )
}

function QuizForm({ data }: { data: ExerciseDetail }) {
  const { exercise, submission, questions } = data
  // Every attempt is a fresh random draw, so answers always start empty.
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const locked = submission?.status === 'approved' || isPastDue(exercise)
  const unanswered = questions.filter((q) => answers[q.id] === undefined).length

  async function doSubmit() {
    setSaving(true)
    setError(null)
    try {
      await realtime.request('quiz.submit', { exerciseId: exercise.id, answers })
    } catch (err) {
      setError(errorMessage(err))
    }
    setSaving(false)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (unanswered > 0) {
      setShowConfirm(true)
      return
    }
    await doSubmit()
  }

  if (questions.length === 0) {
    if (submission?.status === 'approved') return null
    if (isPastDue(exercise)) return <Alert type="info">Kuis sudah ditutup.</Alert>
    return <EmptyState icon="quiz" title="Soal belum tersedia" />
  }

  return (
    <>
    <form onSubmit={handleSubmit} {...stylex.props(styles.form)}>
      {error && <Alert type="error">{error}</Alert>}
      <p {...stylex.props(styles.drawNote)}>
        <Icon name="shuffle" size={16} />
        {exercise.questions_per_attempt
          ? `${questions.length} soal diundi untukmu dari bank soal. Urutan pilihan juga diacak per peserta.`
          : 'Urutan soal dan pilihan diacak untuk setiap peserta.'}
      </p>
      {questions.map((q, qi) => (
        <React.Fragment key={q.id}>
          {qi > 0 && <div {...stylex.props(styles.divider)} />}
          <fieldset {...stylex.props(styles.question)} disabled={locked}>
            <legend {...stylex.props(styles.questionPrompt)}>
              <span {...stylex.props(styles.questionNum)}>{String(qi + 1).padStart(2, '0')}</span>
              {q.prompt}
            </legend>
            {q.options.map((opt, oi) => {
              const checked = answers[q.id] === oi
              return (
                <label key={oi} {...stylex.props(styles.option, checked && styles.optionChecked)}>
                  <input
                    type="radio"
                    name={q.id}
                    checked={checked}
                    onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                    {...stylex.props(styles.radio)}
                  />
                  {opt}
                </label>
              )
            })}
          </fieldset>
        </React.Fragment>
      ))}
      {!locked && (
        <Button type="submit" icon="check" disabled={saving}>
          {saving ? 'Menilai…' : 'Kirim jawaban'}
        </Button>
      )}
    </form>
    <ConfirmDialog
      open={showConfirm}
      title="Kirim jawaban?"
      message={`${unanswered} soal belum dijawab. Tetap kirim?`}
      confirmLabel="Tetap kirim"
      cancelLabel="Periksa lagi"
      tone="primary"
      icon="quiz"
      busy={saving}
      onCancel={() => setShowConfirm(false)}
      onConfirm={async () => {
        setShowConfirm(false)
        await doSubmit()
      }}
    />
    </>
  )
}

function ExercisePage({ profile, id }: { profile: Profile; id: string }) {
  const state = useLive(
    () => realtime.request('exercise.detail', { id }),
    ['exercises', 'quiz_questions', 'submissions', 'camp_sessions'],
    [id, profile.id]
  )

  if (state.loading) return <LoadingState />
  if (state.error) return <Page><ErrorState message={state.error} /></Page>
  if (!state.data) {
    return (
      <Page>
        <EmptyState
          icon="assignment"
          title="Latihan tidak ditemukan"
          action={<Button href="/jadwal" variant="secondary" icon="arrow_back">Kembali ke jadwal</Button>}
        />
      </Page>
    )
  }

  const { exercise, submission } = state.data
  const isQuiz = exercise.exercise_type === 'quiz'

  return (
    <Page narrow={exercise.exercise_type !== 'coding'}>
      <div>
        <Button variant="ghost" size="sm" icon="arrow_back" href="/jadwal">
          Jadwal
        </Button>
      </div>
      <PageHeader kicker={isQuiz ? 'kuis' : 'tugas'} title={exercise.title} />

      <div {...stylex.props(styles.meta)}>
        {exercise.session && (
          <span {...stylex.props(styles.metaItem)}>
            <Icon name="calendar_month" size={16} />
            {exercise.session.title}
          </span>
        )}
        {exercise.due_at && (
          <span {...stylex.props(styles.metaItem)}>
            <Icon name="schedule" size={16} />
            {isPastDue(exercise) ? 'ditutup' : 'tenggat'} {formatDateTime(exercise.due_at)}
          </span>
        )}
        {isQuiz && (
          <span {...stylex.props(styles.metaItem)}>
            <Icon name="task_alt" size={16} />
            lulus ≥ {exercise.pass_score}
          </span>
        )}
      </div>

      {exercise.instructions && <p {...stylex.props(styles.instructions)}>{exercise.instructions}</p>}

      <Panel
        title={isQuiz ? 'Soal' : 'Pengumpulan'}
        actions={
          <div {...stylex.props(styles.statusRow)}>
            {submission?.score != null && (
              <span {...stylex.props(styles.score)}>
                skor <span {...stylex.props(styles.scoreValue)}>{Number(submission.score).toFixed(0)}</span>
              </span>
            )}
            <SubmissionBadge status={submission?.status} />
          </div>
        }
      >
        {submission?.feedback && (
          <div {...stylex.props(styles.feedback)}>
            <Icon name="rate_review" size={18} xstyle={styles.feedbackIcon} />
            <span>{submission.feedback}</span>
          </div>
        )}
        {isQuiz && submission?.status === 'rejected' && (
          <Alert type="info">
            Skor belum mencapai {exercise.pass_score}. Kerjakan ulang — kamu mendapat set soal baru.
          </Alert>
        )}
        {submission?.status === 'approved' && (
          <Alert type="success">{exercise.counts_for_certificate ? 'Latihan ini sudah lulus dan dihitung untuk sertifikat.' : 'Pemanasan ini sudah lulus. Progres kesiapanmu tercatat.'}</Alert>
        )}
        {isQuiz ? (
          // A new draw (after a failed attempt) gets a fresh form.
          <QuizForm key={state.data.questions.map((q) => q.id).join()} data={state.data} />
        ) : exercise.exercise_type === 'coding' ? (
          <CodingWorkspace data={state.data} userId={profile.id} />
        ) : (
          <SubmissionForm data={state.data} />
        )}
      </Panel>

      <TeamProgressPanel exerciseId={exercise.id} userId={profile.id} />
    </Page>
  )
}

function ExerciseRoute() {
  const id = useSearchParams().get('id') ?? ''
  return (
    <RequireAuth>
      {(profile) =>
        id ? (
          <ExercisePage key={id} profile={profile} id={id} />
        ) : (
          <Page>
            <EmptyState icon="assignment" title="Latihan tidak ditemukan" />
          </Page>
        )
      }
    </RequireAuth>
  )
}

// Static export: the exercise id comes from `?id=` and is read on the client.
export default function ExerciseRoutePage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <ExerciseRoute />
    </Suspense>
  )
}
