'use client'

import React from 'react'
import * as stylex from '@stylexjs/stylex'

const styles = stylex.create({
  card: {
    backgroundColor: '#0B192C',
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 24,
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
    transition: 'transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease',
    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.25)',
  },
  cardInteractive: {
    cursor: 'pointer',
    ':hover': {
      transform: 'translateY(-2px)',
      borderColor: 'rgba(0, 141, 218, 0.4)',
      boxShadow: '0 8px 30px rgba(0, 141, 218, 0.15)',
    },
  },
  cardHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: 700,
    color: '#FFFFFF',
    letterSpacing: '-0.02em',
    lineHeight: 1.3,
  },
  subtitle: {
    fontSize: 12,
    color: '#94A3B8',
    fontFamily: 'monospace',
  },
  badge: {
    fontSize: 11,
    fontWeight: 600,
    paddingInline: 8,
    paddingBlock: 3,
    borderRadius: 6,
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    whiteSpace: 'nowrap',
  },
  badgePrimary: {
    backgroundColor: 'rgba(0, 141, 218, 0.15)',
    color: '#008DDA',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(0, 141, 218, 0.3)',
  },
  badgeSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    color: '#10B981',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  badgeWarning: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    color: '#F59E0B',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  badgeDanger: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    color: '#EF4444',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  content: {
    fontSize: 13,
    color: '#94A3B8',
    lineHeight: 1.6,
  },
  footer: {
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
    paddingTop: 12,
    marginTop: 'auto',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    fontSize: 12,
    color: '#64748B',
  },
})

interface CardProps {
  title: string
  subtitle?: string
  badgeText?: string
  badgeVariant?: 'primary' | 'success' | 'warning' | 'danger'
  children?: React.ReactNode
  footer?: React.ReactNode
  onClick?: () => void
}

export function Card({
  title,
  subtitle,
  badgeText,
  badgeVariant = 'primary',
  children,
  footer,
  onClick,
}: CardProps) {
  const badgeStyle =
    badgeVariant === 'success'
      ? styles.badgeSuccess
      : badgeVariant === 'warning'
      ? styles.badgeWarning
      : badgeVariant === 'danger'
      ? styles.badgeDanger
      : styles.badgePrimary

  return (
    <div
      {...stylex.props(styles.card, onClick && styles.cardInteractive)}
      onClick={onClick}
    >
      <div {...stylex.props(styles.cardHeader)}>
        <div {...stylex.props(styles.titleGroup)}>
          <h3 {...stylex.props(styles.title)}>{title}</h3>
          {subtitle && <span {...stylex.props(styles.subtitle)}>{subtitle}</span>}
        </div>
        {badgeText && <span {...stylex.props(styles.badge, badgeStyle)}>{badgeText}</span>}
      </div>

      {children && <div {...stylex.props(styles.content)}>{children}</div>}

      {footer && <div {...stylex.props(styles.footer)}>{footer}</div>}
    </div>
  )
}
