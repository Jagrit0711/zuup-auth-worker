import { Hono } from 'hono';
import type { AppEnv } from '../types';
import {
  checkRateLimit,
  clearSSOCookies,
  extractBearerOrCookieToken,
  generateFingerprint,
  getSiteKey,
  recordAuthLog,
  resetRateLimit,
  safeRedirectUrl,
  setSSOCookie,
  verifyJwtWithEnv,
  verifyTurnstile,
} from '../lib/security';
import { initSupabaseAdmin, initSupabaseAnon } from '../lib/supabase';
import { handleSSORedirect } from '../lib/oauthClients';
import { renderAuthPage, renderUpdatePasswordPage } from '../ui/authPages';
import { getCookie } from 'hono/cookie';

export const authRoutes = new Hono<AppEnv>();

function resolveSiteName(redirectTo?: string, redirectUri?: string): string {
  const candidate = redirectUri || redirectTo;
  if (!candidate) return 'Zuup';
  try {
    return new URL(candidate).hostname;
  } catch {
    return 'Zuup';
  }
}

authRoutes.get('/login', async (c) => {
  const error = c.req.query('auth_error') || c.req.query('error') || undefined;
  const redirectTo = c.req.query('redirect_to') || '';
  const redirectUri = c.req.query('redirect_uri') || '';
  const clientId = c.req.query('client_id') || '';

  const cookieToken = getCookie(c, '__Secure-zuup_session');
  if (cookieToken && c.env.SUPABASE_URL && c.env.SUPABASE_ANON_KEY && !c.req.query('force')) {
    try {
      const supabase = initSupabaseAnon(c.env);
      const { data: userData } = await supabase.auth.getUser(cookieToken);
      if (userData?.user && (redirectTo || redirectUri)) {
        const sso = await handleSSORedirect(
          c,
          clientId || undefined,
          redirectUri || undefined,
          { session: { access_token: cookieToken }, user: userData.user as unknown as Record<string, unknown> },
          redirectTo || undefined,
        );
        if (sso.redirect_to) {
          return c.redirect(sso.redirect_to);
        }
      }
    } catch {
      // Expired cookie, render login form
    }
  }

  c.header('Cache-Control', 'no-cache, no-store, must-revalidate');
  return c.html(
    renderAuthPage({
      mode: 'login',
      error,
      siteName: resolveSiteName(redirectTo, redirectUri),
      turnstileSiteKey: getSiteKey(c.env),
      clientId,
      redirectUri,
      redirectTo,
    }),
  );
});

authRoutes.get('/signup', async (c) => {
  const error = c.req.query('error') || undefined;
  const redirectTo = c.req.query('redirect_to') || '';
  const redirectUri = c.req.query('redirect_uri') || '';
  const clientId = c.req.query('client_id') || '';

  c.header('Cache-Control', 'no-cache, no-store, must-revalidate');
  return c.html(
    renderAuthPage({
      mode: 'signup',
      error,
      siteName: resolveSiteName(redirectTo, redirectUri),
      turnstileSiteKey: getSiteKey(c.env),
      clientId,
      redirectUri,
      redirectTo,
    }),
  );
});

authRoutes.get('/forgot-password', (c) => {
  const error = c.req.query('error') || undefined;
  const redirectTo = c.req.query('redirect_to') || '';
  c.header('Cache-Control', 'no-cache, no-store, must-revalidate');
  return c.html(
    renderAuthPage({
      mode: 'forgot',
      error,
      siteName: resolveSiteName(redirectTo),
      turnstileSiteKey: getSiteKey(c.env),
      redirectTo,
    }),
  );
});

authRoutes.get('/update-password', (c) => {
  c.header('Cache-Control', 'no-cache, no-store, must-revalidate');
  return c.html(renderUpdatePasswordPage(getSiteKey(c.env)));
});

authRoutes.get('/auth/google', async (c) => {
  if (!c.env.SUPABASE_URL) return c.text('Supabase URL missing', 500);
  const redirectTo = c.req.query('redirect_to') || '';
  const clientId = c.req.query('client_id') || '';
  const redirectUri = c.req.query('redirect_uri') || '';

  const origin = new URL(c.req.url).origin;
  const callbackUrl = new URL('/auth/callback', origin);
  if (redirectTo) callbackUrl.searchParams.set('redirect_to', redirectTo);
  if (clientId) callbackUrl.searchParams.set('client_id', clientId);
  if (redirectUri) callbackUrl.searchParams.set('redirect_uri', redirectUri);

  const authUrl = new URL(`${c.env.SUPABASE_URL}/auth/v1/authorize`);
  authUrl.searchParams.set('provider', 'google');
  authUrl.searchParams.set('redirect_to', callbackUrl.toString());
  return c.redirect(authUrl.toString());
});

authRoutes.get('/auth/callback/google', async (c) => {
  const code = c.req.query('code');
  const state = c.req.query('state');
  const error = c.req.query('error');
  const errorDesc = c.req.query('error_description');

  let stateData: { redirect_to?: string; client_id?: string; redirect_uri?: string } = {};
  if (state && c.env.ZUUP_OAUTH) {
    const rawState = await c.env.ZUUP_OAUTH.get(`gstate_${state}`);
    if (rawState) {
      try {
        stateData = JSON.parse(rawState);
      } catch {
        // Ignore invalid KV JSON
      }
      await c.env.ZUUP_OAUTH.delete(`gstate_${state}`);
    }
  }

  const redirect_to = stateData.redirect_to || c.req.query('redirect_to') || '';
  const client_id = stateData.client_id || c.req.query('client_id') || '';
  const redirect_uri = stateData.redirect_uri || c.req.query('redirect_uri') || '';

  if (error) {
    const safeTarget = safeRedirectUrl(redirect_to || redirect_uri, '/login');
    const errUrl = new URL(safeTarget, c.req.url);
    errUrl.searchParams.set('auth_error', errorDesc || error);
    return c.redirect(errUrl.toString());
  }

  if (!code) {
    return c.redirect('/login?auth_error=Missing+Google+authorization+code');
  }

  try {
    const callbackUrl = new URL('/auth/callback/google', c.req.url).toString();
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: c.env.GOOGLE_CLIENT_ID || '',
        client_secret: c.env.GOOGLE_CLIENT_SECRET || '',
        redirect_uri: callbackUrl,
        grant_type: 'authorization_code',
      }).toString(),
    });

    if (!tokenRes.ok) {
      throw new Error(`Google token exchange failed (${tokenRes.status})`);
    }

    const tokenData = (await tokenRes.json()) as { id_token?: string; access_token?: string };
    if (!tokenData.id_token) throw new Error('Google did not return an id_token');

    const supabase = initSupabaseAnon(c.env);
    const { data, error: signInError } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: tokenData.id_token,
      access_token: tokenData.access_token || undefined,
    });

    if (signInError || !data?.session) {
      throw new Error(signInError?.message || 'Supabase ID token sign in failed');
    }

    await setSSOCookie(c, data.session.access_token);
    await recordAuthLog(c, {
      action: 'google_oauth',
      status: 'success',
      site: redirect_to || redirect_uri,
      client_id,
      email: data.user?.email,
      user_id: data.user?.id,
    });

    const ssoRes = await handleSSORedirect(
      c,
      client_id || undefined,
      redirect_uri || undefined,
      { session: data.session, user: data.user as unknown as Record<string, unknown> },
      redirect_to || undefined,
    );
    if (ssoRes.redirect_to) return c.redirect(ssoRes.redirect_to);
    return c.redirect(safeRedirectUrl(redirect_to || redirect_uri, 'https://zuup.dev/dashboard'));
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Google authentication failed';
    await recordAuthLog(c, {
      action: 'google_oauth',
      status: 'failed',
      site: redirect_to || redirect_uri,
      client_id,
      details: { error: msg },
    });
    const safeTarget = safeRedirectUrl(redirect_to || redirect_uri, '/login');
    const errUrl = new URL(safeTarget, c.req.url);
    errUrl.searchParams.set('auth_error', msg);
    return c.redirect(errUrl.toString());
  }
});

authRoutes.get('/auth/callback', async (c) => {
  const code = c.req.query('code');
  const error = c.req.query('error');
  const errorDesc = c.req.query('error_description');
  const client_id = c.req.query('client_id') || '';
  const redirect_uri = c.req.query('redirect_uri') || '';
  const redirect_to = c.req.query('redirect_to') || '';

  if (error) {
    const errUrl = new URL(safeRedirectUrl(redirect_to || redirect_uri, '/login'), c.req.url);
    errUrl.searchParams.set('auth_error', errorDesc || error);
    return c.redirect(errUrl.toString());
  }

  if (code) {
    try {
      const supabase = initSupabaseAnon(c.env);
      const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError || !data?.session) {
        throw new Error(exchangeError?.message || 'Failed to exchange auth code');
      }
      await setSSOCookie(c, data.session.access_token);
      const ssoRes = await handleSSORedirect(
        c,
        client_id || undefined,
        redirect_uri || undefined,
        { session: data.session, user: data.user as unknown as Record<string, unknown> },
        redirect_to || undefined,
      );
      if (ssoRes.redirect_to) return c.redirect(ssoRes.redirect_to);
      return c.redirect(safeRedirectUrl(redirect_to || redirect_uri, 'https://zuup.dev/dashboard'));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      const errUrl = new URL(safeRedirectUrl(redirect_to || redirect_uri, '/login'), c.req.url);
      errUrl.searchParams.set('auth_error', msg);
      return c.redirect(errUrl.toString());
    }
  }

  return c.html(`<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Completing Sign In — Zuup Auth</title></head>
<body style="background:#09090b;color:#fafafa;font-family:ui-sans-serif,sans-serif;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px">
  <div style="text-align:center;max-width:380px">
    <h1 style="font-size:18px;margin-bottom:8px">Completing Sign In</h1>
    <p style="font-size:13px;color:#a1a1aa">Verifying session credentials...</p>
    <div id="err" style="display:none;margin-top:14px;padding:10px;border-radius:6px;background:rgba(239,68,68,.12);color:#fecaca;font-size:13px"></div>
  </div>
  <script>
  (async function() {
    const q = new URLSearchParams(window.location.search);
    try {
      const h = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const access_token = h.get('access_token');
      const refresh_token = h.get('refresh_token');
      if (!access_token) throw new Error(h.get('error_description') || q.get('error_description') || 'Missing access token');
      const res = await fetch('/api/auth/token-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_token,
          refresh_token,
          client_id: q.get('client_id'),
          redirect_uri: q.get('redirect_uri'),
          redirect_to: q.get('redirect_to')
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Token login failed');
      window.location.href = data.redirect_to || 'https://zuup.dev/dashboard';
    } catch (e) {
      const el = document.getElementById('err');
      el.style.display = 'block';
      el.textContent = e.message || 'Authentication failed';
      setTimeout(() => { window.location.href = '/login?auth_error=' + encodeURIComponent(e.message || 'Auth failed'); }, 1500);
    }
  })();
  </script>
</body></html>`);
});

authRoutes.post('/api/auth/token-login', async (c) => {
  const { access_token, refresh_token, client_id, redirect_uri, redirect_to } = (await c.req.json()) as {
    access_token?: string;
    refresh_token?: string;
    client_id?: string;
    redirect_uri?: string;
    redirect_to?: string;
  };
  if (!access_token) return c.json({ error: 'Missing access_token' }, 400);

  try {
    const supabase = initSupabaseAnon(c.env);
    const { data: userData, error: userError } = await supabase.auth.getUser(access_token);
    if (userError || !userData?.user) {
      return c.json({ error: userError?.message || 'Invalid access token' }, 401);
    }
    await setSSOCookie(c, access_token);
    const responseData = await handleSSORedirect(
      c,
      client_id,
      redirect_uri,
      { session: { access_token, refresh_token: refresh_token || null }, user: userData.user as unknown as Record<string, unknown> },
      redirect_to,
    );
    return c.json({ success: true, ...responseData });
  } catch (err: unknown) {
    return c.json({ error: err instanceof Error ? err.message : 'Failed to authenticate token' }, 500);
  }
});

authRoutes.post('/api/login', async (c) => {
  if (!c.env.SUPABASE_URL) return c.json({ error: 'SUPABASE_URL missing in worker environment' }, 500);
  const { email, password, turnstileToken, client_id, redirect_uri, redirect_to, code_challenge, code_challenge_method } =
    (await c.req.json()) as Record<string, string | undefined>;
  if (!await verifyTurnstile(c, turnstileToken)) return c.json({ error: 'Security check failed' }, 400);
  if (!await checkRateLimit(c, 'rl', 5, 900)) return c.json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);

  if (!email || !email.includes('@') || !password || password.length < 6) {
    return c.json({ error: 'Invalid email or password format' }, 400);
  }

  const supabase = initSupabaseAnon(c.env);
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    await recordAuthLog(c, {
      action: 'password_login',
      status: 'failed',
      email,
      site: redirect_to || redirect_uri,
      client_id,
      details: { error: error?.message || 'Invalid credentials' },
    });
    return c.json({ error: error?.message || 'Invalid credentials' }, 400);
  }

  await setSSOCookie(c, data.session.access_token);
  await resetRateLimit(c, 'rl');
  await recordAuthLog(c, {
    action: 'password_login',
    status: 'success',
    email,
    user_id: data.user?.id,
    site: redirect_to || redirect_uri,
    client_id,
  });

  const responseData = await handleSSORedirect(
    c,
    client_id,
    redirect_uri,
    { session: data.session, user: data.user as unknown as Record<string, unknown> },
    redirect_to,
    code_challenge,
    code_challenge_method,
  );
  return c.json({ success: true, ...responseData });
});

authRoutes.post('/api/signup', async (c) => {
  if (!c.env.SUPABASE_URL) return c.json({ error: 'SUPABASE_URL missing in worker environment' }, 500);
  const { email, password, name, turnstileToken, client_id, redirect_uri, redirect_to } =
    (await c.req.json()) as Record<string, string | undefined>;
  if (!await verifyTurnstile(c, turnstileToken)) return c.json({ error: 'Security check failed' }, 400);
  if (!await checkRateLimit(c, 'rl', 5, 900)) return c.json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);

  if (!email || !email.includes('@') || !password || password.length < 6) {
    return c.json({ error: 'Invalid email or password format (min 6 characters)' }, 400);
  }

  const supabase = initSupabaseAnon(c.env);
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: name || email.split('@')[0],
        name: name || email.split('@')[0],
      },
      emailRedirectTo: redirect_uri || redirect_to || undefined,
    },
  });

  if (error) return c.json({ error: error.message }, 400);

  if (!data.session) {
    await resetRateLimit(c, 'rl');
    return c.json({
      success: true,
      requires_confirmation: true,
      message: 'Account created! Check your email to confirm before signing in.',
    });
  }

  await setSSOCookie(c, data.session.access_token);
  await resetRateLimit(c, 'rl');
  const responseData = await handleSSORedirect(
    c,
    client_id,
    redirect_uri,
    { session: data.session, user: data.user as unknown as Record<string, unknown> },
    redirect_to,
  );
  return c.json({ success: true, ...responseData });
});

authRoutes.post('/api/login/passkey', async (c) => {
  const { access_token, client_id, redirect_uri, redirect_to } = (await c.req.json()) as Record<string, string | undefined>;
  if (!access_token) return c.json({ error: 'Missing access_token' }, 400);

  const payload = await verifyJwtWithEnv(c.env, access_token);
  if (!payload) return c.json({ error: 'Invalid token' }, 401);

  await setSSOCookie(c, access_token);
  const responseData = await handleSSORedirect(
    c,
    client_id,
    redirect_uri,
    { session: { access_token }, user: payload as unknown as Record<string, unknown> },
    redirect_to,
  );
  return c.json({ success: true, ...responseData });
});

authRoutes.post('/api/otp/send', async (c) => {
  if (!c.env.SUPABASE_URL) return c.json({ error: 'SUPABASE_URL missing in worker environment' }, 500);
  const { email, turnstileToken } = (await c.req.json()) as { email?: string; turnstileToken?: string };
  if (!await verifyTurnstile(c, turnstileToken)) return c.json({ error: 'Security check failed' }, 400);
  if (!await checkRateLimit(c, 'rl', 5, 900)) return c.json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
  if (!email || !email.includes('@')) return c.json({ error: 'Invalid email format' }, 400);

  const supabase = initSupabaseAnon(c.env);
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) return c.json({ error: error.message }, 400);
  return c.json({ success: true });
});

authRoutes.post('/api/otp/verify', async (c) => {
  if (!c.env.SUPABASE_URL) return c.json({ error: 'SUPABASE_URL missing in worker environment' }, 500);
  if (!await checkRateLimit(c, 'rl', 5, 900)) return c.json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);

  const { email, token, client_id, redirect_uri, redirect_to } = (await c.req.json()) as Record<string, string | undefined>;
  if (!email || !email.includes('@') || !token) return c.json({ error: 'Invalid input format' }, 400);

  const supabase = initSupabaseAnon(c.env);
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error) return c.json({ error: error.message }, 400);

  if (data.session) await setSSOCookie(c, data.session.access_token);
  await resetRateLimit(c, 'rl');
  const responseData = await handleSSORedirect(
    c,
    client_id,
    redirect_uri,
    { session: data.session, user: data.user as unknown as Record<string, unknown> },
    redirect_to,
  );
  return c.json({ success: true, ...responseData });
});

authRoutes.post('/api/update-password', async (c) => {
  if (!c.env.SUPABASE_URL) return c.json({ error: 'SUPABASE_URL missing in worker environment' }, 500);
  const { access_token, code, password, turnstileToken } = (await c.req.json()) as Record<string, string | undefined>;
  if (!await verifyTurnstile(c, turnstileToken)) return c.json({ error: 'Security check failed' }, 400);
  if (!await checkRateLimit(c, 'rl', 5, 900)) return c.json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);

  if ((!access_token && !code) || !password || password.length < 6) {
    return c.json({ error: 'Invalid token/code or password format' }, 400);
  }

  const supabaseAnon = initSupabaseAnon(c.env);
  let userId: string | undefined;

  if (code) {
    const { data, error } = await supabaseAnon.auth.exchangeCodeForSession(code);
    if (error || !data.user) return c.json({ error: error?.message || 'Invalid code' }, 400);
    userId = data.user.id;
  } else if (access_token) {
    const { data, error } = await supabaseAnon.auth.getUser(access_token);
    if (error || !data.user) return c.json({ error: error?.message || 'Invalid token' }, 400);
    userId = data.user.id;
  }

  if (!userId) return c.json({ error: 'User not resolved' }, 400);

  const supabaseAdmin = initSupabaseAdmin(c.env);
  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, { password });
  if (error) return c.json({ error: error.message }, 400);
  return c.json({ success: true });
});

authRoutes.post('/api/reset-password', async (c) => {
  if (!c.env.SUPABASE_URL) return c.json({ error: 'SUPABASE_URL missing in worker environment' }, 500);
  const { email, turnstileToken } = (await c.req.json()) as { email?: string; turnstileToken?: string };
  if (!await verifyTurnstile(c, turnstileToken)) return c.json({ error: 'Security check failed' }, 400);
  if (!await checkRateLimit(c, 'rl', 5, 900)) return c.json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
  if (!email || !email.includes('@')) return c.json({ error: 'Invalid email format' }, 400);

  const supabaseAnon = initSupabaseAnon(c.env);
  const redirectToUrl = new URL(c.req.url).origin + '/update-password';
  const rawNext = c.req.query('redirect_to') || '';
  const finalRedirect = rawNext ? `${redirectToUrl}?redirect_to=${encodeURIComponent(rawNext)}` : redirectToUrl;
  const { error } = await supabaseAnon.auth.resetPasswordForEmail(email, { redirectTo: finalRedirect });
  if (error) return c.json({ error: error.message }, 400);
  return c.json({ success: true });
});

authRoutes.get('/api/me', async (c) => {
  if (!c.env.SUPABASE_URL) {
    return c.json({ loggedIn: false, error: 'SUPABASE_URL missing in worker environment' }, 401);
  }
  const { token, fromHeader } = extractBearerOrCookieToken(c);
  if (!token) {
    return c.json({ loggedIn: false, error: 'Session missing' }, 401);
  }

  const payload = await verifyJwtWithEnv(c.env, token);
  if (!payload) {
    return c.json({ loggedIn: false, error: 'Invalid or expired token' }, 401);
  }

  if (!fromHeader) {
    const expectedFingerprint = getCookie(c, '__Secure-zuup_fingerprint');
    const actualFingerprint = await generateFingerprint(c);
    if (!expectedFingerprint || expectedFingerprint !== actualFingerprint) {
      return c.json({ loggedIn: false, error: 'Session fingerprint mismatch' }, 401);
    }
  }

  return c.json({ loggedIn: true, user: payload });
});

authRoutes.get('/api/logout', (c) => {
  clearSSOCookies(c);
  const rawRedirect = c.req.query('redirect_to') || '';
  return c.redirect(safeRedirectUrl(rawRedirect, 'https://zuup.dev'));
});
