import assert from 'node:assert/strict';
import test from 'node:test';
import { app } from '../src/index.ts';
import {
  escapeHtml,
  safeRedirectUrl,
  sha256Base64Url,
  verifyRazorpaySignature,
} from '../src/lib/security.ts';

function createMemoryKv(): KVNamespace {
  const store = new Map<string, string>();
  return {
    get: async (key: string) => store.get(key) ?? null,
    put: async (key: string, value: string) => {
      store.set(key, value);
    },
    delete: async (key: string) => {
      store.delete(key);
    },
    list: async (opts?: { prefix?: string }) => {
      const prefix = opts?.prefix || '';
      const keys = Array.from(store.keys())
        .filter((k) => k.startsWith(prefix))
        .map((name) => ({ name }));
      return { keys, list_complete: true, cacheStatus: null };
    },
  } as unknown as KVNamespace;
}

function createTestEnv(kv = createMemoryKv()) {
  return {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'anon-test-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-test-key',
    SUPABASE_JWT_SECRET: 'super-secret-jwt-signing-key-32-chars!!',
    GATEWAY_SECRET: 'gw-secret-123456',
    ADMIN_SECRET: 'admin-secret-987654',
    RAZORPAY_KEY_ID: 'rzp_test_123',
    RAZORPAY_KEY_SECRET: 'rzp_secret_xyz',
    RATE_LIMITER: kv,
    ZUUP_OAUTH: kv,
  };
}

test('Public routes and health endpoint respond cleanly', async () => {
  const env = createTestEnv();
  for (const path of ['/', '/docs', '/api', '/security', '/privacy', '/terms', '/health']) {
    const res = await app.request(path, {}, env);
    assert.equal(res.status, 200, `Expected 200 on ${path}`);
  }
  const health = (await (await app.request('/api/health', {}, env)).json()) as {
    edge: string;
    payments: string;
  };
  assert.equal(health.edge, 'operational');
  assert.equal(health.payments, 'operational');
});

test('OIDC discovery returns standard provider metadata', async () => {
  const env = createTestEnv();
  const res = await app.request('https://auth.zuup.dev/.well-known/openid-configuration', {}, env);
  assert.equal(res.status, 200);
  const body = (await res.json()) as Record<string, unknown>;
  assert.equal(body.issuer, 'https://auth.zuup.dev');
  assert.equal(body.authorization_endpoint, 'https://auth.zuup.dev/authorize');
  assert.equal(body.token_endpoint, 'https://auth.zuup.dev/api/oauth/token');
});

test('OAuth PKCE flow rejects bad verifier and burns single-use code cleanly', async () => {
  const kv = createMemoryKv();
  const env = createTestEnv(kv);
  const verifier = 'verifier-sample-1234567890-abcdef';
  const challenge = await sha256Base64Url(verifier);

  await kv.put(
    'authcode_zcode_test_1',
    JSON.stringify({
      access_token: 'sb-access-123',
      refresh_token: 'sb-refresh-123',
      client_id: 'zuupclubs',
      redirect_uri: 'https://clubs.zuup.dev/callback',
      code_challenge: challenge,
      code_challenge_method: 'S256',
      user: { id: 'usr_1', email: 'user@zuup.dev', user_metadata: { full_name: 'Zuup Member' } },
    }),
  );

  // Reject wrong PKCE verifier without burning code
  const badRes = await app.request(
    'https://auth.zuup.dev/api/oauth/token',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: 'zuupclubs',
        code: 'zcode_test_1',
        redirect_uri: 'https://clubs.zuup.dev/callback',
        code_verifier: 'wrong-verifier',
      }),
    },
    env,
  );
  assert.equal(badRes.status, 400);

  // Accept valid PKCE verifier
  const okRes = await app.request(
    'https://auth.zuup.dev/api/oauth/token',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: 'zuupclubs',
        code: 'zcode_test_1',
        redirect_uri: 'https://clubs.zuup.dev/callback',
        code_verifier: verifier,
      }),
    },
    env,
  );
  assert.equal(okRes.status, 200);
  const tokens = (await okRes.json()) as { access_token: string; id_token: string };
  assert.equal(tokens.access_token, 'sb-access-123');
  assert.ok(tokens.id_token && tokens.id_token.split('.').length === 3);

  // Single-use code replay blocked
  const replayRes = await app.request(
    'https://auth.zuup.dev/api/oauth/token',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: 'zuupclubs',
        code: 'zcode_test_1',
        redirect_uri: 'https://clubs.zuup.dev/callback',
        code_verifier: verifier,
      }),
    },
    env,
  );
  assert.equal(replayRes.status, 400);
});

test('Security boundaries enforce admin auth, block open redirects, and validate PostgREST tables', async () => {
  const env = createTestEnv();

  // dash.zuup.dev unauthenticated redirects to /login
  const dashRes = await app.request('https://dash.zuup.dev/', {}, env);
  assert.equal(dashRes.status, 302);
  assert.ok((dashRes.headers.get('location') || '').startsWith('https://auth.zuup.dev/login'));

  // /api/admin/metrics rejects unauthenticated requests
  const metricsUnauth = await app.request('https://auth.zuup.dev/api/admin/metrics', {}, env);
  assert.equal(metricsUnauth.status, 401);

  // /api/admin/tables/data rejects invalid SQL/PostgREST identifiers
  const sqlInject = await app.request(
    'https://auth.zuup.dev/api/admin/tables/data?table=payments;DROP%20TABLE',
    { headers: { 'x-admin-secret': env.ADMIN_SECRET } },
    env,
  );
  assert.equal(sqlInject.status, 400);

  // Proxy blocks /auth/v1/settings without valid JWT or GATEWAY_SECRET
  const settingsUnauth = await app.request('https://auth.zuup.dev/auth/v1/settings', {}, env);
  assert.equal(settingsUnauth.status, 403);
  const settingsFakeJwt = await app.request(
    'https://auth.zuup.dev/auth/v1/settings',
    { headers: { Authorization: 'Bearer a.b.c' } },
    env,
  );
  assert.equal(settingsFakeJwt.status, 403);

  // Open redirect and HTML XSS defenses
  assert.equal(safeRedirectUrl('https://evil.com/phish', '/login'), '/login');
  assert.equal(safeRedirectUrl('//evil.com', '/login'), '/login');
  assert.equal(safeRedirectUrl('https://events.zuup.dev/checkin', '/login'), 'https://events.zuup.dev/checkin');
  assert.equal(escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  const loginXss = await app.request('https://auth.zuup.dev/login?error=%3Cscript%3Ealert(1)%3C/script%3E', {}, env);
  const html = await loginXss.text();
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});

test('Razorpay HMAC-SHA256 verification rejects tampered signatures', async () => {
  const secret = 'rzp_test_secret_abc';
  const orderId = 'order_123';
  const paymentId = 'pay_456';
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const buf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${orderId}|${paymentId}`));
  const validSig = Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  assert.equal(await verifyRazorpaySignature(orderId, paymentId, validSig, secret), true);
  assert.equal(await verifyRazorpaySignature(orderId, paymentId, '0'.repeat(64), secret), false);
});
