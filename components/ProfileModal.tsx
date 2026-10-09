'use client'

import React, { useState } from 'react'
import { createPortal } from 'react-dom'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Button } from '@/components/Button'
import { Field } from '@/components/Field'
import { Alert } from '@/components/Alert'
import { Icon } from '@/components/Icon'
import { realtime } from '@/lib/realtime/client'
import { errorMessage } from '@/lib/hooks/useAsync'
import type { Profile } from '@/lib/supabase/scheme'
import { useAuth } from '@/components/AuthProvider'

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
    backgroundColor: 'rgba(7, 6, 14, 0.75)',
    animationName: fadeIn,
    animationDuration: '150ms',
    animationTimingFunction: 'ease-out',
  },
  dialog: {
    width: '100%',
    maxWidth: 440,
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
    padding: 24,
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
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    fontFamily: fonts.mono,
    fontSize: 16,
    fontWeight: 700,
    color: colors.text,
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  actions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 6,
  },
  security: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    fontSize: 13,
    color: colors.textDim,
  },
})

interface ProfileModalProps {
  open: boolean
  profile: Profile
  onClose: () => void
}

function ProfileForm({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const { refreshProfile } = useAuth()
  const [fullName, setFullName] = useState(profile.full_name)
  const [githubUrl, setGithubUrl] = useState(profile.github_url ?? '')
  const [phone, setPhone] = useState(profile.phone ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await realtime.request('profile.update', {
        fullName,
        githubUrl: githubUrl.trim() || null,
        phone: phone.trim() || null,
      })
      await refreshProfile()
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div {...stylex.props(styles.dialog)}>
      <div {...stylex.props(styles.header)}>
        <div {...stylex.props(styles.titleWrap)}>
          <Icon name="person" size={20} />
          <h2 {...stylex.props(styles.title)}>Edit Profil</h2>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose} disabled={busy} aria-label="Tutup">
          <Icon name="close" size={18} />
        </Button>
      </div>

      {error && <Alert type="error">{error}</Alert>}

      <form onSubmit={handleSubmit} {...stylex.props(styles.form)}>
        <Field
          label="Nama Lengkap"
          icon="badge"
          inputProps={{
            value: fullName,
            onChange: (e) => setFullName(e.target.value),
            required: true,
            disabled: busy,
          }}
        />

        <Field
          label="Akun GitHub"
          optional
          icon="code"
          hint="Bisa isi username (@hylmi) atau link profil (https://github.com/hylmi)"
          inputProps={{
            value: githubUrl,
            onChange: (e) => setGithubUrl(e.target.value),
            placeholder: 'contoh: https://github.com/username',
            disabled: busy,
          }}
        />

        <Field
          label="No. WhatsApp / Telepon"
          optional
          icon="link"
          hint="Digunakan panitia atau anggota tim untuk komunikasi"
          inputProps={{
            type: 'tel',
            value: phone,
            onChange: (e) => setPhone(e.target.value),
            placeholder: 'contoh: 081234567890',
            disabled: busy,
          }}
        />

        <div {...stylex.props(styles.actions)}>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={busy}>
            Batal
          </Button>
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? 'Menyimpan…' : 'Simpan Perubahan'}
          </Button>
        </div>
      </form>

      <div {...stylex.props(styles.security)}>
        <span>Keamanan akun</span>
        <Button href="/ganti-password" variant="secondary" size="sm" icon="key" onClick={onClose}>
          Ganti kata sandi
        </Button>
      </div>
    </div>
  )
}

export function ProfileModal({ open, profile, onClose }: ProfileModalProps) {
  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div
      {...stylex.props(styles.overlay)}
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <ProfileForm
        key={`${profile.id}-${profile.updated_at}-${profile.github_url ?? ''}`}
        profile={profile}
        onClose={onClose}
      />
    </div>,
    document.body
  )
}
