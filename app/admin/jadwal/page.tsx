'use client'

import React, { useState } from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Alert } from '@/components/Alert'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { Icon } from '@/components/Icon'
import { Modal } from '@/components/Modal'
import { Page, PageHeader } from '@/components/Page'
import { Panel } from '@/components/Panel'
import { RequireAuth } from '@/components/RequireAuth'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { errorMessage } from '@/lib/hooks/useAsync'
import { useLive } from '@/lib/hooks/useLive'
import { buildQrSvg, downloadQrPng } from '@/lib/qr'
import { realtime } from '@/lib/realtime/client'
import type { SessionWithExercises } from '@/lib/realtime/protocol'
import { formatDateTime } from '@/lib/camp'
import type { Exercise, ExerciseType, LearningPath } from '@/lib/supabase/scheme'
import { WarmupButton } from '@/components/WarmupButton'

const MOBILE = '@media (max-width: 860px)'
const MAX_OPTIONS = 6

const styles = stylex.create({
  layout: {
    display: 'grid',
    gridTemplateColumns: { default: 'minmax(0, 360px) minmax(0, 1fr)', [MOBILE]: '1fr' },
    gap: 20,
    alignItems: 'start',
  },
  sticky: {
    position: { default: 'sticky', [MOBILE]: 'static' },
    top: 132,
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  pair: {
    display: 'grid',
    gridTemplateColumns: { default: '1fr 1fr', '@media (max-width: 520px)': '1fr' },
    gap: 14,
  },
  sessions: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  sessionMeta: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 12,
    alignItems: 'center',
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  metaItem: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
  },
  exerciseList: {
    listStyle: 'none',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.md,
    overflow: 'hidden',
  },
  exercise: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    paddingInline: 14,
    paddingBlock: 10,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
  },
  exerciseFirst: {
    borderTopWidth: 0,
  },
  exerciseIcon: {
    color: colors.sky,
  },
  exerciseInfo: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
  },
  exerciseTitle: {
    fontSize: 14,
    fontWeight: 500,
    color: colors.text,
  },
  exerciseMeta: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  row: {
    display: 'flex',
    gap: 8,
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  builder: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
    padding: 16,
    borderRadius: radii.md,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
  },
  question: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomStyle: 'dashed',
    borderBottomColor: colors.line,
  },
  questionHead: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.sky,
  },
  option: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  optionInput: {
    flex: 1,
    minWidth: 0,
  },
  radio: {
    accentColor: colors.success,
    width: 16,
    height: 16,
    flexShrink: 0,
  },
  hint: {
    fontSize: 12,
    color: colors.textMuted,
  },
  qrGrid: {
    display: 'grid',
    gridTemplateColumns: { default: '220px minmax(0, 1fr)', '@media (max-width: 560px)': '1fr' },
    gap: 18,
    alignItems: 'start',
  },
  qrBox: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: radii.md,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
  },
  qrSvg: {
    width: '100%',
    maxWidth: 192,
    aspectRatio: '1 / 1',
    display: 'block',
  },
  urlBox: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  attendeeList: {
    listStyle: 'none',
    maxHeight: 240,
    overflowY: 'auto',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.md,
  },
  attendeeItem: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingInline: 12,
    paddingBlock: 8,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    fontSize: 13,
  },
})

function toIso(local: string) {
  return local ? new Date(local).toISOString() : null
}

interface DraftQuestion {
  prompt: string
  options: string[]
  correct: number
}

const emptyQuestion = (): DraftQuestion => ({ prompt: '', options: ['', ''], correct: 0 })

function QuizBuilder({ questions, onChange }: { questions: DraftQuestion[]; onChange: (q: DraftQuestion[]) => void }) {
  function patch(i: number, next: Partial<DraftQuestion>) {
    onChange(questions.map((q, qi) => (qi === i ? { ...q, ...next } : q)))
  }

  return (
    <div {...stylex.props(styles.builder)}>
      {questions.map((q, qi) => (
        <div key={qi} {...stylex.props(styles.question)}>
          <div {...stylex.props(styles.questionHead)}>
            <span>soal {String(qi + 1).padStart(2, '0')}</span>
            {questions.length > 1 && (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Hapus soal ${qi + 1}`}
                onClick={() => onChange(questions.filter((_, i) => i !== qi))}
              >
                <Icon name="delete" size={16} />
              </Button>
            )}
          </div>
          <Field
            label="Pertanyaan"
            multiline
            textareaProps={{ rows: 2, required: true, value: q.prompt, onChange: (e) => patch(qi, { prompt: e.target.value }) }}
          />
          {q.options.map((opt, oi) => (
            <div key={oi} {...stylex.props(styles.option)}>
              <input
                type="radio"
                name={`correct-${qi}`}
                checked={q.correct === oi}
                onChange={() => patch(qi, { correct: oi })}
                aria-label={`Jawaban benar: pilihan ${oi + 1}`}
                {...stylex.props(styles.radio)}
              />
              <div {...stylex.props(styles.optionInput)}>
                <Field
                  label={`Pilihan ${String.fromCharCode(65 + oi)}`}
                  inputProps={{
                    type: 'text',
                    required: true,
                    value: opt,
                    onChange: (e) =>
                      patch(qi, { options: q.options.map((o, i) => (i === oi ? e.target.value : o)) }),
                  }}
                />
              </div>
              {q.options.length > 2 && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Hapus pilihan ${oi + 1}`}
                  onClick={() =>
                    patch(qi, {
                      options: q.options.filter((_, i) => i !== oi),
                      correct: q.correct === oi ? 0 : q.correct > oi ? q.correct - 1 : q.correct,
                    })
                  }
                >
                  <Icon name="close" size={16} />
                </Button>
              )}
            </div>
          ))}
          <div {...stylex.props(styles.row)}>
            {q.options.length < MAX_OPTIONS && (
              <Button variant="ghost" size="sm" icon="add" onClick={() => patch(qi, { options: [...q.options, ''] })}>
                Pilihan
              </Button>
            )}
            <span {...stylex.props(styles.hint)}>Tandai radio pada jawaban yang benar.</span>
          </div>
        </div>
      ))}
      <Button variant="secondary" size="sm" icon="add" onClick={() => onChange([...questions, emptyQuestion()])}>
        Tambah soal
      </Button>
    </div>
  )
}

function ExerciseForm({ sessionId, onDone, onCancel }: { sessionId: string; onDone: () => void; onCancel: () => void }) {
  const [title, setTitle] = useState('')
  const [type, setType] = useState<ExerciseType>('submission')
  const [instructions, setInstructions] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [passScore, setPassScore] = useState('70')
  const [perAttempt, setPerAttempt] = useState('')
  const [questions, setQuestions] = useState<DraftQuestion[]>([emptyQuestion()])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await realtime.request('exercise.create', {
        sessionId,
        title,
        instructions,
        type,
        dueAt: toIso(dueAt),
        passScore: Number(passScore),
        questionsPerAttempt: type === 'quiz' && perAttempt ? Number(perAttempt) : null,
        questions: type === 'quiz' ? questions : [],
      })
      onDone()
    } catch (err) {
      setError(errorMessage(err))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} {...stylex.props(styles.form, styles.builder)}>
      {error && <Alert type="error">{error}</Alert>}
      <div {...stylex.props(styles.pair)}>
        <Field
          label="Judul latihan"
          inputProps={{ type: 'text', required: true, autoFocus: true, value: title, onChange: (e) => setTitle(e.target.value) }}
        />
        <Field
          label="Tipe"
          options={[
            { value: 'submission', label: 'Tugas (dinilai panitia)' },
            { value: 'quiz', label: 'Kuis pilihan ganda (otomatis)' },
          ]}
          selectProps={{ value: type, onChange: (e) => setType(e.target.value as ExerciseType) }}
        />
      </div>
      <Field
        label="Instruksi"
        multiline
        textareaProps={{ rows: 4, value: instructions, onChange: (e) => setInstructions(e.target.value) }}
      />
      <div {...stylex.props(styles.pair)}>
        <Field
          label="Tenggat"
          optional
          inputProps={{ type: 'datetime-local', value: dueAt, onChange: (e) => setDueAt(e.target.value) }}
        />
        {type === 'quiz' && (
          <Field
            label="Nilai lulus (0–100)"
            inputProps={{ type: 'number', min: 0, max: 100, required: true, value: passScore, onChange: (e) => setPassScore(e.target.value) }}
          />
        )}
      </div>
      {type === 'quiz' && (
        <Field
          label="Soal per peserta"
          optional
          hint={`Diundi acak dari bank (${questions.length} soal). Kosongkan = semua soal, tetap diacak. Gagal → set baru.`}
          inputProps={{
            type: 'number',
            min: 1,
            max: questions.length,
            placeholder: String(questions.length),
            value: perAttempt,
            onChange: (e) => setPerAttempt(e.target.value),
          }}
        />
      )}
      {type === 'quiz' && <QuizBuilder questions={questions} onChange={setQuestions} />}
      <div {...stylex.props(styles.row)}>
        <Button type="submit" icon="check" disabled={saving}>
          {saving ? 'Menyimpan…' : 'Simpan latihan'}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Batal
        </Button>
      </div>
    </form>
  )
}

function AttendanceModal({
  session,
  open,
  onClose,
}: {
  session: SessionWithExercises
  open: boolean
  onClose: () => void
}) {
  const info = useLive(
    async () => {
      if (!open) return null
      const [att, participants] = await Promise.all([
        realtime.request('attendance.session.get', { sessionId: session.id }),
        realtime.request('participants.list').catch(() => []),
      ])
      return { att, participants }
    },
    ['session_attendances', 'session_attendance_tokens'],
    [session.id, open]
  )

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [manualUserId, setManualUserId] = useState('')

  if (!open) return null

  const att = info.data?.att
  const participants = info.data?.participants ?? []
  const attendedSet = new Set(att?.attendees.map((a) => a.user_id) ?? [])
  const notYetAttended = participants.filter((p) => !attendedSet.has(p.id))

  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const url = att?.token ? `${origin}/absen?kode=${encodeURIComponent(att.token)}` : ''
  const qr = url ? buildQrSvg(url, 2) : null

  async function configure(opts: { isOpen?: boolean; regenerate?: boolean }) {
    setBusy(true)
    setError(null)
    try {
      await realtime.request('attendance.session.configure', { sessionId: session.id, ...opts })
    } catch (err) {
      setError(errorMessage(err))
    }
    setBusy(false)
  }

  async function setParticipant(userId: string, present: boolean) {
    if (!userId) return
    setBusy(true)
    setError(null)
    try {
      await realtime.request('attendance.session.setParticipant', { sessionId: session.id, userId, present })
      if (present) setManualUserId('')
    } catch (err) {
      setError(errorMessage(err))
    }
    setBusy(false)
  }

  async function copyLink() {
    if (!url) return
    await navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidth={680}
      title={`Absensi · ${session.title}`}
      header={
        att && (
          <div {...stylex.props(styles.row)} style={{ marginTop: 6 }}>
            <Badge tone={att.is_open ? 'success' : 'warning'}>
              {att.is_open ? 'Absensi Dibuka' : 'Absensi Ditutup'}
            </Badge>
            <span {...stylex.props(styles.hint)}>{att.attendees.length} peserta hadir</span>
          </div>
        )
      }
    >
      {info.loading && !att ? (
        <LoadingState />
      ) : info.error ? (
        <ErrorState message={info.error} />
      ) : att ? (
        <>
          {error && <Alert type="error">{error}</Alert>}

          <div {...stylex.props(styles.qrGrid)}>
            <div {...stylex.props(styles.qrBox)}>
              {qr && (
                <svg
                  viewBox={`0 0 ${qr.viewBoxSize} ${qr.viewBoxSize}`}
                  shapeRendering="crispEdges"
                  {...stylex.props(styles.qrSvg)}
                >
                  <rect width={qr.viewBoxSize} height={qr.viewBoxSize} fill="#FFFFFF" />
                  <path d={qr.path} fill="#111111" />
                </svg>
              )}
              <Button
                size="sm"
                variant="secondary"
                icon="download"
                onClick={() => downloadQrPng(url, `qr-absen-${session.id.slice(0, 8)}.png`)}
              >
                Unduh QR (PNG)
              </Button>
            </div>

            <div {...stylex.props(styles.urlBox)}>
              <Field
                label="Tautan absensi otomatis"
                hint="Peserta yang membuka tautan ini atau memindai QR akan langsung tercatat hadir."
                inputProps={{
                  type: 'text',
                  readOnly: true,
                  value: url,
                  onFocus: (e) => e.currentTarget.select(),
                }}
              />
              <div {...stylex.props(styles.row)}>
                <Button size="sm" icon={copied ? 'check' : 'content_copy'} onClick={() => void copyLink()}>
                  {copied ? 'Tautan disalin!' : 'Salin link absen'}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={att.is_open ? 'lock' : 'lock_open'}
                  disabled={busy}
                  onClick={() => void configure({ isOpen: !att.is_open })}
                >
                  {att.is_open ? 'Tutup absensi' : 'Buka absensi'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon="refresh"
                  disabled={busy}
                  onClick={() => void configure({ regenerate: true })}
                >
                  Ganti QR / link
                </Button>
              </div>
            </div>
          </div>

          <div {...stylex.props(styles.form)}>
            <div {...stylex.props(styles.row)} style={{ justifyContent: 'space-between' }}>
              <span {...stylex.props(styles.exerciseTitle)}>
                Daftar hadir ({att.attendees.length})
              </span>
            </div>

            {notYetAttended.length > 0 && (
              <div {...stylex.props(styles.row)}>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <Field
                    label="Catat hadir manual"
                    options={[
                      { value: '', label: '— Pilih peserta —' },
                      ...notYetAttended.map((p) => ({
                        value: p.id,
                        label: `${p.full_name}${p.nim ? ` (${p.nim})` : ''}`,
                      })),
                    ]}
                    selectProps={{ value: manualUserId, onChange: (e) => setManualUserId(e.target.value) }}
                  />
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  icon="how_to_reg"
                  disabled={busy || !manualUserId}
                  onClick={() => void setParticipant(manualUserId, true)}
                >
                  Tandai hadir
                </Button>
              </div>
            )}

            {att.attendees.length === 0 ? (
              <p {...stylex.props(styles.hint)}>Belum ada peserta yang melakukan absensi di sesi ini.</p>
            ) : (
              <ul {...stylex.props(styles.attendeeList)}>
                {att.attendees.map((a, i) => (
                  <li
                    key={a.user_id}
                    {...stylex.props(styles.attendeeItem, i === 0 && styles.exerciseFirst)}
                  >
                    <div>
                      <div {...stylex.props(styles.exerciseTitle)}>
                        {a.profile?.full_name ?? a.user_id}
                      </div>
                      <div {...stylex.props(styles.exerciseMeta)}>
                        {a.profile?.nim ? `NIM ${a.profile.nim} · ` : ''}
                        {formatDateTime(a.checked_in_at)}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Hapus kehadiran"
                      title="Hapus kehadiran"
                      disabled={busy}
                      onClick={() => void setParticipant(a.user_id, false)}
                    >
                      <Icon name="delete" size={16} />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      ) : null}
    </Modal>
  )
}

function SessionCard({ session, pathTitle }: { session: SessionWithExercises; pathTitle: string }) {
  const [adding, setAdding] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<{ title: string; message?: string; action: () => Promise<unknown> } | null>(null)

  async function execute(run: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await run()
    } catch (err) {
      setError(errorMessage(err))
    }
    setBusy(false)
  }

  const togglePublish = (e: Exercise) =>
    execute(() => realtime.request('exercise.setPublished', { id: e.id, version: e.version, published: !e.is_published }))

  return (
    <>
    <Panel
      title={session.title}
      actions={
        <div {...stylex.props(styles.row)}>
        <Button variant="secondary" size="sm" icon="qr_code_2" onClick={() => setQrOpen(true)}>
          Absensi & QR
        </Button>
        <Button variant="ghost" size="sm" href={`/admin/editor?entity=schedule&id=${session.id}`}>Edit</Button>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Hapus jadwal"
          title="Hapus jadwal"
          onClick={() =>
            setPending({
              title: `Hapus jadwal "${session.title}"?`,
              message: 'Jadwal yang masih berisi latihan atau kehadiran tidak dapat dihapus. Gunakan arsip melalui menu Edit.',
              action: () => realtime.request('session.delete', { id: session.id, version: session.version }),
            })
          }
        >
          <Icon name="delete" size={18} />
        </Button>
        </div>
      }
    >
      <div {...stylex.props(styles.sessionMeta)}>
        <span {...stylex.props(styles.metaItem)}>
          <Icon name="calendar_month" size={16} />
          {formatDateTime(session.starts_at)}
        </span>
        {session.location && (
          <span {...stylex.props(styles.metaItem)}>
            <Icon name="location_on" size={16} />
            {session.location}
          </span>
        )}
        <Badge tone={session.path_id ? 'brand' : 'neutral'}>{pathTitle}</Badge>
      </div>
      {error && <Alert type="error">{error}</Alert>}

      {session.exercises.length > 0 && (
        <ul {...stylex.props(styles.exerciseList)}>
          {session.exercises.map((e, i) => (
            <li key={e.id} {...stylex.props(styles.exercise, i === 0 && styles.exerciseFirst)}>
              <Icon name={e.exercise_type === 'quiz' ? 'quiz' : 'assignment'} size={20} xstyle={styles.exerciseIcon} />
              <span {...stylex.props(styles.exerciseInfo)}>
                <span {...stylex.props(styles.exerciseTitle)}>{e.title}</span>
                <span {...stylex.props(styles.exerciseMeta)}>
                  {e.exercise_type === 'quiz'
                    ? `kuis${e.questions_per_attempt ? ` · ${e.questions_per_attempt} soal acak` : ''} · lulus ≥ ${e.pass_score}`
                    : e.exercise_type === 'coding' ? 'coding interaktif' : 'tugas'}
                  {!e.counts_for_certificate && ' · pemanasan'}
                  {e.due_at && ` · tenggat ${formatDateTime(e.due_at)}`}
                </span>
              </span>
              {!e.is_published && <Badge tone="warning">Draft</Badge>}
              <Button variant="ghost" size="sm" href={`/admin/editor?entity=exercise&id=${e.id}`}>Edit</Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={e.is_published ? 'Sembunyikan dari peserta' : 'Terbitkan'}
                title={e.is_published ? 'Sembunyikan dari peserta' : 'Terbitkan'}
                onClick={() => togglePublish(e)}
              >
                <Icon name={e.is_published ? 'visibility' : 'visibility_off'} size={18} />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Hapus latihan"
                title="Hapus latihan"
                onClick={() =>
                  setPending({
                    title: `Hapus latihan "${e.title}"?`,
                    message: 'Latihan yang sudah dikerjakan tidak dapat dihapus. Gunakan arsip melalui menu Edit.',
                    action: () => realtime.request('exercise.delete', { id: e.id, version: e.version }),
                  })
                }
              >
                <Icon name="delete" size={18} />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <ExerciseForm
          sessionId={session.id}
          onCancel={() => setAdding(false)}
          onDone={() => setAdding(false)}
        />
      ) : (
        <div>
          <Button variant="secondary" size="sm" icon="add" href={`/admin/editor?entity=exercise&session=${session.id}`}>
            Tambah latihan
          </Button>
          <WarmupButton sessionId={session.id}/>
        </div>
      )}
    </Panel>
    <ConfirmDialog
      open={pending !== null}
      title={pending?.title ?? ''}
      message={pending?.message}
      confirmLabel="Ya, hapus"
      cancelLabel="Batal"
      tone="danger"
      icon="delete"
      busy={busy}
      onCancel={() => setPending(null)}
      onConfirm={async () => {
        const action = pending?.action
        setPending(null)
        if (action) await execute(action)
      }}
    />
    <AttendanceModal session={session} open={qrOpen} onClose={() => setQrOpen(false)} />
    </>
  )
}

function SessionForm({ paths }: { paths: LearningPath[] }) {
  const [title, setTitle] = useState('')
  const [pathId, setPathId] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await realtime.request('session.create', {
        title,
        pathId: pathId || null,
        startsAt: toIso(startsAt) ?? '',
        endsAt: toIso(endsAt),
        location,
        description,
      })
      setTitle('')
      setDescription('')
    } catch (err) {
      setError(errorMessage(err))
    }
    setSaving(false)
  }

  return (
    <Panel title="Jadwal baru">
      <form onSubmit={handleSubmit} {...stylex.props(styles.form)}>
        {error && <Alert type="error">{error}</Alert>}
        <Field
          label="Judul sesi"
          inputProps={{ type: 'text', required: true, placeholder: 'Pertemuan 1: Dasar HTML', value: title, onChange: (e) => setTitle(e.target.value) }}
        />
        <Field
          label="Path"
          options={[{ value: '', label: 'Semua path' }, ...paths.map((p) => ({ value: p.id, label: p.title }))]}
          selectProps={{ value: pathId, onChange: (e) => setPathId(e.target.value) }}
        />
        <Field
          label="Mulai"
          inputProps={{ type: 'datetime-local', required: true, value: startsAt, onChange: (e) => setStartsAt(e.target.value) }}
        />
        <Field
          label="Selesai"
          optional
          inputProps={{ type: 'datetime-local', min: startsAt, value: endsAt, onChange: (e) => setEndsAt(e.target.value) }}
        />
        <Field
          label="Lokasi / tautan meeting"
          icon="location_on"
          optional
          inputProps={{ type: 'text', value: location, onChange: (e) => setLocation(e.target.value) }}
        />
        <Field
          label="Deskripsi"
          optional
          multiline
          textareaProps={{ rows: 3, value: description, onChange: (e) => setDescription(e.target.value) }}
        />
        <Button type="submit" icon="add" disabled={saving}>
          {saving ? 'Menyimpan…' : 'Tambah jadwal'}
        </Button>
      </form>
    </Panel>
  )
}

function AdminSchedule() {
  const state = useLive(
    async () => {
      const [sessions, paths] = await Promise.all([
        realtime.request('sessions.list', { scope: 'all' }),
        realtime.request('paths.list', { activeOnly: false }),
      ])
      return { sessions, paths }
    },
    ['camp_sessions', 'exercises', 'learning_paths'],
    []
  )

  if (state.loading) return <LoadingState />
  if (state.error || !state.data) return <Page><ErrorState message={state.error ?? 'Gagal memuat jadwal.'} /></Page>

  const pathTitles = new Map(state.data.paths.map((p) => [p.id, p.title]))

  return (
    <Page>
      <PageHeader
        kicker="panitia"
        title="Jadwal & latihan"
        description="Kelola materi, coding interaktif, tugas, dan kuis dalam setiap jadwal."
        actions={<Button variant="secondary" href="/admin/konten">Semua konten & arsip</Button>}
      />
      <div {...stylex.props(styles.layout)}>
        <div {...stylex.props(styles.sticky)}>
          <SessionForm paths={state.data.paths.filter((p) => p.is_active)} />
        </div>
        <div {...stylex.props(styles.sessions)}>
          {state.data.sessions.length === 0 ? (
            <EmptyState icon="calendar_month" title="Belum ada jadwal" description="Buat jadwal pertama di panel kiri." />
          ) : (
            state.data.sessions.map((s) => (
              <SessionCard
                key={s.id}
                session={s}
                pathTitle={s.path_id ? pathTitles.get(s.path_id) ?? 'Path' : 'Semua path'}
              />
            ))
          )}
        </div>
      </div>
    </Page>
  )
}

export default function AdminScheduleRoute() {
  return <RequireAuth staffOnly>{() => <AdminSchedule />}</RequireAuth>
}
