'use client'

import React, { Suspense, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { Field } from '@/components/Field'
import { Icon } from '@/components/Icon'
import { Logo } from '@/components/Logo'
import { Turnstile, getTurnstileSiteKey, type TurnstileHandle } from '@/components/Turnstile'
import { homePathFor, useAuth } from '@/components/AuthProvider'
import { createClient } from '@/lib/supabase/client'
import { identifierToEmail } from '@/lib/auth/nim'
import type { Profile } from '@/lib/supabase/scheme'

// Seed accounts are only offered as shortcuts in development builds.
const SEED_ACCOUNTS =
  process.env.NODE_ENV === 'development'
    ? [
        { label: 'Admin', identifier: 'leader.trpl@polmed.ac.id', password: 'PolmedTRPL2026!' },
        { label: 'Peserta', identifier: 'peserta.trpl@polmed.ac.id', password: 'MahasiswaTRPL2026!' },
      ]
    : []

const AUTH_ERRORS: Record<string, string> = {
  'Invalid login credentials': 'NIM/email atau kata sandi salah.',
  'Email not confirmed': 'Akun belum aktif. Hubungi panitia.',
  'captcha protection: request disallowed (timeout-or-duplicate)': 'Verifikasi kedaluwarsa. Coba lagi.',
}

const styles = stylex.create({
  page: {
    flex: 1,
    display: 'flex',
    justifyContent: 'center',
    paddingInline: 16,
    paddingTop: { default: 56, '@media (max-width: 520px)': 28 },
    paddingBottom: 80,
  },
  panel: {
    width: '100%',
    maxWidth: 420,
    display: 'flex',
    flexDirection: 'column',
    gap: 24,
  },
  head: {
    display: 'flex',
    alignItems: 'center',
    gap: 14,
  },
  title: {
    fontFamily: fonts.mono,
    fontSize: 22,
    fontWeight: 700,
    letterSpacing: '-0.03em',
    color: colors.text,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 14,
    color: colors.textDim,
  },
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
    padding: { default: 24, '@media (max-width: 520px)': 18 },
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.lg,
  },
  seed: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopStyle: 'dashed',
    borderTopColor: colors.line,
  },
  seedLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontFamily: fonts.mono,
    fontSize: 11,
    color: colors.textMuted,
  },
  seedRow: {
    display: 'flex',
    gap: 8,
    flexWrap: 'wrap',
  },
  note: {
    fontSize: 13,
    lineHeight: 1.55,
    color: colors.textMuted,
    textAlign: 'center',
  },
})

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { profile, loading: authLoading } = useAuth()

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const turnstile = useRef<TurnstileHandle>(null)

  function destinationFor(p: Profile | null) {
    const next = searchParams.get('next')
    const home = homePathFor(p)
    // Password change always comes first; otherwise honour ?next= for internal paths.
    return home !== '/ganti-password' && next?.startsWith('/') && !next.startsWith('//') ? next : home
  }

  // Already signed in: skip the form.
  useEffect(() => {
    if (!authLoading && profile) router.replace(destinationFor(profile))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to auth state
  }, [authLoading, profile])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)

    const supabase = createClient()
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email: identifierToEmail(identifier),
      password,
      options: { captchaToken: captchaToken ?? undefined },
    })

    if (signInError || !data.user) {
      turnstile.current?.reset()
      setError(AUTH_ERRORS[signInError?.message ?? ''] ?? signInError?.message ?? 'Gagal masuk.')
      setSubmitting(false)
      return
    }

    const { data: p } = await supabase.rpc('my_profile').maybeSingle()
    router.replace(destinationFor(p as Profile | null))
  }

  return (
    <div {...stylex.props(styles.page)}>
      <div {...stylex.props(styles.panel)}>
        <div {...stylex.props(styles.head)}>
          <Logo size={52} />
          <div>
            <h1 {...stylex.props(styles.title)}>Masuk</h1>
            <p {...stylex.props(styles.subtitle)}>TRPL Coding Camp</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} {...stylex.props(styles.card)}>
          {error && <Alert type="error">{error}</Alert>}

          <Field
            label="NIM atau email"
            icon="badge"
            inputProps={{
              type: 'text',
              required: true,
              autoComplete: 'username',
              autoCapitalize: 'none',
              spellCheck: false,
              placeholder: '2205181050',
              value: identifier,
              onChange: (e) => setIdentifier(e.target.value),
            }}
          />
          <Field
            label="Kata sandi"
            icon="lock"
            hint="Login pertama: kata sandi sama dengan NIM."
            trailing={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              >
                <Icon name={showPassword ? 'visibility_off' : 'visibility'} size={18} />
              </Button>
            }
            inputProps={{
              type: showPassword ? 'text' : 'password',
              required: true,
              autoComplete: 'current-password',
              value: password,
              onChange: (e) => setPassword(e.target.value),
            }}
          />
          <Turnstile ref={turnstile} onToken={setCaptchaToken} onError={setError} />
          <Button
            type="submit"
            block
            disabled={submitting || (!!getTurnstileSiteKey() && !captchaToken)}
            trailingIcon={submitting ? undefined : 'arrow_forward'}>
            {submitting ? 'Memproses…' : 'Masuk'}
          </Button>

          {SEED_ACCOUNTS.length > 0 && (
            <div {...stylex.props(styles.seed)}>
              <span {...stylex.props(styles.seedLabel)}>
                <Icon name="key" size={14} />
                dev · akun seed
              </span>
              <div {...stylex.props(styles.seedRow)}>
                {SEED_ACCOUNTS.map((acc) => (
                  <Button
                    key={acc.identifier}
                    variant="secondary"
                    size="sm"
                    icon="person"
                    onClick={() => {
                      setIdentifier(acc.identifier)
                      setPassword(acc.password)
                    }}
                  >
                    {acc.label}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </form>

        <p {...stylex.props(styles.note)}>
          Belum punya akun? Akun dibuat panitia dari data pendaftaran. Hubungi panitia jika NIM-mu belum terdaftar.
        </p>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  )
}
