import { z } from 'zod'
import { codeSchema, entitySchema, exerciseInput, mutationSchema, pathInput, sessionInput } from '@/lib/learning'
import type { ContentRow, CodingDraft } from '@/lib/learning'
import { OpError, type OpContext } from './realtime/ops'
import { createHash } from 'node:crypto'

export const tables = { path: 'learning_paths', schedule: 'camp_sessions', exercise: 'exercises' } as const
export function checked<T>({ data, error }: { data: unknown; error: { message: string } | null }): T {
  if (error) throw new Error(error.message)
  return data as T
}
function staff(ctx: OpContext) { if (!ctx.isStaff) throw new Error('Hanya panitia.') }
export const listSchema = z.object({ entity: entitySchema, search: z.string().max(100).optional(), offset: z.number().int().min(0).default(0), limit: z.number().int().min(1).max(100).default(50) }).strict()
export const getSchema = z.object({ entity: entitySchema, id: z.string().uuid() }).strict()
export async function listContent(ctx: OpContext, input: unknown) {
  staff(ctx)
  const a = listSchema.parse(input)
  let query = ctx.supabase.from(tables[a.entity]).select('*').order('created_at').order('id').range(a.offset, a.offset + a.limit - 1)
  if (a.search) query = query.ilike('title', `%${a.search.replace(/[%_\\]/g, '')}%`)
  return checked<ContentRow[]>(await query)
}
export async function getContent(ctx: OpContext, input: unknown) {
  staff(ctx)
  const a = getSchema.parse(input)
  const row = checked<ContentRow>(await ctx.supabase.from(tables[a.entity]).select('*').eq('id', a.id).single())
  if (a.entity === 'exercise') {
    const questions = checked<{ prompt: string; options: string[]; quiz_answer_keys: { correct_index: number } | null }[]>(await ctx.supabase.from('quiz_questions').select('prompt, options, quiz_answer_keys(correct_index)').eq('exercise_id', a.id).eq('bank_version', row.bank_version).order('position'))
    row.questions = questions.map(q => ({ prompt: q.prompt, options: q.options, correct: q.quiz_answer_keys?.correct_index ?? 0 }))
  }
  return row
}
export async function mutateContent(ctx: OpContext, input: unknown) {
  staff(ctx)
  const a = mutationSchema.parse(input)
  if (a.action !== 'create' && (!a.id || !a.version)) throw new Error('ID dan versi wajib untuk edit/hapus.')
  if (a.action !== 'delete') a.data = (a.entity === 'exercise' ? exerciseInput : a.entity === 'schedule' ? sessionInput : pathInput).parse(a.data)
  const row = checked<ContentRow>(await ctx.supabase.rpc('camp_content_mutate', { p_entity: a.entity, p_action: a.action, p_id: a.id ?? null, p_version: a.version ?? null, p_data: a.data, p_request: a.requestId, p_actor: ctx.userId }))
  ctx.changed(tables[a.entity])
  return row
}
/** Compatibility adapter for existing UI operations. All writes use the same transaction. */
export async function legacyMutation(ctx: OpContext, entity: 'path'|'schedule'|'exercise', action: 'create'|'update'|'delete', data: Record<string, unknown>, id?: string, expectedVersion?: number) {
  let version: number | undefined
  let values = data
  if (id) {
    const row = await getContent(ctx, { entity, id })
    version = row.version
    if (expectedVersion !== version) throw new OpError('Konflik versi. Muat ulang sebelum menyimpan.')
    const schema = entity === 'exercise' ? exerciseInput : entity === 'path' ? pathInput : sessionInput
    values = { ...Object.fromEntries(Object.entries(row).filter(([key]) => key in schema.shape)), ...data }
  }
  try { return await mutateContent(ctx, { entity, action, id, version, data: values, requestId: crypto.randomUUID() }) }
  catch (error) { throw new OpError(error instanceof Error ? error.message : 'Permintaan tidak valid.') }
}
const draftSchema = z.object({ exerciseId: z.string().uuid(), code: codeSchema, version: z.number().int().min(0) }).strict()
export async function getDraft(ctx: OpContext, input: unknown) {
  const { exerciseId } = z.object({ exerciseId: z.string().uuid() }).strict().parse(input)
  return checked<CodingDraft | null>(await ctx.supabase.from('coding_drafts').select('*').eq('exercise_id', exerciseId).eq('user_id', ctx.userId).maybeSingle())
}
export async function saveDraft(ctx: OpContext, input: unknown, submit = false) {
  const a = draftSchema.parse(input)
  const result = checked<CodingDraft>(await ctx.supabase.rpc('save_coding', { p_exercise: a.exerciseId, p_code: a.code, p_version: a.version, p_submit: submit }))
  if (submit) ctx.changed('submissions', ctx.userId)
  return result
}
export function tokenHash(token: string) { return createHash('sha256').update(token).digest('hex') }
