'use client'

import React, { useState, useRef, useEffect } from 'react'
import * as stylex from '@stylexjs/stylex'
import { colors, fonts, radii } from '@/lib/stylex/tokens.stylex'
import { Alert } from '@/components/Alert'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { Panel } from '@/components/Panel'
import { EmptyState, LoadingState } from '@/components/States'
import { GitHubIcon } from '@/components/GitHubIcon'
import { errorMessage } from '@/lib/hooks/useAsync'
import { useLive } from '@/lib/hooks/useLive'
import { realtime } from '@/lib/realtime/client'
import type { Profile } from '@/lib/supabase/scheme'

const styles = stylex.create({
  container: {
    display: 'flex',
    flexDirection: 'column',
    height: 480,
  },
  messageList: {
    flex: 1,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    padding: 16,
    paddingBottom: 8,
  },
  notice: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingBlock: 6,
    paddingInline: 12,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.md,
    fontSize: 12,
    fontFamily: fonts.mono,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: 8,
  },
  row: {
    display: 'flex',
    gap: 10,
    maxWidth: '85%',
  },
  rowMine: {
    alignSelf: 'flex-end',
    flexDirection: 'row-reverse',
  },
  rowTheirs: {
    alignSelf: 'flex-start',
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: '50%',
    display: 'grid',
    placeItems: 'center',
    backgroundColor: colors.brandSoft,
    color: colors.brandHover,
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: 700,
    flexShrink: 0,
    marginTop: 2,
  },
  bubbleWrap: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    minWidth: 0,
  },
  bubbleWrapMine: {
    alignItems: 'flex-end',
  },
  senderHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 12,
    color: colors.textMuted,
  },
  senderName: {
    fontWeight: 600,
    color: colors.textDim,
  },
  bubble: {
    paddingBlock: 8,
    paddingInline: 12,
    borderRadius: radii.md,
    fontSize: 14,
    lineHeight: 1.5,
    wordBreak: 'break-word',
    whiteSpace: 'pre-wrap',
  },
  bubbleMine: {
    backgroundColor: colors.brand,
    color: '#FFFFFF',
    borderBottomRightRadius: radii.sm,
  },
  bubbleTheirs: {
    backgroundColor: colors.surfaceRaised,
    color: colors.text,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderBottomLeftRadius: radii.sm,
  },
  time: {
    fontSize: 11,
    fontFamily: fonts.mono,
    color: colors.textMuted,
    marginTop: 2,
  },
  form: {
    display: 'flex',
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    height: 38,
    paddingInline: 12,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: {
      default: colors.line,
      ':focus': colors.brand,
    },
    borderRadius: radii.md,
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: 14,
    outline: 'none',
  },
})

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

function formatTime(iso: string) {
  try {
    const d = new Date(iso)
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

interface TeamChatProps {
  teamId: string
  profile: Profile
}

export function TeamChat({ teamId, profile }: TeamChatProps) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const messagesState = useLive(
    () => realtime.request('team.messages.list', { teamId }),
    ['team_messages'],
    [teamId]
  )

  const messages = messagesState.data ?? []

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [messages.length])

  async function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed || sending) return
    setSending(true)
    setSendError(null)
    try {
      await realtime.request('team.message.send', { teamId, message: trimmed })
      setText('')
      setTimeout(() => inputRef.current?.focus(), 50)
    } catch (err) {
      setSendError(errorMessage(err))
    } finally {
      setSending(false)
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSend()
    }
  }

  return (
    <Panel
      title="Obrolan Privat Tim"
      actions={<Badge tone="brand">Realtime WS</Badge>}
      flush
    >
      <div {...stylex.props(styles.container)}>
        <div ref={listRef} {...stylex.props(styles.messageList)}>
          <div {...stylex.props(styles.notice)}>
            <Icon name="lock" size={14} />
            <span>Pesan privat — hanya dapat dibaca oleh anggota tim ini</span>
          </div>

          {messagesState.loading && messages.length === 0 ? (
            <LoadingState />
          ) : messages.length === 0 ? (
            <EmptyState
              icon="chat"
              title="Belum ada pesan"
              description="Kirim pesan pertama untuk menyapa dan berdiskusi dengan rekan timmu."
            />
          ) : (
            messages.map((msg) => {
              const isMine = msg.sender_id === profile.id
              const senderName = isMine ? 'Kamu' : msg.sender?.full_name ?? 'Anggota'
              const githubHref = msg.sender?.github_url
                ? msg.sender.github_url.startsWith('http')
                  ? msg.sender.github_url
                  : `https://github.com/${msg.sender.github_url.replace(/^@/, '')}`
                : null

              return (
                <div
                  key={msg.id}
                  {...stylex.props(styles.row, isMine ? styles.rowMine : styles.rowTheirs)}
                >
                  {!isMine && (
                    <span {...stylex.props(styles.avatar)} aria-hidden="true">
                      {initials(msg.sender?.full_name ?? 'A')}
                    </span>
                  )}
                  <div {...stylex.props(styles.bubbleWrap, isMine && styles.bubbleWrapMine)}>
                    {!isMine && (
                      <div {...stylex.props(styles.senderHeader)}>
                        <span {...stylex.props(styles.senderName)}>{senderName}</span>
                        {githubHref && (
                          <a
                            href={githubHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ color: '#60a5fa', display: 'inline-flex', alignItems: 'center' }}
                            title={`GitHub: ${msg.sender.github_url}`}
                          >
                            <GitHubIcon size={12} />
                          </a>
                        )}
                      </div>
                    )}
                    <div {...stylex.props(styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs)}>
                      {msg.message}
                    </div>
                    <span {...stylex.props(styles.time)}>{formatTime(msg.created_at)}</span>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {sendError && (
          <div style={{ padding: '0 12px 8px 12px' }}>
            <Alert type="error">{sendError}</Alert>
          </div>
        )}

        <form onSubmit={handleSend} {...stylex.props(styles.form)}>
          <input
            ref={inputRef}
            type="text"
            placeholder="Tulis pesan ke tim... (Enter untuk kirim)"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={sending}
            maxLength={2000}
            {...stylex.props(styles.input)}
          />
          <Button
            type="submit"
            size="sm"
            icon="send"
            disabled={!text.trim() || sending}
            aria-label="Kirim pesan"
          >
            {sending ? '…' : 'Kirim'}
          </Button>
        </form>
      </div>
    </Panel>
  )
}
