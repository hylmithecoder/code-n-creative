import { z } from 'zod'

/** `php`/`sql` are used by PHP and MySQL exercises; web exercises keep html/css/js. */
export const codeSchema = z.object({ html: z.string().max(50000), css: z.string().max(50000), js: z.string().max(50000), php: z.string().max(50000).optional(), sql: z.string().max(50000).optional() }).strict()
export type CodeFiles = z.infer<typeof codeSchema>
export type CodeLanguage = keyof CodeFiles
export const emptyCode: CodeFiles = { html: '', css: '', js: '' }
export const runtimeSchema = z.enum(['web', 'php', 'mysql'])
export type CodeRuntime = z.infer<typeof runtimeSchema>
/** Editor tabs per runtime. PHP exercises may carry an optional SQL setup script. */
export const RUNTIME_FILES: Record<CodeRuntime, CodeLanguage[]> = { web: ['html', 'css', 'js'], php: ['php', 'sql'], mysql: ['sql'] }
export function fileLabel(language: CodeLanguage, runtime: CodeRuntime) {
  return language === 'php' ? 'index.php' : language === 'sql' ? (runtime === 'php' ? 'setup.sql' : 'query.sql') : language.toUpperCase()
}
export const RUNTIME_LABELS: Record<CodeRuntime, string> = { web: 'Web (HTML, CSS, JS)', php: 'PHP 8.5 + MySQL', mysql: 'MySQL 8.4' }
export const sandboxRunInput = z.object({ runtime: z.enum(['php', 'mysql']), php: z.string().max(50000).optional(), sql: z.string().max(50000).optional() }).strict()
export type SandboxRunInput = z.infer<typeof sandboxRunInput>
export interface SandboxResult { output: string; exitCode: number; timedOut: boolean; truncated: boolean; durationMs: number }
export type TerminalMode = 'shell' | 'mysql' | 'php'
export const questionSchema = z.object({ prompt: z.string().trim().min(1).max(10000), options: z.array(z.string().trim().min(1).max(4000)).min(2).max(6), correct: z.number().int().min(0).max(5) }).strict().refine(q => q.correct < q.options.length, 'Jawaban benar harus tersedia dalam pilihan.')
const date = z.string().datetime({ offset: true }).nullable()
export const exerciseInput = z.object({
  session_id: z.string().uuid(), title: z.string().trim().min(1).max(200), instructions: z.string().max(30000).default(''),
  exercise_type: z.enum(['submission', 'quiz', 'coding']), due_at: date.default(null), opens_at: date.default(null),
  pass_score: z.number().int().min(0).max(100).default(70), questions_per_attempt: z.number().int().positive().nullable().default(null),
  material: z.string().max(50000).default(''), coding_mode: z.enum(['guided', 'debugging', 'project']).default('guided'), runtime: runtimeSchema.default('web'),
  starter_code: codeSchema.default(emptyCode), checklist: z.array(z.string().max(1000)).max(30).default([]),
  counts_for_certificate: z.boolean().default(true), is_published: z.boolean().default(false), archived: z.boolean().default(false),
  questions: z.array(questionSchema).max(300).default([]),
}).strict().superRefine((v, ctx) => {
  if (v.due_at && v.opens_at && v.due_at <= v.opens_at) ctx.addIssue({ code: 'custom', message: 'Tenggat harus setelah waktu akses.' })
  if (v.exercise_type === 'quiz' && (!v.questions.length || (v.questions_per_attempt ?? 1) > v.questions.length)) ctx.addIssue({ code: 'custom', message: 'Jumlah soal per peserta harus sesuai bank soal.' })
})
export const sessionInput = z.object({ title: z.string().trim().min(1).max(200), path_id: z.string().uuid().nullable(), starts_at: z.string().datetime({ offset: true }), ends_at: date, location: z.string().max(2000), description: z.string().max(30000), archived: z.boolean().default(false) }).strict().refine(v => !v.ends_at || v.ends_at > v.starts_at, 'Selesai harus setelah mulai.')
export const certificateSignerSchema = z.object({
  name: z.string().trim().max(200),
  role: z.string().trim().max(200),
  signature_url: z.string().max(2000).nullable().optional(),
}).strict()

export const certificateTemplateSchema = z.object({
  theme: z.enum(['classic', 'modern', 'dark', 'gold']).optional(),
  accent_color: z.string().max(40).optional(),
  bg_url: z.string().max(2000).nullable().optional(),
  org_name: z.string().max(300).optional(),
  title: z.string().max(300).optional(),
  subtitle: z.string().max(300).optional(),
  body_template: z.string().max(5000).optional(),
  show_nim: z.boolean().optional(),
  show_institution: z.boolean().optional(),
  show_major: z.boolean().optional(),
  show_qr: z.boolean().optional(),
  signers: z.array(certificateSignerSchema).max(4).optional(),
}).strict()

export const pathInput = z.object({
  title: z.string().trim().min(1).max(200),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(200),
  description: z.string().max(30000),
  min_exercises_for_certificate: z.number().int().min(1),
  min_attendance_for_certificate: z.number().int().min(0).default(0),
  certificate_template: certificateTemplateSchema.default({}),
  is_active: z.boolean().default(true),
}).strict()
export const entitySchema = z.enum(['path', 'schedule', 'exercise'])
export type ContentEntity = z.infer<typeof entitySchema>
export const mutationSchema = z.object({ entity: entitySchema, action: z.enum(['create', 'update', 'delete']), id: z.string().uuid().optional(), version: z.number().int().positive().optional(), data: z.record(z.string(), z.unknown()).default({}), requestId: z.string().uuid() }).strict()
export type ContentMutation = z.infer<typeof mutationSchema>
export interface CodingDraft { exercise_id: string; user_id: string; code: CodeFiles; version: number; updated_at: string }
export interface ContentRow { id: string; version: number; [key: string]: unknown }
export type McpScope = 'content' | 'progress' | 'review'
export interface McpClientInfo { id: string; client_id: string; name: string; redirect_uris: string[]; scopes: McpScope[]; created_at: string; revoked_at: string | null }
