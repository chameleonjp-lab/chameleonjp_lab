// The visiting host controls navigation. Only this build choice controls shared
// links and search metadata. Neither catalog contents nor URL parameters enable it.
export const currentOrigin = 'https://chameleonjp-lab.github.io';
export const customOrigin = 'https://chameleonjp.com';
export function isCatalogGameUrl(value) {
  const url = new URL(value);
  return [currentOrigin, customOrigin, 'https://chameleonjp.codeberg.page'].includes(url.origin)
    && /^\/[a-z0-9_-]+\/$/i.test(url.pathname) && value === url.origin + url.pathname;
}

const expected = new Map([
  ['index.html', 4], ['games.html', 3], ['terms.html', 1],
  ['inubo-ranking.html', 1], ['ranking.html', 0], ['sitemap.xml', 4]
]);
export const publicFiles = [...expected.keys()];

export function publicPage(file, source, origin) {
  if (![currentOrigin, customOrigin].includes(origin)) throw new Error('Invalid LAB_PUBLIC_ORIGIN');
  if (origin === currentOrigin) return source;
  const pattern = file === 'sitemap.xml' ? /<loc>[^<]+<\/loc>/g :
    /<(?:link rel="canonical"|meta (?:property="og:(?:url|image)"|name="twitter:image"))[^>]*>/g;
  let count = 0;
  let result = source.replace(pattern, field => {
    const path = currentOrigin + '/chameleonjp_lab/';
    const address = file === 'sitemap.xml' ? field.slice(5, -6) : field.match(/ (?:href|content)="([^"]+)"/)?.[1];
    if (!address?.startsWith(path)) throw new Error('Unexpected public URL in ' + file);
    count++;
    return field.replace(path, origin + '/chameleonjp_lab/');
  });
  if (count !== expected.get(file)) throw new Error('Unexpected public field count in ' + file);
  if (file === 'index.html' || file === 'ranking.html') {
    const marker = 'const PUBLIC_GAME_ORIGIN = "' + currentOrigin + '";';
    if (result.split(marker).length !== 2) throw new Error('Expected one share origin in ' + file);
    result = result.replace(marker, 'const PUBLIC_GAME_ORIGIN = "' + origin + '";');
  }
  return result;
}
