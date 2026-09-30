import React from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts } from '@/lib/stylex/tokens.stylex'

const MOBILE = '@media (max-width: 720px)'

const styles = stylex.create({
  page: {
    width: '100%',
    maxWidth: 1160,
    marginInline: 'auto',
    paddingInline: { default: 24, [MOBILE]: 16 },
    paddingTop: { default: 40, [MOBILE]: 28 },
    paddingBottom: 96,
    display: 'flex',
    flexDirection: 'column',
    gap: 28,
  },
  narrow: {
    maxWidth: 760,
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    flexWrap: 'wrap',
    gap: 16,
  },
  kicker: {
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.sky,
  },
  title: {
    marginTop: 6,
    fontFamily: fonts.mono,
    fontSize: 'clamp(1.5rem, 3vw, 2rem)',
    fontWeight: 700,
    letterSpacing: '-0.03em',
    color: colors.text,
  },
  desc: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 1.6,
    color: colors.textDim,
    maxWidth: '62ch',
  },
  actions: {
    display: 'flex',
    gap: 8,
    flexWrap: 'wrap',
  },
})

export function Page({ narrow, children }: { narrow?: boolean; children: React.ReactNode }) {
  return <div {...stylex.props(styles.page, narrow && styles.narrow)}>{children}</div>
}

interface PageHeaderProps {
  kicker?: string
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
}

export function PageHeader({ kicker, title, description, actions }: PageHeaderProps) {
  return (
    <header {...stylex.props(styles.header)}>
      <div>
        {kicker && <span {...stylex.props(styles.kicker)}>{kicker}</span>}
        <h1 {...stylex.props(styles.title)}>{title}</h1>
        {description && <p {...stylex.props(styles.desc)}>{description}</p>}
      </div>
      {actions && <div {...stylex.props(styles.actions)}>{actions}</div>}
    </header>
  )
}
