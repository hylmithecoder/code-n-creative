'use server'

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NIM_PATTERN, nimToEmail } from '@/lib/auth/nim'
import { DEFAULT_MAJOR } from '@/lib/supabase/scheme'

export interface ImportRow {
  nama: string
  nim: string
  institusi: string
}

export interface ImportResult {
  created: number
  skipped: { nim: string; reason: string }[]
  error?: string
}

const MAX_ROWS = 1000
const CONCURRENCY = 5

async function assertStaff() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return false

  const { data } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
  return data?.role === 'admin' || data?.role === 'committee'
}

/**
 * Membuat akun peserta dari data pendaftaran. Kata sandi awal = NIM dan
 * peserta wajib menggantinya saat login pertama.
 */
export async function importParticipants(rows: ImportRow[]): Promise<ImportResult> {
  if (!(await assertStaff())) {
    return { created: 0, skipped: [], error: 'Hanya panitia yang boleh mengimport peserta.' }
  }
  if (rows.length > MAX_ROWS) {
    return { created: 0, skipped: [], error: `Maksimal ${MAX_ROWS} baris per import.` }
  }

  let admin
  try {
    admin = createAdminClient()
  } catch (err) {
    return { created: 0, skipped: [], error: err instanceof Error ? err.message : String(err) }
  }

  const skipped: ImportResult['skipped'] = []
  const seen = new Set<string>()
  const valid: ImportRow[] = []

  for (const raw of rows) {
    const row = { nama: raw.nama?.trim() ?? '', nim: raw.nim?.trim() ?? '', institusi: raw.institusi?.trim() ?? '' }
    if (!NIM_PATTERN.test(row.nim)) {
      skipped.push({ nim: row.nim || '(kosong)', reason: 'NIM tidak valid' })
    } else if (!row.nama) {
      skipped.push({ nim: row.nim, reason: 'Nama kosong' })
    } else if (seen.has(row.nim)) {
      skipped.push({ nim: row.nim, reason: 'Duplikat di file' })
    } else {
      seen.add(row.nim)
      valid.push(row)
    }
  }

  if (valid.length === 0) return { created: 0, skipped }

  const { data: existing, error: existingError } = await admin
    .from('profiles')
    .select('nim')
    .in('nim', valid.map((r) => r.nim))
  if (existingError) return { created: 0, skipped, error: existingError.message }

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
      if (res.error || !res.data.user) {
        skipped.push({ nim: batch[j].nim, reason: res.error?.message ?? 'Gagal membuat akun' })
      } else {
        createdIds.push(res.data.user.id)
      }
    })
  }

  if (createdIds.length > 0) {
    const { error } = await admin.from('profiles').update({ must_change_password: true }).in('id', createdIds)
    if (error) return { created: createdIds.length, skipped, error: error.message }
  }

  return { created: createdIds.length, skipped }
}
