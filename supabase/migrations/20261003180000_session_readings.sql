-- Bacaan pra-pertemuan: materi yang terbuka otomatis N hari sebelum sesi
-- (default H-3). Disimpan terpisah dari camp_sessions karena jadwal bisa dibaca
-- semua peserta, sedangkan isi bacaan harus tertutup sampai waktunya.

create table public.session_readings (
  session_id uuid primary key references public.camp_sessions(id) on delete cascade,
  content text not null default '' check (length(content) <= 50000),
  open_days int not null default 3 check (open_days between 0 and 30),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.session_readings enable row level security;
revoke all on public.session_readings from anon, authenticated;
grant select, insert, update, delete on public.session_readings to authenticated;
grant all on public.session_readings to service_role;

create policy "Readings readable once open" on public.session_readings
  for select to authenticated using (
    public.is_admin_or_committee()
    or exists (
      select 1 from public.camp_sessions s
      where s.id = session_id
        and not s.archived
        and now() >= s.starts_at - make_interval(days => open_days)
        and (s.path_id is null or exists (
          select 1 from public.path_enrollments pe
          where pe.path_id = s.path_id and pe.user_id = (select auth.uid())
        ))
    )
  );
create policy "Committee manages readings" on public.session_readings
  for all to authenticated
  using (public.is_admin_or_committee()) with check (public.is_admin_or_committee());

-- Kapan bacaan terbuka (tanpa isinya), supaya peserta melihat "dibuka H-3".
create function public.session_reading_schedule()
returns table (session_id uuid, open_days int)
language sql stable security definer set search_path = '' as $$
  select r.session_id, r.open_days from public.session_readings r where length(trim(r.content)) > 0;
$$;
revoke all on function public.session_reading_schedule() from public, anon;
grant execute on function public.session_reading_schedule() to authenticated, service_role;

create trigger notify_camp_change after insert or update or delete on public.session_readings
  for each row execute procedure public.notify_camp_change();
