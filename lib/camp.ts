import type { CampSession, CertificateTemplate, Exercise } from '@/lib/supabase/scheme'

export const DEFAULT_BODY_TEMPLATE =
  'atas keberhasilannya menyelesaikan learning path {{path}} pada TRPL Coding Camp dengan {{latihan_lulus}} latihan dinyatakan lulus dan {{jumlah_hadir}} kehadiran pertemuan.'

export const CERTIFICATE_VARIABLES: { token: string; label: string }[] = [
  { token: '{{nama}}', label: 'Nama peserta' },
  { token: '{{nim}}', label: 'NIM peserta' },
  { token: '{{institusi}}', label: 'Institusi' },
  { token: '{{prodi}}', label: 'Program studi' },
  { token: '{{path}}', label: 'Nama learning path' },
  { token: '{{latihan_lulus}}', label: 'Jumlah latihan lulus' },
  { token: '{{jumlah_hadir}}', label: 'Jumlah hadir sesi' },
  { token: '{{nomor_sertifikat}}', label: 'Nomor sertifikat' },
  { token: '{{tanggal_terbit}}', label: 'Tanggal terbit' },
]

export interface CertificateRenderData {
  id: string
  certificate_no: string
  issued_at: string
  approved_count: number
  attended_count: number
  profile: {
    full_name: string
    nim?: string | null
    institution?: string | null
    major?: string | null
  }
  path: {
    title: string
    template?: CertificateTemplate | null
  }
  verifyUrl?: string
}

export function interpolateCertificateText(template: string, data: CertificateRenderData): string {
  const map: Record<string, string> = {
    '{{nama}}': data.profile.full_name || '—',
    '{{nim}}': data.profile.nim || '—',
    '{{institusi}}': data.profile.institution || 'Politeknik Negeri Medan',
    '{{prodi}}': data.profile.major || 'Teknologi Rekayasa Perangkat Lunak',
    '{{path}}': data.path.title || '—',
    '{{latihan_lulus}}': String(data.approved_count ?? 0),
    '{{jumlah_hadir}}': String(data.attended_count ?? 0),
    '{{nomor_sertifikat}}': data.certificate_no || '—',
    '{{tanggal_terbit}}': formatDate(data.issued_at),
  }
  return template.replace(/\{\{[a-z_]+\}\}/g, (match) => map[match] ?? match)
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function isPastDue(exercise: Pick<Exercise, 'due_at'>) {
  return exercise.due_at !== null && new Date(exercise.due_at).getTime() < Date.now()
}

export function slugifyTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'jadwal'
  )
}

export function sessionSlug(
  session: Pick<CampSession, 'id' | 'title'>,
  allSessions: Pick<CampSession, 'id' | 'title'>[] = []
): string {
  const base = slugifyTitle(session.title)
  const hasDuplicate = allSessions.some(
    (other) => other.id !== session.id && slugifyTitle(other.title) === base
  )
  return hasDuplicate ? `${base}-${session.id.slice(0, 6)}` : base
}

export function findSessionBySlug<T extends Pick<CampSession, 'id' | 'title'>>(
  sessions: T[],
  rawSlug: string
): T | undefined {
  const normalized = rawSlug.trim().toLowerCase()
  if (!normalized) return undefined
  const slugCandidate = slugifyTitle(normalized)
  return (
    sessions.find((s) => s.id.toLowerCase() === normalized) ??
    sessions.find((s) => sessionSlug(s, sessions) === normalized) ??
    sessions.find((s) => slugifyTitle(s.title) === normalized) ??
    sessions.find((s) => slugifyTitle(s.title) === slugCandidate)
  )
}
