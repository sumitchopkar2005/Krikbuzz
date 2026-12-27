import assert from 'node:assert/strict';

// Only exercise the disposable loopback API, after all browser contexts close.
const api = new URL(process.env.NEXT_PUBLIC_API_URL);
assert.equal(api.hostname, 'localhost');
assert.equal(api.protocol, 'http:');
const origin = process.env.WEB_ORIGIN;
const post = (route, body = {}) => fetch(new URL('/api/auth/' + route, api), {
  method: 'POST',
  headers: { Origin: origin, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
  redirect: 'error',
});

let status;
for (let i = 0; i <= 60; i++) {
  const response = await post('refresh');
  status = response.status;
  await response.text();
  if (status === 429) break;
  assert.equal(status, 401);
}
assert.equal(status, 429, 'Guest refresh requests must be limited');
const login = await post('login', { email: 'fan@krikbuzz.test', password: 'Fan@12345' });
assert.equal(login.status, 200, 'Guest refresh traffic must not block login');
assert.equal(login.headers.get('access-control-allow-origin'), origin);
assert.equal(login.headers.get('access-control-allow-credentials'), 'true');
const cookie = login.headers.get('set-cookie')?.split(';')[0];
assert.ok(cookie?.startsWith('kb_refresh='));
const refresh = (site) => fetch(new URL('/api/auth/refresh', api), {
  method: 'POST', headers: { Origin: site, Cookie: cookie, 'Content-Type': 'application/json' }, body: '{}',
});
const denied = await refresh('https://untrusted.invalid');
assert.equal(denied.status, 403);
assert.equal(denied.headers.has('access-control-allow-origin'), false);
assert.equal((await refresh(origin)).status, 200, 'Token rotation must retain its own budget');
