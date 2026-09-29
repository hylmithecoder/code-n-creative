'use client'

import React from 'react'
import * as stylex from '@stylexjs/stylex'
import type { Profile } from '@/lib/supabase/scheme'

const styles = stylex.create({
  navWrapper: {
    position: 'sticky',
    top: 0,
    zIndex: 50,
    width: '100%',
    backgroundColor: 'rgba(7, 15, 43, 0.85)',
    backdropFilter: 'blur(12px)',
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  navContainer: {
    maxWidth: 1200,
    marginInline: 'auto',
    paddingInline: 24,
    height: 68,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    textDecoration: 'none',
    cursor: 'pointer',
  },
  logoBadge: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#008DDA',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#ffffff',
    fontWeight: 800,
    fontSize: 16,
    letterSpacing: '-0.02em',
    boxShadow: '0 4px 14px rgba(0, 141, 218, 0.35)',
  },
  brandTextWrapper: {
    display: 'flex',
    flexDirection: 'column',
  },
  brandTitle: {
    fontSize: 15,
    fontWeight: 700,
    color: '#ffffff',
    letterSpacing: '-0.02em',
    lineHeight: 1.2,
  },
  brandSubtitle: {
    fontSize: 11,
    fontWeight: 500,
    color: '#94A3B8',
    letterSpacing: '0.02em',
  },
  navLinks: {
    display: 'flex',
    alignItems: 'center',
    gap: 28,
  },
  navLink: {
    fontSize: 13,
    fontWeight: 500,
    color: '#94A3B8',
    backgroundColor: 'transparent',
    borderWidth: 0,
    cursor: 'pointer',
    paddingInline: 4,
    paddingBlock: 6,
    transition: 'color 0.2s ease',
    ':hover': {
      color: '#FFFFFF',
    },
  },
  navLinkActive: {
    color: '#008DDA',
    fontWeight: 600,
  },
  actionsGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
  },
  userBadge: {
    fontSize: 11,
    fontWeight: 600,
    paddingInline: 8,
    paddingBlock: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(0, 141, 218, 0.15)',
    color: '#008DDA',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(0, 141, 218, 0.3)',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  btnPrimary: {
    height: 38,
    paddingInline: 18,
    borderRadius: 8,
    backgroundColor: '#008DDA',
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 600,
    borderWidth: 0,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    transition: 'transform 0.15s ease, background-color 0.2s ease, box-shadow 0.2s ease',
    boxShadow: '0 2px 8px rgba(0, 141, 218, 0.25)',
    ':hover': {
      backgroundColor: '#0077BA',
      transform: 'translateY(-1px)',
    },
    ':active': {
      transform: 'scale(0.98)',
    },
  },
  btnSecondary: {
    height: 38,
    paddingInline: 14,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    color: '#E0E7FF',
    fontSize: 13,
    fontWeight: 500,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.12)',
    cursor: 'pointer',
    transition: 'background-color 0.2s ease, border-color 0.2s ease',
    ':hover': {
      backgroundColor: 'rgba(255, 255, 255, 0.1)',
      borderColor: 'rgba(255, 255, 255, 0.25)',
    },
  },
})

interface NavbarProps {
  user?: Profile | null
  currentPage: 'landing' | 'login' | 'dashboard'
  onNavigate: (page: 'landing' | 'login' | 'dashboard') => void
  onSignOut?: () => void
}

export function Navbar({ user, currentPage, onNavigate, onSignOut }: NavbarProps) {
  return (
    <header {...stylex.props(styles.navWrapper)}>
      <div {...stylex.props(styles.navContainer)}>
        {/* Brand */}
        <div {...stylex.props(styles.brandGroup)} onClick={() => onNavigate('landing')}>
          <div {...stylex.props(styles.logoBadge)}>TR</div>
          <div {...stylex.props(styles.brandTextWrapper)}>
            <span {...stylex.props(styles.brandTitle)}>HMPS TRPL</span>
            <span {...stylex.props(styles.brandSubtitle)}>Politeknik Negeri Medan</span>
          </div>
        </div>

        {/* Links */}
        <nav {...stylex.props(styles.navLinks)}>
          <button
            type="button"
            {...stylex.props(
              styles.navLink,
              currentPage === 'landing' && styles.navLinkActive
            )}
            onClick={() => onNavigate('landing')}
          >
            Seminar & Showcase
          </button>
          {user && (
            <button
              type="button"
              {...stylex.props(
                styles.navLink,
                currentPage === 'dashboard' && styles.navLinkActive
              )}
              onClick={() => onNavigate('dashboard')}
            >
              Dashboard
            </button>
          )}
        </nav>

        {/* Action Buttons */}
        <div {...stylex.props(styles.actionsGroup)}>
          {user ? (
            <>
              <span {...stylex.props(styles.userBadge)}>{user.role}</span>
              <button
                type="button"
                {...stylex.props(styles.btnPrimary)}
                onClick={() => onNavigate('dashboard')}
              >
                Buka Dashboard
              </button>
              {onSignOut && (
                <button
                  type="button"
                  {...stylex.props(styles.btnSecondary)}
                  onClick={onSignOut}
                >
                  Keluar
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              {...stylex.props(styles.btnPrimary)}
              onClick={() => onNavigate('login')}
            >
              Masuk / Daftar
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
