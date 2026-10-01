import { authenticateRequest } from '../auth'
import { createAdminClient } from '../supabase-admin'
import { NIM_PATTERN, nimToEmail } from '@/lib/auth/nim'
import { DEFAULT_MAJOR } from '@/lib/supabase/scheme'
import type { ImportResult, ImportRow } from '@/lib/api'

const MAX_ROWS = 1000
const CONCURRENCY = 5

const json = (body: unknown, status = 200) => Response.json(body, { status })

/**
 * POST /api/import — creates participant accounts from registration data.
 * Kata sandi awal = NIM; peserta wajib menggantinya saat login pertama.
 */
export async function handleImport(req: Request): Promise<Response> {
  const session = await authenticateRequest(req)
  if (!session) return json({ error: 'Sesi tidak valid atau belum login.' }, 401)
  if (!session.isStaff) return json({ error: 'Hanya panitia yang boleh mengimport peserta.' }, 403)

  const body = (await req.json().catch(() => null)) as { rows?: ImportRow[] } | null
  const rows = Array.isArray(body?.rows) ? body.rows : null
  if (!rows) return json({ error: 'Format permintaan tidak valid.' }, 400)
  if (rows.length > MAX_ROWS) return json({ error: `Maksimal ${MAX_ROWS} baris per import.` }, 400)

  let admin
  try {
    admin = createAdminClient()
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500)
  }

  const skipped: ImportResult['skipped'] = []
  const seen = new Set<string>()
  const valid: ImportRow[] = []

  for (const raw of rows) {
    const row = {
      nama: String(raw?.nama ?? '').trim(),
      nim: String(raw?.nim ?? '').trim(),
      institusi: String(raw?.institusi ?? '').trim(),
    }
    if (!NIM_PATTERN.test(row.nim)) skipped.push({ nim: row.nim || '(kosong)', reason: 'NIM tidak valid' })
    else if (!row.nama) skipped.push({ nim: row.nim, reason: 'Nama kosong' })
    else if (seen.has(row.nim)) skipped.push({ nim: row.nim, reason: 'Duplikat di file' })
    else {
      seen.add(row.nim)
      valid.push(row)
    }
  }

  if (valid.length === 0) return json({ created: 0, skipped } satisfies ImportResult)

  const { data: existing, error: existingError } = await admin
    .from('profiles')
    .select('nim')
    .in('nim', valid.map((r) => r.nim))
  if (existingError) return json({ error: existingError.message }, 500)

  const existingNims = new Set((existing ?? []).map((p) => p.nim as string))
  const toCreate = valid.filter((r) => {
    if (!existingNims.has(r.nim)) return true
    skipped.push({ nim: r.nim, reason: 'Sudah terdaftar' })
    return false
  })

  const createdIds: string[] = []
  for (let i = 0; i < toCreate.length; i += CONCURRENCY) {
    const batch = toCreate.slice(i, i + CONCURRENCY)
    const results = await Promise.all(
      batch.map((row) =>
        admin.auth.admin.createUser({
          email: nimToEmail(row.nim),
          password: row.nim,
          email_confirm: true,
          user_metadata: {
            full_name: row.nama,
            nim: row.nim,
            institution: row.institusi || 'Politeknik Negeri Medan',
            major: DEFAULT_MAJOR,
          },
          app_metadata: { role: 'participant' },
        })
      )
    )
    results.forEach((res, j) => {
      if (res.error || !res.data.user) skipped.push({ nim: batch[j].nim, reason: res.error?.message ?? 'Gagal membuat akun' })
      else createdIds.push(res.data.user.id)
    })
  }

  if (createdIds.length > 0) {
    const { error } = await admin.from('profiles').update({ must_change_password: true }).in('id', createdIds)
    if (error) return json({ created: createdIds.length, skipped, error: error.message } satisfies ImportResult, 500)
  }

  return json({ created: createdIds.length, skipped } satisfies ImportResult)
}
