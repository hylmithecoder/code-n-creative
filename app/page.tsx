'use client'

import React from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Button } from '@/components/Button'
import { Icon, type IconName } from '@/components/Icon'
import { Logo } from '@/components/Logo'
import { EmptyState, LoadingState } from '@/components/States'
import { homePathFor, useAuth } from '@/components/AuthProvider'
import { createClient } from '@/lib/supabase/client'
import { useAsync } from '@/lib/hooks/useAsync'
import type { LearningPath } from '@/lib/supabase/scheme'
import { TEAM_MAX_MEMBERS } from '@/lib/supabase/scheme'

const STEPS: { icon: IconName; title: string; desc: string }[] = [
  {
    icon: 'badge',
    title: 'Masuk dengan NIM',
    desc: 'Akun dibuat panitia dari data pendaftaran. Kata sandi awal adalah NIM, lalu wajib diganti.',
  },
  {
    icon: 'group_add',
    title: 'Bentuk tim',
    desc: `Buat tim sendiri atau gabung tim yang masih buka. Maksimal ${TEAM_MAX_MEMBERS} orang per tim.`,
  },
  {
    icon: 'assignment',
    title: 'Kerjakan latihan',
    desc: 'Setiap jadwal punya latihan: kumpulkan tugas untuk direview, atau kerjakan kuis.',
  },
  {
    icon: 'workspace_premium',
    title: 'Klaim e-sertifikat',
    desc: 'Sertifikat terbuka begitu jumlah latihan lulus memenuhi syarat path yang diikuti.',
  },
]

const MOBILE = '@media (max-width: 820px)'

const styles = stylex.create({
  container: {
    width: '100%',
    maxWidth: 1160,
    marginInline: 'auto',
    paddingInline: { default: 24, [MOBILE]: 16 },
  },
  hero: {
    display: 'grid',
    gridTemplateColumns: { default: 'minmax(0, 1fr) auto', [MOBILE]: '1fr' },
    alignItems: 'center',
    gap: 56,
    paddingTop: { default: 88, [MOBILE]: 48 },
    paddingBottom: { default: 72, [MOBILE]: 40 },
  },
  heroText: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 20,
  },
  kicker: {
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.sky,
  },
  kickerMuted: {
    color: colors.textMuted,
  },
  headline: {
    fontFamily: fonts.mono,
    fontSize: 'clamp(2rem, 4.4vw, 3.25rem)',
    fontWeight: 700,
    lineHeight: 1.1,
    letterSpacing: '-0.04em',
    color: colors.text,
    maxWidth: '17ch',
    textWrap: 'balance',
  },
  headlineAccent: {
    color: colors.brandHover,
  },
  lead: {
    fontSize: 17,
    lineHeight: 1.65,
    color: colors.textDim,
    maxWidth: '52ch',
  },
  ctaRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 8,
  },
  heroLogo: {
    display: { default: 'block', [MOBILE]: 'none' },
  },
  section: {
    paddingTop: { default: 88, [MOBILE]: 56 },
  },
  sectionTitle: {
    fontFamily: fonts.mono,
    fontSize: 24,
    fontWeight: 700,
    letterSpacing: '-0.03em',
    color: colors.text,
  },
  sectionDesc: {
    marginTop: 8,
    marginBottom: 32,
    fontSize: 15,
    lineHeight: 1.6,
    color: colors.textDim,
    maxWidth: '56ch',
  },
  steps: {
    listStyle: 'none',
    display: 'grid',
    gridTemplateColumns: { default: 'repeat(4, minmax(0, 1fr))', [MOBILE]: '1fr 1fr' },
    gap: 24,
    '@media (max-width: 520px)': {
      gridTemplateColumns: '1fr',
    },
  },
  step: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    paddingTop: 20,
    borderTopWidth: 2,
    borderTopStyle: 'solid',
    borderTopColor: colors.lineStrong,
  },
  stepFirst: {
    borderTopColor: colors.brand,
  },
  stepHead: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    color: colors.textMuted,
  },
  stepNum: {
    fontFamily: fonts.mono,
    fontSize: 13,
    color: colors.sky,
  },
  stepTitle: {
    fontSize: 16,
    fontWeight: 600,
    color: colors.text,
  },
  stepDesc: {
    fontSize: 14,
    lineHeight: 1.55,
    color: colors.textDim,
  },
  paths: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
    gap: 16,
    '@media (max-width: 520px)': {
      gridTemplateColumns: '1fr',
    },
  },
  pathCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    padding: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.lg,
  },
  pathIcon: {
    color: colors.sky,
  },
  pathTitle: {
    fontFamily: fonts.mono,
    fontSize: 16,
    fontWeight: 600,
    color: colors.text,
  },
  pathDesc: {
    fontSize: 14,
    lineHeight: 1.55,
    color: colors.textDim,
    flex: 1,
  },
  pathMeta: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  bottomSpace: {
    paddingBottom: 96,
  },
})

export default function LandingPage() {
  const { profile } = useAuth()
  const paths = useAsync(async () => {
    const { data, error } = await createClient()
      .from('learning_paths')
      .select('*')
      .eq('is_active', true)
      .order('title')
    if (error) throw error
    return data as LearningPath[]
  }, [])

  return (
    <div {...stylex.props(styles.bottomSpace)}>
      <section {...stylex.props(styles.container, styles.hero)}>
        <div {...stylex.props(styles.heroText)}>
          <span {...stylex.props(styles.kicker)}>
            coding camp <span {...stylex.props(styles.kickerMuted)}>/ hmps trpl polmed</span>
          </span>
          <h1 {...stylex.props(styles.headline)}>
            Belajar ngoding bareng tim, <span {...stylex.props(styles.headlineAccent)}>sampai tuntas.</span>
          </h1>
          <p {...stylex.props(styles.lead)}>
            Ikuti learning path, kerjakan latihan di setiap jadwal, dan kumpulkan latihan lulus sampai e-sertifikatmu
            terbuka.
          </p>
          <div {...stylex.props(styles.ctaRow)}>
            {profile ? (
              <Button icon="space_dashboard" href={homePathFor(profile)}>
                Buka dashboard
              </Button>
            ) : (
              <Button icon="login" href="/masuk">
                Masuk dengan NIM
              </Button>
            )}
            <Button variant="secondary" href="#alur">
              Cara kerja
            </Button>
          </div>
        </div>
        <Logo size={300} priority xstyle={styles.heroLogo} />
      </section>

      <section id="alur" {...stylex.props(styles.container, styles.section)}>
        <h2 {...stylex.props(styles.sectionTitle)}>Cara kerja</h2>
        <p {...stylex.props(styles.sectionDesc)}>Empat langkah dari akun pertama sampai sertifikat.</p>
        <ol {...stylex.props(styles.steps)}>
          {STEPS.map((step, i) => (
            <li key={step.title} {...stylex.props(styles.step, i === 0 && styles.stepFirst)}>
              <div {...stylex.props(styles.stepHead)}>
                <span {...stylex.props(styles.stepNum)}>{String(i + 1).padStart(2, '0')}</span>
                <Icon name={step.icon} size={20} />
              </div>
              <h3 {...stylex.props(styles.stepTitle)}>{step.title}</h3>
              <p {...stylex.props(styles.stepDesc)}>{step.desc}</p>
            </li>
          ))}
        </ol>
      </section>

      <section {...stylex.props(styles.container, styles.section)}>
        <h2 {...stylex.props(styles.sectionTitle)}>Learning path</h2>
        <p {...stylex.props(styles.sectionDesc)}>Pilih satu atau lebih path setelah masuk ke dashboard.</p>

        {paths.loading ? (
          <LoadingState />
        ) : paths.data && paths.data.length > 0 ? (
          <div {...stylex.props(styles.paths)}>
            {paths.data.map((path) => (
              <article key={path.id} {...stylex.props(styles.pathCard)}>
                <Icon name="route" size={22} xstyle={styles.pathIcon} />
                <h3 {...stylex.props(styles.pathTitle)}>{path.title}</h3>
                <p {...stylex.props(styles.pathDesc)}>{path.description || 'Deskripsi segera diumumkan.'}</p>
                <span {...stylex.props(styles.pathMeta)}>
                  <Icon name="workspace_premium" size={16} />
                  sertifikat: {path.min_exercises_for_certificate} latihan lulus
                </span>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            icon="route"
            title="Path belum dibuka"
            description="Panitia sedang menyiapkan learning path. Cek lagi setelah jadwal camp diumumkan."
          />
        )}
      </section>
    </div>
  )
}
