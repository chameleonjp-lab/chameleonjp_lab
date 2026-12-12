-- Use accepted receipts for lookup. The private reader functions are only called by the
-- existing validated write paths, public top pages and owner-only exports.
create function private.lab_midnight_v1() returns timestamptz language sql stable set search_path='' as $$
  select date_trunc('day',now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo'
$$;

-- Two old first scores do not follow start order. Mark the receipts carrying
-- the accepted first score and latest display name. Do not copy score data.
alter table private.elevator_jump_receipts_v1
 add column first_source boolean not null default false,
 add column aggregate_updated_at timestamptz;
with sources as (
 select r.play_id,
  row_number() over(partition by b.game_slug,b.normalized_name
   order by (b.first_score=(r.payload->>3)::int) desc,s.started_at,r.play_id) fi,
  row_number() over(partition by b.game_slug,b.normalized_name
   order by (b.display_name=r.payload->>2) desc,s.started_at desc,r.play_id desc) la,
  b.first_score=(r.payload->>3)::int first_match,b.display_name=r.payload->>2 last_match,b.updated_at
 from private.elevator_jump_receipts_v1 r
 join private.lab_counted_starts_v1 s on s.play_id=r.play_id and s.game_slug=r.payload->>0
 join private.elevator_jump_bests_v1 b on b.game_slug=s.game_slug and b.normalized_name=public.normalize_player_name(r.payload->>2)
)
update private.elevator_jump_receipts_v1 r
 set first_source=(v.fi=1 and v.first_match),aggregate_updated_at=case when v.la=1 and v.last_match then v.updated_at end
 from sources v where v.play_id=r.play_id and (v.fi=1 or v.la=1);

create function private.lab_lift_receipts_v1(g text,n text default null)
returns setof private.elevator_jump_bests_v1 language sql stable set search_path='' as $$
 select g,public.normalize_player_name(r.payload->>2),
  (array_agg(r.payload->>2 order by r.aggregate_updated_at desc nulls last,r.play_id))[1],
  max((r.payload->>3)::int) filter(where r.first_source), max((r.payload->>3)::int),count(*)::int,
  max(r.aggregate_updated_at),'normal'::text
 from private.elevator_jump_receipts_v1 r
 where r.payload->>0=g and (n is null or n=public.normalize_player_name(r.payload->>2))
 group by public.normalize_player_name(r.payload->>2)
 having count(*) filter(where r.first_source)=1 and max(r.aggregate_updated_at) is not null
$$;
create function private.lab_lift_read_v1(g text)
returns setof private.elevator_jump_bests_v1 language sql stable set search_path='' as $$
 select b.* from private.elevator_jump_bests_v1 b where b.game_slug=g
 union all select r.* from private.lab_lift_receipts_v1(g) r
 where g in ('elevator_jump_hard_ej6_lift5','elevator_jump_normal_ej6_lift5')
 and not exists(select from private.elevator_jump_bests_v1 b where b.game_slug=g and b.normalized_name=r.normalized_name)
$$;
do $check$
begin
 if exists(
  select * from private.elevator_jump_bests_v1 except all
  select r.* from unnest(array['elevator_jump_hard_ej6_lift5','elevator_jump_normal_ej6_lift5']) g
   cross join lateral private.lab_lift_receipts_v1(g) r
 ) then raise exception 'unmatched elevator receipt'; end if;
end $check$;

create function ikagetto_ranking_private.lab_ika_plays_v1()
returns setof ikagetto_ranking_private.best_scores language sql stable set search_path='' as $$
 select distinct on(r.mode,r.normalized_name) r.mode,r.normalized_name,r.display_name,r.score,r.length_meters,r.weight_kg,r.elapsed_ms
 from ikagetto_ranking_private.runs r
 where r.normalized_name is not null and r.score is not null and r.finished_at is not null
 order by r.mode,r.normalized_name,r.score desc,(r.length_meters is null),r.finished_at,r.run_id
$$;
create function ikagetto_ranking_private.lab_ika_read_v1()
returns setof ikagetto_ranking_private.best_scores language sql stable set search_path='' as $$
 select b.* from ikagetto_ranking_private.best_scores b
 union all select r.* from ikagetto_ranking_private.lab_ika_plays_v1() r
 where not exists(select from ikagetto_ranking_private.best_scores b where b.mode=r.mode and b.normalized_name=r.normalized_name)
$$;
create function private.lab_kam_plays_v1()
returns setof private.kamereoru_bests language sql stable set search_path='' as $$
 select distinct on(r.name_key) r.name_key,r.display_name,r.play_id,r.buildings,r.rank_avg,r.official_at
 from private.kamereoru_results r where r.status='official' and r.buildings>=1
 order by r.name_key,r.buildings desc,r.rank_avg desc,r.official_at,r.play_id
$$;
create function private.lab_kam_today_v1() returns setof text language sql stable set search_path='' as $$
 select r.name_key from private.kamereoru_results r where r.status='official' and r.buildings>=1
 group by r.name_key having min(r.official_at)>=private.lab_midnight_v1()
$$;
create function private.lab_kam_board_v1()
returns table(pos int,standing int,name_key text,display_name text,buildings int,rank_avg int)
language sql stable set search_path='' as $$
 select row_number() over(order by b.buildings desc,b.rank_avg desc,b.name_key collate "C")::int,
   rank() over(order by b.buildings desc,b.rank_avg desc)::int,b.name_key,b.display_name,b.buildings,b.rank_avg
 from private.lab_kam_plays_v1() b where not exists(
  select from private.kamereoru_clear_ordinals o where o.name_key=b.name_key)
$$;
revoke all on function private.lab_midnight_v1(),private.lab_lift_receipts_v1(text,text),
 private.lab_lift_read_v1(text),ikagetto_ranking_private.lab_ika_plays_v1(),ikagetto_ranking_private.lab_ika_read_v1(),private.lab_kam_plays_v1(),
 private.lab_kam_today_v1(),private.lab_kam_board_v1() from public,anon,authenticated,service_role;
do $patch$
declare f text; id regprocedure;
begin
  id:='private.get_game_player_counts_v1(text)'::regprocedure;
  if (select md5(prosrc) from pg_proc where oid=id) is distinct from '6645f0dd995cd730068ec482aa03931c' then raise exception 'definition changed %',id; end if;
  f:=pg_get_functiondef(id);
  if strpos(f,$find$from private.elevator_jump_bests_v1 ej$find$)=0 then raise exception 'missing edit % #0',id; end if;
  f:=replace(f,$find$from private.elevator_jump_bests_v1 ej$find$,$edit$from private.lab_lift_read_v1(lower(btrim(p_game_slug))) ej$edit$);
  execute f;
  id:='lab_ranking_private.elevator_jump_finish_v1(uuid,text,text,text,integer,integer,text)'::regprocedure;
  if (select md5(prosrc) from pg_proc where oid=id) is distinct from '6dedd7a7c53f3e7d72987461eda25f44' then raise exception 'definition changed %',id; end if;
  f:=pg_get_functiondef(id);
  if strpos(f,$find$    insert into private.elevator_jump_bests_v1 as best$find$)=0 then raise exception 'missing edit % #0',id; end if;
  f:=replace(f,$find$    insert into private.elevator_jump_bests_v1 as best$find$,$edit$    perform pg_advisory_xact_lock(hashtextextended(p_game_slug||':'||player_name,0));
    if not exists(select from private.elevator_jump_bests_v1 b where b.game_slug=p_game_slug and b.normalized_name=player_name) then
      insert into private.elevator_jump_bests_v1 select r.* from private.lab_lift_receipts_v1(p_game_slug,player_name) r;
    end if;
    insert into private.elevator_jump_bests_v1 as best$edit$);
  if strpos(f,$find$insert into private.elevator_jump_receipts_v1 values (p_play_id, request);$find$)=0 then raise exception 'missing edit % #1',id; end if;
  f:=replace(f,$find$insert into private.elevator_jump_receipts_v1 values (p_play_id, request);$find$,$edit$insert into private.elevator_jump_receipts_v1(play_id,payload,first_source,aggregate_updated_at)
      select p_play_id,request,b.play_count=1,b.updated_at from private.elevator_jump_bests_v1 b
      where b.game_slug=p_game_slug and b.normalized_name=player_name;
    if not found then raise exception 'missing elevator result'; end if;$edit$);
  execute f;
  id:='ikagetto_ranking_private.finish_run_with_metrics(uuid,integer,integer,integer,integer,boolean)'::regprocedure;
  if (select md5(prosrc) from pg_proc where oid=id) is distinct from '0440a7b4e3a8fd1b21f2e3f43ec5622b' then raise exception 'definition changed %',id; end if;
  f:=pg_get_functiondef(id);
  if strpos(f,$find$      INSERT INTO ikagetto_ranking_private.best_scores AS b$find$)=0 then raise exception 'missing edit % #0',id; end if;
  f:=replace(f,$find$      INSERT INTO ikagetto_ranking_private.best_scores AS b$find$,$edit$      PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_mode||':'||v_normalized_name,0));
      INSERT INTO ikagetto_ranking_private.best_scores
        SELECT r.mode,r.normalized_name,r.display_name,r.score,r.length_meters,r.weight_kg,r.elapsed_ms
        FROM ikagetto_ranking_private.runs r WHERE r.mode=v_mode AND r.normalized_name=v_normalized_name
          AND r.finished_at IS NOT NULL AND r.score IS NOT NULL AND r.run_id<>p_run_id
          AND NOT EXISTS(SELECT FROM ikagetto_ranking_private.best_scores b WHERE b.mode=v_mode AND b.normalized_name=v_normalized_name)
        ORDER BY r.score DESC,(r.length_meters IS NULL),r.finished_at,r.run_id LIMIT 1 ON CONFLICT DO NOTHING;
      INSERT INTO ikagetto_ranking_private.best_scores AS b$edit$);
  if strpos(f,$find$FROM ikagetto_ranking_private.best_scores AS b$find$)=0 then raise exception 'missing edit % #1',id; end if;
  f:=replace(f,$find$FROM ikagetto_ranking_private.best_scores AS b$find$,$edit$FROM ikagetto_ranking_private.lab_ika_read_v1() AS b$edit$);
  execute f;
  id:='ikagetto_ranking_private.stats()'::regprocedure;
  if (select md5(prosrc) from pg_proc where oid=id) is distinct from '9b419ac6d104674d132a4542b69bd973' then raise exception 'definition changed %',id; end if;
  f:=pg_get_functiondef(id);
  if strpos(f,$find$FROM ikagetto_ranking_private.best_scores AS b$find$)=0 then raise exception 'missing edit % #0',id; end if;
  f:=replace(f,$find$FROM ikagetto_ranking_private.best_scores AS b$find$,$edit$FROM ikagetto_ranking_private.lab_ika_read_v1() AS b$edit$);
  execute f;
  id:='ikagetto_ranking_private.board(text,integer)'::regprocedure;
  if (select md5(prosrc) from pg_proc where oid=id) is distinct from 'c0fed9f12d6e37e566baa363b5dd056d' then raise exception 'definition changed %',id; end if;
  f:=pg_get_functiondef(id);
  if strpos(f,$find$FROM ikagetto_ranking_private.best_scores AS b$find$)=0 then raise exception 'missing edit % #0',id; end if;
  f:=replace(f,$find$FROM ikagetto_ranking_private.best_scores AS b$find$,$edit$FROM ikagetto_ranking_private.lab_ika_read_v1() AS b$edit$);
  execute f;
  id:='ikagetto_ranking_private.fishing_board_with_metrics(integer)'::regprocedure;
  if (select md5(prosrc) from pg_proc where oid=id) is distinct from '247e9d9931b58e62b3b683911f214ec6' then raise exception 'definition changed %',id; end if;
  f:=pg_get_functiondef(id);
  if strpos(f,$find$FROM ikagetto_ranking_private.best_scores AS b$find$)=0 then raise exception 'missing edit % #0',id; end if;
  f:=replace(f,$find$FROM ikagetto_ranking_private.best_scores AS b$find$,$edit$FROM ikagetto_ranking_private.lab_ika_read_v1() AS b$edit$);
  execute f;
  id:='ikagetto_ranking_private.board_page(text,integer,integer)'::regprocedure;
  if (select md5(prosrc) from pg_proc where oid=id) is distinct from '8e72d7cfb04524aadf5f5b02e8fdf916' then raise exception 'definition changed %',id; end if;
  f:=pg_get_functiondef(id);
  if strpos(f,$find$FROM ikagetto_ranking_private.best_scores AS b$find$)=0 then raise exception 'missing edit % #0',id; end if;
  f:=replace(f,$find$FROM ikagetto_ranking_private.best_scores AS b$find$,$edit$FROM ikagetto_ranking_private.lab_ika_read_v1() AS b$edit$);
  execute replace(replace(f,'ikagetto_ranking_private.board_page','private.lab_operator_ika_v1'),'SECURITY DEFINER','SECURITY INVOKER');
  revoke all on function private.lab_operator_ika_v1(text,integer,integer) from public,anon,authenticated,service_role;
  if strpos(f,$find$    ), page AS ($find$)=0 then raise exception 'missing edit % #1',id; end if;
  f:=replace(f,$find$    ), page AS ($find$,$edit$    ), standings AS ($edit$);
  if strpos(f,$find$      ORDER BY e.score DESC, e.normalized_name LIMIT (p_limit + 1) OFFSET p_offset$find$)=0 then raise exception 'missing edit % #2',id; end if;
  f:=replace(f,$find$      ORDER BY e.score DESC, e.normalized_name LIMIT (p_limit + 1) OFFSET p_offset$find$,$edit$    ), page AS (
      SELECT x.* FROM (SELECT e.*,row_number() over(order by e.score desc,e.normalized_name) pos FROM standings e) x
      WHERE x.pos<=100 OR x.normalized_name IN (
        SELECT r.normalized_name FROM ikagetto_ranking_private.runs r WHERE r.mode=p_mode AND r.score IS NOT NULL
        GROUP BY r.normalized_name HAVING min(r.finished_at)>=(date_trunc('day',now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo'))
      ORDER BY x.score DESC,x.normalized_name LIMIT (p_limit + 1) OFFSET p_offset$edit$);
  execute f;
  id:='private.kamereoru_rank_of(text)'::regprocedure;
  if (select md5(prosrc) from pg_proc where oid=id) is distinct from 'daefdac96399a94bc61b9f6154c07ae8' then raise exception 'definition changed %',id; end if;
  f:=pg_get_functiondef(id);
  if strpos(f,$find$from private.kamereoru_bests$find$)=0 then raise exception 'missing edit % #0',id; end if;
  f:=replace(f,$find$from private.kamereoru_bests$find$,$edit$from private.lab_kam_plays_v1()$edit$);
  execute f;
  id:='private.kamereoru_rebuild_ranking()'::regprocedure;
  if (select md5(prosrc) from pg_proc where oid=id) is distinct from '147628eda7e6955157e010ec73cec989' then raise exception 'definition changed %',id; end if;
  f:=pg_get_functiondef(id);
  if strpos(f,$find$from private.kamereoru_bests b$find$)=0 then raise exception 'missing edit % #0',id; end if;
  f:=replace(f,$find$from private.kamereoru_bests b$find$,$edit$from private.lab_kam_plays_v1() b$edit$);
  if strpos(f,$find$ row_number() over (order by x.rnk, x.name_key collate "C"),
    x.rnk, x.name_key, x.display_name, x.buildings, x.rank_avg
  from (
    select b.name_key, b.display_name, b.buildings, b.rank_avg,
      rank() over (order by b.buildings desc, b.rank_avg desc) as rnk
    from private.lab_kam_plays_v1() b
    where not exists (
      select 1 from private.kamereoru_clear_ordinals o where o.name_key = b.name_key
    )
  ) x;

$find$)=0 then raise exception 'missing edit % #1',id; end if;
  f:=replace(f,$find$ row_number() over (order by x.rnk, x.name_key collate "C"),
    x.rnk, x.name_key, x.display_name, x.buildings, x.rank_avg
  from (
    select b.name_key, b.display_name, b.buildings, b.rank_avg,
      rank() over (order by b.buildings desc, b.rank_avg desc) as rnk
    from private.lab_kam_plays_v1() b
    where not exists (
      select 1 from private.kamereoru_clear_ordinals o where o.name_key = b.name_key
    )
  ) x;

$find$,$edit$ x.pos,x.standing,x.name_key,x.display_name,x.buildings,x.rank_avg
    from private.lab_kam_board_v1() x where x.pos<=100 or x.name_key in(select private.lab_kam_today_v1());

$edit$);
  execute f;
  id:='lab_ranking_private.play_summary_v1()'::regprocedure;
  if (select md5(prosrc) from pg_proc where oid=id) is distinct from '35c1be0eff088a05dc6a60e363914f92' then raise exception 'definition changed %',id; end if;
  f:=pg_get_functiondef(id);
  if strpos(f,$find$from private.kamereoru_bests$find$)=0 then raise exception 'missing edit % #0',id; end if;
  f:=replace(f,$find$from private.kamereoru_bests$find$,$edit$from private.lab_kam_plays_v1()$edit$);
  if strpos(f,$find$from ikagetto_ranking_private.best_scores$find$)=0 then raise exception 'missing edit % #1',id; end if;
  f:=replace(f,$find$from ikagetto_ranking_private.best_scores$find$,$edit$from ikagetto_ranking_private.lab_ika_read_v1()$edit$);
  execute f;
  id:='lab_ranking_private.chinchiro_board_v1(text,integer,integer)'::regprocedure;
  if (select md5(prosrc) from pg_proc where oid=id) is distinct from '9eb580cadc01551f543d62761d1df951' then raise exception 'definition changed %',id; end if;
  f:=pg_get_functiondef(id);
  execute replace(replace(f,'lab_ranking_private.chinchiro_board_v1','private.lab_operator_chinchiro_v1'),'SECURITY DEFINER','SECURITY INVOKER');
  revoke all on function private.lab_operator_chinchiro_v1(text,integer,integer) from public,anon,authenticated,service_role;
  if strpos(f,$find$from ranked order by place, player_name collate "C"$find$)=0 then raise exception 'missing edit % #0',id; end if;
  f:=replace(f,$find$from ranked order by place, player_name collate "C"$find$,$edit$from (select ranked.*,row_number() over(order by place,player_name collate "C") pos from ranked) ranked
    where pos<=100 or player_name in (
      select r.player_name from private.chinchiro_results_v1 r join private.lab_counted_starts_v1 s using(play_id)
      group by r.player_name having min(s.started_at)>=private.lab_midnight_v1())
    order by place, player_name collate "C"$edit$);
  execute f;
  id:='lab_ranking_private.board_page(text,text,integer,integer)'::regprocedure;
  if (select md5(prosrc) from pg_proc where oid=id) is distinct from '78c16b139d4771d8037bd7e803e94fe2' then raise exception 'definition changed %',id; end if;
  f:=pg_get_functiondef(id);
  if strpos(f,$find$where lower(btrim(p_game_slug)) not in ('mojisu_mahou','takkeu','sainome_300_seconds')
     or r.position_no<=100$find$)=0 then raise exception 'missing edit % #0',id; end if;
  f:=replace(f,$find$where lower(btrim(p_game_slug)) not in ('mojisu_mahou','takkeu','sainome_300_seconds')
     or r.position_no<=100$find$,$edit$where r.position_no<=100
     or r.normalized_name in (
       select public.normalize_player_name(e.payload->>2) from private.elevator_jump_receipts_v1 e
       join private.lab_counted_starts_v1 s using(play_id)
       where s.game_slug=lower(btrim(p_game_slug)) and s.game_slug in ('elevator_jump_normal_ej6_lift5','elevator_jump_hard_ej6_lift5')
       group by public.normalize_player_name(e.payload->>2) having min(s.started_at)>=private.lab_midnight_v1()
       union all
       select 'tw-'||md5(coalesce(a.canonical_player_id,t.player_id)::text) from private.tsunawataru_named_runs_v1 t
       left join private.tsunawataru_player_aliases_v1 a on a.device_player_id=t.player_id
       where lower(btrim(p_game_slug))='tsunawataru' group by coalesce(a.canonical_player_id,t.player_id)
       having min(t.started_at)>=private.lab_midnight_v1()
     )$edit$);
  if strpos(f,$find$or (r.first_score is null and r.updated_at$find$)=0 then raise exception 'missing edit % #1',id; end if;
  f:=replace(f,$find$or (r.first_score is null and r.updated_at$find$,$edit$or (r.first_score is null and lower(btrim(p_game_slug))<>'tsunawataru' and r.updated_at$edit$);
  execute f;
end $patch$;
grant execute on function ikagetto_ranking_private.lab_ika_plays_v1(),ikagetto_ranking_private.lab_ika_read_v1() to ikagetto_ranking_reader,ikagetto_ranking_executor;
