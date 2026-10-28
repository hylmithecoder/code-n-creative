import { createBrowserClient } from '@supabase/ssr'
import { getPublicEnv } from '@/lib/public-env'

export function createClient() {
  const supabaseUrl =
    getPublicEnv('NEXT_PUBLIC_SUPABASE_URL') ||
    process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey =
    getPublicEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') ||
    getPublicEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY') ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Missing Supabase environment variables')
  }

  return createBrowserClient(supabaseUrl, supabaseKey)
}
