import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export interface AuthSession {
  userId: string
  isStaff: boolean
  isAdmin: boolean
  /** Supabase client acting as this user, so Row Level Security applies. */
  supabase: SupabaseClient
}

function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Missing Supabase environment variables')
  return { url, key }
}

/** Verifies a Supabase access token and loads the caller's role. */
export async function authenticateToken(token: string): Promise<AuthSession> {
  const { url, key } = supabaseEnv()
  // Stateless client: the browser keeps refreshing its own token and re-sends it.
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data.user) throw new Error(error?.message ?? 'Sesi tidak valid.')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle()
  return {
    userId: data.user.id,
    isStaff: profile?.role === 'admin' || profile?.role === 'committee',
    isAdmin: profile?.role === 'admin',
    supabase,
  }
}

/** Reads `Authorization: Bearer <token>` from a request, or returns null. */
export async function authenticateRequest(req: Request): Promise<AuthSession | null> {
  const header = req.headers.get('authorization')
  if (!header?.startsWith('Bearer ')) return null
  try {
    return await authenticateToken(header.slice(7))
  } catch {
    return null
  }
}
