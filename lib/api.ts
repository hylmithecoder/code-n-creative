// HTTP endpoints served by the Bun server (server/http/*). Shared request/response
// types live here; the browser helper attaches the Supabase access token.

import { createClient } from '@/lib/supabase/client'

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

export interface UploadResult {
  url: string
}

async function apiFetch<T>(path: string, init: RequestInit): Promise<T> {
  const { data } = await createClient().auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Sesi berakhir. Silakan masuk lagi.')

  const res = await fetch(path, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
  })
  const body = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(body.error || `Permintaan gagal (${res.status}).`)
  return body
}

/** Creates participant accounts (staff only). Password awal = NIM. */
export function importParticipants(rows: ImportRow[]) {
  return apiFetch<ImportResult>('/api/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rows }),
  })
}

/** Uploads a team image and returns its public URL. */
export function uploadTeamImage(file: File) {
  const form = new FormData()
  form.append('file', file)
  return apiFetch<UploadResult>('/api/upload', { method: 'POST', body: form })
}
