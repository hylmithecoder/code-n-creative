-- ==============================================================================
-- HMPS TRPL Polmed - Lindungi data pribadi di profiles
--
-- Sebelumnya policy "Public profiles are viewable by everyone" (using true)
-- membuat siapa pun yang memegang publishable key bisa memanggil
-- `GET /rest/v1/profiles?select=*` dan mengambil email, NIM, dan nomor HP
-- semua user. NIM juga kata sandi awal peserta, jadi ini sama dengan
-- membocorkan kredensial.
--
-- Sekarang:
--   * anon tidak bisa membaca profiles sama sekali;
--   * authenticated hanya bisa membaca kolom publik (nama, avatar, dst.);
--   * data pribadi milik sendiri lewat RPC `my_profile()`;
--   * panitia membaca data pribadi lewat server (service role);
--   * halaman verifikasi sertifikat lewat RPC `certificate_view()`.
-- ==============================================================================

drop policy if exists "Public profiles are viewable by everyone" on public.profiles;
create policy "Signed-in users can view profiles"
  on public.profiles for select
  to authenticated
  using (true);

-- RLS hanya menyaring baris; kolom sensitif disembunyikan lewat privilege kolom.
revoke select on public.profiles from anon, authenticated;
grant select (id, full_name, role, major, institution, avatar_url, github_url, created_at, updated_at)
  on public.profiles to authenticated;

create or replace function public.my_profile()
returns setof public.profiles as $$
  select * from public.profiles where id = auth.uid();
$$ language sql security definer set search_path = public stable;

revoke execute on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated;

-- Sertifikat memang bisa diverifikasi publik (termasuk NIM pemiliknya),
-- tapi hanya untuk ID sertifikat yang diketahui, bukan daftar semua user.
create or replace function public.certificate_view(p_id uuid)
returns jsonb as $$
  select to_jsonb(c)
    || jsonb_build_object(
      'profile', (select jsonb_build_object('full_name', p.full_name, 'nim', p.nim, 'institution', p.institution)
                  from public.profiles p where p.id = c.user_id),
      'path', (select jsonb_build_object('title', l.title) from public.learning_paths l where l.id = c.path_id)
    )
  from public.certificates c
  where c.id = p_id;
$$ language sql security definer set search_path = public stable;

grant execute on function public.certificate_view(uuid) to anon, authenticated;
