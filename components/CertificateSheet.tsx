'use client'

import React, { useMemo } from 'react'
import * as stylex from '@stylexjs/stylex'
import { fonts } from '@/lib/stylex/tokens.stylex'
import { Logo } from '@/components/Logo'
import {
  CERTIFICATE_VARIABLES,
  type CertificateRenderData,
  DEFAULT_BODY_TEMPLATE,
  formatDate,
  interpolateCertificateText,
} from '@/lib/camp'
import { buildQrSvg } from '@/lib/qr'
import type { CertificateTheme } from '@/lib/supabase/scheme'

export { CERTIFICATE_VARIABLES, type CertificateRenderData, DEFAULT_BODY_TEMPLATE, interpolateCertificateText }

interface ThemePalette {
  bg: string
  text: string
  muted: string
  accent: string
  border: string
  doubleBorder: boolean
}

const THEME_PALETTES: Record<CertificateTheme, ThemePalette> = {
  classic: {
    bg: '#FBFAFF',
    text: '#1B1733',
    muted: '#5B5478',
    accent: '#4B3E96',
    border: '#7563C2',
    doubleBorder: true,
  },
  modern: {
    bg: '#F8FAFC',
    text: '#0F172A',
    muted: '#475569',
    accent: '#0284C7',
    border: '#38BDF8',
    doubleBorder: false,
  },
  dark: {
    bg: '#0E0C1D',
    text: '#F5F3FF',
    muted: '#A59EC4',
    accent: '#A78BFA',
    border: '#6D28D9',
    doubleBorder: true,
  },
  gold: {
    bg: '#FFFDF7',
    text: '#261C10',
    muted: '#6E5A3F',
    accent: '#9A6B1F',
    border: '#C89B3C',
    doubleBorder: true,
  },
}

const styles = stylex.create({
  sheet: {
    position: 'relative',
    width: '100%',
    aspectRatio: '297 / 210',
    borderRadius: 8,
    overflow: 'hidden',
    containerType: 'inline-size',
    boxShadow: '0 16px 48px rgba(0, 0, 0, 0.28)',
    '@media print': {
      borderRadius: 0,
      boxShadow: 'none',
    },
  },
  bgImage: {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    pointerEvents: 'none',
  },
  outerFrame: {
    position: 'absolute',
    inset: '2.6cqi',
    borderStyle: 'solid',
    pointerEvents: 'none',
  },
  frame: {
    position: 'absolute',
    inset: '3.4cqi',
    borderStyle: 'solid',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBlock: '2.8cqi',
    paddingInline: '5.5cqi',
    textAlign: 'center',
  },
  topSection: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '0.8cqi',
    width: '100%',
  },
  org: {
    fontFamily: fonts.mono,
    fontSize: '1.2cqi',
    letterSpacing: '0.18em',
    textTransform: 'uppercase',
    fontWeight: 600,
  },
  heading: {
    fontFamily: fonts.mono,
    fontSize: '3.3cqi',
    fontWeight: 700,
    letterSpacing: '-0.02em',
    lineHeight: 1.15,
  },
  given: {
    fontSize: '1.35cqi',
    marginTop: '0.2cqi',
  },
  centerSection: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '0.9cqi',
    width: '100%',
  },
  name: {
    fontSize: '3.9cqi',
    fontWeight: 700,
    letterSpacing: '-0.02em',
    paddingBottom: '0.45cqi',
    borderBottomWidth: '0.15cqi',
    borderBottomStyle: 'solid',
    minWidth: '54%',
    maxWidth: '90%',
  },
  identityMeta: {
    fontFamily: fonts.mono,
    fontSize: '1.2cqi',
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: '0.8cqi',
  },
  body: {
    fontSize: '1.45cqi',
    lineHeight: 1.55,
    maxWidth: '78%',
    whiteSpace: 'pre-line',
  },
  bottomSection: {
    display: 'grid',
    gridTemplateColumns: '1fr auto 1fr',
    alignItems: 'end',
    gap: '2cqi',
    width: '100%',
    marginTop: '0.8cqi',
  },
  metaLeft: {
    fontFamily: fonts.mono,
    fontSize: '1.05cqi',
    lineHeight: 1.5,
    textAlign: 'left',
  },
  signersRow: {
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: '4cqi',
  },
  signerBox: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    minWidth: '14cqi',
  },
  sigImg: {
    height: '4.2cqi',
    maxWidth: '14cqi',
    objectFit: 'contain',
    marginBottom: '0.3cqi',
  },
  sigSpacer: {
    height: '3.6cqi',
  },
  signerName: {
    fontSize: '1.2cqi',
    fontWeight: 700,
    paddingTop: '0.35cqi',
    borderTopWidth: '0.12cqi',
    borderTopStyle: 'solid',
    width: '100%',
  },
  signerRole: {
    fontFamily: fonts.mono,
    fontSize: '1cqi',
    marginTop: '0.15cqi',
  },
  qrBox: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: '0.9cqi',
    textAlign: 'right',
    fontFamily: fonts.mono,
    fontSize: '0.95cqi',
    lineHeight: 1.4,
  },
  qrSvgWrap: {
    width: '6.2cqi',
    height: '6.2cqi',
    padding: '0.35cqi',
    backgroundColor: '#FFFFFF',
    borderRadius: 4,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(0,0,0,0.12)',
    flexShrink: 0,
  },
})

export function CertificateSheet({ data }: { data: CertificateRenderData }) {
  const tpl = data.path.template ?? {}
  const themeKey: CertificateTheme = tpl.theme ?? 'classic'
  const basePalette = THEME_PALETTES[themeKey] ?? THEME_PALETTES.classic
  const accent = tpl.accent_color?.trim() || basePalette.accent
  const border = tpl.accent_color?.trim() || basePalette.border

  const orgName = tpl.org_name?.trim() || 'HMPS TRPL · Politeknik Negeri Medan'
  const title = tpl.title?.trim() || 'Sertifikat Penyelesaian'
  const subtitle = tpl.subtitle?.trim() || 'diberikan kepada'
  const bodyTemplate = tpl.body_template?.trim() || DEFAULT_BODY_TEMPLATE
  const showNim = tpl.show_nim ?? true
  const showInstitution = tpl.show_institution ?? true
  const showMajor = tpl.show_major ?? false
  const showQr = tpl.show_qr ?? true
  const signers = (tpl.signers ?? []).filter((s) => s.name.trim() || s.role.trim())

  const bodyText = useMemo(() => interpolateCertificateText(bodyTemplate, data), [bodyTemplate, data])

  const verifyUrl =
    data.verifyUrl ||
    `${typeof window !== 'undefined' ? window.location.origin : 'https://codencreative.ilmeee.com'}/sertifikat/lihat?id=${data.id}`

  const qr = useMemo(() => {
    try {
      return buildQrSvg(verifyUrl, 1)
    } catch {
      return null
    }
  }, [verifyUrl])

  const metaParts: string[] = []
  if (showNim && data.profile.nim) metaParts.push(`NIM ${data.profile.nim}`)
  if (showMajor && data.profile.major) metaParts.push(data.profile.major)
  if (showInstitution && data.profile.institution) metaParts.push(data.profile.institution)

  return (
    <div
      {...stylex.props(styles.sheet)}
      style={{
        backgroundColor: basePalette.bg,
        color: basePalette.text,
      }}
    >
      {tpl.bg_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={tpl.bg_url} alt="" {...stylex.props(styles.bgImage)} />
      )}

      {basePalette.doubleBorder && !tpl.bg_url && (
        <div
          {...stylex.props(styles.outerFrame)}
          style={{ borderWidth: '0.12cqi', borderColor: border, opacity: 0.45 }}
        />
      )}

      <div
        {...stylex.props(styles.frame)}
        style={{
          borderWidth: tpl.bg_url ? '0cqi' : '0.25cqi',
          borderColor: border,
        }}
      >
        <div {...stylex.props(styles.topSection)}>
          <Logo size={64} />
          <span {...stylex.props(styles.org)} style={{ color: basePalette.muted }}>
            {orgName}
          </span>
          <h1 {...stylex.props(styles.heading)} style={{ color: accent }}>
            {title}
          </h1>
          <span {...stylex.props(styles.given)} style={{ color: basePalette.muted }}>
            {subtitle}
          </span>
        </div>

        <div {...stylex.props(styles.centerSection)}>
          <span
            {...stylex.props(styles.name)}
            style={{ color: basePalette.text, borderBottomColor: border }}
          >
            {data.profile.full_name || '—'}
          </span>
          {metaParts.length > 0 && (
            <div {...stylex.props(styles.identityMeta)} style={{ color: basePalette.muted }}>
              {metaParts.join(' · ')}
            </div>
          )}
          <p {...stylex.props(styles.body)} style={{ color: basePalette.text }}>
            {bodyText}
          </p>
        </div>

        <div {...stylex.props(styles.bottomSection)}>
          <div {...stylex.props(styles.metaLeft)} style={{ color: basePalette.muted }}>
            <strong>No. {data.certificate_no}</strong>
            <br />
            Terbit {formatDate(data.issued_at)}
            <br />
            Path: {data.path.title}
          </div>

          <div {...stylex.props(styles.signersRow)}>
            {signers.map((sig, idx) => (
              <div key={idx} {...stylex.props(styles.signerBox)}>
                {sig.signature_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={sig.signature_url} alt={sig.name} {...stylex.props(styles.sigImg)} />
                ) : (
                  <div {...stylex.props(styles.sigSpacer)} />
                )}
                <span
                  {...stylex.props(styles.signerName)}
                  style={{ color: basePalette.text, borderTopColor: border }}
                >
                  {sig.name}
                </span>
                <span {...stylex.props(styles.signerRole)} style={{ color: basePalette.muted }}>
                  {sig.role}
                </span>
              </div>
            ))}
          </div>

          <div {...stylex.props(styles.qrBox)} style={{ color: basePalette.muted }}>
            <div>
              Verifikasi Sertifikat
              <br />
              <span>/sertifikat/lihat?id={data.id.slice(0, 8)}…</span>
            </div>
            {showQr && qr && (
              <div {...stylex.props(styles.qrSvgWrap)}>
                <svg
                  viewBox={`0 0 ${qr.viewBoxSize} ${qr.viewBoxSize}`}
                  width="100%"
                  height="100%"
                  shapeRendering="crispEdges"
                >
                  <rect width={qr.viewBoxSize} height={qr.viewBoxSize} fill="#FFFFFF" />
                  <path d={qr.path} fill="#111111" />
                </svg>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
