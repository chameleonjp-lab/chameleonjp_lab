import {
  source, target, limit, records, indexedRecords, collect, encode, decode, describe, availability, restore,
} from './records.mjs';
import { languages, resolve, titles } from './languages.mjs';

import { games, inspectQueues } from './pending.mjs';
import { indexed, lookup, addIndexed } from './indexed.mjs';

const el = (id) => document.getElementById(id);
const old = location.origin === source;
const message = el('message');
const action = el('action');
let exporting = old;
let available = [];
let revision = 0;
let language;
let lastCheck;
const transferable = new Set([...records, ...indexedRecords].map(r => r.title.split('　')[0]));
const excluded = [...games.values()].filter(name => !transferable.has(name));

function reset() {
  revision++;
  lastCheck = undefined;
  el('queues').hidden = true;
  el('reminder').hidden = true;
  el('games').replaceChildren();
  available = [];
  el('items').replaceChildren();
  el('preview').hidden = true;
  el('file').value = '';
  el('copy').value = '';
  el('report').textContent = '';
  el('verify').open = false;
  message.textContent = '';
  action.disabled = true;
}
function selected() {
  return available.filter((row) => row.input.checked && !row.input.disabled).map((row) => row.entry);
}
function update() {
  const n = selected().length;
  action.disabled = !n;
  action.textContent = n ? (exporting ? language.save : language.restore) + ' (' + n + ')' : language.pick;
}
function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function titleFor(title) {
  if (language.code === 'ja') return title;
  const [game, suffix] = title.split('　');
  const name = titles.find((row) => row[0] === game)?.[languages.indexOf(language)] || game;
  const labels = { 'ノーマル': 'I', 'ハード': 'II', '前の版': 'v2', '初期版': 'v1' };
  return name + (suffix ? ' · ' + (labels[suffix] || suffix) : '');
}
function detailFor(entry) {
  const detail = describe(entry).detail;
  if (language.code === 'ja') return detail;
  if (entry.id === 'tsuna-distance') return detail;
  if (entry.id === 'elevator-practice') return entry.data === 'used' ? '✓' : '↷';
  if (entry.id.startsWith('rotation-') || /案内を確認済み|初進化済み/.test(detail)) return '✓';
  if (entry.id === 'sabasaba') return [entry.data.normal ?? '—', entry.data.endless ?? '—'].join(' / ');
  return detail.match(/-?\d+(?:\.\d+)?%?|[SABC]/g)?.join(' · ') || '—';
}
async function scan() {
  const [extra, queues] = await Promise.all([lookup(), inspectQueues(localStorage)]);
  const data = collect(localStorage);
  return {
    entries: [...data.entries, ...extra.entries],
    skipped: [...data.skipped, ...extra.skipped],
    queues,
  };
}
function showQueues(report) {
  lastCheck = report;
  const warning = !!report.games.length || report.incomplete;
  const panel = el('queues');
  panel.hidden = false;
  el('reminder').textContent = '⚠ ' + language.reminder;
  el('reminder').hidden = !warning;
  panel.classList.toggle('warning', warning);
  el('summary').textContent = [
    report.games.length ? language.pending : '',
    report.incomplete ? language.unknown : '',
    !warning ? language.clear : '',
  ].filter(Boolean).join('\n');
  el('games').replaceChildren();
  for (const slug of report.games) {
    const link = element('a', titleFor(games.get(slug)) + ' ↗');
    link.href = '/' + slug + '/';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const item = document.createElement('li');
    item.append(link);
    el('games').append(item);
  }
  el('again').hidden = !warning;
}
function preview(entries, skipped = [], extra) {
  const notices = [];
  if (!entries.length) notices.push(language.empty);
  if (skipped.length) notices.push(language.error, ...skipped.map(titleFor));
  message.textContent = notices.join('\n');
  let count = 0;
  for (const entry of entries) {
    const reason = exporting ? '' : !indexed(entry) ? availability(localStorage, entry)
      : extra.failed.has(entry.id) ? '保存場所を確認できません'
      : extra.values.has(entry.id) ? '保存済みのため対象外' : '';
    const row = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.disabled = !!reason;
    if (!reason) count++;
    input.addEventListener('change', update);
    const info = document.createElement('span');
    info.append(element('strong', titleFor(describe(entry).title)), element('small', detailFor(entry)));
    if (reason) info.append(element('em', reason.startsWith('保存済み') ? language.exists : language.error));
    row.append(input, info);
    el('items').append(row);
    available.push({ entry, input });
  }
  el('note').textContent = language.pick + ' · ' + count + ' / ' + entries.length;
  el('preview').hidden = !entries.length;
  el('all').disabled = !count;
  update();
}
async function download(entries) {
  const rev = revision;
  const current = await scan();
  if (rev !== revision) return;
  const chosen = new Set(entries.map((item) => item.id));
  const latest = current.entries.filter((item) => chosen.has(item.id));
  if (JSON.stringify(latest) !== JSON.stringify(entries) ||
      JSON.stringify(current.queues) !== JSON.stringify(lastCheck)) {
    reset();
    showQueues(current.queues);
    preview(current.entries, current.skipped);
    message.textContent = language.changed + '\n' + message.textContent;
    return;
  }
  const data = encode(entries, location.origin);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'chameleonjp-' + (old ? 'old-' : 'new-') + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
  document.body.append(link);
  try {
    link.click();
    message.textContent = language.downloaded;
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}
async function apply(entries) {
  const results = [];
  for (const entry of entries) {
    results.push(indexed(entry) ? await addIndexed(entry) : restore(localStorage, [entry])[0]);
  }
  reset();
  const count = results.filter((row) => row.saved).length;
  const details = results.map((row, i) => {
    const reason = row.message.startsWith('保存済み') ? language.exists : language.error;
    return titleFor(describe(entries[i]).title) + '　' + (row.saved ? '✓' : reason);
  });
  message.textContent = [count + (language.code === 'ja' ? '' : ' ') + language.restored, ...details].join('\n');
}
function render() {
  reset();
  document.documentElement.lang = language.code;
  document.title = language.title + ' | ChameleonJP';
  el('lang').value = language.code;
  for (const id of ['title', 'notice', 'scan', 'choose', 'all', 'back', 'pick']) el(id).textContent = language[id];
  el('scope').textContent = language.scope + ' (' + excluded.length + ')';
  el('excluded').textContent = excluded.map(titleFor).join(language.code === 'ja' ? '、' : ' · ');
  el('again').textContent = language.scan;
  el('back').href = '../?lang=' + language.code;
  el('switch').textContent = exporting ? language.restore : language.save;
  el('guide').textContent = exporting ? language.before : language.after;
  el('check').textContent = language.check;
  el('chooseCopy').textContent = language.choose;
  el('verify').hidden = !exporting;
  el('scan').hidden = !exporting;
  el('upload').hidden = exporting;
}
// A successful decode alone says nothing about progress made after a download.
// Only compare the allowlisted data. Do not read queues or write to storage.
async function compareFile(entries) {
  const title = entry => titleFor(describe(entry).title);
  const details = entries.map(entry => title(entry) + ' · ' + detailFor(entry));
  const extra = await lookup();
  const local = collect(localStorage);
  const current = new Map([...local.entries, ...extra.entries].map(row => [row.id, row]));
  const missing = new Set([...local.skipped, ...extra.skipped].map(titleFor));
  const different = [];
  for (const entry of entries) {
    const saved = current.get(entry.id);
    if (!saved) missing.add(title(entry));
    else if (JSON.stringify(saved.data) !== JSON.stringify(entry.data)) different.push(title(entry));
    current.delete(entry.id);
  }
  const warnings = [];
  if (missing.size) warnings.push('⚠ ' + language.unverified, ...missing);
  if (different.length) warnings.push('⚠ ' + language.different, ...different);
  if (current.size) warnings.push(language.omitted + ' (' + current.size + ')', ...[...current.values()].map(title));
  if (!warnings.length) return ['✓ ' + entries.length + ' · ' + language.match, ...details].join('\n');
  return [...warnings, '', language.check + ' (' + entries.length + ')', ...details].join('\n');
}

function init() {
  if (window.top !== window.self || (!old && location.origin !== target)) return;
  const lang = el('lang');
  for (const l of languages) lang.add(new Option(l.name, l.code));
  let saved;
  try { saved = localStorage.getItem('chameleonjp_lab_language'); } catch { /* use browser */ }
  language = resolve(new URLSearchParams(location.search).get('lang') || saved || navigator.language);
  lang.onchange = () => { language = resolve(lang.value); render(); };
  el('switch').onclick = () => { exporting = !exporting; render(); };
  el('all').onclick = () => {
    const check = available.some((r) => !r.input.disabled && !r.input.checked);
    for (const {input} of available) input.checked = check && !input.disabled;
    update();
  };
  render();
  el('panel').hidden = false;
  el('again').onclick = el('scan').onclick = async () => {
    reset();
    if (!exporting) return;
    const rev = revision;
    try {
      const { entries, skipped, queues } = await scan();
      if (rev !== revision) return;
      showQueues(queues);
      preview(entries, skipped);
    } catch {
      if (rev !== revision) return;
      reset();
      showQueues({ games: [], incomplete: true });
      message.textContent = language.error;
    }
  };
  let reading = 0;
  // Never keep a previous check mark next to a fresh download or a later tab update.
  function clearComparison() {
    reading++;
    el('report').textContent = '';
  }
  window.addEventListener('storage', clearComparison);
  el('copy').onchange = async (event) => {
    const file = event.target.files[0];
    const current = revision;
    const token = ++reading;
    el('copy').value = '';
    el('report').textContent = '';
    if (!file || !exporting) return;
    try {
      if (!file.size || file.size > limit) throw new Error();
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      const entries = decode(text, location.origin);
      if (current !== revision || token !== reading) return;
      const report = await compareFile(entries);
      if (current === revision && token === reading) el('report').textContent = report;
    } catch {
      if (current === revision && token === reading) el('report').textContent = language.error;
    }
  };
  el('file').onchange = async (event) => {
    const file = event.target.files[0];
    reset();
    const current = revision;
    if (!file || exporting) return;
    try {
      if (!file.size || file.size > limit) throw new Error();
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      const entries = decode(text, old ? target : source);
      const extra = entries.some(indexed) ? await lookup() : null;
      if (current === revision) preview(entries, [], extra);
    } catch {
      if (current !== revision) return;
      reset();
      message.textContent = language.error;
    }
  };
  action.onclick = async () => {
    const entries = selected();
    if (!entries.length) return;
    const fields = [lang, ...document.querySelectorAll('input:not(:disabled),button:not(:disabled)')];
    for (const node of fields) node.disabled = true;
    try {
      if (exporting) {
        clearComparison();
        await download(entries);
      } else await apply(entries);
    } catch {
      reset();
      message.textContent = language.error;
    }
    for (const node of fields) if (node !== action && node.isConnected) node.disabled = false;
    update();
    const warning = exporting && !el('reminder').hidden && action.disabled;
    (warning ? el('queues') : message).scrollIntoView({ block: warning ? 'start' : 'center' });
  };
  window.addEventListener('pagehide', reset);
}
init();
