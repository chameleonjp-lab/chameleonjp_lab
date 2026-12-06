import catalog from '../lab-catalog.js';

const { areas, areaByGame, buildGamesFromRows, detailUrlFor, isVisibleGame, withVerifiedPlayUrl } = catalog;
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function playUrl(value) {
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password ? url : null;
}

export function renderGuide(template, index, rows) {
  if (!Array.isArray(rows)) throw new Error('Expected active game rows');
  const fallback = JSON.parse(index.match(/let GAMES = (\[[\s\S]*?\n\]);/)[1]);
  const combined = fallback.find(game => game.slug === 'sabasaba');
  const games = buildGamesFromRows(rows.filter(row => row.is_active === true), combined)
    .filter(game => isVisibleGame(game, true)).map(withVerifiedPlayUrl)
    .sort((a, b) => b.displayOrder - a.displayOrder);
  const groups = new Map(Object.entries(areas).map(([id, area]) => [id, { label: area.label, cards: [] }]));
  groups.set('other', { label: 'その他', cards: [] });
  for (const game of games) {
    const url = playUrl(game.url);
    if (!url) continue;
    const group = groups.get(areaByGame.get(url.pathname.split('/')[1]) || 'other');
    const slug = escape(game.slug);
    const coverUrl = { mojisu_mahou: 'https://chameleonjp-lab.github.io/mojisu_mahou/assets/share-mage.jpg',
      liquid_reversi: 'https://chameleonjp-lab.github.io/liquid_reversi/assets/liquid-reversi-share.jpg?v=2',
      otoshidama_chinchiro: 'https://chameleonjp-lab.github.io/otoshidama_chinchiro/assets/otoshidama-chinchiro-share.jpg',
      haken_no_santaclaus: 'https://chameleonjp-lab.github.io/haken_no_santaclaus/og-image.jpg?v=b8827dde3cc4',
      tsunawataru: 'https://chameleonjp-lab.github.io/tsunawataru/social/tsunawataru-home.jpg',
      elevator_jump: 'https://chameleonjp-lab.github.io/elevator_jump/images/share.jpg' }[game.slug];
    const cover = coverUrl
      ? `<img class="guide-cover" itemprop="image" src="${coverUrl}" width="1200" height="${['tsunawataru', 'haken_no_santaclaus'].includes(game.slug) ? 600 : 630}" alt="" loading="lazy" decoding="async" />`
      : '';
    group.cards.push(`        <li itemprop="mentions" itemscope itemtype="https://schema.org/VideoGame">
          <h3 id="title-${slug}"><a itemprop="url" href="${escape(url.href)}">${cover}<span itemprop="name">${escape(game.title)}</span></a></h3>
          <p itemprop="description">${escape(game.description)}</p>${game.slug === 'liquid_reversi' ? '' : `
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
