import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { uploadTeamImage } from '@/lib/storage/s3'

const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5MB
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
])

export async function POST(req: NextRequest) {
  try {
    let userId: string | null = null

    // Check authorization header
    const authHeader = req.headers.get('authorization')
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7)
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
      if (url && key) {
        const client = createSupabaseClient(url, key, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
        const { data } = await client.auth.getUser(token)
        userId = data.user?.id ?? null
      }
    }

    // Fallback to cookie-based session
    if (!userId) {
      const supabase = await createServerClient()
      const { data } = await supabase.auth.getUser()
      userId = data.user?.id ?? null
    }

    if (!userId) {
      return NextResponse.json({ error: 'Sesi tidak valid atau belum login.' }, { status: 401 })
    }

    const formData = await req.formData()
    const file = formData.get('file')

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: 'File tidak ditemukan.' }, { status: 400 })
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: 'Format file tidak didukung. Gunakan PNG, JPEG, WEBP, atau GIF.' },
        { status: 400 }
      )
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: 'Ukuran file terlalu besar. Maksimal 5MB.' },
        { status: 400 }
      )
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    const url = await uploadTeamImage(buffer, file.name, file.type)

    return NextResponse.json({ url })
  } catch (err) {
    console.error('Upload error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal mengunggah gambar.' },
      { status: 500 }
    )
  }
}
