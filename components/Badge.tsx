import React from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts } from '@/lib/stylex/tokens.stylex'
import type { SubmissionStatus } from '@/lib/supabase/scheme'
import { SUBMISSION_STATUS_LABELS } from '@/lib/supabase/scheme'

export type Tone = 'neutral' | 'info' | 'brand' | 'warning' | 'success' | 'danger'

const styles = stylex.create({
  badge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    height: 22,
    paddingInline: 8,
    borderRadius: 999,
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: 500,
    whiteSpace: 'nowrap',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: '50%',
    backgroundColor: 'currentColor',
  },
  neutral: { color: colors.textDim, backgroundColor: colors.surfaceRaised },
  info: { color: colors.sky, backgroundColor: colors.skySoft },
  brand: { color: colors.brandHover, backgroundColor: colors.brandSoft },
  warning: { color: colors.warning, backgroundColor: colors.warningSoft },
  success: { color: colors.success, backgroundColor: colors.successSoft },
  danger: { color: colors.danger, backgroundColor: colors.dangerSoft },
})

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span {...stylex.props(styles.badge, styles[tone])}>
      <span {...stylex.props(styles.dot)} />
      {children}
    </span>
  )
}

const STATUS_TONES: Record<SubmissionStatus, Tone> = {
  submitted: 'info',
  approved: 'success',
  revision: 'warning',
  rejected: 'danger',
}

export function SubmissionBadge({ status }: { status: SubmissionStatus | null | undefined }) {
  if (!status) return <Badge>Belum dikerjakan</Badge>
  return <Badge tone={STATUS_TONES[status]}>{SUBMISSION_STATUS_LABELS[status]}</Badge>
}
