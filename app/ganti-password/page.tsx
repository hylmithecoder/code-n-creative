'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import * as stylex from '@stylexjs/stylex'
import { colors, radii } from '@/lib/stylex/tokens.stylex'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { Field } from '@/components/Field'
import { Page, PageHeader } from '@/components/Page'
import { RequireAuth } from '@/components/RequireAuth'
import { homePathFor, useAuth } from '@/components/AuthProvider'
import { createClient } from '@/lib/supabase/client'
import type { Profile } from '@/lib/supabase/scheme'

const MIN_LENGTH = 8

const styles = stylex.create({
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
    padding: 24,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.lg,
    maxWidth: 440,
  },
})

function ChangePasswordForm({ profile }: { profile: Profile }) {
  const router = useRouter()
  const { refreshProfile } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (password.length < MIN_LENGTH) return setError(`Kata sandi minimal ${MIN_LENGTH} karakter.`)
    if (password !== confirm) return setError('Konfirmasi kata sandi tidak sama.')
    if (profile.nim && password === profile.nim) return setError('Kata sandi baru tidak boleh sama dengan NIM.')

    setSaving(true)
    const supabase = createClient()
    const { error: authError } = await supabase.auth.updateUser({ password })
    if (authError) {
      setSaving(false)
      return setError(authError.message)
    }

    await supabase.from('profiles').update({ must_change_password: false }).eq('id', profile.id)
    await refreshProfile()
    router.replace(homePathFor({ ...profile, must_change_password: false }))
  }

  return (
    <Page narrow>
      <PageHeader
        kicker="akun"
        title="Ganti kata sandi"
        description={
          profile.must_change_password
            ? 'Kata sandi awalmu masih NIM. Buat kata sandi baru sebelum lanjut.'
            : 'Buat kata sandi baru untuk akunmu.'
        }
      />
      <form onSubmit={handleSubmit} {...stylex.props(styles.card)}>
        {error && <Alert type="error">{error}</Alert>}
        <Field
          label="Kata sandi baru"
          icon="lock"
          hint={`Minimal ${MIN_LENGTH} karakter, bukan NIM.`}
          inputProps={{
            type: 'password',
            required: true,
            autoComplete: 'new-password',
            value: password,
            onChange: (e) => setPassword(e.target.value),
          }}
        />
        <Field
          label="Ulangi kata sandi"
          icon="lock"
          inputProps={{
            type: 'password',
            required: true,
            autoComplete: 'new-password',
            value: confirm,
            onChange: (e) => setConfirm(e.target.value),
          }}
        />
        <Button type="submit" block disabled={saving} icon="check">
          {saving ? 'Menyimpan…' : 'Simpan kata sandi'}
        </Button>
      </form>
    </Page>
  )
}

export default function ChangePasswordPage() {
  return <RequireAuth>{(profile) => <ChangePasswordForm profile={profile} />}</RequireAuth>
}
