with input as (
 select id, slug, day from jsonb_to_recordset($1::jsonb) as p(id uuid, slug text, day date)
), one_per_id as (
 select id, min(slug) as slug, min(day) as day,
   bool_or(id is null or slug is null or day is null or not isfinite(day)) as malformed,
   count(distinct (slug,day)) > 1 as contradictory
 from input group by id
), classified as (
 select q.id,q.slug,q.day,case
  when q.malformed then 'invalid'
  when q.contradictory then 'conflict'
  when k.id is not null then case
   when (q.slug,q.day) is distinct from (k.slug,k.day) then 'conflict'
   when k.credited then 'already-credited' else 'already-covered' end
  when a.id is not null and (q.slug<>a.slug or q.day<>a.day) then 'conflict'
  when a.disposition='baseline' then 'covered'
  when a.disposition='new' then 'eligible'
  else 'hold'
 end as state
 from one_per_id q left join migration_authority a on a.id=q.id
 left join migration_settled k on k.id=q.id
), applied as (
 insert into migration_settled
 select id,slug,day,state='eligible' from classified where state in ('eligible','covered')
 on conflict(id) do nothing returning id,credited
)
select c.id,case when a.id is not null then case when a.credited then 'added' else 'already-covered' end
  when c.state in ('eligible','covered') then 'hold' else c.state end as outcome
from classified c left join applied a on a.id=c.id order by c.id
