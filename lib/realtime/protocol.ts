// Shared WebSocket protocol between the browser (lib/realtime/client.ts) and the
// custom Next.js server (server/realtime/*). Only types and constants live here
// so both sides can import it.

import type {
  CampSession,
  Certificate,
  CertificateTemplate,
  Exercise,
  ExerciseType,
  LearningPath,
  PathProgress,
  Profile,
  QuizQuestion,
  Submission,
  SubmissionStatus,
  Team,
} from '@/lib/supabase/scheme'

export const WS_PATH = '/ws'
/** Interactive PTY into the user's PHP/MySQL sandbox VM (see server/sandbox/terminal.ts). */
export const TERMINAL_WS_PATH = '/ws/terminal'

/** Text frames on the terminal socket; terminal bytes travel as binary frames both ways. */
export type TerminalClientMessage =
  | { t: 'auth'; token: string; mode: import('@/lib/learning').TerminalMode; cols: number; rows: number }
  | { t: 'resize'; cols: number; rows: number }
export type TerminalServerMessage = { t: 'ready' } | { t: 'exit'; code: number | null } | { t: 'error'; message: string }

export type MemberProfile = Pick<Profile, 'id' | 'full_name' | 'nim' | 'institution' | 'avatar_url' | 'github_url'>

export interface TeamWithMembers extends Team {
  members: (MemberProfile & { joined_at: string })[]
}

export interface TeamMessageItem {
  id: string
  team_id: string
  sender_id: string
  message: string
  created_at: string
  sender: MemberProfile
}

export interface TeamJoinRequestItem {
  id: string
  team_id: string
  user_id: string
  status: string
  created_at: string
  candidate: MemberProfile
}

/** Pre-meeting reading; `content` stays null until `opens_at` (RLS-gated). */
export interface SessionReading {
  content: string | null
  open_days: number
  opens_at: string
}

export interface SessionWithExercises extends CampSession {
  exercises: Exercise[]
  reading: SessionReading | null
}

export interface ExerciseDetail {
  exercise: Exercise & { session: Pick<CampSession, 'title' | 'starts_at'> | null }
  submission: Submission | null
  questions: QuizQuestion[]
}

export interface TeamProgress {
  teamId: string
  teamName: string
  members: MemberProfile[]
  /** Teammates' submission statuses (no answer content). */
  statuses: { user_id: string; exercise_id: string; status: SubmissionStatus }[]
}

export interface ReviewItem extends Submission {
  profile: { full_name: string; nim: string | null } | null
  exercise: { title: string; session: { title: string } | null }
}

export interface ParticipantRow extends Profile {
  team: string | null
  paths: string[]
  approved: number
}

export interface AdminStats {
  participants: number
  teams: number
  pending: number
  certificates: number
  sessions: number
}

export interface NewQuizQuestion {
  prompt: string
  options: string[]
  correct: number
}

export interface AttendanceCheckInResult {
  session_id: string
  title: string
  starts_at: string
  location: string
  checked_in_at: string
  already_checked_in: boolean
}

export interface SessionAttendanceAttendee {
  user_id: string
  checked_in_at: string
  profile: { full_name: string; nim: string | null; institution: string } | null
}

export interface SessionAttendanceInfo {
  session_id: string
  token: string | null
  is_open: boolean
  attendees: SessionAttendanceAttendee[]
}

/** Tables whose changes are pushed to clients. */
export type LiveTable =
  | 'profiles'
  | 'learning_paths'
  | 'path_enrollments'
  | 'teams'
  | 'team_members'
  | 'team_join_requests'
  | 'camp_sessions'
  | 'exercises'
  | 'quiz_questions'
  | 'submissions'
  | 'certificates'
  | 'team_messages'
  | 'session_readings'
  | 'session_attendances'
  | 'session_attendance_tokens'
  /** Virtual: a teammate's submission changed (sent only to that team). */
  | 'team_progress'

/** Every operation the WebSocket accepts: arguments and result. */
export interface Ops {
  'content.list': { args: { entity: import('@/lib/learning').ContentEntity; search?: string; offset?: number; limit?: number }; result: import('@/lib/learning').ContentRow[] }
  'content.get': { args: { entity: import('@/lib/learning').ContentEntity; id: string }; result: import('@/lib/learning').ContentRow }
  'content.mutate': { args: import('@/lib/learning').ContentMutation; result: import('@/lib/learning').ContentRow }
  'coding.draft': { args: { exerciseId: string }; result: import('@/lib/learning').CodingDraft | null }
  'coding.save': { args: { exerciseId: string; code: import('@/lib/learning').CodeFiles; version: number }; result: import('@/lib/learning').CodingDraft }
  'coding.submit': { args: { exerciseId: string; code: import('@/lib/learning').CodeFiles; version: number }; result: null }
  'sandbox.run': { args: import('@/lib/learning').SandboxRunInput; result: import('@/lib/learning').SandboxResult }
  'sandbox.reset': { args: void; result: null }
  'mcp.clients': { args: void; result: import('@/lib/learning').McpClientInfo[] }
  'mcp.createClient': {
    args: { name: string; redirectUris: string[]; scopes: import('@/lib/learning').McpScope[] }
    result: { clientId: string; clientSecret: string }
  }
  'mcp.revokeClient': { args: { id: string }; result: null }
  'mcp.oauth.describe': {
    args: { params: Record<string, string> }
    result: { clientName: string; scopes: import('@/lib/learning').McpScope[]; redirectUri: string; pinned: boolean }
  }
  'mcp.oauth.approve': { args: { params: Record<string, string> }; result: { redirect: string } }
  'mcp.oauth.deny': { args: { params: Record<string, string> }; result: { redirect: string } }
  // ---- reads -----------------------------------------------------------
  'teams.list': { args: void; result: TeamWithMembers[] }
  'team.requests.list': { args: { teamId: string }; result: TeamJoinRequestItem[] }
  'team.myRequests': { args: void; result: string[] }
  'team.messages.list': { args: { teamId: string }; result: TeamMessageItem[] }
  'paths.list': { args: { activeOnly: boolean }; result: LearningPath[] }
  'progress.mine': { args: void; result: PathProgress[] }
  'sessions.list': { args: { scope: 'mine' | 'all' }; result: SessionWithExercises[] }
  'submissions.mine': { args: void; result: Submission[] }
  'attendance.mine': { args: void; result: string[] }
  'attendance.checkin': { args: { token: string }; result: AttendanceCheckInResult }
  'attendance.session.get': { args: { sessionId: string }; result: SessionAttendanceInfo }
  'attendance.session.configure': {
    args: { sessionId: string; isOpen?: boolean; regenerate?: boolean }
    result: { token: string; is_open: boolean }
  }
  'attendance.session.setParticipant': {
    args: { sessionId: string; userId: string; present: boolean }
    result: null
  }
  'exercise.detail': { args: { id: string }; result: ExerciseDetail | null }
  'review.list': { args: { status: SubmissionStatus }; result: ReviewItem[] }
  'admin.stats': { args: void; result: AdminStats }
  'participants.list': { args: void; result: ParticipantRow[] }
  'team.progress': { args: void; result: TeamProgress | null }

  // ---- writes ----------------------------------------------------------
  'team.create': {
    args: { name: string; description: string; imageUrl?: string | null; bannerUrl?: string | null }
    result: string
  }
  'team.join': { args: { teamId: string }; result: null }
  'team.cancelJoin': { args: { teamId: string }; result: null }
  'team.request.respond': { args: { requestId: string; accept: boolean }; result: null }
  'team.leave': { args: void; result: null }
  'team.removeMember': { args: { userId: string }; result: null }
  'team.setOpen': { args: { isOpen: boolean }; result: null }
  'team.setImage': { args: { imageUrl: string | null }; result: null }
  'team.setBanner': { args: { bannerUrl: string | null }; result: null }
  'team.setInfo': { args: { name: string; description: string }; result: null }
  'team.message.send': { args: { teamId: string; message: string }; result: TeamMessageItem }
  'profile.update': {
    args: { fullName?: string; githubUrl?: string | null; phone?: string | null }
    result: null
  }
  'participant.update': {
    args: { id: string; fullName: string; nim: string; institution: string; githubUrl: string | null; phone: string | null }
    result: null
  }
  'participant.delete': { args: { id: string }; result: null }
  'participant.resetPassword': { args: { id: string }; result: null }
  'path.enroll': { args: { pathId: string }; result: null }
  'path.create': {
    args: {
      title: string
      slug: string
      description: string
      minExercises: number
      minAttendance?: number
      certificateTemplate?: CertificateTemplate
    }
    result: null
  }
  'path.update': {
    args: {
      id: string
      version: number
      minExercises?: number
      minAttendance?: number
      certificateTemplate?: CertificateTemplate
      isActive?: boolean
    }
    result: null
  }
  'session.create': {
    args: {
      title: string
      pathId: string | null
      startsAt: string
      endsAt: string | null
      location: string
      description: string
    }
    result: null
  }
  'session.delete': { args: { id: string; version: number }; result: null }
  'session.reading.get': { args: { sessionId: string }; result: { content: string; open_days: number } | null }
  'session.reading.set': { args: { sessionId: string; content: string; openDays: number }; result: null }
  'exercise.create': {
    args: {
      sessionId: string
      title: string
      instructions: string
      type: ExerciseType
      dueAt: string | null
      passScore: number
      questionsPerAttempt: number | null
      questions: NewQuizQuestion[]
    }
    result: string
  }
  'exercise.setPublished': { args: { id: string; version: number; published: boolean }; result: null }
  'exercise.delete': { args: { id: string; version: number }; result: null }
  'exercise.submit': { args: { exerciseId: string; content: string; linkUrl: string }; result: null }
  'quiz.submit': {
    args: { exerciseId: string; answers: Record<string, number> }
    result: { score: number; passed: boolean }
  }
  'review.set': {
    args: { submissionId: string; status: SubmissionStatus; feedback: string; expectedSubmittedAt: string; requestId: string }
    result: null
  }
  'certificate.claim': { args: { pathId: string }; result: Certificate['id'] }
}

export type OpName = keyof Ops
export type OpArgs<K extends OpName> = Ops[K]['args']
export type OpResult<K extends OpName> = Ops[K]['result']

// ---- wire messages -------------------------------------------------------

export type ClientMessage =
  | { t: 'auth'; token: string }
  | { t: 'req'; id: number; op: OpName; args: unknown }

export type ServerMessage =
  | { t: 'ready'; userId: string }
  | { t: 'auth_error'; message: string }
  | { t: 'res'; id: number; ok: true; data: unknown }
  | { t: 'res'; id: number; ok: false; error: string }
  | { t: 'change'; table: LiveTable }
  /** Everyone with an open realtime socket, sent right after `ready`. */
  | { t: 'presence_sync'; userIds: string[] }
  /** A user's first socket opened or last socket closed. */
  | { t: 'presence'; userId: string; online: boolean }
