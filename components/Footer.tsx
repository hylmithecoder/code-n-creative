import React from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts } from '@/lib/stylex/tokens.stylex'
import { Logo } from '@/components/Logo'

const styles = stylex.create({
  footer: {
    marginTop: 'auto',
    '@media print': {
      display: 'none',
    },
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
  },
  inner: {
    maxWidth: 1160,
    marginInline: 'auto',
    paddingInline: 24,
    paddingTop: 48,
    paddingBottom: 32,
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: 40,
  },
  brand: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
    gridColumn: 'span 2',
    '@media (max-width: 720px)': {
      gridColumn: 'auto',
    },
  },
  brandRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
  },
  brandName: {
    fontFamily: fonts.mono,
    fontSize: 14,
    fontWeight: 700,
    color: colors.text,
  },
  desc: {
    fontSize: 14,
    lineHeight: 1.6,
    color: colors.textDim,
    maxWidth: 420,
  },
  heading: {
    fontFamily: fonts.mono,
    fontSize: 12,
    fontWeight: 500,
    color: colors.textMuted,
    marginBottom: 12,
  },
  list: {
    listStyle: 'none',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    fontSize: 14,
    color: colors.textDim,
  },
  bottom: {
    maxWidth: 1160,
    marginInline: 'auto',
    paddingInline: 24,
    paddingBlock: 20,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
})

export function Footer() {
  return (
    <footer {...stylex.props(styles.footer)}>
      <div {...stylex.props(styles.inner)}>
        <div {...stylex.props(styles.brand)}>
          <div {...stylex.props(styles.brandRow)}>
            <Logo size={40} />
            <span {...stylex.props(styles.brandName)}>TRPL Coding Camp</span>
          </div>
          <p {...stylex.props(styles.desc)}>
            Coding camp yang diselenggarakan Himpunan Mahasiswa Program Studi Teknologi Rekayasa Perangkat
            Lunak, Politeknik Negeri Medan.
          </p>
        </div>

        <div>
          <h4 {...stylex.props(styles.heading)}>Institusi</h4>
          <ul {...stylex.props(styles.list)}>
            <li>Politeknik Negeri Medan</li>
            <li>Jurusan Teknik Komputer & Informatika</li>
            <li>Sarjana Terapan TRPL</li>
          </ul>
        </div>

        <div>
          <h4 {...stylex.props(styles.heading)}>Camp</h4>
          <ul {...stylex.props(styles.list)}>
            <li>Learning path</li>
            <li>Latihan & kuis mingguan</li>
            <li>Tim hingga 5 orang</li>
            <li>E-sertifikat</li>
          </ul>
        </div>
      </div>

      <div {...stylex.props(styles.bottom)}>© {new Date().getFullYear()} HMPS TRPL Politeknik Negeri Medan</div>
    </footer>
  )
}
