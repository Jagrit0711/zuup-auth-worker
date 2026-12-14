import type { Context } from 'hono';
import type { AppEnv, Env, OAuthClientRecord } from '../types';
import { isAllowedOrigin, isAllowedRedirectUrl, recordAuthLog } from './security';

export const BUILTIN_OAUTH_CLIENTS: Record<string, OAuthClientRecord> = {
  zuupdev: {
    client_id: 'zuupdev',
    name: 'Zuup Ecosystem',
    homepage_url: 'https://zuup.dev',
    icon_url: 'https://zuup.dev/favicon.ico',
    allowed_origins: ['https://zuup.dev', 'https://www.zuup.dev', 'https://dash.zuup.dev', 'https://dashboard.zuup.dev'],
    allowed_redirect_uris: [
      'https://zuup.dev/callback',
      'https://www.zuup.dev/callback',
      'https://dash.zuup.dev/callback',
      'https://dashboard.zuup.dev/callback',
    ],
    allowed_scopes: ['openid', 'profile', 'email', 'offline_access', 'zuup:read', 'zuup:write', 'zuup:admin'],
    is_first_party: true,
    is_public: true,
    source: 'builtin',
  },
  zuupcode: {
    client_id: 'zuupcode',
    name: 'Zuup Code Studio',
    homepage_url: 'https://code.zuup.dev',
    icon_url: 'https://code.zuup.dev/favicon.ico',
    allowed_origins: ['https://code.zuup.dev', 'https://dashboard.zuup.dev'],
    allowed_redirect_uris: [
      'https://code.zuup.dev/callback',
      'https://code.zuup.dev/auth/callback',
      'https://dashboard.zuup.dev/callback',
    ],
    allowed_scopes: ['openid', 'profile', 'email', 'offline_access', 'zuup:read', 'zuup:write'],
    is_first_party: true,
    is_public: true,
    source: 'builtin',
  },
  zuuptime: {
    client_id: 'zuuptime',
    name: 'Zuup Time',
    homepage_url: 'https://time.zuup.dev',
    icon_url: 'https://time.zuup.dev/favicon.ico',
    allowed_origins: ['https://time.zuup.dev', 'https://dashboard.zuup.dev'],
    allowed_redirect_uris: [
      'https://time.zuup.dev/callback',
      'https://time.zuup.dev/auth/callback',
      'https://dashboard.zuup.dev/callback',
    ],
    allowed_scopes: ['openid', 'profile', 'email', 'zuup:read'],
    is_first_party: true,
    is_public: true,
    source: 'builtin',
  },
  zuupclubs: {
    client_id: 'zuupclubs',
    name: 'Zuup Clubs',
    homepage_url: 'https://clubs.zuup.dev',
    icon_url: 'https://clubs.zuup.dev/favicon.ico',
    allowed_origins: ['https://clubs.zuup.dev'],
    allowed_redirect_uris: ['https://clubs.zuup.dev/callback'],
    allowed_scopes: ['openid', 'profile', 'email', 'zuup:read', 'zuup:write'],
    is_first_party: true,
    is_public: true,
    source: 'builtin',
  },
  zuupevents: {
    client_id: 'zuupevents',
    name: 'Zuup Events & Check-In',
    homepage_url: 'https://events.zuup.dev',
    icon_url: 'https://zuup.dev/favicon.ico',
    allowed_origins: ['https://events.zuup.dev', 'https://clubs.zuup.dev'],
    allowed_redirect_uris: [
      'https://events.zuup.dev/callback',
      'https://events.zuup.dev/api/auth/callback',
    ],
    allowed_scopes: ['openid', 'profile', 'email', 'zuup:read', 'zuup:write'],
    is_first_party: true,
    is_public: true,
    source: 'builtin',
  },
  watchbyzuup: {
    client_id: 'watchbyzuup',
    name: 'Watch by Zuup',
    homepage_url: 'https://watch.zuup.dev',
    icon_url: 'https://watch.zuup.dev/favicon.ico',
    allowed_origins: ['https://watch.zuup.dev'],
    allowed_redirect_uris: [
      'https://watch.zuup.dev/auth/zuup/callback',
      'https://watch.zuup.dev/callback',
    ],
    allowed_scopes: ['openid', 'profile', 'email', 'zuup:read'],
    is_first_party: true,
    is_public: true,
    source: 'builtin',
  },
  validate: {
    client_id: 'validate',
    name: 'Zuup Validate',
    homepage_url: 'https://validate.zuup.dev',
    icon_url: 'https://validate.zuup.dev/favicon.png',
    allowed_origins: ['https://validate.zuup.dev'],
    allowed_redirect_uris: ['https://validate.zuup.dev/callback', 'https://validate.zuup.dev/admin'],
    allowed_scopes: ['openid', 'profile', 'email', 'zuup:read', 'zuup:write', 'zuup:admin'],
    is_first_party: true,
    is_public: true,
    source: 'builtin',
  },
  zuup_people: {
    client_id: 'zuup_people',
    name: 'Zuup People',
    homepage_url: 'https://people.zuup.dev',
    icon_url: 'https://people.zuup.dev/favicon.png',
    allowed_origins: ['https://people.zuup.dev'],
    allowed_redirect_uris: ['https://people.zuup.dev/admin', 'https://people.zuup.dev/callback'],
    allowed_scopes: ['openid', 'profile', 'email', 'zuup:read', 'zuup:write', 'zuup:admin'],
    is_first_party: true,
    is_public: true,
    source: 'builtin',
  },
  'zuup-people': {
    client_id: 'zuup-people',
    name: 'Zuup People',
    homepage_url: 'https://people.zuup.dev',
    icon_url: 'https://people.zuup.dev/favicon.png',
    allowed_origins: ['https://people.zuup.dev'],
    allowed_redirect_uris: ['https://people.zuup.dev/admin', 'https://people.zuup.dev/callback'],
    allowed_scopes: ['openid', 'profile', 'email', 'zuup:read', 'zuup:write', 'zuup:admin'],
    is_first_party: true,
    is_public: true,
    source: 'builtin',
  },
  zuupjoin: {
    client_id: 'zuupjoin',
    name: 'Join Zuup Onboarding',
    homepage_url: 'https://join.zuup.dev',
    icon_url: 'https://zuup.dev/favicon.ico',
    allowed_origins: ['https://join.zuup.dev', 'https://zuup.dev', 'https://auth.zuup.dev'],
    allowed_redirect_uris: [
      'https://join.zuup.dev',
      'https://join.zuup.dev/callback',
      'https://zuup.dev/join',
      'https://auth.zuup.dev/join',
    ],
    allowed_scopes: ['openid', 'profile', 'email', 'zuup:read', 'zuup:write'],
    is_first_party: true,
    is_public: true,
    source: 'builtin',
  },
  zuuplink: {
    client_id: 'zuuplink',
    name: 'Zuup Link',
    homepage_url: 'https://link.zuup.dev',
    icon_url: 'https://zuup.dev/favicon.ico',
    allowed_origins: ['https://link.zuup.dev'],
    allowed_redirect_uris: ['https://link.zuup.dev/callback'],
    allowed_scopes: ['openid', 'profile', 'email', 'zuup:read', 'zuup:write'],
    is_first_party: true,
    is_public: true,
    source: 'builtin',
  },
  zuupforms: {
    client_id: 'zuupforms',
    name: 'Zuup Forms',
    homepage_url: 'https://forms.zuup.dev',
    icon_url: 'https://zuup.dev/favicon.ico',
    allowed_origins: ['https://forms.zuup.dev'],
    allowed_redirect_uris: ['https://forms.zuup.dev/callback'],
    allowed_scopes: ['openid', 'profile', 'email', 'zuup:read', 'zuup:write'],
    is_first_party: true,
    is_public: true,
    source: 'builtin',
  },
  referbyzuup: {
    client_id: 'referbyzuup',
    name: 'Refer by Zuup',
    homepage_url: 'https://refer.zuup.dev',
    icon_url: 'https://zuup.dev/favicon.ico',
    allowed_origins: ['https://refer.zuup.dev'],
    allowed_redirect_uris: ['https://refer.zuup.dev/callback', 'https://refer.zuup.dev/admin'],
    allowed_scopes: ['openid', 'profile', 'email', 'zuup:read', 'zuup:write', 'zuup:admin'],
    is_first_party: true,
    is_public: true,
    source: 'builtin',
  },
};

export async function resolveOAuthClient(env: Env, clientId?: string | null): Promise<OAuthClientRecord | null> {
  if (!clientId) return null;

  if (env.ZUUP_OAUTH) {
    try {
      const kvRaw = await env.ZUUP_OAUTH.get(`apikey_${clientId}`);
      if (kvRaw) {
        const parsed = JSON.parse(kvRaw) as Record<string, unknown>;
        const allowedOrigins = Array.isArray(parsed.allowed_origins)
          ? parsed.allowed_origins.map(String)
          : [];
        const allowedRedirects = Array.isArray(parsed.allowed_redirect_uris)
          ? parsed.allowed_redirect_uris.map(String)
          : allowedOrigins.map((o) => `${o.replace(/\/+$/, '')}/callback`);
        return {
          client_id: clientId,
          name: String(parsed.app_name || parsed.name || clientId),
          client_secret: typeof parsed.client_secret === 'string' ? parsed.client_secret : undefined,
          allowed_origins: allowedOrigins,
          allowed_redirect_uris: allowedRedirects,
          allowed_scopes: Array.isArray(parsed.allowed_scopes)
            ? parsed.allowed_scopes.map(String)
            : ['openid', 'profile', 'email', 'zuup:read'],
          is_first_party: Boolean(parsed.is_first_party),
          is_public: Boolean(parsed.is_public),
          homepage_url: typeof parsed.homepage_url === 'string' ? parsed.homepage_url : undefined,
          created_at: typeof parsed.created_at === 'string' ? parsed.created_at : undefined,
          source: 'kv',
        };
      }
    } catch {
      // Ignore malformed KV record
    }
  }

  if (BUILTIN_OAUTH_CLIENTS[clientId]) {
    return BUILTIN_OAUTH_CLIENTS[clientId];
  }

  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const q = new URL('/rest/v1/oauth_clients', env.SUPABASE_URL);
      q.searchParams.set('client_id', `eq.${clientId}`);
      q.searchParams.set('limit', '1');
      const res = await fetch(q.toString(), {
        headers: {
          apikey: env.SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        },
      });
      if (res.ok) {
        const rows = (await res.json()) as Array<Record<string, unknown>>;
        const row = rows?.[0];
        if (row) {
          return {
            client_id: String(row.client_id),
            name: String(row.name || row.client_id),
            client_secret: typeof row.client_secret === 'string' ? row.client_secret : undefined,
            allowed_origins: [],
            allowed_redirect_uris: Array.isArray(row.allowed_redirect_uris)
              ? row.allowed_redirect_uris.map(String)
              : [],
            allowed_scopes: Array.isArray(row.allowed_scopes)
              ? row.allowed_scopes.map(String)
              : ['openid', 'profile', 'email'],
            is_first_party: Boolean(row.is_first_party),
            is_public: !row.client_secret,
            homepage_url: typeof row.homepage_url === 'string' ? row.homepage_url : undefined,
            icon_url: typeof row.icon_url === 'string' ? row.icon_url : undefined,
            source: 'supabase',
          };
        }
      }
    } catch {
      // Optional table
    }
  }

  return null;
}

export async function listAllOAuthClients(env: Env): Promise<OAuthClientRecord[]> {
  const results = new Map<string, OAuthClientRecord>();
  for (const client of Object.values(BUILTIN_OAUTH_CLIENTS)) {
    results.set(client.client_id, { ...client });
  }

  if (env.ZUUP_OAUTH) {
    try {
      const listRes = await env.ZUUP_OAUTH.list({ prefix: 'apikey_' });
      for (const item of listRes.keys) {
        const clientId = item.name.slice('apikey_'.length);
        const resolved = await resolveOAuthClient(env, clientId);
        if (resolved) {
          results.set(clientId, {
            ...resolved,
            client_secret: resolved.client_secret ? `${resolved.client_secret.slice(0, 9)}••••••••` : undefined,
          });
        }
      }
    } catch {
      // Ignore KV list error
    }
  }

  return Array.from(results.values());
}

export function isRedirectAllowedForClient(client: OAuthClientRecord | null, targetUri: string): boolean {
  if (!targetUri) return false;
  try {
    const parsed = new URL(targetUri);
    if (isAllowedRedirectUrl(targetUri)) return true;
    if (!client) return false;
    // Redirect URIs are exact allow-list entries. Prefix matching would let a
    // look-alike host or an unexpected path receive an authorization code.
    if (client.allowed_redirect_uris.some((u) => targetUri === u)) {
      return true;
    }
    return client.allowed_origins.includes(parsed.origin) || isAllowedOrigin(parsed.origin);
  } catch {
    return false;
  }
}

export async function handleSSORedirect(
  c: Context<AppEnv>,
  client_id: string | undefined,
  redirect_uri: string | undefined,
  data: { session?: { access_token?: string; refresh_token?: string | null } | null; user?: Record<string, unknown> | null },
  redirect_to?: string,
  code_challenge?: string,
  code_challenge_method?: string,
): Promise<{ redirect_to?: string; token?: string; session?: unknown }> {
  const targetUri = redirect_uri || redirect_to;
  if (targetUri) {
    const userObj = data?.user as { id?: string; sub?: string; email?: string } | undefined;
    await recordAuthLog(c, {
      action: 'sso_redirect',
      status: 'success',
      site: targetUri,
      client_id,
      user_id: userObj?.id || userObj?.sub,
      email: userObj?.email,
    });

    const client = client_id ? await resolveOAuthClient(c.env, client_id) : null;
    const isAllowed = isRedirectAllowedForClient(client, targetUri);

    if (isAllowed) {
      if (client_id) {
        const code = 'zcode_' + crypto.randomUUID().replace(/-/g, '');
        if (c.env.ZUUP_OAUTH) {
          await c.env.ZUUP_OAUTH.put(
            `authcode_${code}`,
            JSON.stringify({
              access_token: data.session?.access_token || '',
              refresh_token: data.session?.refresh_token || '',
              user: data.user || {},
              client_id,
              redirect_uri: targetUri,
              code_challenge: code_challenge || null,
              code_challenge_method: code_challenge_method || null,
              created_at: Date.now(),
            }),
            { expirationTtl: 600 },
          );
        }
        const url = new URL(targetUri);
        url.searchParams.set('code', code);
        return { redirect_to: url.toString() };
      }

      const url = new URL(targetUri);
      if (data.session?.access_token) {
        url.searchParams.set('token', data.session.access_token);
      }
      return { redirect_to: url.toString() };
    }
  }

  return { token: data?.session?.access_token, session: data?.session };
}
