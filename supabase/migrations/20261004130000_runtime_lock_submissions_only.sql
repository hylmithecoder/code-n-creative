-- Drafts no longer lock an exercise's runtime: a draft for another language simply opens
-- with empty files for the new one. Submissions still lock it so reviews stay consistent.
create or replace function public.camp_protect_runtime() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.runtime is distinct from old.runtime and exists(select 1 from public.submissions where exercise_id=old.id) then
    raise exception 'Runtime latihan yang sudah dikumpulkan peserta tidak dapat diganti. Duplikat latihan untuk bahasa lain.';
  end if;
  return new;
end $$;
