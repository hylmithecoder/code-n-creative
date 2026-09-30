// Peserta di-import tanpa email (hanya nama, NIM, institusi). Supabase Auth
// butuh email, jadi setiap NIM dipetakan ke alamat sintetis yang tidak
// pernah menerima surat (TLD `.invalid` dicadangkan oleh RFC 2606).
export const PARTICIPANT_EMAIL_DOMAIN =
  process.env.NEXT_PUBLIC_PARTICIPANT_EMAIL_DOMAIN || 'peserta.trpl.invalid'

export const NIM_PATTERN = /^[A-Za-z0-9]{4,20}$/

export function nimToEmail(nim: string) {
  return `${nim.trim().toLowerCase()}@${PARTICIPANT_EMAIL_DOMAIN}`
}

/** Login menerima NIM atau email. */
export function identifierToEmail(identifier: string) {
  const value = identifier.trim()
  return value.includes('@') ? value : nimToEmail(value)
}
