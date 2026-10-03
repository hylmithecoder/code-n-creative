-- PHP & MySQL coding exercises. Code runs in per-participant sandbox VMs on the Bun
-- server; the database only stores which runtime an exercise uses and the files.
begin;
alter table public.exercises add column runtime text not null default 'web' check (runtime in ('web','php','mysql'));

-- Changing the runtime would strand participants' drafts written for another language.
create function public.camp_protect_runtime() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.runtime is distinct from old.runtime and (exists(select 1 from public.submissions where exercise_id=old.id) or exists(select 1 from public.coding_drafts where exercise_id=old.id)) then
    raise exception 'Runtime latihan yang sudah dikerjakan tidak dapat diganti.';
  end if;
  return new;
end $$;
revoke all on function public.camp_protect_runtime() from public,anon,authenticated;
create trigger protect_exercise_runtime before update of runtime on public.exercises for each row execute function public.camp_protect_runtime();

do $$ declare body text; begin
  body := pg_get_functiondef('public.camp_content_mutate(text,text,uuid,int,jsonb,uuid,uuid)'::regprocedure);
  if position('counts_for_certificate,is_published,archived''' in body) = 0 then raise exception 'camp_content_mutate tidak dikenali.'; end if;
  body := replace(body,'counts_for_certificate,is_published,archived''','counts_for_certificate,is_published,archived,runtime''');
  execute body;
  body := pg_get_functiondef('public.save_coding(uuid,jsonb,int,boolean)'::regprocedure);
  if position('x.key not in (''html'',''css'',''js'')' in body) = 0 then raise exception 'save_coding tidak dikenali.'; end if;
  body := replace(body,'x.key not in (''html'',''css'',''js'')','x.key not in (''html'',''css'',''js'',''php'',''sql'')');
  execute body;
end $$;
commit;
