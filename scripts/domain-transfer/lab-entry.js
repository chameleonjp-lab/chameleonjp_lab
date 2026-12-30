// Only the public Lab documents use this file. Never redirect games, records, or APIs.
(() => {
  const old = 'https://chameleonjp-lab.github.io';
  const site = 'https://chameleonjp.com';
  const here = new URL(location.href);
  const lab = /^\/chameleonjp_lab\/(?:index\.html|games\.html|ranking\.html|inubo-ranking\.html|terms\.html)?$/;
  if (here.origin !== old || !lab.test(here.pathname)) return;

  const target = new URL(here.pathname, site);
  for (const key of ['lang', 'game', 'difficulty', 'mode', 'tab', 'metric', 'course']) {
    const value = here.searchParams.get(key);
    if (value && /^[a-zA-Z0-9_.-]{1,100}$/.test(value)) target.searchParams.set(key, value);
  }
  if (/^#[a-zA-Z0-9_-]{1,120}$/.test(here.hash)) target.hash = here.hash;
  location.replace(target.href);
})();
