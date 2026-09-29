import React from 'react'
import * as stylex from '@stylexjs/stylex'
import { Card } from '@/components/Card'
import type { Event, Project, Profile } from '@/lib/supabase/scheme'

const DEFAULT_EVENT: Event = {
  id: 'demo-event',
  title: 'Seminar Nasional & Project Showcase TRPL Polmed 2026',
  slug: 'seminar-nasional-trpl-polmed-2026',
  description:
    'Ajang pameran dan seminar karya mahasiswa Rekayasa Perangkat Lunak Politeknik Negeri Medan bersama industri dan praktisi teknologi.',
  event_type: 'seminar',
  event_date: '2026-10-15T09:00:00.000Z',
  location: 'Aula Gedung Direktorat Lt. 5, Politeknik Negeri Medan',
  max_participants: 250,
  is_published: true,
  created_at: '2026-09-29T00:00:00.000Z',
  updated_at: '2026-09-29T00:00:00.000Z',
}

const SAMPLE_PROJECTS: Project[] = [
  {
    id: 'demo-1',
    title: 'Sistem Informasi Manajemen Logistik Kampus Berbasis IoT & Next.js',
    abstract: 'Platform pelacakan aset dan inventaris laboratorium TRPL menggunakan RFID dan sinkronisasi realtime database.',
    category: 'iot',
    team_name: 'Tim LogiTrack TRPL',
    team_members: [{ name: 'Fikri Haikal', nim: '2205181010' }],
    supervisor_name: 'Ir. Dosen Pembimbing, M.Kom.',
    repository_url: 'https://github.com/polmed-trpl/logitrack',
    status: 'accepted',
    score: 92.5,
    leader_id: 'sample',
    created_at: '2026-09-29T00:00:00.000Z',
    updated_at: '2026-09-29T00:00:00.000Z',
  },
  {
    id: 'demo-2',
    title: 'Aplikasi Rekomendasi Karir Mahasiswa Menggunakan AI & Large Language Models',
    abstract: 'Engine pemetaan skill kurikulum TRPL terhadap lowongan kerja software house terkemuka dengan personalisasi roadmap belajar.',
    category: 'ai_ml',
    team_name: 'DevPath AI',
    team_members: [{ name: 'Nadia Putri', nim: '2205181022' }],
    supervisor_name: 'Dosen Pembimbing AI, S.T., M.T.',
    repository_url: 'https://github.com/polmed-trpl/devpath-ai',
    status: 'accepted',
    score: 95.0,
    leader_id: 'sample',
    created_at: '2026-09-29T00:00:00.000Z',
    updated_at: '2026-09-29T00:00:00.000Z',
  },
  {
    id: 'demo-3',
    title: 'Platform Kolaborasi Kode & Peer-Review Tugas Pemrograman TRPL',
    abstract: 'Aplikasi review kode kolaboratif dengan auto-linter dan feedback langsung untuk perkuliahan pemrograman berorientasi objek.',
    category: 'web_development',
    team_name: 'CodeCraft Team',
    team_members: [{ name: 'Rian Pratama', nim: '2205181035' }],
    supervisor_name: 'Dosen Pembimbing Web, M.Cs.',
    repository_url: 'https://github.com/polmed-trpl/codecraft',
    status: 'accepted',
    score: 90.0,
    leader_id: 'sample',
    created_at: '2026-09-29T00:00:00.000Z',
    updated_at: '2026-09-29T00:00:00.000Z',
  },
]

const styles = stylex.create({
  pageWrapper: {
    display: 'flex',
    flexDirection: 'column',
    width: '100%',
  },
  heroSection: {
    position: 'relative',
    minHeight: '85vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    paddingBlock: 64,
    paddingInline: 24,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    backgroundImage: 'radial-gradient(ellipse at 50% 0%, rgba(0, 141, 218, 0.18) 0%, rgba(7, 15, 43, 0) 70%)',
  },
  heroContainer: {
    maxWidth: 960,
    marginInline: 'auto',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
    gap: 24,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.12em',
    color: '#008DDA',
    paddingInline: 12,
    paddingBlock: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 141, 218, 0.1)',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(0, 141, 218, 0.25)',
  },
  heroHeadline: {
    fontSize: 'clamp(2.4rem, 5vw, 4rem)',
    fontWeight: 800,
    letterSpacing: '-0.03em',
    lineHeight: 1.1,
    color: '#FFFFFF',
    maxWidth: '20ch',
  },
  heroSubtext: {
    fontSize: 'clamp(1rem, 1.8vw, 1.2rem)',
    color: '#94A3B8',
    lineHeight: 1.6,
    maxWidth: '55ch',
  },
  heroCtaGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 14,
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 8,
  },
  btnPrimary: {
    height: 44,
    paddingInline: 24,
    borderRadius: 8,
    backgroundColor: '#008DDA',
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 600,
    borderWidth: 0,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    boxShadow: '0 4px 14px rgba(0, 141, 218, 0.35)',
    transition: 'transform 0.15s ease, background-color 0.15s ease',
    ':hover': {
      backgroundColor: '#0077BA',
      transform: 'translateY(-1px)',
    },
    ':active': {
      transform: 'scale(0.98)',
    },
  },
  btnSecondary: {
    height: 44,
    paddingInline: 20,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 500,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.15)',
    cursor: 'pointer',
    transition: 'background-color 0.15s ease, border-color 0.15s ease',
    ':hover': {
      backgroundColor: 'rgba(255, 255, 255, 0.1)',
      borderColor: 'rgba(255, 255, 255, 0.3)',
    },
  },
  section: {
    paddingBlock: 80,
    paddingInline: 24,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  sectionContainer: {
    maxWidth: 1200,
    marginInline: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 40,
  },
  sectionHeader: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    maxWidth: 700,
  },
  sectionTitle: {
    fontSize: 28,
    fontWeight: 700,
    letterSpacing: '-0.02em',
    color: '#FFFFFF',
  },
  sectionDescription: {
    fontSize: 15,
    color: '#94A3B8',
    lineHeight: 1.6,
  },
  eventBannerCard: {
    backgroundColor: '#0B192C',
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(0, 141, 218, 0.25)',
    padding: 32,
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
    gap: 28,
    boxShadow: '0 8px 30px rgba(0, 0, 0, 0.3)',
  },
  eventMetaRow: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  eventMetaLabel: {
    fontSize: 11,
    fontFamily: 'monospace',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: '#008DDA',
  },
  eventMetaValue: {
    fontSize: 16,
    fontWeight: 600,
    color: '#FFFFFF',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
    gap: 24,
  },
  stepsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: 20,
  },
  stepCard: {
    backgroundColor: '#0B192C',
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 24,
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  stepNumber: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 141, 218, 0.2)',
    color: '#008DDA',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 14,
    fontWeight: 700,
    fontFamily: 'monospace',
  },
  stepTitle: {
    fontSize: 16,
    fontWeight: 600,
    color: '#FFFFFF',
  },
  stepDesc: {
    fontSize: 13,
    color: '#94A3B8',
    lineHeight: 1.5,
  },
  emptyNotice: {
    backgroundColor: '#0B192C',
    padding: 32,
    borderRadius: 12,
    textAlign: 'center',
    color: '#94A3B8',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
})

interface LandingPageProps {
  events?: Event[]
  projects?: Project[]
  user?: Profile | null
  onNavigate: (page: 'landing' | 'login' | 'dashboard') => void
}

export function LandingPage({
  events = [],
  projects = [],
  user,
  onNavigate,
}: LandingPageProps) {
  const currentEvent = events[0] || DEFAULT_EVENT
  const sampleProjects = projects.length > 0 ? projects : SAMPLE_PROJECTS

  return (
    <div {...stylex.props(styles.pageWrapper)}>
      {/* Hero Section */}
      <section {...stylex.props(styles.heroSection)}>
        <div {...stylex.props(styles.heroContainer)}>
          <span {...stylex.props(styles.eyebrow)}>HMPS TRPL POLMED 2026</span>
          <h1 {...stylex.props(styles.heroHeadline)}>
            Seminar & Showcase Karya Rekayasa Perangkat Lunak
          </h1>
          <p {...stylex.props(styles.heroSubtext)}>
            Ajang pameran dan presentasi karya teknologi mahasiswa TRPL Politeknik Negeri Medan bersama praktisi industri perangkat lunak.
          </p>

          <div {...stylex.props(styles.heroCtaGroup)}>
            <button
              type="button"
              {...stylex.props(styles.btnPrimary)}
              onClick={() => onNavigate(user ? 'dashboard' : 'login')}
            >
              {user ? 'Akses Dashboard Anda' : 'Daftarkan Proyek / Tim'}
            </button>
            <a
              href="#showcase"
              {...stylex.props(styles.btnSecondary)}
            >
              Eksplorasi Karya
            </a>
          </div>
        </div>
      </section>

      {/* Event Details Section */}
      <section {...stylex.props(styles.section)}>
        <div {...stylex.props(styles.sectionContainer)}>
          <div {...stylex.props(styles.sectionHeader)}>
            <h2 {...stylex.props(styles.sectionTitle)}>Agenda & Informasi Seminar</h2>
            <p {...stylex.props(styles.sectionDescription)}>
              Ikuti sesi seminar teknologi terkini dan saksikan presentasi langsung karya capstone mahasiswa TRPL.
            </p>
          </div>

          <div {...stylex.props(styles.eventBannerCard)}>
            <div {...stylex.props(styles.eventMetaRow)}>
              <span {...stylex.props(styles.eventMetaLabel)}>Nama Acara</span>
              <span {...stylex.props(styles.eventMetaValue)}>{currentEvent.title}</span>
            </div>
            <div {...stylex.props(styles.eventMetaRow)}>
              <span {...stylex.props(styles.eventMetaLabel)}>Jadwal Pelaksanaan</span>
              <span {...stylex.props(styles.eventMetaValue)}>
                {new Date(currentEvent.event_date).toLocaleDateString('id-ID', {
                  weekday: 'long',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </span>
            </div>
            <div {...stylex.props(styles.eventMetaRow)}>
              <span {...stylex.props(styles.eventMetaLabel)}>Lokasi</span>
              <span {...stylex.props(styles.eventMetaValue)}>{currentEvent.location}</span>
            </div>
            <div {...stylex.props(styles.eventMetaRow)}>
              <span {...stylex.props(styles.eventMetaLabel)}>Kapasitas Peserta</span>
              <span {...stylex.props(styles.eventMetaValue)}>{currentEvent.max_participants} Orang</span>
            </div>
          </div>
        </div>
      </section>

      {/* Alur Pendaftaran Section */}
      <section {...stylex.props(styles.section)}>
        <div {...stylex.props(styles.sectionContainer)}>
          <div {...stylex.props(styles.sectionHeader)}>
            <h2 {...stylex.props(styles.sectionTitle)}>Alur Pengajuan Karya Proyek</h2>
            <p {...stylex.props(styles.sectionDescription)}>
              Empat langkah mudah mendaftarkan capstone atau proyek software engineering tim Anda.
            </p>
          </div>

          <div {...stylex.props(styles.stepsGrid)}>
            <div {...stylex.props(styles.stepCard)}>
              <div {...stylex.props(styles.stepNumber)}>01</div>
              <h3 {...stylex.props(styles.stepTitle)}>Buat Akun Tim</h3>
              <p {...stylex.props(styles.stepDesc)}>
                Daftar akun menggunakan email dan sertakan NIM ketua tim dari Politeknik Negeri Medan atau kampus Anda.
              </p>
            </div>
            <div {...stylex.props(styles.stepCard)}>
              <div {...stylex.props(styles.stepNumber)}>02</div>
              <h3 {...stylex.props(styles.stepTitle)}>Isi Profil Proyek</h3>
              <p {...stylex.props(styles.stepDesc)}>
                Lengkapi judul proyek, abstrak latar belakang, kategori perangkat lunak, dan nama dosen pembimbing.
              </p>
            </div>
            <div {...stylex.props(styles.stepCard)}>
              <div {...stylex.props(styles.stepNumber)}>03</div>
              <h3 {...stylex.props(styles.stepTitle)}>Lengkapi Checklist</h3>
              <p {...stylex.props(styles.stepDesc)}>
                Unggah tautan repositori kode, slide presentasi pitch deck, dan demo video singkat 3 menit.
              </p>
            </div>
            <div {...stylex.props(styles.stepCard)}>
              <div {...stylex.props(styles.stepNumber)}>04</div>
              <h3 {...stylex.props(styles.stepTitle)}>Review & Presentasi</h3>
              <p {...stylex.props(styles.stepDesc)}>
                Panitia HMPS TRPL dan reviewer memeriksa kelayakan proyek untuk dipamerkan di panggung seminar.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Project Showcase Section */}
      <section id="showcase" {...stylex.props(styles.section)}>
        <div {...stylex.props(styles.sectionContainer)}>
          <div {...stylex.props(styles.sectionHeader)}>
            <h2 {...stylex.props(styles.sectionTitle)}>Showcase Karya Mahasiswa Terpilih</h2>
            <p {...stylex.props(styles.sectionDescription)}>
              Daftar proyek perangkat lunak unggulan yang telah diterima untuk dipresentasikan pada seminar tahun ini.
            </p>
          </div>

          <div {...stylex.props(styles.grid)}>
            {sampleProjects.map((proj) => (
              <Card
                key={proj.id}
                title={proj.title}
                subtitle={proj.team_name || 'Tim Mahasiswa TRPL'}
                badgeText={proj.status === 'accepted' ? 'Diterima' : 'Review'}
                badgeVariant={proj.status === 'accepted' ? 'success' : 'warning'}
                footer={
                  proj.repository_url ? (
                    <a
                      href={proj.repository_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: '#008DDA', textDecoration: 'none' }}
                    >
                      Buka Repositori ↗
                    </a>
                  ) : null
                }
              >
                <p>{proj.abstract}</p>
                {proj.supervisor_name && (
                  <p style={{ marginTop: 8, fontSize: 12, color: '#64748B' }}>
                    Pembimbing: {proj.supervisor_name}
                  </p>
                )}
              </Card>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
