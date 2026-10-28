'use client'

import React, { Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Alert } from '@/components/Alert'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { Field } from '@/components/Field'
import { Icon } from '@/components/Icon'
import { Page, PageHeader } from '@/components/Page'
import { Panel } from '@/components/Panel'
import { RequireAuth } from '@/components/RequireAuth'
import { LoadingState } from '@/components/States'
import { formatDateTime } from '@/lib/camp'
import { errorMessage } from '@/lib/hooks/useAsync'
import { realtime } from '@/lib/realtime/client'
import type { AttendanceCheckInResult } from '@/lib/realtime/protocol'
import type { Profile } from '@/lib/supabase/scheme'

const styles = stylex.create({
  wrap: {
    maxWidth: 560,
    marginInline: 'auto',
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: 20,
  },
  resultCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
    padding: 24,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(98, 210, 162, 0.45)',
    borderRadius: radii.lg,
  },
  headRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 999,
    backgroundColor: 'rgba(98, 210, 162, 0.14)',
    color: colors.success,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionTitle: {
    fontFamily: fonts.mono,
    fontSize: 20,
    fontWeight: 700,
    color: colors.text,
  },
  metaGrid: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    padding: 14,
    borderRadius: radii.md,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.textDim,
  },
  metaRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  actions: {
    display: 'flex',
    gap: 10,
    flexWrap: 'wrap',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
})

function extractToken(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  try {
    const url = new URL(trimmed)
    return url.searchParams.get('kode')?.trim() || trimmed
  } catch {
    return trimmed
  }
}

function CheckInContent({ profile }: { profile: Profile }) {
  const searchParams = useSearchParams()
  const initialCode = searchParams.get('kode')?.trim() ?? ''

  const [manualInput, setManualInput] = useState(initialCode)
  const [busy, setBusy] = useState(Boolean(initialCode))
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<AttendanceCheckInResult | null>(null)
  const autoTriggered = useRef<string | null>(null)

  async function submitToken(rawToken: string) {
    const token = extractToken(rawToken)
    if (!token) {
      setError('Masukkan kode atau tautan absensi terlebih dahulu.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await realtime.request('attendance.checkin', { token })
      setResult(res)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (initialCode && autoTriggered.current !== initialCode) {
      autoTriggered.current = initialCode
      void submitToken(initialCode)
    }
  }, [initialCode])

  return (
    <Page>
      <div {...stylex.props(styles.wrap)}>
        <PageHeader
          kicker="kehadiran"
          title="Absensi Pertemuan"
          description="Kehadiran dicatat otomatis saat kamu membuka tautan absensi atau memindai QR Code dari panitia."
        />

        {busy && !result && <LoadingState />}

        {error && <Alert type="error">{error}</Alert>}

        {result ? (
          <div {...stylex.props(styles.resultCard)}>
            <div {...stylex.props(styles.headRow)}>
              <div {...stylex.props(styles.iconCircle)}>
                <Icon name="how_to_reg" size={26} />
              </div>
              <Badge tone="success">
                {result.already_checked_in ? 'Kehadiran sudah tercatat' : 'Berhasil hadir'}
              </Badge>
            </div>

            <div>
              <h2 {...stylex.props(styles.sessionTitle)}>{result.title}</h2>
            </div>

            <div {...stylex.props(styles.metaGrid)}>
              <div {...stylex.props(styles.metaRow)}>
                <Icon name="person" size={16} />
                <span>
                  {profile.full_name}
                  {profile.nim ? ` · NIM ${profile.nim}` : ''}
                </span>
              </div>
              <div {...stylex.props(styles.metaRow)}>
                <Icon name="calendar_month" size={16} />
                <span>Jadwal: {formatDateTime(result.starts_at)}</span>
              </div>
              {result.location && (
                <div {...stylex.props(styles.metaRow)}>
                  <Icon name="location_on" size={16} />
                  <span>{result.location}</span>
                </div>
              )}
              <div {...stylex.props(styles.metaRow)}>
                <Icon name="task_alt" size={16} />
                <span>Waktu absen: {formatDateTime(result.checked_in_at)}</span>
              </div>
            </div>

            <div {...stylex.props(styles.actions)}>
              <Button href="/jadwal" icon="calendar_month">
                Buka jadwal & materi
              </Button>
              <Button href="/sertifikat" variant="secondary" icon="workspace_premium">
                Cek progres sertifikat
              </Button>
            </div>
          </div>
        ) : (
          !busy && (
            <Panel title="Masukkan kode / tautan absensi">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void submitToken(manualInput)
                }}
                {...stylex.props(styles.form)}
              >
                <Field
                  label="Kode atau URL absensi"
                  icon="qr_code_2"
                  hint="Tempel tautan absensi dari panitia atau pindai QR Code di layar pertemuan."
                  inputProps={{
                    type: 'text',
                    required: true,
                    placeholder: 'Contoh: https://.../absen?kode=...',
                    value: manualInput,
                    onChange: (e) => setManualInput(e.target.value),
                  }}
                />
                <div {...stylex.props(styles.actions)}>
                  <Button type="submit" icon="how_to_reg" disabled={busy}>
                    Catat kehadiran
                  </Button>
                  <Button href="/jadwal" variant="ghost">
                    Kembali ke jadwal
                  </Button>
                </div>
              </form>
            </Panel>
          )
        )}
      </div>
    </Page>
  )
}

export default function AttendanceCheckInPage() {
  return (
    <RequireAuth>
      {(profile) => (
        <Suspense fallback={<LoadingState />}>
          <CheckInContent profile={profile} />
        </Suspense>
      )}
    </RequireAuth>
  )
}
