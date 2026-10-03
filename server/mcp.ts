import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { z } from 'zod'
import { exerciseInput, questionSchema, pathInput, sandboxRunInput, sessionInput, type ContentEntity, type McpScope } from '@/lib/learning'
import { checked, getContent, listContent, mutateContent, tokenHash } from './learning'
import { allow, INSECURE_MESSAGE, mcpEndpoint, resourceMetadataUrl } from './oauth'
import { createAdminClient } from './supabase-admin'
import { handlers, type OpContext } from './realtime/ops'
import { sandbox } from './sandbox/manager'
import type { RealtimeHub } from './realtime/hub'

export async function handleMcp(req: Request, hub: RealtimeHub, viaLocalProxy = false): Promise<Response> {
  const endpoint = mcpEndpoint(req, viaLocalProxy)
  if (!endpoint) return new Response(INSECURE_MESSAGE, { status: 400 })
  // Tells OAuth clients where to find the authorization server (RFC 9728).
  const challenge = (error?: string) => ({
    'WWW-Authenticate': `Bearer resource_metadata="${resourceMetadataUrl(endpoint)}"${error ? `, error="${error}"` : ''}`,
  })
  const bearer = req.headers.get('authorization')?.match(/^Bearer (mcpat_[a-f0-9]{64})$/)?.[1]
  if (!bearer) return new Response('Login OAuth diperlukan.', { status: 401, headers: challenge() })
  const hash = tokenHash(bearer)
  if (!allow(hash)) return new Response('Terlalu banyak request.', { status: 429, headers: { 'Retry-After': '60' } })
  const db = createAdminClient()
  const { data: token, error } = await db.from('mcp_tokens').select('id,user_id,client_id,scopes,expires_at,revoked_at').eq('token_hash', hash).maybeSingle()
  if (error) return new Response('MCP belum siap.', { status: 503 })
  if (!token || !token.client_id || token.revoked_at || Date.parse(token.expires_at) <= Date.now()) {
    return new Response('Token tidak valid.', { status: 401, headers: challenge('invalid_token') })
  }
  const { data: owner } = await db.from('profiles').select('role').eq('id', token.user_id).maybeSingle()
  if (owner?.role !== 'admin') return new Response('Akses admin diperlukan.', { status: 403 })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } })
  const ctx: OpContext = { userId: token.user_id, isAdmin: true, isStaff: true, supabase: db, changed: (table, owner = null) => { if (!hub.feedActive) hub.broadcast({ table, owner }) } }
  const server = new McpServer({ name: 'trpl-coding-camp', version: '1.0.0' })
  function register<S extends z.ZodRawShape>(name: string, scope: McpScope, description: string, schema: S, run: (args: z.infer<z.ZodObject<S>>) => Promise<unknown>, read = false) {
    if (!(token!.scopes as string[]).includes(scope)) return
    server.registerTool(name, { description, inputSchema: schema as z.ZodRawShape, annotations: { readOnlyHint: read, destructiveHint: name.endsWith('_delete') || name === 'sandbox_reset_database', openWorldHint: false } }, async (args) => {
      try {
        // Recheck immediately before every tool invocation, including token revocation.
        const { data: fresh } = await db.from('mcp_tokens').select('revoked_at,expires_at').eq('id', token!.id).single()
        const { data: role } = await db.from('profiles').select('role').eq('id', ctx.userId).single()
        if (!fresh || fresh.revoked_at || Date.parse(fresh.expires_at) <= Date.now() || role?.role !== 'admin') throw new Error('Akses dicabut.')
        const data = await run(args as z.infer<z.ZodObject<S>>)
        return { content: [{ type: 'text' as const, text: JSON.stringify(data) }] }
      } catch (err) { return { isError: true, content: [{ type: 'text' as const, text: err instanceof Error ? err.message : 'Operasi gagal.' }] } }
    })
  }
  const id = z.string().uuid()
  const paging = { offset: z.number().int().min(0).default(0), limit: z.number().int().min(1).max(100).default(50) }
  for (const entity of ['path', 'schedule', 'exercise'] as ContentEntity[]) {
    const schema = entity === 'path' ? pathInput : entity === 'schedule' ? sessionInput : exerciseInput
    register(`${entity}_list`, 'content', `Daftar ${entity}, termasuk draft/arsip.`, { ...paging, search: z.string().max(100).optional() }, a => listContent(ctx, { entity, ...a }), true)
    register(`${entity}_get`, 'content', `Detail ${entity}; exercise menyertakan materi dan bank soal lengkap.`, { id }, a => getContent(ctx, { entity, id: a.id }), true)
    register(`${entity}_create`, 'content', `Buat ${entity}. Gunakan requestId yang sama saat retry.${entity === 'exercise' ? ` Latihan dibuat sebagai draft. ${EXERCISE_RUNTIME_HELP}` : ''}`, { data: schema, requestId: id }, a => mutateContent(ctx, { entity, action: 'create', data: entity === 'exercise' ? { ...a.data, is_published: false } : a.data, requestId: a.requestId }))
    register(`${entity}_update`, 'content', `Edit ${entity}. Baca get terlebih dahulu; kirim seluruh data editable dan version terbaru.`, { id, version: z.number().int().positive(), data: schema, requestId: id }, a => mutateContent(ctx, { entity, action: 'update', ...a }))
    register(`${entity}_delete`, 'content', `Hapus ${entity} kosong. Jika digunakan peserta, arsipkan lewat update.`, { id, version: z.number().int().positive(), requestId: id }, a => mutateContent(ctx, { entity, action: 'delete', ...a }))
  }
  register('sandbox_run', 'content', 'Jalankan kode di VM sandbox milik admin (PHP 8.5, MySQL 8.4, tanpa internet, batas 10 detik) untuk menguji kode awal atau kunci jawaban latihan PHP/MySQL sebelum diterbitkan. runtime php: `php` = index.php, `sql` = skrip persiapan opsional yang dijalankan lebih dulu; PHP terhubung ke MySQL lewat getenv(DB_HOST/DB_NAME/DB_USER/DB_PASS). runtime mysql: `sql` dijalankan dengan keluaran tabel. Database admin bersifat pribadi dan persisten.', sandboxRunInput.shape, a => sandbox.run(ctx.userId, a))
  register('sandbox_reset_database', 'content', 'Kosongkan database MySQL sandbox milik admin (DROP lalu CREATE ulang).', {}, () => sandbox.resetDatabase(ctx.userId))
  register('schedule_reading_get', 'content', 'Bacaan pra-pertemuan sebuah jadwal (Markdown) dan berapa hari sebelum sesi ia terbuka.', { sessionId: id }, a => handlers['session.reading.get'](ctx, { sessionId: a.sessionId }), true)
  register('schedule_reading_set', 'content', 'Atur bacaan pra-pertemuan (Markdown) untuk jadwal. Peserta baru bisa membacanya openDays hari sebelum sesi mulai (default 3 = H-3). Isi kosong menyembunyikan bacaan.', { sessionId: id, content: z.string().max(50000), openDays: z.number().int().min(0).max(30).default(3) }, a => handlers['session.reading.set'](ctx, { sessionId: a.sessionId, content: a.content, openDays: a.openDays }))
  register('exercise_publish', 'content', 'Terbitkan atau sembunyikan latihan secara eksplisit.', { id, version: z.number().int().positive(), published: z.boolean(), requestId: id }, async a => {
    const row = await getContent(ctx, { entity: 'exercise', id: a.id })
    const data = editableExercise(row)
    return mutateContent(ctx, { entity: 'exercise', action: 'update', id: a.id, version: a.version, data: { ...data, is_published: a.published }, requestId: a.requestId })
  })
  register('exercise_duplicate', 'content', 'Duplikasi konten dan bank soal sebagai draft baru tanpa jawaban peserta.', { id, sessionId: id, title: z.string().min(1).max(200), requestId: id }, async a => {
    const row = await getContent(ctx, { entity: 'exercise', id: a.id })
    return mutateContent(ctx, { entity: 'exercise', action: 'create', data: { ...editableExercise(row), session_id: a.sessionId, title: a.title, archived: false, is_published: false }, requestId: a.requestId })
  })
  for (const action of ['create','update','delete'] as const) register(`quiz_question_${action}`, 'content', 'Edit bank soal melalui versi baru. questionIndex menggunakan urutan 0-based dari exercise_get.', { exerciseId: id, version: z.number().int().positive(), questionIndex: z.number().int().min(0).optional(), question: questionSchema.optional(), requestId: id }, async a => {
    const row = await getContent(ctx, { entity: 'exercise', id: a.exerciseId })
    const data = editableExercise(row)
    if (data.exercise_type !== 'quiz') throw new Error('Bukan kuis.')
    if (action !== 'create' && (a.questionIndex === undefined || !data.questions[a.questionIndex])) throw new Error('Indeks soal tidak ditemukan.')
    if (action !== 'delete' && !a.question) throw new Error('Soal diperlukan.')
    if (action === 'create') data.questions.push(a.question!)
    else if (action === 'update') data.questions[a.questionIndex!] = a.question!
    else data.questions.splice(a.questionIndex!, 1)
    return mutateContent(ctx, { entity: 'exercise', action: 'update', id: a.exerciseId, version: a.version, data, requestId: a.requestId })
  })
  register('progress_list', 'progress', 'Ringkasan progres peserta; filter tim opsional. Tidak menyertakan jawaban.', { ...paging, teamId: id.optional() }, async a => {
    let query = db.from('profiles').select('id,full_name,nim').eq('role','participant').order('id').range(a.offset,a.offset+a.limit-1)
    if (a.teamId) {
      const members = checked<{ user_id: string }[]>(await db.from('team_members').select('user_id').eq('team_id',a.teamId))
      if (!members.length) return []
      query = query.in('id', members.map(m => m.user_id))
    }
    const people = checked<{ id: string; full_name: string }[]>(await query)
    if (!people.length) return []
    const subs = checked<{user_id:string;status:string;exercise:{counts_for_certificate:boolean}}[]>(await db.from('submissions').select('user_id,status,exercise:exercises(counts_for_certificate)').in('user_id',people.map(p=>p.id)))
    return people.map(p=>({ ...p, submitted: subs.filter(s=>s.user_id===p.id&&s.status==='submitted').length, warmupPassed: subs.filter(s=>s.user_id===p.id&&s.status==='approved'&&!s.exercise.counts_for_certificate).length, certificatePassed: subs.filter(s=>s.user_id===p.id&&s.status==='approved'&&s.exercise.counts_for_certificate).length }))
  }, true)
  register('review_list','review','Daftar pengumpulan beserta snapshot kode untuk direview.',{ ...paging, status:z.enum(['submitted','approved','revision','rejected']).default('submitted') }, async a => checked(await db.from('submissions').select('*,exercise:exercises!inner(title,exercise_type)').in('exercise.exercise_type',['coding','submission']).eq('status',a.status).order('submitted_at').range(a.offset,a.offset+a.limit-1)),true)
  register('review_set','review','Beri atau edit kelulusan dan feedback. expectedSubmittedAt mencegah menilai pengumpulan yang telah berubah.',{ submissionId:id, status:z.enum(['approved','revision']), feedback:z.string().max(10000), expectedSubmittedAt:z.string().datetime({offset:true}), requestId:id }, async a => {
    const result = checked<{user_id:string}>(await db.rpc('camp_review',{p_id:a.submissionId,p_status:a.status,p_feedback:a.feedback,p_submitted:a.expectedSubmittedAt,p_actor:ctx.userId,p_request:a.requestId}))
    ctx.changed('submissions',result.user_id)
    return result
  })
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true, maxRequestBodySize: 256 * 1024 })
  await server.connect(transport)
  try { return await transport.handleRequest(req) } finally { await server.close() }
}

const EXERCISE_RUNTIME_HELP = 'Untuk exercise_type coding, `runtime` menentukan bahasa: web (starter_code.html/css/js, preview di browser), php (starter_code.php = index.php, starter_code.sql = skrip persiapan MySQL opsional) atau mysql (starter_code.sql). starter_code.html/css/js tetap wajib diisi (boleh string kosong). Uji kode PHP/SQL dengan sandbox_run.'

export function editableExercise(row: Record<string, unknown>) {
  const allowed = Object.keys(exerciseInput.shape)
  return exerciseInput.parse(Object.fromEntries(Object.entries(row).filter(([k]) => allowed.includes(k))))
}
