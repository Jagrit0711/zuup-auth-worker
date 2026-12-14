import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { getCookie } from 'hono/cookie';
import { secureHeaders } from 'hono/secure-headers';
import type { AppEnv } from './types';
import { isAllowedOrigin, resolveStaffContext } from './lib/security';
import { decodeBase64Bytes, ZUUP_LOGO_BLACK_B64, ZUUP_LOGO_WHITE_B64 } from './lib/brandAssets';
import { publicRoutes } from './routes/public';
import { oidcRoutes } from './routes/oidc';
import { authRoutes } from './routes/auth';
import { kycRoutes } from './routes/kyc';
import { paymentsRoutes } from './routes/payments';
import { adminRoutes } from './routes/admin';
import { proxyRoutes } from './routes/proxy';
import { renderAdminDeniedPage } from './ui/authPages';
import { renderAdminConsole } from './ui/adminConsole';

export const app = new Hono<AppEnv>();

app.use('*', async (c, next) => {
  const url = new URL(c.req.url);
  if ((url.hostname === 'dash.auth.zuup.dev' || url.hostname === 'dash.zuup.dev') && (url.pathname === '/' || url.pathname === '')) {
    const staff = await resolveStaffContext(c);
    if (!staff) {
      const sessionCookie = getCookie(c, '__Secure-zuup_session');
      const queryToken = c.req.query('token');
      if (sessionCookie || queryToken) {
        return c.html(renderAdminDeniedPage(c.req.url), 403);
      }
      return c.redirect(`https://auth.zuup.dev/login?redirect_to=${encodeURIComponent(c.req.url)}`);
    }
    return c.html(renderAdminConsole());
  }
  if (url.hostname === 'join.zuup.dev' && (url.pathname === '/' || url.pathname === '')) {
    return c.redirect(`https://auth.zuup.dev/join${url.search}`);
  }
  await next();
});

app.use(
  '*',
  secureHeaders({
    crossOriginOpenerPolicy: false,
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      scriptSrc: [
        "'self'",
        "'unsafe-inline'",
        "'unsafe-eval'",
        'https://cdn.jsdelivr.net',
        'https://challenges.cloudflare.com',
        'https://checkout.razorpay.com',
        'https://static.cloudflareinsights.com',
      ],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
      imgSrc: [
        "'self'",
        'data:',
        'https://zuup.dev',
        'https://*.zuup.dev',
        'https://lh3.googleusercontent.com',
        'https://avatars.githubusercontent.com',
        'https://images.githubusercontent.com',
        'https://d1lppblt9t2x15.cloudfront.net',
      ],
      connectSrc: [
        "'self'",
        'https://auth.zuup.dev',
        'https://dash.zuup.dev',
        'https://status.zuup.dev',
        'https://*.supabase.co',
        'https://challenges.cloudflare.com',
        'https://digilocker.meripehchaan.gov.in',
        'https://accounts.google.com',
      ],
      frameSrc: [
        "'self'",
        'https://status.zuup.dev',
        'https://zuup.raiseaticket.com',
        'https://*.raiseaticket.com',
        'https://challenges.cloudflare.com',
        'https://api.razorpay.com',
        'https://checkout.razorpay.com',
        'https://digilocker.meripehchaan.gov.in',
        'https://accounts.google.com',
      ],
    },
  }),
);

app.use(
  '/*',
  cors({
    origin: (origin) => {
      if (!origin) return '*';
      return isAllowedOrigin(origin) ? origin : null;
    },
    credentials: true,
    allowHeaders: ['Content-Type', 'Authorization', 'apikey', 'x-client-info', 'Prefer', 'Content-Profile', 'Accept-Profile', 'x-supabase-api-version'],
  }),
);

const servePng = (b64: string) => (c: import('hono').Context<AppEnv>) => {
  c.header('Content-Type', 'image/png');
  c.header('Cache-Control', 'public, max-age=86400');
  return c.body(decodeBase64Bytes(b64).buffer as ArrayBuffer);
};

app.get('/zuupw.png', servePng(ZUUP_LOGO_WHITE_B64));
app.get('/zuupb.png', servePng(ZUUP_LOGO_BLACK_B64));
app.get('/favicon.png', servePng(ZUUP_LOGO_WHITE_B64));
app.get('/favicon.ico', servePng(ZUUP_LOGO_WHITE_B64));

app.route('/', publicRoutes);
app.route('/', oidcRoutes);
app.route('/', authRoutes);
app.route('/', kycRoutes);
app.route('/', paymentsRoutes);
app.route('/', adminRoutes);
app.route('/', proxyRoutes);

export default app;
