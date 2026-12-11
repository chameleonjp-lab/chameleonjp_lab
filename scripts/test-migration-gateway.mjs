import test from 'node:test';
import assert from 'node:assert/strict';
import { createGateway } from '../workers/migration-gateway/worker.mjs';

// All upstream responses are synthetic. Never contact Supabase or Cloudflare.
const env = {
  APP_ENV: 'rehearsal', SOURCE_ENV: 'rehearsal', ACCEPT_REQUESTS: 'true',
  SOURCE_PROJECT_REF: 'abcdefghijklmnopqrst', SOURCE_ORIGIN: 'https://abcdefghijklmnopqrst.supabase.co',
  SOURCE_PUBLISHABLE_KEY: 'sb_publishable_fixture', CLIENT_ORIGIN: 'https://rehearsal.example',
};
function request(route = 'lab_record_play_start_v1', options = {}) {
  return new Request('https://gateway.example/rest/v1/rpc/' + route, {
    method: 'POST', body: '{"p_game_slug":"galaxy_shark","p_play_id":"00000000-0000-4000-8000-000000000001"}',
    ...options, headers: { apikey: env.SOURCE_PUBLISHABLE_KEY, 'content-type': 'application/json', origin: env.CLIENT_ORIGIN, ...options.headers },
  });
}
function harness(respond = () => new Response('true')) {
  const calls = [];
  return { calls, worker: createGateway(async (url, options) => { calls.push({ url, ...options }); return respond(url, options); }) };
}

test('unconfigured, disabled, mismatched and production destinations send nothing', async () => {
  const { worker, calls } = harness();
  for (const changes of [null, { ACCEPT_REQUESTS: 'false' }, { APP_ENV: 'production' }, { SOURCE_ENV: 'production' },
    { SOURCE_PROJECT_REF: 'mlpnjgezrnhdxsxolyzj', SOURCE_ORIGIN: 'https://mlpnjgezrnhdxsxolyzj.supabase.co' },
    { SOURCE_ORIGIN: 'https://mlpnjgezrnhdxsxolyzj.supabase.co' }, { SOURCE_ORIGIN: 'https://abcdefghijklmnopqrst.supabase.co.attacker.example' },
    { SOURCE_ORIGIN: 'https://abcdefghijklmnopqrst.supabase.co/path' }, { SOURCE_PUBLISHABLE_KEY: 'sb_secret_forbidden' }]) {
    const response = await worker.fetch(request(), changes === null ? {} : { ...env, ...changes });
    assert.equal(response.status, 503);
  }
  assert.equal(calls.length, 0);
});

test('original bytes, UUID, timestamp and large integer are not rewritten', async () => {
  const { worker, calls } = harness();
  const body = '{ "p_game_slug": "galaxy_shark", "p_play_id":"00000000-0000-4000-8000-000000000001", "original_at":"2026-12-11T23:59:59.123456+09:00", "integer":9007199254740993 }';
  const result = await worker.fetch(request(undefined, { body, headers: { cookie: 'private', 'x-forwarded-for': 'private', authorization: 'Bearer ' + env.SOURCE_PUBLISHABLE_KEY } }), env);
  assert.equal(await result.text(), 'true');
  assert.equal(calls.length, 1);
  assert.equal(new TextDecoder().decode(calls[0].body), body);
  assert.equal(calls[0].url, env.SOURCE_ORIGIN + '/rest/v1/rpc/lab_record_play_start_v1');
  assert.equal(calls[0].redirect, 'manual');
  assert.equal(calls[0].headers.get('apikey'), env.SOURCE_PUBLISHABLE_KEY);
  for (const name of ['cookie', 'x-forwarded-for', 'authorization']) assert.equal(calls[0].headers.has(name), false);
});

test('unaccepted legacy false and rejected receipt remain unaccepted', async () => {
  for (const body of ['false', '{"accepted":false,"reason":"start_id_conflict"}']) {
    const { worker } = harness(() => new Response(body));
    const response = await worker.fetch(request(), env);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), body);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
});

test('rate limit, conflict and server failure keep status, body and Retry-After without retry', async () => {
  for (const status of [400, 401, 403, 409, 429, 500, 503]) {
    const { worker, calls } = harness(() => new Response('{"accepted":false}', { status, headers: { 'retry-after': '120', 'set-cookie': 'do-not-expose' } }));
    const response = await worker.fetch(request(), env);
    assert.equal(response.status, status);
    assert.equal(await response.text(), '{"accepted":false}');
    assert.equal(response.headers.get('retry-after'), '120');
    assert.equal(response.headers.get('set-cookie'), null);
    assert.equal(calls.length, 1);
  }
});

test('connection lost after commit is uncertain; replay retains exact request', async () => {
  const accepted = new Map();
  let attempts = 0;
  const { worker, calls } = harness((_url, options) => {
    attempts++;
    const body = new TextDecoder().decode(options.body);
    const input = JSON.parse(body);
    if (accepted.has(input.p_play_id)) return new Response(accepted.get(input.p_play_id) === body ? 'true' : 'false');
    accepted.set(input.p_play_id, body);
    throw new Error('response lost after commit');
  });
  const first = await worker.fetch(request(), env);
  assert.equal(first.status, 503);
  assert.equal((await first.json()).code, 'upstream_outcome_unknown');
  assert.equal(attempts, 1);
  assert.equal(await (await worker.fetch(request(), env)).text(), 'true');
  assert.equal(accepted.size, 1);
  assert.deepEqual(calls[0].body, calls[1].body);
  // This fixture demonstrates forwarding, not production database idempotency.
});

test('upstream redirects never disclose the key to a second host', async () => {
  const { worker, calls } = harness(() => new Response(null, { status: 307, headers: { location: 'https://attacker.example' } }));
  assert.equal((await worker.fetch(request(), env)).status, 502);
  assert.equal(calls.length, 1);
});

test('only inventoried public routes and methods are allowed', async () => {
  const { worker, calls } = harness();
  for (const route of ['admin_reset', 'lab_record_play_start_batch_v1', '../games', '%73tart_game_play_v1', 'lab_play_summary_v1?select=*']) {
    assert.equal((await worker.fetch(request(route), env)).status, 404);
  }
  for (const method of ['GET', 'DELETE', 'PATCH', 'PUT']) {
    assert.equal((await worker.fetch(request(undefined, { method, body: undefined }), env)).status, 405);
  }
  assert.equal(calls.length, 0);
});

test('origin never substitutes for credentials; privileged and alternate-schema requests denied', async () => {
  const { worker, calls } = harness();
  for (const headers of [{ apikey: '' }, { apikey: 'sb_secret_forbidden' }, { authorization: 'Bearer service-role-fixture' },
    { 'accept-profile': 'private' }, { 'content-profile': 'private' }, { origin: 'https://attacker.example' }]) {
    assert.ok([401, 403].includes((await worker.fetch(request(undefined, { headers }), env)).status));
  }
  assert.equal(calls.length, 0);
});

test('preflight checks exact route, method and headers without calling the source', async () => {
  const { worker, calls } = harness();
  const response = await worker.fetch(request(undefined, { method: 'OPTIONS', body: undefined, headers: {
    'access-control-request-method': 'POST', 'access-control-request-headers': 'apikey, content-type',
  } }), env);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), env.CLIENT_ORIGIN);
  for (const headers of [{ 'access-control-request-method': 'DELETE' },
    { 'access-control-request-method': 'POST', 'access-control-request-headers': 'x-secret' }]) {
    assert.equal((await worker.fetch(request(undefined, { method: 'OPTIONS', body: undefined, headers }), env)).status, 403);
  }
  assert.equal(calls.length, 0);
});

test('reject invalid, oversized, compressed and other-game bodies before forwarding', async () => {
  const { worker, calls } = harness();
  for (const [options, status] of [
    [{ body: '{' }, 400], [{ body: '[]' }, 400], [{ body: 'null' }, 400], [{ body: '' }, 400],
    [{ body: '{"p_game_slug":"takkeu"}' }, 403], [{ body: ' '.repeat(65537) }, 413],
    [{ headers: { 'content-length': '65537' } }, 413], [{ headers: { 'content-type': 'text/plain' } }, 415],
    [{ headers: { 'content-encoding': 'gzip' } }, 415],
  ]) assert.equal((await worker.fetch(request(undefined, options), env)).status, status);
  assert.equal(calls.length, 0);
});

test('summary reads support GET and empty POST; caller filters cannot change the route', async () => {
  const { worker, calls } = harness(() => new Response('[{"total_plays":123}]'));
  for (const options of [{ method: 'GET', body: undefined }, { body: '{}' }]) {
    assert.equal((await worker.fetch(request('lab_play_summary_v1', options), env)).status, 200);
  }
  assert.equal(calls.length, 2);
  assert.equal((await worker.fetch(request('lab_play_summary_v1'), env)).status, 400);
  assert.equal(calls.length, 2);
});

test('cancelled callers receive no successful receipt', async () => {
  const controller = new AbortController();
  controller.abort();
  const { worker, calls } = harness();
  assert.equal((await worker.fetch(request(undefined, { signal: controller.signal }), env)).status, 503);
  assert.equal(calls.length, 0);
});

test('cancelled summary reads also stop before contacting the source', async () => {
  const controller = new AbortController();
  controller.abort();
  const { worker, calls } = harness();
  assert.equal((await worker.fetch(request('lab_play_summary_v1', { method: 'GET', body: undefined, signal: controller.signal }), env)).status, 503);
  assert.equal(calls.length, 0);
});

test('oversized source response is cancelled, not buffered indefinitely or returned as success', async () => {
  let cancelled = false;
  const { worker, calls } = harness(() => new Response(new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(1024 * 1024)); },
    cancel() { cancelled = true; },
  })));
  const result = await worker.fetch(request(), env);
  assert.equal(result.status, 503);
  assert.equal((await result.json()).code, 'upstream_outcome_unknown');
  assert.equal(cancelled, true);
  assert.equal(calls.length, 1);
});

test('caller cancellation during a stalled response cancels its stream and keeps outcome unknown', async () => {
  let cancelled = false;
  const controller = new AbortController();
  const { worker } = harness(() => {
    setTimeout(() => controller.abort(), 5);
    return new Response(new ReadableStream({ cancel() { cancelled = true; } }));
  });
  const result = await worker.fetch(request(undefined, { signal: controller.signal }), env);
  assert.equal(result.status, 503);
  assert.equal(cancelled, true);
});
