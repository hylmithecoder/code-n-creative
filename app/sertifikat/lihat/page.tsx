'use client'

import React, { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts } from '@/lib/stylex/tokens.stylex'
import { Button } from '@/components/Button'
import { Logo } from '@/components/Logo'
import { Page } from '@/components/Page'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { createClient } from '@/lib/supabase/client'
import { useAsync } from '@/lib/hooks/useAsync'
import { formatDate } from '@/lib/camp'
import type { Certificate } from '@/lib/supabase/scheme'

interface CertificateView extends Certificate {
  profile: { full_name: string; nim: string | null; institution: string } | null
  path: { title: string } | null
}

// Printed certificate uses fixed light colours so it reads well on paper.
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
  sheet: {
    position: 'relative',
    width: '100%',
    aspectRatio: '297 / 210',
    backgroundColor: '#FBFAFF',
    color: '#1B1733',
    borderRadius: 8,
    overflow: 'hidden',
    containerType: 'inline-size',
    '@media print': {
      borderRadius: 0,
    },
  },
  frame: {
    position: 'absolute',
    inset: '3cqi',
    borderWidth: '0.25cqi',
    borderStyle: 'solid',
    borderColor: '#7563C2',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '1.6cqi',
    paddingInline: '6cqi',
    textAlign: 'center',
  },
  org: {
    fontFamily: fonts.mono,
    fontSize: '1.3cqi',
    letterSpacing: '0.2em',
    textTransform: 'uppercase',
    color: '#5B5478',
  },
  heading: {
    fontFamily: fonts.mono,
    fontSize: '3.6cqi',
    fontWeight: 700,
    letterSpacing: '-0.02em',
    color: '#4B3E96',
  },
  given: {
    fontSize: '1.5cqi',
    color: '#5B5478',
  },
  name: {
    fontSize: '4.4cqi',
    fontWeight: 700,
    letterSpacing: '-0.02em',
    paddingBottom: '0.6cqi',
    borderBottomWidth: '0.15cqi',
    borderBottomStyle: 'solid',
    borderBottomColor: '#C9C2EA',
    minWidth: '50%',
  },
  nim: {
    fontFamily: fonts.mono,
    fontSize: '1.3cqi',
    color: '#5B5478',
  },
  body: {
    fontSize: '1.6cqi',
    lineHeight: 1.6,
    color: '#3A3456',
    maxWidth: '70%',
  },
  path: {
    fontWeight: 700,
    color: '#1B1733',
  },
  footer: {
    marginTop: '1.5cqi',
    display: 'flex',
    justifyContent: 'space-between',
    width: '100%',
    fontFamily: fonts.mono,
    fontSize: '1.1cqi',
    color: '#5B5478',
    textAlign: 'left',
  },
  footerRight: {
    textAlign: 'right',
  },
})

function CertificateRoute() {
  const id = useSearchParams().get('id') ?? ''
  const cert = useAsync(async () => {
    if (!id) return null
    const { data, error } = await createClient()
      .from('certificates')
      .select('*, profile:profiles(full_name, nim, institution), path:learning_paths(title)')
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    return data as CertificateView | null
  }, [id])

  if (cert.loading) return <LoadingState />
  if (cert.error) return <Page><ErrorState message={cert.error} /></Page>
  if (!cert.data) {
    return (
      <Page>
        <EmptyState icon="workspace_premium" title="Sertifikat tidak ditemukan" description="Periksa kembali tautan verifikasi." />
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

      <div {...stylex.props(styles.sheet)}>
        <div {...stylex.props(styles.frame)}>
          <Logo size={96} />
          <span {...stylex.props(styles.org)}>HMPS TRPL · Politeknik Negeri Medan</span>
          <h1 {...stylex.props(styles.heading)}>Sertifikat Penyelesaian</h1>
          <span {...stylex.props(styles.given)}>diberikan kepada</span>
          <span {...stylex.props(styles.name)}>{c.profile?.full_name ?? '—'}</span>
          {c.profile?.nim && <span {...stylex.props(styles.nim)}>NIM {c.profile.nim}</span>}
          <p {...stylex.props(styles.body)}>
            atas keberhasilannya menyelesaikan learning path{' '}
            <span {...stylex.props(styles.path)}>{c.path?.title ?? '—'}</span> pada TRPL Coding Camp dengan{' '}
            {c.approved_count} latihan dinyatakan lulus.
          </p>
          <div {...stylex.props(styles.footer)}>
            <span>
              No. {c.certificate_no}
              <br />
              Terbit {formatDate(c.issued_at)}
            </span>
            <span {...stylex.props(styles.footerRight)}>
              Verifikasi:
              <br />
              {typeof window !== 'undefined' ? window.location.host : ''}/sertifikat/lihat?id={c.id}
            </span>
          </div>
        </div>
      </div>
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
