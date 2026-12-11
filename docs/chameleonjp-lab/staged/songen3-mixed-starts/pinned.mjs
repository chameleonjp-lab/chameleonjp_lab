import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const pins = [
  ['lab','docs/chameleonjp-lab/sql/songen3-online-ranking-v1.sql','90bb0eb9586f48643a5da740e2f4edab460bed757ee6e1632969ee5cc2795fcc'],
  ['game','supabase/migrations/202611270001_songen3_scoped_ranking_writer.sql','fcb80575af6a7a36e84251b43ffc113d73dd485667e9f07d2ddc5e325ab922a1'],
  ['game','supabase/migrations/202612070001_songen3_batch_start.sql','87bfdb0a53c2b6ef2be0b80da68c86191be49dcc64bb1c8d5e64c9f4454eb5bd'],
  ['lab','docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql','ff9290659cc6752936eb081296b82a8bc1e44f0eb33e0732d032b73f2b2df25e'],
  ['lab','docs/chameleonjp-lab/sql/20261128_lab_monthly_game_plays_v1.sql','08e737b1d8f081f534260672f3fe856a847b9296dc4b73e10ef9582872ee88f7'],
  ['lab','docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql','ed3e3ce9e5523f7cf03dda212d96e75899a50cd61fdc3ca7af4cb00c08522593'],
];
export async function readPinnedSources(lab,game) {
  if (!lab || !game) throw Error('Pass two LOCAL directories: LAB SQL checkout and SONGEN3 SQL checkout.');
  const roots={lab,game};
  const checked=await Promise.all(pins.map(async ([repo,file,sha])=>{
    const source=await readFile(resolve(roots[repo],file));
    assert.equal(createHash('sha256').update(source).digest('hex'),sha, `Wrong revision: ${repo}/${file}`);
    return source.toString('utf8');
  }));
  return [await readFile(new URL('fixture.sql',import.meta.url),'utf8'),...checked];
}
