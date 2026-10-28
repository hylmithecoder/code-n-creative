'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Alert } from '@/components/Alert'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { Page, PageHeader } from '@/components/Page'
import { Progress } from '@/components/Progress'
import { RequireAuth } from '@/components/RequireAuth'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { errorMessage } from '@/lib/hooks/useAsync'
import { useLive } from '@/lib/hooks/useLive'
import { realtime } from '@/lib/realtime/client'
import type { Profile } from '@/lib/supabase/scheme'

const styles = stylex.create({
  list: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
    gap: 16,
  },
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
    padding: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.lg,
  },
  cardDone: {
    borderColor: 'rgba(98, 210, 162, 0.35)',
  },
  head: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  icon: {
    color: colors.sky,
  },
  iconDone: {
    color: colors.success,
  },
  title: {
    fontFamily: fonts.mono,
    fontSize: 16,
    fontWeight: 700,
    color: colors.text,
  },
  count: {
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.textDim,
  },
  countValue: {
    color: colors.text,
    fontWeight: 700,
  },
  hint: {
    fontSize: 13,
    lineHeight: 1.5,
    color: colors.textMuted,
  },
})

function Certificates({ profile }: { profile: Profile }) {
  const router = useRouter()
  const progress = useLive(
    () => realtime.request('progress.mine'),
    ['submissions', 'path_enrollments', 'certificates', 'learning_paths', 'exercises', 'camp_sessions', 'session_attendances'],
    [profile.id]
  )
  const [claiming, setClaiming] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function claim(pathId: string) {
    setClaiming(pathId)
    setError(null)
    try {
      const id = await realtime.request('certificate.claim', { pathId })
      router.push(`/sertifikat/lihat?id=${id}`)
    } catch (err) {
      setError(errorMessage(err))
    }
    setClaiming(null)
  }

  if (progress.loading) return <LoadingState />
  if (progress.error || !progress.data) {
    return <Page><ErrorState message={progress.error ?? 'Gagal memuat progres.'} /></Page>
  }

  return (
    <Page>
      <PageHeader
        kicker="sertifikat"
        title="E-sertifikat"
        description="Setiap path punya syarat jumlah latihan lulus dan kehadiran pertemuan. Sertifikat dapat diklaim setelah kedua syarat terpenuhi."
      />
      {error && <Alert type="error">{error}</Alert>}

      {progress.data.length === 0 ? (
        <EmptyState
          icon="workspace_premium"
          title="Belum mengikuti path"
          description="Ikuti learning path di dashboard untuk mulai mengumpulkan latihan."
          action={<Button href="/dashboard" size="sm">Ke dashboard</Button>}
        />
      ) : (
        <div {...stylex.props(styles.list)}>
          {progress.data.map((p) => {
            const minAtt = p.min_attendance ?? 0
            const attCount = p.attended_count ?? 0
            const exOk = p.approved_count >= p.min_required
            const attOk = attCount >= minAtt
            const eligible = exOk && attOk
            const done = p.certificate_id !== null
            const remEx = Math.max(0, p.min_required - p.approved_count)
            const remAtt = Math.max(0, minAtt - attCount)
            return (
              <article key={p.path_id} {...stylex.props(styles.card, done && styles.cardDone)}>
                <div {...stylex.props(styles.head)}>
                  <Icon
                    name="workspace_premium"
                    size={28}
                    filled={done}
                    xstyle={done ? styles.iconDone : styles.icon}
                  />
                  {done ? (
                    <Badge tone="success">Terbit</Badge>
                  ) : eligible ? (
                    <Badge tone="brand">Siap diklaim</Badge>
                  ) : (
                    <Badge>Berjalan</Badge>
                  )}
                </div>
                <h2 {...stylex.props(styles.title)}>{p.path_title}</h2>
                <span {...stylex.props(styles.count)}>
                  <span {...stylex.props(styles.countValue)}>{p.approved_count}</span> / {p.min_required} latihan lulus
                </span>
                <Progress value={p.approved_count} max={p.min_required} />
                <span {...stylex.props(styles.count)}>
                  <span {...stylex.props(styles.countValue)}>{attCount}</span> /{' '}
                  {minAtt > 0 ? `${minAtt} wajib hadir` : `${p.total_sessions ?? 0} pertemuan`}
                </span>
                {minAtt > 0 && <Progress value={attCount} max={minAtt} />}
                {done ? (
                  <Button href={`/sertifikat/lihat?id=${p.certificate_id}`} variant="secondary" icon="verified">
                    Lihat sertifikat
                  </Button>
                ) : eligible ? (
                  <Button icon="workspace_premium" disabled={claiming !== null} onClick={() => claim(p.path_id)}>
                    {claiming === p.path_id ? 'Menerbitkan…' : 'Klaim sertifikat'}
                  </Button>
                ) : (
                  <p {...stylex.props(styles.hint)}>
                    Butuh{' '}
                    {[
                      remEx > 0 ? `${remEx} latihan lulus` : null,
                      remAtt > 0 ? `${remAtt} kehadiran sesi` : null,
                    ]
                      .filter(Boolean)
                      .join(' dan ')}{' '}
                    lagi.
                  </p>
                )}
              </article>
            )
          })}
        </div>
      )}
    </Page>
  )
}

export default function CertificatesRoute() {
  return <RequireAuth>{(profile) => <Certificates profile={profile} />}</RequireAuth>
}
