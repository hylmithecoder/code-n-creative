-- ==============================================================================
-- HMPS TRPL Polmed - Realtime change feed
--
-- Setiap perubahan tabel camp mengirim NOTIFY ke kanal `camp_changes`.
-- Server WebSocket Next.js (server.ts) melakukan LISTEN pada kanal ini lalu
-- meneruskan event ke browser yang berhak. Payload sengaja hanya berisi nama
-- tabel, operasi, dan pemilik baris — bukan isi data — sehingga browser tetap
-- mengambil data lewat query yang tunduk pada RLS.
-- ==============================================================================

create or replace function public.notify_camp_change()
returns trigger as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
  v_owner text;
begin
  v_owner := coalesce(
    v_row ->> 'user_id',
    v_row ->> 'leader_id',
    case when tg_table_name = 'profiles' then v_row ->> 'id' end
  );

  perform pg_notify(
    'camp_changes',
    json_build_object('table', tg_table_name, 'op', lower(tg_op), 'owner', v_owner)::text
  );
  return null;
end;
$$ language plpgsql set search_path = public;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'learning_paths', 'path_enrollments', 'teams', 'team_members',
    'camp_sessions', 'exercises', 'quiz_questions', 'submissions', 'certificates'
  ]
  loop
    execute format('drop trigger if exists notify_camp_change on public.%I', t);
    execute format(
      'create trigger notify_camp_change after insert or update or delete on public.%I
         for each row execute procedure public.notify_camp_change()',
      t
    );
  end loop;
end;
$$;
