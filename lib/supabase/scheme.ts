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
  submitted: { label: 'Submitted (Menunggu Review)', color: 'bg-blue-500' },
  in_review: { label: 'Sedang Direview', color: 'bg-amber-500' },
  revision_required: { label: 'Perlu Revisi', color: 'bg-orange-500' },
  accepted: { label: 'Diterima untuk Seminar', color: 'bg-emerald-500' },
  rejected: { label: 'Ditolak', color: 'bg-rose-500' },
  completed: { label: 'Selesai Dipresentasikan', color: 'bg-purple-500' },
}
