'use client'

import { useSyncExternalStore } from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts } from '@/lib/stylex/tokens.stylex'
import { realtime, type RealtimeStatus } from '@/lib/realtime/client'

const LABELS: Record<RealtimeStatus, string> = {
  idle: 'Realtime tidak aktif',
  connecting: 'Menghubungkan realtime…',
  live: 'Realtime tersambung',
  offline: 'Realtime terputus, mencoba lagi…',
}

const pulse = stylex.keyframes({
  '0%': { opacity: 1 },
  '50%': { opacity: 0.35 },
  '100%': { opacity: 1 },
})

const styles = stylex.create({
  wrap: {
    display: { default: 'inline-flex', '@media (max-width: 720px)': 'none' },
    alignItems: 'center',
    gap: 6,
    fontFamily: fonts.mono,
    fontSize: 11,
    color: colors.textMuted,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: '50%',
    backgroundColor: colors.textMuted,
  },
  live: { backgroundColor: colors.success },
  waiting: {
    backgroundColor: colors.warning,
    animationName: pulse,
    animationDuration: '1.2s',
    animationIterationCount: 'infinite',
  },
})

export function LiveStatus() {
  const status = useSyncExternalStore(
    (cb) => realtime.onStatus(cb),
    () => realtime.getStatus(),
    () => 'idle' as RealtimeStatus
  )
  if (status === 'idle') return null

  return (
    <span {...stylex.props(styles.wrap)} role="status" title={LABELS[status]}>
      <span {...stylex.props(styles.dot, status === 'live' ? styles.live : styles.waiting)} />
      {status === 'live' ? 'live' : status === 'offline' ? 'offline' : '…'}
    </span>
  )
}
