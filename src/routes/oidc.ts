import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import type { AppEnv } from '../types';
import {
  constantTimeEqual,
  getSiteKey,
  safeRedirectUrl,
  sha256Base64Url,
  signJwtHs256,
  verifyAdminAccess,
  verifyJwtWithEnv,
} from '../lib/security';
import {
  handleSSORedirect,
  isRedirectAllowedForClient,
  resolveOAuthClient,
} from '../lib/oauthClients';
import { initSupabaseAnon } from '../lib/supabase';
import { renderAuthPage } from '../ui/authPages';

export const oidcRoutes = new Hono<AppEnv>();

oidcRoutes.get('/.well-known/openid-configuration', (c) => {
  const origin = new URL(c.req.url).origin;
  const issuer = origin.includes('localhost') || origin.includes('127.0.0.1') ? origin : 'https://auth.zuup.dev';
  return c.json(
    {
      issuer,
      authorization_endpoint: `${issuer}/authorize`,
      token_endpoint: `${issuer}/api/oauth/token`,
      userinfo_endpoint: `${issuer}/api/oauth/userinfo`,
      registration_endpoint: `${issuer}/api/oauth/register-client`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code'],
      token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post', 'none'],
      code_challenge_methods_supported: ['S256', 'plain'],
      scopes_supported: ['openid', 'profile', 'email', 'offline_access', 'zuup:read', 'zuup:write', 'zuup:admin'],
      subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['HS256'],
    },
    200,
    { 'Cache-Control': 'public, max-age=300' },
  );
});

const authorizeHandler = async (c: import('hono').Context<AppEnv>) => {
  const clientId = c.req.query('client_id') || '';
  const redirectUri = c.req.query('redirect_uri') || '';
  const state = c.req.query('state') || '';
  const scope = c.req.query('scope') || 'openid profile email';
  const codeChallenge = c.req.query('code_challenge') || '';
  const codeChallengeMethod = c.req.query('code_challenge_method') || '';

  if (!clientId || !redirectUri) {
    return c.json({ error: 'invalid_request', error_description: 'client_id and redirect_uri are required' }, 400);
  }

  const client = await resolveOAuthClient(c.env, clientId);
  if (!isRedirectAllowedForClient(client, redirectUri)) {
    return c.json({ error: 'invalid_redirect_uri', error_description: 'Redirect URI is not permitted for client_id' }, 400);
  }

  const cookieToken = getCookie(c, '__Secure-zuup_session');
  if (cookieToken && c.env.SUPABASE_URL && c.env.SUPABASE_ANON_KEY) {
    try {
      const supabase = initSupabaseAnon(c.env);
      const { data: userData } = await supabase.auth.getUser(cookieToken);
      if (userData?.user) {
        const sso = await handleSSORedirect(
          c,
          clientId,
          redirectUri,
          { session: { access_token: cookieToken }, user: userData.user as unknown as Record<string, unknown> },
          undefined,
          codeChallenge || undefined,
          codeChallengeMethod || undefined,
        );
        if (sso.redirect_to) {
          const finalUrl = new URL(sso.redirect_to);
          if (state) finalUrl.searchParams.set('state', state);
          return c.redirect(finalUrl.toString());
        }
      }
    } catch {
      // Fall through to interactive login
    }
  }

  c.header('Cache-Control', 'no-store');
  return c.html(
    renderAuthPage({
      mode: 'login',
      siteName: client?.name || 'Zuup',
      turnstileSiteKey: getSiteKey(c.env),
      clientId,
      redirectUri,
      scopes: scope.split(/[\s,]+/).filter(Boolean),
      codeChallenge,
      codeChallengeMethod,
    }),
  );
};

oidcRoutes.get('/authorize', authorizeHandler);
oidcRoutes.get('/oauth/authorize', authorizeHandler);

oidcRoutes.post('/api/oauth/validate-request', async (c) => {
  let body: Record<string, unknown>;
  try {
    body = (await c.req.json()) as Record<string, unknown>;
  } catch {
    return c.json({ ok: false, error: 'invalid_json' }, 400);
  }
  const clientId = String(body.client_id || '');
  const redirectUri = String(body.redirect_uri || '');
  const client = await resolveOAuthClient(c.env, clientId);
  if (!client) {
    return c.json({ ok: false, error: 'unknown_client' }, 400);
  }
  if (!isRedirectAllowedForClient(client, redirectUri)) {
    return c.json({ ok: false, error: 'invalid_redirect_uri' }, 400);
  }
  return c.json({
    ok: true,
    data: {
      client_id: client.client_id,
      name: client.name,
      icon_url: client.icon_url,
      homepage_url: client.homepage_url,
      allowed_scopes: client.allowed_scopes,
      is_first_party: client.is_first_party,
    },
  });
});

oidcRoutes.post('/api/developer/keys', async (c) => {
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'OAuth KV not configured' }, 500);
  const { token } = { token: getCookie(c, '__Secure-zuup_session') || c.req.header('Authorization')?.replace(/^Bearer\s+/i, '') };
  const verifiedPayload = token ? await verifyJwtWithEnv(c.env, token) : null;
  const isAdmin = await verifyAdminAccess(c);
  if (!isAdmin && !verifiedPayload) return c.json({ error: 'Unauthorized' }, 401);

  const body = (await c.req.json()) as {
    allowed_origins?: string[];
    allowed_redirect_uris?: string[];
    app_name?: string;
    is_public?: boolean;
  };
  if (!Array.isArray(body.allowed_origins) || body.allowed_origins.length === 0) {
    return c.json({ error: 'Invalid allowed_origins list' }, 400);
  }

  const client_id = 'zuup_' + crypto.randomUUID().replace(/-/g, '');
  const client_secret = 'zsec_' + crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');

  await c.env.ZUUP_OAUTH.put(
    `apikey_${client_id}`,
    JSON.stringify({
      client_secret,
      app_name: body.app_name || 'Zuup App',
      allowed_origins: body.allowed_origins,
      allowed_redirect_uris: Array.isArray(body.allowed_redirect_uris) ? body.allowed_redirect_uris : [],
      is_public: Boolean(body.is_public),
      created_at: new Date().toISOString(),
    }),
  );

  return c.json({ client_id, client_secret, allowed_origins: body.allowed_origins });
});

oidcRoutes.post('/api/oauth/register-client', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Admin authorization required' }, 401);
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'OAuth KV not configured' }, 500);

  const body = (await c.req.json()) as {
    name?: string;
    allowed_origins?: string[];
    allowed_redirect_uris?: string[];
    is_public?: boolean;
  };
  const origins = Array.isArray(body.allowed_origins) ? body.allowed_origins : [];
  const redirects = Array.isArray(body.allowed_redirect_uris) ? body.allowed_redirect_uris : [];
  if (origins.length === 0 && redirects.length === 0) {
    return c.json({ error: 'Provide allowed_origins or allowed_redirect_uris' }, 400);
  }

  const client_id = 'zuup_' + crypto.randomUUID().replace(/-/g, '').slice(0, 18);
  const client_secret = 'zsec_' + crypto.randomUUID().replace(/-/g, '');
  await c.env.ZUUP_OAUTH.put(
    `apikey_${client_id}`,
    JSON.stringify({
      client_secret,
      app_name: body.name || 'Zuup OIDC Client',
      allowed_origins: origins,
      allowed_redirect_uris: redirects,
      is_public: Boolean(body.is_public),
      created_at: new Date().toISOString(),
    }),
  );

  return c.json({ client_id, client_secret, name: body.name || 'Zuup OIDC Client' }, 201);
});

async function parseOAuthTokenBody(c: import('hono').Context<AppEnv>): Promise<Record<string, string>> {
  const ct = (c.req.header('Content-Type') || '').toLowerCase();
  if (ct.includes('application/x-www-form-urlencoded')) {
    const parsed = await c.req.parseBody();
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string') out[k] = v;
    }
    return out;
  }
  try {
    const json = (await c.req.json()) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(json || {})) {
      if (v != null) out[k] = String(v);
    }
    return out;
  } catch {
    return {};
  }
}

oidcRoutes.post('/api/oauth/token', async (c) => {
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'OAuth KV not configured' }, 500);

  const body = await parseOAuthTokenBody(c);
  const authHeader = c.req.header('Authorization') || '';
  let basicClientId = '';
  let basicClientSecret = '';
  if (/^Basic\s+/i.test(authHeader)) {
    try {
      const decoded = atob(authHeader.replace(/^Basic\s+/i, '').trim());
      const idx = decoded.indexOf(':');
      if (idx >= 0) {
        basicClientId = decoded.slice(0, idx);
        basicClientSecret = decoded.slice(idx + 1);
      }
    } catch {
      // Ignore invalid basic auth header
    }
  }

  const code = body.code || '';
  const resolvedClientId = basicClientId || body.client_id || '';
  if (!code) {
    return c.json({ error: 'invalid_request', message: 'code is required' }, 400);
  }

  const codeDataStr = await c.env.ZUUP_OAUTH.get(`authcode_${code}`);
  if (!codeDataStr) {
    return c.json({ error: 'invalid_grant', message: 'Invalid or expired authorization code' }, 400);
  }

  const codeData = JSON.parse(codeDataStr) as {
    access_token?: string;
    refresh_token?: string;
    user?: Record<string, unknown>;
    client_id?: string;
    redirect_uri?: string;
    code_challenge?: string | null;
    code_challenge_method?: string | null;
  };

  const effectiveClientId = resolvedClientId || codeData.client_id || '';
  if (!effectiveClientId) {
    return c.json({ error: 'invalid_request', message: 'client_id and code are required' }, 400);
  }

  const client = await resolveOAuthClient(c.env, effectiveClientId);
  if (!client) {
    return c.json({ error: 'invalid_client', message: 'Invalid client_id' }, 401);
  }

  // Legacy first-party public clients may omit client_id in JSON body; only allow if public client
  if (!resolvedClientId && !client.is_public) {
    return c.json({ error: 'invalid_request', message: 'client_id and code are required' }, 400);
  }

  const client_id = effectiveClientId;
  const client_secret = basicClientSecret || body.client_secret || '';
  const redirect_uri = body.redirect_uri || '';
  const code_verifier = body.code_verifier || '';

  if (client.client_secret && !client.is_public) {
    if (!client_secret || !constantTimeEqual(client_secret, client.client_secret)) {
      return c.json({ error: 'invalid_client', message: 'Invalid client_secret' }, 401);
    }
  } else if (client_secret && client.client_secret && !constantTimeEqual(client_secret, client.client_secret)) {
    return c.json({ error: 'invalid_client', message: 'Invalid client_secret' }, 401);
  }

  if (codeData.client_id && codeData.client_id !== client_id) {
    return c.json({ error: 'invalid_grant', message: 'client_id mismatch' }, 400);
  }

  if (codeData.redirect_uri && redirect_uri && codeData.redirect_uri !== redirect_uri) {
    return c.json({ error: 'invalid_grant', message: 'redirect_uri mismatch' }, 400);
  }

  if (codeData.code_challenge) {
    if (!code_verifier) {
      return c.json({ error: 'invalid_grant', message: 'PKCE code_verifier required' }, 400);
    }
    const method = (codeData.code_challenge_method || 'S256').toUpperCase();
    const expected = method === 'PLAIN' ? code_verifier : await sha256Base64Url(code_verifier);
    if (!constantTimeEqual(expected, codeData.code_challenge)) {
      return c.json({ error: 'invalid_grant', message: 'Invalid PKCE code_verifier' }, 400);
    }
  } else if (client.is_public && !redirect_uri && !client_secret && resolvedClientId) {
    return c.json({ error: 'invalid_request', message: 'Public client must include redirect_uri or PKCE verifier' }, 400);
  }

  // Burn code single-use after validations succeed
  await c.env.ZUUP_OAUTH.delete(`authcode_${code}`);

  const user = codeData.user || {};
  const signingSecret = c.env.ZUUP_OAUTH_SIGNING_SECRET || c.env.SUPABASE_JWT_SECRET;
  let id_token: string | undefined;
  if (signingSecret) {
    const userMeta = (user.user_metadata || {}) as Record<string, unknown>;
    id_token = await signJwtHs256(
      {
        iss: 'https://auth.zuup.dev',
        aud: client_id,
        sub: String(user.id || user.sub || ''),
        email: user.email || null,
        name: userMeta.full_name || userMeta.name || null,
      },
      signingSecret,
      3600,
    );
  }

  const accessToken = codeData.access_token || id_token || '';
  return c.json({
    token_type: 'Bearer',
    expires_in: 3600,
    token: accessToken,
    access_token: accessToken,
    refresh_token: codeData.refresh_token || accessToken,
    id_token,
    user: codeData.user,
  });
});

oidcRoutes.get('/api/oauth/userinfo', async (c) => {
  const authHeader = c.req.header('Authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return c.json({ error: 'missing_bearer_token' }, 401);
  }

  if (c.env.SUPABASE_URL && c.env.SUPABASE_ANON_KEY) {
    try {
      const supabase = initSupabaseAnon(c.env);
      const { data, error } = await supabase.auth.getUser(token);
      if (!error && data?.user) {
        const meta = (data.user.user_metadata || {}) as Record<string, unknown>;
        return c.json({
          sub: data.user.id,
          email: data.user.email,
          email_verified: Boolean(data.user.email_confirmed_at),
          name: meta.full_name || meta.name || null,
          picture: meta.avatar_url || meta.picture || null,
          app_metadata: data.user.app_metadata,
        });
      }
    } catch {
      // Fallback to JWT verification
    }
  }

  const payload = await verifyJwtWithEnv(c.env, token);
  if (!payload?.sub) {
    return c.json({ error: 'invalid_token' }, 401);
  }

  return c.json({
    sub: payload.sub,
    email: payload.email || null,
    name: payload.name || null,
  });
});

export function buildSafeLoginBackUrl(raw: string | undefined): string {
  return safeRedirectUrl(raw, '/login');
}
