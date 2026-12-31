// Only for game redirect pages on the original site. Navigation is owned by
// the caller and must not depend on this optional helper loading or finishing.
const old = 'https://chameleonjp-lab.github.io';
const statusOf = status => Object.freeze({status, pending: status === 'pending'});
let attempt;

async function inspect() {
  // The existing sender wakes itself on import. It owns all receipt IDs,
  // acknowledgement checks and backoff. Never call recordPlayStart here.
  const sender = import('./play-start.js').then(() => true, () => false);
  const {inspectQueues} = await import('./records/pending.mjs');
  const scan = await inspectQueues(window.localStorage);
  if (scan.games.length) return 'pending';
  if (scan.incomplete || !(await sender)) return 'unknown';
  // "clear" only means the scanner found no candidates, not server acceptance.
  return 'clear';
}

async function check() {
  let timer;
  let status;
  try {
    status = await Promise.race([
      inspect(),
      new Promise(resolve => { timer = setTimeout(() => resolve('unknown'), 900); })
    ]);
  } catch {
    status = 'unknown';
  } finally {
    clearTimeout(timer);
  }
  const detail = statusOf(status);
  try {
    window.dispatchEvent(new CustomEvent('chameleonjp-migration-status', {detail}));
  } catch { /* The return value is also available to the caller. */ }
  return detail;
}

export function retryPending() {
  if (typeof window === 'undefined' || window.location.origin !== old ||
      new URL(import.meta.url).origin !== old) return Promise.resolve(statusOf('skipped'));
  return attempt ??= check();
}
