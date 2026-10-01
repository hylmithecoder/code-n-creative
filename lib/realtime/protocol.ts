// Shared WebSocket protocol between the browser (lib/realtime/client.ts) and the
// custom Next.js server (server/realtime/*). Only types and constants live here
// so both sides can import it.

import type {
  CampSession,
  Certificate,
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

export interface SessionWithExercises extends CampSession {
  exercises: Exercise[]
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

/** Tables whose changes are pushed to clients. */
export type LiveTable =
  | 'profiles'
  | 'learning_paths'
  | 'path_enrollments'
  | 'teams'
  | 'team_members'
  | 'camp_sessions'
  | 'exercises'
  | 'quiz_questions'
  | 'submissions'
  | 'certificates'
  | 'team_messages'
  /** Virtual: a teammate's submission changed (sent only to that team). */
  | 'team_progress'

/** Every operation the WebSocket accepts: arguments and result. */
export interface Ops {
  // ---- reads -----------------------------------------------------------
  'teams.list': { args: void; result: TeamWithMembers[] }
  'team.messages.list': { args: { teamId: string }; result: TeamMessageItem[] }
  'paths.list': { args: { activeOnly: boolean }; result: LearningPath[] }
  'progress.mine': { args: void; result: PathProgress[] }
  'sessions.list': { args: { scope: 'mine' | 'all' }; result: SessionWithExercises[] }
  'submissions.mine': { args: void; result: Submission[] }
  'exercise.detail': { args: { id: string }; result: ExerciseDetail | null }
  'review.list': { args: { status: SubmissionStatus }; result: ReviewItem[] }
  'admin.stats': { args: void; result: AdminStats }
  'participants.list': { args: void; result: ParticipantRow[] }
  'team.progress': { args: void; result: TeamProgress | null }

  // ---- writes ----------------------------------------------------------
  'team.create': { args: { name: string; description: string; imageUrl?: string | null }; result: string }
  'team.join': { args: { teamId: string }; result: null }
  'team.leave': { args: void; result: null }
  'team.removeMember': { args: { userId: string }; result: null }
  'team.setOpen': { args: { isOpen: boolean }; result: null }
  'team.setImage': { args: { imageUrl: string | null }; result: null }
  'team.message.send': { args: { teamId: string; message: string }; result: TeamMessageItem }
  'profile.update': {
    args: { fullName?: string; githubUrl?: string | null; phone?: string | null }
    result: null
  }
  'path.enroll': { args: { pathId: string }; result: null }
  'path.create': {
    args: { title: string; slug: string; description: string; minExercises: number }
    result: null
  }
  'path.update': {
    args: { id: string; minExercises?: number; isActive?: boolean }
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
  'session.delete': { args: { id: string }; result: null }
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
  'exercise.setPublished': { args: { id: string; published: boolean }; result: null }
  'exercise.delete': { args: { id: string }; result: null }
  'exercise.submit': { args: { exerciseId: string; content: string; linkUrl: string }; result: null }
  'quiz.submit': {
    args: { exerciseId: string; answers: Record<string, number> }
    result: { score: number; passed: boolean }
  }
  'review.set': {
    args: { submissionId: string; status: SubmissionStatus; feedback: string }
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
