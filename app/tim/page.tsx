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
import { Page, PageHeader } from '@/components/Page'
import { Panel } from '@/components/Panel'
import { RequireAuth } from '@/components/RequireAuth'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { errorMessage } from '@/lib/hooks/useAsync'
import { useLive } from '@/lib/hooks/useLive'
import { realtime } from '@/lib/realtime/client'
import type { TeamWithMembers } from '@/lib/realtime/protocol'
import type { Profile } from '@/lib/supabase/scheme'
import { TEAM_MAX_MEMBERS } from '@/lib/supabase/scheme'

const MOBILE = '@media (max-width: 860px)'

const styles = stylex.create({
  grid: {
    display: 'grid',
    gridTemplateColumns: { default: 'minmax(0, 1fr) minmax(0, 1.3fr)', [MOBILE]: '1fr' },
    gap: 20,
    alignItems: 'start',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  teamList: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
    gap: 16,
  },
  teamCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    padding: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.lg,
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  teamName: {
    fontFamily: fonts.mono,
    fontSize: 16,
    fontWeight: 700,
    color: colors.text,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  desc: {
    fontSize: 14,
    lineHeight: 1.5,
    color: colors.textDim,
  },
  meta: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 13,
    color: colors.textMuted,
  },
  slots: {
    display: 'flex',
    gap: 4,
  },
  slot: {
    width: 18,
    height: 6,
    borderRadius: 999,
    backgroundColor: colors.surfaceRaised,
  },
  slotFilled: {
    backgroundColor: colors.brand,
  },
  members: {
    listStyle: 'none',
    display: 'flex',
    flexDirection: 'column',
  },
  member: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    paddingBlock: 12,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
  },
  memberFirst: {
    borderTopWidth: 0,
    paddingTop: 0,
  },
  memberInfo: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
  },
  memberName: {
    fontSize: 14,
    fontWeight: 500,
    color: colors.text,
  },
  memberMeta: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  leaderIcon: {
    color: colors.warning,
  },
  memberIcon: {
    color: colors.textMuted,
  },
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
  },
  sectionTitle: {
    fontFamily: fonts.mono,
    fontSize: 16,
    fontWeight: 600,
    color: colors.text,
    marginBottom: 12,
  },
})

function Slots({ count }: { count: number }) {
  return (
    <span {...stylex.props(styles.slots)} aria-label={`${count} dari ${TEAM_MAX_MEMBERS} anggota`}>
      {Array.from({ length: TEAM_MAX_MEMBERS }, (_, i) => (
        <span key={i} {...stylex.props(styles.slot, i < count && styles.slotFilled)} />
      ))}
    </span>
  )
}

function MyTeam({ team, profile }: { team: TeamWithMembers; profile: Profile }) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<{ title: string; message?: string; action: () => Promise<unknown> } | null>(null)
  const isLeader = team.leader_id === profile.id
  const isFull = team.members.length >= TEAM_MAX_MEMBERS

  async function execute(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(errorMessage(err))
    }
    setBusy(false)
  }

  function confirmLeave() {
    if (isLeader && team.members.length > 1) {
      setPending({
        title: 'Keluar dari tim?',
        message: 'Posisi ketua akan pindah ke anggota berikutnya.',
        action: () => realtime.request('team.leave'),
      })
    } else if (isLeader) {
      setPending({
        title: 'Keluar dari tim?',
        message: 'Tim akan dihapus karena tidak ada anggota lain.',
        action: () => realtime.request('team.leave'),
      })
    } else {
      setPending({
        title: 'Keluar dari tim?',
        action: () => realtime.request('team.leave'),
      })
    }
  }

  return (
    <>
    <Panel
      title="Tim saya"
      actions={
        isFull ? (
          <Badge>Penuh</Badge>
        ) : team.is_open ? (
          <Badge tone="success">Menerima anggota</Badge>
        ) : (
          <Badge tone="warning">Rekrutmen ditutup</Badge>
        )
      }
    >
      {error && <Alert type="error">{error}</Alert>}
      <div {...stylex.props(styles.row)}>
        <span {...stylex.props(styles.teamName)}>{team.name}</span>
        <Slots count={team.members.length} />
      </div>
      {team.description && <p {...stylex.props(styles.desc)}>{team.description}</p>}

      <ul {...stylex.props(styles.members)}>
        {team.members.map((m, i) => {
          const leader = m.id === team.leader_id
          return (
            <li key={m.id} {...stylex.props(styles.member, i === 0 && styles.memberFirst)}>
              <Icon
                name={leader ? 'star' : 'person'}
                filled={leader}
                size={18}
                xstyle={leader ? styles.leaderIcon : styles.memberIcon}
              />
              <span {...stylex.props(styles.memberInfo)}>
                <span {...stylex.props(styles.memberName)}>
                  {m.full_name}
                  {m.id === profile.id ? ' (kamu)' : ''}
                </span>
                <span {...stylex.props(styles.memberMeta)}>
                  {leader ? 'ketua' : 'anggota'}
                  {m.nim ? ` · ${m.nim}` : ''}
                </span>
              </span>
              {isLeader && !leader && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  aria-label={`Keluarkan ${m.full_name}`}
                  title="Keluarkan dari tim"
                  onClick={() =>
                    setPending({
                      title: `Keluarkan ${m.full_name} dari tim?`,
                      action: () => realtime.request('team.removeMember', { userId: m.id }),
                    })
                  }
                >
                  <Icon name="person_remove" size={18} />
                </Button>
              )}
            </li>
          )
        })}
      </ul>

      <div {...stylex.props(styles.actions)}>
        {isLeader && (
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            icon={team.is_open ? 'lock' : 'lock_open'}
            onClick={() => execute(() => realtime.request('team.setOpen', { isOpen: !team.is_open }))}
          >
            {team.is_open ? 'Tutup rekrutmen' : 'Buka rekrutmen'}
          </Button>
        )}
        <Button
          variant="danger"
          size="sm"
          disabled={busy}
          icon="logout"
          onClick={confirmLeave}
        >
          Keluar dari tim
        </Button>
      </div>
    </Panel>
    <ConfirmDialog
      open={pending !== null}
      title={pending?.title ?? ''}
      message={pending?.message}
      confirmLabel="Ya, lanjutkan"
      cancelLabel="Batal"
      tone="danger"
      icon="logout"
      busy={busy}
      onCancel={() => setPending(null)}
      onConfirm={async () => {
        const action = pending?.action
        setPending(null)
        if (action) await execute(action)
      }}
    />
    </>
  )
}

function CreateTeam() {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await realtime.request('team.create', { name, description })
    } catch (err) {
      setError(errorMessage(err))
    }
    setBusy(false)
  }

  return (
    <Panel title="Buat tim baru">
      <form onSubmit={handleSubmit} {...stylex.props(styles.form)}>
        {error && <Alert type="error">{error}</Alert>}
        <Field
          label="Nama tim"
          icon="groups"
          inputProps={{
            type: 'text',
            required: true,
            minLength: 3,
            maxLength: 60,
            value: name,
            onChange: (e) => setName(e.target.value),
          }}
        />
        <Field
          label="Deskripsi"
          optional
          multiline
          hint="Misalnya: fokus path apa, butuh anggota dengan skill apa."
          textareaProps={{
            maxLength: 280,
            value: description,
            onChange: (e) => setDescription(e.target.value),
          }}
        />
        <Button type="submit" icon="add" disabled={busy}>
          {busy ? 'Membuat…' : 'Buat tim'}
        </Button>
      </form>
    </Panel>
  )
}

function TeamPage({ profile }: { profile: Profile }) {
  const teams = useLive(() => realtime.request('teams.list'), ['teams', 'team_members'], [])
  const [joinError, setJoinError] = useState<string | null>(null)
  const [joining, setJoining] = useState<string | null>(null)

  async function join(teamId: string) {
    setJoining(teamId)
    setJoinError(null)
    try {
      await realtime.request('team.join', { teamId })
    } catch (err) {
      setJoinError(errorMessage(err))
    }
    setJoining(null)
  }

  if (teams.loading) return <LoadingState />
  if (teams.error || !teams.data) return <Page><ErrorState message={teams.error ?? 'Gagal memuat tim.'} /></Page>

  const myTeam = teams.data.find((t) => t.members.some((m) => m.id === profile.id))
  const openTeams = teams.data.filter((t) => t !== myTeam && t.is_open && t.members.length < TEAM_MAX_MEMBERS)

  return (
    <Page>
      <PageHeader
        kicker="tim"
        title={myTeam ? myTeam.name : 'Cari atau buat tim'}
        description={`Satu tim berisi maksimal ${TEAM_MAX_MEMBERS} orang termasuk ketua. Setiap anggota tetap mengerjakan latihannya masing-masing.`}
      />

      {myTeam ? (
        <MyTeam team={myTeam} profile={profile} />
      ) : (
        <div {...stylex.props(styles.grid)}>
          <CreateTeam />

          <section>
            <h2 {...stylex.props(styles.sectionTitle)}>Tim yang butuh anggota ({openTeams.length})</h2>
            {joinError && <Alert type="error">{joinError}</Alert>}
            {openTeams.length === 0 ? (
              <EmptyState
                icon="group_add"
                title="Belum ada tim yang buka"
                description="Jadilah yang pertama: buat tim dan ajak teman bergabung."
              />
            ) : (
              <div {...stylex.props(styles.teamList)}>
                {openTeams.map((team) => {
                  const leader = team.members.find((m) => m.id === team.leader_id)
                  const slotsLeft = TEAM_MAX_MEMBERS - team.members.length
                  return (
                    <article key={team.id} {...stylex.props(styles.teamCard)}>
                      <div {...stylex.props(styles.row)}>
                        <span {...stylex.props(styles.teamName)}>{team.name}</span>
                        <Slots count={team.members.length} />
                      </div>
                      {team.description && <p {...stylex.props(styles.desc)}>{team.description}</p>}
                      <span {...stylex.props(styles.meta)}>
                        <Icon name="star" size={16} />
                        {leader?.full_name ?? '—'}
                      </span>
                      <span {...stylex.props(styles.meta)}>
                        <Icon name="person_add" size={16} />
                        butuh {slotsLeft} orang lagi
                      </span>
                      <Button
                        size="sm"
                        icon="group_add"
                        disabled={joining !== null}
                        onClick={() => join(team.id)}
                      >
                        {joining === team.id ? 'Bergabung…' : 'Gabung'}
                      </Button>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </Page>
  )
}

export default function TeamRoute() {
  return <RequireAuth>{(profile) => <TeamPage profile={profile} />}</RequireAuth>
}
