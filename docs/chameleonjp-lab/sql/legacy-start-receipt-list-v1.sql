-- Bundle existing individual start IDs without changing registrations, dates or count readers.
begin;
create function public.lab_record_play_start_list_v1(p_game_slug text, p_play_ids uuid[])
returns uuid[]
language plpgsql volatile security invoker
set search_path = ''
as $$
declare
  id uuid;
  accepted uuid[] := array[]::uuid[];
begin
  if p_play_ids is null or pg_catalog.array_ndims(p_play_ids) is distinct from 1 or
     pg_catalog.cardinality(p_play_ids) not between 1 and 16 then
    raise exception using errcode = '22023', message = 'Expected 1 to 16 start IDs';
  end if;
  foreach id in array p_play_ids loop
    if id is not null and not (id = any(accepted)) and public.lab_record_play_start_v1(id,p_game_slug) then
      accepted := pg_catalog.array_append(accepted,id);
    end if;
  end loop;
  return accepted;
end;
$$;
revoke all on function public.lab_record_play_start_list_v1(text,uuid[]) from public, anon, authenticated;
grant execute on function public.lab_record_play_start_list_v1(text,uuid[]) to anon;
notify pgrst, 'reload schema';
commit;
