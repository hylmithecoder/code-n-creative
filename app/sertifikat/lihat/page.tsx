'use client'

import React, { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts } from '@/lib/stylex/tokens.stylex'
import { Button } from '@/components/Button'
import { CertificateSheet } from '@/components/CertificateSheet'
import { Page } from '@/components/Page'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { createClient } from '@/lib/supabase/client'
import { useAsync } from '@/lib/hooks/useAsync'
import type { Certificate, CertificateTemplate } from '@/lib/supabase/scheme'

interface CertificateView extends Certificate {
  profile: { full_name: string; nim: string | null; institution: string; major?: string | null } | null
  path: { title: string; slug?: string; certificate_template?: CertificateTemplate | null } | null
}

const styles = stylex.create({
  toolbar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
    '@media print': {
      display: 'none',
    },
  },
  verified: {
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.success,
  },
})

function CertificateRoute() {
  const id = useSearchParams().get('id') ?? ''
  const cert = useAsync(async () => {
    if (!id) return null
    const { data, error } = await createClient().rpc('certificate_view', { p_id: id })
    if (error) throw error
    return data as CertificateView | null
  }, [id])

  if (cert.loading) return <LoadingState />
  if (cert.error) return <Page><ErrorState message={cert.error} /></Page>
  if (!cert.data) {
    return (
      <Page>
        <EmptyState
          icon="workspace_premium"
          title="Sertifikat tidak ditemukan"
          description="Periksa kembali tautan verifikasi."
        />
      </Page>
    )
  }

  const c = cert.data
  return (
    <Page>
      <div {...stylex.props(styles.toolbar)}>
        <span {...stylex.props(styles.verified)}>✓ Sertifikat terverifikasi · {c.certificate_no}</span>
        <Button icon="print" onClick={() => window.print()}>
          Cetak / simpan PDF
        </Button>
      </div>

      <CertificateSheet
        data={{
          id: c.id,
          certificate_no: c.certificate_no,
          issued_at: c.issued_at,
          approved_count: c.approved_count,
          attended_count: c.attended_count ?? 0,
          profile: {
            full_name: c.profile?.full_name ?? '—',
            nim: c.profile?.nim ?? null,
            institution: c.profile?.institution ?? 'Politeknik Negeri Medan',
            major: c.profile?.major ?? 'Teknologi Rekayasa Perangkat Lunak',
          },
          path: {
            title: c.path?.title ?? '—',
            template: c.path?.certificate_template ?? null,
          },
        }}
      />
    </Page>
  )
}

// Static export: the certificate id comes from `?id=` and is read on the client.
export default function CertificateRoutePage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <CertificateRoute />
    </Suspense>
  )
}
