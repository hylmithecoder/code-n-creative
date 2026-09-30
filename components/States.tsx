import React from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Icon, type IconName } from '@/components/Icon'
import { Alert } from '@/components/Alert'

const spin = stylex.keyframes({
  to: { transform: 'rotate(360deg)' },
})

const styles = stylex.create({
  loading: {
    flex: 1,
    minHeight: 240,
    display: 'grid',
    placeItems: 'center',
    color: colors.textMuted,
  },
  spinner: {
    width: 22,
    height: 22,
    borderRadius: '50%',
    borderWidth: 2,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    borderTopColor: colors.brand,
    animationName: spin,
    animationDuration: '700ms',
    animationIterationCount: 'infinite',
    animationTimingFunction: 'linear',
  },
  empty: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 10,
    paddingInline: 24,
    paddingBlock: 40,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.lineStrong,
    borderRadius: radii.lg,
    textAlign: 'center',
  },
  emptyIcon: {
    color: colors.textMuted,
  },
  emptyTitle: {
    fontFamily: fonts.mono,
    fontSize: 14,
    fontWeight: 600,
    color: colors.text,
  },
  emptyDesc: {
    fontSize: 14,
    lineHeight: 1.5,
    color: colors.textDim,
    maxWidth: '44ch',
  },
  emptyAction: {
    marginTop: 6,
  },
})

export function LoadingState() {
  return (
    <div {...stylex.props(styles.loading)} aria-busy="true" aria-label="Memuat">
      <span {...stylex.props(styles.spinner)} />
    </div>
  )
}

export function ErrorState({ message }: { message: string }) {
  return <Alert type="error">{message}</Alert>
}

interface EmptyStateProps {
  icon: IconName
  title: string
  description?: React.ReactNode
  action?: React.ReactNode
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div {...stylex.props(styles.empty)}>
      <Icon name={icon} size={28} xstyle={styles.emptyIcon} />
      <p {...stylex.props(styles.emptyTitle)}>{title}</p>
      {description && <p {...stylex.props(styles.emptyDesc)}>{description}</p>}
      {action && <div {...stylex.props(styles.emptyAction)}>{action}</div>}
    </div>
  )
}
