// Test only. Run on PGlite with synthetic inputs. No new RPC or migration.
// Materialize once so producing the comparison cannot call the receiver twice.
export const comparison = `
  with result as materialized (
    select public.lab_record_play_start_list_v1($1::text, $2::uuid[]) as accepted
  )
  select accepted as original,
    case when cardinality(accepted) >= 2 and accepted = $2::uuid[] then
      to_jsonb('all:' || encode(sha256(convert_to(
        'lab-start-list/1:' || $1::text || ':' || array_to_string(accepted, ','), 'UTF8'
      )), 'base64'))
    else to_jsonb(accepted) end as candidate
  from result`;

// A checksum binds a full reply to one exact request, not an authentication token.
// A bad reply must never be interpreted as a successful acknowledgement.
export async function decodeReply(slug, requested, reply, subtle = globalThis.crypto?.subtle) {
  if (typeof slug !== 'string' || !/^[a-z0-9_]{1,80}$/.test(slug) ||
      !Array.isArray(requested) || requested.length < 1 || requested.length > 16) return null;
  const format = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const ids = Array.from(requested);
  if (ids.some(id => typeof id !== 'string' || !format.test(id))) return null;
  const ordered = ids.map(id => id.toLowerCase());
  if (new Set(ordered).size !== ordered.length) return null;
  if (Array.isArray(reply)) {
    if (reply.length > ordered.length || new Set(reply).size !== reply.length ||
        Array.from(reply).some(id => !ordered.includes(id))) return null;
    return [...reply];
  }
  if (ordered.length < 2 || typeof reply !== 'string' || !/^all:[A-Za-z0-9+/]{43}=$/.test(reply)) return null;
  try {
    const raw = new TextEncoder().encode('lab-start-list/1:' + slug + ':' + ordered.join(','));
    const hash = new Uint8Array(await subtle.digest('SHA-256', raw));
    return reply === 'all:' + btoa(String.fromCharCode(...hash)) ? ordered : null;
  } catch {
    return null;
  }
}
