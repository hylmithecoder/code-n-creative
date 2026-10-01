'use client'
/* eslint-disable @next/next/no-img-element -- team images are arbitrary Supabase Storage URLs */

import React, { useCallback, useState } from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Badge } from '@/components/Badge'
import { Field } from '@/components/Field'
import { Icon } from '@/components/Icon'
import { Modal } from '@/components/Modal'
import { Page, PageHeader } from '@/components/Page'
import { Panel } from '@/components/Panel'
import { RequireAuth } from '@/components/RequireAuth'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { useLive } from '@/lib/hooks/useLive'
import { realtime } from '@/lib/realtime/client'
import { formatDate } from '@/lib/camp'
import type { ParticipantRow, TeamWithMembers } from '@/lib/realtime/protocol'
import { TEAM_MAX_MEMBERS } from '@/lib/supabase/scheme'

const MOBILE = '@media (max-width: 640px)'

const styles = stylex.create({
  toolbar: {
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 16,
    flexWrap: 'wrap',
  },
  summary: {
    display: 'flex',
    gap: 20,
    flexWrap: 'wrap',
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.textDim,
  },
  summaryValue: {
    color: colors.text,
    fontWeight: 700,
  },
  search: {
    width: 280,
    maxWidth: '100%',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
    gap: 16,
  },
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
    padding: 18,
    textAlign: 'left',
    color: 'inherit',
    cursor: 'pointer',
    backgroundColor: {
      default: colors.surface,
      ':hover': colors.surfaceRaised,
    },
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: {
      default: colors.line,
      ':hover': colors.lineStrong,
    },
    borderRadius: radii.lg,
    transitionProperty: 'background-color, border-color',
    transitionDuration: '120ms',
    outlineOffset: 2,
    ':focus-visible': {
      outline: `2px solid ${colors.sky}`,
    },
  },
  cardHead: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  teamAvatar: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    flexShrink: 0,
    display: 'grid',
    placeItems: 'center',
    objectFit: 'cover',
    backgroundColor: colors.brandSoft,
    color: colors.brandHover,
    fontFamily: fonts.mono,
    fontSize: 14,
    fontWeight: 700,
  },
  teamAvatarLarge: {
    width: 48,
    height: 48,
    fontSize: 16,
  },
  cardTitle: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },
  teamName: {
    fontFamily: fonts.mono,
    fontSize: 15,
    fontWeight: 700,
    color: colors.text,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  metaRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 13,
    color: colors.textMuted,
    minWidth: 0,
  },
  metaText: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  leaderIcon: {
    color: colors.warning,
  },
  slots: {
    display: 'flex',
    gap: 4,
  },
  slot: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    backgroundColor: colors.surfaceRaised,
  },
  slotFilled: {
    backgroundColor: colors.brand,
  },
  cardFoot: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  chips: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingInline: 10,
    paddingBlock: 4,
    borderRadius: 999,
    backgroundColor: colors.surfaceRaised,
    fontSize: 13,
    color: colors.textDim,
  },
  chipNim: {
    fontFamily: fonts.mono,
    fontSize: 11,
    color: colors.textMuted,
    marginLeft: 6,
  },

  // ---- structure dialog ----
  dialogTitle: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
  },
  headerMeta: {
    marginTop: 6,
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  description: {
    fontSize: 14,
    lineHeight: 1.6,
    color: colors.textDim,
  },
  tree: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  stem: {
    width: 2,
    height: 20,
    backgroundColor: colors.lineStrong,
  },
  branch: {
    display: 'grid',
    gridTemplateColumns: { default: 'repeat(auto-fit, minmax(150px, 1fr))', [MOBILE]: '1fr' },
    gap: 12,
    width: '100%',
    paddingTop: { default: 20, [MOBILE]: 0 },
    borderTopWidth: { default: 2, [MOBILE]: 0 },
    borderTopStyle: 'solid',
    borderTopColor: colors.lineStrong,
  },
  node: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 6,
    padding: 14,
    textAlign: 'center',
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.md,
    minWidth: 0,
  },
  leaderNode: {
    width: 'min(260px, 100%)',
    borderColor: 'rgba(233, 180, 76, 0.45)',
  },
  emptyNode: {
    flexDirection: { default: 'column', [MOBILE]: 'row' },
    borderStyle: 'dashed',
    backgroundColor: 'transparent',
    color: colors.textMuted,
    justifyContent: 'center',
    minHeight: { default: 120, [MOBILE]: 0 },
    padding: { default: 14, [MOBILE]: 10 },
  },
  // Short connector from the horizontal branch line down to each member.
  memberNode: {
    '::before': {
      content: '""',
      position: 'absolute',
      top: -22,
      left: '50%',
      width: 2,
      height: 20,
      backgroundColor: colors.lineStrong,
      display: { default: 'block', [MOBILE]: 'none' },
    },
  },
  personAvatar: {
    width: 40,
    height: 40,
    borderRadius: '50%',
    display: 'grid',
    placeItems: 'center',
    backgroundColor: colors.brandSoft,
    color: colors.brandHover,
    fontFamily: fonts.mono,
    fontSize: 13,
    fontWeight: 700,
    objectFit: 'cover',
  },
  personName: {
    fontSize: 14,
    fontWeight: 600,
    color: colors.text,
    lineHeight: 1.35,
    overflowWrap: 'anywhere',
  },
  personMeta: {
    fontFamily: fonts.mono,
    fontSize: 11,
    color: colors.textMuted,
  },
  roleLeader: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    fontFamily: fonts.mono,
    fontSize: 11,
    color: colors.warning,
  },
  stats: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
    gap: 1,
    backgroundColor: colors.line,
    borderRadius: radii.md,
    overflow: 'hidden',
  },
  stat: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    padding: 12,
    backgroundColor: colors.bg,
  },
  statLabel: {
    fontFamily: fonts.mono,
    fontSize: 11,
    color: colors.textMuted,
  },
  statValue: {
    fontFamily: fonts.mono,
    fontSize: 20,
    fontWeight: 700,
    color: colors.text,
  },
  github: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    fontSize: 12,
    color: {
      default: colors.sky,
      ':hover': colors.text,
    },
  },
})

type Member = TeamWithMembers['members'][number]

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

function TeamAvatar({ team, large }: { team: TeamWithMembers; large?: boolean }) {
  const sx = stylex.props(styles.teamAvatar, large && styles.teamAvatarLarge)
  return team.image_url ? (
    <img src={team.image_url} alt="" {...sx} />
  ) : (
    <span {...sx} aria-hidden="true">
      {initials(team.name)}
    </span>
  )
}

function Slots({ count }: { count: number }) {
  return (
    <span {...stylex.props(styles.slots)} aria-label={`${count} dari ${TEAM_MAX_MEMBERS} anggota`}>
      {Array.from({ length: TEAM_MAX_MEMBERS }, (_, i) => (
        <span key={i} {...stylex.props(styles.slot, i < count && styles.slotFilled)} />
      ))}
    </span>
  )
}

function TeamStatus({ team }: { team: TeamWithMembers }) {
  if (team.members.length >= TEAM_MAX_MEMBERS) return <Badge>Penuh</Badge>
  return team.is_open ? <Badge tone="success">Buka</Badge> : <Badge tone="warning">Ditutup</Badge>
}

function PersonNode({
  member,
  info,
  leader,
}: {
  member: Member
  info: ParticipantRow | undefined
  leader?: boolean
}) {
  return (
    <div {...stylex.props(styles.node, leader ? styles.leaderNode : styles.memberNode)}>
      {member.avatar_url ? (
        <img src={member.avatar_url} alt="" {...stylex.props(styles.personAvatar)} />
      ) : (
        <span {...stylex.props(styles.personAvatar)} aria-hidden="true">
          {initials(member.full_name)}
        </span>
      )}
      {leader ? (
        <span {...stylex.props(styles.roleLeader)}>
          <Icon name="star" size={14} filled />
          ketua
        </span>
      ) : (
        <span {...stylex.props(styles.personMeta)}>anggota</span>
      )}
      <span {...stylex.props(styles.personName)}>{member.full_name}</span>
      {member.nim && <span {...stylex.props(styles.personMeta)}>{member.nim}</span>}
      <span {...stylex.props(styles.personMeta)}>{info?.approved ?? 0} latihan lulus</span>
      {info && info.paths.length > 0 && (
        <span {...stylex.props(styles.chips)}>
          {info.paths.map((p) => (
            <Badge key={p} tone="brand">
              {p}
            </Badge>
          ))}
        </span>
      )}
      {member.github_url && (
        <a href={member.github_url} target="_blank" rel="noopener noreferrer" {...stylex.props(styles.github)}>
          <Icon name="open_in_new" size={14} />
          GitHub
        </a>
      )}
    </div>
  )
}

function TeamStructure({
  team,
  people,
  onClose,
}: {
  team: TeamWithMembers | null
  people: Map<string, ParticipantRow>
  onClose: () => void
}) {
  if (!team) return null
  const leader = team.members.find((m) => m.id === team.leader_id)
  const members = team.members.filter((m) => m.id !== team.leader_id)
  const emptySlots = Math.max(0, TEAM_MAX_MEMBERS - team.members.length)
  const approvedTotal = team.members.reduce((sum, m) => sum + (people.get(m.id)?.approved ?? 0), 0)
  const average = team.members.length ? approvedTotal / team.members.length : 0

  return (
    <Modal
      open
      onClose={onClose}
      maxWidth={760}
      title={
        <span {...stylex.props(styles.dialogTitle)}>
          <TeamAvatar team={team} large />
          {team.name}
        </span>
      }
      header={
        <div {...stylex.props(styles.headerMeta)}>
          <TeamStatus team={team} />
          <span>dibentuk {formatDate(team.created_at)}</span>
        </div>
      }
    >
      {team.banner_url && (
        <div style={{ width: '100%', height: 110, borderRadius: radii.md, overflow: 'hidden', marginBottom: 16, border: `1px solid ${colors.line}` }}>
          <img src={team.banner_url} alt={`Banner ${team.name}`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        </div>
      )}
      {team.description && <p {...stylex.props(styles.description)}>{team.description}</p>}

      <div {...stylex.props(styles.stats)}>
        <div {...stylex.props(styles.stat)}>
          <span {...stylex.props(styles.statLabel)}>Anggota</span>
          <span {...stylex.props(styles.statValue)}>
            {team.members.length}/{TEAM_MAX_MEMBERS}
          </span>
        </div>
        <div {...stylex.props(styles.stat)}>
          <span {...stylex.props(styles.statLabel)}>Latihan lulus</span>
          <span {...stylex.props(styles.statValue)}>{approvedTotal}</span>
        </div>
        <div {...stylex.props(styles.stat)}>
          <span {...stylex.props(styles.statLabel)}>Rata-rata/orang</span>
          <span {...stylex.props(styles.statValue)}>{average.toFixed(1)}</span>
        </div>
      </div>

      <div {...stylex.props(styles.tree)} aria-label="Struktur tim">
        {leader && <PersonNode member={leader} info={people.get(leader.id)} leader />}
        {(members.length > 0 || emptySlots > 0) && <span {...stylex.props(styles.stem)} />}
        {(members.length > 0 || emptySlots > 0) && (
          <div {...stylex.props(styles.branch)}>
            {members.map((m) => (
              <PersonNode key={m.id} member={m} info={people.get(m.id)} />
            ))}
            {Array.from({ length: emptySlots }, (_, i) => (
              <div key={`empty-${i}`} {...stylex.props(styles.node, styles.memberNode, styles.emptyNode)}>
                <Icon name="person_add" size={20} />
                <span {...stylex.props(styles.personMeta)}>slot kosong</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}

function Teams() {
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const closeDialog = useCallback(() => setSelectedId(null), [])

  const state = useLive(
    async () => {
      const [teams, participants] = await Promise.all([
        realtime.request('teams.list'),
        realtime.request('participants.list'),
      ])
      return { teams, people: new Map(participants.map((p) => [p.id, p])) }
    },
    ['teams', 'team_members', 'profiles', 'submissions', 'path_enrollments'],
    []
  )

  if (state.loading) return <LoadingState />
  if (state.error || !state.data) return <Page><ErrorState message={state.error ?? 'Gagal memuat tim.'} /></Page>

  const { teams, people } = state.data
  const inTeam = new Set(teams.flatMap((t) => t.members.map((m) => m.id)))
  const withoutTeam = [...people.values()].filter((p) => !inTeam.has(p.id))
  const q = query.trim().toLowerCase()
  const visible = teams.filter(
    (t) =>
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.members.some((m) => m.full_name.toLowerCase().includes(q) || (m.nim ?? '').includes(q))
  )
  // Re-resolve from fresh data so the dialog updates live and closes if the team is deleted.
  const selected = teams.find((t) => t.id === selectedId) ?? null

  return (
    <Page>
      <PageHeader
        kicker="panitia"
        title="Tim"
        description="Tim dibentuk sendiri oleh peserta. Klik kartu untuk melihat struktur anggotanya."
      />

      <div {...stylex.props(styles.toolbar)}>
        <div {...stylex.props(styles.summary)}>
          <span>
            <span {...stylex.props(styles.summaryValue)}>{teams.length}</span> tim
          </span>
          <span>
            <span {...stylex.props(styles.summaryValue)}>{inTeam.size}</span> peserta bertim
          </span>
          <span>
            <span {...stylex.props(styles.summaryValue)}>{withoutTeam.length}</span> peserta belum punya tim
          </span>
        </div>
        <div {...stylex.props(styles.search)}>
          <Field
            label="Cari"
            icon="search"
            inputProps={{
              type: 'search',
              placeholder: 'Nama tim, anggota, atau NIM',
              value: query,
              onChange: (e) => setQuery(e.target.value),
            }}
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon="groups"
          title={q ? 'Tidak ada tim yang cocok' : 'Belum ada tim'}
          description={q ? undefined : 'Peserta membuat tim dari halaman Tim di akun mereka.'}
        />
      ) : (
        <div {...stylex.props(styles.grid)}>
          {visible.map((team) => {
            const leader = team.members.find((m) => m.id === team.leader_id)
            const approved = team.members.reduce((sum, m) => sum + (people.get(m.id)?.approved ?? 0), 0)
            return (
              <button
                key={team.id}
                type="button"
                aria-haspopup="dialog"
                onClick={() => setSelectedId(team.id)}
                {...stylex.props(styles.card)}
              >
                <span {...stylex.props(styles.cardHead)}>
                  <TeamAvatar team={team} />
                  <span {...stylex.props(styles.cardTitle)}>
                    <span {...stylex.props(styles.teamName)}>{team.name}</span>
                    <span {...stylex.props(styles.metaRow)}>
                      <Icon name="star" size={14} filled xstyle={styles.leaderIcon} />
                      <span {...stylex.props(styles.metaText)}>{leader?.full_name ?? '—'}</span>
                    </span>
                  </span>
                  <TeamStatus team={team} />
                </span>
                <Slots count={team.members.length} />
                <span {...stylex.props(styles.cardFoot)}>
                  <span>
                    {team.members.length}/{TEAM_MAX_MEMBERS} anggota
                  </span>
                  <span>{approved} latihan lulus</span>
                </span>
              </button>
            )
          })}
        </div>
      )}

      {withoutTeam.length > 0 && (
        <Panel title={`Belum punya tim (${withoutTeam.length})`}>
          <div {...stylex.props(styles.chips)}>
            {withoutTeam.map((p) => (
              <span key={p.id} {...stylex.props(styles.chip)}>
                {p.full_name}
                {p.nim && <span {...stylex.props(styles.chipNim)}>{p.nim}</span>}
              </span>
            ))}
          </div>
        </Panel>
      )}

      <TeamStructure team={selected} people={people} onClose={closeDialog} />
    </Page>
  )
}

export default function AdminTeamsRoute() {
  return <RequireAuth staffOnly>{() => <Teams />}</RequireAuth>
}
