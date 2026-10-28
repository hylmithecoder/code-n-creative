// ==============================================================================
// HMPS TRPL Polmed - Database Schema Types & Constants
// Himpunan Mahasiswa Program Studi Teknologi Rekayasa Perangkat Lunak
// Politeknik Negeri Medan
// ==============================================================================

export type UserRole = 'admin' | 'committee' | 'participant'

export interface Profile {
  id: string
  email: string
  full_name: string
  nim?: string | null
  role: UserRole
  major: string
  institution: string
  phone?: string | null
  avatar_url?: string | null
  github_url?: string | null
  must_change_password: boolean
  created_at: string
  updated_at: string
}

export type EventType = 'seminar' | 'workshop' | 'project_showcase' | 'hackathon'

export interface Event {
  id: string
  title: string
  slug: string
  description: string
  event_type: EventType
  event_date: string
  location: string
  banner_url?: string | null
  max_participants: number
  is_published: boolean
  created_by?: string | null
  created_at: string
  updated_at: string
}

export type AttendanceStatus = 'registered' | 'attended' | 'cancelled'

export interface EventRegistration {
  id: string
  event_id: string
  user_id: string
  attendance_status: AttendanceStatus
  created_at: string
}

export type ProjectCategory =
  | 'web_development'
  | 'mobile_app'
  | 'ai_ml'
  | 'iot'
  | 'game_dev'
  | 'ui_ux'
  | 'other'

export type ProjectStatus =
  | 'draft'
  | 'submitted'
  | 'in_review'
  | 'revision_required'
  | 'accepted'
  | 'rejected'
  | 'completed'

export interface TeamMember {
  name: string
  nim?: string
  role?: string
}

export interface Project {
  id: string
  event_id?: string | null
  leader_id: string
  title: string
  abstract: string
  category: ProjectCategory
  team_name?: string | null
  team_members: TeamMember[]
  supervisor_name?: string | null
  repository_url?: string | null
  demo_url?: string | null
  status: ProjectStatus
  score?: number | null
  feedback?: string | null
  created_at: string
  updated_at: string
}

export type RequirementStatus = 'pending' | 'submitted' | 'approved' | 'rejected'

export interface ProjectRequirement {
  id: string
  project_id: string
  title: string
  description?: string | null
  is_mandatory: boolean
  status: RequirementStatus
  submission_url?: string | null
  due_date?: string | null
  created_at: string
  updated_at: string
}

export interface ProjectMessage {
  id: string
  project_id: string
  sender_id: string
  message: string
  created_at: string
}

export interface ProjectAttachment {
  id: string
  project_id: string
  uploader_id?: string | null
  file_name: string
  file_url: string
  file_type?: string | null
  created_at: string
}

// Default Configuration & Options
export const DEFAULT_INSTITUTION = 'Politeknik Negeri Medan'
export const DEFAULT_MAJOR = 'Teknologi Rekayasa Perangkat Lunak'

export const PROJECT_CATEGORIES: { label: string; value: ProjectCategory }[] = [
  { label: 'Web Application Development', value: 'web_development' },
  { label: 'Mobile Application Development', value: 'mobile_app' },
  { label: 'AI & Machine Learning', value: 'ai_ml' },
  { label: 'Internet of Things (IoT) & Embedded', value: 'iot' },
  { label: 'Game Development', value: 'game_dev' },
  { label: 'UI/UX Design & Prototyping', value: 'ui_ux' },
  { label: 'Other Software Engineering Projects', value: 'other' },
]

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, { label: string; color: string }> = {
  draft: { label: 'Draft', color: 'bg-zinc-500' },
  submitted: { label: 'Menunggu Review', color: 'bg-blue-500' },
  in_review: { label: 'Sedang Direview', color: 'bg-amber-500' },
  revision_required: { label: 'Perlu Revisi', color: 'bg-orange-500' },
  accepted: { label: 'Diterima', color: 'bg-emerald-500' },
  rejected: { label: 'Ditolak', color: 'bg-rose-500' },
  completed: { label: 'Selesai', color: 'bg-purple-500' },
}

// ==============================================================================
// Coding Camp
// ==============================================================================

export const TEAM_MAX_MEMBERS = 5

export type CertificateTheme = 'classic' | 'modern' | 'dark' | 'gold'

export interface CertificateSigner {
  name: string
  role: string
  signature_url?: string | null
}

export interface CertificateTemplate {
  theme?: CertificateTheme
  accent_color?: string
  bg_url?: string | null
  org_name?: string
  title?: string
  subtitle?: string
  body_template?: string
  show_nim?: boolean
  show_institution?: boolean
  show_major?: boolean
  show_qr?: boolean
  signers?: CertificateSigner[]
}

export interface LearningPath {
  version: number
  id: string
  title: string
  slug: string
  description: string
  min_exercises_for_certificate: number
  min_attendance_for_certificate: number
  certificate_template: CertificateTemplate
  is_active: boolean
  created_at: string
}

export interface Team {
  id: string
  name: string
  description: string
  leader_id: string
  image_url?: string | null
  banner_url?: string | null
  is_open: boolean
  created_at: string
}

export type TeamJoinRequestStatus = 'pending' | 'approved' | 'rejected'

export interface TeamJoinRequest {
  id: string
  team_id: string
  user_id: string
  status: TeamJoinRequestStatus
  created_at: string
  updated_at: string
}


export interface TeamMessage {
  id: string
  team_id: string
  sender_id: string
  message: string
  created_at: string
}

export interface TeamMembership {
  team_id: string
  user_id: string
  joined_at: string
}

export interface CampSession {
  version: number
  archived: boolean
  id: string
  title: string
  description: string
  path_id: string | null
  starts_at: string
  ends_at: string | null
  location: string
  created_at: string
}

export type ExerciseType = 'submission' | 'quiz' | 'coding'

export interface Exercise {
  version: number
  bank_version: number
  archived: boolean
  opens_at: string | null
  material: string
  coding_mode: 'guided' | 'debugging' | 'project'
  runtime: import('@/lib/learning').CodeRuntime
  starter_code: import('@/lib/learning').CodeFiles
  checklist: string[]
  counts_for_certificate: boolean
  id: string
  session_id: string
  title: string
  instructions: string
  exercise_type: ExerciseType
  pass_score: number
  /** Questions drawn per participant from the quiz bank; null = all of them. */
  questions_per_attempt: number | null
  due_at: string | null
  is_published: boolean
  created_at: string
}

export interface QuizQuestion {
  id: string
  exercise_id: string
  position: number
  prompt: string
  options: string[]
}

export type SubmissionStatus = 'submitted' | 'approved' | 'revision' | 'rejected'

export interface Submission {
  code: import('@/lib/learning').CodeFiles | null
  exercise_snapshot: Record<string, unknown> | null
  id: string
  exercise_id: string
  user_id: string
  content: string | null
  link_url: string | null
  answers: Record<string, number> | null
  score: number | null
  status: SubmissionStatus
  feedback: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  submitted_at: string
}

export interface SessionAttendance {
  session_id: string
  user_id: string
  checked_in_at: string
}

export interface PathProgress {
  path_id: string
  path_title: string
  min_required: number
  total_exercises: number
  approved_count: number
  min_attendance: number
  total_sessions: number
  attended_count: number
  certificate_id: string | null
}

export interface Certificate {
  id: string
  certificate_no: string
  user_id: string
  path_id: string
  approved_count: number
  attended_count: number
  issued_at: string
}

export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus, string> = {
  submitted: 'Menunggu review',
  approved: 'Lulus',
  revision: 'Perlu revisi',
  rejected: 'Belum lulus',
}
