import { S3Client } from 'bun'
import { authenticateRequest } from '../auth'
import type { UploadResult } from '@/lib/api'

const MAX_FILE_SIZE = 5 * 1024 * 1024
const BUCKET = 'code&creative'

/**
 * Accepted image formats, identified by their leading bytes rather than the
 * client-supplied MIME type. SVG is deliberately excluded: it can carry script.
 */
const SIGNATURES: { type: string; ext: string; match: (b: Uint8Array) => boolean }[] = [
  { type: 'image/png', ext: 'png', match: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { type: 'image/jpeg', ext: 'jpg', match: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: 'image/gif', ext: 'gif', match: (b) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 },
  {
    type: 'image/webp',
    ext: 'webp',
    match: (b) =>
      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
  },
]

const json = (body: unknown, status = 200) => Response.json(body, { status })

let s3: S3Client | null = null
function bucket() {
  if (s3) return s3
  const endpoint = process.env.SUPABASE_BUCKET_URL
  const accessKeyId = process.env.SUPABASE_BUCKET_ID
  const secretAccessKey = process.env.SUPABASE_BUCKET_SECRET
  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error('Konfigurasi SUPABASE_BUCKET_* belum lengkap di .env')
  }
  s3 = new S3Client({
    endpoint,
    region: process.env.SUPABASE_BUCKET_REG || 'ap-southeast-1',
    accessKeyId,
    secretAccessKey,
    bucket: BUCKET,
  })
  return s3
}

/** POST /api/upload — stores a team image in Supabase Storage (S3 API). */
export async function handleUpload(req: Request): Promise<Response> {
  const session = await authenticateRequest(req)
  if (!session) return json({ error: 'Sesi tidak valid atau belum login.' }, 401)

  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof Blob)) return json({ error: 'File tidak ditemukan.' }, 400)
  if (file.size > MAX_FILE_SIZE) return json({ error: 'Ukuran file terlalu besar. Maksimal 5MB.' }, 400)

  const bytes = new Uint8Array(await file.arrayBuffer())
  const format = SIGNATURES.find((s) => s.match(bytes))
  if (!format) return json({ error: 'Format file tidak didukung. Gunakan PNG, JPEG, WEBP, atau GIF.' }, 400)

  try {
    const key = `teams/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${format.ext}`
    await bucket().write(key, bytes, { type: format.type })

    const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '')
    return json({ url: `${base}/storage/v1/object/public/${encodeURIComponent(BUCKET)}/${key}` } satisfies UploadResult)
  } catch (err) {
    console.error('[upload] failed:', err)
    return json({ error: 'Gagal mengunggah gambar.' }, 500)
  }
}
