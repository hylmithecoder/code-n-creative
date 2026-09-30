-- ==============================================================================
-- HMPS TRPL Polmed - Team Chat, GitHub Profile, and Team Image
-- ==============================================================================

-- 1. Tambah kolom github_url pada profiles
alter table public.profiles
  add column if not exists github_url text;

-- 2. Tambah kolom image_url pada teams
alter table public.teams
  add column if not exists image_url text;

-- 3. Update create_team untuk mendukung p_image_url
drop function if exists public.create_team(text, text);
drop function if exists public.create_team(text, text, text);
create or replace function public.create_team(
  p_name text,
  p_description text default '',
  p_image_url text default null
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

  insert into public.teams (name, description, leader_id, image_url)
  values (trim(p_name), coalesce(trim(p_description), ''), auth.uid(), nullif(trim(p_image_url), ''))
  returning id into v_team_id;

  insert into public.team_members (team_id, user_id) values (v_team_id, auth.uid());
  return v_team_id;
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public.create_team(text, text, text) from public, anon;
grant execute on function public.create_team(text, text, text) to authenticated;

-- 4. RPC untuk ketua tim mengubah gambar tim
create or replace function public.set_team_image(p_image_url text)
returns void as $$
declare
  v_team_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Harus login.' using errcode = 'P0001';
  end if;
  select id into v_team_id from public.teams where leader_id = auth.uid();
  if v_team_id is null then
    raise exception 'Hanya ketua tim yang boleh mengubah gambar tim.' using errcode = 'P0001';
  end if;
  update public.teams set image_url = nullif(trim(p_image_url), '') where id = v_team_id;
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public.set_team_image(text) from public, anon;
grant execute on function public.set_team_image(text) to authenticated;

-- 5. Tabel team_messages untuk chat private antar anggota tim
create table if not exists public.team_messages (
  id uuid default gen_random_uuid() primary key,
  team_id uuid not null references public.teams(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  message text not null check (char_length(trim(message)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists team_messages_team_id_created_at_idx
  on public.team_messages(team_id, created_at asc);

alter table public.team_messages enable row level security;

-- Policy RLS team_messages
drop policy if exists "Anggota tim dapat membaca pesan tim" on public.team_messages;
create policy "Anggota tim dapat membaca pesan tim"
  on public.team_messages for select
  using (
    public.is_admin_or_committee() or
    exists (
      select 1 from public.team_members
      where team_members.team_id = team_messages.team_id
        and team_members.user_id = auth.uid()
    )
  );

drop policy if exists "Anggota tim dapat mengirim pesan" on public.team_messages;
create policy "Anggota tim dapat mengirim pesan"
  on public.team_messages for insert
  with check (
    auth.uid() = sender_id and
    exists (
      select 1 from public.team_members
      where team_members.team_id = team_messages.team_id
        and team_members.user_id = auth.uid()
    )
  );

-- 6. Trigger Realtime Change Feed untuk team_messages
create or replace function public.notify_camp_change()
returns trigger as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
  v_owner text;
begin
  v_owner := coalesce(
    v_row ->> 'user_id',
    v_row ->> 'leader_id',
    v_row ->> 'sender_id',
    case when tg_table_name = 'profiles' then v_row ->> 'id' end
  );

  perform pg_notify(
    'camp_changes',
    json_build_object('table', tg_table_name, 'op', lower(tg_op), 'owner', v_owner)::text
  );
  return null;
end;
$$ language plpgsql set search_path = public;

drop trigger if exists notify_camp_change on public.team_messages;
create trigger notify_camp_change after insert or update or delete on public.team_messages
  for each row execute procedure public.notify_camp_change();
