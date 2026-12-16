// Generate a reviewable proposal from the checked-in refresh. No network, no DB connection.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

export async function candidate() {
  const source=await readFile(new URL('../../sql/lab-public-stats-snapshot-v1.sql',import.meta.url),'utf8');
  if(createHash('sha256').update(source).digest('hex')!=='1493120f5b4a67c32287e21a12788505ff079f0ae477645d1558cb918b9ebaf6')
    throw Error('Review changed snapshot function before generating');
  // Keep all other readers intact. A registered batch-only game never needs player_count.
  return source.replace('begin;',`begin;
alter table private.lab_counted_starts_v1 add constraint spinner_batch_only
  check (game_slug <> 'head_spinner') not valid;
alter table private.lab_counted_starts_v1 validate constraint spinner_batch_only;`)
    .replace('    case g.game_slug',`    if g.game_slug='head_spinner' then
      if (select legacy_play_count from private.lab_counted_start_modes_v1 where game_slug=g.game_slug)
          is distinct from 0 then raise exception 'Expected zero legacy mode'; end if;
      stats := stats || jsonb_build_object(g.game_slug,jsonb_build_object('total_play_count',0));
      continue;
    end if;
    case g.game_slug`)
    .replace('  insert into private.lab_public_stats_snapshot_v1',`  if stats ? 'head_spinner' then
    result := private.spinner_document(result);
  end if;
  insert into private.lab_public_stats_snapshot_v1`);
}
if (import.meta.url===pathToFileURL(process.argv[1]).href) process.stdout.write(await candidate());
