-- ==============================================================================
-- HMPS TRPL Polmed - Absensi Sesi (Link & QR) + Template Sertifikat per Path
--
-- Keamanan:
--   1. Token absensi disimpan di `session_attendance_tokens` yang HANYA bisa
--      dibaca/diubah oleh panitia (`is_admin_or_committee()`). Peserta tidak
--      bisa mengintip token dari `camp_sessions`.
--   2. Peserta melakukan absensi semata-mata lewat RPC `check_in_session(token)`
--      (`security definer`) yang memvalidasi token aktif dan mencatat waktu hadir.
--   3. Syarat sertifikat di `learning_paths` kini mendukung jumlah latihan lulus
--      (`min_exercises_for_certificate`) DAN jumlah kehadiran minimal
--      (`min_attendance_for_certificate`), serta konfigurasi desain sertifikat
--      (`certificate_template`).
-- ==============================================================================

begin;

-- ------------------------------------------------------------------------------
-- 1. KOLOM BARU PADA LEARNING_PATHS & CERTIFICATES
-- ------------------------------------------------------------------------------
alter table public.learning_paths
  add column if not exists min_attendance_for_certificate int not null default 0
    check (min_attendance_for_certificate >= 0),
  add column if not exists certificate_template jsonb not null default '{}'::jsonb
    check (jsonb_typeof(certificate_template) = 'object');

alter table public.certificates
  add column if not exists attended_count int not null default 0;

-- ------------------------------------------------------------------------------
-- 2. TABEL TOKEN ABSENSI (Hanya Panitia) & KEHADIRAN PESERTA
-- ------------------------------------------------------------------------------
create table if not exists public.session_attendance_tokens (
  session_id uuid primary key references public.camp_sessions(id) on delete cascade,
  token text not null unique check (char_length(trim(token)) between 8 and 128),
  is_open boolean not null default true,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.session_attendance_tokens enable row level security;
revoke all on public.session_attendance_tokens from anon, authenticated;
grant select, insert, update, delete on public.session_attendance_tokens to authenticated;
grant all on public.session_attendance_tokens to service_role;

drop policy if exists "Committee manages attendance tokens" on public.session_attendance_tokens;
create policy "Committee manages attendance tokens" on public.session_attendance_tokens
  for all to authenticated
  using (public.is_admin_or_committee())
  with check (public.is_admin_or_committee());

create table if not exists public.session_attendances (
  session_id uuid not null references public.camp_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  checked_in_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
create index if not exists session_attendances_user_id_idx on public.session_attendances(user_id);

alter table public.session_attendances enable row level security;
revoke all on public.session_attendances from anon, authenticated;
grant select, insert, delete on public.session_attendances to authenticated;
grant all on public.session_attendances to service_role;

drop policy if exists "Read own or staff attendances" on public.session_attendances;
create policy "Read own or staff attendances" on public.session_attendances
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin_or_committee());

drop policy if exists "Committee manages attendances" on public.session_attendances;
create policy "Committee manages attendances" on public.session_attendances
  for all to authenticated
  using (public.is_admin_or_committee())
  with check (public.is_admin_or_committee());

-- ------------------------------------------------------------------------------
-- 3. PROTEKSI DELETE & REALTIME NOTIFY
-- ------------------------------------------------------------------------------
create or replace function public.camp_protect_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'learning_paths' then
    if exists(select 1 from public.camp_sessions where path_id = old.id)
       or exists(select 1 from public.path_enrollments where path_id = old.id)
       or exists(select 1 from public.certificates where path_id = old.id) then
      raise exception 'Path masih digunakan. Nonaktifkan path.';
    end if;
  elsif tg_table_name = 'camp_sessions' then
    if exists(select 1 from public.exercises where session_id = old.id)
       or exists(select 1 from public.session_attendances where session_id = old.id) then
      raise exception 'Jadwal masih berisi latihan atau data kehadiran. Arsipkan jadwal.';
    end if;
  elsif exists(select 1 from public.submissions where exercise_id = old.id)
        or exists(select 1 from public.quiz_attempts where exercise_id = old.id)
        or exists(select 1 from public.coding_drafts where exercise_id = old.id) then
    raise exception 'Latihan sudah dikerjakan. Arsipkan latihan.';
  end if;
  return old;
end $$;

drop trigger if exists notify_camp_change on public.session_attendances;
create trigger notify_camp_change
  after insert or update or delete on public.session_attendances
  for each row execute procedure public.notify_camp_change();

drop trigger if exists notify_camp_change on public.session_attendance_tokens;
create trigger notify_camp_change
  after insert or update or delete on public.session_attendance_tokens
  for each row execute procedure public.notify_camp_change();

-- ------------------------------------------------------------------------------
-- 4. RPC: CHECK-IN ABSENSI PESERTA LEWAT LINK / QR
-- ------------------------------------------------------------------------------
create or replace function public.check_in_session(p_token text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_cfg public.session_attendance_tokens;
  v_session public.camp_sessions;
  v_checked_in_at timestamptz;
  v_already boolean := false;
begin
  if v_uid is null then
    raise exception 'Harus login untuk melakukan absensi.' using errcode = 'P0001';
  end if;

  if coalesce(trim(p_token), '') = '' then
    raise exception 'Kode absensi tidak boleh kosong.' using errcode = 'P0001';
  end if;

  select * into v_cfg
  from public.session_attendance_tokens
  where token = trim(p_token);

  if v_cfg.session_id is null then
    raise exception 'Tautan atau kode QR absensi tidak valid atau sudah diganti.' using errcode = 'P0001';
  end if;

  if not v_cfg.is_open then
    raise exception 'Absensi untuk sesi ini sedang ditutup oleh panitia.' using errcode = 'P0001';
  end if;

  select * into v_session
  from public.camp_sessions
  where id = v_cfg.session_id and not archived;

  if v_session.id is null then
    raise exception 'Jadwal pertemuan tidak ditemukan atau sudah diarsipkan.' using errcode = 'P0001';
  end if;

  -- Jika sesi khusus untuk learning path tertentu, pastikan peserta terdaftar di path tersebut.
  if v_session.path_id is not null then
    if not exists (select 1 from public.learning_paths where id = v_session.path_id and is_active) then
      raise exception 'Learning path untuk jadwal ini sedang tidak aktif.' using errcode = 'P0001';
    end if;
    insert into public.path_enrollments (user_id, path_id)
    values (v_uid, v_session.path_id)
    on conflict (user_id, path_id) do nothing;
  end if;

  insert into public.session_attendances (session_id, user_id)
  values (v_session.id, v_uid)
  on conflict (session_id, user_id) do nothing
  returning checked_in_at into v_checked_in_at;

  if v_checked_in_at is null then
    v_already := true;
    select checked_in_at into v_checked_in_at
    from public.session_attendances
    where session_id = v_session.id and user_id = v_uid;
  end if;

  return jsonb_build_object(
    'session_id', v_session.id,
    'title', v_session.title,
    'starts_at', v_session.starts_at,
    'location', v_session.location,
    'checked_in_at', v_checked_in_at,
    'already_checked_in', v_already
  );
end;
$$;

revoke all on function public.check_in_session(text) from public, anon;
grant execute on function public.check_in_session(text) to authenticated;

-- ------------------------------------------------------------------------------
-- 5. RPC: PROGRES PATH, KLAIM SERTIFIKAT, & VERIFIKASI SERTIFIKAT
-- ------------------------------------------------------------------------------
drop function if exists public.path_progress(uuid);

create function public.path_progress(p_user_id uuid)
returns table (
  path_id uuid,
  path_title text,
  min_required int,
  total_exercises bigint,
  approved_count bigint,
  min_attendance int,
  total_sessions bigint,
  attended_count bigint,
  certificate_id uuid
) as $$
  select
    p.id,
    p.title,
    p.min_exercises_for_certificate,
    (
      select count(*) from public.exercises e
      join public.camp_sessions s on s.id = e.session_id
      where e.is_published and e.counts_for_certificate and not e.archived and not s.archived
        and (s.path_id = p.id or s.path_id is null)
    ),
    (
      select count(*) from public.submissions sub
      join public.exercises e on e.id = sub.exercise_id
      join public.camp_sessions s on s.id = e.session_id
      where e.counts_for_certificate and sub.user_id = p_user_id and sub.status = 'approved'
        and (s.path_id = p.id or s.path_id is null)
    ),
    p.min_attendance_for_certificate,
    (
      select count(*) from public.camp_sessions s
      where not s.archived and (s.path_id = p.id or s.path_id is null)
    ),
    (
      select count(*) from public.session_attendances sa
      join public.camp_sessions s on s.id = sa.session_id
      where sa.user_id = p_user_id and not s.archived
        and (s.path_id = p.id or s.path_id is null)
    ),
    (select c.id from public.certificates c where c.user_id = p_user_id and c.path_id = p.id)
  from public.path_enrollments pe
  join public.learning_paths p on p.id = pe.path_id
  where pe.user_id = p_user_id
    and (p_user_id = auth.uid() or public.is_admin_or_committee())
  order by p.title;
$$ language sql security definer set search_path = public stable;

revoke execute on function public.path_progress(uuid) from public, anon;
grant execute on function public.path_progress(uuid) to authenticated;

create or replace function public.claim_certificate(p_path_id uuid)
returns uuid as $$
declare
  v_progress record;
  v_id uuid;
begin
  select * into v_progress from public.path_progress(auth.uid()) where path_id = p_path_id;
  if v_progress.path_id is null then
    raise exception 'Anda belum mengikuti path ini.' using errcode = 'P0001';
  end if;
  if v_progress.certificate_id is not null then
    return v_progress.certificate_id;
  end if;
  if v_progress.approved_count < v_progress.min_required then
    raise exception 'Latihan lulus belum mencukupi (% dari %).', v_progress.approved_count, v_progress.min_required
      using errcode = 'P0001';
  end if;
  if v_progress.attended_count < v_progress.min_attendance then
    raise exception 'Kehadiran pertemuan belum mencukupi (% dari %).', v_progress.attended_count, v_progress.min_attendance
      using errcode = 'P0001';
  end if;

  insert into public.certificates (certificate_no, user_id, path_id, approved_count, attended_count)
  values (
    'TRPL-CC-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.certificate_seq')::text, 4, '0'),
    auth.uid(),
    p_path_id,
    v_progress.approved_count,
    v_progress.attended_count
  )
  returning id into v_id;
  return v_id;
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public.claim_certificate(uuid) from public, anon;
grant execute on function public.claim_certificate(uuid) to authenticated;

create or replace function public.certificate_view(p_id uuid)
returns jsonb as $$
  select to_jsonb(c)
    || jsonb_build_object(
      'profile', (
        select jsonb_build_object(
          'full_name', p.full_name,
          'nim', p.nim,
          'institution', p.institution,
          'major', p.major
        )
        from public.profiles p where p.id = c.user_id
      ),
      'path', (
        select jsonb_build_object(
          'title', l.title,
          'slug', l.slug,
          'certificate_template', l.certificate_template
        )
        from public.learning_paths l where l.id = c.path_id
      )
    )
  from public.certificates c
  where c.id = p_id;
$$ language sql security definer set search_path = public stable;

grant execute on function public.certificate_view(uuid) to anon, authenticated;

-- ------------------------------------------------------------------------------
-- 6. UPDATE camp_content_mutate UNTUK KOLOM BARU DI LEARNING_PATHS
-- ------------------------------------------------------------------------------
create or replace function public.camp_content_mutate(
  p_entity text,
  p_action text,
  p_id uuid,
  p_version int,
  p_data jsonb,
  p_request uuid,
  p_actor uuid
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_table text; v_old jsonb; v_result jsonb; v_input jsonb; v_prior public.camp_audit;
  v_id uuid := coalesce(p_id, gen_random_uuid()); v_cols text; v_select text; v_set text;
  v_q jsonb; v_qid uuid; v_pos int := 0; v_bank int := 1;
begin
  perform public.camp_actor(p_actor);
  if p_request is null then raise exception 'Request ID wajib.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_actor::text || p_request::text, 0));
  v_input := jsonb_build_object('entity', p_entity, 'action', p_action, 'id', p_id, 'version', p_version, 'data', p_data);
  select * into v_prior from public.camp_audit where actor = p_actor and request_id = p_request;
  if found then
    if v_prior.input <> v_input then raise exception 'Request ID sudah digunakan untuk isi lain.'; end if;
    return v_prior.result;
  end if;
  v_table := case p_entity when 'path' then 'learning_paths' when 'schedule' then 'camp_sessions' when 'exercise' then 'exercises' end;
  if v_table is null or p_action not in ('create', 'update', 'delete') then raise exception 'Operasi tidak valid.'; end if;
  if p_action <> 'create' then
    execute format('select to_jsonb(t) from public.%I t where id=$1 for update', v_table) into v_old using p_id;
    if v_old is null then raise exception 'Data tidak ditemukan.'; end if;
    if p_version is distinct from (v_old->>'version')::int then raise exception 'Konflik versi. Muat ulang sebelum menyimpan.'; end if;
  end if;
  if p_action = 'delete' then
    execute format('delete from public.%I where id=$1', v_table) using p_id;
    v_result := jsonb_build_object('id', p_id, 'version', p_version, 'deleted', true);
  else
    if length(trim(coalesce(p_data->>'title', ''))) = 0 or length(p_data->>'title') > 200 then
      raise exception 'Judul wajib, maksimal 200 karakter.';
    end if;
    if p_entity = 'path' then
      v_cols := 'title,slug,description,min_exercises_for_certificate,min_attendance_for_certificate,certificate_template,is_active';
    elsif p_entity = 'schedule' then
      v_cols := 'title,path_id,starts_at,ends_at,location,description,archived';
      if (p_data->>'ends_at')::timestamptz <= (p_data->>'starts_at')::timestamptz then
        raise exception 'Waktu selesai tidak valid.';
      end if;
    else
      v_cols := 'session_id,title,instructions,exercise_type,due_at,opens_at,pass_score,questions_per_attempt,material,coding_mode,starter_code,checklist,counts_for_certificate,is_published,archived,runtime';
      if p_data->>'exercise_type' not in ('submission', 'quiz', 'coding') then raise exception 'Tipe latihan tidak valid.'; end if;
      if (p_data->>'due_at')::timestamptz <= (p_data->>'opens_at')::timestamptz then raise exception 'Tenggat tidak valid.'; end if;
      if p_action = 'update' and p_data->>'exercise_type' <> v_old->>'exercise_type'
         and (exists(select 1 from public.submissions where exercise_id = p_id)
              or exists(select 1 from public.quiz_attempts where exercise_id = p_id)
              or exists(select 1 from public.coding_drafts where exercise_id = p_id)) then
        raise exception 'Tipe latihan yang sudah dikerjakan tidak dapat diganti.';
      end if;
      if p_data->>'exercise_type' = 'quiz' then
        if jsonb_typeof(p_data->'questions') <> 'array' or jsonb_array_length(p_data->'questions') not between 1 and 300 then
          raise exception 'Bank soal tidak valid.';
        end if;
        if (p_data->>'questions_per_attempt')::int > jsonb_array_length(p_data->'questions')
           or (p_data->>'questions_per_attempt')::int < 1 then
          raise exception 'Jumlah undian tidak valid.';
        end if;
      end if;
    end if;
    select string_agg('r.' || quote_ident(c), ','), string_agg(quote_ident(c) || '=r.' || quote_ident(c), ',')
      into v_select, v_set
      from unnest(string_to_array(v_cols, ',')) c;
    if p_action = 'create' then
      execute format(
        'insert into public.%I as t (id,%s) select $1,%s from jsonb_populate_record(null::public.%I,$2) r returning to_jsonb(t)',
        v_table, v_cols, v_select, v_table
      ) into v_result using v_id, p_data;
    else
      execute format(
        'update public.%I t set %s,version=t.version+1 from jsonb_populate_record(null::public.%I,$2) r where t.id=$1 returning to_jsonb(t)',
        v_table, v_set, v_table
      ) into v_result using v_id, p_data;
    end if;
    if p_entity = 'exercise' and p_data->>'exercise_type' = 'quiz' then
      v_bank := coalesce((v_old->>'bank_version')::int, 0) + 1;
      for v_q in select value from jsonb_array_elements(p_data->'questions') loop
        if coalesce(length(trim(v_q->>'prompt')), 0) = 0
           or jsonb_array_length(v_q->'options') not between 2 and 6
           or (v_q->>'correct')::int not between 0 and jsonb_array_length(v_q->'options') - 1 then
          raise exception 'Soal tidak valid.';
        end if;
        insert into public.quiz_questions(exercise_id, position, prompt, options, bank_version)
        values (v_id, v_pos, v_q->>'prompt', v_q->'options', v_bank)
        returning id into v_qid;
        insert into public.quiz_answer_keys(question_id, correct_index)
        values (v_qid, (v_q->>'correct')::int);
        v_pos := v_pos + 1;
      end loop;
      update public.exercises set bank_version = v_bank where id = v_id returning to_jsonb(exercises.*) into v_result;
    end if;
  end if;
  insert into public.camp_audit(actor, request_id, action, entity, entity_id, input, result)
  values (p_actor, p_request, p_action, p_entity, v_id, v_input, v_result);
  return v_result;
end $$;

revoke all on function public.camp_content_mutate(text, text, uuid, int, jsonb, uuid, uuid) from public, anon;
grant execute on function public.camp_content_mutate(text, text, uuid, int, jsonb, uuid, uuid) to authenticated, service_role;

commit;
