-- ==============================================================================
-- HMPS TRPL Polmed - profiles: token user hanya bisa membaca barisnya sendiri
--
-- Sebelumnya user yang login bisa `GET /rest/v1/profiles?select=id,full_name`
-- dan mendapat daftar semua user. Sekarang Data API hanya mengembalikan baris
-- milik pemanggil, apa pun filternya (`select=*`, `id=eq.<orang lain>`, dst.).
--
-- Profil orang lain (anggota tim, pengirim chat, calon anggota, daftar peserta
-- untuk panitia) dibaca oleh server Bun lewat service role setelah handler
-- memeriksa izinnya — lihat server/realtime/ops.ts.
-- ==============================================================================

drop policy if exists "Signed-in users can view profiles" on public.profiles;
create policy "Users read own profile"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

-- Panitia tidak lagi membaca/mengubah profil orang lain lewat token mereka;
-- semua operasi panitia atas profil berjalan di server dengan service role.
drop policy if exists "Admins can manage all profiles" on public.profiles;
