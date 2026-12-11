(() => {
  if (!(globalThis.location?.origin === "https://chameleonjp-lab.github.io" || globalThis.location?.origin === "https://chameleonjp.com")) return;
  const legacy = 'chameleonjp-lab:play-start:v1:';
  const retained = 'chameleonjp-lab:play-start-retained:v2:';
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const segment = /^[a-z0-9][a-z0-9_-]{0,79}$/;
  let storage;
  try { storage = globalThis.localStorage; } catch { return; }
  if (!storage) return;
  function retain(key) {
    if (typeof key !== 'string' || !key.startsWith(legacy)) return;
    const id = key.slice(legacy.length);
    if (!uuid.test(id)) return;
    try {
      const value = storage.getItem(key);
      const row = JSON.parse(value);
      if (row?.id !== id || typeof row.slug !== 'string' || !segment.test(row.slug)
          || !Number.isSafeInteger(row.time) || row.time < 0) return;
      // Never send, delete, or overwrite. The existing sender handles these
      // copied IDs only when it would otherwise run and owns all retry policy.
      if (storage.getItem(retained + id) === null) storage.setItem(retained + id, value);
    } catch { /* Leave the original intact; another foreground scan can retry. */ }
  }
  function retainExisting() {
    try {
      // Snapshot before copying so adds do not change the scan.
      const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
      for (const key of keys) retain(key);
    } catch { /* Storage unavailable; this must not block the directory. */ }
  }
  retainExisting();
  globalThis.addEventListener('pageshow', event => { if (event.persisted) retainExisting(); });
  globalThis.document?.addEventListener('visibilitychange', () => {
    if (globalThis.document.visibilityState === 'visible') retainExisting();
  });
  globalThis.addEventListener('storage', event => {
    if (event.storageArea === storage && event.newValue !== null) retain(event.key);
  });
})();
