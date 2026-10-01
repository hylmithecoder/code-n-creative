// Operation handlers for the WebSocket API. Every handler runs with a Supabase
// client authenticated as the connected user, so Row Level Security applies
// exactly as it would for direct browser queries.

import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  AdminStats,
  ExerciseDetail,
  LiveTable,
  MemberProfile,
  OpArgs,
  OpName,
  OpResult,
  ParticipantRow,
  ReviewItem,
  SessionWithExercises,
  TeamMessageItem,
  TeamProgress,
  TeamWithMembers,
} from '@/lib/realtime/protocol'
import type {
  CampSession,
  Exercise,
  LearningPath,
  PathProgress,
  Profile,
  QuizQuestion,
  Submission,
  Team,
} from '@/lib/supabase/scheme'

export interface OpContext {
  supabase: SupabaseClient
  userId: string
  isStaff: boolean
  /** Report a change; used only when the Postgres change feed is unavailable. */
  changed: (table: LiveTable, owner?: string | null) => void
}

export class OpError extends Error {}

type Handler<K extends OpName> = (ctx: OpContext, args: OpArgs<K>) => Promise<OpResult<K>>
type Handlers = { [K in OpName]: Handler<K> }

function unwrap<T>({ data, error }: { data: unknown; error: { message: string } | null }): T {
  if (error) throw new OpError(error.message)
  return data as T
}

function done({ error }: { error: { message: string } | null }): null {
  if (error) throw new OpError(error.message)
  return null
}

function requireStaff(ctx: OpContext) {
  if (!ctx.isStaff) throw new OpError('Hanya panitia yang boleh melakukan ini.')
}

async function listTeams(supabase: SupabaseClient): Promise<TeamWithMembers[]> {
  const [teams, members] = await Promise.all([
    supabase.from('teams').select('*').order('created_at'),
    supabase.from('team_members').select('team_id, joined_at, profile:profiles(id, full_name, nim, institution, avatar_url, github_url)'),
  ])
  const rows = unwrap<{ team_id: string; joined_at: string; profile: MemberProfile }[]>(members)
  return unwrap<Team[]>(teams).map((team) => ({
    ...team,
    members: rows
      .filter((m) => m.team_id === team.id)
      .sort((a, b) => a.joined_at.localeCompare(b.joined_at))
      .map((m) => ({ ...m.profile, joined_at: m.joined_at })),
  }))
}

async function count(query: PromiseLike<{ count: number | null; error: { message: string } | null }>) {
  const { count: n, error } = await query
  if (error) throw new OpError(error.message)
  return n ?? 0
}

export const handlers: Handlers = {
  // ---- reads -----------------------------------------------------------

  'teams.list': (ctx) => listTeams(ctx.supabase),

  'team.messages.list': async (ctx, { teamId }) => {
    if (!ctx.isStaff) {
      const { data: member } = await ctx.supabase
        .from('team_members')
        .select('team_id')
        .eq('team_id', teamId)
        .eq('user_id', ctx.userId)
        .maybeSingle()
      if (!member) throw new OpError('Hanya anggota tim yang dapat mengakses pesan tim.')
    }

    const { data, error } = await ctx.supabase
      .from('team_messages')
      .select('id, team_id, sender_id, message, created_at, sender:profiles!team_messages_sender_id_fkey(id, full_name, nim, institution, avatar_url, github_url)')
      .eq('team_id', teamId)
      .order('created_at', { ascending: true })

    if (error) throw new OpError(error.message)
    return (data ?? []) as unknown as TeamMessageItem[]
  },

  'paths.list': async (ctx, { activeOnly }) => {
    let query = ctx.supabase.from('learning_paths').select('*').order('title')
    if (activeOnly) query = query.eq('is_active', true)
    return unwrap<LearningPath[]>(await query)
  },

  'progress.mine': async (ctx) => {
    const rows = unwrap<PathProgress[]>(await ctx.supabase.rpc('path_progress', { p_user_id: ctx.userId }))
    return rows.map((r) => ({
      ...r,
      total_exercises: Number(r.total_exercises),
      approved_count: Number(r.approved_count),
    }))
  },

  'sessions.list': async (ctx, { scope }) => {
    const [sessions, exercises, enrollments] = await Promise.all([
      ctx.supabase.from('camp_sessions').select('*').order('starts_at'),
      ctx.supabase.from('exercises').select('*').order('created_at'),
      scope === 'mine'
        ? ctx.supabase.from('path_enrollments').select('path_id').eq('user_id', ctx.userId)
        : Promise.resolve({ data: [], error: null }),
    ])
    const pathIds = new Set(unwrap<{ path_id: string }[]>(enrollments).map((e) => e.path_id))
    const allExercises = unwrap<Exercise[]>(exercises)

    return unwrap<CampSession[]>(sessions)
      .filter((s) => scope === 'all' || s.path_id === null || pathIds.has(s.path_id))
      .map<SessionWithExercises>((s) => ({ ...s, exercises: allExercises.filter((e) => e.session_id === s.id) }))
  },

  'submissions.mine': async (ctx) =>
    unwrap<Submission[]>(await ctx.supabase.from('submissions').select('*').eq('user_id', ctx.userId)),

  'exercise.detail': async (ctx, { id }) => {
    const [exercise, submission] = await Promise.all([
      ctx.supabase.from('exercises').select('*, session:camp_sessions(title, starts_at)').eq('id', id).maybeSingle(),
      ctx.supabase.from('submissions').select('*').eq('exercise_id', id).eq('user_id', ctx.userId).maybeSingle(),
    ])
    const ex = unwrap<ExerciseDetail['exercise'] | null>(exercise)
    if (!ex) return null
    const sub = unwrap<Submission | null>(submission)

    // Quiz questions come from this participant's random draw (start_quiz), never the raw bank.
    const pastDue = ex.due_at !== null && new Date(ex.due_at).getTime() < Date.now()
    let questions: QuizQuestion[] = []
    if (ex.exercise_type === 'quiz' && sub?.status !== 'approved' && !pastDue && ex.is_published) {
      const drawn = unwrap<Omit<QuizQuestion, 'exercise_id'>[]>(await ctx.supabase.rpc('start_quiz', { p_exercise_id: id }))
      questions = drawn.map((q) => ({ ...q, exercise_id: id }))
    }
    return { exercise: ex, submission: sub, questions }
  },

  'team.progress': async (ctx): Promise<TeamProgress | null> => {
    const membership = unwrap<{ team_id: string } | null>(
      await ctx.supabase.from('team_members').select('team_id').eq('user_id', ctx.userId).maybeSingle()
    )
    if (!membership) return null

    const [team, members, statuses] = await Promise.all([
      ctx.supabase.from('teams').select('id, name').eq('id', membership.team_id).single(),
      ctx.supabase
        .from('team_members')
        .select('joined_at, profile:profiles(id, full_name, nim, institution, avatar_url, github_url)')
        .eq('team_id', membership.team_id)
        .order('joined_at'),
      ctx.supabase.rpc('team_progress'),
    ])
    const t = unwrap<{ id: string; name: string }>(team)
    return {
      teamId: t.id,
      teamName: t.name,
      members: unwrap<{ profile: MemberProfile }[]>(members).map((m) => m.profile),
      statuses: unwrap<TeamProgress['statuses']>(statuses),
    }
  },

  'review.list': async (ctx, { status }) => {
    requireStaff(ctx)
    return unwrap<ReviewItem[]>(
      await ctx.supabase
        .from('submissions')
        .select(
          '*, profile:profiles!submissions_user_id_fkey(full_name, nim), exercise:exercises!inner(title, exercise_type, session:camp_sessions(title))'
        )
        .eq('status', status)
        .eq('exercise.exercise_type', 'submission')
        .order('submitted_at', { ascending: status === 'submitted' })
        .limit(100)
    )
  },

  'admin.stats': async (ctx): Promise<AdminStats> => {
    requireStaff(ctx)
    const head = { count: 'exact', head: true } as const
    const s = ctx.supabase
    const [participants, teams, pending, certificates, sessions] = await Promise.all([
      count(s.from('profiles').select('*', head).eq('role', 'participant')),
      count(s.from('teams').select('*', head)),
      count(s.from('submissions').select('*', head).eq('status', 'submitted')),
      count(s.from('certificates').select('*', head)),
      count(s.from('camp_sessions').select('*', head)),
    ])
    return { participants, teams, pending, certificates, sessions }
  },

  'participants.list': async (ctx) => {
    requireStaff(ctx)
    const s = ctx.supabase
    const [profiles, teams, enrollments, paths, approved] = await Promise.all([
      s.from('profiles').select('*').eq('role', 'participant').order('full_name'),
      listTeams(s),
      s.from('path_enrollments').select('user_id, path_id'),
      s.from('learning_paths').select('id, title'),
      s.from('submissions').select('user_id').eq('status', 'approved'),
    ])

    const teamByUser = new Map<string, string>()
    teams.forEach((t) => t.members.forEach((m) => teamByUser.set(m.id, t.name)))
    const pathTitle = new Map(unwrap<{ id: string; title: string }[]>(paths).map((p) => [p.id, p.title]))
    const pathsByUser = new Map<string, string[]>()
    unwrap<{ user_id: string; path_id: string }[]>(enrollments).forEach((e) =>
      pathsByUser.set(e.user_id, [...(pathsByUser.get(e.user_id) ?? []), pathTitle.get(e.path_id) ?? '?'])
    )
    const approvedByUser = new Map<string, number>()
    unwrap<{ user_id: string }[]>(approved).forEach((r) =>
      approvedByUser.set(r.user_id, (approvedByUser.get(r.user_id) ?? 0) + 1)
    )

    return unwrap<Profile[]>(profiles).map<ParticipantRow>((p) => ({
      ...p,
      team: teamByUser.get(p.id) ?? null,
      paths: pathsByUser.get(p.id) ?? [],
      approved: approvedByUser.get(p.id) ?? 0,
    }))
  },

  // ---- writes ----------------------------------------------------------

  'team.create': async (ctx, { name, description, imageUrl }) => {
    const id = unwrap<string>(
      await ctx.supabase.rpc('create_team', {
        p_name: name,
        p_description: description,
        p_image_url: imageUrl ?? null,
      })
    )
    ctx.changed('teams')
    ctx.changed('team_members', ctx.userId)
    return id
  },

  'team.setImage': async (ctx, { imageUrl }) => {
    done(await ctx.supabase.rpc('set_team_image', { p_image_url: imageUrl }))
    ctx.changed('teams')
    return null
  },

  'team.message.send': async (ctx, { teamId, message }) => {
    const text = message.trim()
    if (!text) throw new OpError('Pesan tidak boleh kosong.')
    if (text.length > 2000) throw new OpError('Pesan maksimal 2000 karakter.')

    const { data: member } = await ctx.supabase
      .from('team_members')
      .select('team_id')
      .eq('team_id', teamId)
      .eq('user_id', ctx.userId)
      .maybeSingle()
    if (!member) throw new OpError('Hanya anggota tim yang dapat mengirim pesan.')

    const { data, error } = await ctx.supabase
      .from('team_messages')
      .insert({
        team_id: teamId,
        sender_id: ctx.userId,
        message: text,
      })
      .select('id, team_id, sender_id, message, created_at, sender:profiles!team_messages_sender_id_fkey(id, full_name, nim, institution, avatar_url, github_url)')
      .single()

    if (error) throw new OpError(error.message)
    ctx.changed('team_messages')
    return data as unknown as TeamMessageItem
  },

  'profile.update': async (ctx, { fullName, githubUrl, phone }) => {
    const updates: Record<string, unknown> = {}
    if (fullName !== undefined) updates.full_name = fullName.trim()
    if (githubUrl !== undefined) {
      let g = githubUrl ? githubUrl.trim() : null
      if (g && !g.startsWith('http://') && !g.startsWith('https://')) {
        g = `https://github.com/${g.replace(/^@/, '')}`
      }
      updates.github_url = g || null
    }
    if (phone !== undefined) updates.phone = phone ? phone.trim() : null

    done(await ctx.supabase.from('profiles').update(updates).eq('id', ctx.userId))
    ctx.changed('profiles', ctx.userId)
    return null
  },

  'team.join': async (ctx, { teamId }) => {
    done(await ctx.supabase.rpc('join_team', { p_team_id: teamId }))
    ctx.changed('team_members', ctx.userId)
    return null
  },

  'team.leave': async (ctx) => {
    done(await ctx.supabase.rpc('leave_team'))
    ctx.changed('teams')
    ctx.changed('team_members', ctx.userId)
    return null
  },

  'team.removeMember': async (ctx, { userId }) => {
    done(await ctx.supabase.rpc('remove_team_member', { p_user_id: userId }))
    ctx.changed('team_members', userId)
    return null
  },

  'team.setOpen': async (ctx, { isOpen }) => {
    done(await ctx.supabase.rpc('set_team_open', { p_is_open: isOpen }))
    ctx.changed('teams')
    return null
  },

  'path.enroll': async (ctx, { pathId }) => {
    done(await ctx.supabase.from('path_enrollments').insert({ user_id: ctx.userId, path_id: pathId }))
    ctx.changed('path_enrollments', ctx.userId)
    return null
  },

  'path.create': async (ctx, { title, slug, description, minExercises }) => {
    requireStaff(ctx)
    done(
      await ctx.supabase
        .from('learning_paths')
        .insert({ title, slug, description, min_exercises_for_certificate: minExercises })
    )
    ctx.changed('learning_paths')
    return null
  },

  'path.update': async (ctx, { id, minExercises, isActive }) => {
    requireStaff(ctx)
    const values: Partial<LearningPath> = {}
    if (minExercises !== undefined) values.min_exercises_for_certificate = minExercises
    if (isActive !== undefined) values.is_active = isActive
    done(await ctx.supabase.from('learning_paths').update(values).eq('id', id))
    ctx.changed('learning_paths')
    return null
  },

  'session.create': async (ctx, args) => {
    requireStaff(ctx)
    done(
      await ctx.supabase.from('camp_sessions').insert({
        title: args.title,
        path_id: args.pathId,
        starts_at: args.startsAt,
        ends_at: args.endsAt,
        location: args.location,
        description: args.description,
      })
    )
    ctx.changed('camp_sessions')
    return null
  },

  'session.delete': async (ctx, { id }) => {
    requireStaff(ctx)
    done(await ctx.supabase.from('camp_sessions').delete().eq('id', id))
    ctx.changed('camp_sessions')
    ctx.changed('exercises')
    return null
  },

  'exercise.create': async (ctx, args) => {
    requireStaff(ctx)
    const s = ctx.supabase
    const isQuiz = args.type === 'quiz'
    if (isQuiz && args.questions.length === 0) throw new OpError('Kuis butuh minimal satu soal.')
    const perAttempt = isQuiz ? args.questionsPerAttempt : null
    if (perAttempt !== null && (perAttempt < 1 || perAttempt > args.questions.length)) {
      throw new OpError(`Soal per peserta harus antara 1 dan ${args.questions.length}.`)
    }

    const exercise = unwrap<{ id: string }>(
      await s
        .from('exercises')
        .insert({
          session_id: args.sessionId,
          title: args.title,
          instructions: args.instructions,
          exercise_type: args.type,
          due_at: args.dueAt,
          pass_score: args.passScore,
          questions_per_attempt: perAttempt,
          // Quizzes stay hidden until their questions and answer keys are saved.
          is_published: !isQuiz,
        })
        .select('id')
        .single()
    )

    if (isQuiz) {
      try {
        const inserted = unwrap<{ id: string; position: number }[]>(
          await s
            .from('quiz_questions')
            .insert(
              args.questions.map((q, i) => ({
                exercise_id: exercise.id,
                position: i,
                prompt: q.prompt.trim(),
                options: q.options.map((o) => o.trim()),
              }))
            )
            .select('id, position')
        )
        done(
          await s.from('quiz_answer_keys').insert(
            inserted.map((row) => ({ question_id: row.id, correct_index: args.questions[row.position].correct }))
          )
        )
        done(await s.from('exercises').update({ is_published: true }).eq('id', exercise.id))
      } catch (err) {
        await s.from('exercises').delete().eq('id', exercise.id)
        throw err
      }
    }

    ctx.changed('exercises')
    return exercise.id
  },

  'exercise.setPublished': async (ctx, { id, published }) => {
    requireStaff(ctx)
    done(await ctx.supabase.from('exercises').update({ is_published: published }).eq('id', id))
    ctx.changed('exercises')
    return null
  },

  'exercise.delete': async (ctx, { id }) => {
    requireStaff(ctx)
    done(await ctx.supabase.from('exercises').delete().eq('id', id))
    ctx.changed('exercises')
    return null
  },

  'exercise.submit': async (ctx, { exerciseId, content, linkUrl }) => {
    done(
      await ctx.supabase.rpc('submit_exercise', {
        p_exercise_id: exerciseId,
        p_content: content,
        p_link_url: linkUrl,
      })
    )
    ctx.changed('submissions', ctx.userId)
    return null
  },

  'quiz.submit': async (ctx, { exerciseId, answers }) => {
    const rows = unwrap<{ score: number; passed: boolean }[]>(
      await ctx.supabase.rpc('submit_quiz', { p_exercise_id: exerciseId, p_answers: answers })
    )
    ctx.changed('submissions', ctx.userId)
    return { score: Number(rows[0]?.score ?? 0), passed: Boolean(rows[0]?.passed) }
  },

  'review.set': async (ctx, { submissionId, status, feedback }) => {
    requireStaff(ctx)
    if (status === 'revision' && !feedback.trim()) throw new OpError('Tulis catatan revisi untuk peserta.')
    const row = unwrap<{ user_id: string }>(
      await ctx.supabase
        .from('submissions')
        .update({
          status,
          feedback: feedback.trim() || null,
          reviewed_by: ctx.userId,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', submissionId)
        .select('user_id')
        .single()
    )
    ctx.changed('submissions', row.user_id)
    return null
  },

  'certificate.claim': async (ctx, { pathId }) => {
    const id = unwrap<string>(await ctx.supabase.rpc('claim_certificate', { p_path_id: pathId }))
    ctx.changed('certificates', ctx.userId)
    return id
  },
}
