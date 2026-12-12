-- Use a disposable PostgreSQL database seeded with current boards and receipts.
begin;
create temp table revcase(game text,ok boolean);
do $r$
declare g text; a timestamptz; b timestamptz; c timestamptz; id uuid; pl uuid; name_ text; f jsonb;
begin
 foreach g in array array['tsunawataru','elevator_jump_normal_ej6_lift5','elevator_jump_hard_ej6_lift5','takkeu'] loop
  id:=gen_random_uuid();pl:=gen_random_uuid();name_:='qa'||left(md5(id::text),10);
  set local role anon;
  a:=public.lab_common_score_revision_v1(g);
  for i in 1..2 loop
   if g='tsunawataru' then
    perform public.tsunawataru_start_v1(id,pl,name_,'rope-1');perform public.tsunawataru_finish_v1(id,pl,12,'rope-1');
   elsif g='takkeu' then
    f:=public.start_game_play_v1(id,name_,g,'qa-revision');
   else
    perform public.lab_record_play_start_v1(id,g);
    perform public.elevator_jump_finish_v1(id,name_,g,'ej-6/lift-5',0,0,'retire');
   end if;
   if i=1 then b:=public.lab_common_score_revision_v1(g);else c:=public.lab_common_score_revision_v1(g);end if;
  end loop;
  reset role;
  insert into revcase values(g,b>a and c=b);
 end loop;
end $r$;
do $assert$
begin
 if exists(select from revcase where ok is not true) or (select count(*) from revcase)<>4 then
  raise exception 'unexpected revision behavior';
 end if;
end $assert$;
rollback;
