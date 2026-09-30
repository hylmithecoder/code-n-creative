import React from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, radii } from '@/lib/stylex/tokens.stylex'
import { Icon } from '@/components/Icon'

const styles = stylex.create({
  alert: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: radii.md,
    fontSize: 14,
    lineHeight: 1.45,
  },
  error: { backgroundColor: colors.dangerSoft, color: colors.danger },
  success: { backgroundColor: colors.successSoft, color: colors.success },
  info: { backgroundColor: colors.skySoft, color: colors.sky },
})

export function Alert({ type, children }: { type: 'error' | 'success' | 'info'; children: React.ReactNode }) {
  return (
    <div role={type === 'error' ? 'alert' : 'status'} {...stylex.props(styles.alert, styles[type])}>
      <Icon name={type === 'error' ? 'error' : type === 'success' ? 'check' : 'info'} size={18} />
      <div>{children}</div>
    </div>
  )
}
