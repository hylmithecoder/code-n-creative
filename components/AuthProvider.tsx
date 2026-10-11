'use client'

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import { realtime } from '@/lib/realtime/client'
import type { Profile } from '@/lib/supabase/scheme'

interface AuthContextValue {
  user: User | null
  profile: Profile | null
  loading: boolean
  isStaff: boolean
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

async function fetchProfile() {
  // Email/NIM/HP are column-protected on `profiles`; my_profile() returns the caller's full row.
  const { data } = await createClient().rpc('my_profile').maybeSingle()
  return (data as Profile | null) ?? null
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    realtime.start()
    const supabase = createClient()
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null
      setUser(nextUser)
      // Supabase calls inside this callback can deadlock the auth lock; defer them.
      setTimeout(async () => {
        setProfile(nextUser ? await fetchProfile() : null)
        setLoading(false)
      }, 0)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const refreshProfile = useCallback(async () => {
    if (user) setProfile(await fetchProfile())
  }, [user])

  const signOut = useCallback(async () => {
    await createClient().auth.signOut()
    setUser(null)
    setProfile(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      loading,
      isStaff: profile?.role === 'admin' || profile?.role === 'committee',
      refreshProfile,
      signOut,
    }),
    [user, profile, loading, refreshProfile, signOut]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

export function homePathFor(profile: Profile | null) {
  if (!profile) return '/masuk'
  if (profile.must_change_password) return '/ganti-password'
  return profile.role === 'participant' ? '/dashboard' : '/admin'
}
