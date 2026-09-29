'use client'

import React from 'react'
import * as stylex from '@stylexjs/stylex'

const styles = stylex.create({
  footerWrapper: {
    backgroundColor: '#070F2B',
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    paddingTop: 48,
    paddingBottom: 40,
    marginTop: 'auto',
  },
  footerContainer: {
    maxWidth: 1200,
    marginInline: 'auto',
    paddingInline: 24,
    display: 'flex',
    flexDirection: 'column',
    gap: 32,
  },
  topGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: 32,
  },
  brandCol: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  brandHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  logoBadge: {
    width: 30,
    height: 30,
    borderRadius: 6,
    backgroundColor: '#008DDA',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#ffffff',
    fontWeight: 700,
    fontSize: 13,
  },
  brandTitle: {
    fontSize: 15,
    fontWeight: 700,
    color: '#ffffff',
    letterSpacing: '-0.01em',
  },
  brandDesc: {
    fontSize: 13,
    color: '#94A3B8',
    lineHeight: 1.6,
    maxWidth: 340,
  },
  colHeading: {
    fontSize: 13,
    fontWeight: 600,
    color: '#ffffff',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    marginBottom: 8,
  },
  linkList: {
    listStyle: 'none',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  linkItem: {
    fontSize: 13,
    color: '#94A3B8',
    transition: 'color 0.15s ease',
    ':hover': {
      color: '#008DDA',
    },
  },
  bottomBar: {
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
    paddingTop: 24,
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 16,
  },
  copyrightText: {
    fontSize: 12,
    color: '#64748B',
  },
  badgeText: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: '#008DDA',
    backgroundColor: 'rgba(0, 141, 218, 0.1)',
    paddingInline: 8,
    paddingBlock: 4,
    borderRadius: 4,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(0, 141, 218, 0.2)',
  },
})

export function Footer() {
  return (
    <footer {...stylex.props(styles.footerWrapper)}>
      <div {...stylex.props(styles.footerContainer)}>
        <div {...stylex.props(styles.topGrid)}>
          {/* Brand Info */}
          <div {...stylex.props(styles.brandCol)}>
            <div {...stylex.props(styles.brandHeader)}>
              <div {...stylex.props(styles.logoBadge)}>TR</div>
              <span {...stylex.props(styles.brandTitle)}>HMPS TRPL Polmed</span>
            </div>
            <p {...stylex.props(styles.brandDesc)}>
              Himpunan Mahasiswa Program Studi Teknologi Rekayasa Perangkat Lunak.
              Platform terpadu registrasi seminar dan showcase proyek software engineering.
            </p>
          </div>

          {/* Academic Info */}
          <div>
            <h4 {...stylex.props(styles.colHeading)}>Institusi</h4>
            <ul {...stylex.props(styles.linkList)}>
              <li {...stylex.props(styles.linkItem)}>Politeknik Negeri Medan</li>
              <li {...stylex.props(styles.linkItem)}>Jurusan Teknik Komputer & Informatika</li>
              <li {...stylex.props(styles.linkItem)}>Prodi Sarjana Terapan TRPL</li>
              <li {...stylex.props(styles.linkItem)}>Gedung Direktorat Lt. 5, Polmed</li>
            </ul>
          </div>

          {/* Program Links */}
          <div>
            <h4 {...stylex.props(styles.colHeading)}>Program Kerja</h4>
            <ul {...stylex.props(styles.linkList)}>
              <li {...stylex.props(styles.linkItem)}>Seminar Nasional Teknologi</li>
              <li {...stylex.props(styles.linkItem)}>Project Showcase & Exhibition</li>
              <li {...stylex.props(styles.linkItem)}>Review & Pendampingan Capstone</li>
              <li {...stylex.props(styles.linkItem)}>Workshop Software Engineering</li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div {...stylex.props(styles.bottomBar)}>
          <span {...stylex.props(styles.copyrightText)}>
            © {new Date().getFullYear()} HMPS TRPL Politeknik Negeri Medan. All rights reserved.
          </span>
          <span {...stylex.props(styles.badgeText)}>
            Build with StyleX & Supabase
          </span>
        </div>
      </div>
    </footer>
  )
}
