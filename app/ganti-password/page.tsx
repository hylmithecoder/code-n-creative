'use client'

import React, { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import * as stylex from '@stylexjs/stylex'
import { colors, radii } from '@/lib/stylex/tokens.stylex'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { Field } from '@/components/Field'
import { Page, PageHeader } from '@/components/Page'
import { RequireAuth } from '@/components/RequireAuth'
import { Turnstile, TURNSTILE_SITE_KEY, type TurnstileHandle } from '@/components/Turnstile'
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
  // A voluntary change (from the profile) must prove the old password; the forced
  // first-login change does not, since the old password is still the NIM.
  const voluntary = !profile.must_change_password
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const turnstile = useRef<TurnstileHandle>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setDone(false)

    if (password.length < MIN_LENGTH) return setError(`Kata sandi minimal ${MIN_LENGTH} karakter.`)
    if (password !== confirm) return setError('Konfirmasi kata sandi tidak sama.')
    if (profile.nim && password === profile.nim) return setError('Kata sandi baru tidak boleh sama dengan NIM.')
    if (voluntary && password === current) return setError('Kata sandi baru harus berbeda dari yang lama.')

    setSaving(true)
    const supabase = createClient()

    if (voluntary) {
      const { data } = await supabase.auth.getUser()
      const email = data.user?.email
      const check = email
        ? await supabase.auth.signInWithPassword({ email, password: current, options: { captchaToken: captchaToken ?? undefined } })
        : { error: new Error('Sesi tidak valid. Silakan masuk ulang.') }
      turnstile.current?.reset()
      if (check.error) {
        setSaving(false)
        return setError(email ? 'Kata sandi lama salah.' : check.error.message)
      }
    }

    const { error: authError } = await supabase.auth.updateUser({ password })
    if (authError) {
      setSaving(false)
      return setError(authError.message)
    }

    if (voluntary) {
      setSaving(false)
      setCurrent('')
      setPassword('')
      setConfirm('')
      return setDone(true)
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
        {done && <Alert type="success">Kata sandi berhasil diganti.</Alert>}
        {voluntary && (
          <Field
            label="Kata sandi lama"
            icon="key"
            inputProps={{
              type: 'password',
              required: true,
              autoComplete: 'current-password',
              value: current,
              onChange: (e) => setCurrent(e.target.value),
            }}
          />
        )}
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
        {voluntary && <Turnstile ref={turnstile} onToken={setCaptchaToken} onError={setError} />}
        <Button
          type="submit"
          block
          disabled={saving || (voluntary && !!TURNSTILE_SITE_KEY && !captchaToken)}
          icon="check"
        >
          {saving ? 'Menyimpan…' : 'Simpan kata sandi'}
        </Button>
        {voluntary && (
          <Button href={homePathFor(profile)} variant="ghost" block icon="arrow_back">
            Kembali
          </Button>
        )}
      </form>
    </Page>
  )
}

export default function ChangePasswordPage() {
  return <RequireAuth>{(profile) => <ChangePasswordForm profile={profile} />}</RequireAuth>
}
