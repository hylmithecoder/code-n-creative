-- ==============================================================================
-- HMPS TRPL Polmed - Bank soal acak & progres tim
--
-- 1. Kuis menjadi bank soal: setiap peserta mendapat subset soal acak dengan
--    urutan pilihan yang juga diacak. Undian disimpan per peserta (quiz_attempts)
--    sehingga refresh tidak mengubah soal; setelah mengirim jawaban yang belum
--    lulus, undian dihapus dan percobaan berikutnya mendapat set baru.
-- 2. Bank soal tidak lagi bisa dibaca peserta secara langsung; soal hanya
--    diberikan lewat start_quiz().
-- 3. team_progress(): status latihan rekan setim (tanpa isi jawaban).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Konfigurasi bank soal
-- ------------------------------------------------------------------------------
alter table public.exercises
  add column if not exists questions_per_attempt int
    check (questions_per_attempt is null or questions_per_attempt >= 1);

comment on column public.exercises.questions_per_attempt is
  'Jumlah soal yang diundi per peserta dari bank soal kuis. NULL = semua soal (tetap diacak).';

create table if not exists public.quiz_attempts (
  id uuid default gen_random_uuid() primary key,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  question_ids uuid[] not null,
  -- { "<question_id>": [indeks asli untuk pilihan yang tampil ke-0, ke-1, ...] }
  option_orders jsonb not null,
  created_at timestamptz not null default now(),
  unique (exercise_id, user_id)
);
create index if not exists quiz_attempts_user_id_idx on public.quiz_attempts(user_id);

alter table public.quiz_attempts enable row level security;
drop policy if exists "Committee reads quiz attempts" on public.quiz_attempts;
create policy "Committee reads quiz attempts" on public.quiz_attempts
  for select to authenticated using (public.is_admin_or_committee());

-- Bank soal hanya untuk panitia ("Committee manages quiz questions" tetap berlaku).
drop policy if exists "Quiz questions readable" on public.quiz_questions;

-- ------------------------------------------------------------------------------
-- 2. start_quiz: undi (atau ambil undian aktif) dan kembalikan soal yang diacak
-- ------------------------------------------------------------------------------
create or replace function public.start_quiz(p_exercise_id uuid)
returns table (id uuid, "position" int, prompt text, options jsonb) as $$
declare
  v_exercise public.exercises;
  v_attempt public.quiz_attempts;
  v_ids uuid[];
  v_orders jsonb := '{}'::jsonb;
  v_question record;
begin
  if auth.uid() is null then
    raise exception 'Harus login.' using errcode = 'P0001';
  end if;

  select * into v_exercise from public.exercises e where e.id = p_exercise_id and e.is_published;
  if v_exercise.id is null or v_exercise.exercise_type <> 'quiz' then
    raise exception 'Kuis tidak ditemukan.' using errcode = 'P0001';
  end if;

  select * into v_attempt from public.quiz_attempts a
  where a.exercise_id = p_exercise_id and a.user_id = auth.uid();

  if v_attempt.id is null then
    v_ids := array(
      select q.id from public.quiz_questions q
      where q.exercise_id = p_exercise_id
      order by random()
      limit coalesce(v_exercise.questions_per_attempt, 2147483647)
    );
    if cardinality(v_ids) = 0 then
      raise exception 'Kuis belum memiliki soal.' using errcode = 'P0001';
    end if;

    for v_question in
      select q.id, jsonb_array_length(q.options) as n from public.quiz_questions q where q.id = any(v_ids)
    loop
      v_orders := v_orders || jsonb_build_object(
        v_question.id::text,
        (select jsonb_agg(i order by random()) from generate_series(0, v_question.n - 1) as i)
      );
    end loop;

    insert into public.quiz_attempts (exercise_id, user_id, question_ids, option_orders)
    values (p_exercise_id, auth.uid(), v_ids, v_orders)
    on conflict (exercise_id, user_id) do nothing;

    -- Re-read: a concurrent call may have created the attempt first.
    select * into v_attempt from public.quiz_attempts a
    where a.exercise_id = p_exercise_id and a.user_id = auth.uid();
  end if;

  return query
    select
      q.id,
      (o.ord - 1)::int,
      q.prompt,
      (
        select jsonb_agg(q.options -> (src.idx::int) order by src.k)
        from jsonb_array_elements_text(v_attempt.option_orders -> q.id::text) with ordinality as src(idx, k)
      )
    from unnest(v_attempt.question_ids) with ordinality as o(qid, ord)
    join public.quiz_questions q on q.id = o.qid
    order by o.ord;
end;
$$ language plpgsql security definer set search_path = public;

-- ------------------------------------------------------------------------------
-- 3. submit_quiz: nilai hanya soal yang diundi; jawaban memakai indeks tampilan
-- ------------------------------------------------------------------------------
create or replace function public.submit_quiz(p_exercise_id uuid, p_answers jsonb)
returns table (score numeric, passed boolean) as $$
declare
  v_exercise public.exercises;
  v_attempt public.quiz_attempts;
  v_total int;
  v_correct int;
  v_score numeric(5, 2);
begin
  if auth.uid() is null then
    raise exception 'Harus login.' using errcode = 'P0001';
  end if;

  select * into v_exercise from public.exercises e where e.id = p_exercise_id and e.is_published;
  if v_exercise.id is null or v_exercise.exercise_type <> 'quiz' then
    raise exception 'Kuis tidak ditemukan.' using errcode = 'P0001';
  end if;
  if v_exercise.due_at is not null and now() > v_exercise.due_at then
    raise exception 'Batas waktu kuis sudah lewat.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.submissions s
    where s.exercise_id = p_exercise_id and s.user_id = auth.uid() and s.status = 'approved'
  ) then
    raise exception 'Kuis ini sudah dinyatakan lulus.' using errcode = 'P0001';
  end if;

  select * into v_attempt from public.quiz_attempts a
  where a.exercise_id = p_exercise_id and a.user_id = auth.uid()
  for update;
  if v_attempt.id is null then
    raise exception 'Soal kuis sudah berganti. Muat ulang halaman.' using errcode = 'P0001';
  end if;

  v_total := cardinality(v_attempt.question_ids);

  -- p_answers: { "<question_id>": <indeks pilihan yang tampil> }
  select count(*) into v_correct
  from unnest(v_attempt.question_ids) as qid
  join public.quiz_answer_keys k on k.question_id = qid
  where (p_answers ->> qid::text) ~ '^\d+$'
    and ((v_attempt.option_orders -> qid::text) ->> ((p_answers ->> qid::text)::int))::int = k.correct_index;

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

  -- Percobaan berikutnya mendapat undian baru.
  delete from public.quiz_attempts where quiz_attempts.id = v_attempt.id;

  return query select v_score, v_score >= v_exercise.pass_score;
end;
$$ language plpgsql security definer set search_path = public;

-- ------------------------------------------------------------------------------
-- 4. team_progress: status latihan anggota tim pemanggil (tanpa isi jawaban)
-- ------------------------------------------------------------------------------
create or replace function public.team_progress()
returns table (user_id uuid, exercise_id uuid, status text) as $$
  select s.user_id, s.exercise_id, s.status
  from public.team_members me
  join public.team_members mate on mate.team_id = me.team_id
  join public.submissions s on s.user_id = mate.user_id
  where me.user_id = auth.uid();
$$ language sql security definer set search_path = public stable;

revoke execute on function public.start_quiz(uuid) from public, anon;
revoke execute on function public.team_progress() from public, anon;
grant execute on function public.start_quiz(uuid) to authenticated;
grant execute on function public.team_progress() to authenticated;

-- ------------------------------------------------------------------------------
-- 5. Change feed: perubahan submission juga diberitahukan ke tim pemiliknya
-- ------------------------------------------------------------------------------
create or replace function public.notify_camp_change()
returns trigger as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
  v_owner text;
  v_team text;
begin
  v_owner := coalesce(
    v_row ->> 'user_id',
    v_row ->> 'leader_id',
    v_row ->> 'sender_id',
    case when tg_table_name = 'profiles' then v_row ->> 'id' end
  );

  if tg_table_name = 'submissions' then
    select tm.team_id::text into v_team from public.team_members tm where tm.user_id = (v_row ->> 'user_id')::uuid;
  end if;

  perform pg_notify(
    'camp_changes',
    json_build_object('table', tg_table_name, 'op', lower(tg_op), 'owner', v_owner, 'team', v_team)::text
  );
  return null;
end;
$$ language plpgsql security definer set search_path = public;
