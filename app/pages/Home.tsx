'use client'

import React, { useState } from 'react'
import * as stylex from '@stylexjs/stylex'
import { Card } from '@/components/Card'
import type { Profile, Project, ProjectCategory } from '@/lib/supabase/scheme'
import { PROJECT_CATEGORIES, PROJECT_STATUS_LABELS } from '@/lib/supabase/scheme'

const styles = stylex.create({
  container: {
    maxWidth: 1200,
    marginInline: 'auto',
    paddingInline: 24,
    paddingBlock: 48,
    display: 'flex',
    flexDirection: 'column',
    gap: 36,
  },
  headerRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 20,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    paddingBottom: 24,
  },
  titleGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  pageTitle: {
    fontSize: 26,
    fontWeight: 700,
    color: '#FFFFFF',
    letterSpacing: '-0.02em',
  },
  pageSubtitle: {
    fontSize: 13,
    color: '#94A3B8',
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: 16,
  },
  statCard: {
    backgroundColor: '#0B192C',
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 20,
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  statLabel: {
    fontSize: 12,
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    fontFamily: 'monospace',
  },
  statValue: {
    fontSize: 28,
    fontWeight: 800,
    color: '#008DDA',
  },
  btnPrimary: {
    height: 38,
    paddingInline: 18,
    borderRadius: 8,
    backgroundColor: '#008DDA',
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 600,
    borderWidth: 0,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    boxShadow: '0 4px 14px rgba(0, 141, 218, 0.3)',
    transition: 'background-color 0.15s ease, transform 0.15s ease',
    ':hover': {
      backgroundColor: '#0077BA',
      transform: 'translateY(-1px)',
    },
  },
  sectionHeading: {
    fontSize: 18,
    fontWeight: 700,
    color: '#FFFFFF',
    marginBottom: 16,
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  projectsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
    gap: 20,
  },
  modalOverlay: {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(7, 15, 43, 0.8)',
    backdropFilter: 'blur(8px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#0B192C',
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.12)',
    padding: 28,
    width: '100%',
    maxWidth: 580,
    maxHeight: '90vh',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 20,
    boxShadow: '0 16px 50px rgba(0, 0, 0, 0.6)',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  fieldGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: 500,
    color: '#E0E7FF',
  },
  input: {
    height: 38,
    paddingInline: 12,
    backgroundColor: '#070F2B',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 8,
    color: '#FFFFFF',
    fontSize: 13,
    outline: 'none',
    ':focus': {
      borderColor: '#008DDA',
    },
  },
  textarea: {
    minHeight: 80,
    padding: 12,
    backgroundColor: '#070F2B',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 8,
    color: '#FFFFFF',
    fontSize: 13,
    outline: 'none',
    fontFamily: 'inherit',
    resize: 'vertical',
    ':focus': {
      borderColor: '#008DDA',
    },
  },
  select: {
    height: 38,
    paddingInline: 12,
    backgroundColor: '#070F2B',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 8,
    color: '#FFFFFF',
    fontSize: 13,
    outline: 'none',
    ':focus': {
      borderColor: '#008DDA',
    },
  },
  modalActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 8,
  },
  btnCancel: {
    height: 38,
    paddingInline: 16,
    borderRadius: 8,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.15)',
    color: '#94A3B8',
    fontSize: 13,
    cursor: 'pointer',
    ':hover': {
      color: '#FFFFFF',
      borderColor: 'rgba(255, 255, 255, 0.3)',
    },
  },
  checklistRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#070F2B',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.06)',
    fontSize: 13,
  },
  feedbackBox: {
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(245, 158, 11, 0.25)',
    borderRadius: 8,
    padding: 12,
    fontSize: 12,
    color: '#F59E0B',
    lineHeight: 1.5,
  },
})

interface HomeProps {
  user: Profile
}

export function Home({ user }: HomeProps) {
  const isAdmin = user.role === 'admin' || user.role === 'committee'

  // Local state for interactive project submission
  const [projectsList, setProjectsList] = useState<Project[]>([
    {
      id: 'proj-1',
      title: 'Aplikasi Deteksi Keamanan Jaringan IoT Kampus Polmed',
      abstract: 'Monitoring anomali jaringan lokal menggunakan algoritma machine learning dan dashboard realtime.',
      category: 'iot',
      team_name: 'CyberTRPL',
      team_members: [{ name: user.full_name, nim: user.nim || '2205181050' }],
      supervisor_name: 'Ir. Pembimbing Komputer, M.T.',
      repository_url: 'https://github.com/polmed-trpl/iot-security',
      status: 'submitted',
      score: null,
      feedback: 'Menunggu review awal dari panitia seminar.',
      leader_id: user.id,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: 'proj-2',
      title: 'Sistem Informasi Presensi Mahasiswa Berbasis Geofencing',
      abstract: 'Aplikasi mobile presensi berbasis lokasi presisi untuk mahasiswa di lingkungan kampus Polmed.',
      category: 'mobile_app',
      team_name: 'GeoPresence Team',
      team_members: [{ name: 'Ahmad Fauzi', nim: '2205181015' }],
      supervisor_name: 'Dosen Mobile, M.Kom.',
      repository_url: 'https://github.com/polmed-trpl/geopresence',
      status: 'accepted',
      score: 93.0,
      feedback: 'Proyek memenuhi kualifikasi untuk dipamerkan pada sesi 2.',
      leader_id: 'other',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ])

  const [showModal, setShowModal] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newAbstract, setNewAbstract] = useState('')
  const [newCategory, setNewCategory] = useState<ProjectCategory>('web_development')
  const [newTeamName, setNewTeamName] = useState('')
  const [newSupervisor, setNewSupervisor] = useState('')
  const [newRepoUrl, setNewRepoUrl] = useState('')

  function handleCreateProject(e: React.FormEvent) {
    e.preventDefault()
    const newProj: Project = {
      id: `proj-${Date.now()}`,
      title: newTitle,
      abstract: newAbstract,
      category: newCategory,
      team_name: newTeamName || 'Tim Mahasiswa TRPL',
      team_members: [{ name: user.full_name, nim: user.nim || '' }],
      supervisor_name: newSupervisor,
      repository_url: newRepoUrl,
      status: 'submitted',
      score: null,
      feedback: 'Menunggu peninjauan panitia seminar.',
      leader_id: user.id,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    setProjectsList([newProj, ...projectsList])
    setShowModal(false)
    setNewTitle('')
    setNewAbstract('')
    setNewTeamName('')
    setNewSupervisor('')
    setNewRepoUrl('')
  }

  function handleUpdateStatus(id: string, status: Project['status'], score?: number) {
    setProjectsList(
      projectsList.map((p) =>
        p.id === id ? { ...p, status, score: score !== undefined ? score : p.score } : p
      )
    )
  }

  return (
    <div {...stylex.props(styles.container)}>
      {/* Header Info */}
      <div {...stylex.props(styles.headerRow)}>
        <div {...stylex.props(styles.titleGroup)}>
          <h1 {...stylex.props(styles.pageTitle)}>
            {isAdmin ? 'Dashboard Panitia HMPS TRPL' : 'Dashboard Peserta Seminar'}
          </h1>
          <p {...stylex.props(styles.pageSubtitle)}>
            Selamat datang, <strong>{user.full_name}</strong> ({user.nim ? `NIM: ${user.nim} • ` : ''}
            {user.institution || 'Politeknik Negeri Medan'})
          </p>
        </div>

        {!isAdmin && (
          <button
            type="button"
            {...stylex.props(styles.btnPrimary)}
            onClick={() => setShowModal(true)}
          >
            + Ajukan Karya Proyek Baru
          </button>
        )}
      </div>

      {/* Summary Stats */}
      <div {...stylex.props(styles.statsGrid)}>
        <div {...stylex.props(styles.statCard)}>
          <span {...stylex.props(styles.statLabel)}>Total Proyek</span>
          <span {...stylex.props(styles.statValue)}>{projectsList.length}</span>
        </div>
        <div {...stylex.props(styles.statCard)}>
          <span {...stylex.props(styles.statLabel)}>Diterima (Seminar)</span>
          <span {...stylex.props(styles.statValue)}>
            {projectsList.filter((p) => p.status === 'accepted').length}
          </span>
        </div>
        <div {...stylex.props(styles.statCard)}>
          <span {...stylex.props(styles.statLabel)}>Menunggu Review</span>
          <span {...stylex.props(styles.statValue)}>
            {projectsList.filter((p) => p.status === 'submitted' || p.status === 'in_review').length}
          </span>
        </div>
      </div>

      {/* Projects Section */}
      <div>
        <h2 {...stylex.props(styles.sectionHeading)}>
          {isAdmin ? 'Semua Pengajuan Karya Mahasiswa' : 'Proyek & Karya Tim Anda'}
        </h2>

        <div {...stylex.props(styles.projectsGrid)}>
          {projectsList.map((proj) => {
            const statusConfig = PROJECT_STATUS_LABELS[proj.status]
            const isAccepted = proj.status === 'accepted'

            return (
              <Card
                key={proj.id}
                title={proj.title}
                subtitle={`${proj.team_name || 'Tim Mahasiswa'} • ${proj.category}`}
                badgeText={statusConfig.label}
                badgeVariant={isAccepted ? 'success' : 'warning'}
                footer={
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
                    {proj.repository_url && (
                      <a
                        href={proj.repository_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: '#008DDA', fontSize: 12 }}
                      >
                        Tautan Repositori Kode ↗
                      </a>
                    )}
                    {isAdmin && (
                      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(proj.id, 'accepted', 92.0)}
                          style={{
                            padding: '4px 10px',
                            backgroundColor: 'rgba(16, 185, 129, 0.2)',
                            color: '#10B981',
                            border: '1px solid rgba(16, 185, 129, 0.4)',
                            borderRadius: 6,
                            fontSize: 11,
                            cursor: 'pointer',
                          }}
                        >
                          Terima Proyek
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(proj.id, 'revision_required')}
                          style={{
                            padding: '4px 10px',
                            backgroundColor: 'rgba(239, 68, 68, 0.2)',
                            color: '#EF4444',
                            border: '1px solid rgba(239, 68, 68, 0.4)',
                            borderRadius: 6,
                            fontSize: 11,
                            cursor: 'pointer',
                          }}
                        >
                          Minta Revisi
                        </button>
                      </div>
                    )}
                  </div>
                }
              >
                <p>{proj.abstract}</p>
                {proj.feedback && (
                  <div {...stylex.props(styles.feedbackBox)} style={{ marginTop: 12 }}>
                    <strong>Catatan Reviewer:</strong> {proj.feedback}
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      </div>

      {/* Submission Modal */}
      {showModal && (
        <div {...stylex.props(styles.modalOverlay)}>
          <div {...stylex.props(styles.modalContent)}>
            <h3 style={{ fontSize: 18, fontWeight: 700, color: '#FFFFFF' }}>
              Daftarkan Proyek / Capstone Baru
            </h3>
            <p style={{ fontSize: 13, color: '#94A3B8' }}>
              Isi formulir pengajuan karya untuk dievaluasi oleh panitia HMPS TRPL Polmed.
            </p>

            <form onSubmit={handleCreateProject} {...stylex.props(styles.form)}>
              <div {...stylex.props(styles.fieldGroup)}>
                <label {...stylex.props(styles.label)}>Judul Karya / Proyek</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Sistem Deteksi Keamanan Web Berbasis AI"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  {...stylex.props(styles.input)}
                />
              </div>

              <div {...stylex.props(styles.fieldGroup)}>
                <label {...stylex.props(styles.label)}>Kategori Perangkat Lunak</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as ProjectCategory)}
                  {...stylex.props(styles.select)}
                >
                  {PROJECT_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value} style={{ background: '#070F2B' }}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div {...stylex.props(styles.fieldGroup)}>
                <label {...stylex.props(styles.label)}>Nama Tim</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Tim Inovasi TRPL"
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  {...stylex.props(styles.input)}
                />
              </div>

              <div {...stylex.props(styles.fieldGroup)}>
                <label {...stylex.props(styles.label)}>Dosen Pembimbing</label>
                <input
                  type="text"
                  placeholder="Nama Lengkap & Gelar Dosen Pembimbing"
                  value={newSupervisor}
                  onChange={(e) => setNewSupervisor(e.target.value)}
                  {...stylex.props(styles.input)}
                />
              </div>

              <div {...stylex.props(styles.fieldGroup)}>
                <label {...stylex.props(styles.label)}>Tautan Repositori (GitHub / GitLab)</label>
                <input
                  type="url"
                  placeholder="https://github.com/..."
                  value={newRepoUrl}
                  onChange={(e) => setNewRepoUrl(e.target.value)}
                  {...stylex.props(styles.input)}
                />
              </div>

              <div {...stylex.props(styles.fieldGroup)}>
                <label {...stylex.props(styles.label)}>Abstrak / Ringkasan Proyek</label>
                <textarea
                  required
                  placeholder="Jelaskan latar belakang, solusi teknologi, dan implementasi perangkat lunak..."
                  value={newAbstract}
                  onChange={(e) => setNewAbstract(e.target.value)}
                  {...stylex.props(styles.textarea)}
                />
              </div>

              <div {...stylex.props(styles.modalActions)}>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  {...stylex.props(styles.btnCancel)}
                >
                  Batal
                </button>
                <button type="submit" {...stylex.props(styles.btnPrimary)}>
                  Kirim Pengajuan Proyek
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
