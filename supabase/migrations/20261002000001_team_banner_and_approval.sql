-- ==============================================================================
-- HMPS TRPL Polmed - Team Banner & Join Request Approval Workflow
-- ==============================================================================

-- 1. Tambah kolom banner_url pada teams dengan default '/Banner.png'
alter table public.teams
  add column if not exists banner_url text default '/Banner.png';

update public.teams
  set banner_url = '/Banner.png'
  where banner_url is null or trim(banner_url) = '';

-- 2. Update create_team untuk mendukung p_banner_url
drop function if exists public.create_team(text, text, text);
drop function if exists public.create_team(text, text, text, text);

create or replace function public.create_team(
  p_name text,
  p_description text default '',
  p_image_url text default null,
  p_banner_url text default '/Banner.png'
)
returns uuid as $$
declare
  v_team_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Harus login.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.team_members where user_id = auth.uid()) then
    raise exception 'Anda sudah tergabung dalam tim.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.teams where lower(name) = lower(trim(p_name))) then
    raise exception 'Nama tim sudah dipakai.' using errcode = 'P0001';
  end if;

  insert into public.teams (name, description, leader_id, image_url, banner_url)
  values (
    trim(p_name),
    coalesce(trim(p_description), ''),
    auth.uid(),
    nullif(trim(p_image_url), ''),
    coalesce(nullif(trim(p_banner_url), ''), '/Banner.png')
  )
  returning id into v_team_id;

  insert into public.team_members (team_id, user_id) values (v_team_id, auth.uid());
  return v_team_id;
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public.create_team(text, text, text, text) from public, anon;
grant execute on function public.create_team(text, text, text, text) to authenticated;

-- 3. RPC untuk ketua tim mengubah banner tim
create or replace function public.set_team_banner(p_banner_url text)
returns void as $$
declare
  v_team_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Harus login.' using errcode = 'P0001';
  end if;
  select id into v_team_id from public.teams where leader_id = auth.uid();
  if v_team_id is null then
    raise exception 'Hanya ketua tim yang boleh mengubah banner tim.' using errcode = 'P0001';
  end if;
  update public.teams
  set banner_url = coalesce(nullif(trim(p_banner_url), ''), '/Banner.png')
  where id = v_team_id;
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public.set_team_banner(text) from public, anon;
grant execute on function public.set_team_banner(text) to authenticated;

-- 4. Tabel team_join_requests
create table if not exists public.team_join_requests (
  id uuid default gen_random_uuid() primary key,
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, user_id)
);

create index if not exists team_join_requests_team_id_idx on public.team_join_requests(team_id);
create index if not exists team_join_requests_user_id_idx on public.team_join_requests(user_id);

alter table public.team_join_requests enable row level security;

drop policy if exists "Team join requests viewable by candidate and leader" on public.team_join_requests;
create policy "Team join requests viewable by candidate and leader"
  on public.team_join_requests for select
  using (
    auth.uid() = user_id or
    exists (
      select 1 from public.teams
      where teams.id = team_join_requests.team_id
        and teams.leader_id = auth.uid()
    ) or
    public.is_admin_or_committee()
  );

drop policy if exists "Candidate can create join request" on public.team_join_requests;
create policy "Candidate can create join request"
  on public.team_join_requests for insert
  with check (
    auth.uid() = user_id
  );

drop policy if exists "Candidate or leader can delete join request" on public.team_join_requests;
create policy "Candidate or leader can delete join request"
  on public.team_join_requests for delete
  using (
    auth.uid() = user_id or
    exists (
      select 1 from public.teams
      where teams.id = team_join_requests.team_id
        and teams.leader_id = auth.uid()
    ) or
    public.is_admin_or_committee()
  );

-- 5. RPC untuk mengajukan gabung tim
create or replace function public.request_join_team(p_team_id uuid)
returns void as $$
declare
  v_team public.teams;
  v_member_count int;
begin
  if auth.uid() is null then
    raise exception 'Harus login.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.team_members where user_id = auth.uid()) then
    raise exception 'Anda sudah tergabung dalam tim.' using errcode = 'P0001';
  end if;

  select * into v_team from public.teams where id = p_team_id;
  if v_team.id is null or not v_team.is_open then
    raise exception 'Tim tidak ditemukan atau sedang tidak menerima anggota.' using errcode = 'P0001';
  end if;

  select count(*) into v_member_count from public.team_members where team_id = p_team_id;
  if v_member_count >= 5 then
    raise exception 'Tim sudah penuh (maksimal 5 orang).' using errcode = 'P0001';
  end if;

  insert into public.team_join_requests (team_id, user_id, status, updated_at)
  values (p_team_id, auth.uid(), 'pending', now())
  on conflict (team_id, user_id)
  do update set status = 'pending', updated_at = now();
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public.request_join_team(uuid) from public, anon;
grant execute on function public.request_join_team(uuid) to authenticated;

-- 6. RPC untuk membatalkan permintaan gabung tim
create or replace function public.cancel_join_team(p_team_id uuid)
returns void as $$
begin
  if auth.uid() is null then
    raise exception 'Harus login.' using errcode = 'P0001';
  end if;
  delete from public.team_join_requests
  where team_id = p_team_id and user_id = auth.uid();
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public.cancel_join_team(uuid) from public, anon;
grant execute on function public.cancel_join_team(uuid) to authenticated;

-- 7. RPC untuk ketua tim merespon (accept/reject) permintaan gabung
create or replace function public.respond_join_request(p_request_id uuid, p_accept boolean)
returns void as $$
declare
  v_req public.team_join_requests;
  v_team public.teams;
  v_member_count int;
begin
  if auth.uid() is null then
    raise exception 'Harus login.' using errcode = 'P0001';
  end if;

  select * into v_req from public.team_join_requests where id = p_request_id;
  if v_req.id is null then
    raise exception 'Permintaan bergabung tidak ditemukan.' using errcode = 'P0001';
  end if;

  select * into v_team from public.teams where id = v_req.team_id;
  if v_team.leader_id <> auth.uid() and not public.is_admin_or_committee() then
    raise exception 'Hanya ketua tim yang dapat merespon permintaan ini.' using errcode = 'P0001';
  end if;

  if p_accept then
    if exists (select 1 from public.team_members where user_id = v_req.user_id) then
      delete from public.team_join_requests where id = p_request_id;
      raise exception 'Peserta ini sudah bergabung ke tim lain.' using errcode = 'P0001';
    end if;

    select count(*) into v_member_count from public.team_members where team_id = v_req.team_id;
    if v_member_count >= 5 then
      raise exception 'Tim sudah penuh (maksimal 5 orang).' using errcode = 'P0001';
    end if;

    insert into public.team_members (team_id, user_id) values (v_req.team_id, v_req.user_id);
    delete from public.team_join_requests where user_id = v_req.user_id;
  else
    delete from public.team_join_requests where id = p_request_id;
  end if;
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public.respond_join_request(uuid, boolean) from public, anon;
grant execute on function public.respond_join_request(uuid, boolean) to authenticated;

-- 8. Update join_team agar mengarah ke request_join_team
create or replace function public.join_team(p_team_id uuid)
returns void as $$
begin
  perform public.request_join_team(p_team_id);
end;
$$ language plpgsql security definer set search_path = public;

-- 9. Trigger realtime change feed untuk team_join_requests
drop trigger if exists notify_camp_change on public.team_join_requests;
create trigger notify_camp_change after insert or update or delete on public.team_join_requests
  for each row execute procedure public.notify_camp_change();
