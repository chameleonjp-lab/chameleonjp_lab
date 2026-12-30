// Only the second, scheduled attempt may skip a build. A missing receipt
// always falls back to the full publisher and its existing consistency checks.
const repo = 'chameleonjp-lab/chameleonjp_lab';
const receipt = 'https://raw.githubusercontent.com/' + repo + '/lab-public-counts/public-stats-receipt.json';

export async function exportedThisHour(request = fetch, now = Date.now()) {
  try {
    const response = await request(receipt, {
      signal: AbortSignal.timeout(8000), redirect: 'error', cache: 'no-store'
    });
    if (!response.ok) return false;
    const text = await response.text();
    if (text.length > 2048) return false;
    const row = JSON.parse(text);
    const stamp = Date.parse(row.generated_at);
    return row.repository === repo && row.schema === 1 &&
      typeof row.generated_at === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(row.generated_at) &&
      /^[a-f0-9]{64}$/.test(row.sha256) &&
      Math.floor(stamp / 3600000) === Math.floor(now / 3600000) && stamp <= now;
  } catch {
    return false;
  }
}
