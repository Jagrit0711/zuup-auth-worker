import { Hono } from 'hono';
import type { AppEnv } from '../types';
import {
  renderApiExplorerPage,
  renderDocsPage,
  renderHomePage,
  renderLegalPage,
} from '../ui/publicPages';

export const publicRoutes = new Hono<AppEnv>();

publicRoutes.get('/', (c) => c.html(renderHomePage()));
publicRoutes.get('/docs', (c) => c.html(renderDocsPage()));
publicRoutes.get('/api', (c) => c.html(renderApiExplorerPage()));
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
