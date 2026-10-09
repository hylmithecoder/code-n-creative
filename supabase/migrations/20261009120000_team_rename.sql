-- RPC untuk ketua tim mengubah nama dan deskripsi tim.
create or replace function public.set_team_info(p_name text, p_description text default '')
returns void as $$
declare
  v_team_id uuid;
  v_name text := trim(p_name);
  v_description text := coalesce(trim(p_description), '');
begin
  if auth.uid() is null then
    raise exception 'Harus login.' using errcode = 'P0001';
  end if;
  select id into v_team_id from public.teams where leader_id = auth.uid();
  if v_team_id is null then
    raise exception 'Hanya ketua tim yang boleh mengubah info tim.' using errcode = 'P0001';
  end if;
  if char_length(v_name) not between 3 and 60 then
    raise exception 'Nama tim harus 3–60 karakter.' using errcode = 'P0001';
  end if;
  if char_length(v_description) > 280 then
    raise exception 'Deskripsi tim maksimal 280 karakter.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.teams where lower(name) = lower(v_name) and id <> v_team_id) then
    raise exception 'Nama tim sudah dipakai.' using errcode = 'P0001';
  end if;

  update public.teams set name = v_name, description = v_description where id = v_team_id;
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public.set_team_info(text, text) from public, anon;
grant execute on function public.set_team_info(text, text) to authenticated;
