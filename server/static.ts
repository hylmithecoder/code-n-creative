import path from 'node:path'

/** URL path (e.g. `/masuk.html`) → embedded file path inside the compiled binary. */
export type AssetMap = Record<string, string>

type Lookup = (urlPath: string) => Promise<Blob | null>

const COMPRESSIBLE = /^(text\/|application\/(javascript|json|xml|manifest\+json)|image\/svg)/
const MIN_COMPRESS_BYTES = 1024
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

export const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
}

/** Old path-style links (before static export) → query-string routes. */
const LEGACY_REDIRECTS: [RegExp, (id: string) => string][] = [
  [new RegExp(`^/latihan/(${UUID})/?$`, 'i'), (id) => `/latihan?id=${id}`],
  [new RegExp(`^/sertifikat/(${UUID})/?$`, 'i'), (id) => `/sertifikat/lihat?id=${id}`],
]

/** Dynamic client-resolved routes exported as a single HTML/RSC shell (`app/jadwal/[slug]`). */
function dynamicShellFallback(pathname: string): string | null {
  const txt = /^\/jadwal\/([^/]+)\.txt$/.exec(pathname)
  if (txt && !txt[1].startsWith('__next.')) return '/jadwal/detail.txt'

  const seg = /^\/jadwal\/([^/]+)\/(__next\.[^/]+\.txt)$/.exec(pathname)
  if (seg) return `/jadwal/detail/${seg[2]}`

  const page = /^\/jadwal\/([^/]+)\/?$/.exec(pathname)
  if (page && !page[1].startsWith('__next.') && !page[1].includes('.')) return '/jadwal/detail.html'

  return null
}

function embeddedLookup(assets: AssetMap): Lookup {
  return async (urlPath) => (Object.hasOwn(assets, urlPath) ? Bun.file(assets[urlPath]) : null)
}

function directoryLookup(root: string): Lookup {
  const base = path.resolve(root)
  return async (urlPath) => {
    const full = path.resolve(base, `.${urlPath}`)
    if (!full.startsWith(base + path.sep)) return null
    const file = Bun.file(full)
    return (await file.exists()) ? file : null
  }
}

function cacheControl(urlPath: string) {
  if (urlPath.startsWith('/_next/static/')) return 'public, max-age=31536000, immutable'
  if (urlPath.endsWith('.html')) return 'no-cache'
  return 'public, max-age=3600'
}

function runtimePublicEnvScript(): string {
  const pub = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      '',
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '',
    NEXT_PUBLIC_PARTICIPANT_EMAIL_DOMAIN: process.env.NEXT_PUBLIC_PARTICIPANT_EMAIL_DOMAIN ?? '',
  }
  return `<script>window.__PUBLIC_ENV__=${JSON.stringify(pub).replace(/</g, '\\u003c')};</script>`
}

/** Serves the `next build` static export (`out/`), embedded or from disk. */
export function createStaticHandler(source: { assets: AssetMap } | { dir: string }) {
  const lookup = 'assets' in source ? embeddedLookup(source.assets) : directoryLookup(source.dir)
  const gzipCache = new Map<string, Uint8Array<ArrayBuffer>>()

  async function respond(req: Request, urlPath: string, file: Blob, status = 200) {
    const type = file.type || 'application/octet-stream'
    const headers: Record<string, string> = {
      ...SECURITY_HEADERS,
      'Content-Type': type,
      'Cache-Control': cacheControl(urlPath),
      Vary: 'Accept-Encoding',
    }

    const wantsGzip = /\bgzip\b/.test(req.headers.get('accept-encoding') ?? '')
    if (urlPath.endsWith('.html')) {
      const html = (await file.text()).replace('<head>', `<head>${runtimePublicEnvScript()}`)
      const bytes = new TextEncoder().encode(html)
      if (wantsGzip && bytes.byteLength >= MIN_COMPRESS_BYTES) {
        const gz = Bun.gzipSync(bytes) as Uint8Array<ArrayBuffer>
        return new Response(gz, { status, headers: { ...headers, 'Content-Encoding': 'gzip' } })
      }
      return new Response(bytes, { status, headers })
    }
    if (wantsGzip && COMPRESSIBLE.test(type) && file.size >= MIN_COMPRESS_BYTES) {
      let gz = gzipCache.get(urlPath)
      if (!gz) {
        gz = Bun.gzipSync(new Uint8Array(await file.arrayBuffer())) as Uint8Array<ArrayBuffer>
        gzipCache.set(urlPath, gz)
      }
      return new Response(gz, { status, headers: { ...headers, 'Content-Encoding': 'gzip' } })
    }
    return new Response(file, { status, headers })
  }

  return async function serveStatic(req: Request, url: URL): Promise<Response> {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: SECURITY_HEADERS })
    }

    let pathname: string
    try {
      pathname = decodeURIComponent(url.pathname)
    } catch {
      return new Response('Bad Request', { status: 400, headers: SECURITY_HEADERS })
    }
    if (pathname.includes('\0') || pathname.split('/').includes('..')) {
      return new Response('Bad Request', { status: 400, headers: SECURITY_HEADERS })
    }

    for (const [pattern, target] of LEGACY_REDIRECTS) {
      const match = pattern.exec(pathname)
      if (match) return Response.redirect(target(match[1]), 301)
    }

    const candidates = pathname.endsWith('/')
      ? [`${pathname}index.html`]
      : [pathname, `${pathname}.html`, `${pathname}/index.html`]
    for (const candidate of candidates) {
      const file = await lookup(candidate)
      if (file) return respond(req, candidate, file)
    }

    const fallback = dynamicShellFallback(pathname)
    if (fallback) {
      const file = await lookup(fallback)
      if (file) return respond(req, fallback, file)
    }

    const notFound = await lookup('/404.html')
    return notFound ? respond(req, '/404.html', notFound, 404) : new Response('Not Found', { status: 404 })
  }
}
