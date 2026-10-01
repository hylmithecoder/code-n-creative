'use client'

import React, { useEffect, useId } from 'react'
import { createPortal } from 'react-dom'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'

const fadeIn = stylex.keyframes({
  from: { opacity: 0 },
  to: { opacity: 1 },
})

const popIn = stylex.keyframes({
  from: { opacity: 0, transform: 'translateY(8px) scale(0.98)' },
  to: { opacity: 1, transform: 'translateY(0) scale(1)' },
})

const MOBILE = '@media (max-width: 640px)'

const styles = stylex.create({
  overlay: {
    position: 'fixed',
    inset: 0,
    zIndex: 100,
    display: 'flex',
    alignItems: { default: 'center', [MOBILE]: 'flex-end' },
    justifyContent: 'center',
    padding: { default: 16, [MOBILE]: 0 },
    backgroundColor: 'rgba(7, 6, 14, 0.7)',
    animationName: fadeIn,
    animationDuration: '150ms',
    animationTimingFunction: 'ease-out',
  },
  dialog: {
    width: '100%',
    maxHeight: { default: '90vh', [MOBILE]: '92vh' },
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    borderRadius: { default: radii.lg, [MOBILE]: '14px 14px 0 0' },
    boxShadow: '0 24px 64px rgba(0, 0, 0, 0.5)',
    animationName: popIn,
    animationDuration: '180ms',
    animationTimingFunction: 'ease-out',
  },
  head: {
    position: 'sticky',
    top: 0,
    zIndex: 1,
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    padding: 20,
    paddingBottom: 16,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
  },
  title: {
    fontFamily: fonts.mono,
    fontSize: 17,
    fontWeight: 700,
    letterSpacing: '-0.02em',
    color: colors.text,
  },
  width: (px: number) => ({
    maxWidth: px,
  }),
  body: {
    padding: 20,
    display: 'flex',
    flexDirection: 'column',
    gap: 18,
  },
})

interface ModalProps {
  open: boolean
  title: React.ReactNode
  /** Extra content beside the title (badges, avatar). */
  header?: React.ReactNode
  maxWidth?: number
  onClose: () => void
  children: React.ReactNode
}

export function Modal({ open, title, header, maxWidth = 640, onClose, children }: ModalProps) {
  const titleId = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div
      {...stylex.props(styles.overlay)}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} {...stylex.props(styles.dialog, styles.width(maxWidth))}>
        <div {...stylex.props(styles.head)}>
          <div>
            <h2 id={titleId} {...stylex.props(styles.title)}>
              {title}
            </h2>
            {header}
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Tutup" autoFocus>
            <Icon name="close" size={18} />
          </Button>
        </div>
        <div {...stylex.props(styles.body)}>{children}</div>
      </div>
    </div>,
    document.body
  )
}
