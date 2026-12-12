// Only the public Lab documents use this file. Never redirect games, records, or APIs.
(() => {
  const old = 'https://chameleonjp-lab.github.io';
  const site = 'https://chameleonjp.com';
  const here = new URL(location.href);
  const lab = /^\/chameleonjp_lab\/(?:index\.html|games\.html|ranking\.html|inubo-ranking\.html|terms\.html)?$/;
  if (here.origin !== old || !lab.test(here.pathname)) return;

  if (here.searchParams.get('legacy') !== '1') {
    const target = new URL(here.pathname, site);
    for (const key of ['lang', 'game', 'difficulty', 'mode', 'tab', 'metric', 'course']) {
      const value = here.searchParams.get(key);
      if (value && /^[a-zA-Z0-9_.-]{1,100}$/.test(value)) target.searchParams.set(key, value);
    }
    if (/^#[a-zA-Z0-9_-]{1,120}$/.test(here.hash)) target.hash = here.hash;
    location.replace(target.href);
    return;
  }

  // Settings opens the old directory explicitly. Keep that choice on Lab links
  // for this visit only. Game pages keep their own exact URL and storage.
  function mark(link) {
    const url = new URL(link.href);
    if (url.origin !== old || !lab.test(url.pathname) || url.searchParams.get('legacy') === '1') return;
    url.searchParams.set('legacy', '1');
    link.href = url.href;
  }
  addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('a[href]').forEach(mark);
    new MutationObserver(changes => {
      for (const change of changes) {
        if (change.type === 'attributes' && change.target.matches('a[href]')) mark(change.target);
        for (const node of change.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.matches('a[href]')) mark(node);
          node.querySelectorAll('a[href]').forEach(mark);
        }
      }
    }).observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:['href']});
  }, { once:true });
})();
