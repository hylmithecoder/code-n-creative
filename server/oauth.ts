// OAuth 2.1 authorization server for the MCP endpoint (authorization code + PKCE,
// confidential clients with a client ID/secret created by an admin).
//
//   GET  /.well-known/oauth-protected-resource[/mcp]  → resource metadata (RFC 9728)
//   GET  /.well-known/oauth-authorization-server      → server metadata (RFC 8414)
//   GET  /oauth/authorize                             → validates, then the consent page /oauth/izin
//
// No configuration needed: URLs are derived from the request host (HTTPS only,
// except localhost), redirect URIs are pinned on first approval.
//   POST /oauth/token                                 → code / refresh token exchange
//
// The consent page approves through the WebSocket ops below, so the signed-in
// admin's Supabase session decides who the token acts for.

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import type { McpClientInfo, McpScope } from '@/lib/learning'
import { checked, tokenHash } from './learning'
import { OpError, type OpContext } from './realtime/ops'
import { createAdminClient } from './supabase-admin'

export const MCP_SCOPES: McpScope[] = ['content', 'progress', 'review']
const CODE_TTL = 5 * 60_000
const ACCESS_TTL = 60 * 60_000
const REFRESH_TTL = 30 * 86_400_000

const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '[::1]']

export interface McpEndpoint {
  origin: string
  resource: string
}

/**
 * Public origin of this server, taken from the request (Host / X-Forwarded-*).
 * Without X-Forwarded-Proto, a public Host reached from a loopback peer is
 * treated as HTTPS: that peer is a local tunnel/reverse proxy terminating TLS.
 * MCP_PUBLIC_URL is only an optional override. Returns null for plain HTTP on
 * a non-local host.
 */
export function isLoopback(address: string | undefined) {
  return !!address && (address === '::1' || /^(::ffff:)?127\./.test(address))
}

export function mcpEndpoint(req: Request, viaLocalProxy = false): McpEndpoint | null {
  const override = process.env.MCP_PUBLIC_URL
  let url: URL
  if (override) url = new URL(override)
  else {
    const first = (name: string) => req.headers.get(name)?.split(',')[0].trim() || null
    const reqUrl = new URL(req.url)
    const host = first('x-forwarded-host') ?? req.headers.get('host') ?? reqUrl.host
    try {
      const localHost = LOCAL_HOSTS.includes(new URL(`http://${host}`).hostname)
      const proto = first('x-forwarded-proto') ?? (viaLocalProxy && !localHost ? 'https' : reqUrl.protocol.slice(0, -1))
      url = new URL(`${proto}://${host}`)
    } catch {
      return null
    }
    if (url.username || url.password || url.pathname !== '/') return null
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL_HOSTS.includes(url.hostname))) return null
  return { origin: url.origin, resource: `${url.origin}/mcp` }
}

export const INSECURE_MESSAGE = 'MCP hanya dapat diakses lewat HTTPS.'

export function resourceMetadataUrl(endpoint: McpEndpoint) {
  return `${endpoint.origin}/.well-known/oauth-protected-resource/mcp`
}

const buckets = new Map<string, { count: number; until: number }>()
/** Fixed-window rate limit: 120 requests per minute per key. */
export function allow(key: string) {
  const now = Date.now()
  if (buckets.size > 2000) for (const [k, v] of buckets) if (v.until < now) buckets.delete(k)
  const bucket = buckets.get(key)
  if (!bucket && buckets.size >= 2000) return false
  if (!bucket || bucket.until < now) {
    buckets.set(key, { count: 1, until: now + 60000 })
    return true
  }
  return ++bucket.count <= 120
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, MCP-Protocol-Version',
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { ...CORS, 'Cache-Control': 'no-store', ...headers } })
}

const oauthError = (error: string, description: string, status = 400, headers: Record<string, string> = {}) =>
  json({ error, error_description: description }, status, headers)

const random = (prefix: string, bytes = 32) => `${prefix}${randomBytes(bytes).toString('hex')}`
const base64url = (input: string) => createHash('sha256').update(input).digest('base64url')

function sameSecret(secret: string, hash: string) {
  const a = Buffer.from(tokenHash(secret), 'hex')
  const b = Buffer.from(hash, 'hex')
  return a.length === b.length && timingSafeEqual(a, b)
}

const redirectResponse = (location: string) =>
  new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'no-store' } })

/** Handles OAuth/metadata routes; returns null for any other path. */
export async function handleOAuth(req: Request, url: URL, viaLocalProxy = false): Promise<Response | null> {
  const path = url.pathname
  const isMetadata = path.startsWith('/.well-known/oauth-') || path === '/.well-known/openid-configuration'
  if (!isMetadata && path !== '/oauth/authorize' && path !== '/oauth/token') return null
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })

  const endpoint = mcpEndpoint(req, viaLocalProxy)
  if (!endpoint) return new Response(INSECURE_MESSAGE, { status: 400 })

  if (path.startsWith('/.well-known/oauth-protected-resource')) {
    return json({
      resource: endpoint.resource,
      authorization_servers: [endpoint.origin],
      scopes_supported: MCP_SCOPES,
      bearer_methods_supported: ['header'],
      resource_name: 'TRPL Coding Camp',
    })
  }
  if (isMetadata) {
    return json({
      issuer: endpoint.origin,
      authorization_endpoint: `${endpoint.origin}/oauth/authorize`,
      token_endpoint: `${endpoint.origin}/oauth/token`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
      scopes_supported: MCP_SCOPES,
    })
  }
  if (path === '/oauth/authorize') return authorize(url, endpoint)
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } })
  return token(req)
}

// ---- authorization ----------------------------------------------------------
//
// Redirect URIs need no setup: a client without one gets the first URI an admin
// approves pinned to it (trust on first use). Every later request must use that
// exact URI. A leaked code is still useless without the client secret (+ PKCE).

const authorizeParams = z
  .object({
    response_type: z.string(),
    client_id: z.string().min(1).max(200),
    redirect_uri: z.string().min(1).max(2000),
    state: z.string().max(2000).optional(),
    scope: z.string().max(200).optional(),
    code_challenge: z.string().optional(),
    code_challenge_method: z.string().optional(),
    resource: z.string().max(2000).optional(),
  })
  .passthrough()

type AuthorizeParams = z.infer<typeof authorizeParams>

interface ClientRow {
  id: string
  client_id: string
  secret_hash: string
  name: string
  redirect_uris: string[]
  scopes: McpScope[]
  revoked_at: string | null
}

/** Error that can be reported back to the client's registered redirect URI. */
class RedirectableError extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message)
  }
}

function validRedirect(uri: string) {
  try {
    const url = new URL(uri)
    if (url.hash || url.username || url.password) return false
    return url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.includes(url.hostname))
  } catch {
    return false
  }
}

/**
 * Validates an authorization request. Throws OpError when it must not be
 * redirected (unknown client, unpinned/foreign redirect URI), RedirectableError
 * for protocol errors once the redirect URI is known to belong to the client.
 */
async function resolveAuthorize(raw: unknown) {
  const parsed = authorizeParams.safeParse(raw)
  if (!parsed.success) throw new OpError('Permintaan otorisasi tidak lengkap.')
  const p = parsed.data

  const client = checked<ClientRow | null>(
    await createAdminClient().from('mcp_oauth_clients').select('*').eq('client_id', p.client_id).is('revoked_at', null).maybeSingle()
  )
  if (!client) throw new OpError('Client ID tidak dikenal atau sudah dicabut.')
  if (!validRedirect(p.redirect_uri)) throw new OpError('Redirect URI harus https (atau http://localhost).')
  const pinned = client.redirect_uris.length > 0
  if (pinned && !client.redirect_uris.includes(p.redirect_uri)) {
    throw new OpError('Redirect URI berbeda dari yang sudah terkunci untuk client ini. Buat client baru bila perlu.')
  }

  const fail = (code: string, message: string) => (pinned ? new RedirectableError(code, message) : new OpError(message))
  if (p.response_type !== 'code') throw fail('unsupported_response_type', 'Hanya response_type=code yang didukung.')
  if (p.code_challenge !== undefined) {
    if (p.code_challenge_method !== 'S256') throw fail('invalid_request', 'PKCE harus memakai S256.')
    if (!/^[A-Za-z0-9_-]{43}$/.test(p.code_challenge)) throw fail('invalid_request', 'code_challenge tidak valid.')
  }
  const requested = (p.scope ?? '').split(' ').filter(Boolean)
  const unknown = requested.filter((s) => !client.scopes.includes(s as McpScope))
  if (unknown.length) throw fail('invalid_scope', `Scope tidak diizinkan: ${unknown.join(', ')}`)
  const scopes = requested.length ? [...new Set(requested as McpScope[])] : client.scopes

  return { client, scopes, params: p, pinned }
}

function redirectTo(p: AuthorizeParams, values: Record<string, string>) {
  const target = new URL(p.redirect_uri)
  for (const [k, v] of Object.entries(values)) target.searchParams.set(k, v)
  if (p.state !== undefined) target.searchParams.set('state', p.state)
  return target.toString()
}

async function authorize(url: URL, endpoint: McpEndpoint) {
  const params = Object.fromEntries(url.searchParams)
  try {
    await resolveAuthorize(params)
    // Tokens are only usable at this server's /mcp (RFC 8707).
    if (params.resource !== undefined && ![endpoint.resource, endpoint.origin, `${endpoint.origin}/`].includes(params.resource)) {
      throw new RedirectableError('invalid_target', 'Resource tidak dikenal.')
    }
  } catch (err) {
    if (err instanceof RedirectableError) {
      return redirectResponse(redirectTo(params as AuthorizeParams, { error: err.code, error_description: err.message }))
    }
    return new Response(err instanceof Error ? err.message : 'Permintaan tidak valid.', {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }
  return redirectResponse(`/oauth/izin?${url.searchParams}`)
}

function requireAdmin(ctx: OpContext) {
  if (!ctx.isAdmin) throw new OpError('Hanya admin yang dapat mengizinkan akses MCP.')
}

async function resolveForOp(ctx: OpContext, input: unknown) {
  requireAdmin(ctx)
  const { params } = z.object({ params: z.record(z.string(), z.string()) }).parse(input)
  try {
    return { ok: true as const, ...(await resolveAuthorize(params)) }
  } catch (err) {
    if (err instanceof RedirectableError) return { ok: false as const, error: err, params: params as AuthorizeParams }
    throw err
  }
}

export async function describeAuthorization(ctx: OpContext, input: unknown) {
  const r = await resolveForOp(ctx, input)
  if (!r.ok) throw new OpError(r.error.message)
  return { clientName: r.client.name, scopes: r.scopes, redirectUri: r.params.redirect_uri, pinned: r.pinned }
}

export async function approveAuthorization(ctx: OpContext, input: unknown) {
  const r = await resolveForOp(ctx, input)
  if (!r.ok) throw new OpError(r.error.message)
  const db = createAdminClient()
  if (!r.pinned) {
    // Pin atomically: only succeeds while the client still has no redirect URI.
    const pinned = checked<{ id: string } | null>(
      await db
        .from('mcp_oauth_clients')
        .update({ redirect_uris: [r.params.redirect_uri] })
        .eq('id', r.client.id)
        .eq('redirect_uris', '{}')
        .select('id')
        .maybeSingle()
    )
    if (!pinned) throw new OpError('Client ini baru saja dikunci ke redirect URI lain. Muat ulang halaman.')
  }
  const code = random('mcpac_')
  checked(
    await db.from('mcp_oauth_codes').insert({
      code_hash: tokenHash(code),
      client_id: r.client.id,
      user_id: ctx.userId,
      redirect_uri: r.params.redirect_uri,
      code_challenge: r.params.code_challenge ?? null,
      scopes: r.scopes,
      expires_at: new Date(Date.now() + CODE_TTL).toISOString(),
    })
  )
  return { redirect: redirectTo(r.params, { code }) }
}

export async function denyAuthorization(ctx: OpContext, input: unknown) {
  const r = await resolveForOp(ctx, input)
  return {
    redirect: r.ok
      ? redirectTo(r.params, { error: 'access_denied', error_description: 'Admin menolak akses.' })
      : redirectTo(r.params, { error: r.error.code, error_description: r.error.message }),
  }
}

// ---- token endpoint ---------------------------------------------------------

async function token(req: Request) {
  if (!req.headers.get('content-type')?.includes('application/x-www-form-urlencoded')) {
    return oauthError('invalid_request', 'Gunakan application/x-www-form-urlencoded.')
  }
  const body = new URLSearchParams(await req.text())

  let clientId = body.get('client_id')
  let secret = body.get('client_secret')
  const basic = req.headers.get('authorization')?.match(/^Basic (.+)$/i)?.[1]
  if (basic) {
    const decoded = Buffer.from(basic, 'base64').toString('utf8')
    const colon = decoded.indexOf(':')
    if (colon > 0) {
      try {
        clientId = decodeURIComponent(decoded.slice(0, colon).replace(/\+/g, ' '))
        secret = decodeURIComponent(decoded.slice(colon + 1).replace(/\+/g, ' '))
      } catch {
        clientId = secret = null
      }
    }
  }
  const unauthorized = () =>
    oauthError('invalid_client', 'Client ID atau rahasia klien salah.', 401, { 'WWW-Authenticate': 'Basic realm="mcp"' })
  if (!clientId || !secret || clientId.length > 200) return unauthorized()
  if (!allow(`oauth:${clientId}`)) return oauthError('slow_down', 'Terlalu banyak request.', 429, { 'Retry-After': '60' })

  const db = createAdminClient()
  const { data: client, error } = await db
    .from('mcp_oauth_clients')
    .select('*')
    .eq('client_id', clientId)
    .is('revoked_at', null)
    .maybeSingle<ClientRow>()
  if (error) return oauthError('server_error', 'MCP belum siap.', 503)
  if (!client || !sameSecret(secret, client.secret_hash)) return unauthorized()

  const grant = body.get('grant_type')
  try {
    if (grant === 'authorization_code') {
      const code = body.get('code') ?? ''
      const row = checked<{
        client_id: string
        user_id: string
        redirect_uri: string
        code_challenge: string | null
        scopes: McpScope[]
        expires_at: string
      } | null>(
        await db
          .from('mcp_oauth_codes')
          .update({ used_at: new Date().toISOString() })
          .eq('code_hash', tokenHash(code))
          .is('used_at', null)
          .select('*')
          .maybeSingle()
      )
      if (!row || row.client_id !== client.id || Date.parse(row.expires_at) <= Date.now()) {
        return oauthError('invalid_grant', 'Kode otorisasi tidak valid atau kedaluwarsa.')
      }
      if (body.get('redirect_uri') !== row.redirect_uri) return oauthError('invalid_grant', 'redirect_uri tidak cocok.')
      const verifier = body.get('code_verifier')
      if (row.code_challenge ? !verifier || base64url(verifier) !== row.code_challenge : verifier) {
        return oauthError('invalid_grant', 'Verifikasi PKCE gagal.')
      }
      return issue(db, client, row.user_id, row.scopes)
    }

    if (grant === 'refresh_token') {
      const old = checked<{ user_id: string; scopes: McpScope[]; refresh_expires_at: string | null } | null>(
        await db
          .from('mcp_tokens')
          .update({ revoked_at: new Date().toISOString() })
          .eq('refresh_hash', tokenHash(body.get('refresh_token') ?? ''))
          .eq('client_id', client.id)
          .is('revoked_at', null)
          .select('user_id,scopes,refresh_expires_at')
          .maybeSingle()
      )
      if (!old || !old.refresh_expires_at || Date.parse(old.refresh_expires_at) <= Date.now()) {
        return oauthError('invalid_grant', 'Refresh token tidak valid atau kedaluwarsa.')
      }
      const requested = (body.get('scope') ?? '').split(' ').filter(Boolean) as McpScope[]
      if (requested.some((s) => !old.scopes.includes(s))) return oauthError('invalid_scope', 'Scope melebihi izin awal.')
      return issue(db, client, old.user_id, requested.length ? requested : old.scopes)
    }
  } catch {
    return oauthError('server_error', 'Gagal memproses token.', 500)
  }
  return oauthError('unsupported_grant_type', 'grant_type tidak didukung.')
}

async function issue(db: ReturnType<typeof createAdminClient>, client: ClientRow, userId: string, scopes: McpScope[]) {
  const { data: owner } = await db.from('profiles').select('role').eq('id', userId).maybeSingle()
  if (owner?.role !== 'admin') return oauthError('invalid_grant', 'Akun yang mengizinkan bukan admin lagi.')
  // Scopes can only shrink if the admin narrowed the client after approval.
  const granted = scopes.filter((s) => client.scopes.includes(s))
  if (!granted.length) return oauthError('invalid_scope', 'Client tidak lagi memiliki scope ini.')

  const access = random('mcpat_')
  const refresh = random('mcprt_')
  const now = Date.now()
  checked(
    await db.from('mcp_tokens').insert({
      user_id: userId,
      client_id: client.id,
      name: client.name,
      scopes: granted,
      token_hash: tokenHash(access),
      expires_at: new Date(now + ACCESS_TTL).toISOString(),
      refresh_hash: tokenHash(refresh),
      refresh_expires_at: new Date(now + REFRESH_TTL).toISOString(),
    })
  )
  return json({
    access_token: access,
    token_type: 'Bearer',
    expires_in: ACCESS_TTL / 1000,
    refresh_token: refresh,
    scope: granted.join(' '),
  })
}

// ---- client management (admin page) -----------------------------------------

export async function listClients(ctx: OpContext) {
  requireAdmin(ctx)
  return checked<McpClientInfo[]>(
    await createAdminClient()
      .from('mcp_oauth_clients')
      .select('id,client_id,name,redirect_uris,scopes,created_at,revoked_at')
      .order('created_at', { ascending: false })
  )
}

export async function createClient(ctx: OpContext, input: unknown) {
  requireAdmin(ctx)
  const a = z
    .object({
      name: z.string().trim().min(1).max(100),
      redirectUris: z.array(z.string().trim().max(2000)).max(10).default([]),
      scopes: z.array(z.enum(['content', 'progress', 'review'])).min(1).max(3),
    })
    .strict()
    .parse(input)
  const invalid = a.redirectUris.find((u) => !validRedirect(u))
  if (invalid) throw new OpError(`Redirect URI harus https (atau http://localhost): ${invalid}`)

  const clientId = random('mcp_client_', 12)
  const clientSecret = random('mcp_secret_')
  checked(
    await createAdminClient()
      .from('mcp_oauth_clients')
      .insert({
        client_id: clientId,
        secret_hash: tokenHash(clientSecret),
        name: a.name,
        redirect_uris: [...new Set(a.redirectUris)],
        scopes: [...new Set(a.scopes)],
        created_by: ctx.userId,
      })
  )
  return { clientId, clientSecret }
}

export async function revokeClient(ctx: OpContext, input: unknown) {
  requireAdmin(ctx)
  const { id } = z.object({ id: z.string().uuid() }).strict().parse(input)
  const db = createAdminClient()
  const now = new Date().toISOString()
  checked(await db.from('mcp_oauth_clients').update({ revoked_at: now }).eq('id', id).select('id').single())
  checked(await db.from('mcp_tokens').update({ revoked_at: now }).eq('client_id', id).is('revoked_at', null))
  return null
}
