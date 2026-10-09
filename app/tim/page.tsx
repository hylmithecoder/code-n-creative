/* eslint-disable @next/next/no-img-element */
'use client'

import React, { useState } from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Alert } from '@/components/Alert'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { Icon } from '@/components/Icon'
import { Page, PageHeader } from '@/components/Page'
import { Panel } from '@/components/Panel'
import { RequireAuth } from '@/components/RequireAuth'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { GitHubIcon } from '@/components/GitHubIcon'
import { TeamChat } from './TeamChat'
import { errorMessage } from '@/lib/hooks/useAsync'
import { useLive } from '@/lib/hooks/useLive'
import { usePresence } from '@/lib/hooks/usePresence'
import { realtime } from '@/lib/realtime/client'
import { uploadTeamImage } from '@/lib/api'
import type { TeamJoinRequestItem, TeamWithMembers } from '@/lib/realtime/protocol'
import type { Profile } from '@/lib/supabase/scheme'
import { TEAM_MAX_MEMBERS } from '@/lib/supabase/scheme'

const MOBILE = '@media (max-width: 860px)'

const styles = stylex.create({
  grid: {
    display: 'grid',
    gridTemplateColumns: { default: 'minmax(0, 1fr) minmax(0, 1.3fr)', [MOBILE]: '1fr' },
    gap: 20,
    alignItems: 'start',
  },
  teamGrid: {
    display: 'grid',
    gridTemplateColumns: { default: 'minmax(0, 1fr) minmax(0, 1.25fr)', [MOBILE]: '1fr' },
    gap: 20,
    alignItems: 'start',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  teamList: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
    gap: 16,
  },
  teamCard: {
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.lg,
    overflow: 'hidden',
  },
  cardBannerWrap: {
    position: 'relative',
    width: '100%',
    height: 96,
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
  },
  cardBannerImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
  },
  cardBody: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    padding: 16,
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  teamHeaderRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 14,
  },
  teamLogoWrap: {
    position: 'relative',
    flexShrink: 0,
  },
  teamLogo: {
    width: 52,
    height: 52,
    borderRadius: radii.md,
    objectFit: 'cover',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    display: 'block',
  },
  teamLogoPlaceholder: {
    width: 52,
    height: 52,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    display: 'grid',
    placeItems: 'center',
    fontFamily: fonts.mono,
    fontSize: 20,
    fontWeight: 700,
    color: colors.brand,
  },
  uploadBadge: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    width: 22,
    height: 22,
    borderRadius: '50%',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    display: 'grid',
    placeItems: 'center',
    cursor: 'pointer',
    color: colors.text,
    transition: 'background-color 150ms ease',
    ':hover': {
      backgroundColor: colors.brand,
      color: '#FFFFFF',
    },
  },
  cardLogo: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    objectFit: 'cover',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    flexShrink: 0,
  },
  cardLogoPlaceholder: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    display: 'grid',
    placeItems: 'center',
    fontFamily: fonts.mono,
    fontSize: 14,
    fontWeight: 700,
    color: colors.brand,
    flexShrink: 0,
  },
  teamName: {
    fontFamily: fonts.mono,
    fontSize: 16,
    fontWeight: 700,
    color: colors.text,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  desc: {
    fontSize: 14,
    lineHeight: 1.5,
    color: colors.textDim,
  },
  meta: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 13,
    color: colors.textMuted,
  },
  slots: {
    display: 'flex',
    gap: 4,
  },
  slot: {
    width: 18,
    height: 6,
    borderRadius: 999,
    backgroundColor: colors.surfaceRaised,
  },
  slotFilled: {
    backgroundColor: colors.brand,
  },
  presence: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: '50%',
    flexShrink: 0,
    backgroundColor: colors.textMuted,
  },
  dotOnline: {
    backgroundColor: colors.success,
    boxShadow: `0 0 0 3px ${colors.successSoft}`,
  },
  onlineText: {
    color: colors.success,
  },
  members: {
    listStyle: 'none',
    display: 'flex',
    flexDirection: 'column',
  },
  member: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    paddingBlock: 12,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
  },
  memberFirst: {
    borderTopWidth: 0,
    paddingTop: 0,
  },
  memberInfo: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
  },
  memberName: {
    fontSize: 14,
    fontWeight: 500,
    color: colors.text,
  },
  memberMeta: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  memberGithub: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    color: colors.sky,
    fontSize: 12,
    textDecoration: 'none',
    marginTop: 2,
    ':hover': {
      color: colors.text,
    },
  },
  leaderIcon: {
    color: colors.warning,
  },
  memberIcon: {
    color: colors.textMuted,
  },
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
  },
  sectionTitle: {
    fontFamily: fonts.mono,
    fontSize: 16,
    fontWeight: 600,
    color: colors.text,
    marginBottom: 12,
  },
  previewLogo: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    objectFit: 'cover',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    flexShrink: 0,
  },
  teamBannerWrap: {
    position: 'relative',
    width: '100%',
    height: 136,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    marginBottom: 16,
  },
  teamBannerImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
  },
  bannerUploadBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    padding: '4px 10px',
    borderRadius: radii.sm,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    backdropFilter: 'blur(4px)',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.25)',
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    cursor: 'pointer',
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: fonts.mono,
    transition: 'background-color 150ms ease',
    ':hover': {
      backgroundColor: colors.brand,
    },
  },
  previewBannerWrap: {
    width: '100%',
    height: 104,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
  },
  previewBannerImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
  },
  requestsSection: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  requestItem: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 12,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
  },
  candidateAvatar: {
    width: 38,
    height: 38,
    borderRadius: radii.sm,
    objectFit: 'cover',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    flexShrink: 0,
  },
  candidateAvatarPlaceholder: {
    width: 38,
    height: 38,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    display: 'grid',
    placeItems: 'center',
    fontFamily: fonts.mono,
    fontSize: 15,
    fontWeight: 700,
    color: colors.brand,
    flexShrink: 0,
  },
})

function Slots({ count }: { count: number }) {
  return (
    <span {...stylex.props(styles.slots)} aria-label={`${count} dari ${TEAM_MAX_MEMBERS} anggota`}>
      {Array.from({ length: TEAM_MAX_MEMBERS }, (_, i) => (
        <span key={i} {...stylex.props(styles.slot, i < count && styles.slotFilled)} />
      ))}
    </span>
  )
}

/** Green dot while the user has the app open somewhere, grey otherwise. */
function Presence({ online, label = true }: { online: boolean; label?: boolean }) {
  return (
    <span
      {...stylex.props(styles.presence)}
      title={online ? 'Sedang online' : 'Sedang offline'}
      {...(label ? {} : { role: 'img', 'aria-label': online ? 'online' : 'offline' })}
    >
      <span {...stylex.props(styles.dot, online && styles.dotOnline)} aria-hidden />
      {label && <span {...stylex.props(online && styles.onlineText)}>{online ? 'online' : 'offline'}</span>}
    </span>
  )
}

function EditTeamInfo({ team, onClose }: { team: TeamWithMembers; onClose: () => void }) {
  const [name, setName] = useState(team.name)
  const [description, setDescription] = useState(team.description)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await realtime.request('team.setInfo', { name: name.trim(), description: description.trim() })
      onClose()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} {...stylex.props(styles.form)}>
      {error && <Alert type="error">{error}</Alert>}
      <Field
        label="Nama tim"
        icon="groups"
        inputProps={{
          type: 'text',
          required: true,
          minLength: 3,
          maxLength: 60,
          value: name,
          onChange: (e) => setName(e.target.value),
          disabled: busy,
          autoFocus: true,
        }}
      />
      <Field
        label="Deskripsi"
        optional
        multiline
        textareaProps={{
          maxLength: 280,
          value: description,
          onChange: (e) => setDescription(e.target.value),
          disabled: busy,
        }}
      />
      <div {...stylex.props(styles.actions)}>
        <Button type="submit" size="sm" icon="check" disabled={busy}>
          {busy ? 'Menyimpan…' : 'Simpan'}
        </Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={onClose}>
          Batal
        </Button>
      </div>
    </form>
  )
}

function MyTeam({ team, profile }: { team: TeamWithMembers; profile: Profile }) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [editingInfo, setEditingInfo] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [uploadingBanner, setUploadingBanner] = useState(false)
  const [pending, setPending] = useState<{ title: string; message?: string; action: () => Promise<unknown> } | null>(null)
  const online = usePresence()
  const onlineCount = team.members.filter((m) => online.has(m.id)).length
  const isLeader = team.leader_id === profile.id
  const isFull = team.members.length >= TEAM_MAX_MEMBERS

  const requests = useLive(
    () => (isLeader ? realtime.request('team.requests.list', { teamId: team.id }) : Promise.resolve([])),
    ['team_join_requests'],
    []
  )

  async function execute(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(errorMessage(err))
    }
    setBusy(false)
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingImage(true)
    setError(null)
    try {
      const { url } = await uploadTeamImage(file)
      await realtime.request('team.setImage', { imageUrl: url })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setUploadingImage(false)
      e.target.value = ''
    }
  }

  async function handleBannerUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingBanner(true)
    setError(null)
    try {
      const { url } = await uploadTeamImage(file)
      await realtime.request('team.setBanner', { bannerUrl: url })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setUploadingBanner(false)
      e.target.value = ''
    }
  }

  function confirmLeave() {
    if (isLeader && team.members.length > 1) {
      setPending({
        title: 'Keluar dari tim?',
        message: 'Posisi ketua akan pindah ke anggota berikutnya.',
        action: () => realtime.request('team.leave'),
      })
    } else if (isLeader) {
      setPending({
        title: 'Keluar dari tim?',
        message: 'Tim akan dihapus karena tidak ada anggota lain.',
        action: () => realtime.request('team.leave'),
      })
    } else {
      setPending({
        title: 'Keluar dari tim?',
        action: () => realtime.request('team.leave'),
      })
    }
  }

  return (
    <>
    <Panel
      title="Tim saya"
      actions={
        isFull ? (
          <Badge>Penuh</Badge>
        ) : team.is_open ? (
          <Badge tone="success">Menerima anggota</Badge>
        ) : (
          <Badge tone="warning">Rekrutmen ditutup</Badge>
        )
      }
    >
      {error && <Alert type="error">{error}</Alert>}

      {/* Banner Tim */}
      <div {...stylex.props(styles.teamBannerWrap)}>
        <img
          src={team.banner_url || '/Banner.png'}
          alt={`Banner tim ${team.name}`}
          {...stylex.props(styles.teamBannerImg)}
        />
        {isLeader && (
          <label
            title={uploadingBanner ? 'Mengunggah banner...' : 'Ubah banner tim (ke Supabase Storage)'}
            {...stylex.props(styles.bannerUploadBadge)}
          >
            <Icon name="photo_camera" size={14} />
            <span>{uploadingBanner ? 'Mengunggah…' : 'Ganti banner'}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              style={{ display: 'none' }}
              onChange={handleBannerUpload}
              disabled={uploadingBanner || busy}
            />
          </label>
        )}
      </div>

      <div {...stylex.props(styles.teamHeaderRow)}>
        <div {...stylex.props(styles.teamLogoWrap)}>
          {team.image_url ? (
            <img
              src={team.image_url}
              alt={`Logo tim ${team.name}`}
              {...stylex.props(styles.teamLogo)}
            />
          ) : (
            <div {...stylex.props(styles.teamLogoPlaceholder)}>
              {team.name.charAt(0).toUpperCase()}
            </div>
          )}
          {isLeader && (
            <label
              title={uploadingImage ? 'Mengunggah logo...' : 'Ubah logo tim (ke Supabase Storage)'}
              {...stylex.props(styles.uploadBadge)}
            >
              <Icon name="photo_camera" size={13} />
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                style={{ display: 'none' }}
                onChange={handleImageUpload}
                disabled={uploadingImage || busy}
              />
            </label>
          )}
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div {...stylex.props(styles.row)}>
            <span {...stylex.props(styles.teamHeaderRow)} style={{ minWidth: 0, gap: 4 }}>
              <span {...stylex.props(styles.teamName)}>{team.name}</span>
              {isLeader && !editingInfo && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Ubah nama dan deskripsi tim"
                  title="Ubah nama dan deskripsi tim"
                  onClick={() => setEditingInfo(true)}
                >
                  <Icon name="edit" size={16} />
                </Button>
              )}
            </span>
            <Slots count={team.members.length} />
          </div>
          <span {...stylex.props(styles.meta)}>
            <Presence online={onlineCount > 0} label={false} />
            {onlineCount} dari {team.members.length} anggota online
          </span>
          {(uploadingImage || uploadingBanner) && (
            <span style={{ fontSize: 11, color: colors.textMuted, fontFamily: fonts.mono }}>
              {uploadingBanner ? 'Mengunggah banner tim ke Supabase Storage…' : 'Mengunggah logo tim ke Supabase Storage…'}
            </span>
          )}
        </div>
      </div>

      {editingInfo ? (
        <EditTeamInfo team={team} onClose={() => setEditingInfo(false)} />
      ) : (
        team.description && <p {...stylex.props(styles.desc)}>{team.description}</p>
      )}

      <ul {...stylex.props(styles.members)}>
        {team.members.map((m, i) => {
          const leader = m.id === team.leader_id
          const githubHref = m.github_url
            ? m.github_url.startsWith('http')
              ? m.github_url
              : `https://github.com/${m.github_url.replace(/^@/, '')}`
            : null

          return (
            <li key={m.id} {...stylex.props(styles.member, i === 0 && styles.memberFirst)}>
              <Icon
                name={leader ? 'star' : 'person'}
                filled={leader}
                size={18}
                xstyle={leader ? styles.leaderIcon : styles.memberIcon}
              />
              <span {...stylex.props(styles.memberInfo)}>
                <span {...stylex.props(styles.memberName)}>
                  {m.full_name}
                  {m.id === profile.id ? ' (kamu)' : ''}
                </span>
                <span {...stylex.props(styles.memberMeta, styles.presence)}>
                  {leader ? 'ketua' : 'anggota'} ·
                  <Presence online={online.has(m.id)} />
                </span>
                {githubHref && (
                  <a
                    href={githubHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    {...stylex.props(styles.memberGithub)}
                    title={`GitHub: ${m.github_url}`}
                  >
                    <GitHubIcon size={12} />
                    <span>{m.github_url?.replace(/^https?:\/\/github\.com\//, '@')}</span>
                  </a>
                )}
              </span>
              {isLeader && !leader && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  aria-label={`Keluarkan ${m.full_name}`}
                  title="Keluarkan dari tim"
                  onClick={() =>
                    setPending({
                      title: `Keluarkan ${m.full_name} dari tim?`,
                      action: () => realtime.request('team.removeMember', { userId: m.id }),
                    })
                  }
                >
                  <Icon name="person_remove" size={18} />
                </Button>
              )}
            </li>
          )
        })}
      </ul>

      {/* Permintaan bergabung (khusus ketua tim) */}
      {isLeader && requests.data && requests.data.length > 0 && (
        <section {...stylex.props(styles.requestsSection)}>
          <div {...stylex.props(styles.row)}>
            <h3 {...stylex.props(styles.sectionTitle)} style={{ margin: 0 }}>
              Permintaan Bergabung ({requests.data.length})
            </h3>
            <Badge tone="warning">Perlu Persetujuan</Badge>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {requests.data.map((req: TeamJoinRequestItem) => {
              const githubHref = req.candidate.github_url
                ? req.candidate.github_url.startsWith('http')
                  ? req.candidate.github_url
                  : `https://github.com/${req.candidate.github_url.replace(/^@/, '')}`
                : null

              return (
                <div key={req.id} {...stylex.props(styles.requestItem)}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    {req.candidate.avatar_url ? (
                      <img
                        src={req.candidate.avatar_url}
                        alt={req.candidate.full_name}
                        {...stylex.props(styles.candidateAvatar)}
                      />
                    ) : (
                      <div {...stylex.props(styles.candidateAvatarPlaceholder)}>
                        {req.candidate.full_name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: colors.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <Presence online={online.has(req.candidate.id)} label={false} /> {req.candidate.full_name}
                      </div>
                      <div style={{ fontFamily: fonts.mono, fontSize: 12, color: colors.textMuted }}>
                        {req.candidate.nim ? `${req.candidate.nim} · ` : ''}{req.candidate.institution}
                      </div>
                      {githubHref && (
                        <a
                          href={githubHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          {...stylex.props(styles.memberGithub)}
                        >
                          <GitHubIcon size={12} />
                          <span>{req.candidate.github_url?.replace(/^https?:\/\/github\.com\//, '@')}</span>
                        </a>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <Button
                      size="sm"
                      icon="check"
                      disabled={busy || isFull}
                      title={isFull ? 'Tim sudah penuh' : 'Terima sebagai anggota'}
                      onClick={() => execute(() => realtime.request('team.request.respond', { requestId: req.id, accept: true }))}
                    >
                      Terima
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon="close"
                      disabled={busy}
                      title="Tolak permintaan"
                      onClick={() => execute(() => realtime.request('team.request.respond', { requestId: req.id, accept: false }))}
                    >
                      Tolak
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <div {...stylex.props(styles.actions)}>
        {isLeader && (
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            icon={team.is_open ? 'lock' : 'lock_open'}
            onClick={() => execute(() => realtime.request('team.setOpen', { isOpen: !team.is_open }))}
          >
            {team.is_open ? 'Tutup rekrutmen' : 'Buka rekrutmen'}
          </Button>
        )}
        <Button
          variant="danger"
          size="sm"
          disabled={busy}
          icon="logout"
          onClick={confirmLeave}
        >
          Keluar dari tim
        </Button>
      </div>
    </Panel>
    <ConfirmDialog
      open={pending !== null}
      title={pending?.title ?? ''}
      message={pending?.message}
      confirmLabel="Ya, lanjutkan"
      cancelLabel="Batal"
      tone="danger"
      icon="logout"
      busy={busy}
      onCancel={() => setPending(null)}
      onConfirm={async () => {
        const action = pending?.action
        setPending(null)
        if (action) await execute(action)
      }}
    />
    </>
  )
}

function CreateTeam() {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [bannerFile, setBannerFile] = useState<File | null>(null)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const [bannerPreview, setBannerPreview] = useState<string | null>('/Banner.png')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null
    setLogoFile(file)
    if (file) {
      setLogoPreview(URL.createObjectURL(file))
    } else {
      setLogoPreview(null)
    }
  }

  function handleBannerChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null
    setBannerFile(file)
    if (file) {
      setBannerPreview(URL.createObjectURL(file))
    } else {
      setBannerPreview('/Banner.png')
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      let uploadedLogoUrl: string | null = null
      let uploadedBannerUrl: string | null = null
      if (logoFile) {
        uploadedLogoUrl = (await uploadTeamImage(logoFile)).url
      }
      if (bannerFile) {
        uploadedBannerUrl = (await uploadTeamImage(bannerFile)).url
      }
      await realtime.request('team.create', {
        name,
        description,
        imageUrl: uploadedLogoUrl,
        bannerUrl: uploadedBannerUrl ?? '/Banner.png',
      })
    } catch (err) {
      setError(errorMessage(err))
    }
    setBusy(false)
  }

  return (
    <Panel title="Buat tim baru">
      <form onSubmit={handleSubmit} {...stylex.props(styles.form)}>
        {error && <Alert type="error">{error}</Alert>}

        <Field
          label="Nama tim"
          icon="groups"
          inputProps={{
            type: 'text',
            required: true,
            minLength: 3,
            maxLength: 60,
            value: name,
            onChange: (e) => setName(e.target.value),
            disabled: busy,
          }}
        />

        <Field
          label="Deskripsi"
          optional
          multiline
          hint="Misalnya: fokus path apa, butuh anggota dengan skill apa."
          textareaProps={{
            maxLength: 280,
            value: description,
            onChange: (e) => setDescription(e.target.value),
            disabled: busy,
          }}
        />

        <div>
          <div style={{ marginBottom: 6, fontSize: 13, fontWeight: 500, color: colors.text }}>
            Banner Tim (opsional)
          </div>
          <div {...stylex.props(styles.previewBannerWrap)}>
            <img
              src={bannerPreview ?? '/Banner.png'}
              alt="Preview banner"
              {...stylex.props(styles.previewBannerImg)}
            />
          </div>
          <div style={{ marginTop: 8 }}>
            <Field
              label="Pilih Banner Custom"
              optional
              icon="image"
              hint="Default menggunakan Banner Code & Creative TRPL. Format PNG, JPG, WEBP (maks 5MB)."
              inputProps={{
                type: 'file',
                accept: 'image/*',
                onChange: handleBannerChange,
                disabled: busy,
              }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {logoPreview && (
            <img
              src={logoPreview}
              alt="Preview logo"
              {...stylex.props(styles.previewLogo)}
            />
          )}
          <div style={{ flex: 1 }}>
            <Field
              label="Logo Tim"
              optional
              icon="image"
              hint="Format PNG, JPG, WEBP (maks 5MB)"
              inputProps={{
                type: 'file',
                accept: 'image/*',
                onChange: handleLogoChange,
                disabled: busy,
              }}
            />
          </div>
        </div>

        <Button type="submit" icon="add" disabled={busy}>
          {busy ? 'Membuat…' : 'Buat tim'}
        </Button>
      </form>
    </Panel>
  )
}

function TeamPage({ profile }: { profile: Profile }) {
  const teams = useLive(() => realtime.request('teams.list'), ['teams', 'team_members'], [])
  const myRequests = useLive(() => realtime.request('team.myRequests'), ['team_join_requests'], [])
  const [joinError, setJoinError] = useState<string | null>(null)
  const online = usePresence()
  const [busyTeamId, setBusyTeamId] = useState<string | null>(null)

  async function join(teamId: string) {
    setBusyTeamId(teamId)
    setJoinError(null)
    try {
      await realtime.request('team.join', { teamId })
    } catch (err) {
      setJoinError(errorMessage(err))
    }
    setBusyTeamId(null)
  }

  async function cancelJoin(teamId: string) {
    setBusyTeamId(teamId)
    setJoinError(null)
    try {
      await realtime.request('team.cancelJoin', { teamId })
    } catch (err) {
      setJoinError(errorMessage(err))
    }
    setBusyTeamId(null)
  }

  if (teams.loading) return <LoadingState />
  if (teams.error || !teams.data) return <Page><ErrorState message={teams.error ?? 'Gagal memuat tim.'} /></Page>

  const myTeam = teams.data.find((t) => t.members.some((m) => m.id === profile.id))
  const openTeams = teams.data.filter((t) => t !== myTeam && t.is_open && t.members.length < TEAM_MAX_MEMBERS)
  const requestedIds = new Set(myRequests.data ?? [])

  return (
    <Page>
      <PageHeader
        kicker="tim"
        title={myTeam ? myTeam.name : 'Cari atau buat tim'}
        description={`Satu tim berisi maksimal ${TEAM_MAX_MEMBERS} orang termasuk ketua. Setiap anggota tetap mengerjakan latihannya masing-masing.`}
      />

      {myTeam ? (
        <div {...stylex.props(styles.teamGrid)}>
          <MyTeam team={myTeam} profile={profile} />
          <TeamChat teamId={myTeam.id} profile={profile} />
        </div>
      ) : (
        <div {...stylex.props(styles.grid)}>
          <CreateTeam />

          <section>
            <h2 {...stylex.props(styles.sectionTitle)}>Tim yang butuh anggota ({openTeams.length})</h2>
            {joinError && <Alert type="error">{joinError}</Alert>}
            {openTeams.length === 0 ? (
              <EmptyState
                icon="group_add"
                title="Belum ada tim yang buka"
                description="Jadilah yang pertama: buat tim dan ajak teman bergabung."
              />
            ) : (
              <div {...stylex.props(styles.teamList)}>
                {openTeams.map((team) => {
                  const leader = team.members.find((m) => m.id === team.leader_id)
                  const slotsLeft = TEAM_MAX_MEMBERS - team.members.length
                  const leaderGithub = leader?.github_url
                    ? leader.github_url.startsWith('http')
                      ? leader.github_url
                      : `https://github.com/${leader.github_url.replace(/^@/, '')}`
                    : null
                  const isRequested = requestedIds.has(team.id)

                  return (
                    <article key={team.id} {...stylex.props(styles.teamCard)}>
                      {/* Banner Tim */}
                      <div {...stylex.props(styles.cardBannerWrap)}>
                        <img
                          src={team.banner_url || '/Banner.png'}
                          alt={`Banner tim ${team.name}`}
                          {...stylex.props(styles.cardBannerImg)}
                        />
                      </div>

                      <div {...stylex.props(styles.cardBody)}>
                        <div {...stylex.props(styles.row)}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            {team.image_url ? (
                              <img
                                src={team.image_url}
                                alt={`Logo ${team.name}`}
                                {...stylex.props(styles.cardLogo)}
                              />
                            ) : (
                              <div {...stylex.props(styles.cardLogoPlaceholder)}>
                                {team.name.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <span {...stylex.props(styles.teamName)}>{team.name}</span>
                          </div>
                          <Slots count={team.members.length} />
                        </div>

                        {team.description && <p {...stylex.props(styles.desc)}>{team.description}</p>}

                        <span {...stylex.props(styles.meta)}>
                          <Icon name="star" size={16} />
                          <span>{leader?.full_name ?? '—'}</span>
                          {leader && <Presence online={online.has(leader.id)} label={false} />}
                          {leaderGithub && (
                            <a
                              href={leaderGithub}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: '#60a5fa', display: 'inline-flex', alignItems: 'center' }}
                              title={`GitHub: ${leader?.github_url}`}
                            >
                              <GitHubIcon size={12} />
                            </a>
                          )}
                        </span>

                        <span {...stylex.props(styles.meta)}>
                          <Icon name="person_add" size={16} />
                          butuh {slotsLeft} orang lagi
                        </span>

                        {isRequested ? (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 }}>
                            <Badge tone="warning">Menunggu persetujuan ketua</Badge>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busyTeamId !== null}
                              onClick={() => cancelJoin(team.id)}
                            >
                              {busyTeamId === team.id ? 'Membatalkan…' : 'Batal'}
                            </Button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            icon="group_add"
                            disabled={busyTeamId !== null}
                            onClick={() => join(team.id)}
                          >
                            {busyTeamId === team.id ? 'Mengirim…' : 'Gabung'}
                          </Button>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </Page>
  )
}

export default function TeamRoute() {
  return <RequireAuth>{(profile) => <TeamPage profile={profile} />}</RequireAuth>
}
