// Operation handlers for the WebSocket API. Every handler runs with a Supabase
// client authenticated as the connected user, so Row Level Security applies
// exactly as it would for direct browser queries.

import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  AdminStats,
  AttendanceCheckInResult,
  ExerciseDetail,
  LiveTable,
  MemberProfile,
  OpArgs,
  OpName,
  OpResult,
  ParticipantRow,
  ReviewItem,
  SessionAttendanceAttendee,
  SessionAttendanceInfo,
  SessionWithExercises,
  TeamJoinRequestItem,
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

import { NIM_PATTERN, nimToEmail } from '@/lib/auth/nim'
import { createAdminClient } from '../supabase-admin'
import * as learning from '../learning'
import * as oauth from '../oauth'
import { sandbox, SandboxError } from '../sandbox/manager'
import { sandboxRunInput } from '@/lib/learning'

export interface OpContext {
  supabase: SupabaseClient
  userId: string
  isStaff: boolean
  isAdmin: boolean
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

/** Sandbox failures (Docker down, limits) are user-facing; other errors stay generic. */
async function sandboxCall<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (err) {
    if (err instanceof SandboxError) throw new OpError(err.message)
    throw err
  }
}

function requireStaff(ctx: OpContext) {
  if (!ctx.isStaff) throw new OpError('Hanya panitia yang boleh melakukan ini.')
}

function requireAdmin(ctx: OpContext) {
  if (!ctx.isAdmin) throw new OpError('Hanya admin yang boleh melakukan ini.')
}

function normalizeGithub(githubUrl: string | null) {
  let g = githubUrl ? githubUrl.trim() : null
  if (g && !g.startsWith('http://') && !g.startsWith('https://')) {
    g = `https://github.com/${g.replace(/^@/, '')}`
  }
  return g || null
}

// RLS only lets a user token read its own `profiles` row (see the
// profiles_own_row_only migration). Other people's profiles are read here with
// the service-role client, *after* the handler has checked the caller may see
// them, and only public columns unless the caller is staff.
const MEMBER_COLS = 'id, full_name, institution, avatar_url, github_url'
const STAFF_MEMBER_COLS = 'id, full_name, nim, institution, avatar_url, github_url'

function profileReader(ctx: OpContext) {
  return { db: createAdminClient(), cols: ctx.isStaff ? STAFF_MEMBER_COLS : MEMBER_COLS }
}

async function listTeams(ctx: OpContext): Promise<TeamWithMembers[]> {
  const { db, cols } = profileReader(ctx)
  const [teams, members] = await Promise.all([
    ctx.supabase.from('teams').select('*').order('created_at'),
    db.from('team_members').select(`team_id, joined_at, profile:profiles(${cols})`),
  ])
  const rows = unwrap<{ team_id: string; joined_at: string; profile: MemberProfile }[]>(members)
  return unwrap<Team[]>(teams).map((team) => ({
    ...team,
    banner_url: team.banner_url || '/Banner.png',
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
  'content.list': learning.listContent,
  'content.get': learning.getContent,
  'content.mutate': learning.mutateContent,
  'coding.draft': learning.getDraft,
  'coding.save': learning.saveDraft,
  'coding.submit': async (ctx, args) => { await learning.saveDraft(ctx, args, true); return null },
  'sandbox.run': (ctx, args) => sandboxCall(() => sandbox.run(ctx.userId, sandboxRunInput.parse(args))),
  'sandbox.reset': (ctx) => sandboxCall(() => sandbox.resetDatabase(ctx.userId)),
  'mcp.clients': oauth.listClients,
  'mcp.createClient': oauth.createClient,
  'mcp.revokeClient': oauth.revokeClient,
  'mcp.oauth.describe': oauth.describeAuthorization,
  'mcp.oauth.approve': oauth.approveAuthorization,
  'mcp.oauth.deny': oauth.denyAuthorization,
  // ---- reads -----------------------------------------------------------

  'teams.list': (ctx) => listTeams(ctx),

  'team.requests.list': async (ctx, { teamId }): Promise<TeamJoinRequestItem[]> => {
    if (!ctx.isStaff) {
      const { data: team } = await ctx.supabase
        .from('teams')
        .select('leader_id')
        .eq('id', teamId)
        .maybeSingle()
      if (!team || team.leader_id !== ctx.userId) {
        throw new OpError('Hanya ketua tim yang boleh melihat permohonan bergabung.')
      }
    }

    const { db, cols } = profileReader(ctx)
    const { data, error } = await db
      .from('team_join_requests')
      .select(`id, team_id, user_id, status, created_at, candidate:profiles!team_join_requests_user_id_fkey(${cols})`)
      .eq('team_id', teamId)
      .eq('status', 'pending')
      .order('created_at', { ascending: true })

    if (error) throw new OpError(error.message)
    type Row = {
      id: string
      team_id: string
      user_id: string
      status: string
      created_at: string
      candidate: MemberProfile | MemberProfile[]
    }
    return ((data || []) as unknown as Row[]).map((r) => ({
      id: r.id,
      team_id: r.team_id,
      user_id: r.user_id,
      status: r.status,
      created_at: r.created_at,
      candidate: Array.isArray(r.candidate) ? r.candidate[0] : r.candidate,
    }))
  },

  'team.myRequests': async (ctx) => {
    const { data, error } = await ctx.supabase
      .from('team_join_requests')
      .select('team_id')
      .eq('user_id', ctx.userId)
      .eq('status', 'pending')

    if (error) throw new OpError(error.message)
    return (data || []).map((r: { team_id: string }) => r.team_id)
  },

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

    // Membership checked above; senders are other users, so read via service role.
    const { data, error } = await createAdminClient()
      .from('team_messages')
      .select(`id, team_id, sender_id, message, created_at, sender:profiles!team_messages_sender_id_fkey(${MEMBER_COLS})`)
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
      min_attendance: Number(r.min_attendance ?? 0),
      total_sessions: Number(r.total_sessions ?? 0),
      attended_count: Number(r.attended_count ?? 0),
    }))
  },

  'sessions.list': async (ctx, { scope }) => {
    const [sessions, exercises, enrollments, readings, readingSchedule] = await Promise.all([
      ctx.supabase.from('camp_sessions').select('*').eq('archived', false).order('starts_at'),
      ctx.supabase.from('exercises').select('*').eq('archived', false).order('created_at'),
      scope === 'mine'
        ? ctx.supabase.from('path_enrollments').select('path_id').eq('user_id', ctx.userId)
        : Promise.resolve({ data: [], error: null }),
      // RLS only returns readings that are already open (or everything for staff).
      ctx.supabase.from('session_readings').select('session_id, content'),
      ctx.supabase.rpc('session_reading_schedule'),
    ])
    const pathIds = new Set(unwrap<{ path_id: string }[]>(enrollments).map((e) => e.path_id))
    const allExercises = unwrap<Exercise[]>(exercises)
    const contentBySession = new Map(
      unwrap<{ session_id: string; content: string }[]>(readings).map((r) => [r.session_id, r.content])
    )
    const openDays = new Map(
      unwrap<{ session_id: string; open_days: number }[]>(readingSchedule).map((r) => [r.session_id, r.open_days])
    )

    return unwrap<CampSession[]>(sessions)
      .filter((s) => scope === 'all' || s.path_id === null || pathIds.has(s.path_id))
      .map<SessionWithExercises>((s) => {
        const days = openDays.get(s.id)
        return {
          ...s,
          exercises: allExercises.filter((e) => e.session_id === s.id),
          reading:
            days === undefined
              ? null
              : {
                  content: contentBySession.get(s.id) ?? null,
                  open_days: days,
                  opens_at: new Date(Date.parse(s.starts_at) - days * 86_400_000).toISOString(),
                },
        }
      })
  },

  'submissions.mine': async (ctx) =>
    unwrap<Submission[]>(await ctx.supabase.from('submissions').select('*').eq('user_id', ctx.userId)),

  'attendance.mine': async (ctx) => {
    const rows = unwrap<{ session_id: string }[]>(
      await ctx.supabase.from('session_attendances').select('session_id').eq('user_id', ctx.userId)
    )
    return rows.map((r) => r.session_id)
  },

  'attendance.checkin': async (ctx, { token }) => {
    const res = unwrap<AttendanceCheckInResult>(
      await ctx.supabase.rpc('check_in_session', { p_token: token })
    )
    ctx.changed('session_attendances', ctx.userId)
    ctx.changed('path_enrollments', ctx.userId)
    return res
  },

  'attendance.session.get': async (ctx, { sessionId }): Promise<SessionAttendanceInfo> => {
    requireStaff(ctx)
    let cfg = unwrap<{ token: string; is_open: boolean } | null>(
      await ctx.supabase
        .from('session_attendance_tokens')
        .select('token, is_open')
        .eq('session_id', sessionId)
        .maybeSingle()
    )
    if (!cfg) {
      const token = `${crypto.randomUUID().replace(/-/g, '')}`
      const inserted = unwrap<{ token: string; is_open: boolean }>(
        await ctx.supabase
          .from('session_attendance_tokens')
          .upsert({
            session_id: sessionId,
            token,
            is_open: true,
            updated_by: ctx.userId,
            updated_at: new Date().toISOString(),
          })
          .select('token, is_open')
          .single()
      )
      cfg = inserted
    }

    const { data, error } = await createAdminClient()
      .from('session_attendances')
      .select('user_id, checked_in_at, profile:profiles!session_attendances_user_id_fkey(full_name, nim, institution)')
      .eq('session_id', sessionId)
      .order('checked_in_at', { ascending: false })
    if (error) throw new OpError(error.message)

    type RawRow = {
      user_id: string
      checked_in_at: string
      profile: SessionAttendanceAttendee['profile'] | SessionAttendanceAttendee['profile'][]
    }
    const attendees: SessionAttendanceAttendee[] = ((data ?? []) as unknown as RawRow[]).map((r) => ({
      user_id: r.user_id,
      checked_in_at: r.checked_in_at,
      profile: Array.isArray(r.profile) ? (r.profile[0] ?? null) : r.profile,
    }))

    return {
      session_id: sessionId,
      token: cfg.token,
      is_open: cfg.is_open,
      attendees,
    }
  },

  'attendance.session.configure': async (ctx, { sessionId, isOpen, regenerate }) => {
    requireStaff(ctx)
    const current = unwrap<{ token: string; is_open: boolean } | null>(
      await ctx.supabase
        .from('session_attendance_tokens')
        .select('token, is_open')
        .eq('session_id', sessionId)
        .maybeSingle()
    )
    const token =
      regenerate || !current?.token ? `${crypto.randomUUID().replace(/-/g, '')}` : current.token
    const nextOpen = isOpen !== undefined ? isOpen : (current?.is_open ?? true)

    const saved = unwrap<{ token: string; is_open: boolean }>(
      await ctx.supabase
        .from('session_attendance_tokens')
        .upsert({
          session_id: sessionId,
          token,
          is_open: nextOpen,
          updated_by: ctx.userId,
          updated_at: new Date().toISOString(),
        })
        .select('token, is_open')
        .single()
    )
    ctx.changed('session_attendance_tokens')
    return saved
  },

  'attendance.session.setParticipant': async (ctx, { sessionId, userId, present }) => {
    requireStaff(ctx)
    if (present) {
      done(
        await ctx.supabase
          .from('session_attendances')
          .upsert({ session_id: sessionId, user_id: userId }, { onConflict: 'session_id,user_id' })
      )
    } else {
      done(
        await ctx.supabase
          .from('session_attendances')
          .delete()
          .eq('session_id', sessionId)
          .eq('user_id', userId)
      )
    }
    ctx.changed('session_attendances', userId)
    return null
  },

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
      createAdminClient()
        .from('team_members')
        .select(`joined_at, profile:profiles(${MEMBER_COLS})`)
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
      await createAdminClient()
        .from('submissions')
        .select(
          '*, profile:profiles!submissions_user_id_fkey(full_name, nim), exercise:exercises!inner(title, exercise_type, session:camp_sessions(title))'
        )
        .eq('status', status)
        .in('exercise.exercise_type', ['submission', 'coding'])
        .order('submitted_at', { ascending: status === 'submitted' })
        .limit(100)
    )
  },

  'admin.stats': async (ctx): Promise<AdminStats> => {
    requireStaff(ctx)
    const head = { count: 'exact', head: true } as const
    const s = ctx.supabase
    const [participants, teams, pending, certificates, sessions] = await Promise.all([
      count(createAdminClient().from('profiles').select('id', head).eq('role', 'participant')),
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
      createAdminClient().from('profiles').select('*').eq('role', 'participant').order('full_name'),
      listTeams(ctx),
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

  'team.create': async (ctx, { name, description, imageUrl, bannerUrl }) => {
    const id = unwrap<string>(
      await ctx.supabase.rpc('create_team', {
        p_name: name,
        p_description: description,
        p_image_url: imageUrl ?? null,
        p_banner_url: bannerUrl ?? '/Banner.png',
      })
    )
    ctx.changed('teams')
    ctx.changed('team_members', ctx.userId)
    ctx.changed('team_join_requests')
    return id
  },

  'team.setImage': async (ctx, { imageUrl }) => {
    done(await ctx.supabase.rpc('set_team_image', { p_image_url: imageUrl }))
    ctx.changed('teams')
    return null
  },

  'team.setBanner': async (ctx, { bannerUrl }) => {
    done(await ctx.supabase.rpc('set_team_banner', { p_banner_url: bannerUrl }))
    ctx.changed('teams')
    return null
  },

  'team.setInfo': async (ctx, { name, description }) => {
    done(await ctx.supabase.rpc('set_team_info', { p_name: name, p_description: description }))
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
      .select(`id, team_id, sender_id, message, created_at, sender:profiles!team_messages_sender_id_fkey(${MEMBER_COLS})`)
      .single()

    if (error) throw new OpError(error.message)
    ctx.changed('team_messages')
    return data as unknown as TeamMessageItem
  },

  'profile.update': async (ctx, { fullName, githubUrl, phone }) => {
    const updates: Record<string, unknown> = {}
    if (fullName !== undefined) updates.full_name = fullName.trim()
    if (githubUrl !== undefined) updates.github_url = normalizeGithub(githubUrl)
    if (phone !== undefined) updates.phone = phone ? phone.trim() : null

    done(await ctx.supabase.from('profiles').update(updates).eq('id', ctx.userId))
    ctx.changed('profiles', ctx.userId)
    return null
  },

  'session.reading.get': async (ctx, { sessionId }) => {
    requireStaff(ctx)
    return unwrap<{ content: string; open_days: number } | null>(
      await ctx.supabase.from('session_readings').select('content, open_days').eq('session_id', sessionId).maybeSingle()
    )
  },

  'session.reading.set': async (ctx, { sessionId, content, openDays }) => {
    requireStaff(ctx)
    if (content.length > 50000) throw new OpError('Bacaan maksimal 50.000 karakter.')
    if (!Number.isInteger(openDays) || openDays < 0 || openDays > 30) throw new OpError('Dibuka H-0 sampai H-30.')
    done(
      await ctx.supabase.from('session_readings').upsert({
        session_id: sessionId,
        content,
        open_days: openDays,
        updated_by: ctx.userId,
        updated_at: new Date().toISOString(),
      })
    )
    ctx.changed('session_readings')
    return null
  },

  'participant.update': async (ctx, args) => {
    requireAdmin(ctx)
    const admin = createAdminClient()
    const fullName = args.fullName.trim()
    const nim = args.nim.trim()
    if (!fullName) throw new OpError('Nama tidak boleh kosong.')
    if (!NIM_PATTERN.test(nim)) throw new OpError('NIM harus 4–20 huruf/angka.')

    const current = unwrap<Pick<Profile, 'nim' | 'email' | 'role'> | null>(
      await admin.from('profiles').select('nim, email, role').eq('id', args.id).maybeSingle()
    )
    if (!current || current.role !== 'participant') throw new OpError('Peserta tidak ditemukan.')

    const updates: Record<string, unknown> = {
      full_name: fullName,
      institution: args.institution.trim() || 'Politeknik Negeri Medan',
      github_url: normalizeGithub(args.githubUrl),
      phone: args.phone?.trim() || null,
    }

    // Peserta login dengan NIM → email sintetis; ganti NIM berarti ganti email login juga.
    const syncEmail = nim !== current.nim && current.email === nimToEmail(current.nim ?? '')
    if (nim !== current.nim) {
      const taken = unwrap<{ id: string }[]>(
        await admin.from('profiles').select('id').eq('nim', nim).neq('id', args.id).limit(1)
      )
      if (taken.length) throw new OpError(`NIM ${nim} sudah dipakai peserta lain.`)
      updates.nim = nim
    }

    if (syncEmail) {
      const email = nimToEmail(nim)
      const { error } = await admin.auth.admin.updateUserById(args.id, { email, email_confirm: true })
      if (error) throw new OpError(error.message)
      updates.email = email
    }

    const { error } = await admin.from('profiles').update(updates).eq('id', args.id)
    if (error) {
      if (syncEmail) await admin.auth.admin.updateUserById(args.id, { email: current.email, email_confirm: true })
      throw new OpError(error.message)
    }
    ctx.changed('profiles', args.id)
    return null
  },

  'participant.resetPassword': async (ctx, { id }) => {
    requireAdmin(ctx)
    const admin = createAdminClient()
    const target = unwrap<Pick<Profile, 'nim' | 'role'> | null>(
      await admin.from('profiles').select('nim, role').eq('id', id).maybeSingle()
    )
    if (!target || target.role !== 'participant') throw new OpError('Peserta tidak ditemukan.')
    if (!target.nim) throw new OpError('Peserta belum punya NIM.')

    // Sama seperti akun baru dari import: kata sandi = NIM, wajib diganti saat login berikutnya.
    const { error } = await admin.auth.admin.updateUserById(id, { password: target.nim })
    if (error) throw new OpError(error.message)
    done(await admin.from('profiles').update({ must_change_password: true }).eq('id', id))
    ctx.changed('profiles', id)
    return null
  },

  'participant.delete': async (ctx, { id }) => {
    requireAdmin(ctx)
    const admin = createAdminClient()
    const target = unwrap<Pick<Profile, 'role'> | null>(
      await admin.from('profiles').select('role').eq('id', id).maybeSingle()
    )
    if (!target || target.role !== 'participant') throw new OpError('Peserta tidak ditemukan.')

    // teams.leader_id cascades on delete: hand the team to the next member first so it survives.
    const led = unwrap<{ id: string } | null>(await admin.from('teams').select('id').eq('leader_id', id).maybeSingle())
    if (led) {
      const next = unwrap<{ user_id: string } | null>(
        await admin
          .from('team_members')
          .select('user_id')
          .eq('team_id', led.id)
          .neq('user_id', id)
          .order('joined_at')
          .limit(1)
          .maybeSingle()
      )
      if (next) done(await admin.from('teams').update({ leader_id: next.user_id }).eq('id', led.id))
    }

    // Deleting the auth user cascades to the profile and everything that references it.
    const { error } = await admin.auth.admin.deleteUser(id)
    if (error) throw new OpError(error.message)
    ctx.changed('profiles', id)
    ctx.changed('teams')
    ctx.changed('team_members', id)
    return null
  },

  'team.join': async (ctx, { teamId }) => {
    done(await ctx.supabase.rpc('request_join_team', { p_team_id: teamId }))
    ctx.changed('team_join_requests')
    return null
  },

  'team.cancelJoin': async (ctx, { teamId }) => {
    done(await ctx.supabase.rpc('cancel_join_team', { p_team_id: teamId }))
    ctx.changed('team_join_requests')
    return null
  },

  'team.request.respond': async (ctx, { requestId, accept }) => {
    done(await ctx.supabase.rpc('respond_join_request', { p_request_id: requestId, p_accept: accept }))
    ctx.changed('teams')
    ctx.changed('team_members')
    ctx.changed('team_join_requests')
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

  'path.create': async (ctx, { title, slug, description, minExercises, minAttendance, certificateTemplate }) => {
    await learning.legacyMutation(ctx, 'path', 'create', {
      title,
      slug,
      description,
      min_exercises_for_certificate: minExercises,
      min_attendance_for_certificate: minAttendance ?? 0,
      certificate_template: certificateTemplate ?? {},
    })
    return null
  },

  'path.update': async (ctx, { id, version, minExercises, minAttendance, certificateTemplate, isActive }) => {
    requireStaff(ctx)
    const values: Partial<LearningPath> = {}
    if (minExercises !== undefined) values.min_exercises_for_certificate = minExercises
    if (minAttendance !== undefined) values.min_attendance_for_certificate = minAttendance
    if (certificateTemplate !== undefined) values.certificate_template = certificateTemplate
    if (isActive !== undefined) values.is_active = isActive
    await learning.legacyMutation(ctx, 'path', 'update', values, id, version)
    return null
  },

  'session.create': async (ctx, args) => {
    requireStaff(ctx)
    await learning.legacyMutation(ctx, 'schedule', 'create', {
        title: args.title,
        path_id: args.pathId,
        starts_at: args.startsAt,
        ends_at: args.endsAt,
        location: args.location,
        description: args.description,
      })
    return null
  },

  'session.delete': async (ctx, { id, version }) => {
    requireStaff(ctx)
    await learning.legacyMutation(ctx, 'schedule', 'delete', {}, id, version)
    return null
  },

  'exercise.create': async (ctx, args) => {
    const exercise = await learning.legacyMutation(ctx, 'exercise', 'create', {
      session_id: args.sessionId, title: args.title, instructions: args.instructions, exercise_type: args.type,
      due_at: args.dueAt, pass_score: args.passScore, questions_per_attempt: args.questionsPerAttempt, questions: args.questions,
    })
    return exercise.id
  },

  'exercise.setPublished': async (ctx, { id, version, published }) => {
    requireStaff(ctx)
    await learning.legacyMutation(ctx, 'exercise', 'update', { is_published: published }, id, version)
    return null
  },

  'exercise.delete': async (ctx, { id, version }) => {
    requireStaff(ctx)
    await learning.legacyMutation(ctx, 'exercise', 'delete', {}, id, version)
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

  'review.set': async (ctx, { submissionId, status, feedback, expectedSubmittedAt, requestId }) => {
    requireStaff(ctx)
    if (status === 'revision' && !feedback.trim()) throw new OpError('Tulis catatan revisi untuk peserta.')
    const row = unwrap<{ user_id: string }>(
      await ctx.supabase.rpc('camp_review', { p_id: submissionId, p_status: status, p_feedback: feedback, p_submitted: expectedSubmittedAt, p_actor: ctx.userId, p_request: requestId })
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
