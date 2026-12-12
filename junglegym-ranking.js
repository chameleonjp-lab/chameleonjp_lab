const MODES = ['normal', 'hard', 'oni_hard'];
const PAGE_SIZE = 500;

export function mountJungleGymRanking(host, { gameUrl, request, share }) {
  mountPagedRanking(host, {
    gameUrl, share, modes: MODES, labels: ['ふつう', 'むずかしい', '鬼むず'], unit: 'pt', minScore: 1, maxScore: 1000,
    stats: () => request('junglegym_stats_v1'),
    board: (mode, offset, limit) => request('junglegym_board_v1', { p_mode: mode, p_offset: offset, p_limit: limit }),
  });
}

export function mountMedjedRanking(host, { gameUrl, request, share }) {
  mountPagedRanking(host, {
    gameUrl, share, unit: '点', minScore: 0, maxScore: 2147483647, showWave: true,
    stats: () => request('medjed_stats_v1'),
    board: (_, offset, limit) => request('medjed_board_v1', { p_offset: offset, p_limit: limit }),
  });
}

export function mountSantaRanking(host, { gameUrl, shareUrl = gameUrl, request }) {
  mountPagedRanking(host, {
    stats: () => request('santa_play_stats_v1'),
    gameUrl, explicitPlayLanguage: true, shareLabel: 'Xにシェア',
    share: () => {
      const query = new URLSearchParams({ text: document.title, url: shareUrl, hashtags: '派遣のサンタクロース' });
      window.open('https://twitter.com/intent/tweet?' + query, '_blank', 'noopener,noreferrer');
    },
    unit: ' pt', minScore: 0, maxScore: Number.MAX_SAFE_INTEGER,
    board: async (_, offset, limit) => {
      const rows = await request('santa_ranking_page_v1', {
        p_offset: offset, p_limit: limit,
      });
      return rows.map(row => ({ rank: row.rank_no, display_name: row.display_name, score: row.score, has_more: row.has_more }));
    },
  });
}

export function mountChinchiroRanking(host, { gameUrl, request, share }) {
  const fields = { rounds: 'rounds', streak: 'streak', single: 'single_win', winnings: 'winnings', loss: 'loss_money', net: 'settlement' };
  mountPagedRanking(host, {
    gameUrl, share, shareLabel: 'Xにシェア', explicitPlayLanguage: true, modes: Object.keys(fields),
    labels: ['勝負数', '最大連勝', '最大一撃', '1プレイの勝ち金', '1プレイの負け金', '最終精算'],
    groupLabel: 'ランキング切り替え', parameter: 'metric', unit: '', minScore: -Number.MAX_SAFE_INTEGER, maxScore: Number.MAX_SAFE_INTEGER,
    stats: () => request('get_game_play_stats', { p_game_slug: 'otoshidama_chinchiro' }),
    board: async (mode, offset, limit) => {
      const rows = await request('chinchiro_board_v1', {p_metric: mode, p_offset: offset, p_limit: limit});
      const locale = document.documentElement.lang;
      const number = new Intl.NumberFormat(locale);
      const yen = new Intl.NumberFormat(locale, {style: 'currency', currency: 'JPY'});
      const percent = new Intl.NumberFormat(locale, {style: 'percent', maximumFractionDigits: 1});
      return rows.map(row => {
        const rounds = row.wins + row.losses + row.draws;
        const score = mode === 'rounds' ? rounds : row[fields[mode]];
        return { rank: row.rank_no, display_name: row.display_name, score, has_more: row.has_more,
          scoreText: mode === 'rounds' || mode === 'streak' ? number.format(score) : yen.format(score),
          details: mode === 'rounds' ? [
            ['勝ち', number.format(row.wins)], ['負け', number.format(row.losses)],
            ['引き分け', number.format(row.draws)], ['勝率', percent.format(rounds ? row.wins / rounds : 0)],
          ] : null };
      });
    }
  });
  const group = host.querySelector('#jungle-modes');
  group.className = 'ranking-switch chinchiro-tabs';
  const observer = new ResizeObserver(entries => {
    for (const {target} of entries) {
      const button = target.closest('button');
      const full = button.querySelector('.full-label');
      const style = getComputedStyle(button);
      const width = button.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      button.classList.toggle('short-label-needed', full.offsetWidth > width);
    }
  });
  for (const button of group.children) {
    button.className = 'ranking-tab';
    if (!['winnings', 'loss'].includes(button.dataset.difficulty)) continue;
    const full = document.createElement('span');
    full.className = 'full-label';
    full.textContent = button.textContent;
    const short = document.createElement('span');
    short.className = 'short-label';
    short.textContent = full.textContent.replace('プレイ', '回');
    button.replaceChildren(full, short);
    observer.observe(button);
    observer.observe(full);
  }
}

function mountPagedRanking(host, { gameUrl, share, shareLabel = 'シェア', explicitPlayLanguage = false, stats, board, modes = [], labels = [], parameter = 'difficulty', groupLabel = '難易度', unit, minScore, maxScore, showWave = false }) {
  const requested = new URL(location.href).searchParams.get(parameter);
  let mode = modes.includes(requested) ? requested : modes[0];
  const firstSize = document.querySelector('meta[name="lab-public-statistics"]') ? 100 : PAGE_SIZE;
  let page = 0;
  let shown = null;
  let token = 0;

  host.innerHTML = `
    <section class="summary-card">
      ${stats ? '<div class="stats"><div class="stat-box"><span class="stat-label">プレイ回数</span><strong class="stat-value" id="jungle-plays">–</strong><button class="button secondary" type="button" id="jungle-stats-retry" hidden>再試行</button></div></div>' : ''}
      <div class="actions">
        <a class="button link-callout" id="jungle-play">ゲームで遊ぶ</a>
        <button class="button secondary" type="button" id="jungle-share">${shareLabel}</button>
      </div>
    </section>
    <section class="summary-card">
      <div class="actions" role="group" aria-label="${groupLabel}" id="jungle-modes" ${modes.length ? '' : 'hidden'}></div>
      <p id="jungle-status" role="status"></p>
      <ol class="ranking-list" id="jungle-board"></ol>
      <div class="actions">
        <button class="button secondary" type="button" id="jungle-prev" hidden>前へ</button>
        <button class="button secondary" type="button" id="jungle-next" hidden>次へ</button>
        <button class="button secondary" type="button" id="jungle-retry" hidden>再試行</button>
      </div>
    </section>`;
  const by = id => host.querySelector('#jungle-' + id);
  const play = new URL(gameUrl);
  function updatePlayLink() {
    const locale = document.documentElement.lang;
    if (locale === 'ja' && !explicitPlayLanguage) play.searchParams.delete('lang');
    else play.searchParams.set('lang', locale);
    by('play').href = play.href;
  }
  updatePlayLink();
  document.addEventListener('lab-language-change', updatePlayLink);
  by('share').addEventListener('click', share);
  for (let index = 0; index < modes.length; index++) {
    const key = modes[index];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button secondary';
    button.textContent = labels[index];
    button.dataset.difficulty = key;
    button.addEventListener('click', () => {
      mode = key;
      page = 0;
      loadBoard();
    });
    by('modes').append(button);
  }

  async function loadStats() {
    if (!stats) return;
    by('stats-retry').hidden = true;
    try {
      const [value] = await stats();
      if (!Number.isSafeInteger(value.total_play_count) || value.total_play_count < 0) throw new Error('Invalid play count');
      by('plays').textContent = value.total_play_count.toLocaleString();
    } catch {
      by('plays').textContent = '–';
      by('stats-retry').hidden = false;
    }
  }

  async function loadBoard() {
    const current = ++token;
    if (mode) {
      const url = new URL(location.href);
      url.searchParams.set(parameter, mode);
      history.replaceState(null, '', url);
    }
    for (const button of by('modes').children) {
      const selected = button.dataset.difficulty === mode;
      button.setAttribute('aria-pressed', String(selected));
      button.classList.toggle('secondary', !selected);
    }
    if (mode !== shown?.mode) { by('board').replaceChildren(); shown=null; }
    const offset = page ? firstSize + (page-1)*PAGE_SIZE : 0;
    const size = page ? PAGE_SIZE : firstSize;
    by('status').textContent = '読み込み中';
    by('prev').hidden = by('next').hidden = by('retry').hidden = true;
    try {
      const rows = await board(mode, offset, size + 1);
      if (current !== token) return;
      if (!Array.isArray(rows) || rows.length > size + 1 || rows.some(row =>
        !Number.isSafeInteger(row.rank) || row.rank < 1 || typeof row.display_name !== 'string' ||
        !Number.isInteger(row.score) || row.score < minScore || row.score > maxScore ||
        (showWave && (!Number.isInteger(row.wave) || row.wave < 1 || row.wave > 40)))) {
        throw new Error('Invalid ranking');
      }
      const fragment = document.createDocumentFragment();
      for (const row of rows.slice(0, size)) {
        const item = document.createElement('li');
        item.className = 'detail-row';
        const name = document.createElement('span');
        name.className = 'player-name';
        name.textContent = row.display_name;
        if (showWave) {
          const wave = document.createElement('small');
          wave.style.display = 'block';
          wave.textContent = `到達ウェーブ ${row.wave} / 40`;
          name.append(wave);
        }
        for (const [className, value] of [
          ['rank-no', row.rank], ['rank-score', row.scoreText ?? ((showWave ? row.score.toLocaleString() : row.score) + unit)],
        ]) {
          const cell = document.createElement('span');
          cell.className = className;
          cell.textContent = value;
          item.append(cell);
        }
        item.insertBefore(name, item.lastChild);
        if (row.details) {
          const detail = document.createElement('small');
          detail.className = 'round-breakdown';
          for (const [label, value] of row.details) {
            const pair = document.createElement('span');
            const key = document.createElement('span');
            key.textContent = label;
            pair.append(key, ' ' + value);
            detail.append(pair);
          }
          item.append(detail);
        }
        fragment.append(item);
      }
      by('board').replaceChildren(fragment);
      const from = offset + 1;
      shown = {page,mode,more:rows.length>size || rows[0]?.has_more===true};
      by('status').textContent = rows.length
        ? `${from.toLocaleString()} – ${(from + Math.min(rows.length, size) - 1).toLocaleString()}`
        : '記録はまだありません';
      by('next').hidden = !shown.more;
    } catch (error) {
      if (current !== token) return;
      by('status').textContent = '取得できませんでした';
      by('retry').hidden = false;
      const failed = page;
      if (shown) { page=shown.page; by('next').hidden=!shown.more; }
      by('retry').onclick = () => { page=failed; loadBoard(); };
    }
    by('prev').hidden = page === 0;
  }

  by('prev').addEventListener('click', () => { page -= 1; loadBoard(); });
  by('next').addEventListener('click', () => { page += 1; loadBoard(); });

  by('stats-retry')?.addEventListener('click', loadStats);
  loadStats();
  loadBoard();
}
