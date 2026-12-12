// chameleol 0.1.0-2aafeff3c9 and b031851, src/storage/{store,time-attack-store}.js.
// No reads from sessions, plays, submissions, account or replay stores.
import { indexedRecords } from './records.mjs';

const main = 'kamereoru';
const timed = 'kamereoru-time-attack';
const schema = {
  [main]: {
    kv: null, runs: 'slot', outbox: 'playId', records: 'playId', launches: 'launchId',
    starts: 'requestId', localResults: 'playId', practice: 'id', quarantine: 'id', cache: null,
  },
  [timed]: {
    starts: 'id', launches: 'id', outbox: 'id', records: 'id', runs: 'id', kv: 'id',
  },
};
const dbFor = (slot) => slot.key.startsWith('timeAttack') ? timed : main;
export const indexed = (entry) => indexedRecords.find((slot) => slot.id === entry.id);

function open(name, create) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    let missing = false, stopped = false;
    request.onblocked = () => { stopped = true; reject(new Error('blocked')); };
    request.onerror = () => missing ? resolve(null) : reject(request.error);
    request.onupgradeneeded = (event) => {
      if (!create || stopped || event.oldVersion !== 0) {
        missing = !create && event.oldVersion === 0;
        request.transaction.abort();
        return;
      }
      // Only on explicit restore into a fresh profile. Mirror the full v1 layout.
      for (const [key, keyPath] of Object.entries(schema[name])) {
        request.result.createObjectStore(key, { keyPath, autoIncrement: key === 'quarantine' });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      if (!stopped && Object.keys(schema[name]).every((n) => db.objectStoreNames.contains(n))) {
        const kv = db.transaction('kv').objectStore('kv');
        if (kv.keyPath === schema[name].kv && !kv.autoIncrement) return resolve(db);
      }
      db.close();
      reject(new Error('schema'));
    };
  });
}
function run(db, write, execute) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', write ? 'readwrite' : 'readonly');
    tx.onabort = () => reject(tx.error || new Error('aborted'));
    const req = execute(tx.objectStore('kv'));
    tx.oncomplete = () => resolve(req.result);
  });
}
export async function lookup() {
  const values = new Map(), failed = new Set(), entries = [], skipped = [];
  for (const name of [main, timed]) {
    const slots = indexedRecords.filter((slot) => dbFor(slot) === name);
    let db;
    try {
      db = await open(name, false);
      if (!db) continue;
      for (const slot of slots) {
        const raw = await run(db, false, (store) => store.get(slot.key));
        if (raw === undefined) continue;
        values.set(slot.id, true);
        const data = slot.extract(raw);
        if (data === undefined) continue;
        if (slot.check(data)) entries.push({ id: slot.id, data });
        else skipped.push(slot.title);
      }
    } catch {
      for (const slot of slots) { failed.add(slot.id); skipped.push(slot.title); }
    } finally { db?.close(); }
  }
  return { values, failed, entries: entries.filter((row) => !failed.has(row.id)), skipped };
}
export async function addIndexed(entry) {
  const slot = indexed(entry);
  let db;
  try {
    if (!slot || !slot.check(entry.data)) throw new Error('record');
    const name = dbFor(slot);
    db = await open(name, true);
    const raw = slot.restore(entry.data);
    // add, never put: a concurrent game save or a retry cannot replace any existing key.
    await run(db, true, (store) => name === main ? store.add(raw, slot.key) : store.add(raw));
    const saved = await run(db, false, (store) => store.get(slot.key));
    if (JSON.stringify(slot.extract(saved)) !== JSON.stringify(entry.data)) throw new Error('verify');
    return { id: entry.id, saved: true, message: '' };
  } catch {
    return { id: entry.id, saved: false, message: '保存を確認できません' };
  } finally { db?.close(); }
}
