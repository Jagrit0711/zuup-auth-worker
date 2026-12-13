import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import type { AppEnv } from '../types';
import { initSupabaseAnon } from '../lib/supabase';
import { resolveUserPhoto } from '../lib/photo';
import { isStaffRole, resolveUserRole } from '../lib/rbac';
import {
  renderApiExplorerPage,
  renderDocsPage,
  renderHomePage,
  renderLegalPage,
} from '../ui/publicPages';

export const publicRoutes = new Hono<AppEnv>();

async function detectPublicSession(c: import('hono').Context<AppEnv>) {
  const token = getCookie(c, '__Secure-zuup_session');
  if (!token || !c.env.SUPABASE_URL || !c.env.SUPABASE_ANON_KEY) return null;
  try {
    const supabase = initSupabaseAnon(c.env);
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) return null;
    const meta = (data.user.user_metadata || {}) as Record<string, unknown>;
    const appMeta = (data.user.app_metadata || {}) as Record<string, unknown>;
    const extraAdmins = (c.env.ADMIN_EMAIL || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    const role = resolveUserRole(extraAdmins, { email: data.user.email, app_metadata: appMeta });
    const isStaff = isStaffRole(role) || (Array.isArray(appMeta.permissions) && appMeta.permissions.length > 0);
    const photoUrl = await resolveUserPhoto(c.env, data.user.id, data.user.email || '', meta);
    return {
      email: data.user.email || '',
      name: String(meta.full_name || meta.name || data.user.email?.split('@')[0] || 'Member'),
      role,
      isStaff,
      photoUrl,
    };
  } catch {
    return null;
  }
}

publicRoutes.get('/', async (c) => {
  // The shell is personalized from the HttpOnly SSO cookie. Never let an
  // anonymous CDN response be reused for a signed-in visitor (or vice versa).
  c.header('Cache-Control', 'private, no-store, max-age=0');
  const user = await detectPublicSession(c);
  return c.html(renderHomePage(user));
});
publicRoutes.get('/docs', async (c) => {
  c.header('Cache-Control', 'private, no-store, max-age=0');
  const user = await detectPublicSession(c);
  return c.html(renderDocsPage(user));
});
publicRoutes.get('/api', async (c) => {
  c.header('Cache-Control', 'private, no-store, max-age=0');
  const user = await detectPublicSession(c);
  return c.html(renderApiExplorerPage(user));
});
publicRoutes.get('/security', (c) => c.html(renderLegalPage('security')));
publicRoutes.get('/privacy', (c) => c.html(renderLegalPage('privacy')));
publicRoutes.get('/terms', (c) => c.html(renderLegalPage('terms')));

const healthHandler = async (c: import('hono').Context<AppEnv>) => {
  const health = {
    edge: 'operational',
    database: 'unknown',
    payments: c.env.RAZORPAY_KEY_ID && c.env.RAZORPAY_KEY_SECRET ? 'operational' : 'unconfigured',
  };

  if (c.env.SUPABASE_URL && c.env.SUPABASE_ANON_KEY) {
    try {
      const dbRes = await fetch(`${c.env.SUPABASE_URL}/rest/v1/`, {
        headers: { apikey: c.env.SUPABASE_ANON_KEY },
      });
      if (dbRes.ok || dbRes.status === 401 || dbRes.status === 404) {
        health.database = 'operational';
      } else {
        health.database = 'degraded';
      }
    } catch {
      health.database = 'error';
    }
  } else {
    health.database = 'unconfigured';
  }

  return c.json(health);
};

publicRoutes.get('/api/health', healthHandler);
publicRoutes.get('/health', healthHandler);
