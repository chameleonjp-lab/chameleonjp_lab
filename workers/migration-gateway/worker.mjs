// B01 rehearsal only. Production activation requires a separate reviewed change.
const productionRef = 'mlpnjgezrnhdxsxolyzj';
const maxBody = 64 * 1024;
const maxResponse = 2 * 1024 * 1024;
const reads = new Set(['lab_play_summary_v1', 'lab_monthly_game_plays_v1']);
const pilot = new Set([
  'lab_record_play_start_v1', 'start_game_play_v1', 'finish_game_play_v1',
  'submit_score_idempotent_v1', 'lab_ranking_page_v1', 'get_game_play_stats',
]);
const requestHeaders = ['apikey', 'content-type', 'accept', 'prefer', 'range', 'range-unit'];
const responseHeaders = ['content-type', 'content-range', 'range-unit', 'retry-after', 'preference-applied'];
const allowedHeaders = new Set([...requestHeaders, 'authorization', 'x-client-info', 'accept-profile', 'content-profile']);

function configuration(env) {
  // Fail closed: neither missing configuration nor a production URL is usable.
  if (env.APP_ENV !== 'rehearsal' || env.SOURCE_ENV !== 'rehearsal' || env.ACCEPT_REQUESTS !== 'true') return null;
  if (!/^[a-z]{20}$/.test(env.SOURCE_PROJECT_REF ?? '') || env.SOURCE_PROJECT_REF === productionRef) return null;
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.SOURCE_PUBLISHABLE_KEY ?? '')) return null;
  if (env.SOURCE_ORIGIN !== `https://${env.SOURCE_PROJECT_REF}.supabase.co`) return null;
  try {
    const origin = new URL(env.CLIENT_ORIGIN);
    if (origin.origin !== env.CLIENT_ORIGIN || origin.protocol !== 'https:') return null;
  } catch { return null; }
  return env;
}

function headersFor(origin) {
  const headers = new Headers({ 'cache-control': 'no-store', 'vary': 'Origin', 'x-content-type-options': 'nosniff' });
  if (origin) {
    headers.set('access-control-allow-origin', origin);
    headers.set('access-control-expose-headers', responseHeaders.join(', '));
  }
  return headers;
}

function failure(status, code, origin) {
  const headers = headersFor(origin);
  headers.set('content-type', 'application/json');
  if (status >= 500) headers.set('retry-after', '60');
  return new Response(JSON.stringify({ code }), { status, headers });
}

async function readBody(request, signal, limit = maxBody, tooLarge = 'body_too_large') {
  if (!request.body) throw new Error('invalid_json');
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    while (true) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { cancel(); throw new Error(tooLarge); }
      chunks.push(value);
    }
  } catch (error) {
    cancel();
    throw error;
  } finally {
    signal.removeEventListener('abort', cancel);
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

export function createGateway(fetchUpstream = (...args) => globalThis.fetch(...args)) {
  return {
    async fetch(request, env) {
      const config = configuration(env);
      if (!config) return failure(503, 'gateway_not_ready');
      const origin = request.headers.get('origin');
      if (origin && origin !== config.CLIENT_ORIGIN) return failure(403, 'origin_not_allowed');
      const corsOrigin = origin || undefined;
      const url = new URL(request.url);
      const match = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(url.pathname);
      const route = match?.[1];
      if (url.search || (!reads.has(route) && !pilot.has(route))) return failure(404, 'route_not_allowed', corsOrigin);
      const methods = reads.has(route) ? ['GET', 'POST'] : ['POST'];
      if (request.method === 'OPTIONS') {
        const method = request.headers.get('access-control-request-method');
        const requested = (request.headers.get('access-control-request-headers') || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
        if (!origin || !methods.includes(method) || requested.some(h => !allowedHeaders.has(h))) return failure(403, 'preflight_not_allowed', corsOrigin);
        const headers = headersFor(corsOrigin);
        headers.set('access-control-allow-methods', methods.join(', '));
        headers.set('access-control-allow-headers', requested.join(', '));
        headers.set('vary', 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers');
        return new Response(null, { status: 204, headers });
      }
      if (!methods.includes(request.method)) return failure(405, 'method_not_allowed', corsOrigin);
      // Origin is a browser policy, never identity. Use only the caller's public key.
      if (request.headers.get('apikey') !== config.SOURCE_PUBLISHABLE_KEY) return failure(401, 'public_key_required', corsOrigin);
      const authorization = request.headers.get('authorization');
      if (authorization && authorization !== `Bearer ${config.SOURCE_PUBLISHABLE_KEY}`) return failure(401, 'authorization_not_supported', corsOrigin);
      for (const name of ['accept-profile', 'content-profile']) {
        if (request.headers.has(name) && request.headers.get(name) !== 'public') return failure(403, 'schema_not_allowed', corsOrigin);
      }
      if (request.headers.has('content-encoding')) return failure(415, 'encoding_not_supported', corsOrigin);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const signal = AbortSignal.any([controller.signal, request.signal]);
      try {
        let body;
        if (request.method === 'POST') {
          if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) return failure(415, 'json_required', corsOrigin);
          const length = request.headers.get('content-length');
          if (length && (!/^\d+$/.test(length) || Number(length) > maxBody)) return failure(413, 'body_too_large', corsOrigin);
          body = await readBody(request, signal);
          let value;
          try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body)); }
          catch { return failure(400, 'invalid_json', corsOrigin); }
          if (!value || typeof value !== 'object' || Array.isArray(value)) return failure(400, 'object_required', corsOrigin);
          if (pilot.has(route) && value.p_game_slug !== 'galaxy_shark') return failure(403, 'pilot_only', corsOrigin);
          if (reads.has(route) && Object.keys(value).length) return failure(400, 'unexpected_arguments', corsOrigin);
        }
        const headers = new Headers();
        for (const name of requestHeaders) if (request.headers.has(name)) headers.set(name, request.headers.get(name));
        signal.throwIfAborted();
        // No cookies, privileged credentials, alternate schemas, or forwarded IPs.
        const upstream = await fetchUpstream(config.SOURCE_ORIGIN + url.pathname, {
          method: request.method, headers, body, signal, redirect: 'manual', credentials: 'omit', cache: 'no-store',
        });
        if (upstream.status >= 300 && upstream.status < 400) {
          await upstream.body?.cancel();
          return failure(502, 'upstream_redirect_refused', corsOrigin);
        }
        // Consume under the same deadline: do not return a truncated receipt as success.
        const bytes = upstream.body
          ? await readBody(upstream, signal, maxResponse, 'upstream_response_too_large')
          : new Uint8Array();
        signal.throwIfAborted();
        const response = headersFor(corsOrigin);
        for (const name of responseHeaders) if (upstream.headers.has(name)) response.set(name, upstream.headers.get(name));
        return new Response([204, 205, 304].includes(upstream.status) ? null : bytes, { status: upstream.status, headers: response });
      } catch (error) {
        if (error.message === 'body_too_large') return failure(413, 'body_too_large', corsOrigin);
        if (error.message === 'invalid_json') return failure(400, 'invalid_json', corsOrigin);
        // The source may already have committed. Keep the original IDs for client retry.
        return failure(503, 'upstream_outcome_unknown', corsOrigin);
      } finally { clearTimeout(timer); }
    },
  };
}

export default createGateway();
