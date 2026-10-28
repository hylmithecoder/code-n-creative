// Runtime public environment helper.
// When the compiled binary serves HTML (server/static.ts), it injects `window.__PUBLIC_ENV__`
// from the server's runtime `process.env` so `NEXT_PUBLIC_*` variables configured on the
// deployment server (e.g. Edge Tunnel) work without needing to be baked in at `next build` time.

export interface PublicEnv {
  NEXT_PUBLIC_SUPABASE_URL?: string
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string
  NEXT_PUBLIC_TURNSTILE_SITE_KEY?: string
  NEXT_PUBLIC_PARTICIPANT_EMAIL_DOMAIN?: string
}

declare global {
  interface Window {
    __PUBLIC_ENV__?: PublicEnv
  }
}

export function getPublicEnv<K extends keyof PublicEnv>(key: K): string {
  if (typeof window !== 'undefined' && window.__PUBLIC_ENV__?.[key]) {
    return window.__PUBLIC_ENV__[key] ?? ''
  }
  return ''
}
