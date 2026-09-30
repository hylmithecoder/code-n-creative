-- ==============================================================================
-- HMPS TRPL Polmed - Coding Camp
-- Learning paths, tim (maks 5 orang), jadwal, latihan (submission / kuis),
-- review panitia, dan e-sertifikat.
--
-- Semua mutasi yang punya aturan bisnis (tim, pengumpulan, kuis, sertifikat)
-- lewat RPC `security definer`, sehingga aturan ditegakkan di database,
-- bukan di client.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 0. PROFILES: kolom tambahan + perlindungan kolom sensitif
-- ------------------------------------------------------------------------------
alter table public.profiles
  add column if not exists must_change_password boolean not null default false;

create unique index if not exists profiles_nim_key on public.profiles(nim) where nim is not null;

-- Policy lama "Users can update their own profile" mengizinkan user mengubah
-- kolom apa pun miliknya, termasuk `role`. Trigger ini mengunci kolom sensitif
-- untuk non-panitia.
create or replace function public.protect_profile_columns()
returns trigger as $$
begin
  if auth.uid() is not null and not public.is_admin_or_committee() then
    new.role := old.role;
    new.nim := old.nim;
    new.email := old.email;
    -- Peserta hanya boleh mematikan flag ganti password, bukan menyalakannya.
    if new.must_change_password and not old.must_change_password then
      new.must_change_password := false;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists protect_profile_columns on public.profiles;
create trigger protect_profile_columns
  before update on public.profiles
  for each row execute procedure public.protect_profile_columns();

-- ------------------------------------------------------------------------------
-- 1. LEARNING PATHS
-- ------------------------------------------------------------------------------
create table if not exists public.learning_paths (
  id uuid default gen_random_uuid() primary key,
  title text not null,
  slug text unique not null,
  description text not null default '',
  min_exercises_for_certificate int not null default 1 check (min_exercises_for_certificate >= 1),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.path_enrollments (
  user_id uuid not null references public.profiles(id) on delete cascade,
  path_id uuid not null references public.learning_paths(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  primary key (user_id, path_id)
);
create index if not exists path_enrollments_path_id_idx on public.path_enrollments(path_id);

-- ------------------------------------------------------------------------------
-- 2. TEAMS (maks 5 anggota termasuk ketua, 1 orang hanya boleh di 1 tim)
-- ------------------------------------------------------------------------------
create table if not exists public.teams (
  id uuid default gen_random_uuid() primary key,
  name text not null check (char_length(trim(name)) between 3 and 60),
  description text not null default '',
  leader_id uuid not null references public.profiles(id) on delete cascade,
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists teams_name_key on public.teams(lower(name));
create index if not exists teams_leader_id_idx on public.teams(leader_id);

create table if not exists public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id),
  unique (user_id)
);

create or replace function public.enforce_team_capacity()
returns trigger as $$
begin
  -- Kunci baris tim supaya dua join bersamaan tidak sama-sama lolos.
  perform 1 from public.teams where id = new.team_id for update;
  if (select count(*) from public.team_members where team_id = new.team_id) >= 5 then
    raise exception 'Tim sudah penuh (maksimal 5 orang).' using errcode = 'P0001';
  end if;
  return new;
end;
$$ language plpgsql set search_path = public;

drop trigger if exists enforce_team_capacity on public.team_members;
create trigger enforce_team_capacity
  before insert on public.team_members
  for each row execute procedure public.enforce_team_capacity();

-- ------------------------------------------------------------------------------
-- 3. JADWAL (camp sessions) & LATIHAN
-- ------------------------------------------------------------------------------
create table if not exists public.camp_sessions (
  id uuid default gen_random_uuid() primary key,
  title text not null,
  description text not null default '',
  path_id uuid references public.learning_paths(id) on delete set null, -- null = semua path
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists camp_sessions_starts_at_idx on public.camp_sessions(starts_at);
create index if not exists camp_sessions_path_id_idx on public.camp_sessions(path_id);

create table if not exists public.exercises (
  id uuid default gen_random_uuid() primary key,
  session_id uuid not null references public.camp_sessions(id) on delete cascade,
  title text not null,
  instructions text not null default '',
  exercise_type text not null check (exercise_type in ('submission', 'quiz')),
  pass_score int not null default 70 check (pass_score between 0 and 100),
  due_at timestamptz,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists exercises_session_id_idx on public.exercises(session_id);

-- Soal kuis dapat dibaca peserta; kunci jawaban disimpan terpisah (hanya panitia).
create table if not exists public.quiz_questions (
  id uuid default gen_random_uuid() primary key,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  position int not null default 0,
  prompt text not null,
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6)
);
create index if not exists quiz_questions_exercise_id_idx on public.quiz_questions(exercise_id, position);

create table if not exists public.quiz_answer_keys (
  question_id uuid primary key references public.quiz_questions(id) on delete cascade,
  correct_index int not null check (correct_index >= 0)
);

create table if not exists public.submissions (
  id uuid default gen_random_uuid() primary key,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text,
  link_url text,
  answers jsonb,
  score numeric(5, 2),
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'revision', 'rejected')),
  feedback text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  submitted_at timestamptz not null default now(),
  unique (exercise_id, user_id)
);
create index if not exists submissions_user_id_idx on public.submissions(user_id);
create index if not exists submissions_status_idx on public.submissions(status);

-- ------------------------------------------------------------------------------
-- 4. SERTIFIKAT
-- ------------------------------------------------------------------------------
create sequence if not exists public.certificate_seq;

create table if not exists public.certificates (
  id uuid default gen_random_uuid() primary key,
  certificate_no text unique not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  path_id uuid not null references public.learning_paths(id) on delete cascade,
  approved_count int not null,
  issued_at timestamptz not null default now(),
  unique (user_id, path_id)
);

-- ------------------------------------------------------------------------------
-- 5. RLS
-- ------------------------------------------------------------------------------
alter table public.learning_paths enable row level security;
alter table public.path_enrollments enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.camp_sessions enable row level security;
alter table public.exercises enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_answer_keys enable row level security;
alter table public.submissions enable row level security;
alter table public.certificates enable row level security;

-- Learning paths
-- Path nonaktif tetap bisa dibaca agar sertifikat lama tetap menampilkan judulnya.
create policy "Paths readable by everyone" on public.learning_paths
  for select using (true);
create policy "Committee manages paths" on public.learning_paths
  for all to authenticated using (public.is_admin_or_committee()) with check (public.is_admin_or_committee());

-- Enrollments
create policy "Read own enrollments" on public.path_enrollments
  for select to authenticated using (user_id = auth.uid() or public.is_admin_or_committee());
create policy "Enroll self" on public.path_enrollments
  for insert to authenticated with check (user_id = auth.uid());
create policy "Unenroll self" on public.path_enrollments
  for delete to authenticated using (user_id = auth.uid() or public.is_admin_or_committee());

-- Teams & members: dibaca semua user login, diubah hanya lewat RPC (atau panitia)
create policy "Teams readable by members" on public.teams
  for select to authenticated using (true);
create policy "Committee manages teams" on public.teams
  for all to authenticated using (public.is_admin_or_committee()) with check (public.is_admin_or_committee());
create policy "Team members readable" on public.team_members
  for select to authenticated using (true);
create policy "Committee manages team members" on public.team_members
  for all to authenticated using (public.is_admin_or_committee()) with check (public.is_admin_or_committee());

-- Sessions & exercises
create policy "Sessions readable" on public.camp_sessions
  for select to authenticated using (true);
create policy "Committee manages sessions" on public.camp_sessions
  for all to authenticated using (public.is_admin_or_committee()) with check (public.is_admin_or_committee());
create policy "Published exercises readable" on public.exercises
  for select to authenticated using (is_published or public.is_admin_or_committee());
create policy "Committee manages exercises" on public.exercises
  for all to authenticated using (public.is_admin_or_committee()) with check (public.is_admin_or_committee());

create policy "Quiz questions readable" on public.quiz_questions
  for select to authenticated using (
    exists (select 1 from public.exercises e where e.id = exercise_id and (e.is_published or public.is_admin_or_committee()))
  );
create policy "Committee manages quiz questions" on public.quiz_questions
  for all to authenticated using (public.is_admin_or_committee()) with check (public.is_admin_or_committee());
create policy "Committee manages answer keys" on public.quiz_answer_keys
  for all to authenticated using (public.is_admin_or_committee()) with check (public.is_admin_or_committee());

-- Submissions: peserta membaca miliknya; menulis hanya lewat RPC
create policy "Read own submissions" on public.submissions
  for select to authenticated using (user_id = auth.uid() or public.is_admin_or_committee());
create policy "Committee reviews submissions" on public.submissions
  for update to authenticated using (public.is_admin_or_committee()) with check (public.is_admin_or_committee());

-- Certificates: publik agar bisa diverifikasi lewat tautan; dibuat lewat RPC
create policy "Certificates are publicly verifiable" on public.certificates
  for select using (true);

-- ------------------------------------------------------------------------------
-- 6. RPC: TIM
-- ------------------------------------------------------------------------------
create or replace function public.create_team(p_name text, p_description text default '')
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

  insert into public.teams (name, description, leader_id)
  values (trim(p_name), coalesce(trim(p_description), ''), auth.uid())
  returning id into v_team_id;

  insert into public.team_members (team_id, user_id) values (v_team_id, auth.uid());
  return v_team_id;
end;
$$ language plpgsql security definer set search_path = public;

create or replace function public.join_team(p_team_id uuid)
returns void as $$
begin
  if auth.uid() is null then
    raise exception 'Harus login.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.team_members where user_id = auth.uid()) then
    raise exception 'Anda sudah tergabung dalam tim.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.teams where id = p_team_id and is_open) then
    raise exception 'Tim tidak ditemukan atau sedang tidak menerima anggota.' using errcode = 'P0001';
  end if;

  insert into public.team_members (team_id, user_id) values (p_team_id, auth.uid());
end;
$$ language plpgsql security definer set search_path = public;

create or replace function public.leave_team()
returns void as $$
declare
  v_team public.teams;
  v_next uuid;
begin
  select t.* into v_team
  from public.teams t join public.team_members m on m.team_id = t.id
  where m.user_id = auth.uid();

  if v_team.id is null then
    raise exception 'Anda belum tergabung dalam tim.' using errcode = 'P0001';
  end if;

  delete from public.team_members where team_id = v_team.id and user_id = auth.uid();

  if v_team.leader_id = auth.uid() then
    select user_id into v_next from public.team_members
    where team_id = v_team.id order by joined_at limit 1;

    if v_next is null then
      delete from public.teams where id = v_team.id;
    else
      update public.teams set leader_id = v_next where id = v_team.id;
    end if;
  end if;
end;
$$ language plpgsql security definer set search_path = public;

create or replace function public.remove_team_member(p_user_id uuid)
returns void as $$
declare
  v_team_id uuid;
begin
  select id into v_team_id from public.teams where leader_id = auth.uid();
  if v_team_id is null then
    raise exception 'Hanya ketua tim yang bisa mengeluarkan anggota.' using errcode = 'P0001';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Gunakan "Keluar dari tim" untuk diri sendiri.' using errcode = 'P0001';
  end if;
  delete from public.team_members where team_id = v_team_id and user_id = p_user_id;
end;
$$ language plpgsql security definer set search_path = public;

create or replace function public.set_team_open(p_is_open boolean)
returns void as $$
begin
  update public.teams set is_open = p_is_open where leader_id = auth.uid();
  if not found then
    raise exception 'Hanya ketua tim yang bisa mengubah status rekrutmen.' using errcode = 'P0001';
  end if;
end;
$$ language plpgsql security definer set search_path = public;

-- ------------------------------------------------------------------------------
-- 7. RPC: LATIHAN
-- ------------------------------------------------------------------------------
create or replace function public.submit_exercise(p_exercise_id uuid, p_content text, p_link_url text)
returns void as $$
declare
  v_exercise public.exercises;
begin
  if auth.uid() is null then
    raise exception 'Harus login.' using errcode = 'P0001';
  end if;

  select * into v_exercise from public.exercises where id = p_exercise_id and is_published;
  if v_exercise.id is null or v_exercise.exercise_type <> 'submission' then
    raise exception 'Latihan tidak ditemukan.' using errcode = 'P0001';
  end if;
  if v_exercise.due_at is not null and now() > v_exercise.due_at then
    raise exception 'Batas waktu pengumpulan sudah lewat.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_content), '') = '' and coalesce(trim(p_link_url), '') = '' then
    raise exception 'Isi jawaban atau tautan terlebih dahulu.' using errcode = 'P0001';
  end if;

  insert into public.submissions (exercise_id, user_id, content, link_url, status)
  values (p_exercise_id, auth.uid(), nullif(trim(p_content), ''), nullif(trim(p_link_url), ''), 'submitted')
  on conflict (exercise_id, user_id) do update set
    content = excluded.content,
    link_url = excluded.link_url,
    status = 'submitted',
    feedback = null,
    reviewed_by = null,
    reviewed_at = null,
    submitted_at = now()
  where public.submissions.status <> 'approved';

  if not found then
    raise exception 'Latihan ini sudah dinyatakan lulus.' using errcode = 'P0001';
  end if;
end;
$$ language plpgsql security definer set search_path = public;

-- Kuis dinilai otomatis: lulus (approved) jika skor >= pass_score.
-- Boleh diulang selama belum lulus.
create or replace function public.submit_quiz(p_exercise_id uuid, p_answers jsonb)
returns table (score numeric, passed boolean) as $$
declare
  v_exercise public.exercises;
  v_total int;
  v_correct int;
  v_score numeric(5, 2);
begin
  if auth.uid() is null then
    raise exception 'Harus login.' using errcode = 'P0001';
  end if;

  select * into v_exercise from public.exercises where id = p_exercise_id and is_published;
  if v_exercise.id is null or v_exercise.exercise_type <> 'quiz' then
    raise exception 'Kuis tidak ditemukan.' using errcode = 'P0001';
  end if;
  if v_exercise.due_at is not null and now() > v_exercise.due_at then
    raise exception 'Batas waktu kuis sudah lewat.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.submissions
    where exercise_id = p_exercise_id and user_id = auth.uid() and status = 'approved'
  ) then
    raise exception 'Kuis ini sudah dinyatakan lulus.' using errcode = 'P0001';
  end if;

  select count(*) into v_total from public.quiz_questions where exercise_id = p_exercise_id;
  if v_total = 0 then
    raise exception 'Kuis belum memiliki soal.' using errcode = 'P0001';
  end if;

  -- p_answers: { "<question_id>": <index pilihan> }
  select count(*) into v_correct
  from public.quiz_questions q
  join public.quiz_answer_keys k on k.question_id = q.id
  where q.exercise_id = p_exercise_id
    and (p_answers ->> q.id::text) ~ '^\d+$'
    and (p_answers ->> q.id::text)::int = k.correct_index;

  v_score := round(v_correct * 100.0 / v_total, 2);

  insert into public.submissions (exercise_id, user_id, answers, score, status, reviewed_at)
  values (
    p_exercise_id, auth.uid(), p_answers, v_score,
    case when v_score >= v_exercise.pass_score then 'approved' else 'rejected' end,
    now()
  )
  on conflict (exercise_id, user_id) do update set
    answers = excluded.answers,
    score = excluded.score,
    status = excluded.status,
    reviewed_at = excluded.reviewed_at,
    submitted_at = now();

  return query select v_score, v_score >= v_exercise.pass_score;
end;
$$ language plpgsql security definer set search_path = public;

-- ------------------------------------------------------------------------------
-- 8. RPC: PROGRES & SERTIFIKAT
-- Latihan dihitung untuk path P jika sesi latihannya ber-path P atau untuk semua path.
-- ------------------------------------------------------------------------------
create or replace function public.path_progress(p_user_id uuid)
returns table (
  path_id uuid,
  path_title text,
  min_required int,
  total_exercises bigint,
  approved_count bigint,
  certificate_id uuid
) as $$
  select
    p.id,
    p.title,
    p.min_exercises_for_certificate,
    (
      select count(*) from public.exercises e
      join public.camp_sessions s on s.id = e.session_id
      where e.is_published and (s.path_id = p.id or s.path_id is null)
    ),
    (
      select count(*) from public.submissions sub
      join public.exercises e on e.id = sub.exercise_id
      join public.camp_sessions s on s.id = e.session_id
      where sub.user_id = p_user_id and sub.status = 'approved'
        and (s.path_id = p.id or s.path_id is null)
    ),
    (select c.id from public.certificates c where c.user_id = p_user_id and c.path_id = p.id)
  from public.path_enrollments pe
  join public.learning_paths p on p.id = pe.path_id
  where pe.user_id = p_user_id
    and (p_user_id = auth.uid() or public.is_admin_or_committee())
  order by p.title;
$$ language sql security definer set search_path = public stable;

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

  insert into public.certificates (certificate_no, user_id, path_id, approved_count)
  values (
    'TRPL-CC-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.certificate_seq')::text, 4, '0'),
    auth.uid(), p_path_id, v_progress.approved_count
  )
  returning id into v_id;
  return v_id;
end;
$$ language plpgsql security definer set search_path = public;

-- Fungsi RPC hanya untuk user login.
revoke execute on function public.create_team(text, text) from public, anon;
revoke execute on function public.join_team(uuid) from public, anon;
revoke execute on function public.leave_team() from public, anon;
revoke execute on function public.remove_team_member(uuid) from public, anon;
revoke execute on function public.set_team_open(boolean) from public, anon;
revoke execute on function public.submit_exercise(uuid, text, text) from public, anon;
revoke execute on function public.submit_quiz(uuid, jsonb) from public, anon;
revoke execute on function public.path_progress(uuid) from public, anon;
revoke execute on function public.claim_certificate(uuid) from public, anon;
grant execute on function public.create_team(text, text) to authenticated;
grant execute on function public.join_team(uuid) to authenticated;
grant execute on function public.leave_team() to authenticated;
grant execute on function public.remove_team_member(uuid) to authenticated;
grant execute on function public.set_team_open(boolean) to authenticated;
grant execute on function public.submit_exercise(uuid, text, text) to authenticated;
grant execute on function public.submit_quiz(uuid, jsonb) to authenticated;
grant execute on function public.path_progress(uuid) to authenticated;
grant execute on function public.claim_certificate(uuid) to authenticated;
