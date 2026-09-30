'use client'

import React from 'react'
import Link from 'next/link'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Icon, type IconName } from '@/components/Icon'
import { Page, PageHeader } from '@/components/Page'
import { RequireAuth } from '@/components/RequireAuth'
import { ErrorState, LoadingState } from '@/components/States'
import { useLive } from '@/lib/hooks/useLive'
import { realtime } from '@/lib/realtime/client'

const styles = stylex.create({
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
    gap: 16,
  },
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    padding: 20,
    backgroundColor: {
      default: colors.surface,
      ':hover': colors.surfaceRaised,
    },
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.lg,
  },
  cardAttention: {
    borderColor: 'rgba(233, 180, 76, 0.4)',
  },
  head: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    color: colors.textMuted,
  },
  label: {
    fontFamily: fonts.mono,
    fontSize: 12,
  },
  value: {
    fontFamily: fonts.mono,
    fontSize: 32,
    fontWeight: 700,
    letterSpacing: '-0.03em',
    color: colors.text,
  },
  hint: {
    fontSize: 13,
    color: colors.textDim,
  },
})

function Overview() {
  const stats = useLive(
    () => realtime.request('admin.stats'),
    ['profiles', 'teams', 'submissions', 'certificates', 'camp_sessions'],
    []
  )

  if (stats.loading) return <LoadingState />
  if (stats.error || !stats.data) return <Page><ErrorState message={stats.error ?? 'Gagal memuat.'} /></Page>

  const cards: { href: string; icon: IconName; label: string; value: number; hint: string; attention?: boolean }[] = [
    { href: '/admin/review', icon: 'rate_review', label: 'Menunggu review', value: stats.data.pending, hint: 'Tugas yang perlu dinilai', attention: stats.data.pending > 0 },
    { href: '/admin/peserta', icon: 'groups', label: 'Peserta', value: stats.data.participants, hint: 'Import dari data pendaftaran' },
    { href: '/admin/peserta', icon: 'group_add', label: 'Tim', value: stats.data.teams, hint: 'Dibentuk oleh peserta' },
    { href: '/admin/jadwal', icon: 'calendar_month', label: 'Jadwal', value: stats.data.sessions, hint: 'Sesi & latihan' },
    { href: '/admin/path', icon: 'workspace_premium', label: 'Sertifikat terbit', value: stats.data.certificates, hint: 'Atur syarat per path' },
  ]

  return (
    <Page>
      <PageHeader kicker="panitia" title="Ringkasan camp" />
      <div {...stylex.props(styles.grid)}>
        {cards.map((c) => (
          <Link key={c.label} href={c.href} {...stylex.props(styles.card, c.attention && styles.cardAttention)}>
            <span {...stylex.props(styles.head)}>
              <span {...stylex.props(styles.label)}>{c.label}</span>
              <Icon name={c.icon} size={20} />
            </span>
            <span {...stylex.props(styles.value)}>{c.value}</span>
            <span {...stylex.props(styles.hint)}>{c.hint}</span>
          </Link>
        ))}
      </div>
    </Page>
  )
}

export default function AdminRoute() {
  return <RequireAuth staffOnly>{() => <Overview />}</RequireAuth>
}
