import assert from 'node:assert/strict';
import test from 'node:test';
import { app } from '../src/index.ts';
import {
  escapeHtml,
  safeRedirectUrl,
  sha256Base64Url,
  verifyRazorpaySignature,
} from '../src/lib/security.ts';
import {
  b64uEncode,
  coseKeyToSpki,
  verifyPasskeyAssertion,
} from '../src/lib/webauthn.ts';
import {
  canAccessSection,
  canManageRoles,
  isStaffRole,
  normalizeZuupRole,
  resolveAllowedSections,
  resolveUserRole,
} from '../src/lib/rbac.ts';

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

test('Direct Google SSO, fallback routes, /join portal, and validate/people OAuth clients work', async () => {
  const kv = createMemoryKv();
  const env = {
    ...createTestEnv(kv),
    GOOGLE_CLIENT_ID: '1034061699643-test.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'google-test-secret',
  };

  // Direct Google OAuth uses auth.zuup.dev/auth/v1/callback rather than supabase.co authorize
  const googleRes = await app.request('https://auth.zuup.dev/auth/google?client_id=validate&redirect_uri=https://validate.zuup.dev/callback', {}, env);
  assert.equal(googleRes.status, 302);
  const location = new URL(googleRes.headers.get('location') || '');
  assert.equal(location.hostname, 'accounts.google.com');
  assert.equal(location.searchParams.get('redirect_uri'), 'https://auth.zuup.dev/auth/v1/callback');
  assert.ok((location.searchParams.get('state') || '').startsWith('zgoogle_'));

  // /join renders Aadhaar onboarding cleanly and host join.zuup.dev routes into it
  const joinRes = await app.request('https://auth.zuup.dev/join', {}, env);
  assert.equal(joinRes.status, 200);
  const joinHtml = await joinRes.text();
  assert.ok(joinHtml.includes('MeriPehchaan'));

  const joinHostRes = await app.request('https://join.zuup.dev/', {}, env);
  assert.equal(joinHostRes.status, 302);
  assert.equal(joinHostRes.headers.get('location'), 'https://auth.zuup.dev/join');

  // Default fallback never points to 404 zuup.dev/dashboard
  assert.equal(safeRedirectUrl(undefined), '/account');

  // /login has Passkey button and forgot password page exists
  const loginHtml = await (await app.request('https://auth.zuup.dev/login', {}, env)).text();
  assert.ok(loginHtml.includes('Sign in with Passkey'));
  const forgotHtml = await (await app.request('https://auth.zuup.dev/forgot-password', {}, env)).text();
  assert.ok(forgotHtml.includes('/api/reset-password'));
  const upHtml = await (await app.request('https://auth.zuup.dev/update-password', {}, env)).text();
  assert.ok(upHtml.includes('token_hash'));

  // Validate client can exchange code cleanly
  await kv.put(
    'authcode_zcode_validate_1',
    JSON.stringify({
      access_token: 'val-access-1',
      refresh_token: 'val-refresh-1',
      client_id: 'validate',
      redirect_uri: 'https://validate.zuup.dev/callback',
      user: { id: 'u-val', email: 'jagrit@zuup.dev' },
    }),
  );
  const valRes = await app.request(
    'https://auth.zuup.dev/api/oauth/token',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: 'validate',
        code: 'zcode_validate_1',
        redirect_uri: 'https://validate.zuup.dev/callback',
      }),
    },
    env,
  );
  assert.equal(valRes.status, 200);
  const valJson = (await valRes.json()) as { access_token: string; token: string };
  assert.equal(valJson.access_token, 'val-access-1');
  assert.equal(valJson.token, 'val-access-1');
});

test('WebAuthn ES256 COSE->SPKI conversion and assertion verification succeed with WebCrypto keys', async () => {
  const keyPair = (await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;

  const jwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const xBytes = Uint8Array.from(atob(jwk.x!.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((jwk.x!.length + 3) % 4)), (ch) => ch.charCodeAt(0));
  const yBytes = Uint8Array.from(atob(jwk.y!.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((jwk.y!.length + 3) % 4)), (ch) => ch.charCodeAt(0));

  const coseMap = new Map<unknown, unknown>([
    [1, 2],
    [3, -7],
    [-1, 1],
    [-2, xBytes],
    [-3, yBytes],
  ]);
  const { spkiB64, alg } = coseKeyToSpki(coseMap);
  assert.equal(alg, -7);

  const challenge = 'test-passkey-challenge-xyz';
  const rpId = 'auth.zuup.dev';
  const clientDataBytes = new TextEncoder().encode(
    JSON.stringify({ type: 'webauthn.get', challenge, origin: 'https://auth.zuup.dev' }),
  );
  const rpHash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rpId)));
  const authData = new Uint8Array(37);
  authData.set(rpHash, 0);
  authData[32] = 0x05; // UP + UV
  new DataView(authData.buffer).setUint32(33, 5, false);

  const clientHash = new Uint8Array(await crypto.subtle.digest('SHA-256', clientDataBytes));
  const payload = new Uint8Array(authData.length + clientHash.length);
  payload.set(authData, 0);
  payload.set(clientHash, authData.length);

  const sigBuf = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keyPair.privateKey, payload);
  const result = await verifyPasskeyAssertion({
    authenticatorDataB64: b64uEncode(authData),
    clientDataJsonB64: b64uEncode(clientDataBytes),
    signatureB64: b64uEncode(new Uint8Array(sigBuf)),
    publicKeySpkiB64: spkiB64,
    alg: -7,
    expectedChallenge: challenge,
    rpId,
    previousCounter: 1,
  });
  assert.equal(result.verified, true);
  assert.equal(result.nextCounter, 5);
});

test('Telemetry, status, and payment link GET callback enforce auth and render cleanly', async () => {
  const env = createTestEnv();

  const telUnauth = await app.request('https://dash.zuup.dev/api/admin/cloudflare/telemetry', {}, env);
  assert.equal(telUnauth.status, 401);

  const repUnauth = await app.request('https://dash.zuup.dev/api/admin/supabase/reports', {}, env);
  assert.equal(repUnauth.status, 401);

  const stUnauth = await app.request('https://dash.zuup.dev/api/admin/status', {}, env);
  assert.equal(stUnauth.status, 401);

  // Authorized admin check without CF token returns configured: false cleanly
  const telAuth = await app.request(
    'https://dash.zuup.dev/api/admin/cloudflare/telemetry',
    { headers: { 'x-admin-secret': env.ADMIN_SECRET } },
    env,
  );
  assert.equal(telAuth.status, 200);
  const telBody = (await telAuth.json()) as { configured: boolean };
  assert.equal(telBody.configured, false);

  // An unsigned Payment Link callback must not be allowed to claim payment.
  const payRedirect = await app.request(
    'https://auth.zuup.dev/api/payments/verify-redirect?razorpay_payment_id=pay_test_1&razorpay_payment_link_status=paid',
    {},
    env,
  );
  assert.equal(payRedirect.status, 400);
  const payHtml = await payRedirect.text();
  assert.ok(payHtml.includes('Could Not Be Verified'));
});

test('Official Zuup logo assets, landing page, RBAC roles, and support ticket routes work end-to-end', async () => {
  const env = createTestEnv();

  // Official cropped PNG logos served with PNG magic header
  for (const path of ['/zuupw.png', '/zuupb.png', '/favicon.png']) {
    const res = await app.request(`https://auth.zuup.dev${path}`, {}, env);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
    const bytes = new Uint8Array(await res.arrayBuffer());
    assert.equal(bytes[0], 0x89);
    assert.equal(bytes[1], 0x50); // 'P'
    assert.equal(bytes[2], 0x4e); // 'N'
    assert.equal(bytes[3], 0x47); // 'G'
  }

  // Home page uses /zuupw.png and updated Zuup hero
  const homeRes = await app.request('https://auth.zuup.dev/', {}, env);
  assert.equal(homeRes.status, 200);
  const homeHtml = await homeRes.text();
  assert.ok(homeHtml.includes('/zuupw.png'));
  assert.ok(homeHtml.includes('Zuup Identity'));

  // RBAC role model & section gating
  assert.equal(normalizeZuupRole('Support'), 'support');
  assert.equal(normalizeZuupRole('unknown_role'), 'member');
  assert.equal(isStaffRole('support'), true);
  assert.equal(isStaffRole('assistant'), true);
  assert.equal(isStaffRole('developer'), true);
  assert.equal(isStaffRole('member'), false);

  const supportUser = { email: 'agent@zuup.dev', app_metadata: { role: 'support' } };
  const supportRole = resolveUserRole(['jagrit@zuup.dev'], supportUser);
  assert.equal(supportRole, 'support');
  assert.equal(canAccessSection(supportRole, 'support', supportUser.app_metadata.permissions), true);
  assert.equal(canAccessSection(supportRole, 'sql', supportUser.app_metadata.permissions), false);
  assert.equal(canManageRoles('support'), false);
  assert.equal(canManageRoles('owner'), true);

  // Custom permission override grants additional section alongside developer baseline
  const devSections = resolveAllowedSections('developer', ['toolbox']);
  assert.ok(devSections.includes('telemetry'));
  assert.ok(devSections.includes('toolbox'));

  // Auth status returns role metadata cleanly
  const statusRes = await app.request(
    'https://dash.zuup.dev/api/admin/auth-status',
    { headers: { 'x-admin-secret': env.ADMIN_SECRET } },
    env,
  );
  assert.equal(statusRes.status, 200);
  const statusJson = (await statusRes.json()) as {
    authenticated: boolean;
    role: string;
    canManageRoles: boolean;
    allowedSections: string[];
  };
  assert.equal(statusJson.authenticated, true);
  assert.equal(statusJson.role, 'owner');
  assert.equal(statusJson.canManageRoles, true);
  assert.ok(statusJson.allowedSections.includes('support'));

  // Support tickets admin CRUD + unauthenticated member gate
  const acctUnauth = await app.request('https://auth.zuup.dev/api/account/tickets', {}, env);
  assert.equal(acctUnauth.status, 401);

  const createTicketRes = await app.request(
    'https://dash.zuup.dev/api/admin/support/tickets',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-secret': env.ADMIN_SECRET },
      body: JSON.stringify({
        subject: 'Razorpay invoice test inquiry',
        user_email: 'user@example.com',
        priority: 'high',
        category: 'payments',
        body: 'Need help verifying invoice receipt.',
      }),
    },
    env,
  );
  assert.equal(createTicketRes.status, 201);
  const created = (await createTicketRes.json()) as { ticket: { id: string; ticket_number: string; status: string } };
  assert.ok(created.ticket.ticket_number.startsWith('ZUP-TKT-'));
  assert.equal(created.ticket.status, 'open');

  const updateRes = await app.request(
    `https://dash.zuup.dev/api/admin/support/tickets/${created.ticket.id}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-secret': env.ADMIN_SECRET },
      body: JSON.stringify({
        status: 'in_progress',
        reply_body: 'Checking your transaction now.',
      }),
    },
    env,
  );
  assert.equal(updateRes.status, 200);
  const updated = (await updateRes.json()) as { ticket: { status: string; messages: unknown[] } };
  assert.equal(updated.ticket.status, 'in_progress');
  assert.equal(updated.ticket.messages.length, 2);
});
