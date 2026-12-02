'use client'

import React from 'react'
import Link from 'next/link'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Badge, SubmissionBadge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { MarkdownContent } from '@/components/MarkdownContent'
import { Page, PageHeader } from '@/components/Page'
import { RequireAuth } from '@/components/RequireAuth'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { useLive } from '@/lib/hooks/useLive'
import { realtime } from '@/lib/realtime/client'
import { formatDateTime, isPastDue, sessionSlug } from '@/lib/camp'
import type { Profile } from '@/lib/supabase/scheme'
import type { SessionReading } from '@/lib/realtime/protocol'

const styles = stylex.create({
  list: {
    listStyle: 'none',
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  session: {
    display: 'grid',
    gridTemplateColumns: { default: '160px minmax(0, 1fr)', '@media (max-width: 720px)': '1fr' },
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.lg,
    overflow: 'hidden',
  },
  past: {
    opacity: 0.7,
  },
  when: {
    display: 'flex',
    flexDirection: { default: 'column', '@media (max-width: 720px)': 'row' },
    alignItems: { default: 'flex-start', '@media (max-width: 720px)': 'baseline' },
    gap: { default: 2, '@media (max-width: 720px)': 8 },
    padding: 20,
    backgroundColor: colors.bg,
    borderRightWidth: { default: 1, '@media (max-width: 720px)': 0 },
    borderBottomWidth: { default: 0, '@media (max-width: 720px)': 1 },
    borderStyle: 'solid',
    borderColor: colors.line,
  },
  day: {
    fontFamily: fonts.mono,
    fontSize: 28,
    fontWeight: 700,
    lineHeight: 1,
    color: colors.text,
  },
  month: {
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.sky,
  },
  time: {
    marginTop: { default: 8, '@media (max-width: 720px)': 0 },
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  body: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    padding: 20,
    minWidth: 0,
  },
  titleRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  titleGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
    minWidth: 0,
  },
  title: {
    fontSize: 17,
    fontWeight: 600,
    color: {
      default: colors.text,
      ':hover': colors.sky,
    },
  },
  desc: {
    fontSize: 14,
    lineHeight: 1.55,
    color: colors.textDim,
    whiteSpace: 'pre-line',
  },
  location: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 13,
    color: colors.textMuted,
  },
  locationLink: {
    color: colors.sky,
    textDecoration: 'underline',
    overflowWrap: 'anywhere',
  },
  exercises: {
    listStyle: 'none',
    marginTop: 6,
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
    paddingBlock: 12,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    backgroundColor: {
      default: 'transparent',
      ':hover': colors.surfaceRaised,
    },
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
  teamCount: {
    display: { default: 'inline-flex', '@media (max-width: 520px)': 'none' },
    alignItems: 'center',
    gap: 4,
    fontFamily: fonts.mono,
    fontSize: 11,
    color: colors.textMuted,
  },
  chevron: {
    color: colors.textMuted,
  },
  reading: {
    marginTop: 4,
    padding: 12,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.md,
    fontSize: 14,
    color: colors.textDim,
  },
  readingSummary: {
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.text,
  },
  readingBody: {
    marginTop: 12,
  },
  readingLocked: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.textMuted,
  },
})

function Reading({ reading, isStaff }: { reading: SessionReading; isStaff: boolean }) {
  const opensAt = formatDateTime(reading.opens_at)
  if (reading.content === null) {
    return (
      <p {...stylex.props(styles.reading, styles.readingLocked)}>
        <Icon name="lock" size={16} />
        Bacaan pra-pertemuan dibuka {opensAt} (H-{reading.open_days})
      </p>
    )
  }
  const notYetOpen = reading.opens_at > new Date().toISOString()
  const body = stylex.props(styles.readingBody)
  return (
    <details {...stylex.props(styles.reading)}>
      <summary {...stylex.props(styles.readingSummary)}>
        <Icon name="edit_note" size={16} />
        Bacaan pra-pertemuan
        {isStaff && notYetOpen && ` · peserta bisa baca mulai ${opensAt}`}
      </summary>
      <MarkdownContent className={body.className} style={body.style}>
        {reading.content}
      </MarkdownContent>
    </details>
  )
}

function Schedule({ profile, isStaff }: { profile: Profile; isStaff: boolean }) {
  const state = useLive(
    async () => {
      const [sessions, paths, submissions, attendedIds, team] = await Promise.all([
        realtime.request('sessions.list', { scope: isStaff ? 'all' : 'mine' }),
        realtime.request('paths.list', { activeOnly: false }),
        realtime.request('submissions.mine'),
        realtime.request('attendance.mine').catch(() => [] as string[]),
        // Team indicator is optional; never let it break the schedule.
        realtime.request('team.progress').catch(() => null),
      ])
      // exercise id → number of teammates who passed it
      const teamPassed = new Map<string, number>()
      team?.statuses.forEach((s) => {
        if (s.status === 'approved') teamPassed.set(s.exercise_id, (teamPassed.get(s.exercise_id) ?? 0) + 1)
      })
      return {
        sessions,
        teamSize: team?.members.length ?? 0,
        teamPassed,
        attended: new Set(attendedIds),
        submissions: new Map(submissions.map((s) => [s.exercise_id, s])),
        pathTitles: new Map(paths.map((p) => [p.id, p.title])),
      }
    },
    ['camp_sessions', 'session_readings', 'session_attendances', 'exercises', 'learning_paths', 'path_enrollments', 'submissions', 'team_progress', 'team_members'],
    [profile.id, isStaff]
  )

  if (state.loading) return <LoadingState />
  if (state.error || !state.data) return <Page><ErrorState message={state.error ?? 'Gagal memuat jadwal.'} /></Page>

  const { sessions, submissions, attended, pathTitles, teamSize, teamPassed } = state.data
  const now = new Date().toISOString()
  const warmups = sessions.flatMap(s => s.exercises).filter(e => !e.counts_for_certificate)
  const attendedCount = sessions.filter((s) => attended.has(s.id)).length

  return (
    <Page>
      <PageHeader
        kicker="jadwal"
        title="Jadwal & latihan"
        description="Jadwal untuk path yang kamu ikuti, ditambah sesi umum untuk semua peserta."
        actions={
          <Button href="/absen" variant="secondary" size="sm" icon="qr_code_2">
            Input kode absen
          </Button>
        }
      />
      {sessions.length > 0 && (
        <p {...stylex.props(styles.desc)}>
          Kehadiran pertemuan: {attendedCount}/{sessions.length} sesi hadir.
          {warmups.length > 0 &&
            ` · Kesiapan pemanasan: ${warmups.filter(e => submissions.get(e.id)?.status === 'approved').length}/${warmups.length} latihan lulus.`}
        </p>
      )}

      {sessions.length === 0 ? (
        <EmptyState
          icon="calendar_month"
          title="Belum ada jadwal"
          description="Ikuti learning path di dashboard, atau tunggu panitia mengumumkan jadwal."
        />
      ) : (
        <ol {...stylex.props(styles.list)}>
          {sessions.map((s) => {
            const date = new Date(s.starts_at)
            const isPast = (s.ends_at ?? s.starts_at) < now
            const detailHref = `/jadwal/${sessionSlug(s, sessions)}`
            const isUrl = /^https?:\/\//i.test(s.location.trim())
            return (
              <li key={s.id} {...stylex.props(styles.session, isPast && styles.past)}>
                <div {...stylex.props(styles.when)}>
                  <span {...stylex.props(styles.day)}>{date.getDate()}</span>
                  <span {...stylex.props(styles.month)}>
                    {date.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })}
                  </span>
                  <span {...stylex.props(styles.time)}>
                    {date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                    {s.ends_at &&
                      `–${new Date(s.ends_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`}
                  </span>
                </div>

                <div {...stylex.props(styles.body)}>
                  <div {...stylex.props(styles.titleRow)}>
                    <div {...stylex.props(styles.titleGroup)}>
                      <h2 {...stylex.props(styles.title)}>
                        <Link href={detailHref}>{s.title}</Link>
                      </h2>
                      <Badge tone={s.path_id ? 'brand' : 'neutral'}>
                        {s.path_id ? pathTitles.get(s.path_id) ?? 'Path' : 'Semua path'}
                      </Badge>
                      {attended.has(s.id) && <Badge tone="success">Hadir</Badge>}
                    </div>
                    <Button href={detailHref} variant="ghost" size="sm" trailingIcon="arrow_forward">
                      Detail
                    </Button>
                  </div>
                  {s.description && <p {...stylex.props(styles.desc)}>{s.description}</p>}
                  {s.location && (
                    <span {...stylex.props(styles.location)}>
                      <Icon name="location_on" size={16} />
                      {isUrl ? (
                        <a
                          href={s.location.trim()}
                          target="_blank"
                          rel="noopener noreferrer"
                          {...stylex.props(styles.locationLink)}
                        >
                          {s.location}
                        </a>
                      ) : (
                        s.location
                      )}
                    </span>
                  )}
                  {s.reading && <Reading reading={s.reading} isStaff={isStaff} />}

                  {s.exercises.length > 0 && (
                    <ul {...stylex.props(styles.exercises)}>
                      {s.exercises.map((e, i) => (
                        <li key={e.id}>
                          <Link
                            href={`/latihan?id=${e.id}`}
                            {...stylex.props(styles.exercise, i === 0 && styles.exerciseFirst)}
                          >
                            <Icon
                              name={e.exercise_type === 'quiz' ? 'quiz' : 'assignment'}
                              size={20}
                              xstyle={styles.exerciseIcon}
                            />
                            <span {...stylex.props(styles.exerciseInfo)}>
                              <span {...stylex.props(styles.exerciseTitle)}>{e.title}</span>
                              <span {...stylex.props(styles.exerciseMeta)}>
                                {e.exercise_type === 'quiz' ? 'kuis' : e.exercise_type === 'coding' ? 'coding interaktif' : 'tugas'}
                                {!e.counts_for_certificate && ' · pemanasan'}
                                {e.due_at && ` · ${isPastDue(e) ? 'ditutup' : 'tenggat'} ${formatDateTime(e.due_at)}`}
                              </span>
                            </span>
                            {teamSize > 1 && (
                              <span
                                {...stylex.props(styles.teamCount)}
                                title={`${teamPassed.get(e.id) ?? 0} dari ${teamSize} anggota tim sudah lulus`}
                              >
                                <Icon name="groups" size={14} />
                                {teamPassed.get(e.id) ?? 0}/{teamSize}
                              </span>
                            )}
                            <SubmissionBadge status={submissions.get(e.id)?.status} />
                            <Icon name="chevron_right" size={18} xstyle={styles.chevron} />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </Page>
  )
}

export default function ScheduleRoute() {
  return (
    <RequireAuth>
      {(profile) => <Schedule profile={profile} isStaff={profile.role !== 'participant'} />}
    </RequireAuth>
  )
}
