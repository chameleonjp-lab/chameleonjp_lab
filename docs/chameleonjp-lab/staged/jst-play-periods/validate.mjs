// Staged pure publisher validator. No I/O; not imported by the live publisher.
const slugPattern = /^[a-z0-9][a-z0-9_]{0,95}$/;
const validCount = n => Number.isSafeInteger(n) && n >= 0;
const dayMs = 86400000;
const hourMs = 3600000;
const tokyoDay = ms => Math.floor((ms + 9 * hourMs) / dayMs);
const isoTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;

export function validateRecentPlayPeriods(snapshot, expectedEligibleSlugs, nowMs, minimumCaptureMs) {
  const block = snapshot?.play_periods;
  const stamp = Date.parse(snapshot?.generated_at);
  const syntax = typeof snapshot?.generated_at === 'string' && snapshot.generated_at.match(isoTimestamp);
  const datePart = syntax && snapshot.generated_at.slice(0, 10);
  const validCalendarDate = datePart && new Date(datePart).toJSON()?.slice(0, 10) === datePart;
  if (snapshot?.schema_version !== 1 || block?.version !== 1 ||
      !validCalendarDate || Number(snapshot.generated_at.slice(11,13)) > 23 ||
      !Number.isFinite(stamp) || !Number.isFinite(nowMs) ||
      (minimumCaptureMs !== undefined && (!Number.isFinite(minimumCaptureMs) || stamp < minimumCaptureMs)) ||
      stamp < nowMs - 3 * hourMs || stamp > nowMs + 60000 ||
      block.generated_at !== snapshot.generated_at) {
    throw new Error('Missing, stale or mismatched period capture');
  }
  // A recent capture from yesterday cannot be today's period data after midnight.
  if (tokyoDay(stamp) !== tokyoDay(nowMs)) throw new Error('Period capture is not from the current JST day');
  const localMidnight = tokyoDay(stamp) * dayMs;
  const anchor = days => new Date(localMidnight - (days - 1) * dayMs).toISOString().slice(0,10);
  if (block.since_7_jst !== anchor(7) || block.since_30_jst !== anchor(30)) {
    throw new Error('Incorrect JST period anchors');
  }
  if (!Array.isArray(expectedEligibleSlugs) || Array.from(expectedEligibleSlugs).some(s => typeof s !== 'string' || !slugPattern.test(s))) {
    throw new Error('Invalid eligible game catalog');
  }
  const eligible = new Set(expectedEligibleSlugs);
  if (eligible.size !== expectedEligibleSlugs.length || !Array.isArray(block.rows) || block.rows.length !== eligible.size) {
    throw new Error('Incomplete period catalog');
  }
  const seen = new Set();
  let seven = 0, thirty = 0;
  const rows = Array.from(block.rows, row => {
    if (!row || !eligible.has(row.game_slug) || seen.has(row.game_slug) ||
        !validCount(row.last_7_plays) || !validCount(row.last_30_plays) || row.last_7_plays > row.last_30_plays) {
      throw new Error('Unknown, duplicate or invalid period row');
    }
    seen.add(row.game_slug);
    seven += row.last_7_plays;
    thirty += row.last_30_plays;
    if (!validCount(seven) || !validCount(thirty)) throw new Error('Period count overflow');
    return {game_slug:row.game_slug,last_7_plays:row.last_7_plays,last_30_plays:row.last_30_plays};
  });
  if (snapshot?.summary?.last_7_plays !== seven || snapshot?.summary?.last_30_plays !== thirty) {
    throw new Error('Period rows do not reproduce summary');
  }
  return {
    play_periods:{version:1,generated_at:block.generated_at,since_7_jst:anchor(7),since_30_jst:anchor(30),rows},
    last_7_plays:seven,last_30_plays:thirty,
  };
}

// Project already-validated counts to catalog cards without changing the headline.
// Sources with no card are retained separately pending an explicit display policy.
export function projectRecentPlayCards(validated, games) {
  const owners = new Map();
  const gameSlugs = new Set();
  for (const game of games) {
    if (!game || typeof game.slug !== 'string' || !slugPattern.test(game.slug) || gameSlugs.has(game.slug)) {
      throw new Error('Invalid or duplicate catalog card');
    }
    gameSlugs.add(game.slug);
    for (const alias of game.statsSlugs || [game.slug]) {
      if (typeof alias !== 'string' || !slugPattern.test(alias) || owners.has(alias)) {
        throw new Error('A counted mode is assigned more than once or is invalid');
      }
      owners.set(alias, game.slug);
    }
  }
  const byCard = new Map();
  const unassigned = [];
  for (const row of validated.play_periods.rows) {
    const slug = owners.get(row.game_slug);
    if (!slug) {
      unassigned.push({...row});
      continue;
    }
    const counts = byCard.get(slug) || {game_slug:slug,last_7_plays:0,last_30_plays:0};
    counts.last_7_plays += row.last_7_plays;
    counts.last_30_plays += row.last_30_plays;
    byCard.set(slug, counts);
  }
  return {
    cards: [...byCard.values()], unassigned,
    last_7_plays:validated.last_7_plays, last_30_plays:validated.last_30_plays,
  };
}
