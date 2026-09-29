'use client'

import React, { useState } from 'react'
import * as stylex from '@stylexjs/stylex'
import { createClient } from '@/lib/supabase/client'
import { DEFAULT_INSTITUTION, DEFAULT_MAJOR } from '@/lib/supabase/scheme'

const styles = stylex.create({
  container: {
    minHeight: '80vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    paddingInline: 24,
    paddingBlock: 48,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#0B192C',
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 32,
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.4)',
    display: 'flex',
    flexDirection: 'column',
    gap: 24,
  },
  headerGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    textAlign: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: 700,
    color: '#FFFFFF',
    letterSpacing: '-0.02em',
  },
  subtitle: {
    fontSize: 13,
    color: '#94A3B8',
  },
  tabRow: {
    display: 'flex',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 8,
    padding: 4,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  tabBtn: {
    flex: 1,
    paddingBlock: 8,
    fontSize: 13,
    fontWeight: 500,
    color: '#94A3B8',
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderRadius: 6,
    cursor: 'pointer',
    transition: 'all 0.15s ease',
  },
  tabBtnActive: {
    backgroundColor: '#008DDA',
    color: '#FFFFFF',
    fontWeight: 600,
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  fieldGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: 500,
    color: '#E0E7FF',
  },
  input: {
    height: 40,
    paddingInline: 12,
    backgroundColor: '#070F2B',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 8,
    color: '#FFFFFF',
    fontSize: 13,
    outline: 'none',
    transition: 'border-color 0.15s ease',
    ':focus': {
      borderColor: '#008DDA',
    },
  },
  btnSubmit: {
    height: 42,
    marginTop: 8,
    backgroundColor: '#008DDA',
    color: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 0,
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'background-color 0.15s ease, transform 0.1s ease',
    ':hover': {
      backgroundColor: '#0077BA',
    },
    ':active': {
      transform: 'scale(0.98)',
    },
    ':disabled': {
      opacity: 0.6,
      cursor: 'not-allowed',
    },
  },
  alertSuccess: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(16, 185, 129, 0.3)',
    color: '#34D399',
    fontSize: 13,
    lineHeight: 1.4,
  },
  alertError: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(239, 68, 68, 0.3)',
    color: '#F87171',
    fontSize: 13,
    lineHeight: 1.4,
  },
  hintBox: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 141, 218, 0.08)',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(0, 141, 218, 0.2)',
    fontSize: 11,
    color: '#94A3B8',
    lineHeight: 1.5,
  },
  quickLoginBtn: {
    color: '#008DDA',
    backgroundColor: 'transparent',
    borderWidth: 0,
    padding: 0,
    fontSize: 11,
    fontWeight: 600,
    cursor: 'pointer',
    textDecoration: 'underline',
  },
})

interface LoginProps {
  onSuccess: () => void
  onCancel: () => void
}

export function Login({ onSuccess, onCancel }: LoginProps) {
  const [tab, setTab] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [nim, setNim] = useState('')
  const [institution, setInstitution] = useState(DEFAULT_INSTITUTION)
  const [phone, setPhone] = useState('')

  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null)

  const supabase = createClient()

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setMessage(null)

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        setMessage({ text: error.message, type: 'error' })
      } else {
        setMessage({ text: 'Login berhasil! Mengalihkan ke dashboard...', type: 'success' })
        setTimeout(() => onSuccess(), 800)
      }
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : 'Login gagal', type: 'error' })
    } finally {
      setLoading(false)
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setMessage(null)

    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            nim: nim || null,
            major: DEFAULT_MAJOR,
            institution: institution || DEFAULT_INSTITUTION,
            phone: phone || null,
            role: 'participant',
          },
        },
      })

      if (error) {
        setMessage({ text: error.message, type: 'error' })
      } else {
        setMessage({
          text: 'Pendaftaran berhasil! Akun Anda telah siap, silakan login.',
          type: 'success',
        })
        setTab('login')
      }
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : 'Pendaftaran gagal', type: 'error' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div {...stylex.props(styles.container)}>
      <div {...stylex.props(styles.card)}>
        {/* Header */}
        <div {...stylex.props(styles.headerGroup)}>
          <button
            type="button"
            onClick={onCancel}
            style={{
              alignSelf: 'flex-start',
              background: 'none',
              border: 'none',
              color: '#94A3B8',
              fontSize: 12,
              cursor: 'pointer',
              marginBottom: 8,
              padding: 0,
            }}
          >
            ← Kembali ke Beranda
          </button>
          <h2 {...stylex.props(styles.title)}>
            {tab === 'login' ? 'Masuk ke Platform' : 'Daftar Akun Peserta'}
          </h2>
          <p {...stylex.props(styles.subtitle)}>
            HMPS TRPL Polmed — Seminar & Project Showcase
          </p>
        </div>

        {/* Tab switch */}
        <div {...stylex.props(styles.tabRow)}>
          <button
            type="button"
            {...stylex.props(styles.tabBtn, tab === 'login' && styles.tabBtnActive)}
            onClick={() => {
              setTab('login')
              setMessage(null)
            }}
          >
            Masuk
          </button>
          <button
            type="button"
            {...stylex.props(styles.tabBtn, tab === 'register' && styles.tabBtnActive)}
            onClick={() => {
              setTab('register')
              setMessage(null)
            }}
          >
            Daftar
          </button>
        </div>

        {/* Alert */}
        {message && (
          <div
            {...stylex.props(
              message.type === 'success' ? styles.alertSuccess : styles.alertError
            )}
          >
            {message.text}
          </div>
        )}

        {/* Forms */}
        {tab === 'login' ? (
          <form onSubmit={handleLogin} {...stylex.props(styles.form)}>
            <div {...stylex.props(styles.fieldGroup)}>
              <label {...stylex.props(styles.label)}>Email</label>
              <input
                type="email"
                required
                placeholder="nama@polmed.ac.id"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                {...stylex.props(styles.input)}
              />
            </div>

            <div {...stylex.props(styles.fieldGroup)}>
              <label {...stylex.props(styles.label)}>Kata Sandi (Password)</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                {...stylex.props(styles.input)}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              {...stylex.props(styles.btnSubmit)}
            >
              {loading ? 'Memproses...' : 'Masuk Sekarang'}
            </button>

            {/* Quick credentials hint */}
            <div {...stylex.props(styles.hintBox)}>
              <strong>Akun Bawaan (Seed):</strong>
              <br />
              Admin: leader.trpl@polmed.ac.id / PolmedTRPL2026!{' '}
              <button
                type="button"
                {...stylex.props(styles.quickLoginBtn)}
                onClick={() => {
                  setEmail('leader.trpl@polmed.ac.id')
                  setPassword('PolmedTRPL2026!')
                }}
              >
                (Gunakan)
              </button>
              <br />
              Peserta: peserta.trpl@polmed.ac.id / MahasiswaTRPL2026!{' '}
              <button
                type="button"
                {...stylex.props(styles.quickLoginBtn)}
                onClick={() => {
                  setEmail('peserta.trpl@polmed.ac.id')
                  setPassword('MahasiswaTRPL2026!')
                }}
              >
                (Gunakan)
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRegister} {...stylex.props(styles.form)}>
            <div {...stylex.props(styles.fieldGroup)}>
              <label {...stylex.props(styles.label)}>Nama Lengkap / Ketua Tim</label>
              <input
                type="text"
                required
                placeholder="Nama Mahasiswa"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                {...stylex.props(styles.input)}
              />
            </div>

            <div {...stylex.props(styles.fieldGroup)}>
              <label {...stylex.props(styles.label)}>NIM (Nomor Induk Mahasiswa)</label>
              <input
                type="text"
                placeholder="Contoh: 2205181050"
                value={nim}
                onChange={(e) => setNim(e.target.value)}
                {...stylex.props(styles.input)}
              />
            </div>

            <div {...stylex.props(styles.fieldGroup)}>
              <label {...stylex.props(styles.label)}>Institusi / Kampus</label>
              <input
                type="text"
                required
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                {...stylex.props(styles.input)}
              />
            </div>

            <div {...stylex.props(styles.fieldGroup)}>
              <label {...stylex.props(styles.label)}>Nomor WhatsApp</label>
              <input
                type="tel"
                placeholder="08xxxxxxxxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                {...stylex.props(styles.input)}
              />
            </div>

            <div {...stylex.props(styles.fieldGroup)}>
              <label {...stylex.props(styles.label)}>Email</label>
              <input
                type="email"
                required
                placeholder="email@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                {...stylex.props(styles.input)}
              />
            </div>

            <div {...stylex.props(styles.fieldGroup)}>
              <label {...stylex.props(styles.label)}>Kata Sandi (Password)</label>
              <input
                type="password"
                required
                placeholder="Minimal 6 karakter"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                {...stylex.props(styles.input)}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              {...stylex.props(styles.btnSubmit)}
            >
              {loading ? 'Mendaftarkan...' : 'Buat Akun Sekarang'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
