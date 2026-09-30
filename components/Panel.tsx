import React from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'

const styles = stylex.create({
  panel: {
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.lg,
    minWidth: 0,
  },
  head: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
    paddingInline: 20,
    paddingBlock: 14,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
  },
  title: {
    fontFamily: fonts.mono,
    fontSize: 14,
    fontWeight: 600,
    color: colors.text,
  },
  body: {
    padding: 20,
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  flush: {
    padding: 0,
    gap: 0,
  },
})

interface PanelProps {
  title?: React.ReactNode
  actions?: React.ReactNode
  flush?: boolean
  children: React.ReactNode
}

export function Panel({ title, actions, flush, children }: PanelProps) {
  return (
    <section {...stylex.props(styles.panel)}>
      {(title || actions) && (
        <div {...stylex.props(styles.head)}>
          <h2 {...stylex.props(styles.title)}>{title}</h2>
          {actions}
        </div>
      )}
      <div {...stylex.props(styles.body, flush && styles.flush)}>{children}</div>
    </section>
  )
}
