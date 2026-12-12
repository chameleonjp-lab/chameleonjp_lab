import {
  source,
  target,
  limit,
  collect,
  encode,
  decode,
  describe,
  availability,
  restore,
} from './records.mjs';

const el = (id) => document.getElementById(id);
const old = location.origin === source;
const message = el('message');
const action = el('action');
let available = [];
let revision = 0;

function reset() {
  revision++;
  available = [];
  el('items').replaceChildren();
  el('preview').hidden = true;
  message.textContent = '';
  action.disabled = true;
}
function selected() {
  return available.filter((row) => row.input.checked && !row.input.disabled).map((row) => row.entry);
}
function update() {
  const n = selected().length;
  action.disabled = !n;
  action.textContent = n ? n + (old ? '件をファイルに保存' : '件をこの端末に復元') : '記録を選んでください';
}
function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function preview(entries, skipped = []) {
  if (!entries.length) message.textContent = '引き継げる記録が見つかりません。';
  if (skipped.length) message.textContent += '\n読み取れなかった項目は元のままです。\n' + skipped.join('、');
  let blocked = 0;
  for (const entry of entries) {
    const { title, detail } = describe(entry);
    const reason = old ? '' : availability(localStorage, entry);
    const row = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.disabled = !!reason;
    if (reason) blocked++;
    input.addEventListener('change', update);
    const info = document.createElement('span');
    info.append(element('strong', title), element('small', detail), element('em', reason));
    row.append(input, info);
    el('items').append(row);
    available.push({ entry, input });
  }
  el('note').textContent =
    entries.length +
    '件のうち' +
    (entries.length - blocked) +
    '件を選べます。' +
    (old ? '元の記録は残ります。' : 'すでにある記録は上書きしません。');
  el('preview').hidden = !entries.length;
  update();
}

function download(entries) {
  // A game may have saved another round after the player selected the records.
  const current = collect(localStorage);
  const chosen = new Set(entries.map((item) => item.id));
  const latest = current.entries.filter((item) => chosen.has(item.id));
  if (JSON.stringify(latest) !== JSON.stringify(entries)) {
    reset();
    preview(current.entries, current.skipped);
    message.textContent =
      '記録が変わりました。内容を確認して、もう一度選んでください。' + message.textContent;
    return;
  }
  const url = URL.createObjectURL(new Blob([encode(entries)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'chameleonjp-records-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
  document.body.append(link);
  try {
    link.click();
    message.textContent =
      '「ファイル」に保存できたか確認してください。元のサイトのデータは消さずに残してください。';
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}
function apply(entries) {
  const results = restore(localStorage, entries);
  reset();
  const count = results.filter((row) => row.saved).length;
  message.textContent =
    count +
    '件の復元を確認しました。ゲームを開いて記録を確認してください。\n' +
    results
      .map((row) => describe(entries.find((e) => e.id === row.id)).title + '　' + row.message)
      .join('\n');
}

function init() {
  if (window.top !== window.self || (!old && location.origin !== target)) return;
  el('panel').hidden = false;
  if (old) {
    el('guide').textContent =
      '旧サイトで遊んだブラウザを使い、移したい記録を「ファイル」に保存します。保存したファイルは人に渡さないでください。';
    el('scan').hidden = false;
    el('scan').onclick = () => {
      reset();
      try {
        const { entries, skipped } = collect(localStorage);
        preview(entries, skipped);
      } catch {
        reset();
        message.textContent = '端末の保存場所を確認できませんでした。';
      }
    };
  } else {
    el('guide').textContent =
      'ゲームのタブをすべて閉じ、旧サイトで保存したファイルを選びます。選んだだけでは記録は変わりません。';
    el('upload').hidden = false;
    el('file').onchange = async (event) => {
      reset();
      const current = revision;
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      try {
        if (!file.size || file.size > limit) throw new Error();
        const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
        if (current === revision) preview(decode(text));
      } catch {
        if (current !== revision) return;
        reset();
        message.textContent =
          '読み込めません。旧サイトで保存した64 KB以内のファイルと端末の保存設定を確認してください。';
      }
    };
  }
  action.onclick = () => {
    const entries = selected();
    if (!entries.length) return;
    try {
      if (old) download(entries);
      else apply(entries);
    } catch {
      reset();
      message.textContent = '処理を確認できません。元の記録とファイルはそのまま残してください。';
    }
    message.scrollIntoView({ block: 'center' });
  };
  window.addEventListener('pagehide', reset);
}
init();
