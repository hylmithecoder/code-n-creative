'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Alert } from '@/components/Alert'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { Page, PageHeader } from '@/components/Page'
import { Panel } from '@/components/Panel'
import { Progress } from '@/components/Progress'
import { RequireAuth } from '@/components/RequireAuth'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { errorMessage } from '@/lib/hooks/useAsync'
import { useLive } from '@/lib/hooks/useLive'
import { realtime } from '@/lib/realtime/client'
import { formatDateTime, isPastDue, sessionSlug } from '@/lib/camp'
import { ProfileModal } from '@/components/ProfileModal'
import { GitHubIcon } from '@/components/GitHubIcon'
import type { Profile } from '@/lib/supabase/scheme'
import { TEAM_MAX_MEMBERS } from '@/lib/supabase/scheme'

const MOBILE = '@media (max-width: 860px)'

const styles = stylex.create({
  pad: {
    padding: 20,
  },
  padTopOnly: {
    paddingBottom: 0,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: { default: 'minmax(0, 1.4fr) minmax(0, 1fr)', [MOBILE]: '1fr' },
    gap: 20,
    alignItems: 'start',
  },
  column: {
    display: 'flex',
    flexDirection: 'column',
    gap: 20,
    minWidth: 0,
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  pathItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    paddingBlock: 16,
    paddingInline: 20,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
  },
  firstItem: {
    borderTopWidth: 0,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: 600,
    color: colors.text,
  },
  itemMeta: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  itemDesc: {
    fontSize: 14,
    lineHeight: 1.5,
    color: colors.textDim,
  },
  teamName: {
    fontFamily: fonts.mono,
    fontSize: 18,
    fontWeight: 700,
    color: colors.text,
  },
  memberList: {
    listStyle: 'none',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    fontSize: 14,
    color: colors.textDim,
  },
  memberRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  memberIcon: {
    color: colors.textMuted,
  },
  sessionLink: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    paddingBlock: 14,
    paddingInline: 20,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    backgroundColor: {
      default: 'transparent',
      ':hover': colors.surfaceRaised,
    },
  },
  stats: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
    gap: 1,
    backgroundColor: colors.line,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.lg,
    overflow: 'hidden',
  },
  stat: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    padding: { default: 20, '@media (max-width: 520px)': 14 },
    backgroundColor: colors.surface,
  },
  statLabel: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  statValue: {
    fontFamily: fonts.mono,
    fontSize: 26,
    fontWeight: 700,
    letterSpacing: '-0.03em',
    color: colors.text,
  },
})

function Dashboard({ profile }: { profile: Profile }) {
  const [enrollError, setEnrollError] = useState<string | null>(null)
  const [busyPath, setBusyPath] = useState<string | null>(null)
  const [editProfileOpen, setEditProfileOpen] = useState(false)

  const state = useLive(
    async () => {
      const [teams, paths, progress, submissions, sessions] = await Promise.all([
        realtime.request('teams.list'),
        realtime.request('paths.list', { activeOnly: true }),
        realtime.request('progress.mine'),
        realtime.request('submissions.mine'),
        realtime.request('sessions.list', { scope: 'mine' }),
      ])
      return {
        team: teams.find((t) => t.members.some((m) => m.id === profile.id)) ?? null,
        paths,
        progress,
        submissions: new Map(submissions.map((s) => [s.exercise_id, s])),
        sessions,
      }
    },
    ['teams', 'team_members', 'learning_paths', 'path_enrollments', 'camp_sessions', 'exercises', 'submissions', 'certificates'],
    [profile.id]
  )

  async function enroll(pathId: string) {
    setBusyPath(pathId)
    setEnrollError(null)
    try {
      await realtime.request('path.enroll', { pathId })
    } catch (err) {
      setEnrollError(errorMessage(err))
    }
    setBusyPath(null)
  }

  if (state.loading) return <LoadingState />
  if (state.error || !state.data) return <Page><ErrorState message={state.error ?? 'Gagal memuat data.'} /></Page>

  const { team, paths, progress, submissions, sessions } = state.data
  const enrolledIds = new Set(progress.map((p) => p.path_id))
  const otherPaths = paths.filter((p) => !enrolledIds.has(p.id))
  const allExercises = sessions.flatMap((s) => s.exercises)
  const approved = allExercises.filter((e) => submissions.get(e.id)?.status === 'approved').length
  const todo = allExercises.filter((e) => {
    const status = submissions.get(e.id)?.status
    return status !== 'approved' && status !== 'submitted' && !isPastDue(e)
  }).length
  const now = new Date().toISOString()
  const upcoming = sessions.filter((s) => (s.ends_at ?? s.starts_at) >= now).slice(0, 4)

  const githubHref = profile.github_url
    ? profile.github_url.startsWith('http')
      ? profile.github_url
      : `https://github.com/${profile.github_url.replace(/^@/, '')}`
    : null

  return (
    <>
    <Page>
      <PageHeader
        kicker="dashboard"
        title={`Halo, ${profile.full_name.split(' ')[0]}`}
        description={
          <span>
            {profile.nim ?? ''}{profile.nim ? ' · ' : ''}{profile.institution}
            {githubHref && (
              <>
                {' · '}
                <a
                  href={githubHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    color: '#60a5fa',
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <GitHubIcon size={14} />
                  <span>{profile.github_url?.replace(/^https?:\/\/github\.com\//, '@')}</span>
                </a>
              </>
            )}
          </span>
        }
        actions={
          <Button
            variant="secondary"
            size="sm"
            icon="edit"
            onClick={() => setEditProfileOpen(true)}
          >
            Edit Profil
          </Button>
        }
      />

      <div {...stylex.props(styles.stats)}>
        <div {...stylex.props(styles.stat)}>
          <span {...stylex.props(styles.statLabel)}>Latihan lulus</span>
          <span {...stylex.props(styles.statValue)}>{approved}</span>
        </div>
        <div {...stylex.props(styles.stat)}>
          <span {...stylex.props(styles.statLabel)}>Perlu dikerjakan</span>
          <span {...stylex.props(styles.statValue)}>{todo}</span>
        </div>
        <div {...stylex.props(styles.stat)}>
          <span {...stylex.props(styles.statLabel)}>Path diikuti</span>
          <span {...stylex.props(styles.statValue)}>{progress.length}</span>
        </div>
      </div>

      <div {...stylex.props(styles.grid)}>
        <div {...stylex.props(styles.column)}>
          <Panel
            title="Learning path saya"
            actions={
              progress.length > 0 && (
                <Button variant="ghost" size="sm" href="/sertifikat" trailingIcon="arrow_forward">
                  Sertifikat
                </Button>
              )
            }
            flush
          >
            {progress.length === 0 ? (
              <div {...stylex.props(styles.pad)}>
                <EmptyState
                  icon="route"
                  title="Belum ada path"
                  description="Pilih path di bawah supaya jadwal dan latihannya muncul."
                />
              </div>
            ) : (
              progress.map((p, i) => (
                <div key={p.path_id} {...stylex.props(styles.pathItem, i === 0 && styles.firstItem)}>
                  <div {...stylex.props(styles.row)}>
                    <span {...stylex.props(styles.itemTitle)}>{p.path_title}</span>
                    {p.certificate_id ? (
                      <Badge tone="success">Sertifikat terbit</Badge>
                    ) : p.approved_count >= p.min_required ? (
                      <Badge tone="brand">Siap diklaim</Badge>
                    ) : (
                      <span {...stylex.props(styles.itemMeta)}>
                        {p.approved_count}/{p.min_required} lulus
                      </span>
                    )}
                  </div>
                  <Progress value={p.approved_count} max={p.min_required} />
                </div>
              ))
            )}
          </Panel>

          {otherPaths.length > 0 && (
            <Panel title="Path lain yang tersedia" flush>
              {enrollError && (
                <div {...stylex.props(styles.pad, styles.padTopOnly)}>
                  <Alert type="error">{enrollError}</Alert>
                </div>
              )}
              {otherPaths.map((path, i) => (
                <div key={path.id} {...stylex.props(styles.pathItem, i === 0 && styles.firstItem)}>
                  <div {...stylex.props(styles.row)}>
                    <span {...stylex.props(styles.itemTitle)}>{path.title}</span>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon="add"
                      disabled={busyPath === path.id}
                      onClick={() => enroll(path.id)}
                    >
                      Ikuti
                    </Button>
                  </div>
                  {path.description && <p {...stylex.props(styles.itemDesc)}>{path.description}</p>}
                  <span {...stylex.props(styles.itemMeta)}>
                    sertifikat: {path.min_exercises_for_certificate} latihan lulus
                  </span>
                </div>
              ))}
            </Panel>
          )}
        </div>

        <div {...stylex.props(styles.column)}>
          <Panel
            title="Tim"
            actions={
              <Button variant="ghost" size="sm" href="/tim" trailingIcon="arrow_forward">
                {team ? 'Kelola' : 'Cari tim'}
              </Button>
            }
          >
            {team ? (
              <>
                <div {...stylex.props(styles.row)}>
                  <span {...stylex.props(styles.teamName)}>{team.name}</span>
                  <Badge tone={team.members.length >= TEAM_MAX_MEMBERS ? 'neutral' : 'info'}>
                    {team.members.length}/{TEAM_MAX_MEMBERS}
                  </Badge>
                </div>
                <ul {...stylex.props(styles.memberList)}>
                  {team.members.map((m) => (
                    <li key={m.id} {...stylex.props(styles.memberRow)}>
                      <Icon
                        name={m.id === team.leader_id ? 'star' : 'person'}
                        size={16}
                        filled={m.id === team.leader_id}
                        xstyle={styles.memberIcon}
                      />
                      {m.full_name}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <EmptyState
                icon="group_add"
                title="Belum punya tim"
                description={`Buat tim baru atau gabung tim yang masih butuh anggota (maks ${TEAM_MAX_MEMBERS}).`}
                action={
                  <Button size="sm" href="/tim" icon="groups">
                    Buka halaman tim
                  </Button>
                }
              />
            )}
          </Panel>

          <Panel
            title="Jadwal terdekat"
            actions={
              <Button variant="ghost" size="sm" href="/jadwal" trailingIcon="arrow_forward">
                Semua
              </Button>
            }
            flush
          >
            {upcoming.length === 0 ? (
              <div {...stylex.props(styles.pad)}>
                <EmptyState icon="calendar_month" title="Belum ada jadwal" />
              </div>
            ) : (
              upcoming.map((s, i) => (
                <Link
                  key={s.id}
                  href={`/jadwal/${sessionSlug(s, sessions)}`}
                  {...stylex.props(styles.sessionLink, i === 0 && styles.firstItem)}
                >
                  <span {...stylex.props(styles.itemTitle)}>{s.title}</span>
                  <span {...stylex.props(styles.itemMeta)}>
                    {formatDateTime(s.starts_at)}
                    {s.exercises.length > 0 ? ` · ${s.exercises.length} latihan` : ''}
                  </span>
                </Link>
              ))
            )}
          </Panel>
        </div>
      </div>
    </Page>
    <ProfileModal
      open={editProfileOpen}
      profile={profile}
      onClose={() => setEditProfileOpen(false)}
    />
    </>
  )
}

export default function DashboardPage() {
  return <RequireAuth>{(profile) => <Dashboard profile={profile} />}</RequireAuth>
}
