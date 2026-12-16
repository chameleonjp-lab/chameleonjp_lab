-- Candidate for receiver-only.sql, not the generic batch reader migration.
-- No grant, activation, catalog write or refresh here.
begin;
create function private.spinner_document(doc jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  today date := ((doc->>'generated_at')::timestamptz at time zone 'Asia/Tokyo')::date;
  totals jsonb;
  k text;
  section text;
begin
  if not exists(select from private.lab_play_batch_modes_v1 where game_slug='head_spinner') then
    raise exception 'Missing mode';
  end if;
  if today is null or (doc#>>'{stats,head_spinner,total_play_count}')::bigint is distinct from 0
      or exists(select from jsonb_array_elements(doc->'monthly') m
                where m->>'game_slug'='head_spinner' and (m->>'play_count')::bigint<>0) then
    raise exception 'Expected fresh zero legacy counts, no overlapping reader';
  end if;
  select jsonb_build_object(
    'total_plays',coalesce(sum(play_count),0),
    'today_plays',coalesce(sum(play_count) filter(where play_day=today),0),
    'last_7_plays',coalesce(sum(play_count) filter(where play_day>=today-6),0),
    'last_30_plays',coalesce(sum(play_count) filter(where play_day>=today-29),0))
    into totals from private.lab_play_batch_days_v1
    where game_slug='head_spinner' and play_day<=today;
  doc := jsonb_set(doc,'{stats,head_spinner}',jsonb_build_object('total_play_count',totals->'total_plays'));
  foreach section in array array['summary','measured_summary'] loop
    for k in select jsonb_object_keys(totals) loop
      doc := jsonb_set(doc,array[section,k],to_jsonb((doc->section->>k)::bigint+(totals->>k)::bigint));
    end loop;
  end loop;
  return jsonb_set(doc,'{monthly}',coalesce((select jsonb_agg(m) from jsonb_array_elements(doc->'monthly') m
      where m->>'game_slug'<>'head_spinner'),'[]'::jsonb) ||
      jsonb_build_array(jsonb_build_object('game_slug','head_spinner','play_count',totals->'last_30_plays')));
end $$;
revoke all on function private.spinner_document(jsonb) from public, anon, authenticated;
commit;
