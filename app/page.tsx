'use client'

import React, { useEffect, useState } from 'react'
import * as stylex from '@stylexjs/stylex'
import { Navbar } from '@/components/Navbar'
import { Footer } from '@/components/Footer'
import { LandingPage } from '@/app/pages/LandingPage'
import { Login } from '@/app/pages/Login'
import { Home } from '@/app/pages/Home'
import { createClient } from '@/lib/supabase/client'
import type { Profile } from '@/lib/supabase/scheme'

const styles = stylex.create({
  pageRoot: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: '#070F2B',
    color: '#FFFFFF',
    fontFamily: 'inherit',
  },
  mainContent: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
  },
})

export default function AppMain() {
  const [currentPage, setCurrentPage] = useState<'landing' | 'login' | 'dashboard'>('landing')
  const [userProfile, setUserProfile] = useState<Profile | null>(null)

  useEffect(() => {
    const supabase = createClient()

    async function checkUser() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          const profile: Profile = {
            id: user.id,
            email: user.email || '',
            full_name: (user.user_metadata?.full_name as string) || 'Mahasiswa TRPL',
            nim: (user.user_metadata?.nim as string) || null,
            role: (user.app_metadata?.role as Profile['role']) || (user.user_metadata?.role as Profile['role']) || 'participant',
            major: (user.user_metadata?.major as string) || 'Teknologi Rekayasa Perangkat Lunak',
            institution: (user.user_metadata?.institution as string) || 'Politeknik Negeri Medan',
            phone: (user.user_metadata?.phone as string) || null,
            created_at: user.created_at,
            updated_at: new Date().toISOString(),
          }
          setUserProfile(profile)
        } else {
          setUserProfile(null)
        }
      } catch (err) {
        console.error('Error fetching user:', err)
      }
    }

    checkUser()

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        const u = session.user
        setUserProfile({
          id: u.id,
          email: u.email || '',
          full_name: (u.user_metadata?.full_name as string) || 'Mahasiswa TRPL',
          nim: (u.user_metadata?.nim as string) || null,
          role: (u.app_metadata?.role as Profile['role']) || (u.user_metadata?.role as Profile['role']) || 'participant',
          major: (u.user_metadata?.major as string) || 'Teknologi Rekayasa Perangkat Lunak',
          institution: (u.user_metadata?.institution as string) || 'Politeknik Negeri Medan',
          phone: (u.user_metadata?.phone as string) || null,
          created_at: u.created_at,
          updated_at: new Date().toISOString(),
        })
      } else {
        setUserProfile(null)
      }
    })

    return () => {
      authListener.subscription.unsubscribe()
    }
  }, [])

  async function handleSignOut() {
    const supabase = createClient()
    await supabase.auth.signOut()
    setUserProfile(null)
    setCurrentPage('landing')
  }

  return (
    <div {...stylex.props(styles.pageRoot)}>
      <Navbar
        user={userProfile}
        currentPage={currentPage}
        onNavigate={(page) => setCurrentPage(page)}
        onSignOut={handleSignOut}
      />

      <main {...stylex.props(styles.mainContent)}>
        {currentPage === 'landing' && (
          <LandingPage
            user={userProfile}
            onNavigate={(page) => setCurrentPage(page)}
          />
        )}

        {currentPage === 'login' && (
          <Login
            onSuccess={() => setCurrentPage('dashboard')}
            onCancel={() => setCurrentPage('landing')}
          />
        )}

        {currentPage === 'dashboard' && (
          userProfile ? (
            <Home user={userProfile} />
          ) : (
            <Login
              onSuccess={() => setCurrentPage('dashboard')}
              onCancel={() => setCurrentPage('landing')}
            />
          )
        )}
      </main>

      <Footer />
    </div>
  )
}
