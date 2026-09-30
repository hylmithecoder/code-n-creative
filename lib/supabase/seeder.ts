// ==============================================================================
// HMPS TRPL Polmed - Database Seeder Script
// Himpunan Mahasiswa Program Studi Teknologi Rekayasa Perangkat Lunak
// Politeknik Negeri Medan
// ==============================================================================

import { createClient } from '@supabase/supabase-js'

async function runSeeder() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseKey) {
    console.error('❌ Error: Supabase URL or Key not found in environment variables.')
    process.exit(1)
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })

  // Read credentials from .env
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'leader@hmps-trpl-polmed.id'
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'PolmedTRPL2026!'
  const adminName = process.env.SEED_ADMIN_NAME || 'Ketua HMPS TRPL Polmed'
  const adminNim = process.env.SEED_ADMIN_NIM || '2205181001'

  const userEmail = process.env.SEED_USER_EMAIL || 'peserta@hmps-trpl-polmed.id'
  const userPassword = process.env.SEED_USER_PASSWORD || 'MahasiswaTRPL2026!'
  const userName = process.env.SEED_USER_NAME || 'Mahasiswa TRPL'
  const userNim = process.env.SEED_USER_NIM || '2205181050'

  console.log('🚀 Starting HMPS TRPL Polmed Database Seeder...\n')
  console.log(`Target URL: ${supabaseUrl}`)
  console.log(`Admin Email: ${adminEmail}`)
  console.log(`User Email: ${userEmail}`)
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.log('🔑 Using SUPABASE_SERVICE_ROLE_KEY (Admin privileges enabled)\n')
  } else {
    console.log('ℹ️  No SUPABASE_SERVICE_ROLE_KEY found in .env; using standard signUp.\n')
  }

  // 1. Seed Admin User
  console.log('👤 [1/4] Seeding Admin Account...')
  let adminUserId: string | null = null
  try {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const { data, error } = await supabase.auth.admin.createUser({
        email: adminEmail,
        password: adminPassword,
        email_confirm: true,
        user_metadata: {
          full_name: adminName,
          nim: adminNim,
          major: 'Teknologi Rekayasa Perangkat Lunak',
          institution: 'Politeknik Negeri Medan',
        },
        app_metadata: {
          role: 'admin',
        },
      })
      if (error) {
        if (error.message.includes('already exists') || error.message.includes('already registered')) {
          console.log(`ℹ️  Admin account (${adminEmail}) already exists.`)
        } else {
          console.warn(`⚠️  Admin creation warning: ${error.message}`)
        }
      } else if (data.user) {
        adminUserId = data.user.id
        console.log(`✅ Admin account created & confirmed (ID: ${adminUserId})`)
      }
    } else {
      const { data: adminSignUp, error: adminError } = await supabase.auth.signUp({
        email: adminEmail,
        password: adminPassword,
        options: {
          data: {
            full_name: adminName,
            nim: adminNim,
            role: 'admin',
            major: 'Teknologi Rekayasa Perangkat Lunak',
            institution: 'Politeknik Negeri Medan',
          },
        },
      })

      if (adminError) {
        if (adminError.message.includes('already registered')) {
          console.log(`ℹ️  Admin account (${adminEmail}) already exists.`)
        } else {
          console.warn(`⚠️  Admin signup warning: ${adminError.message}`)
        }
      } else if (adminSignUp.user) {
        adminUserId = adminSignUp.user.id
        console.log(`✅ Admin account registered with ID: ${adminUserId}`)
      }
    }
  } catch (err) {
    console.error('❌ Failed seeding admin user:', err)
  }

  // 2. Seed Participant User
  console.log('\n👤 [2/4] Seeding Participant Account...')
  let participantUserId: string | null = null
  try {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const { data, error } = await supabase.auth.admin.createUser({
        email: userEmail,
        password: userPassword,
        email_confirm: true,
        user_metadata: {
          full_name: userName,
          nim: userNim,
          major: 'Teknologi Rekayasa Perangkat Lunak',
          institution: 'Politeknik Negeri Medan',
        },
        app_metadata: {
          role: 'participant',
        },
      })
      if (error) {
        if (error.message.includes('already exists') || error.message.includes('already registered')) {
          console.log(`ℹ️  Participant account (${userEmail}) already exists.`)
        } else {
          console.warn(`⚠️  Participant creation warning: ${error.message}`)
        }
      } else if (data.user) {
        participantUserId = data.user.id
        console.log(`✅ Participant account created & confirmed (ID: ${participantUserId})`)
      }
    } else {
      const { data: userSignUp, error: userError } = await supabase.auth.signUp({
        email: userEmail,
        password: userPassword,
        options: {
          data: {
            full_name: userName,
            nim: userNim,
            role: 'participant',
            major: 'Teknologi Rekayasa Perangkat Lunak',
            institution: 'Politeknik Negeri Medan',
          },
        },
      })

      if (userError) {
        if (userError.message.includes('already registered')) {
          console.log(`ℹ️  Participant account (${userEmail}) already exists.`)
        } else {
          console.warn(`⚠️  Participant signup warning: ${userError.message}`)
        }
      } else if (userSignUp.user) {
        participantUserId = userSignUp.user.id
        console.log(`✅ Participant account registered with ID: ${participantUserId}`)
      }
    }
  } catch (err) {
    console.error('❌ Failed seeding participant user:', err)
  }

  // 3. Seed Default Seminar Event (if table exists)
  console.log('\n📅 [3/4] Checking & Seeding Default Seminar Event...')
  const eventSlug = 'seminar-nasional-trpl-polmed-2026'
  const { data: existingEvent, error: eventCheckError } = await supabase
    .from('events')
    .select('id, title')
    .eq('slug', eventSlug)
    .maybeSingle()

  if (eventCheckError) {
    console.log(
      'ℹ️  Note: `events` table not accessible or not created yet in Supabase.'
    )
    console.log(
      '👉 Tip: Make sure to execute `supabase/migrations/20260929000000_hmps_trpl_initial_schema.sql` in your Supabase SQL Editor!'
    )
  } else if (existingEvent) {
    console.log(`ℹ️  Default event "${existingEvent.title}" already exists.`)
  } else {
    const { data: newEvent, error: createEventError } = await supabase
      .from('events')
      .insert({
        title: 'Seminar Nasional & Project Showcase TRPL Polmed 2026',
        slug: eventSlug,
        description:
          'Ajang pameran dan seminar karya mahasiswa Rekayasa Perangkat Lunak Politeknik Negeri Medan bersama industri dan praktisi teknologi.',
        event_type: 'seminar',
        event_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(), // 14 days from now
        location: 'Aula Gedung Direktorat Lt. 5, Politeknik Negeri Medan',
        max_participants: 250,
        is_published: true,
      })
      .select('id, title')
      .single()

    if (createEventError) {
      console.warn(`⚠️  Could not insert event: ${createEventError.message}`)
      if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
        console.log(
          '👉 Tip: Without SUPABASE_SERVICE_ROLE_KEY, run `supabase/seed.sql` in the Supabase SQL Editor to confirm emails, grant admin role, and insert the event.'
        )
      }
    } else {
      console.log(`✅ Seeded event: "${newEvent.title}"`)
    }
  }

  console.log('\n🎉 [4/4] Seed process completed!')
}

runSeeder().catch((err) => {
  console.error('Fatal seed error:', err)
  process.exit(1)
})
