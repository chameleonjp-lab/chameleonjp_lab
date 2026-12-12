// Only local progress, never requests or ranking identities. Do not enumerate storage.
export const source = 'https://chameleonjp-lab.github.io';
export const target = 'https://chameleonjp.com';
export const limit = 65536;
const format = 'chameleonjp-local-records-v1';
const number = (n) => Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER;
const count = (n) => number(n) && Number.isSafeInteger(n);
const signed = (n) => Number.isSafeInteger(n);
const flag = (x) => typeof x === 'boolean';
const timestamp = (s) =>
  typeof s === 'string' &&
  s.length === 24 &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString() === s;
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const shape = (schema) => (value) =>
  object(value) &&
  Object.keys(value).length === Object.keys(schema).length &&
  Object.entries(schema).every(([key, check]) => Object.hasOwn(value, key) && check(value[key]));
const subset = (keys, check) => (v) =>
  object(v) && Object.entries(v).every(([k, x]) => keys.includes(k) && check(x));
const valid = (condition) => {
  if (!condition) throw new Error('Unsupported record');
};
const bytes = (text) => new TextEncoder().encode(text).length;
const record = (id, title, key, check, label, extra = {}) => ({
  id,
  title,
  key,
  check,
  label,
  aliases: [],
  extract: (value) => value,
  restore: (value) => value,
  ...extra,
});

// kakomare src/types/save.ts v3. Never serialize the profile, settings, run or ledger.
const stages = ['stage-1', 'stage-2', 'stage-3', 'endless', 'stage-4', 'stage-5', 'stage-6'];
const levels = {
  'core-health': 3,
  'part-yield': 2,
  'weapon-power': 5,
  'projectile-speed': 2,
  reroll: 2,
  ban: 2,
  'candidate-details': 1,
  'enemy-records': 1,
  'weapon-records': 1,
  'sector-records': 1,
};
const weapons = (
  'needle ray cluster repulse chain orbit disc gravity grid mine lance drone prism mortar ribbon shockwave barrage anchor flare ' +
  'cutter beacon nova harpoon vortex ward fan swell seeker drill mist spark coil bloom shuttle siphon mirror stasis quake spoke hollow ' +
  'snare chime thunder frost swarm counter dive axis seed requiem'
).split(' ');
const supports =
  'output rhythm branch focus observe brake relay repair shatter conductive ignite brink anchor veil vector pulse reserve lattice orbit catalyst'.split(
    ' ',
  );
const enemies =
  'shard runner shell lattice spore marker dropper phase charger guard repair factory crown designer echo gate weaver reactor'.split(
    ' ',
  );
const stagesBest = subset(stages, shape({ bestScore: count, bestCore: count, bestTime: number }));
const kakomare = shape({
  progress: shape({
    unlockedStages: (ids) =>
      Array.isArray(ids) &&
      ids.length > 0 &&
      ids.length <= stages.length &&
      ids.every((id, i) => stages[i] === id),
    parts: count,
    researchLevels: (v) =>
      object(v) &&
      Object.entries(v).every(([k, n]) => Object.hasOwn(levels, k) && count(n) && n <= levels[k]),
  }),
  records: shape({
    stageBest: stagesBest,
    endlessBest: count,
    enemyKills: subset(enemies, number),
    weaponBestDamage: subset(weapons, number),
    sectorDamage: subset(stages, (v) => Array.isArray(v) && v.length === 6 && v.every(number)),
    ruleVersions: subset(
      ['runtime-v0', 'expansion-v8-endless'],
      shape({ endlessBest: count, stageBest: stagesBest }),
    ),
  }),
  statistics: shape({
    playCount: count,
    clearCount: count,
    totalKills: count,
    weaponUsage: subset(weapons, number),
    supportUsage: subset(supports, number),
    controlSeconds: shape({ slowed: number, pushed: number, pulled: number }),
  }),
  updatedAt: timestamp,
});
const difficulty = { normal: 'ふつう', hard: 'むずかしい', oni_hard: '鬼むず' };
const modes = { easy: 'イージー', hard: 'ハード', superHard: '超ハード' };
const modeList = (v, names, describe) =>
  Object.entries(v)
    .map(([k, x]) => names[k] + ' ' + describe(x))
    .join('、');
const modeTime = (v) =>
  v?.retired === true
    ? shape({ retired: flag, updatedAt: timestamp })(v)
    : shape({
        finalSeconds: number,
        rawSeconds: number,
        mistakes: count,
        hints: count,
        mistakePenalty: number,
        hintPenalty: number,
        scoreInt: count,
        retired: (x) => x === false,
        updatedAt: timestamp,
      })(v);
const points = (n) => n + '点';
const seconds = (n) => n.toFixed(2) + '秒';
const turns = (n) => n + 'ターン';
const unlocked = (n) => n === 1;
// Match porch_pirate/src/save/save-format.mjs. V5 inserts the seven
// colour purchases and active colour before the optional historical best.
// V6 denotes the special kit purchase, possible starting on Day 12 even
// when none of the colours have been purchased.
// Validate ranges before bit tests. Only the sound setting is excluded.
const porchSave = (v) => {
  if (!Array.isArray(v) || !v.every(count) || v[1] < 1 || v[1] > 100000 ||
      v[2] > 1e9 || v[3] > 1e9 || v[4] >= 128 * 9 * 5 * 3) return false;
  if (v[0] === 4) return [5, 6].includes(v.length) && (v[5] ?? 0) <= 1e9;
  const devil = v[0] === 6 && v[1] >= 12;
  if ((!devil && v[0] !== 5) || ![7, 8].includes(v.length) || (v[7] ?? 0) > 1e9) return false;
  const [, , , , , mask, paint] = v;
  return (devil || mask > 0) && mask <= 127 && paint <= 7 &&
    (paint === 0 || !!(mask & (1 << (paint - 1))));
};
// Only independent, device-local slots. Mixed values are projected first and
// validated again on import. Do not attach a restored best to a real play.
const choices =
  (...ids) =>
  (value) =>
    ids.includes(value);
const unique = (test, max) => (list) =>
  Array.isArray(list) && list.length <= max && new Set(list).size === list.length && list.every(test);
const stage = (id) => typeof id === 'string' && /^stage_0(?:0[1-9]|1[01])$/.test(id);
const seen = (value) => value === true;
const dog = choices('shiba', 'corgi', 'whippet');
const tracks = ['park', 'shopping-street', 'riverside', 'practice'];
const challengeTracks = [
  'park|park-4',
  'park|park-5',
  'shopping-street|street-1',
  'riverside|river-1',
  'practice|plaza-2',
];
const dogBest = shape({
  dogId: dog,
  total: signed,
  recordCs: (n) => count(n) && n > 0,
  timeScore: signed,
  trickScore: signed,
  savedAt: count,
});
function dogProjection({ dogId, total, recordCs, timeScore, trickScore, savedAt }) {
  return { dogId, total, recordCs, timeScore, trickScore, savedAt };
}
const santaFields = [
  'delivered',
  'basePoints',
  'speedPoints',
  'accidentPenalty',
  'theftPenalty',
  'quotaShortfall',
  'quotaPenalty',
  'evaluationTotal',
  'finalScore',
  'skippedSec',
];
const santaRules = 'santa-manual-v8',
  santaScenario = 'christmas-blocks-v7';
const rental = { large: [6, 9], medium: [4, 12], small: [2, 18] };
const santaBest = shape({
  at: count,
  reason: choices('timeout', 'retired'),
  type: choices(...Object.keys(rental)),
  ...Object.fromEntries(santaFields.map((k) => [k, k === 'skippedSec' ? number : signed])),
});
function extractSanta({ at, result }) {
  valid(result.rulesVersion === santaRules && result.scenarioId === santaScenario);
  return {
    at,
    reason: result.reason,
    type: result.rental.reindeerType,
    ...Object.fromEntries(santaFields.map((k) => [k, result[k]])),
  };
}
function restoreSanta({ at, type, ...summary }) {
  const [capacity, forwardSpeed] = rental[type];
  // The game's getBest validator requires a UUID. This fresh local reference
  // exists only inside the best slot. No last run, outbox or event log is made.
  return {
    at,
    result: {
      ...summary,
      rulesVersion: santaRules,
      scenarioId: santaScenario,
      runId: crypto.randomUUID(),
      rental: { reindeerType: type, capacity, forwardSpeed },
      receipts: [],
      accidents: [],
      thefts: [],
      returnSkips: [],
    },
  };
}
const lesson = () => '案内を確認済み';
const additionalRecords = [
  record('santa-first', '派遣のサンタクロース　1', 'haken-no-santaclaus:first-shift', unlocked, lesson),
  record(
    'santa-intro',
    '派遣のサンタクロース　2',
    'haken-no-santaclaus:krampus-introduction',
    unlocked,
    lesson,
  ),
  record(
    'santa-best',
    '派遣のサンタクロース',
    'haken-no-santaclaus:v1:best/' + santaRules + '/' + santaScenario,
    santaBest,
    (v) => points(v.finalScore),
    { extract: extractSanta, restore: restoreSanta },
  ),
  record('tsuna-distance', 'ツナワタル', 'tsunawataru.v1.bestCm', count, (n) => (n / 100).toFixed(2) + ' m'),
  record('tsuna-lesson', 'ツナワタル　✓', 'tsunawataru.v1.leanLesson', unlocked, lesson),
  record('mojisu-best', '文字数魔法', 'mojisu-settings-v1', count, points, {
    extract(v) {
      valid(object(v));
      return v.best;
    },
    optional: true,
    restore: (best) => ({ best }),
  }),
  record(
    'mojisu-lesson',
    '文字数魔法　✓',
    'mojisu-tutorial-v1',
    unique(choices('choose', 'confirm', 'clock', 'contact', 'move', 'danger', 'cast', 'complete'), 8),
    (v) => '案内 ' + v.length + '項目',
  ),
  record('shark-tap', 'ギャラクシーシャーク　1', 'gs_tap_guide_v2', unlocked, lesson),
  record('shark-evolution', 'ギャラクシーシャーク　2', 'gs_first_evo_done', unlocked, () => '初進化済み'),
  record('takkeu-best', 'タッケウ', 'takkeu.preferences.v1', count, points, {
    extract(v) {
      valid(v?.version === 1);
      return v.bestScore;
    },
    restore: (bestScore) => ({ version: 1, bestScore }),
  }),
  record(
    'inubo-stamps',
    'イヌボー　★',
    'inubo:v1:stamps',
    subset(['shiba', 'corgi', 'whippet'], subset(tracks, seen)),
    (v) => '完走スタンプ ' + Object.values(v).reduce((n, t) => n + Object.keys(t).length, 0),
  ),
  record(
    'inubo-challenges',
    'イヌボー　☆',
    'inubo:v1:challenges',
    subset(challengeTracks, seen),
    (v) => '寄り道課題 ' + Object.keys(v).length,
  ),
  ...[1, 2, 3].flatMap((version) => {
    const scope = 'park|park-' + (version === 3 ? 5 : 4) + '|rules-freestyle-' + version;
    const title = 'イヌボー　v' + version;
    return [
      record(
        'inubo-score-' + version,
        title + ' pt',
        'inubo:v1:bestScore:' + scope,
        dogBest,
        (v) => points(v.total),
        { extract: dogProjection },
      ),
      record(
        'inubo-time-' + version,
        title + ' s',
        'inubo:v1:bestTime:' + scope,
        dogBest,
        (v) => seconds(v.recordCs / 100),
        { extract: (v) => dogProjection(v.entry), restore: (entry) => ({ entry, replay: null }) },
      ),
    ];
  }),
  record('johba-hint', 'ジョーバ　✓', 'johba_hint_done', unlocked, lesson),
  record(
    'bekutoru-bag',
    'ベク取る　1',
    'bekutoru_stage_bag_v9',
    unique(stage, 11),
    (v) => '残り ' + v.length + '面',
  ),
  record('bekutoru-last', 'ベク取る　2', 'bekutoru_last_stage_key_v9', stage, (v) => '前回 ' + v.slice(-3), {
    plain: true,
  }),
  ...['normal', 'hard'].map((mode, i) =>
    record(
      'elevator-' + mode,
      'エレベータージャンプ　' + ['ノーマル', 'ハード'][i],
      'elevator-jump:1:best:ej-6:lift-5:' + mode + ':',
      (n) => count(n) && n <= 6300,
      points,
    ),
  ),
  record(
    'elevator-practice',
    'エレベータージャンプ　✓ 1',
    'elevator-jump:1:firstPractice',
    choices('used', 'declined'),
    (v) => (v === 'used' ? '初回練習済み' : '初回練習をスキップ'),
  ),
  record('elevator-intro', 'エレベータージャンプ　✓ 2', 'elevator-jump:1:hardIntro', seen, lesson),
];

export const records = [
  record(
    'kakomare',
    'カコマレ',
    'kakomare-save-v3',
    kakomare,
    (v) =>
      '解放 ' +
      v.progress.unlockedStages.length +
      '枠、部品 ' +
      v.progress.parts +
      '個、研究 合計Lv.' +
      Object.values(v.progress.researchLevels).reduce((a, b) => a + b, 0) +
      '、最高 ' +
      points(v.records.endlessBest),
    {
      aliases: [
        'kakomare-save-v2',
        'kakomare-save-v1',
        'kakomare-damaged-save',
        'kakomare-run-save-v3',
        'kakomare-run-save-v3-pending',
      ],
      extract(v) {
        valid(v?.version === 3);
        const { progress, records, statistics, updatedAt } = v;
        return { progress, records, statistics, updatedAt };
      },
      restore(v) {
        return {
          version: 3,
          profile: { name: '' },
          ...v,
          settings: {
            audio: 70,
            music: 35,
            effects: 'standard',
            screenShake: true,
            reducedMotion: false,
            aimAssist: 'standard',
          },
          migration: { sourceVersion: 3, migratedAt: new Date().toISOString() },
        };
      },
    },
  ),
  ...['alpha', 'beta', 'omega'].map((id, i) =>
    record(
      'rotation-' + id,
      '回転リバーシ　' + ['α', 'β', 'Ω'][i],
      'rotation_reversi_proto_' + id + '_unlocked_v1',
      unlocked,
      () => '対戦相手を解放済み',
      { aliases: ['clockwise_othello_proto_' + id + '_unlocked_v1'], fallback: true },
    ),
  ),
  record('one', 'あなたの1秒って', 'anatano_1byo_best_score_v1', number, (n) => '合計誤差 ' + seconds(n)),
  record('time', '暇つぶし', 'hima-tsu-bushi-best-score', count, points),
  record('rain', 'ゴリラ豪雨', 'goriragouu-best-score', count, points),
  // maron_hikou/index.html buildRankingScore and parseRankingScore pack progress and points.
  record(
    'maron',
    'マロン飛行',
    'maron_hikou_best_score',
    (n) => count(n) && n < 320_000_000,
    (n) => {
      const wave = Math.floor(n / 10_000_000);
      const label = wave === 31 ? '全クリア' : '第' + wave + '波';
      return (wave ? label + '、' : '') + points(n % 10_000_000);
    },
  ),
  record('child', '子供デモ解けちゃう', 'kodomo_demo_tokechau:bestScore:v1', signed, points),
  record('sort', '仕分けざる', 'shiwakezaru_best_score', signed, points),
  record('take', '取ればいいのよ', 'toreba_iinoyo_best_score_v1', (n) => count(n) && n <= 800, points),
  record('baseball', '負けたらお前のせいだから', 'maketara_omae_no_sei_dakara_best_score', signed, points),
  record('timing', '目押しを制す　ノーマル', 'meoshi_best_normal_turns', (n) => count(n) && n > 0, turns),
  record('timing-hard', '目押しを制す　ハード', 'meoshi_best_hard_turns', (n) => count(n) && n > 0, turns),
  record('tiger', '虎に優しく', 'torani_yasashiku_high_score', count, points, {
    aliases: [
      'torani_yasashiku_high_dom_v10',
      'torani_yasashiku_high_dom_v7',
      'torani_yasashiku_high_dom_v5',
      'torani_yasashiku_best_score_dom_v4',
      'torani_yasashiku_best_score_v2',
    ],
    maximum: true,
  }),
  record(
    'colors',
    'イロアテ',
    'iroAteBestTime',
    shape({ finalTime: number, clearTime: number, missCount: count, updatedAt: timestamp }),
    (v) => seconds(v.finalTime),
  ),
  record(
    'emoji',
    '絵文字拾い',
    'emojihiroi_best_v1',
    shape({ bestSeconds: (n) => n === null || number(n), hasRetire: flag }),
    (v) => (v.bestSeconds === null ? 'クリア記録なし' : seconds(v.bestSeconds)),
  ),
  record(
    'draw',
    '上手に描けるかな？',
    'jozuni_kakerukana_v1_1',
    shape({
      bestScore: (n) => n === null || (number(n) && n <= 100),
      lastResult: (s) => ['none', 'clear', 'retire'].includes(s),
    }),
    (v) => (v.bestScore === null ? 'クリア記録なし' : v.bestScore.toFixed(1) + '%'),
  ),
  record(
    'jungle',
    'ジャングルジム鬼ごっこ',
    'jungle_gym_tag_best_by_mode_v1',
    (v) => subset(Object.keys(difficulty), count)(v) && Object.keys(v).length > 0,
    (v) => modeList(v, difficulty, points),
  ),
  record('jungle2', 'ジャングルジム鬼ごっこ　前の版', 'jungle_gym_tag_best_v2', count, points),
  record('jungle1', 'ジャングルジム鬼ごっこ　初期版', 'jungle_gym_tag_best_v1', count, points),
  record(
    'medjed',
    'メジェド神は守ってる',
    'medjed_3d_records_v1',
    shape({
      highScore: count,
      bestWave: (n) => count(n) && n <= 40,
      bestRank: (s) => ['S', 'A', 'B', 'C', '-'].includes(s),
    }),
    (v) => points(v.highScore) + '、第' + v.bestWave + '波、ランク ' + v.bestRank,
  ),
  record(
    'dream',
    '夢を見たんだけどさ',
    'yume_mitandakedosa_best_codeberg_v1',
    (v) =>
      shape({ hasClear: flag, bestScore: (n) => (v.hasClear ? signed(n) : n === null), hadRetire: flag })(v),
    (v) => (v.hasClear ? points(v.bestScore) : 'クリア記録なし'),
  ),
  record(
    'charge',
    '充電ｶﾞｯ',
    'juuden_gah_best_v11',
    shape({
      status: (s) => ['win', 'lose'].includes(s),
      wins: count,
      losses: count,
      sameCount: count,
      chargeCount: count,
      score: signed,
      savedAt: timestamp,
    }),
    (v) => points(v.score),
  ),
  record(
    'water',
    '水滴キャッチ',
    'waterDropPatienceBest_v2',
    shape({ seconds: number, status: (s) => ['clear', 'fail', 'retire'].includes(s), savedAt: timestamp }),
    (v) => seconds(v.seconds),
    { extract: ({ seconds, status, savedAt }) => ({ seconds, status, savedAt }) },
  ),
  record(
    'find',
    '間違いみっけ',
    'machigai_mikke_records_v3',
    (v) => subset(Object.keys(modes), modeTime)(v) && Object.keys(v).length > 0,
    (v) => modeList(v, modes, (x) => (x.retired ? 'リタイア' : seconds(x.finalSeconds))),
  ),
  record('paripari', 'パリパリ', 'paripari.best', count, points),
  record(
    'masumen', 'マスメン', 'grid-signal-arena-records-v2',
    shape({ highScore: count, bestWave: count }),
    (v) => points(v.highScore) + '、第' + v.bestWave + '波',
    {
      aliases: ['grid-signal-arena-save-v1'],
      read(storage, key) {
        // The game itself takes the larger of the two copies for each field.
        const raw = storage.getItem(key);
        const other = storage.getItem('grid-signal-arena-save-v1');
        if (raw === null && other === null) return null;
        const rows = [];
        if (raw !== null) {
          valid(raw.length <= limit);
          rows.push(JSON.parse(raw));
        }
        if (other !== null) {
          valid(other.length <= limit);
          const save = JSON.parse(other);
          valid(save?.version === 1);
          rows.push(save.records);
        }
        valid(rows.every(this.check));
        return JSON.stringify({
          highScore: Math.max(...rows.map((r) => r.highScore)),
          bestWave: Math.max(...rows.map((r) => r.bestWave)),
        });
      },
    },
  ),
  record(
    'sabasaba', 'サバサバ', 'sabasaba-best-score-v2',
    shape({ normal: (x) => x === null || signed(x), endless: (x) => x === null || signed(x) }),
    (v) => '通常 ' + (v.normal ?? '—') + '、エンドレス ' + (v.endless ?? '—'),
    { aliases: ['neon-siege-best-score-v1'], fallback: true },
  ),
  record(
    'sainome', 'サイノメ', 'sainome.best-records.v1',
    shape({ version: (n) => n === 1, records: shape({ '300-seconds': shape({ score: count }) }) }),
    (v) => points(v.records['300-seconds'].score),
  ),
  record(
    'ikagetto', 'イカゲット', 'ikagetto_colossal_pity_v1',
    shape({ attemptCount: (n) => count(n) && n >= 1 && n <= 9 }),
    (v) => '巨大イカの出現判定 ' + v.attemptCount + '回目',
  ),
  record(
    'hanabin', 'ハナビン', 'hanabin:profile:v1',
    shape({
      bestRuleVersion: (v) => v === 'm4-gameplay-4',
      bestScore: count, bestChain: count, practiceCompleted: flag, practiceSkipped: flag,
    }),
    (v) => points(v.bestScore) + '、' + v.bestChain + '連鎖' + (v.practiceCompleted ? '、練習済み' : ''),
    {
      extract: ({ bestRuleVersion, bestScore, bestChain, practiceCompleted, practiceSkipped }) =>
        ({ bestRuleVersion, bestScore, bestChain, practiceCompleted, practiceSkipped }),
    },
  ),
  record(
    'porch-pirate', '置き配トラップ', 'porch-paint-trap:v1',
    (v) => porchSave(v) && !(v[4] & 64),
    ([version, day, cash, best, code]) =>
      day + '日目、所持 ' + points(cash) + '、最高 ' + points(best) +
      '、中身 Lv.' + (1 + Math.floor(code / 128) % 9) + (version === 6 ? '、悪魔購入済み' : ''),
    {
      extract(v) {
        valid(porchSave(v));
        v[4] &= ~64;
        return v;
      },
    },
  ),
  ...additionalRecords,
];
export const indexedRecords = [
  record('chameleon', 'カメレオる　∞', 'localBest',
    shape({ buildings: (n) => count(n) && n > 0 && n <= 50, rankAverage: (n) => count(n) && n <= 10000 }),
    (v) => '名前なし ' + v.buildings + '棟、' + (v.rankAverage / 100).toFixed(2) + '%',
    {
      extract: (v) => v?.[''] ? { buildings: v[''].buildings, rankAverage: v[''].rankAverage } : undefined,
      restore: (v) => ({ '': { buildings: v.buildings, rankAverage: v.rankAverage } }),
    }),
  record('brightness', 'カメレオる　☀', 'flags', unlocked, () => '明るさ練習を解放済み',
    { extract: (v) => v?.brightnessPractice === true ? 1 : undefined, restore: () => ({ brightnessPractice: true }) }),
  ...['timeAttackLocalBest', 'timeAttackLocalBest20'].map((key, i) =>
    record('time-attack-' + i, 'カメレオる　' + (i ? 'TA 20' : 'TA v1'), key,
      (n) => count(n) && n > 0, (n) => seconds(n / 100),
      { extract: (v) => v?.id === key ? v.elapsedCs : null, restore: (elapsedCs) => ({ id: key, elapsedCs }) })),
];
const byId = new Map([...records, ...indexedRecords].map((r) => [r.id, r]));
export function collect(storage) {
  const entries = [],
    skipped = [];
  for (const r of records) {
    try {
      const raw = r.read ? r.read(storage, r.key) : storage.getItem(r.key);
      const aliases = r.aliases
        .filter((key) => r.maximum || (raw === null && (r.fallback || /^kakomare-save-v[12]$/.test(key))))
        .map((key) => storage.getItem(key));
      let value;
      if (r.maximum) {
        const candidates = [raw, ...aliases]
          .filter((x) => x !== null)
          .map((x) => {
            valid(x.length <= 32);
            return JSON.parse(x);
          });
        if (!candidates.length) continue;
        valid(candidates.every(r.check));
        value = Math.max(...candidates);
      } else {
        const input = raw ?? (r.fallback ? aliases.find((x) => x !== null) : null);
        if (input == null) {
          valid(aliases.every((x) => x === null));
          continue;
        }
        valid(input.length <= limit);
        value = r.extract(r.plain ? input : JSON.parse(input));
        if (r.optional && value === undefined) continue;
      }
      valid(r.check(value));
      entries.push({ id: r.id, data: value });
    } catch {
      skipped.push(r.title);
    }
  }
  return { entries, skipped };
}

export function encode(entries, from = source) {
  const text = JSON.stringify({ format, source: from, entries });
  decode(text, from);
  return text;
}
export function decode(text, from = source) {
  valid(from === source || from === target);
  valid(typeof text === 'string' && text.length <= limit && bytes(text) <= limit);
  const packet = JSON.parse(text);
  // Our own single-line JSON only, including a check for duplicate object keys.
  valid(
    JSON.stringify(packet) === text &&
      shape({ format: (x) => x === format, source: (x) => x === from, entries: Array.isArray })(packet),
  );
  valid(packet.entries.length > 0 && packet.entries.length <= byId.size);
  const seen = new Set();
  for (const entry of packet.entries) {
    valid(shape({ id: (id) => byId.has(id) && !seen.has(id), data: () => true })(entry));
    valid(byId.get(entry.id).check(entry.data));
    seen.add(entry.id);
  }
  return packet.entries;
}

export function describe(entry) {
  const r = byId.get(entry.id);
  return { title: r.title, detail: r.label(entry.data) };
}
export function availability(storage, entry) {
  const r = byId.get(entry.id);
  try {
    return [r.key, ...r.aliases].some((k) => storage.getItem(k) !== null) ? '保存済みのため対象外' : '';
  } catch {
    return '保存場所を確認できません';
  }
}
export function restore(storage, entries) {
  // Validate all selected rows before touching any key. Recheck even after preview.
  const checked = decode(encode(entries));
  valid(checked.every((entry) => records.includes(byId.get(entry.id))));
  return checked.map((entry) => {
    const r = byId.get(entry.id);
    const skipped = availability(storage, entry);
    if (skipped) return { id: r.id, message: skipped, saved: false };
    try {
      const raw = r.plain ? entry.data : JSON.stringify(r.restore(entry.data));
      storage.setItem(r.key, raw);
      if (storage.getItem(r.key) === raw) return { id: r.id, message: '復元しました', saved: true };
    } catch {
      /* A failed readback is not proof that the slot is empty. */
    }
    return { id: r.id, message: '保存を確認できません。ファイルを残してください', saved: false };
  });
}
