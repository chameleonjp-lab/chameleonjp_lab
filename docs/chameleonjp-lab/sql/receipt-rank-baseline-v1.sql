-- Derived only from existing accepted plays. No extra copy of scores or names.
alter table private.lab_operator_rank_locators_v1 add column receipt_digest bytea
  check(receipt_digest is null or (not archived and octet_length(receipt_digest)=32));

create function private.lab_subject_v1(g text,n text) returns text
language sql immutable strict parallel safe set search_path='' as $$
  select encode(sha256(convert_to(g,'UTF8') || decode('00','hex') || convert_to(n,'UTF8')),'hex')
$$;

create function private.lab_score_digest_v1(s public.game_scores) returns bytea
language sql stable strict set search_path='' set timezone='UTC' as $$
  select sha256(convert_to(to_jsonb(s)::text,'UTF8'))
$$;

create function private.lab_receipt_score_v1(g text, player text)
returns setof public.game_scores language sql stable set search_path='' as $$
  with source as (
    select r.normalized_name,r.game_slug,t.display_name,r.score,r.created_at,r.id
    from public.score_runs r
    join private.game_play_sessions t on t.play_id=r.play_id and t.game_slug=r.game_slug
      and t.normalized_name=r.normalized_name and t.submission_id=r.submission_id
    where r.game_slug=g and g in ('mojisu_mahou','takkeu')
      and (player is null or r.normalized_name=player)
    union all
    select e.normalized_name,e.game_slug,e.display_name,e.score,e.created_at,e.id
    from public.game_play_events e
    where e.game_slug=g and g='sainome_300_seconds'
      and e.ranking_score is null and e.score=0 and e.result_type='retire'
      and (player is null or e.normalized_name=player)
  )
  select normalized_name,game_slug,(array_agg(display_name order by id desc))[1],
    max(score),count(*)::int,(array_agg(created_at order by score desc,id))[1],
    (array_agg(created_at order by id desc))[1],(array_agg(score order by id))[1],
    (array_agg(created_at order by id))[1],0,0,'normal'::text,null::text,null::timestamptz
  from source group by game_slug,normalized_name
$$;

create function private.lab_scores_for_read_v1(g text,player text default null)
returns setof public.game_scores language sql stable set search_path='' as $$
  select s.* from public.game_scores s where s.game_slug=g and (player is null or s.normalized_name=player)
  union all
  select s.* from private.lab_receipt_score_v1(g,player) s
    join private.lab_operator_rank_locators_v1 l on l.subject_sha256=private.lab_subject_v1(g,s.normalized_name)
  where g in ('mojisu_mahou','takkeu','sainome_300_seconds') and l.receipt_digest is not null
    and not exists (select from public.game_scores live where live.game_slug=g and live.normalized_name=s.normalized_name)
$$;

-- All mutating entry points acquire the same single-subject row before adding a new play.
-- A changed or missing source fails the transaction instead of restarting that person's total.
create function private.lab_resume_score_v1(g text,player text) returns void
language plpgsql set search_path='' as $$
declare
  subject text;
  expected bytea;
  restored public.game_scores;
begin
  if g not in ('mojisu_mahou','takkeu','sainome_300_seconds') then return; end if;
  subject:=private.lab_subject_v1(g,player);
  select receipt_digest into expected from private.lab_operator_rank_locators_v1
    where subject_sha256=subject and receipt_digest is not null for update;
  if not found then return; end if;
  select * into strict restored from private.lab_receipt_score_v1(g,player);
  if private.lab_score_digest_v1(restored) is distinct from expected then
    raise exception 'ranking baseline has changed' using errcode='PT503';
  end if;
  insert into public.game_scores select restored.*;
  update private.lab_operator_rank_locators_v1 set receipt_digest=null where subject_sha256=subject;
end $$;
revoke all on function private.lab_subject_v1(text,text),private.lab_score_digest_v1(public.game_scores),
  private.lab_receipt_score_v1(text,text),private.lab_scores_for_read_v1(text,text),
  private.lab_resume_score_v1(text,text) from public,anon,authenticated,service_role;

-- Apply edits only to the reviewed receiver and reader definitions. Keep the original
-- argument names, owner, ACLs, validation, moderation, rate limits and locking.
do $patch$
declare
  row_spec record;
  definition text;
  proc_id regprocedure;
  original text;
begin
  for row_spec in select * from (values
    ('private.get_game_player_counts_v1(text)','992cc9dad3326b1d88b53d1c04098d9e',
     'from public.game_scores as gs','from private.lab_scores_for_read_v1(lower(btrim(p_game_slug))) as gs'),
    ('public.get_player_score_summary_with_metadata(text,text)','68a7166dd12b1b052c8abe330d3b662e',
     'from public.game_scores gs','from private.lab_scores_for_read_v1(p_game_slug,p_normalized_name) gs'),
    ('public.get_takkeu_player_position_v1(text)','96e9253a8d325c880a325a77a2327e9f',
     'from public.game_scores as gs','from private.lab_scores_for_read_v1(''takkeu'') as gs'),
    ('public.get_best_score_ranking(text,integer)','70ef4f16114b3d80c1106d5c4264929d',
     'from public.game_scores as gs','from private.lab_scores_for_read_v1(lower(btrim(p_game_slug))) as gs'),
    ('public.get_first_try_ranking(text,integer)','0786ce63337dea8b26dcdd8f5b9b376a',
     'from public.game_scores as gs','from private.lab_scores_for_read_v1(lower(btrim(p_game_slug))) as gs'),
    ('public.get_game_ranking(text,integer)','6775c988e224978465b107134c18c70b',
     'from public.game_scores gs','from private.lab_scores_for_read_v1(p_game_slug) gs'),
    ('public.get_best_score_ranking_with_metadata(text,integer)','061b55d1c52b2c928c9355cf7902e946',
     'from public.game_scores gs','from private.lab_scores_for_read_v1(p_game_slug) gs'),
    ('public.get_first_try_ranking_with_metadata(text,integer)','b1f1b56ecccb48f58906dad06081182e',
     'from public.game_scores gs','from private.lab_scores_for_read_v1(p_game_slug) gs'),
    ('public.record_game_play(text,text,text,text)','e85d04acd228d60d901376072f2e3cd6',
     '    insert into public.game_play_events (',E'    perform private.lab_resume_score_v1(v_game_slug,v_normalized_name);\n    insert into public.game_play_events ('),
    ('public.submit_score_unverified(text,text,integer,text)','52a460f049a10ed90a2853f4c115b544',
     '  if p_game_slug = ''sainome_300_seconds'' then',E'  perform private.lab_resume_score_v1(p_game_slug,v_normalized_name);\n  if p_game_slug = ''sainome_300_seconds'' then'),
    ('public.submit_score_idempotent_v1(uuid,uuid,text,text,integer,text)','3eaa4aebe11439f24e1d19bf9810fbd4',
     '  insert into public.score_runs (',E'  perform private.lab_resume_score_v1(v_game_slug,v_normalized_name);\n  insert into public.score_runs (')
  ) as spec(signature,expected,needle,replacement)
  loop
    proc_id:=row_spec.signature::regprocedure;
    select pg_get_functiondef(oid),prosrc into definition,original from pg_proc where oid=proc_id;
    if md5(original) is distinct from row_spec.expected or strpos(original,row_spec.needle)=0 then
      raise exception 'unexpected ranking function %',row_spec.signature;
    end if;
    definition:=replace(definition,row_spec.needle,row_spec.replacement);
    if row_spec.signature like 'public.submit_score_idempotent_v1(%' then
      definition:=replace(definition,E'from public.game_scores\n    where normalized_name',
        E'from private.lab_scores_for_read_v1(v_game_slug,v_normalized_name)\n    where normalized_name');
      definition:=replace(definition,E'from public.game_scores\n      where normalized_name',
        E'from private.lab_scores_for_read_v1(v_game_slug,v_normalized_name)\n      where normalized_name');
      if regexp_count(definition,'from private.lab_scores_for_read_v1')<>2 then raise exception 'duplicate paths changed'; end if;
    end if;
    if row_spec.signature like '%ranking_with_metadata(%' then
      definition:=replace(definition,'limit p_limit','limit least(100,greatest(coalesce(p_limit,10),0))');
    end if;
    execute definition;
  end loop;
end $patch$;

-- Keep the unrestricted view only for private operator exports. Use the exact
-- existing tiebreakers and include genuine first additions since Tokyo midnight.
do $operator$
declare
  original regprocedure:='lab_ranking_private.board_page(text,text,integer,integer)'::regprocedure;
  definition text;
begin
  if (select md5(prosrc) from pg_proc where oid=original) is distinct from 'd52ef7222fc00c2952d29e47fb4a89a6' then
    raise exception 'ranking definition has changed';
  end if;
  definition:=pg_get_functiondef(original);
  execute replace(replace(definition,'lab_ranking_private.board_page','private.lab_operator_board_page_v1'),'SECURITY DEFINER','SECURITY INVOKER');
  execute replace(definition,'  from ranked as r', $view$  from (
    select ranked.*, row_number() over(order by place,updated_at,display_name,normalized_name) as position_no
    from ranked
  ) as r
  where lower(btrim(p_game_slug)) not in ('mojisu_mahou','takkeu','sainome_300_seconds')
     or r.position_no<=100
     or exists (
       select from public.game_scores s
       where s.game_slug=lower(btrim(p_game_slug)) and s.normalized_name=r.normalized_name
         and s.first_score_at >= date_trunc('day',now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo'
     )
     or (r.first_score is null and r.updated_at >= date_trunc('day',now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo'
       and not exists (
         select from private.game_play_sessions ps where ps.game_slug=lower(btrim(p_game_slug))
           and ps.normalized_name=r.normalized_name and ps.started_at < date_trunc('day',now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo'
       ))$view$);
end $operator$;
revoke all on function private.lab_operator_board_page_v1(text,text,integer,integer) from public,anon,authenticated,service_role;
