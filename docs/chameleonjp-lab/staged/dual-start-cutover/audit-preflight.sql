-- No user data read. All rows must report ready before using overlap-audit.sql.
with required(relation) as (values
 ('private.iroate_guest_plays_v1'),
 ('private.ironarabe_guest_plays_v1'),
 ('private.lab_counted_starts_v1'),
 ('private.lab_start_receipt_jst_v1'),
 ('private.game_play_sessions')
), resolved as (
 select relation, pg_catalog.to_regclass(relation) as oid from required
)
select relation,
 case when oid is null then 'missing'
      when not coalesce(pg_catalog.has_schema_privilege('private','USAGE'),false)
        or not coalesce(pg_catalog.has_table_privilege(oid,'SELECT'),false) then 'unreadable'
      else 'ready' end as status
from resolved
order by relation;
