-- ==============================================================================
-- HMPS TRPL Polmed - Seed Finalization (jalankan di Supabase SQL Editor)
--
-- `bun run seed` tanpa SUPABASE_SERVICE_ROLE_KEY hanya bisa melakukan signUp biasa:
--   - email akun belum terkonfirmasi  -> login gagal "Email not confirmed"
--   - role admin tidak bisa di-set dari client (hanya lewat app_metadata)
--   - insert ke `events` diblokir RLS untuk anon
-- Script ini menyelesaikan ketiganya. Aman dijalankan berulang kali.
-- Sesuaikan email jika SEED_ADMIN_EMAIL / SEED_USER_EMAIL di .env diubah.
-- ==============================================================================

-- 1. Konfirmasi email akun seed
update auth.users
set email_confirmed_at = coalesce(email_confirmed_at, now())
where email in ('leader.trpl@polmed.ac.id', 'peserta.trpl@polmed.ac.id');

-- 2. Jadikan akun ketua sebagai admin (app_metadata dibaca oleh trigger & client)
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
where email = 'leader.trpl@polmed.ac.id';

update public.profiles
set role = 'admin', updated_at = now()
where email = 'leader.trpl@polmed.ac.id';

-- 3. Event seminar default
insert into public.events (
  title, slug, description, event_type, event_date, location, max_participants, is_published, created_by
)
select
  'Seminar Nasional & Project Showcase TRPL Polmed 2026',
  'seminar-nasional-trpl-polmed-2026',
  'Ajang pameran dan seminar karya mahasiswa Rekayasa Perangkat Lunak Politeknik Negeri Medan bersama industri dan praktisi teknologi.',
  'seminar',
  '2026-10-15 09:00:00+07',
  'Aula Gedung Direktorat Lt. 5, Politeknik Negeri Medan',
  250,
  true,
  (select id from public.profiles where email = 'leader.trpl@polmed.ac.id')
on conflict (slug) do nothing;
