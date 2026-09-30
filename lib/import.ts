import type { ImportRow } from '@/app/admin/actions'

const HEADER_ALIASES: Record<keyof ImportRow, string[]> = {
  nama: ['nama', 'name', 'full_name', 'nama lengkap'],
  nim: ['nim'],
  institusi: ['institusi', 'institution', 'kampus', 'asal kampus'],
}

function fieldFor(header: string): keyof ImportRow | null {
  const key = header.trim().toLowerCase()
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.includes(key)) return field as keyof ImportRow
  }
  return null
}

/** Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF). */
function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') {
        quoted = false
      } else {
        field += ch
      }
    } else if (ch === '"') {
      quoted = true
    } else if (ch === delimiter) {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''))
}

function fromRecords(records: Record<string, unknown>[]): ImportRow[] {
  return records.map((record) => {
    const row: ImportRow = { nama: '', nim: '', institusi: '' }
    for (const [key, value] of Object.entries(record)) {
      const field = fieldFor(key)
      if (field) row[field] = String(value ?? '').trim()
    }
    return row
  })
}

/** Parses the registration export (CSV or JSON array) into import rows. */
export function parseRegistrationData(text: string): ImportRow[] {
  const trimmed = text.replace(/^﻿/, '').trim()
  if (!trimmed) return []

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as unknown
    const records = Array.isArray(parsed) ? parsed : [parsed]
    return fromRecords(records as Record<string, unknown>[])
  }

  const firstLine = trimmed.split(/\r?\n/, 1)[0]
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','
  const [header, ...body] = parseCsv(trimmed, delimiter)
  const fields = header.map(fieldFor)

  if (!fields.includes('nim') || !fields.includes('nama')) {
    throw new Error('Header CSV harus memuat kolom "nama" dan "nim" (serta "institusi").')
  }

  return body.map((cells) => {
    const row: ImportRow = { nama: '', nim: '', institusi: '' }
    fields.forEach((field, i) => {
      if (field) row[field] = (cells[i] ?? '').trim()
    })
    return row
  })
}
