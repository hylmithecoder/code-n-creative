'use client'

import React, { useState } from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Alert } from '@/components/Alert'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import {
  CERTIFICATE_VARIABLES,
  CertificateSheet,
  DEFAULT_BODY_TEMPLATE,
} from '@/components/CertificateSheet'
import { Field } from '@/components/Field'
import { Modal } from '@/components/Modal'
import { Page, PageHeader } from '@/components/Page'
import { Panel } from '@/components/Panel'
import { RequireAuth } from '@/components/RequireAuth'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { uploadTeamImage } from '@/lib/api'
import { errorMessage } from '@/lib/hooks/useAsync'
import { useLive } from '@/lib/hooks/useLive'
import { realtime } from '@/lib/realtime/client'
import type {
  CertificateSigner,
  CertificateTemplate,
  CertificateTheme,
  LearningPath,
} from '@/lib/supabase/scheme'

const MOBILE = '@media (max-width: 860px)'

const styles = stylex.create({
  grid: {
    display: 'grid',
    gridTemplateColumns: { default: 'minmax(0, 1fr) minmax(0, 1.5fr)', [MOBILE]: '1fr' },
    gap: 20,
    alignItems: 'start',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  pair: {
    display: 'grid',
    gridTemplateColumns: { default: '1fr 1fr', '@media (max-width: 560px)': '1fr' },
    gap: 12,
  },
  item: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    padding: 20,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
  },
  itemFirst: {
    borderTopWidth: 0,
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  title: {
    fontFamily: fonts.mono,
    fontSize: 15,
    fontWeight: 600,
    color: colors.text,
  },
  slug: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  desc: {
    fontSize: 14,
    lineHeight: 1.5,
    color: colors.textDim,
  },
  controls: {
    display: 'flex',
    alignItems: 'flex-end',
    gap: 8,
    flexWrap: 'wrap',
  },
  minField: {
    width: 155,
  },
  varRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 6,
  },
  varChip: {
    fontFamily: fonts.mono,
    fontSize: 11,
    paddingInline: 8,
    paddingBlock: 4,
    borderRadius: radii.sm,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    color: colors.sky,
    cursor: 'pointer',
  },
  checkRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 16,
    fontSize: 13,
    color: colors.textDim,
  },
  checkLabel: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    cursor: 'pointer',
  },
  signerCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    padding: 12,
    borderRadius: radii.md,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
  },
  previewBox: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  sectionLabel: {
    fontFamily: fonts.mono,
    fontSize: 12,
    fontWeight: 600,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
  },
})

function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function CertificateTemplateModal({
  path,
  open,
  onClose,
}: {
  path: LearningPath
  open: boolean
  onClose: () => void
}) {
  const initial = path.certificate_template ?? {}
  const [theme, setTheme] = useState<CertificateTheme>(initial.theme ?? 'classic')
  const [accentColor, setAccentColor] = useState(initial.accent_color ?? '')
  const [bgUrl, setBgUrl] = useState(initial.bg_url ?? '')
  const [orgName, setOrgName] = useState(initial.org_name ?? 'HMPS TRPL · Politeknik Negeri Medan')
  const [title, setTitle] = useState(initial.title ?? 'Sertifikat Penyelesaian')
  const [subtitle, setSubtitle] = useState(initial.subtitle ?? 'diberikan kepada')
  const [bodyTemplate, setBodyTemplate] = useState(initial.body_template ?? DEFAULT_BODY_TEMPLATE)
  const [showNim, setShowNim] = useState(initial.show_nim ?? true)
  const [showInstitution, setShowInstitution] = useState(initial.show_institution ?? true)
  const [showMajor, setShowMajor] = useState(initial.show_major ?? false)
  const [showQr, setShowQr] = useState(initial.show_qr ?? true)
  const [signers, setSigners] = useState<CertificateSigner[]>(
    initial.signers?.length
      ? initial.signers
      : [{ name: 'Ketua HMPS TRPL', role: 'Politeknik Negeri Medan', signature_url: null }]
  )
  const [uploadingBg, setUploadingBg] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!open) return null

  const draftTemplate: CertificateTemplate = {
    theme,
    accent_color: accentColor.trim() || undefined,
    bg_url: bgUrl.trim() || null,
    org_name: orgName,
    title,
    subtitle,
    body_template: bodyTemplate,
    show_nim: showNim,
    show_institution: showInstitution,
    show_major: showMajor,
    show_qr: showQr,
    signers,
  }

  async function handleUploadBg(file: File | undefined) {
    if (!file) return
    setUploadingBg(true)
    setError(null)
    try {
      const { url } = await uploadTeamImage(file)
      setBgUrl(url)
    } catch (err) {
      setError(errorMessage(err))
    }
    setUploadingBg(false)
  }

  async function handleUploadSignature(idx: number, file: File | undefined) {
    if (!file) return
    setError(null)
    try {
      const { url } = await uploadTeamImage(file)
      setSigners((prev) => prev.map((s, i) => (i === idx ? { ...s, signature_url: url } : s)))
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await realtime.request('path.update', {
        id: path.id,
        version: path.version,
        certificateTemplate: draftTemplate,
      })
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    }
    setSaving(false)
  }

  return (
    <Modal open={open} onClose={onClose} maxWidth={860} title={`Desain Sertifikat · ${path.title}`}>
      <form onSubmit={handleSave} {...stylex.props(styles.form)}>
        {error && <Alert type="error">{error}</Alert>}

        <div {...stylex.props(styles.previewBox)}>
          <span {...stylex.props(styles.sectionLabel)}>Pratinjau Sertifikat (Data Contoh Peserta)</span>
          <CertificateSheet
            data={{
              id: '00000000-0000-0000-0000-000000000001',
              certificate_no: 'TRPL-CC-2026-0042',
              issued_at: new Date().toISOString(),
              approved_count: path.min_exercises_for_certificate,
              attended_count: Math.max(path.min_attendance_for_certificate || 4, 1),
              profile: {
                full_name: 'Budi Santoso',
                nim: '2205181050',
                institution: 'Politeknik Negeri Medan',
                major: 'Teknologi Rekayasa Perangkat Lunak',
              },
              path: {
                title: path.title,
                template: draftTemplate,
              },
            }}
          />
        </div>

        <div {...stylex.props(styles.pair)}>
          <Field
            label="Tema desain"
            options={[
              { value: 'classic', label: 'Classic Purple (Default)' },
              { value: 'modern', label: 'Modern Sky Blue' },
              { value: 'dark', label: 'Cyber Dark' },
              { value: 'gold', label: 'Academic Gold' },
            ]}
            selectProps={{ value: theme, onChange: (e) => setTheme(e.target.value as CertificateTheme) }}
          />
          <Field
            label="Warna aksen / bingkai"
            optional
            hint="Kosongkan untuk mengikuti warna tema (contoh: #4B3E96)."
            inputProps={{
              type: 'text',
              placeholder: '#4B3E96',
              value: accentColor,
              onChange: (e) => setAccentColor(e.target.value),
            }}
          />
        </div>

        <div {...stylex.props(styles.pair)}>
          <Field
            label="URL gambar background sertifikat (A4 landscape)"
            optional
            hint="Jika diisi, gambar ini dipakai sebagai latar belakang sertifikat."
            inputProps={{
              type: 'text',
              placeholder: 'https://...',
              value: bgUrl,
              onChange: (e) => setBgUrl(e.target.value),
            }}
          />
          <Field
            label={uploadingBg ? 'Mengunggah background…' : 'Unggah file background'}
            optional
            inputProps={{
              type: 'file',
              accept: 'image/png,image/jpeg,image/webp',
              disabled: uploadingBg,
              onChange: (e) => void handleUploadBg(e.target.files?.[0]),
            }}
          />
        </div>

        <div {...stylex.props(styles.pair)}>
          <Field
            label="Header organisasi / instansi"
            inputProps={{
              type: 'text',
              value: orgName,
              onChange: (e) => setOrgName(e.target.value),
            }}
          />
          <Field
            label="Judul sertifikat"
            inputProps={{
              type: 'text',
              value: title,
              onChange: (e) => setTitle(e.target.value),
            }}
          />
        </div>

        <Field
          label="Subjudul sebelum nama peserta"
          inputProps={{
            type: 'text',
            value: subtitle,
            onChange: (e) => setSubtitle(e.target.value),
          }}
        />

        <div>
          <span {...stylex.props(styles.sectionLabel)}>Data Diri Peserta yang Ditampilkan</span>
          <div {...stylex.props(styles.checkRow)} style={{ marginTop: 8 }}>
            <label {...stylex.props(styles.checkLabel)}>
              <input type="checkbox" checked={showNim} onChange={(e) => setShowNim(e.target.checked)} />
              Tampilkan NIM
            </label>
            <label {...stylex.props(styles.checkLabel)}>
              <input type="checkbox" checked={showMajor} onChange={(e) => setShowMajor(e.target.checked)} />
              Tampilkan Program Studi
            </label>
            <label {...stylex.props(styles.checkLabel)}>
              <input
                type="checkbox"
                checked={showInstitution}
                onChange={(e) => setShowInstitution(e.target.checked)}
              />
              Tampilkan Institusi
            </label>
            <label {...stylex.props(styles.checkLabel)}>
              <input type="checkbox" checked={showQr} onChange={(e) => setShowQr(e.target.checked)} />
              Tampilkan QR Code Verifikasi
            </label>
          </div>
        </div>

        <Field
          label="Teks isi sertifikat (mendukung variabel data peserta)"
          multiline
          textareaProps={{
            rows: 3,
            value: bodyTemplate,
            onChange: (e) => setBodyTemplate(e.target.value),
          }}
        />
        <div {...stylex.props(styles.varRow)}>
          {CERTIFICATE_VARIABLES.map((v) => (
            <button
              key={v.token}
              type="button"
              {...stylex.props(styles.varChip)}
              onClick={() => setBodyTemplate((prev) => `${prev}${prev.endsWith(' ') ? '' : ' '}${v.token}`)}
              title={`Sisipkan ${v.label}`}
            >
              + {v.token} ({v.label})
            </button>
          ))}
        </div>

        <div {...stylex.props(styles.form)}>
          <div {...stylex.props(styles.row)}>
            <span {...stylex.props(styles.sectionLabel)}>Penandatangan Sertifikat</span>
            {signers.length < 3 && (
              <Button
                size="sm"
                variant="secondary"
                icon="add"
                onClick={() => setSigners([...signers, { name: '', role: '', signature_url: null }])}
              >
                Tambah penandatangan
              </Button>
            )}
          </div>
          {signers.map((sig, idx) => (
            <div key={idx} {...stylex.props(styles.signerCard)}>
              <div {...stylex.props(styles.pair)}>
                <Field
                  label={`Nama penandatangan ${idx + 1}`}
                  inputProps={{
                    type: 'text',
                    placeholder: 'Contoh: Ketua HMPS TRPL',
                    value: sig.name,
                    onChange: (e) =>
                      setSigners((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, name: e.target.value } : s))
                      ),
                  }}
                />
                <Field
                  label="Jabatan / keterangan"
                  inputProps={{
                    type: 'text',
                    placeholder: 'Contoh: Politeknik Negeri Medan',
                    value: sig.role,
                    onChange: (e) =>
                      setSigners((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, role: e.target.value } : s))
                      ),
                  }}
                />
              </div>
              <div {...stylex.props(styles.row)}>
                <Field
                  label="Gambar tanda tangan (PNG transparan)"
                  optional
                  inputProps={{
                    type: 'file',
                    accept: 'image/png,image/webp',
                    onChange: (e) => void handleUploadSignature(idx, e.target.files?.[0]),
                  }}
                />
                {signers.length > 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="delete"
                    onClick={() => setSigners(signers.filter((_, i) => i !== idx))}
                  >
                    Hapus
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div {...stylex.props(styles.row)}>
          <Button type="submit" icon="check" disabled={saving}>
            {saving ? 'Menyimpan…' : 'Simpan desain sertifikat'}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function PathRow({ path, first }: { path: LearningPath; first: boolean }) {
  const [min, setMin] = useState(String(path.min_exercises_for_certificate))
  const [minAtt, setMinAtt] = useState(String(path.min_attendance_for_certificate ?? 0))
  const [designerOpen, setDesignerOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function update(values: { minExercises?: number; minAttendance?: number; isActive?: boolean }) {
    setBusy(true)
    setError(null)
    try {
      await realtime.request('path.update', { id: path.id, version: path.version, ...values })
    } catch (err) {
      setError(errorMessage(err))
    }
    setBusy(false)
  }

  const minChanged =
    Number(min) !== path.min_exercises_for_certificate ||
    Number(minAtt) !== (path.min_attendance_for_certificate ?? 0)

  return (
    <div {...stylex.props(styles.item, first && styles.itemFirst)}>
      <div {...stylex.props(styles.row)}>
        <div>
          <div {...stylex.props(styles.title)}>{path.title}</div>
          <div {...stylex.props(styles.slug)}>/{path.slug}</div>
        </div>
        {path.is_active ? <Badge tone="success">Aktif</Badge> : <Badge>Nonaktif</Badge>}
      </div>
      {path.description && <p {...stylex.props(styles.desc)}>{path.description}</p>}
      {error && <Alert type="error">{error}</Alert>}
      <div {...stylex.props(styles.controls)}>
        <Button variant="secondary" size="sm" href={`/admin/editor?entity=path&id=${path.id}`}>
          Edit lengkap
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon="workspace_premium"
          onClick={() => setDesignerOpen(true)}
        >
          Desain sertifikat
        </Button>
        <div {...stylex.props(styles.minField)}>
          <Field
            label="Syarat latihan"
            icon="workspace_premium"
            inputProps={{ type: 'number', min: 1, value: min, onChange: (e) => setMin(e.target.value) }}
          />
        </div>
        <div {...stylex.props(styles.minField)}>
          <Field
            label="Syarat hadir sesi"
            icon="how_to_reg"
            inputProps={{ type: 'number', min: 0, value: minAtt, onChange: (e) => setMinAtt(e.target.value) }}
          />
        </div>
        {minChanged && (
          <Button
            size="sm"
            icon="check"
            disabled={busy || !(Number(min) >= 1) || !(Number(minAtt) >= 0)}
            onClick={() => update({ minExercises: Number(min), minAttendance: Number(minAtt) })}
          >
            Simpan
          </Button>
        )}
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          icon={path.is_active ? 'visibility_off' : 'visibility'}
          onClick={() => update({ isActive: !path.is_active })}
        >
          {path.is_active ? 'Nonaktifkan' : 'Aktifkan'}
        </Button>
      </div>
      <CertificateTemplateModal
        path={path}
        open={designerOpen}
        onClose={() => setDesignerOpen(false)}
      />
    </div>
  )
}

function Paths() {
  const paths = useLive(() => realtime.request('paths.list', { activeOnly: false }), ['learning_paths'], [])

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [min, setMin] = useState('5')
  const [minAtt, setMinAtt] = useState('0')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await realtime.request('path.create', {
        title,
        slug: slugify(title),
        description,
        minExercises: Number(min),
        minAttendance: Number(minAtt),
      })
      setTitle('')
      setDescription('')
    } catch (err) {
      setError(errorMessage(err))
    }
    setSaving(false)
  }

  return (
    <Page>
      <PageHeader
        kicker="panitia"
        title="Learning path & template sertifikat"
        description="Atur syarat kelulusan latihan, syarat kehadiran pertemuan, dan desain template e-sertifikat untuk setiap path."
      />
      <div {...stylex.props(styles.grid)}>
        <Panel title="Path baru">
          <form onSubmit={handleCreate} {...stylex.props(styles.form)}>
            {error && <Alert type="error">{error}</Alert>}
            <Field
              label="Nama path"
              icon="route"
              inputProps={{
                type: 'text',
                required: true,
                placeholder: 'Web Frontend',
                value: title,
                onChange: (e) => setTitle(e.target.value),
              }}
            />
            <Field
              label="Deskripsi"
              optional
              multiline
              textareaProps={{ rows: 3, value: description, onChange: (e) => setDescription(e.target.value) }}
            />
            <Field
              label="Syarat sertifikat (latihan lulus)"
              icon="workspace_premium"
              inputProps={{
                type: 'number',
                min: 1,
                required: true,
                value: min,
                onChange: (e) => setMin(e.target.value),
              }}
            />
            <Field
              label="Syarat sertifikat (minimal hadir sesi)"
              icon="how_to_reg"
              hint="Isi 0 jika kehadiran tidak diwajibkan untuk klaim sertifikat."
              inputProps={{
                type: 'number',
                min: 0,
                required: true,
                value: minAtt,
                onChange: (e) => setMinAtt(e.target.value),
              }}
            />
            <Button type="submit" icon="add" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Tambah path'}
            </Button>
          </form>
        </Panel>

        <Panel title="Semua path" flush>
          {paths.loading ? (
            <LoadingState />
          ) : paths.error ? (
            <ErrorState message={paths.error} />
          ) : !paths.data?.length ? (
            <EmptyState icon="route" title="Belum ada path" />
          ) : (
            paths.data.map((p, i) => <PathRow key={p.id} path={p} first={i === 0} />)
          )}
        </Panel>
      </div>
    </Page>
  )
}

export default function PathsRoute() {
  return <RequireAuth staffOnly>{() => <Paths />}</RequireAuth>
}
