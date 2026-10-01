'use client'

import React, { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/components/AuthProvider'
import { LoadingState } from '@/components/States'
import type { Profile } from '@/lib/supabase/scheme'

interface RequireAuthProps {
  staffOnly?: boolean
  children: (profile: Profile) => React.ReactNode
}

// UI guard only; the real access control is RLS in the database.
export function RequireAuth({ staffOnly = false, children }: RequireAuthProps) {
  const { profile, loading, isStaff } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  const redirect = loading
    ? null
    : !profile
      ? `/masuk?next=${encodeURIComponent(pathname + (typeof window === 'undefined' ? '' : window.location.search))}`
      : profile.must_change_password && pathname !== '/ganti-password'
        ? '/ganti-password'
        : staffOnly && !isStaff
          ? '/dashboard'
          : null

  useEffect(() => {
    if (redirect) router.replace(redirect)
  }, [redirect, router])

  if (loading || redirect || !profile) return <LoadingState />
  return <>{children(profile)}</>
}
