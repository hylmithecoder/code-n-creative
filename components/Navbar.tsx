'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Logo } from '@/components/Logo'
import { Icon, type IconName } from '@/components/Icon'
import { Button } from '@/components/Button'
import { useAuth } from '@/components/AuthProvider'
import { LiveStatus } from '@/components/LiveStatus'
import { ProfileModal } from '@/components/ProfileModal'
import { GitHubIcon } from '@/components/GitHubIcon'
import type { Profile } from '@/lib/supabase/scheme'

const MOBILE = '@media (max-width: 720px)'

const ROLE_LABELS: Record<Profile['role'], string> = {
  admin: 'Admin',
  committee: 'Panitia',
  participant: 'Peserta',
}

const PARTICIPANT_LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: '/dashboard', label: 'Dashboard', icon: 'space_dashboard' },
  { href: '/tim', label: 'Tim', icon: 'groups' },
  { href: '/jadwal', label: 'Jadwal', icon: 'calendar_month' },
  { href: '/lab', label: 'Lab PHP', icon: 'terminal' },
  { href: '/sertifikat', label: 'Sertifikat', icon: 'workspace_premium' },
]

const STAFF_LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: '/admin', label: 'Ringkasan', icon: 'space_dashboard' },
  { href: '/admin/peserta', label: 'Peserta', icon: 'badge' },
  { href: '/admin/tim', label: 'Tim', icon: 'groups' },
  { href: '/admin/path', label: 'Path', icon: 'route' },
  { href: '/admin/jadwal', label: 'Jadwal', icon: 'calendar_month' },
  { href: '/admin/review', label: 'Review', icon: 'rate_review' },
  { href: '/lab', label: 'Lab PHP', icon: 'terminal' },
  { href: '/admin/mcp', label: 'Integrasi MCP', icon: 'link' },
]

const styles = stylex.create({
  header: {
    position: 'sticky',
    top: 0,
    zIndex: 50,
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    '@media print': {
      display: 'none',
    },
  },
  inner: {
    maxWidth: 1160,
    marginInline: 'auto',
    paddingInline: { default: 24, [MOBILE]: 16 },
    height: 64,
    display: 'flex',
    alignItems: 'center',
    gap: 16,
  },
  brand: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    marginRight: 'auto',
    flexShrink: 0,
  },
  brandText: {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
  },
  brandTitle: {
    fontFamily: fonts.mono,
    fontSize: 14,
    fontWeight: 700,
    color: colors.text,
    letterSpacing: '-0.02em',
  },
  brandSub: {
    display: { default: 'block', [MOBILE]: 'none' },
    fontSize: 12,
    color: colors.textMuted,
  },
  subnav: {
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
  },
  subnavInner: {
    maxWidth: 1160,
    marginInline: 'auto',
    paddingInline: { default: 20, [MOBILE]: 12 },
    display: 'flex',
    gap: 4,
    overflowX: 'auto',
    scrollbarWidth: 'none',
  },
  navLink: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingInline: 12,
    borderBottomWidth: 2,
    borderBottomStyle: 'solid',
    borderBottomColor: 'transparent',
    fontFamily: fonts.mono,
    fontSize: 13,
    whiteSpace: 'nowrap',
    color: {
      default: colors.textMuted,
      ':hover': colors.text,
    },
  },
  navLinkActive: {
    color: colors.text,
    borderBottomColor: colors.brand,
  },
  user: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  userButton: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    paddingBlock: 4,
    paddingInline: 8,
    borderWidth: 0,
    borderRadius: radii.md,
    backgroundColor: {
      default: 'transparent',
      ':hover': colors.surfaceRaised,
    },
    color: 'inherit',
    cursor: 'pointer',
    textAlign: 'left',
    transitionProperty: 'background-color',
    transitionDuration: '120ms',
    outlineOffset: 2,
    ':focus-visible': {
      outline: `2px solid ${colors.sky}`,
    },
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: '50%',
    display: 'grid',
    placeItems: 'center',
    backgroundColor: colors.brandSoft,
    color: colors.brandHover,
    fontFamily: fonts.mono,
    fontSize: 12,
    fontWeight: 700,
    flexShrink: 0,
  },
  userText: {
    display: { default: 'flex', [MOBILE]: 'none' },
    flexDirection: 'column',
    gap: 2,
    maxWidth: 180,
  },
  userNameRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  },
  userName: {
    fontSize: 13,
    fontWeight: 500,
    color: colors.text,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  userRole: {
    fontFamily: fonts.mono,
    fontSize: 11,
    color: colors.textMuted,
  },
  githubLink: {
    display: 'inline-flex',
    alignItems: 'center',
    color: colors.textMuted,
    ':hover': {
      color: colors.text,
    },
  },
})

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

function isActive(pathname: string, href: string) {
  if (href === '/admin' || href === '/dashboard') return pathname === href
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function Navbar() {
  const { profile, isStaff, signOut } = useAuth()
  const pathname = usePathname()
  const router = useRouter()
  const [profileModalOpen, setProfileModalOpen] = useState(false)

  const links = !profile || profile.must_change_password ? [] : isStaff ? STAFF_LINKS : PARTICIPANT_LINKS

  async function handleSignOut() {
    await signOut()
    router.replace('/')
  }

  return (
    <>
    <header {...stylex.props(styles.header)}>
      <div {...stylex.props(styles.inner)}>
        <Link href="/" {...stylex.props(styles.brand)}>
          <Logo size={36} priority />
          <span {...stylex.props(styles.brandText)}>
            <span {...stylex.props(styles.brandTitle)}>TRPL Coding Camp</span>
            <span {...stylex.props(styles.brandSub)}>HMPS TRPL · Politeknik Negeri Medan</span>
          </span>
        </Link>

        {profile ? (
          <>
            <LiveStatus />
            <div {...stylex.props(styles.user)}>
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                {...stylex.props(styles.userButton)}
                title="Klik untuk edit profil & GitHub"
              >
                <span {...stylex.props(styles.avatar)} aria-hidden="true">
                  {initials(profile.full_name)}
                </span>
                <span {...stylex.props(styles.userText)}>
                  <span {...stylex.props(styles.userNameRow)}>
                    <span {...stylex.props(styles.userName)}>{profile.full_name}</span>
                    {profile.github_url && (
                      <span
                        {...stylex.props(styles.githubLink)}
                        title={`GitHub: ${profile.github_url}`}
                        aria-label="GitHub profile"
                      >
                        <GitHubIcon size={14} />
                      </span>
                    )}
                  </span>
                  <span {...stylex.props(styles.userRole)}>
                    {ROLE_LABELS[profile.role]}
                    {profile.nim ? ` · ${profile.nim}` : ''}
                  </span>
                </span>
              </button>
            </div>
            <Button variant="ghost" size="sm" onClick={handleSignOut} aria-label="Keluar" title="Keluar">
              <Icon name="logout" size={18} />
            </Button>
          </>
        ) : (
          pathname !== '/masuk' && (
            <Button size="sm" icon="login" href="/masuk">
              Masuk
            </Button>
          )
        )}
      </div>

      {links.length > 0 && (
        <nav {...stylex.props(styles.subnav)} aria-label="Navigasi utama">
          <div {...stylex.props(styles.subnavInner)}>
            {links.map((link) => {
              const active = isActive(pathname, link.href)
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? 'page' : undefined}
                  {...stylex.props(styles.navLink, active && styles.navLinkActive)}
                >
                  <Icon name={link.icon} size={18} />
                  {link.label}
                </Link>
              )
            })}
          </div>
        </nav>
      )}
    </header>
    {profile && (
      <ProfileModal
        open={profileModalOpen}
        profile={profile}
        onClose={() => setProfileModalOpen(false)}
      />
    )}
    </>
  )
}
