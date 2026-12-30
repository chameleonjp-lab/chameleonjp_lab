import catalog from '../lab-catalog.js';

const { areas, areaByGame, buildGamesFromRows, detailUrlFor, isVisibleGame, withVerifiedPlayUrl, withPlayOnlyGames } = catalog;
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
// Starts for these games are accepted only on the custom domain. Keep the
// script-free guide usable from the legacy Lab as well as from the live site.
const directGames = new Set(['usagi_no_hoshihiroi', 'irregular', 'santa_-flyingdisc', 'korenanda', '100m_hashigo', 'sruatnec', 'bonnoumekkyaku_joyanokane']);

// Apply reviewed copy only to the exact existing description and public URL.
// A later catalog edit, a different destination, or a hidden game keeps its own data.
const reviewedGuideCopy = new Map([
  ["hanabin", { url: "https://chameleonjp-lab.github.io/hanabin/", previous: "同じ色の花火をつないで60秒の連鎖スコアを競うゲームです。", description: "同じ色の花火を3つ以上つなぎ、指を離して起爆する60秒のブラウザゲーム。爆発が近くの花火へ届く位置とタイミングを考え、連鎖で得点を伸ばします。" }],
  ["takkeu", { url: "https://chameleonjp-lab.github.io/takkeu/", previous: "タップとドラッグでラケットを動かし、ラリーをつなぐ卓球ゲーム。", description: "タップでラケットを置き、ドラッグで球を打ち返す3D卓球ブラウザゲーム。ラリーを長くつなぎ、続けた回数を競います。" }],
  ["songen_wo_kakeyouka3_online", { url: "https://chameleonjp-lab.github.io/songen_wo_kakeyouka3/", previous: "部屋を作って友だちを招き、オンラインで1対1の対戦をしよう。", description: "ルームを作って友だちとオンラインで1対1の対戦。絵文字のキャラクターを動かし、移動・ジャンプ・ガードを使って相手の心臓への一撃を狙うブラウザゲームです。" }],
  ["junglegym_onigokko", { url: "https://chameleonjp-lab.github.io/junglegym_onigokko/", previous: "カラフルなジャングルジムを登り降りしながら、鬼から逃げてスコアを競おう。", description: "カラフルなジャングルジムを登り降りし、鬼をかわしてスコアを競う3Dブラウザ鬼ごっこです。" }],
  ["ikagetto", { url: "https://chameleonjp-lab.github.io/ikagetto/", previous: "夜の海へ出港し、巨大なダイオウイカを釣り上げよう。釣ったイカは観察、解体、アヒージョ作りまで楽しめます。", description: "夜の海でダイオウイカを釣り上げるブラウザゲーム。釣りのあと、イカの観察・解体・アヒージョ作りを楽しめます。" }],
  ["chameleol", { url: "https://chameleonjp-lab.github.io/chameleol/", previous: "宝石を盗んだカメレオンが、壁と同じ色に変身して警察から逃げるゲームです。", description: "宝石を盗んだカメレオンを操作し、街の建物に体の色を合わせて警察から逃げるブラウザゲーム。タイムアタックでは、色を合わせて建物を通過する速さを競います。" }],
  ["goriragouu", { url: "https://chameleonjp-lab.github.io/goriragouu/", previous: "球体の島を走り、空から降るゴリラ豪雨を避けながら、バナナを集めて生還を目指す3Dブラウザゲームです。", description: "球体の島で空から降るゴリラを避けながら、バナナを集めて得点を伸ばす3Dブラウザゲーム。最初の残り時間は60秒で、バナナ10本ごとに5秒延びます。" }],
  ["hito_wo_yurusuna", { url: "https://chameleonjp-lab.github.io/hito_wo_yurusuna/", previous: "ヒトを許さない動物たちが攻めてくる。武器を置いて、👨‍🌾を守れ。", description: "空きマスに武器を置いて、動物の群れから農家を守るブラウザのタワーディフェンス。敵が農家に到達する前に、全30波を守り切ればクリアです。" }],
  ["nayuta_no_himatsubushi", { url: "https://chameleonjp-lab.github.io/himatubushi/", previous: "スマホ向けブロック崩しゲーム", description: "「暇をつぶそう」は、球をバーではね返し、200個のブロックを壊すスマートフォン向けのブラウザゲームです。" }],
  ["torani_yasashiku", { url: "https://chameleonjp-lab.github.io/toraniyasashiku/", previous: "虎を優しく受け止める60秒ミニゲーム", description: "落ちてくる虎を手で優しく受け止める、制限時間60秒のブラウザミニゲームです。" }],
  ["kuma_no_fpsagashi", { url: "https://chameleonjp-lab.github.io/kuma_no_fpsagashi/", previous: "熊がFPを探して底なしのダンジョンへ潜る、ターン制ローグライクです。最深到達階を競います。", description: "相棒を探す熊になって、敵や空腹に気を配りながらダンジョンを進むターン制ローグライクです。装備や食料を使い、地下60階の最終ボスに挑みます。" }],
]);

function playUrl(value) {
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password ? url : null;
}

export function renderGuide(template, index, rows) {
  if (!Array.isArray(rows)) throw new Error('Expected active game rows');
  const fallback = JSON.parse(index.match(/let GAMES = (\[[\s\S]*?\n\]);/)[1]);
  const combined = fallback.find(game => game.slug === 'sabasaba');
  const games = withPlayOnlyGames(buildGamesFromRows(rows.filter(row => row.is_active === true), combined))
    .filter(game => isVisibleGame(game, true)).map(withVerifiedPlayUrl)
    .sort((a, b) => b.displayOrder - a.displayOrder);
  const groups = new Map(Object.entries(areas).map(([id, area]) => [id, { label: area.label, cards: [] }]));
  groups.set('other', { label: 'その他', cards: [] });
  for (const game of games) {
    const url = playUrl(game.url);
    if (!url) continue;
    // Use root paths only for single repository names on our two sites.
    // Never turn a double slash into a network-path reference.
    const localGame = ['https://chameleonjp-lab.github.io', 'https://chameleonjp.com'].includes(url.origin)
      && /^\/[a-z0-9_-]+\/$/i.test(url.pathname);
    const folder = game.slug === 'santa_-flyingdisc' ? 'santa_flyingdisc' : game.slug;
    const direct = directGames.has(game.slug) ? 'https://chameleonjp.com/' + folder + '/' : null;
    const link = direct ?? (localGame && !['porch_pirate','head_spinner','inu_to_amayadori'].includes(game.slug) ? url.pathname + url.search + url.hash : url.href);
    const group = groups.get(areaByGame.get(url.pathname.split('/')[1]) || 'other');
    const slug = escape(game.slug);
    const reviewed = reviewedGuideCopy.get(game.slug);
    const description = reviewed?.url === url.href && reviewed.previous === game.description
      ? reviewed.description : game.description;
    const coverUrl = direct ? direct + ({
      korenanda: 'thumbnail.png',
      '100m_hashigo': 'assets/home.jpg',
      bonnoumekkyaku_joyanokane: 'share/joya-bell.jpg',
      'santa_-flyingdisc': 'assets/images/preview.jpg',
    }[game.slug] ?? 'assets/images/share.jpg') : {
      inu_to_amayadori: 'https://chameleonjp.com/inu_to_amayadori/art/share.jpg',
      head_spinner: 'https://chameleonjp.com/head_spinner/assets/head-spinner-share.jpg',
      porch_pirate: 'https://chameleonjp.com/porch_pirate/assets/art/share-frame.jpg?v=2',
      mojisu_mahou: '/mojisu_mahou/assets/share-mage.jpg',
      liquid_reversi: '/liquid_reversi/assets/liquid-reversi-share.jpg?v=2',
      rotation_reversi: '/rotation_reversi/assets/images/rotation-reversi-share-v1.jpg',
      otoshidama_chinchiro: '/otoshidama_chinchiro/assets/otoshidama-chinchiro-share.jpg',
      haken_no_santaclaus: '/haken_no_santaclaus/og-image.jpg?v=b8827dde3cc4',
      tsunawataru: '/tsunawataru/social/tsunawataru-home.jpg',
      elevator_jump: '/elevator_jump/images/share.jpg' }[game.slug];
    const cover = coverUrl
      ? `<img class="guide-cover" itemprop="image" src="${coverUrl}" width="1200" height="${['tsunawataru', 'haken_no_santaclaus'].includes(game.slug) ? 600 : 630}" alt="" loading="lazy" decoding="async" />`
      : '';
    group.cards.push(`        <li itemprop="mentions" itemscope itemtype="https://schema.org/VideoGame">
          <h3 id="title-${slug}"><a itemprop="url" href="${escape(link)}">${cover}<span itemprop="name">${escape(game.title)}</span></a></h3>
          <p itemprop="description">${escape(description)}</p>${game.playOnly || game.slug === 'liquid_reversi' ? '' : `
          <a id="rank-${slug}" class="ranking-link" aria-labelledby="rank-${slug} title-${slug}" href="${escape(detailUrlFor(game))}">詳細ランキングを見る</a>`}
        </li>`);
  }
  const published = [...groups].filter(([, group]) => group.cards.length);
  const sections = published.map(([id, group]) => `    <section aria-labelledby="${id}">
      <h2 id="${id}">${group.label}</h2>
      <ul>
${group.cards.join('\n')}
      </ul>
    </section>`);
  const content = published.length ? [
    '    <nav class="guide-nav" aria-label="ゲーム一覧">',
    ...published.map(([id, group]) => `      <a href="#${id}">${group.label}</a>`),
    '    </nav>', ...sections
  ].join('\n') : '    <p>条件に合うゲームがありません。</p>';
  const marker = /<!-- published games -->[\s\S]*?<!-- end published games -->/;
  if (!marker.test(template)) throw new Error('Missing game guide content markers');
  return template.replace(marker, () => `<!-- published games -->\n${content}\n    <!-- end published games -->`);
}

export async function publishedRows(index) {
  const host = index.match(/const SUPABASE_URL = "([^"]+)"/)[1];
  const key = index.match(/const SUPABASE_PUBLISHABLE_KEY = "([^"]+)"/)[1];
  const url = new URL('/rest/v1/games', host);
  url.search = new URLSearchParams({ select: 'game_slug,title,description,game_url,display_order,is_active', is_active: 'eq.true', order: 'display_order.asc' });
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(12000) });
      if (!response.ok) {
        const error = new Error(`Active catalog returned HTTP ${response.status}`);
        if (response.status >= 500) error.name = 'CatalogServiceError';
        throw error;
      }
      return await response.json();
    } catch (error) {
      if (attempt === 1) throw error;
    }
  }
}
