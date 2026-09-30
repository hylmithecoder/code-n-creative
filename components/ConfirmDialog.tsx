'use client'

import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Button } from '@/components/Button'
import { Icon, type IconName } from '@/components/Icon'

const fadeIn = stylex.keyframes({
  from: { opacity: 0 },
  to: { opacity: 1 },
})

const popIn = stylex.keyframes({
  from: { opacity: 0, transform: 'translateY(8px) scale(0.98)' },
  to: { opacity: 1, transform: 'translateY(0) scale(1)' },
})

const styles = stylex.create({
  overlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 100,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: 'rgba(7, 6, 14, 0.7)',
    animationName: fadeIn,
    animationDuration: '150ms',
    animationTimingFunction: 'ease-out',
  },
  dialog: {
    width: '100%',
    maxWidth: 400,
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    padding: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    borderRadius: radii.lg,
    boxShadow: '0 24px 64px rgba(0, 0, 0, 0.5)',
    animationName: popIn,
    animationDuration: '180ms',
    animationTimingFunction: 'ease-out',
  },
  header: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconWrap: {
    display: 'grid',
    placeItems: 'center',
    width: 36,
    height: 36,
    borderRadius: '50%',
    flexShrink: 0,
  },
  iconDanger: {
    backgroundColor: colors.dangerSoft,
    color: colors.danger,
  },
  iconPrimary: {
    backgroundColor: colors.brandSoft,
    color: colors.text,
  },
  title: {
    fontFamily: fonts.mono,
    fontSize: 15,
    fontWeight: 700,
    color: colors.text,
    lineHeight: 1.4,
    paddingTop: 8,
  },
  message: {
    fontSize: 14,
    lineHeight: 1.55,
    color: colors.textDim,
  },
  actions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
})

export interface ConfirmDialogProps {
  open: boolean
  title: string
  message?: React.ReactNode
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'danger' | 'primary'
  icon?: IconName
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Ya, lanjutkan',
  cancelLabel = 'Batal',
  tone = 'danger',
  icon,
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [open, onCancel])

  if (!open) return null
  if (typeof document === 'undefined') return null

  const resolvedIcon: IconName = icon ?? (tone === 'danger' ? 'logout' : 'info')

  return createPortal(
    <div
      {...stylex.props(styles.overlay)}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel()
      }}
    >
      <div role="alertdialog" aria-modal="true" aria-label={title} {...stylex.props(styles.dialog)}>
        <div {...stylex.props(styles.header)}>
          <span {...stylex.props(styles.iconWrap, tone === 'danger' ? styles.iconDanger : styles.iconPrimary)}>
            <Icon name={resolvedIcon} size={20} />
          </span>
          <p {...stylex.props(styles.title)}>{title}</p>
        </div>
        {message && <p {...stylex.props(styles.message)}>{message}</p>}
        <div {...stylex.props(styles.actions)}>
          <Button autoFocus variant="secondary" size="sm" disabled={busy} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            size="sm"
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? 'Memproses…' : confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  )
}
