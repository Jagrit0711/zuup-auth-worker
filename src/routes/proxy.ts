import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import type { AppEnv } from '../types';
import {
  checkRateLimit,
  constantTimeEqual,
  verifyJwtWithEnv,
} from '../lib/security';

export const proxyRoutes = new Hono<AppEnv>();

const SUPABASE_PREFIXES = ['/rest/', '/storage/', '/realtime/', '/graphql/', '/auth/', '/.well-known/', '/oauth/'];
const BLOCKED_INTERNAL_PATHS = ['/auth/v1/settings', '/auth/v1/health'];

proxyRoutes.all('/*', async (c) => {
  if (!c.env.SUPABASE_URL) return c.text('Supabase URL missing', 500);

  const targetUrl = new URL(c.req.url);
  if (!SUPABASE_PREFIXES.some((prefix) => targetUrl.pathname.startsWith(prefix))) {
    return c.json({ error: 'Not a Supabase Path', path: targetUrl.pathname }, 404);
  }

  if (BLOCKED_INTERNAL_PATHS.includes(targetUrl.pathname)) {
    const providedApiKey = c.req.header('apikey') || '';
    let isAuthorized = Boolean(c.env.GATEWAY_SECRET && constantTimeEqual(providedApiKey, c.env.GATEWAY_SECRET));

    if (!isAuthorized) {
      let token = getCookie(c, '__Secure-zuup_session');
      const authHeader = c.req.header('Authorization');
      if (authHeader && /^Bearer\s+/i.test(authHeader)) {
        token = authHeader.replace(/^Bearer\s+/i, '').trim();
      }
      if (token) {
        const verified = await verifyJwtWithEnv(c.env, token);
        if (verified) isAuthorized = true;
      }
    }

    if (!isAuthorized) return c.json({ error: 'Access Denied' }, 403);
  }

  if (!await checkRateLimit(c, 'global_rl', 600, 60)) {
    return c.json({ error: 'Too many requests' }, 429);
  }

  targetUrl.hostname = new URL(c.env.SUPABASE_URL).hostname;
  const headers = new Headers(c.req.raw.headers);
  headers.delete('Host');
  headers.delete('X-Forwarded-Host');

  if (c.env.SUPABASE_ANON_KEY) {
    headers.set('apikey', c.env.SUPABASE_ANON_KEY);
    const authHeader = headers.get('Authorization');
    if (!authHeader || (authHeader.startsWith('Bearer ') && authHeader.split('.').length !== 3)) {
      headers.set('Authorization', `Bearer ${c.env.SUPABASE_ANON_KEY}`);
    }
    const urlApiKey = targetUrl.searchParams.get('apikey');
    if (urlApiKey && urlApiKey.split('.').length !== 3) {
      targetUrl.searchParams.set('apikey', c.env.SUPABASE_ANON_KEY);
    }
  }

  if (targetUrl.pathname === '/auth/v1/verify' && targetUrl.searchParams.has('type') && !targetUrl.searchParams.get('type')) {
    targetUrl.searchParams.set('type', 'recovery');
  }

  return fetch(
    new Request(targetUrl.toString(), {
      method: c.req.method,
      headers,
      body: c.req.method !== 'GET' && c.req.method !== 'HEAD' ? c.req.raw.body : undefined,
      redirect: 'manual',
    }),
  );
});
