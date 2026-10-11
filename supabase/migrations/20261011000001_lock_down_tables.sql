-- ==============================================================================
-- HMPS TRPL Polmed - Tutup akses `select=*` di semua tabel
--
-- Supabase memberi anon & authenticated hak penuh ke setiap tabel di schema
-- public; yang menahan hanya RLS. Migration ini:
--   1. Mencabut semua hak anon (pengunjung tanpa login), kecuali tabel yang
--      memang publik: learning_paths (landing page) dan events.
--   2. Membuat tabel baru ke depan tidak otomatis terbuka untuk anon.
--   3. Menutup baris yang masih `using (true)` untuk publik:
--      - certificates: hanya pemilik & panitia; verifikasi publik lewat
--        RPC certificate_view(id).
--      - projects: proyek "accepted" tidak lagi terbaca anon (team_members,
--        score, feedback ikut terbuka).
-- ==============================================================================

-- 1. anon: tidak ada akses tabel kecuali yang memang publik.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
grant select on public.learning_paths, public.events to anon;

-- 2. Tabel/sequence baru tidak otomatis terbuka untuk anon.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;

-- 3a. Sertifikat
drop policy if exists "Certificates are publicly verifiable" on public.certificates;
create policy "Own certificates readable" on public.certificates
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin_or_committee());

-- 3b. Proyek
drop policy if exists "Anyone can view accepted projects" on public.projects;
create policy "Signed-in users can view accepted projects" on public.projects
  for select to authenticated
  using (status = 'accepted' or auth.uid() = leader_id or public.is_admin_or_committee());
