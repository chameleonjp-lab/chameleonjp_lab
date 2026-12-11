const $ = id => document.getElementById(id);
const boardLabels = {first: '初回の記録', best: '自己ベスト', plays: 'プレイ回数'};
const pageSize = 500;
const maxBytes = 32 * 1024 * 1024;
let database, displayed, offset = 0, selection = 0;

export function validateArchive(data) {
  if (![1, 2].includes(data?.version) || !/^[a-z0-9_][a-z0-9_-]{0,99}$/.test(data.game) ||
      typeof data.game !== 'string' || typeof data.savedAt !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(data.savedAt) ||
      !Number.isFinite(Date.parse(data.savedAt)) || new Date(data.savedAt).toISOString() !== data.savedAt ||
      !data.boards || typeof data.boards !== 'object' || Array.isArray(data.boards) ||
      (data.version === 1 && Object.keys(data.boards).sort().join(',') !== 'best,first,plays') ||
      !Object.keys(data.boards).length || Object.keys(data.boards).length > 100) {
    throw Error('順位ファイルの形式を確認してください。');
  }
  const boards = {};
  for (const key of Object.keys(data.boards).sort()) {
    if (!key.length || key.length > 100 || ['__proto__','constructor','prototype'].includes(key)) {
      throw Error('順位表の名前を読み取れません。');
    }
    const rows = data.boards[key];
    if (!Array.isArray(rows)) throw Error('順位表を読み取れません。');
    let last = 0;
    boards[key] = rows.map((row, index) => {
      if (!Array.isArray(row) || row.length !== 3 || !Number.isSafeInteger(row[0]) ||
          row[0] < 1 || row[0] < last || (data.version === 1 && row[0] !== last && row[0] !== index + 1) ||
          typeof row[1] !== 'string' || (!Number.isSafeInteger(row[2]) && !(data.version === 2 && typeof row[2] === 'string'))) {
        throw Error('順位・表示名・記録を読み取れません。');
      }
      last = row[0];
      return row;
    });
  }
  return {version: data.version, game: data.game, savedAt: data.savedAt, boards};
}

function request(result) {
  return new Promise((resolve, reject) => {
    result.onsuccess = () => resolve(result.result);
    result.onerror = () => reject(result.error);
  });
}

export function readFileContents(data) {
  if (!Array.isArray(data?.archives)) return [validateArchive(data)];
  if (data.version !== 1 || !data.archives.length) throw Error('順位表が見つかりません。');
  const entries = data.archives.map(validateArchive);
  if (new Set(entries.map(entry => entry.game)).size !== entries.length) {
    throw Error('同じゲームの順位表が複数あります。');
  }
  return entries;
}

function save(entries) {
  return new Promise((resolve, reject) => {
    const tx = database.transaction('rankings', 'readwrite');
    const store = tx.objectStore('rankings');
    let reason;
    for (const data of entries) {
      const read = store.get(data.game);
      read.onsuccess = () => {
        const old = read.result;
        if (old && (old.savedAt > data.savedAt ||
            (old.savedAt === data.savedAt && JSON.stringify(old.boards) !== JSON.stringify(data.boards)))) {
          reason = Error('同時刻に内容が異なるか、すでに新しい順位が保存されています。');
          tx.abort();
        } else {
          store.put(data);
        }
      };
    }
    tx.oncomplete = resolve;
    tx.onabort = () => reject(reason || tx.error || Error('保存が中断されました。'));
  });
}

function render() {
  offset = Math.max(0, offset);
  const rows = displayed.boards[$('board').value];
  const body = document.querySelector('tbody');
  body.replaceChildren();
  for (const row of rows.slice(offset, offset + pageSize)) {
    const tr = body.insertRow();
    for (const value of row) tr.insertCell().textContent = String(value);
  }
  const range = rows.length ? (offset + 1) + '〜' + Math.min(offset + pageSize, rows.length) + '件目' : '0件';
  $('details').textContent = new Date(displayed.savedAt).toLocaleString('ja-JP', {timeZone: 'Asia/Tokyo'}) +
    '（日本時間）時点 ／ 全' + rows.length + '件 ／ ' + range;
  $('prev').disabled = offset === 0;
  $('next').disabled = offset + pageSize >= rows.length;
}

async function selectGame() {
  const token = ++selection;
  const game = $('game').value;
  if (!game) return;
  const value = await request(database.transaction('rankings').objectStore('rankings').get(game));
  if (token !== selection) return;
  displayed = value;
  const previous = $('board').value;
  const options = value.version === 1 ? Object.keys(boardLabels) : Object.keys(value.boards);
  $('board').replaceChildren(...options.map(key => new Option(value.version === 1 ? boardLabels[key] : key,key)));
  if (options.includes(previous)) $('board').value = previous;
  $('viewer').dataset.game = game;
  offset = 0;
  render();
}

async function refresh(preferred) {
  const keys = await request(database.transaction('rankings').objectStore('rankings').getAllKeys());
  $('game').replaceChildren(...keys.map(key => new Option(key, key)));
  if (keys.includes(preferred)) $('game').value = preferred;
  $('viewer').hidden = !keys.length;
  if (keys.length) await selectGame();
}

async function openViewer() {
  const opened = indexedDB.open('chameleonjp-operator-rankings-v1', 1);
  opened.onupgradeneeded = () => opened.result.createObjectStore('rankings', {keyPath: 'game'});
  database = await request(opened);
  await refresh();
  $('files').disabled = false;
  $('status').textContent = displayed ? 'このブラウザに保存した順位を表示しています。' : '順位ファイルを選んでください。';
  $('game').onchange = () => selectGame().catch(showError);
  $('board').onchange = () => {offset = 0; render();};
  $('prev').onclick = () => {offset -= pageSize; render();};
  $('next').onclick = () => {offset += pageSize; render();};
  $('files').onchange = async () => {
    const files = Array.from($('files').files);
    if (!files.length) return;
    $('files').disabled = true;
    let count = 0, game = $('game').value, failure = '';
    try {
      for (const file of files) {
        if (file.size > maxBytes) throw Error('1ファイルは32MB以内にしてください。');
        const entries = readFileContents(JSON.parse(await file.text()));
        await save(entries);
        game = entries[0].game;
        count++;
      }
    } catch (err) {failure = String(err.message);}
    try {
      await refresh(game);
      $('status').textContent = count + 'ファイルを保存しました。' + failure;
    } catch (err) {showError(err);}
    finally { $('files').disabled = false; $('files').value = ''; }
  };
}
function showError(error) { $('status').textContent = '保存先を読み取れません。' + error.message; }
if (typeof document !== 'undefined') {
  openViewer().catch(showError);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./ranking-archive-worker.js', {scope:'./ranking-archive.html'})
      .then(() => navigator.serviceWorker.ready)
      .then(async () => {
        if (!navigator.serviceWorker.controller) await new Promise(resolve => {
          navigator.serviceWorker.addEventListener('controllerchange', resolve, {once:true});
        });
        $('offline').textContent = 'オフラインで開く準備ができました。';
      })
      .catch(() => { $('offline').textContent = '再度開くときは通信が必要です。'; });
  }
}
