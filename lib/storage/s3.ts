import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'

export function getS3Client() {
  const endpoint = process.env.SUPABASE_BUCKET_URL
  const region = process.env.SUPABASE_BUCKET_REG || 'ap-southeast-1'
  const accessKeyId = process.env.SUPABASE_BUCKET_ID
  const secretAccessKey = process.env.SUPABASE_BUCKET_SECRET

  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error('Konfigurasi SUPABASE_BUCKET_* belum lengkap di .env')
  }

  return new S3Client({
    endpoint,
    region,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
    forcePathStyle: true,
  })
}

export const TEAM_BUCKET_NAME = 'code&creative'

/**
 * Mengunggah file gambar ke bucket Supabase menggunakan S3 client
 * Mengembalikan URL publik file yang tersimpan.
 */
export async function uploadTeamImage(
  buffer: Buffer,
  originalFilename: string,
  contentType: string
): Promise<string> {
  const s3 = getS3Client()
  const ext = originalFilename.split('.').pop()?.toLowerCase() || 'png'
  const cleanExt = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext) ? ext : 'png'
  const key = `teams/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${cleanExt}`

  await s3.send(
    new PutObjectCommand({
      Bucket: TEAM_BUCKET_NAME,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    })
  )

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '')
  return `${supabaseUrl}/storage/v1/object/public/${encodeURIComponent(TEAM_BUCKET_NAME)}/${key}`
}
