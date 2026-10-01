'use client'

import React from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts } from '@/lib/stylex/tokens.stylex'
import { Badge, SubmissionBadge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { Panel } from '@/components/Panel'
import { Progress } from '@/components/Progress'
import { useLive } from '@/lib/hooks/useLive'
import { realtime } from '@/lib/realtime/client'

const styles = stylex.create({
  list: {
    listStyle: 'none',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: '50%',
    display: 'grid',
    placeItems: 'center',
    flexShrink: 0,
    backgroundColor: colors.brandSoft,
    color: colors.brandHover,
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: 700,
  },
  avatarDone: {
    backgroundColor: colors.successSoft,
    color: colors.success,
  },
  name: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    color: colors.text,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  you: {
    color: colors.textMuted,
  },
  hint: {
    fontSize: 13,
    lineHeight: 1.5,
    color: colors.textMuted,
  },
})

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

/** Who in my team has passed this exercise. Updates live as teammates submit. */
export function TeamProgressPanel({ exerciseId, userId }: { exerciseId: string; userId: string }) {
  const progress = useLive(() => realtime.request('team.progress'), ['team_progress', 'team_members', 'teams'], [])

  if (progress.loading || progress.error) return null
  if (!progress.data) {
    return (
      <Panel title="Progres tim">
        <p {...stylex.props(styles.hint)}>Gabung tim untuk melihat progres rekan dan saling bantu.</p>
        <div>
          <Button size="sm" variant="secondary" icon="groups" href="/tim">
            Cari tim
          </Button>
        </div>
      </Panel>
    )
  }

  const { teamName, members, statuses } = progress.data
  const statusOf = new Map(statuses.filter((s) => s.exercise_id === exerciseId).map((s) => [s.user_id, s.status]))
  const passed = members.filter((m) => statusOf.get(m.id) === 'approved').length

  return (
    <Panel
      title={`Progres tim · ${teamName}`}
      actions={<Badge tone={passed === members.length ? 'success' : 'info'}>{`${passed}/${members.length} lulus`}</Badge>}
    >
      <Progress value={passed} max={members.length} />
      <ul {...stylex.props(styles.list)}>
        {members.map((m) => {
          const status = statusOf.get(m.id)
          return (
            <li key={m.id} {...stylex.props(styles.row)}>
              <span {...stylex.props(styles.avatar, status === 'approved' && styles.avatarDone)} aria-hidden="true">
                {initials(m.full_name)}
              </span>
              <span {...stylex.props(styles.name)}>
                {m.full_name}
                {m.id === userId && <span {...stylex.props(styles.you)}> (kamu)</span>}
              </span>
              <SubmissionBadge status={status} />
            </li>
          )
        })}
      </ul>
      <p {...stylex.props(styles.hint)}>
        Soal tiap anggota diacak berbeda — saling bantu pahami materinya, bukan berbagi jawaban.
      </p>
    </Panel>
  )
}
