import { afterAll, beforeAll, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { handleOAuth, approveAuthorization, denyAuthorization, describeAuthorization, isLoopback, mcpEndpoint } from '../server/oauth'
import { tokenHash } from '../server/learning'
import type { OpContext } from '../server/realtime/ops'

// OAuth flow against an in-memory PostgREST-shaped fixture.
type Row = Record<string, unknown>
const db: Record<string, Row[]> = { mcp_oauth_clients: [], mcp_oauth_codes: [], mcp_tokens: [] }
const secret = `mcp_secret_${'b'.repeat(64)}`
const client = { id: crypto.randomUUID(), client_id: 'mcp_client_test', secret_hash: tokenHash(secret), name: 'Gemini', redirect_uris: ['https://client.example/cb'], scopes: ['content', 'review'], revoked_at: null }
const adminId = crypto.randomUUID()
const verifier = 'v'.repeat(64)
const challenge = createHash('sha256').update(verifier).digest('base64url')
const original = { url: process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY, mcp: process.env.MCP_PUBLIC_URL }
let fixture: ReturnType<typeof Bun.serve>

function matches(row: Row, params: URLSearchParams) {
  for (const [key, value] of params) {
    if (key === 'select' || key === 'order') continue
    const actual = Array.isArray(row[key]) ? `{${(row[key] as unknown[]).join(',')}}` : String(row[key])
    if (value === 'is.null' ? row[key] != null : value.startsWith('eq.') && actual !== value.slice(3)) return false
  }
  return true
}

beforeAll(() => {
  db.mcp_oauth_clients.push(client)
  fixture = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(req) {
    const url = new URL(req.url)
    const table = url.pathname.split('/').pop()!
    const single = req.headers.get('accept')?.includes('vnd.pgrst.object')
    const reply = (rows: Row[]) => Response.json(single ? rows[0] ?? null : rows)
    if (table === 'profiles') return reply([{ role: 'admin' }])
    const rows = db[table]
    if (!rows) return Response.json({ message: 'Unexpected fixture query' }, { status: 400 })
    if (req.method === 'POST') { const row = await req.json() as Row; rows.push(row); return reply([row]) }
    const hit = rows.filter((r) => matches(r, url.searchParams))
    if (req.method === 'PATCH') { const patch = await req.json() as Row; hit.forEach((r) => Object.assign(r, patch)) }
    return reply(hit)
  } })
  process.env.NEXT_PUBLIC_SUPABASE_URL = fixture.url.origin
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-fixture-only'
  process.env.MCP_PUBLIC_URL = 'https://camp.example/mcp'
})
afterAll(async () => {
  await fixture?.stop(true)
  for (const [key, value] of Object.entries({ NEXT_PUBLIC_SUPABASE_URL: original.url, SUPABASE_SERVICE_ROLE_KEY: original.key, MCP_PUBLIC_URL: original.mcp })) if (value === undefined) delete process.env[key]; else process.env[key] = value
})

const ctx = { userId: adminId, isAdmin: true, isStaff: true } as OpContext
const call = (path: string, init?: RequestInit) => handleOAuth(new Request(`https://camp.example${path}`, init), new URL(`https://camp.example${path}`)) as Promise<Response>
const params = (extra: Record<string, string> = {}) => ({ response_type: 'code', client_id: client.client_id, redirect_uri: client.redirect_uris[0], state: 'xyz', code_challenge: challenge, code_challenge_method: 'S256', ...extra })
const tokenRequest = (body: Record<string, string>, auth = `${client.client_id}:${secret}`) => call('/oauth/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${btoa(auth)}` },
  body: new URLSearchParams(body),
})
async function newCode(extra: Record<string, string> = {}) {
  const { redirect } = await approveAuthorization(ctx, { params: params(extra) })
  const url = new URL(redirect)
  expect(url.origin + url.pathname).toBe('https://client.example/cb')
  expect(url.searchParams.get('state')).toBe('xyz')
  return url.searchParams.get('code')!
}

test('metadata points clients at this authorization server', async () => {
  const resource = await (await call('/.well-known/oauth-protected-resource/mcp')).json()
  expect(resource).toMatchObject({ resource: 'https://camp.example/mcp', authorization_servers: ['https://camp.example'] })
  const server = await (await call('/.well-known/oauth-authorization-server')).json()
  expect(server).toMatchObject({ issuer: 'https://camp.example', token_endpoint: 'https://camp.example/oauth/token', code_challenge_methods_supported: ['S256'] })
  expect(await call('/somewhere-else')).toBeNull()
})

test('authorize validates client and redirect before showing consent', async () => {
  expect((await call(`/oauth/authorize?${new URLSearchParams(params({ redirect_uri: 'https://evil.example/cb' }))}`)).status).toBe(400)
  expect((await call(`/oauth/authorize?${new URLSearchParams(params({ client_id: 'nope' }))}`)).status).toBe(400)
  const plain = await call(`/oauth/authorize?${new URLSearchParams(params({ code_challenge_method: 'plain' }))}`)
  expect(plain.headers.get('location')).toStartWith('https://client.example/cb?error=invalid_request')
  const scope = await call(`/oauth/authorize?${new URLSearchParams(params({ scope: 'progress' }))}`)
  expect(scope.headers.get('location')).toContain('error=invalid_scope')
  const ok = await call(`/oauth/authorize?${new URLSearchParams(params())}`)
  expect(ok.status).toBe(302)
  expect(ok.headers.get('location')).toStartWith('/oauth/izin?')
  expect(new URL((await denyAuthorization(ctx, { params: params() })).redirect).searchParams.get('error')).toBe('access_denied')
  await expect(approveAuthorization({ ...ctx, isAdmin: false }, { params: params() })).rejects.toThrow()
})

test('code exchange needs the client secret, PKCE verifier and is single-use', async () => {
  const code = await newCode()
  expect((await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: client.redirect_uris[0], code_verifier: verifier }, `${client.client_id}:wrong`)).status).toBe(401)
  const bad = await newCode()
  expect((await (await tokenRequest({ grant_type: 'authorization_code', code: bad, redirect_uri: client.redirect_uris[0], code_verifier: 'x'.repeat(64) })).json()).error).toBe('invalid_grant')

  const res = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: client.redirect_uris[0], code_verifier: verifier })
  const body = await res.json()
  expect(res.status).toBe(200)
  expect(body).toMatchObject({ token_type: 'Bearer', expires_in: 3600, scope: 'content review' })
  expect(body.access_token).toMatch(/^mcpat_[a-f0-9]{64}$/)
  const stored = db.mcp_tokens.find((t) => t.token_hash === tokenHash(body.access_token))!
  expect(stored).toMatchObject({ user_id: adminId, client_id: client.id })

  expect((await (await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: client.redirect_uris[0], code_verifier: verifier })).json()).error).toBe('invalid_grant')

  const refreshed = await (await tokenRequest({ grant_type: 'refresh_token', refresh_token: body.refresh_token })).json()
  expect(refreshed.access_token).toMatch(/^mcpat_/)
  expect(stored.revoked_at).toBeTruthy()
  expect((await (await tokenRequest({ grant_type: 'refresh_token', refresh_token: body.refresh_token })).json()).error).toBe('invalid_grant')
})

test('client secret can also be sent in the form body', async () => {
  const code = await newCode()
  const res = await call('/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: client.redirect_uris[0], code_verifier: verifier, client_id: client.client_id, client_secret: secret }),
  })
  expect(res.status).toBe(200)
})

test('without configuration the origin comes from the proxy headers and must be HTTPS', async () => {
  const saved = process.env.MCP_PUBLIC_URL
  delete process.env.MCP_PUBLIC_URL
  try {
    const at = (headers: Record<string, string>) => mcpEndpoint(new Request('http://127.0.0.1:3000/mcp', { headers }))
    expect(at({ host: 'camp.example', 'x-forwarded-proto': 'https' })).toEqual({ origin: 'https://camp.example', resource: 'https://camp.example/mcp' })
    expect(at({ host: '127.0.0.1:3000', 'x-forwarded-host': 'other.example', 'x-forwarded-proto': 'https, http' })?.origin).toBe('https://other.example')
    expect(at({ host: 'camp.example' })).toBeNull()
    expect(at({ host: 'localhost:3000' })?.origin).toBe('http://localhost:3000')
    expect(at({ host: 'evil.example/path', 'x-forwarded-proto': 'https' })).toBeNull()
    // Tunnel without X-Forwarded-Proto (loopback peer): public host → https, localhost stays http.
    const tunnel = (host: string) => mcpEndpoint(new Request('http://127.0.0.1:3000/mcp', { headers: { host } }), true)
    expect(tunnel('camp.example')?.origin).toBe('https://camp.example')
    expect(tunnel('localhost:3000')?.origin).toBe('http://localhost:3000')
    expect(isLoopback('127.0.0.1')).toBe(true); expect(isLoopback('::ffff:127.0.0.1')).toBe(true); expect(isLoopback('::1')).toBe(true)
    expect(isLoopback('203.0.113.5')).toBe(false); expect(isLoopback(undefined)).toBe(false)
  } finally {
    process.env.MCP_PUBLIC_URL = saved
  }
})

test('a client without redirect URI pins the first one an admin approves', async () => {
  const fresh = { ...client, id: crypto.randomUUID(), client_id: 'mcp_client_fresh', redirect_uris: [] as string[] }
  db.mcp_oauth_clients.push(fresh)
  const first = params({ client_id: fresh.client_id, redirect_uri: 'https://gemini.example/cb' })
  // Unpinned: errors are never redirected anywhere.
  expect((await call(`/oauth/authorize?${new URLSearchParams({ ...first, code_challenge_method: 'plain' })}`)).status).toBe(400)
  expect((await call(`/oauth/authorize?${new URLSearchParams({ ...first, redirect_uri: 'http://gemini.example/cb' })}`)).status).toBe(400)
  expect((await describeAuthorization(ctx, { params: first })).pinned).toBe(false)

  const { redirect } = await approveAuthorization(ctx, { params: first })
  expect(redirect).toStartWith('https://gemini.example/cb?code=')
  expect(fresh.redirect_uris).toEqual(['https://gemini.example/cb'])
  expect((await describeAuthorization(ctx, { params: first })).pinned).toBe(true)

  const other = { ...first, redirect_uri: 'https://attacker.example/cb' }
  await expect(approveAuthorization(ctx, { params: other })).rejects.toThrow('terkunci')
  expect((await call(`/oauth/authorize?${new URLSearchParams(other)}`)).status).toBe(400)
})
