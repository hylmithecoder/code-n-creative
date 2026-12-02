'use client'

import React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Alert } from '@/components/Alert'
import { Badge, SubmissionBadge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { MarkdownContent } from '@/components/MarkdownContent'
import { Page, PageHeader } from '@/components/Page'
import { Panel } from '@/components/Panel'
import { RequireAuth } from '@/components/RequireAuth'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { useLive } from '@/lib/hooks/useLive'
import { realtime } from '@/lib/realtime/client'
import { findSessionBySlug, formatDateTime, isPastDue } from '@/lib/camp'
import type { Profile } from '@/lib/supabase/scheme'

const styles = stylex.create({
  topRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  metaStrip: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
  },
  metaItem: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.textDim,
  },
  locationLink: {
    color: colors.sky,
    textDecoration: 'underline',
    overflowWrap: 'anywhere',
  },
  readingLocked: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.textMuted,
  },
  exercises: {
    listStyle: 'none',
  },
  exercise: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    paddingInline: 20,
    paddingBlock: 14,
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
  emptyPad: {
    padding: 20,
  },
  readingHint: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  readingWrap: {
    borderRadius: radii.md,
  },
})

function extractSlug(pathname: string): string {
  const segment = pathname.replace(/^\/jadwal\/?/, '').split('/')[0] ?? ''
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

function ScheduleDetail({ profile, isStaff }: { profile: Profile; isStaff: boolean }) {
  const pathname = usePathname()
  const slug = extractSlug(pathname)

  const state = useLive(
    async () => {
      const [sessions, paths, submissions, attendedIds, team] = await Promise.all([
        realtime.request('sessions.list', { scope: isStaff ? 'all' : 'mine' }),
        realtime.request('paths.list', { activeOnly: false }),
        realtime.request('submissions.mine'),
        realtime.request('attendance.mine').catch(() => [] as string[]),
        realtime.request('team.progress').catch(() => null),
      ])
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
  if (state.error || !state.data) {
    return (
      <Page>
        <ErrorState message={state.error ?? 'Gagal memuat detail jadwal.'} />
      </Page>
    )
  }

  const { sessions, submissions, attended, pathTitles, teamSize, teamPassed } = state.data
  const session = findSessionBySlug(sessions, slug)

  if (!session) {
    return (
      <Page>
        <EmptyState
          icon="calendar_month"
          title="Jadwal tidak ditemukan"
          description="Sesi ini mungkin sudah dipindahkan atau belum tersedia untuk path kamu."
          action={
            <Button href="/jadwal" variant="secondary" icon="arrow_back">
              Kembali ke jadwal
            </Button>
          }
        />
      </Page>
    )
  }

  const start = new Date(session.starts_at)
  const dateLabel = start.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const timeRange = `${start.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}${
    session.ends_at
      ? `–${new Date(session.ends_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`
      : ''
  }`
  const isAttended = attended.has(session.id)
  const isUrl = /^https?:\/\//i.test(session.location.trim())
  const reading = session.reading
  const opensAt = reading ? formatDateTime(reading.opens_at) : null
  const notYetOpen = reading ? reading.opens_at > new Date().toISOString() : false

  return (
    <Page>
      <div {...stylex.props(styles.topRow)}>
        <Button href="/jadwal" variant="ghost" size="sm" icon="arrow_back">
          Semua jadwal
        </Button>
        {isStaff && (
          <Button
            href={`/admin/editor?entity=schedule&id=${session.id}`}
            variant="secondary"
            size="sm"
            icon="edit_note"
          >
            Edit jadwal
          </Button>
        )}
      </div>

      <PageHeader
        kicker={`${dateLabel} · ${timeRange}`}
        title={session.title}
        description={session.description || undefined}
        actions={
          !isAttended && !isStaff ? (
            <Button href="/absen" variant="secondary" size="sm" icon="qr_code_2">
              Input kode absen
            </Button>
          ) : undefined
        }
      />

      <div {...stylex.props(styles.metaStrip)}>
        <Badge tone={session.path_id ? 'brand' : 'neutral'}>
          {session.path_id ? pathTitles.get(session.path_id) ?? 'Path' : 'Semua path'}
        </Badge>
        {isAttended && <Badge tone="success">Hadir</Badge>}
        {session.location && (
          <span {...stylex.props(styles.metaItem)}>
            <Icon name="location_on" size={16} />
            {isUrl ? (
              <a
                href={session.location.trim()}
                target="_blank"
                rel="noopener noreferrer"
                {...stylex.props(styles.locationLink)}
              >
                {session.location}
              </a>
            ) : (
              session.location
            )}
          </span>
        )}
      </div>

      {reading && (
        <Panel
          title="Bacaan pra-pertemuan"
          actions={
            reading.content !== null && isStaff && notYetOpen && opensAt ? (
              <span {...stylex.props(styles.readingHint)}>Peserta bisa baca mulai {opensAt}</span>
            ) : undefined
          }
        >
          {reading.content === null ? (
            <p {...stylex.props(styles.readingLocked)}>
              <Icon name="lock" size={16} />
              Bacaan pra-pertemuan dibuka {opensAt} (H-{reading.open_days})
            </p>
          ) : (
            <div {...stylex.props(styles.readingWrap)}>
              {isStaff && notYetOpen && opensAt && (
                <Alert type="info">
                  Bacaan ini masih terkunci untuk peserta hingga {opensAt} (H-{reading.open_days}).
                </Alert>
              )}
              <MarkdownContent>{reading.content}</MarkdownContent>
            </div>
          )}
        </Panel>
      )}

      <Panel title={`Latihan & kuis (${session.exercises.length})`} flush={session.exercises.length > 0}>
        {session.exercises.length === 0 ? (
          <div {...stylex.props(styles.emptyPad)}>
            <EmptyState
              icon="assignment"
              title="Belum ada latihan"
              description="Latihan untuk sesi ini belum dipublikasikan."
            />
          </div>
        ) : (
          <ul {...stylex.props(styles.exercises)}>
            {session.exercises.map((e, i) => (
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
                      {e.exercise_type === 'quiz'
                        ? 'kuis'
                        : e.exercise_type === 'coding'
                          ? 'coding interaktif'
                          : 'tugas'}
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
      </Panel>
    </Page>
  )
}

export default function ScheduleDetailClient() {
  return (
    <RequireAuth>
      {(profile) => <ScheduleDetail profile={profile} isStaff={profile.role !== 'participant'} />}
    </RequireAuth>
  )
}
