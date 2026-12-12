-- Test the real PostgreSQL functions using a temporary fixture. Discard all writes.
-- Use a disposable PostgreSQL database with the matching game configuration.
begin;
create temp table qa_measure(game text, checked int, err text) on commit drop;
do $qa$
declare g record; s uuid; p uuid; id uuid; first_id uuid;first_play uuid; x jsonb; r record; version text:='qa-rank-rollback';nm text; oldscore int; points int; init int; initial_best int; expected int;
begin
 for g in select game_slug,score_order from public.games where submission_mode='shared' and is_active order by game_slug loop
 begin
  nm:='qr'||left(md5(gen_random_uuid()::text),12);
  for i in 1..2 loop
   points:=case when g.game_slug='takkeu' then 0 when g.score_order='asc' then 3-i else i end;
   s:=gen_random_uuid();id:=gen_random_uuid();
   if i=1 then first_id:=id; init:=points;end if;
   set local role anon;
   x:=public.start_game_play_v1(s,nm,g.game_slug,version);
   p:=(x->>'play_id')::uuid;
   if x->>'accepted' is distinct from 'true' or p is null then raise exception 'start %',x->>'reason'; end if;
   if i=1 then first_play:=p;end if;
   x:=public.start_game_play_v1(s,nm,g.game_slug,version);
   if (x->>'play_id')::uuid is distinct from p then raise exception 'start retry';end if;
   for k in 1..2 loop
    x:=public.finish_game_play_v1(p,nm,g.game_slug,'retire',1,points,version,points);
    if x->>'accepted' is distinct from 'true' then raise exception 'finish %',x->>'reason';end if;
   end loop;
   for k in 1..2 loop
    select * into strict r from public.submit_score_idempotent_v1(p,id,nm,g.game_slug,points,version);
    if r.accepted is not true or r.was_duplicate is distinct from (k=2) or r.result_play_count is distinct from i or r.result_first_score is distinct from init or r.result_best_score is distinct from points then raise exception 'score mismatch';end if;
   end loop;
   reset role;
  end loop;
  set local role anon;
  select * into strict r from public.submit_score_idempotent_v1(first_play,first_id,nm,g.game_slug,init,version);
  reset role;
  if r.was_duplicate is not true or r.result_play_count<>1 or
     (select count(*) from private.game_play_sessions where normalized_name=nm and game_slug=g.game_slug)<>2 or
     (select count(*) from public.score_runs where normalized_name=nm and game_slug=g.game_slug)<>2 or
     not exists(select from public.game_scores where normalized_name=nm and game_slug=g.game_slug and play_count=2 and best_score=points and first_score=init)
   then raise exception 'out-of-order replay';end if;
  insert into qa_measure values(g.game_slug,2,null);
 exception when others then insert into qa_measure values(g.game_slug,0,left(sqlerrm,70));end;
 end loop;
end $qa$;
select jsonb_build_object('modes',count(*),'passed',count(*) filter(where checked=2),'accepted',sum(checked),'failures',jsonb_agg(v) filter(where checked=0)) from qa_measure v;
do $assert$
begin
 if exists(select from qa_measure where checked<>2) or not exists(select from qa_measure)
 then raise exception 'shared replay check failed'; end if;
end $assert$;
rollback;
