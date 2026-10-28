'use client'

import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import * as stylex from '@stylexjs/stylex'
import { getPublicEnv } from '@/lib/public-env'

// Cloudflare Turnstile. Supabase Auth verifies the token itself (Dashboard →
// Authentication → Attack Protection), so the client only passes it along as
// `captchaToken`. Without a site key the widget is skipped (local dev).
export function getTurnstileSiteKey() {
  return getPublicEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY') || (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '')
}
export const TURNSTILE_SITE_KEY = getTurnstileSiteKey()

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

interface TurnstileApi {
  render(
    el: HTMLElement,
    options: {
      sitekey: string
      theme?: 'light' | 'dark' | 'auto'
      size?: 'normal' | 'flexible' | 'compact'
      language?: string
      callback?: (token: string) => void
      'expired-callback'?: () => void
      'error-callback'?: () => void
    }
  ): string
  reset(widgetId: string): void
  remove(widgetId: string): void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

// Reserve the widget's height so the form doesn't jump when it appears.
const styles = stylex.create({
  box: { minHeight: 65 },
})

let scriptPromise: Promise<TurnstileApi> | null = null

function loadTurnstile() {
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile tidak tersedia.')))
    script.onerror = () => {
      scriptPromise = null
      script.remove()
      reject(new Error('Gagal memuat verifikasi Cloudflare.'))
    }
    document.head.appendChild(script)
  })
  return scriptPromise
}

export interface TurnstileHandle {
  /** Tokens are single-use: reset after every auth attempt. */
  reset(): void
}

interface TurnstileProps {
  onToken: (token: string | null) => void
  onError?: (message: string) => void
}

export const Turnstile = forwardRef<TurnstileHandle, TurnstileProps>(function Turnstile({ onToken, onError }, ref) {
  const container = useRef<HTMLDivElement>(null)
  const widgetId = useRef<string | null>(null)
  // Keep the latest callbacks without re-rendering the widget.
  const callbacks = useRef({ onToken, onError })
  callbacks.current = { onToken, onError }

  useImperativeHandle(ref, () => ({
    reset() {
      callbacks.current.onToken(null)
      if (widgetId.current) window.turnstile?.reset(widgetId.current)
    },
  }))

  const siteKey = getTurnstileSiteKey()

  useEffect(() => {
    if (!siteKey) return
    let cancelled = false
    loadTurnstile()
      .then((api) => {
        if (cancelled || !container.current) return
        widgetId.current = api.render(container.current, {
          sitekey: siteKey,
          theme: 'dark',
          size: 'flexible',
          language: 'id',
          callback: (token) => callbacks.current.onToken(token),
          'expired-callback': () => callbacks.current.onToken(null),
          'error-callback': () => {
            callbacks.current.onToken(null)
            callbacks.current.onError?.('Verifikasi Cloudflare gagal. Muat ulang halaman.')
          },
        })
      })
      .catch((err: Error) => callbacks.current.onError?.(err.message))
    return () => {
      cancelled = true
      if (widgetId.current) window.turnstile?.remove(widgetId.current)
      widgetId.current = null
    }
  }, [siteKey])

  if (!siteKey) return null
  return <div ref={container} {...stylex.props(styles.box)} />
})
