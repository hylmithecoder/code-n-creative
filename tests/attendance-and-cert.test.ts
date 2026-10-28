import { describe, expect, test } from 'bun:test'
import { buildQrSvg, encodeQrMatrix } from '@/lib/qr'
import { interpolateCertificateText, DEFAULT_BODY_TEMPLATE } from '@/lib/camp'
import { certificateTemplateSchema, pathInput } from '@/lib/learning'

describe('QR Code generator (lib/qr.ts)', () => {
  test('encodes attendance URL into valid QR matrix with finder patterns', () => {
    const url = 'https://codencreative.ilmeee.com/absen?kode=8f14e45fceea167a5a36dedd4bea2543'
    const matrix = encodeQrMatrix(url)
    expect(matrix.length).toBeGreaterThanOrEqual(21)
    expect(matrix[0].length).toBe(matrix.length)

    // Top-left finder pattern corners (7x7 outer ring is dark)
    for (let i = 0; i < 7; i++) {
      expect(matrix[0][i]).toBe(true)
      expect(matrix[6][i]).toBe(true)
      expect(matrix[i][0]).toBe(true)
      expect(matrix[i][6]).toBe(true)
    }
    // Center 3x3 of top-left finder pattern is dark
    for (let r = 2; r <= 4; r++) {
      for (let c = 2; c <= 4; c++) {
        expect(matrix[r][c]).toBe(true)
      }
    }

    const svg = buildQrSvg(url, 2)
    expect(svg.viewBoxSize).toBe(matrix.length + 4)
    expect(svg.path.startsWith('M')).toBe(true)
    expect(svg.path.length).toBeGreaterThan(100)
  })
})

describe('Certificate template interpolation & schema', () => {
  test('substitutes participant personal data and achievement placeholders', () => {
    const rendered = interpolateCertificateText(
      'Diberikan kepada {{nama}} ({{nim}}) dari {{prodi}} - {{institusi}} pada path {{path}} dengan {{latihan_lulus}} latihan dan {{jumlah_hadir}} hadir (No: {{nomor_sertifikat}}).',
      {
        id: '00000000-0000-0000-0000-000000000001',
        certificate_no: 'TRPL-CC-2026-0007',
        issued_at: '2026-10-28T00:00:00.000Z',
        approved_count: 12,
        attended_count: 5,
        profile: {
          full_name: 'Siti Aminah',
          nim: '2205181099',
          institution: 'Politeknik Negeri Medan',
          major: 'Teknologi Rekayasa Perangkat Lunak',
        },
        path: {
          title: 'Web Development',
        },
      }
    )

    expect(rendered).toContain('Siti Aminah')
    expect(rendered).toContain('2205181099')
    expect(rendered).toContain('Teknologi Rekayasa Perangkat Lunak')
    expect(rendered).toContain('Politeknik Negeri Medan')
    expect(rendered).toContain('Web Development')
    expect(rendered).toContain('12 latihan')
    expect(rendered).toContain('5 hadir')
    expect(rendered).toContain('TRPL-CC-2026-0007')
  })

  test('validates pathInput with min_attendance_for_certificate and certificate_template', () => {
    const parsed = pathInput.parse({
      title: 'Web Development',
      slug: 'web-development',
      description: 'Belajar web modern',
      min_exercises_for_certificate: 10,
      min_attendance_for_certificate: 4,
      certificate_template: {
        theme: 'gold',
        accent_color: '#C89B3C',
        org_name: 'HMPS TRPL · Politeknik Negeri Medan',
        title: 'Sertifikat Kelulusan',
        subtitle: 'diberikan kepada',
        body_template: DEFAULT_BODY_TEMPLATE,
        show_nim: true,
        show_institution: true,
        show_major: true,
        show_qr: true,
        signers: [{ name: 'Ketua HMPS TRPL', role: 'Politeknik Negeri Medan', signature_url: null }],
      },
      is_active: true,
    })

    expect(parsed.min_attendance_for_certificate).toBe(4)
    expect(parsed.certificate_template.theme).toBe('gold')
    expect(certificateTemplateSchema.parse({}).signers).toBeUndefined()
  })
})
