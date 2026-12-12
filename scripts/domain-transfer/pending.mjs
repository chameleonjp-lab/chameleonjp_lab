// Only static slugs leave this module. Never persist, replay or export a queue.
// Keep in sync with games.json (checked by test.mjs).
export const games = new Map([
  ['porch_pirate', '置き配トラップ'],
  ['haken_no_santaclaus', '派遣のサンタクロース'],
  ['tsunawataru', 'ツナワタル'],
  ['mojisu_mahou', '文字数魔法'],
  ['galaxy_shark', 'ギャラクシーシャーク'],
  ['songen_wo_kakeyouka3', '尊厳を賭けようか3（オンライン対戦）'],
  ['medjedshin_ha_mamotteru', 'メジェド神は守ってる'],
  ['junglegym_onigokko', 'ジャングルジム鬼ごっこ'],
  ['ikagetto', 'イカゲット'],
  ['inubo', 'イヌボー'],
  ['takkeu', 'タッケウ'],
  ['faitofuraito', 'ファイトフライト'],
  ['kakomare', 'カコマレ'],
  ['goriragouu', 'ゴリラ豪雨'],
  ['songen_wo_kakeyouka2', '尊厳を賭けようか2'],
  ['koroshine', 'コロシャイン'],
  ['uchikaeru', 'うちかえる'],
  ['kanijan', 'カニジャン'],
  ['johba', 'ジョーバ'],
  ['maron_hikou', 'マロン飛行'],
  ['hito_wo_yurusuna', 'ヒトを許すな！'],
  ['songen_wo_kakeyouka', '尊厳を賭けようか'],
  ['bekutoru', 'ベク取る'],
  ['yume_wo_mitandakedosa', '夢を見たんだけどさ'],
  ['himatubushi', '暇つぶし'],
  ['rotation_reversi', '回転リバーシ'],
  ['liquid_reversi', 'リキッドリバーシ'],
  ['chameleol', 'カメレオる'],
  ['masumen', 'マスメン'],
  ['sabasaba', 'サバサバ'],
  ['sainome', 'サイノメ'],
  ['tomatooku', 'トマトオク'],
  ['ironarabe', 'イロナラベ'],
  ['binkarabin', 'ビンカラビン'],
  ['toremeshi', 'トレメシ'],
  ['sandoicchi', '3度一致'],
  ['kuma_no_fpsagashi', '熊のFP探し'],
  ['matigaimikke', '間違いみっけ'],
  ['emojihiroi', '絵文字拾い'],
  ['shiwakezaru', '仕分けざる'],
  ['kodomodemo_toketyau', '子供デモ解けちゃう'],
  ['jouzunikakerukana', '上手に描けるかな？'],
  ['iroate', 'イロアテ'],
  ['elevator_jump', 'エレベータージャンプ'],
  ['hanabin', 'ハナビン'],
  ['saisupi', 'サイスピ'],
  ['paripari', 'パリパリ'],
  ['torebaiinoyo', '取ればいいのよ'],
  ['meoshi_wo_seisu', '目押しを制す'],
  ['maketara_omaenoseidakara', '負けたらお前のせいだから'],
  ['anatano_1byou', 'あなたの1秒って'],
  ['juuden_ga', '充電ｶﾞｯ'],
  ['suitekicatch', '水滴キャッチ'],
  ['toraniyasashiku', '虎に優しく'],
  ['otoshidama_chinchiro', 'お年玉チンチロ'],
]);

const aliases = new Map(
  Object.entries({
    faitofuraito_easy: 'faitofuraito',
    faitofuraito_normal: 'faitofuraito',
    nayuta_no_himatsubushi: 'himatubushi',
    sabasaba_endless: 'sabasaba',
    sabasaba_normal: 'sabasaba',
    sainome_300_seconds: 'sainome',
    tomatoku_competition_v1: 'tomatooku',
    elevator_jump_hard_ej6_lift5: 'elevator_jump',
    elevator_jump_normal_ej6_lift5: 'elevator_jump',
    juden_ga: 'juuden_ga',
    suiteki_catch: 'suitekicatch',
    hima: 'himatubushi',
    maketara: 'maketara_omaenoseidakara',
    maketara_omae_no_sei_dakara: 'maketara_omaenoseidakara',
    torani_yasashiku: 'toraniyasashiku',
    kodomo_demo_tokechau: 'kodomodemo_toketyau',
    jouzuni_kakerukana: 'jouzunikakerukana',
    toreba_iinoyo: 'torebaiinoyo',
    meoshi_wo_seisu_hard: 'meoshi_wo_seisu',
    meoshi_wo_seisu_normal: 'meoshi_wo_seisu',
  }),
);

// An alert means "check in the game". Only the game knows whether a server
// actually accepted a request whose reply never reached this browser.
function unresolved(row) {
  return (
    row?.acknowledged !== true &&
    row?.eligible !== false &&
    !['sent', 'submitted', 'accepted', 'confirmed', 'anonymous', 'excluded', 'guest'].includes(
      row?.status ?? row?.state,
    )
  );
}
const list = (rows) => !Array.isArray(rows) || rows.some(unresolved);
const any = (value) => (Array.isArray(value) ? list(value) : unresolved(value));
const dictionary = (rows, check = unresolved) =>
  !rows || typeof rows !== 'object' || Array.isArray(rows) || Object.values(rows).some(check);
const dogQueue = (rows) =>
  dictionary(rows, (r) => r?.conflict || r?.startAcked !== true || (r.finish && r.finishAcked !== true));

// A last-result snapshot can remain on disk after its separate receipt was
// acknowledged. Never treat the snapshot itself as an instruction to submit.
function snapshotPending(row, storage, slug) {
  const id = row?.run?.submissionId;
  const name = slug === 'saisupi' ? row?.run?.displayName : row?.run?.name;
  if (name === '' || id === null) return false;
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) return true;
  const receipt = JSON.parse(storage.getItem(slug + '.pending-submissions.v1:' + id));
  return receipt?.run?.submissionId !== id || receipt?.acknowledged !== true;
}

// Match a key before reading a value. For presence-only rules, don't read it at all.
const rules = [
  ['haken_no_santaclaus', /^haken-no-santaclaus:v1:(outbox\/|start-route-journal\/)/],
  ['tsunawataru', /^tsunawataru\.(v1\.queue|v2\.guest)\./],
  ['mojisu_mahou', /^mojisu-lab:v1:(start|result):/],
  ['galaxy_shark', /^gs_ranking_result_v1:/, unresolved],
  ['songen_wo_kakeyouka3', /^songen3_pending_room_exits$/, list],
  ['songen_wo_kakeyouka3', /^songen3_room_exit:/],
  ['inubo', /^inubo:v1:rankingOutbox$/, dogQueue],
  ['inubo', /^inubo:v1:guestStarts$/, list],
  ['inubo', /^inubo:v2:guestStart:/],
  ['takkeu', /^takkeu\.ranking\.pending\.v1(\.awaiting-start\.v1)?($|\.entry\.v2\.)/, any],
  ['takkeu', /^takkeu\.guest-starts\.v1($|\.)/, any],
  ['takkeu', /^takkeu\.ranking\.start\.v3$/, (v) => v !== null && unresolved(v)],
  ['faitofuraito', /^faitofuraito\.ranking-pending(-quarantine)?\.v1$/, list],
  ['songen_wo_kakeyouka2', /^songen_wo_kakeyouka2_(receipts_v2|pending_scores_v1)$/, list],
  ['songen_wo_kakeyouka', /^songen_score_receipts_v1$/, dictionary],
  ['kanijan', /^kanijan:pending-result:v1:/, unresolved],
  ['johba', /^johba_score_receipt_v1:/, unresolved],
  ['hito_wo_yurusuna', /^hito_wo_yurusuna:receipts:v1:/, unresolved],
  ['toremeshi', /^toremeshi:receipts:v1:/, unresolved],
  ['kuma_no_fpsagashi', /^kuma_no_fpsagashi:result-receipt:v1($|:)/, unresolved],
  ['liquid_reversi', /^liquid-reversi:(pending-start|batch-start:v2):/],
  ['rotation_reversi', /^rotation-reversi:pending-start:/],
  [
    'tomatooku',
    /^tomatooku:anonymous-start-batch:v1:(?!last-accepted-at$|transport-retry-not-before$)/,
    unresolved,
  ],
  ['ironarabe', /^ironarabe\.guestPlay\.v1\./],
  ['iroate', /^iroate\.guest-start\.v1\./],
  ['elevator_jump', /^elevator-jump:lab:(batch:|deferred:)?1:(pending:)?(start|finish):/, unresolved],
  ['saisupi', /^saisupi\.pending-submissions\.v1($|:)/, any],
  ['saisupi', /^saisupi\.pending-result\.v1$/, snapshotPending],
  ['paripari', /^paripari\.pending-submissions\.v1($|:)/, any],
  ['paripari', /^paripari\.pending-result:v1$/, snapshotPending],
  ['otoshidama_chinchiro', /^otoshidama\.(pending\.v1|pending\.receipts\.v2)\./, unresolved],
  ['medjedshin_ha_mamotteru', /^medjed_ranking_(batch_)?pending_v1:/, unresolved],
  ['junglegym_onigokko', /^jungle_gym_tag_(ranking_pending_v1|batch_v2|legacy_hold_v1):/, unresolved],
  ['ikagetto', /^(ikagetto:ranking:(pending|legacy-hold)-v1|ikagetto-start-receipts:v2):/, unresolved],
  ['kakomare', /^kakomare-ranking-(start-)?pending-v1$/, unresolved],
  ['masumen', /^masumen\.pending-play\.v1:/, unresolved],
  ['sabasaba', /^sabasaba-(ranking-pending-v2$|anonymous-start-v1:)/, any],
  ['sainome', /^sainome-(receipt-(result|start)-v2:|pending-ranking-v1$)/, any],
  ['hanabin', /^hanabin:ranking-pending:v1($|:queue:v2$|:entry:v3:)/, any],
];

function inspectLocal(storage, flag) {
  const length = storage.length;
  for (let i = 0; i < length; i++) {
    const key = storage.key(i);
    if (key === null) {
      flag();
      continue;
    }
    const shared = /^chameleonjp-lab:play-start(:v1|-retained:v2|-batch-ingress:v2):/.test(key);
    const pre = /^chameleonjp-lab:pre-client-start:v[12]:([^:]+):/.exec(key);
    const handoff = /^([a-z0-9_]+)(?::play-start-|-start-)handoff:v1:/.exec(key);
    if (pre || handoff) {
      flag((pre || handoff)[1]);
      continue;
    }
    const score = /^([a-z0-9_]+):score-pending:v1:/.exec(key);
    const rule = rules.find(([, pattern]) => pattern.test(key));
    if (!shared && !score && !rule) continue;
    const slug = score?.[1] ?? rule?.[0];
    if (score && !games.has(aliases.get(slug) ?? slug)) {
      flag();
      continue;
    }
    const check = score ? unresolved : rule?.[2];
    if (!shared && !check) {
      flag(slug);
      continue;
    }
    try {
      const raw = storage.getItem(key);
      if (raw === null || raw.length > 524288) throw Error();
      const row = JSON.parse(raw);
      if (shared) flag(row?.slug);
      else if (check === snapshotPending ? check(row, storage, slug) : check(row)) flag(slug);
    } catch {
      flag(slug);
      flag();
    }
  }
  if (storage.length !== length) flag();
}

// Most per-game counters keep previously acknowledged rows for deduplication.
// Compare the durable high-water marks, including recovery streams, in one transaction.
const stream = Symbol('counter');
function inspectStream(tx, slug, store, flag) {
  const meta = tx.objectStore(store);
  const main = meta.get(store === 'state' ? 'current' : 's');
  const recovered = slug === 'otoshidama_chinchiro' ? meta.get('r') : null;
  const entries = tx.objectStore(store === 'state' ? 'receipts' : 'entries');
  const latest = entries.openKeyCursor(null, 'prev');
  latest.onsuccess = () => {
    const state = main.result;
    const key = latest.result?.primaryKey;
    const recovery = recovered?.result;
    if (state === undefined && key === undefined && !recovery) return;
    const ack = recovery?.ack ?? state?.recovery?.localAck ?? state?.ack;
    if (
      !Number.isSafeInteger(state?.last) ||
      !Number.isSafeInteger(ack) ||
      ack < 0 ||
      ack !== state.last ||
      key > ack ||
      Object.keys(recovery?.held ?? {}).length
    )
      flag(slug);
  };
}
const databases = new Map([
  [
    'chameleonjp-lab-play-start-fallback-v1',
    [
      null,
      'receipts',
      (r, flag) => {
        if (!['legacy-retry', 'batch-used'].includes(r?.id)) flag(r?.slug);
      },
    ],
  ],
  [
    'chameleonjp-lab-play-start-batch-v2',
    [
      null,
      'buckets',
      (r, flag) => {
        if (
          !Number.isSafeInteger(r?.ack) ||
          !Number.isSafeInteger(r?.total) ||
          r.ack < 0 ||
          r.ack !== r.total
        )
          flag(r?.slug);
      },
    ],
  ],
  ['haken-no-santaclaus-legacy-starts', ['haken_no_santaclaus', 'starts']],
  [
    'haken-no-santaclaus-start-batch-v1',
    [
      'haken_no_santaclaus',
      'ledger',
      (r, flag) => {
        if (dictionary(r?.streams, (s) => !Array.isArray(s?.rows) || s.rows.length > 0))
          flag('haken_no_santaclaus');
      },
    ],
  ],
  ['tsunawataru-guest-start-v2', ['tsunawataru', 'state receipts', stream]],
  ['tsunawataru-legacy-start-outbox', ['tsunawataru', 'starts']],
  ['mojisu-lab:rescue-v1', ['mojisu_mahou', 'events']],
  ['mojisu-counted-starts:v2', ['mojisu_mahou', 'meta entries', stream]],
  ['inubo:guest-legacy-rescue:v1', ['inubo', 'receipts']],
  ['faitofuraito:legacy-guest-rescue:v1', ['faitofuraito', 'starts']],
  ['rotation-reversi-pending-start-v1', ['rotation_reversi', 'receipts']],
  [
    'tomatooku:anonymous-start-backup:v1',
    [
      'tomatooku',
      'records',
      (r, flag) => {
        if (unresolved(typeof r === 'string' ? JSON.parse(r) : r)) flag('tomatooku');
      },
    ],
  ],
  [
    'tomatooku.completed-results.v1',
    [
      'tomatooku',
      'results',
      (r, flag) => {
        if (unresolved(r)) flag('tomatooku');
      },
    ],
  ],
  ['ironarabe-guest-start-backup-v1', ['ironarabe', 'pending']],
  ['ironarabe-pre-client-start-v1', ['ironarabe', 'starts']],
  ['iroate-guest-start-backup-v1', ['iroate', 'pending']],
  ['iroate-pre-client-start-v1', ['iroate', 'starts']],
  ['elevator-jump-start-receipts:v2', ['elevator_jump', 'meta entries', stream]],
  [
    'elevator-jump:lab-rescue:v1',
    [
      'elevator_jump',
      'events',
      (r, flag) => {
        if (r?.retryAt === undefined && unresolved(r)) flag('elevator_jump');
      },
    ],
  ],
  ['otoshidama-start-receipts:v2', ['otoshidama_chinchiro', 'meta entries', stream]],
  ['chinchiro-legacy-start-staging-v1', ['otoshidama_chinchiro', 'starts']],
  ['chinchiro-receipt-staging-v1', ['otoshidama_chinchiro', 'starts']],
  ['medjed-start-receipts:v2', ['medjedshin_ha_mamotteru', 'meta entries', stream]],
  ['medjed-legacy-pending:v1', ['medjedshin_ha_mamotteru', 'pending']],
  ['junglegym-start-receipts:v2', ['junglegym_onigokko', 'meta entries', stream]],
  ['jungle_gym_tag_legacy_fallback_v1', ['junglegym_onigokko', 'outbox']],
  ['ikagetto:ranking:rescue-v1', ['ikagetto', 'events']],
  ['ikagetto-start-receipts:v2', ['ikagetto', 'meta entries', stream]],
  ['kamereoru', ['chameleol', 'starts outbox']],
  ['kamereoru-time-attack', ['chameleol', 'starts outbox']],
  ['sainome-start-receipts:v2', ['sainome', 'meta entries', stream]],
  ['sainome-ranking', ['sainome', 'pending-submissions-v1 quarantined-submissions-v1']],
]);

function inspectDb(factory, name, [slug, stores, visit], flag) {
  // Existing databases only. Abort if one disappeared during the scan.
  return new Promise((resolve, reject) => {
    const request = factory.open(name);
    let stopped = false;
    const fail = () => {
      stopped = true;
      reject(Error());
    };
    request.onblocked = request.onerror = fail;
    request.onupgradeneeded = () => request.transaction.abort();
    request.onsuccess = () => {
      const db = request.result;
      try {
        if (stopped) return;
        const names = stores.split(' ');
        const tx = db.transaction(names, 'readonly');
        tx.onabort = fail;
        tx.oncomplete = () => resolve();
        if (visit === stream) return inspectStream(tx, slug, names[0], flag);
        for (const store of names) {
          const source = tx.objectStore(store);
          if (!visit) {
            const count = source.count();
            count.onsuccess = () => {
              if (count.result) flag(slug);
            };
          } else {
            const cursor = source.openCursor();
            cursor.onsuccess = () => {
              const row = cursor.result;
              if (!row) return;
              try {
                visit(row.value, flag);
                row.continue();
              } catch {
                flag(slug);
                flag();
              }
            };
          }
        }
      } catch {
        fail();
      } finally {
        db.close();
      }
    };
  });
}

export async function inspectQueues(storage, factory) {
  const found = new Set();
  let incomplete = false;
  function flag(id) {
    const slug = aliases.get(id) ?? id;
    if (games.has(slug)) found.add(slug);
    else incomplete = true;
  }
  const inspect = async () => {
    const data = factory ?? globalThis.indexedDB;
    const existing = await data.databases();
    await Promise.all(
      existing.map(async ({ name }) => {
        const pre =
          /^chameleonjp-lab:pre-client-start-backup:v1:([a-z0-9_]+)$/.exec(name) ||
          /^([a-z0-9_]+):pre-client-start-backup:v1$/.exec(name);
        if (pre && !games.has(aliases.get(pre[1]) ?? pre[1])) {
          flag();
          return;
        }
        const spec = pre ? [pre[1], 'receipts'] : databases.get(name);
        if (!spec) return;
        try {
          await inspectDb(data, name, spec, flag);
        } catch {
          flag(spec[0]);
          flag();
        }
      }),
    );
  };
  let timer;
  try {
    await Promise.race([
      inspect(),
      new Promise((resolve) => {
        timer = setTimeout(() => {
          flag();
          resolve();
        }, 3000);
      }),
    ]);
  } catch {
    flag();
  } finally {
    clearTimeout(timer);
  }
  try {
    inspectLocal(storage, flag);
  } catch {
    flag();
  }
  return { games: [...games.keys()].filter((id) => found.has(id)), incomplete };
}
