import { Hono } from 'hono';
import type { Context } from 'hono';
import { getCookie } from 'hono/cookie';
import type { AppEnv, Env } from '../types';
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
import { isStaffRole, resolveUserRole, ROLE_DEFINITIONS } from '../lib/rbac';
import { createSupportTicket, listUserTickets, updateSupportTicket } from '../lib/tickets';
import {
  b64uDecode,
  b64uEncode,
  parseRegistrationAttestation,
  verifyPasskeyAssertion,
} from '../lib/webauthn';
import { setPrimaryPhoto, resolveUserPhoto, getPublicPhoto } from '../lib/photo';
import {
  appleWalletConfigured,
  createAppleWalletPass,
  createGoogleWalletSaveUrl,
  googleWalletConfigured,
  type WalletMember,
} from '../lib/wallet';
import { sendLoginAlert } from '../lib/notifications';
import {
  renderAccountPage,
  renderAuthPage,
  renderUpdatePasswordPage,
} from '../ui/authPages';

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

function getRpId(reqUrl: string): string {
  const host = new URL(reqUrl).hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1') return host;
  if (host === 'zuup.dev' || host.endsWith('.zuup.dev')) return 'auth.zuup.dev';
  return host;
}

function resolveGoogleRedirectUri(reqUrl: string): string {
  const url = new URL(reqUrl);
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
    return `${url.origin}/auth/callback/google`;
  }
  return 'https://auth.zuup.dev/auth/v1/callback';
}

function extractAllSessionTokens(c: Context<AppEnv>): string[] {
  const tokens: string[] = [];
  const authHeader = c.req.header('Authorization');
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    const t = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (t) tokens.push(t);
  }
  const cookieHeader = c.req.header('Cookie') || '';
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const name = part.slice(0, eq).trim();
    if (name === '__Secure-zuup_session') {
      const val = decodeURIComponent(part.slice(eq + 1).trim());
      if (val && !tokens.includes(val)) tokens.push(val);
    }
  }
  const queryToken = c.req.query('token');
  if (queryToken && !tokens.includes(queryToken)) tokens.push(queryToken);
  return tokens;
}

function extractRefreshToken(c: Context<AppEnv>): string | null {
  return getCookie(c, '__Secure-zuup_refresh') || null;
}

async function resolveAuthenticatedUser(
  c: Context<AppEnv>,
): Promise<{ id: string; email: string; name: string; user: Record<string, unknown> } | null> {
  const tokens = extractAllSessionTokens(c);
  if (tokens.length === 0 || !c.env.SUPABASE_URL || !c.env.SUPABASE_ANON_KEY) return null;
  const supabase = initSupabaseAnon(c.env);
  for (const token of tokens) {
    try {
      const { data, error } = await supabase.auth.getUser(token);
      if (!error && data?.user?.id) {
        const meta = (data.user.user_metadata || {}) as Record<string, unknown>;
        return {
          id: data.user.id,
          email: data.user.email || '',
          name: String(meta.full_name || meta.name || data.user.email || 'Zuup Member'),
          user: data.user as unknown as Record<string, unknown>,
        };
      }
    } catch {
      // Fall back to JWT verification below
    }
    const payload = await verifyJwtWithEnv(c.env, token);
    if (payload?.sub && typeof payload.email === 'string') {
      return {
        id: String(payload.sub),
        email: payload.email,
        name: String(payload.name || payload.email),
        user: payload as unknown as Record<string, unknown>,
      };
    }
  }
  const refreshToken = extractRefreshToken(c);
  if (refreshToken) {
    try {
      const { data, error } = await initSupabaseAnon(c.env).auth.refreshSession({ refresh_token: refreshToken });
      if (!error && data?.session?.access_token && data.user?.id) {
        await setSSOCookie(c, data.session.access_token, data.session.refresh_token || refreshToken);
        const meta = (data.user.user_metadata || {}) as Record<string, unknown>;
        return {
          id: data.user.id,
          email: data.user.email || '',
          name: String(meta.full_name || meta.name || data.user.email || 'Zuup Member'),
          user: data.user as unknown as Record<string, unknown>,
        };
      }
    } catch {
      // Expired/revoked refresh tokens fall through to unauthenticated.
    }
  }
  return null;
}

async function signGoogleStatePayload(env: Env, payload: Record<string, string>): Promise<string> {
  const raw = b64uEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const secret = env.ZUUP_OAUTH_SIGNING_SECRET || env.SUPABASE_JWT_SECRET || 'zuup-google-state';
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)));
  return `zgoogle_${raw}.${b64uEncode(sig)}`;
}

function browserFamily(userAgent: string): string {
  if (/Edg\//i.test(userAgent)) return 'Edge';
  if (/Chrome\//i.test(userAgent)) return 'Chrome';
  if (/Firefox\//i.test(userAgent)) return 'Firefox';
  if (/Safari\//i.test(userAgent)) return 'Safari';
  return 'Other';
}

async function isSuspiciousLogin(c: Context<AppEnv>, email: string): Promise<boolean> {
  if (!c.env.ZUUP_OAUTH) return false;
  try {
    const raw = await c.env.ZUUP_OAUTH.get('auth_recent_logs');
    const logs = raw ? (JSON.parse(raw) as Array<Record<string, unknown>>) : [];
    const history = logs.filter(
      (log) =>
        String(log.user_email || log.email || '').toLowerCase() === email.toLowerCase() &&
        log.status === 'success' &&
        ['password_login', 'google_oauth', 'otp_login', 'passkey_login'].includes(String(log.action || '')),
    );
    if (history.length === 0) return false;
    const ip = c.req.header('cf-connecting-ip') || 'unknown';
    const ua = c.req.header('user-agent') || '';
    const knownIps = new Set(history.slice(0, 20).map((log) => String(log.ip_address || log.ip || '')));
    const knownBrowsers = new Set(
      history
        .slice(0, 20)
        .map((log) => browserFamily(String((log.details as Record<string, unknown> | undefined)?.user_agent || ''))),
    );
    return !knownIps.has(ip) || !knownBrowsers.has(browserFamily(ua));
  } catch {
    return false;
  }
}

async function notifyLogin(c: Context<AppEnv>, input: { email: string; name: string; suspicious: boolean }): Promise<void> {
  await sendLoginAlert(c.env, {
    ...input,
    ip: c.req.header('cf-connecting-ip') || 'Unavailable',
    country: c.req.header('cf-ipcountry') || 'Unavailable',
    userAgent: c.req.header('user-agent') || 'Unavailable',
  });
}

async function readGoogleState(
  c: Context<AppEnv>,
  state: string | undefined,
): Promise<{ redirect_to?: string; client_id?: string; redirect_uri?: string }> {
  if (!state) return {};
  if (c.env.ZUUP_OAUTH) {
    const kvRaw = await c.env.ZUUP_OAUTH.get(`gstate_${state}`);
    if (kvRaw) {
      await c.env.ZUUP_OAUTH.delete(`gstate_${state}`);
      try {
        return JSON.parse(kvRaw) as { redirect_to?: string; client_id?: string; redirect_uri?: string };
      } catch {
        // Fall through
      }
    }
  }
  if (state.startsWith('zgoogle_') && state.includes('.')) {
    const rest = state.slice('zgoogle_'.length);
    const dot = rest.indexOf('.');
    const raw = rest.slice(0, dot);
    const sig = rest.slice(dot + 1);
    const secret = c.env.ZUUP_OAUTH_SIGNING_SECRET || c.env.SUPABASE_JWT_SECRET || 'zuup-google-state';
    try {
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['verify'],
      );
      const sigBytes = b64uDecode(sig);
      const rawBytes = new TextEncoder().encode(raw);
      const valid = await crypto.subtle.verify(
        'HMAC',
        key,
        sigBytes.buffer.slice(sigBytes.byteOffset, sigBytes.byteOffset + sigBytes.byteLength) as ArrayBuffer,
        rawBytes.buffer.slice(rawBytes.byteOffset, rawBytes.byteOffset + rawBytes.byteLength) as ArrayBuffer,
      );
      if (valid) {
        return JSON.parse(new TextDecoder().decode(b64uDecode(raw))) as {
          redirect_to?: string;
          client_id?: string;
          redirect_uri?: string;
        };
      }
    } catch {
      return {};
    }
  }
  return {};
}

async function handleDirectGoogleCallback(c: Context<AppEnv>, callbackUri: string): Promise<Response> {
  const code = c.req.query('code');
  const state = c.req.query('state');
  const error = c.req.query('error');
  const errorDesc = c.req.query('error_description');

  const stateData = await readGoogleState(c, state);
  const redirect_to = stateData.redirect_to || c.req.query('redirect_to') || '';
  const client_id = stateData.client_id || c.req.query('client_id') || '';
  const redirect_uri = stateData.redirect_uri || c.req.query('redirect_uri') || '';

  if (error) {
    const loginErrUrl = new URL('/login', new URL(c.req.url).origin);
    if (client_id) loginErrUrl.searchParams.set('client_id', client_id);
    if (redirect_uri) loginErrUrl.searchParams.set('redirect_uri', redirect_uri);
    if (redirect_to) loginErrUrl.searchParams.set('redirect_to', redirect_to);
    loginErrUrl.searchParams.set('auth_error', errorDesc || error);
    return c.redirect(loginErrUrl.toString());
  }

  if (!code) {
    return c.redirect('/login?auth_error=Missing+Google+authorization+code');
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: c.env.GOOGLE_CLIENT_ID || '',
        client_secret: c.env.GOOGLE_CLIENT_SECRET || '',
        redirect_uri: callbackUri,
        grant_type: 'authorization_code',
      }).toString(),
    });

    if (!tokenRes.ok) {
      const errBody = await tokenRes.text().catch(() => '');
      throw new Error(`Google token exchange failed (${tokenRes.status})${errBody ? ': ' + errBody.slice(0, 120) : ''}`);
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

    await setSSOCookie(c, data.session.access_token, data.session.refresh_token);
    // Sync Google profile photo into the unified avatar store so code.zuup.dev,
    // dash.zuup.dev, validate.zuup.dev and new sites all show one picture.
    try {
      const googlePicture = String((data.user?.user_metadata || {}).picture || '').trim();
      if (googlePicture && data.user?.id && data.user?.email) {
        await setPrimaryPhoto(c.env, data.user.id, data.user.email, googlePicture, 'google');
      }
    } catch {
      // Non-fatal: photo sync must not block login
    }
    await recordAuthLog(c, {
      action: 'google_oauth',
      status: 'success',
      site: redirect_to || redirect_uri,
      client_id,
      email: data.user?.email,
      user_id: data.user?.id,
    });
    if (data.user?.email) {
      await notifyLogin(c, {
        email: data.user.email,
        name: String(data.user.user_metadata?.full_name || data.user.email.split('@')[0]),
        suspicious: false,
      });
    }

    const ssoRes = await handleSSORedirect(
      c,
      client_id || undefined,
      redirect_uri || undefined,
      { session: data.session, user: data.user as unknown as Record<string, unknown> },
      redirect_to || undefined,
    );
    if (ssoRes.redirect_to) return c.redirect(ssoRes.redirect_to);
    return c.redirect(safeRedirectUrl(redirect_to || redirect_uri, '/account'));
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Google authentication failed';
    await recordAuthLog(c, {
      action: 'google_oauth',
      status: 'failed',
      site: redirect_to || redirect_uri,
      client_id,
      details: { error: msg },
    });
    const safeBack = new URL('/login', new URL(c.req.url).origin);
    safeBack.searchParams.set('auth_error', msg);
    return c.redirect(safeBack.toString());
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
  const qs = new URL(c.req.url).search;
  return c.redirect(`/join${qs}`);
});

authRoutes.get('/forgot-password', (c) => {
  const error = c.req.query('error') || undefined;
  const redirectTo = c.req.query('redirect_to') || '';
  const redirectUri = c.req.query('redirect_uri') || '';
  const clientId = c.req.query('client_id') || '';
  c.header('Cache-Control', 'no-cache, no-store, must-revalidate');
  return c.html(
    renderAuthPage({
      mode: 'forgot',
      error,
      siteName: resolveSiteName(redirectTo, redirectUri),
      turnstileSiteKey: getSiteKey(c.env),
      clientId,
      redirectUri,
      redirectTo,
    }),
  );
});

authRoutes.get('/update-password', (c) => {
  c.header('Cache-Control', 'no-cache, no-store, must-revalidate');
  return c.html(renderUpdatePasswordPage(getSiteKey(c.env)));
});

// Keep the old central-auth entry points working while the current account
// console remains the single source of truth for identity and membership.
authRoutes.get('/profile', (c) => c.redirect('/account#overview'));
authRoutes.get('/manage', (c) => c.redirect('/account#details'));
authRoutes.get('/card', (c) => c.redirect('/account#overview'));
authRoutes.get('/verify-identity', (c) => c.redirect('/account#kyc'));

authRoutes.get('/account', async (c) => {
  const queryToken = c.req.query('token');
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) {
    return c.redirect(`/login?redirect_to=${encodeURIComponent(c.req.url)}`);
  }
  if (queryToken) {
    await setSSOCookie(c, queryToken);
  }

  let passkeys: Array<{ id: string; label: string; alg: number; created_at: string; last_used_at: string | null }> = [];
  let kycRecord: Record<string, unknown> | null = null;
  let loginHistory: Array<{ action: string; status: string; site?: string; ip?: string; country?: string; created_at: string }> = [];
  let fullUserMeta: Record<string, unknown> = ((authed.user?.user_metadata || {}) as Record<string, unknown>);
  let appMeta: Record<string, unknown> = ((authed.user?.app_metadata || {}) as Record<string, unknown>);
  let createdAt = String(authed.user?.created_at || '');
  let lastSignInAt = String(authed.user?.last_sign_in_at || '');
  let providers: string[] = [];

  if (c.env.SUPABASE_URL && c.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = initSupabaseAdmin(c.env);
    try {
      const { data: freshUser } = await admin.auth.admin.getUserById(authed.id);
      if (freshUser?.user) {
        fullUserMeta = (freshUser.user.user_metadata || {}) as Record<string, unknown>;
        appMeta = (freshUser.user.app_metadata || {}) as Record<string, unknown>;
        createdAt = String(freshUser.user.created_at || createdAt);
        lastSignInAt = String(freshUser.user.last_sign_in_at || lastSignInAt);
        const identities = Array.isArray(freshUser.user.identities) ? freshUser.user.identities : [];
        providers = identities.map((i) => String(i.provider || 'email'));
        // Some older Google sessions keep the avatar only on identity_data, not
        // in user_metadata. Promote it into the shared photo store on account
        // load so Auth, Code, Validate, People, and the membership card agree.
        const identityPhotoRecord = identities
          .map((identity) => {
            const data = (identity as { identity_data?: Record<string, unknown> }).identity_data || {};
            const photo = String(data.avatar_url || data.picture || data.photo_url || '').trim();
            return { provider: String(identity.provider || ''), photo };
          })
          .find((record) => record.photo);
        if (identityPhotoRecord?.photo && !String(fullUserMeta.photo_url || fullUserMeta.avatar_url || '').trim()) {
          const source = identityPhotoRecord.provider === 'github' ? 'github' : 'google';
          await setPrimaryPhoto(c.env, authed.id, authed.email, identityPhotoRecord.photo, source);
          fullUserMeta = { ...fullUserMeta, photo_url: identityPhotoRecord.photo, avatar_url: identityPhotoRecord.photo };
        }
      }
    } catch {
      // Keep token payload metadata
    }
    try {
      const { data: pkRows } = await admin
        .from('user_passkeys')
        .select('id, label, alg, created_at, last_used_at')
        .eq('user_id', authed.id)
        .order('created_at', { ascending: false });
      if (pkRows) passkeys = pkRows as typeof passkeys;
    } catch {
      // Optional table query guard
    }
    try {
      const { data: kyc } = await admin
        .from('kyc_verifications')
        .select('verified_name, masked_aadhaar, dob, gender, address, care_of, verified_at, provider')
        .eq('user_id', authed.id)
        .maybeSingle();
      if (kyc) kycRecord = kyc as Record<string, unknown>;
    } catch {
      // Optional table query guard
    }
    try {
      const { data: logs } = await admin
        .from('auth_audit_logs')
        .select('action, status, client_name, app_origin, ip_address, country, created_at')
        .eq('user_email', authed.email)
        .order('created_at', { ascending: false })
        .limit(20);
      if (logs && logs.length > 0) {
        loginHistory = logs.map((l) => ({
          action: String(l.action || 'auth'),
          status: String(l.status || 'success'),
          site: String(l.app_origin || l.client_name || 'auth.zuup.dev'),
          ip: String(l.ip_address || ''),
          country: String(l.country || ''),
          created_at: String(l.created_at || new Date().toISOString()),
        }));
      }
    } catch {
      // Optional table query guard
    }
  }

  // The user_photos row is the canonical avatar shared by every Zuup product.
  // Copy it into the rendered metadata so the account page never shows a stale
  // provider URL when the user has already selected another photo.
  const canonicalPhoto = await resolveUserPhoto(c.env, authed.id, authed.email, fullUserMeta);
  if (canonicalPhoto) {
    fullUserMeta = { ...fullUserMeta, photo_url: canonicalPhoto, avatar_url: canonicalPhoto };
  }

  if (loginHistory.length === 0 && c.env.ZUUP_OAUTH) {
    try {
      const rawLogs = await c.env.ZUUP_OAUTH.get('auth_recent_logs');
      if (rawLogs) {
        const parsed = JSON.parse(rawLogs) as Array<Record<string, unknown>>;
        const lowerEmail = authed.email.toLowerCase();
        loginHistory = parsed
          .filter(
            (l) =>
              String(l.user_id || '') === authed.id ||
              String(l.email || l.user_email || '').toLowerCase() === lowerEmail,
          )
          .slice(0, 20)
          .map((l) => ({
            action: String(l.action || 'auth'),
            status: String(l.status || 'success'),
            site: String(l.app_origin || l.site || l.client_name || 'auth.zuup.dev'),
            ip: String(l.ip_address || l.ip || ''),
            country: String(l.country || ''),
            created_at: String(l.created_at || new Date().toISOString()),
          }));
      }
    } catch {
      // Ignore KV log fallback error
    }
  }

  let toolboxItems: Array<Record<string, unknown>> = [];
  if (c.env.ZUUP_OAUTH) {
    try {
      const tbRaw = await c.env.ZUUP_OAUTH.get('toolbox_items');
      if (tbRaw) toolboxItems = JSON.parse(tbRaw) as Array<Record<string, unknown>>;
    } catch {
      // Optional KV guard
    }
  }

  const tickets = await listUserTickets(c.env, authed.id, authed.email);
  const extraAdmins = (c.env.ADMIN_EMAIL || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const role = resolveUserRole(extraAdmins, { email: authed.email, app_metadata: appMeta });
  const roleInfo = ROLE_DEFINITIONS[role];
  const staffTitle =
    typeof appMeta.staff_title === 'string' && appMeta.staff_title.trim()
      ? appMeta.staff_title.trim()
      : roleInfo.label;

  c.header('Cache-Control', 'no-cache, no-store, must-revalidate');
  return c.html(
    renderAccountPage({
      user: {
        ...authed,
        role,
        roleLabel: roleInfo.label,
        staffTitle,
        isStaff: isStaffRole(role) || (Array.isArray(appMeta.permissions) && appMeta.permissions.length > 0),
        userMetadata: fullUserMeta,
        providers,
        createdAt,
        lastSignInAt,
      },
      passkeys,
      kyc: kycRecord,
      loginHistory,
      toolboxItems,
      tickets,
      currentIp: c.req.header('cf-connecting-ip') || 'Edge',
      userAgent: c.req.header('user-agent') || 'Browser',
      wallets: { google: googleWalletConfigured(c.env), apple: false },
      turnstileSiteKey: getSiteKey(c.env),
    }),
  );
});

authRoutes.get('/auth/google', async (c) => {
  const redirectTo = c.req.query('redirect_to') || '';
  const clientId = c.req.query('client_id') || '';
  const redirectUri = c.req.query('redirect_uri') || '';

  // Use direct Google OAuth with GOOGLE_CLIENT_ID so consent displays auth.zuup.dev instead of *.supabase.co
  if (c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET) {
    const statePayload = {
      redirect_to: redirectTo,
      client_id: clientId,
      redirect_uri: redirectUri,
      nonce: crypto.randomUUID(),
    };
    const state = await signGoogleStatePayload(c.env, statePayload);
    if (c.env.ZUUP_OAUTH) {
      await c.env.ZUUP_OAUTH.put(`gstate_${state}`, JSON.stringify(statePayload), { expirationTtl: 600 });
    }
    const googleAuth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    googleAuth.searchParams.set('client_id', c.env.GOOGLE_CLIENT_ID);
    googleAuth.searchParams.set('redirect_uri', resolveGoogleRedirectUri(c.req.url));
    googleAuth.searchParams.set('response_type', 'code');
    googleAuth.searchParams.set('scope', 'openid email profile');
    googleAuth.searchParams.set('state', state);
    googleAuth.searchParams.set('prompt', 'select_account');
    return c.redirect(googleAuth.toString());
  }

  if (!c.env.SUPABASE_URL) return c.text('Google OAuth configuration missing', 500);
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

authRoutes.get('/auth/v1/callback', async (c, next) => {
  const state = c.req.query('state') || '';
  if (state.startsWith('zgoogle_')) {
    return handleDirectGoogleCallback(c, 'https://auth.zuup.dev/auth/v1/callback');
  }
  await next();
});

authRoutes.get('/auth/callback/google', async (c) => {
  const callbackUrl = new URL('/auth/callback/google', c.req.url).toString();
  return handleDirectGoogleCallback(c, callbackUrl);
});

authRoutes.get('/auth/callback', async (c) => {
  const code = c.req.query('code');
  const tokenHash = c.req.query('token_hash');
  const type = c.req.query('type');
  const error = c.req.query('error');
  const errorDesc = c.req.query('error_description');
  const client_id = c.req.query('client_id') || '';
  const redirect_uri = c.req.query('redirect_uri') || '';
  const redirect_to = c.req.query('redirect_to') || '';

  if (error) {
    const errUrl = new URL('/login', new URL(c.req.url).origin);
    errUrl.searchParams.set('auth_error', errorDesc || error);
    return c.redirect(errUrl.toString());
  }

  if (type === 'recovery' && (tokenHash || code)) {
    const up = new URL('/update-password', new URL(c.req.url).origin);
    if (tokenHash) up.searchParams.set('token_hash', tokenHash);
    if (code) up.searchParams.set('code', code);
    up.searchParams.set('type', 'recovery');
    if (redirect_to) up.searchParams.set('redirect_to', redirect_to);
    return c.redirect(up.toString());
  }

  if (code) {
    try {
      const supabase = initSupabaseAnon(c.env);
      const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError || !data?.session) {
        throw new Error(exchangeError?.message || 'Failed to exchange auth code');
      }
      await setSSOCookie(c, data.session.access_token, data.session.refresh_token);
      const ssoRes = await handleSSORedirect(
        c,
        client_id || undefined,
        redirect_uri || undefined,
        { session: data.session, user: data.user as unknown as Record<string, unknown> },
        redirect_to || undefined,
      );
      if (ssoRes.redirect_to) return c.redirect(ssoRes.redirect_to);
      return c.redirect(safeRedirectUrl(redirect_to || redirect_uri, '/account'));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      const errUrl = new URL('/login', new URL(c.req.url).origin);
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
      if (h.get('type') === 'recovery') {
        window.location.href = '/update-password' + window.location.search + window.location.hash;
        return;
      }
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
      window.location.href = data.redirect_to || '/account';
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
  if (!await checkRateLimit(c, 'rl', 8, 900)) return c.json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);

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

  const suspicious = await isSuspiciousLogin(c, email);
  if (suspicious) {
    const { error: otpError } = await supabase.auth.signInWithOtp({ email });
    await recordAuthLog(c, {
      action: 'password_login',
      status: otpError ? 'failed' : 'blocked',
      email,
      user_id: data.user?.id,
      site: redirect_to || redirect_uri,
      client_id,
      details: { reason: 'step_up_otp', otp_sent: !otpError },
    });
    await notifyLogin(c, { email, name: String(data.user?.user_metadata?.full_name || email.split('@')[0]), suspicious: true });
    if (otpError) return c.json({ error: 'Suspicious sign-in detected and the verification email could not be sent. Try Email OTP.' }, 503);
    return c.json({ success: true, requires_otp: true, message: 'We sent a one-time code to confirm this new device or location.' });
  }

  await setSSOCookie(c, data.session.access_token, data.session.refresh_token);
  await resetRateLimit(c, 'rl');
  await recordAuthLog(c, {
    action: 'password_login',
    status: 'success',
    email,
    user_id: data.user?.id,
    site: redirect_to || redirect_uri,
    client_id,
  });
  await notifyLogin(c, { email, name: String(data.user?.user_metadata?.full_name || email.split('@')[0]), suspicious: false });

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
  const { email, password, name, phone, turnstileToken, client_id, redirect_uri, redirect_to } =
    (await c.req.json()) as Record<string, string | undefined>;
  if (!await verifyTurnstile(c, turnstileToken)) return c.json({ error: 'Security check failed' }, 400);
  if (!await checkRateLimit(c, 'rl', 8, 900)) return c.json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);

  if (!email || !email.includes('@') || !password || password.length < 6) {
    return c.json({ error: 'Invalid email or password format (min 6 characters)' }, 400);
  }

  const origin = new URL(c.req.url).origin;
  const callbackUrl = new URL('/auth/callback', origin);
  if (client_id) callbackUrl.searchParams.set('client_id', client_id);
  if (redirect_uri) callbackUrl.searchParams.set('redirect_uri', redirect_uri);
  if (redirect_to) callbackUrl.searchParams.set('redirect_to', redirect_to);

  const supabase = initSupabaseAnon(c.env);
  const displayName = (name || email.split('@')[0]).trim();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: displayName,
        name: displayName,
        display_name: displayName,
        ...(phone ? { phone } : {}),
      },
      emailRedirectTo: callbackUrl.toString(),
    },
  });

  if (error) {
    await recordAuthLog(c, {
      action: 'signup',
      status: 'failed',
      email,
      client_id,
      details: { error: error.message },
    });
    return c.json({ error: error.message }, 400);
  }

  // Supabase returns identities: [] when an already-confirmed email retries signup
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return c.json(
      { error: 'An account with this email already exists. Please sign in or reset your password.' },
      409,
    );
  }

  if (!data.session) {
    await resetRateLimit(c, 'rl');
    await recordAuthLog(c, { action: 'signup', status: 'success', email, user_id: data.user?.id, client_id });
    return c.json({
      success: true,
      requires_confirmation: true,
      message: 'Account created! Check your email to confirm before signing in.',
    });
  }

  await setSSOCookie(c, data.session.access_token, data.session.refresh_token);
  await resetRateLimit(c, 'rl');
  await recordAuthLog(c, { action: 'signup', status: 'success', email, user_id: data.user?.id, client_id });
  const responseData = await handleSSORedirect(
    c,
    client_id,
    redirect_uri,
    { session: data.session, user: data.user as unknown as Record<string, unknown> },
    redirect_to,
  );
  return c.json({ success: true, user: data.user, ...responseData });
});

// ---------------------------------------------------------------------------
// Passkeys (WebAuthn FIDO2) Registration & Passwordless Sign In
// ---------------------------------------------------------------------------

authRoutes.get('/api/passkey/list', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  if (!c.env.SUPABASE_URL || !c.env.SUPABASE_SERVICE_ROLE_KEY) return c.json({ passkeys: [] });
  const admin = initSupabaseAdmin(c.env);
  const { data, error } = await admin
    .from('user_passkeys')
    .select('id, label, alg, transports, created_at, last_used_at')
    .eq('user_id', authed.id)
    .order('created_at', { ascending: false });
  if (error) return c.json({ error: error.message }, 500);
  return c.json({ passkeys: data || [] });
});

authRoutes.delete('/api/passkey/:id', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  const id = c.req.param('id');
  const admin = initSupabaseAdmin(c.env);
  const { error } = await admin.from('user_passkeys').delete().eq('id', id).eq('user_id', authed.id);
  if (error) return c.json({ error: error.message }, 400);
  await recordAuthLog(c, { action: 'passkey_remove', status: 'success', email: authed.email, user_id: authed.id });
  return c.json({ success: true });
});

authRoutes.post('/api/passkey/register/options', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required to register a passkey' }, 401);
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'KV store unavailable' }, 500);

  const rpId = getRpId(c.req.url);
  const challengeBytes = crypto.getRandomValues(new Uint8Array(32));
  const challenge = b64uEncode(challengeBytes);

  let excludeCredentials: Array<{ id: string; type: 'public-key' }> = [];
  if (c.env.SUPABASE_URL && c.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = initSupabaseAdmin(c.env);
    const { data: existing } = await admin.from('user_passkeys').select('id').eq('user_id', authed.id);
    if (existing) {
      excludeCredentials = existing.map((row) => ({ id: String(row.id), type: 'public-key' }));
    }
  }

  await c.env.ZUUP_OAUTH.put(
    `pk_reg_${challenge}`,
    JSON.stringify({ user_id: authed.id, email: authed.email, rpId, created_at: Date.now() }),
    { expirationTtl: 300 },
  );

  return c.json({
    rp: { name: 'Zuup Auth', id: rpId },
    user: {
      id: b64uEncode(new TextEncoder().encode(authed.id)),
      name: authed.email,
      displayName: authed.name,
    },
    challenge,
    pubKeyCredParams: [
      { type: 'public-key', alg: -7 },
      { type: 'public-key', alg: -257 },
    ],
    timeout: 60000,
    attestation: 'none',
    authenticatorSelection: {
      residentKey: 'required',
      requireResidentKey: true,
      userVerification: 'preferred',
    },
    excludeCredentials,
  });
});

authRoutes.post('/api/passkey/register/verify', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'KV store unavailable' }, 500);

  const body = (await c.req.json()) as {
    id?: string;
    label?: string;
    transports?: string[];
    response?: {
      clientDataJSON?: string;
      attestationObject?: string;
    };
  };

  if (!body.response?.clientDataJSON || !body.response?.attestationObject) {
    return c.json({ error: 'Missing passkey attestation response' }, 400);
  }

  try {
    const clientData = JSON.parse(new TextDecoder().decode(b64uDecode(body.response.clientDataJSON))) as {
      challenge?: string;
    };
    const challenge = clientData.challenge || '';
    const storedRaw = challenge ? await c.env.ZUUP_OAUTH.get(`pk_reg_${challenge}`) : null;
    if (!storedRaw) return c.json({ error: 'Passkey registration challenge expired or invalid' }, 400);
    await c.env.ZUUP_OAUTH.delete(`pk_reg_${challenge}`);

    const stored = JSON.parse(storedRaw) as { user_id: string; email: string; rpId: string };
    if (stored.user_id !== authed.id) {
      return c.json({ error: 'Challenge does not belong to current user' }, 403);
    }

    const parsed = await parseRegistrationAttestation({
      attestationObjectB64: body.response.attestationObject,
      clientDataJsonB64: body.response.clientDataJSON,
      expectedChallenge: challenge,
      rpId: stored.rpId,
    });

    const credentialId = body.id || parsed.credentialId;
    const admin = initSupabaseAdmin(c.env);
    const label = (body.label || 'Zuup Passkey').trim().slice(0, 64);
    const { error } = await admin.from('user_passkeys').upsert({
      id: credentialId,
      user_id: authed.id,
      email: authed.email,
      label,
      public_key_spki: parsed.publicKeySpkiB64,
      alg: parsed.alg,
      counter: parsed.counter,
      transports: Array.isArray(body.transports) ? body.transports : [],
      last_used_at: new Date().toISOString(),
    });
    if (error) return c.json({ error: error.message }, 500);

    await recordAuthLog(c, {
      action: 'passkey_enroll',
      status: 'success',
      email: authed.email,
      user_id: authed.id,
      details: { label },
    });

    return c.json({ success: true, id: credentialId, label });
  } catch (err: unknown) {
    return c.json({ error: err instanceof Error ? err.message : 'Passkey registration failed' }, 400);
  }
});

authRoutes.post('/api/passkey/login/options', async (c) => {
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'KV store unavailable' }, 500);
  const body = (await c.req.json().catch(() => ({}))) as { email?: string };
  const email = body.email?.trim().toLowerCase() || '';
  const rpId = getRpId(c.req.url);
  const challenge = b64uEncode(crypto.getRandomValues(new Uint8Array(32)));

  let allowCredentials: Array<{ id: string; type: 'public-key'; transports?: string[] }> = [];
  if (email && c.env.SUPABASE_URL && c.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = initSupabaseAdmin(c.env);
    const { data } = await admin
      .from('user_passkeys')
      .select('id, transports')
      .ilike('email', email);
    if (data && data.length > 0) {
      allowCredentials = data.map((row) => ({
        id: String(row.id),
        type: 'public-key',
        ...(Array.isArray(row.transports) && row.transports.length > 0
          ? { transports: row.transports as string[] }
          : {}),
      }));
    }
  }

  await c.env.ZUUP_OAUTH.put(
    `pk_auth_${challenge}`,
    JSON.stringify({ email: email || null, rpId, created_at: Date.now() }),
    { expirationTtl: 300 },
  );

  return c.json({
    challenge,
    rpId,
    timeout: 60000,
    userVerification: 'preferred',
    allowCredentials,
  });
});

authRoutes.post('/api/passkey/login/verify', async (c) => {
  if (!c.env.ZUUP_OAUTH || !c.env.SUPABASE_URL || !c.env.SUPABASE_SERVICE_ROLE_KEY) {
    return c.json({ error: 'Passkey verification not configured' }, 500);
  }

  const body = (await c.req.json()) as {
    id?: string;
    rawId?: string;
    client_id?: string;
    redirect_uri?: string;
    redirect_to?: string;
    code_challenge?: string;
    code_challenge_method?: string;
    response?: {
      clientDataJSON?: string;
      authenticatorData?: string;
      signature?: string;
    };
  };

  const credentialId = body.id || body.rawId || '';
  if (!credentialId || !body.response?.clientDataJSON || !body.response?.authenticatorData || !body.response?.signature) {
    return c.json({ error: 'Incomplete passkey assertion payload' }, 400);
  }

  try {
    const clientData = JSON.parse(new TextDecoder().decode(b64uDecode(body.response.clientDataJSON))) as {
      challenge?: string;
    };
    const challenge = clientData.challenge || '';
    const storedRaw = challenge ? await c.env.ZUUP_OAUTH.get(`pk_auth_${challenge}`) : null;
    if (!storedRaw) return c.json({ error: 'Passkey login challenge expired or invalid' }, 400);
    await c.env.ZUUP_OAUTH.delete(`pk_auth_${challenge}`);
    const stored = JSON.parse(storedRaw) as { email: string | null; rpId: string };

    const admin = initSupabaseAdmin(c.env);
    const { data: pkRow, error: pkErr } = await admin
      .from('user_passkeys')
      .select('id, user_id, email, public_key_spki, alg, counter')
      .eq('id', credentialId)
      .maybeSingle();

    if (pkErr || !pkRow) {
      return c.json({ error: 'Passkey not registered on this account' }, 401);
    }

    const assertion = await verifyPasskeyAssertion({
      authenticatorDataB64: body.response.authenticatorData,
      clientDataJsonB64: body.response.clientDataJSON,
      signatureB64: body.response.signature,
      publicKeySpkiB64: String(pkRow.public_key_spki),
      alg: Number(pkRow.alg ?? -7),
      expectedChallenge: challenge,
      rpId: stored.rpId,
      previousCounter: Number(pkRow.counter ?? 0),
    });

    if (!assertion.verified) {
      await recordAuthLog(c, {
        action: 'passkey_login',
        status: 'failed',
        email: String(pkRow.email),
        user_id: String(pkRow.user_id),
        client_id: body.client_id,
      });
      return c.json({ error: 'Passkey signature verification failed' }, 401);
    }

    await admin
      .from('user_passkeys')
      .update({ counter: assertion.nextCounter, last_used_at: new Date().toISOString() })
      .eq('id', credentialId);

    // Mint a genuine Supabase session using admin generateLink + verifyOtp
    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email: String(pkRow.email),
    });
    const hashedToken = linkData?.properties?.hashed_token;
    if (linkErr || !hashedToken) {
      throw new Error(linkErr?.message || 'Failed to issue session from passkey');
    }

    const supabaseAnon = initSupabaseAnon(c.env);
    const { data: sessionData, error: otpErr } = await supabaseAnon.auth.verifyOtp({
      token_hash: hashedToken,
      type: 'email',
    });
    if (otpErr || !sessionData?.session) {
      throw new Error(otpErr?.message || 'Session exchange failed');
    }

    await setSSOCookie(c, sessionData.session.access_token, sessionData.session.refresh_token);
    await recordAuthLog(c, {
      action: 'passkey_login',
      status: 'success',
      email: String(pkRow.email),
      user_id: String(pkRow.user_id),
      site: body.redirect_to || body.redirect_uri,
      client_id: body.client_id,
    });

    const responseData = await handleSSORedirect(
      c,
      body.client_id,
      body.redirect_uri,
      { session: sessionData.session, user: sessionData.user as unknown as Record<string, unknown> },
      body.redirect_to,
      body.code_challenge,
      body.code_challenge_method,
    );
    return c.json({ success: true, redirect_to: responseData.redirect_to || '/account', ...responseData });
  } catch (err: unknown) {
    return c.json({ error: err instanceof Error ? err.message : 'Passkey authentication failed' }, 401);
  }
});

authRoutes.post('/api/login/passkey', async (c) => {
  const { access_token, client_id, redirect_uri, redirect_to } = (await c.req.json()) as Record<string, string | undefined>;
  if (!access_token) return c.json({ error: 'Use WebAuthn passkey endpoints or provide access_token' }, 400);

  const payload = await verifyJwtWithEnv(c.env, access_token);
  if (!payload) return c.json({ error: 'Invalid token' }, 401);

  await setSSOCookie(c, access_token);
  if (typeof payload.email === 'string') {
    await recordAuthLog(c, { action: 'passkey_login', status: 'success', email: payload.email, user_id: String(payload.sub || '') });
    await notifyLogin(c, { email: payload.email, name: String(payload.name || payload.email.split('@')[0]), suspicious: false });
  }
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
  if (!await checkRateLimit(c, 'rl', 8, 900)) return c.json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
  if (!email || !email.includes('@')) return c.json({ error: 'Invalid email format' }, 400);

  const supabase = initSupabaseAnon(c.env);
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) return c.json({ error: error.message }, 400);
  return c.json({ success: true });
});

authRoutes.post('/api/otp/verify', async (c) => {
  if (!c.env.SUPABASE_URL) return c.json({ error: 'SUPABASE_URL missing in worker environment' }, 500);
  if (!await checkRateLimit(c, 'rl', 8, 900)) return c.json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);

  const { email, token, client_id, redirect_uri, redirect_to } = (await c.req.json()) as Record<string, string | undefined>;
  if (!email || !email.includes('@') || !token) return c.json({ error: 'Invalid input format' }, 400);

  const supabase = initSupabaseAnon(c.env);
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error) return c.json({ error: error.message }, 400);

  if (data.session) {
    await setSSOCookie(c, data.session.access_token, data.session.refresh_token);
    await recordAuthLog(c, {
      action: 'otp_login',
      status: 'success',
      email,
      user_id: data.user?.id,
      site: redirect_to || redirect_uri,
      client_id,
    });
    await notifyLogin(c, { email, name: String(data.user?.user_metadata?.full_name || email.split('@')[0]), suspicious: false });
  }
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
  const { access_token, code, token_hash, type, password, turnstileToken } =
    (await c.req.json()) as Record<string, string | undefined>;
  if (!await verifyTurnstile(c, turnstileToken)) return c.json({ error: 'Security check failed' }, 400);
  if (!await checkRateLimit(c, 'rl', 8, 900)) return c.json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);

  if (!password || password.length < 6) {
    return c.json({ error: 'Password must be at least 6 characters' }, 400);
  }

  const supabaseAnon = initSupabaseAnon(c.env);
  let userId: string | undefined;
  let userEmail: string | undefined;

  if (token_hash) {
    const otpType = (type === 'email' ? 'email' : 'recovery') as 'recovery' | 'email';
    const { data, error } = await supabaseAnon.auth.verifyOtp({ token_hash, type: otpType });
    if (error || !data.user) return c.json({ error: error?.message || 'Recovery token expired or invalid' }, 400);
    userId = data.user.id;
    userEmail = data.user.email || undefined;
  } else if (code) {
    const { data, error } = await supabaseAnon.auth.exchangeCodeForSession(code);
    if (error || !data.user) return c.json({ error: error?.message || 'Invalid or expired reset code' }, 400);
    userId = data.user.id;
    userEmail = data.user.email || undefined;
  } else if (access_token) {
    const { data, error } = await supabaseAnon.auth.getUser(access_token);
    if (error || !data.user) return c.json({ error: error?.message || 'Invalid or expired reset session' }, 400);
    userId = data.user.id;
    userEmail = data.user.email || undefined;
  } else {
    const authed = await resolveAuthenticatedUser(c);
    if (authed) {
      userId = authed.id;
      userEmail = authed.email;
    }
  }

  if (!userId) {
    return c.json({ error: 'Missing password recovery link or active session. Request a new reset email.' }, 400);
  }

  const supabaseAdmin = initSupabaseAdmin(c.env);
  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, { password });
  if (error) return c.json({ error: error.message }, 400);

  await recordAuthLog(c, { action: 'password_update', status: 'success', user_id: userId, email: userEmail });
  await resetRateLimit(c, 'rl');
  return c.json({ success: true });
});

authRoutes.post('/api/reset-password', async (c) => {
  if (!c.env.SUPABASE_URL) return c.json({ error: 'SUPABASE_URL missing in worker environment' }, 500);
  const body = (await c.req.json()) as {
    email?: string;
    turnstileToken?: string;
    redirect_to?: string;
    client_id?: string;
    redirect_uri?: string;
  };
  const email = body.email?.trim() || '';
  if (!await verifyTurnstile(c, body.turnstileToken)) return c.json({ error: 'Security check failed' }, 400);
  if (!await checkRateLimit(c, 'rl', 8, 900)) return c.json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
  if (!email || !email.includes('@')) return c.json({ error: 'Invalid email format' }, 400);

  const supabaseAnon = initSupabaseAnon(c.env);
  const origin = new URL(c.req.url).origin;
  const redirectTarget = new URL('/update-password', origin);
  const rawNext = body.redirect_to || body.redirect_uri || c.req.query('redirect_to') || '';
  if (rawNext) redirectTarget.searchParams.set('redirect_to', rawNext);
  if (body.client_id) redirectTarget.searchParams.set('client_id', body.client_id);

  const { error } = await supabaseAnon.auth.resetPasswordForEmail(email, {
    redirectTo: redirectTarget.toString(),
  });
  if (error) {
    await recordAuthLog(c, {
      action: 'password_reset_request',
      status: 'failed',
      email,
      details: { error: error.message },
    });
    return c.json({ error: error.message }, 400);
  }
  await recordAuthLog(c, { action: 'password_reset_request', status: 'success', email });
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

authRoutes.post('/api/kyc/delink', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  if (!c.env.SUPABASE_URL || !c.env.SUPABASE_SERVICE_ROLE_KEY) return c.json({ error: 'Database not configured' }, 500);
  const admin = initSupabaseAdmin(c.env);
  const { error } = await admin.from('kyc_verifications').delete().eq('user_id', authed.id);
  if (error) return c.json({ error: error.message }, 400);
  await recordAuthLog(c, { action: 'kyc_delink', status: 'success', email: authed.email, user_id: authed.id });
  return c.json({ success: true });
});

async function resolveWalletMember(c: Context<AppEnv>, authed: Awaited<ReturnType<typeof resolveAuthenticatedUser>>): Promise<WalletMember> {
  if (!authed) throw new Error('Authentication required');
  let meta = (authed.user?.user_metadata || {}) as Record<string, unknown>;
  let kyc: Record<string, unknown> | null = null;
  if (c.env.SUPABASE_URL && c.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = initSupabaseAdmin(c.env);
    try {
      const { data: freshUser } = await admin.auth.admin.getUserById(authed.id);
      if (freshUser?.user) meta = (freshUser.user.user_metadata || {}) as Record<string, unknown>;
    } catch {
      // The validated session metadata remains a safe fallback.
    }
    try {
      const { data } = await admin
        .from('kyc_verifications')
        .select('verified_name, verified_at')
        .eq('user_id', authed.id)
        .maybeSingle();
      if (data) kyc = data as Record<string, unknown>;
    } catch {
      // KYC is optional for membership cards.
    }
  }
  const name = String(kyc?.verified_name || meta.full_name || meta.name || authed.name || 'Zuup Member').trim().slice(0, 120);
  const username = String(meta.username || '').trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64);
  const profileUrl = username ? `https://people.zuup.dev/${encodeURIComponent(username)}` : 'https://people.zuup.dev';
  const photoUrl = await resolveUserPhoto(c.env, authed.id, authed.email, meta);
  const memberId = `ZUP-${authed.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  return {
    memberId,
    name,
    role: String(meta.staff_title || (authed.email.endsWith('@zuup.dev') ? 'Zuup Team' : 'Member')).slice(0, 60),
    status: kyc ? 'Identity verified' : 'Active member',
    memberSince: String(authed.user?.created_at || '').slice(0, 10) || 'Member',
    profileUrl,
    ...(photoUrl ? { photoUrl } : {}),
  };
}

authRoutes.get('/api/account/wallet/status', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  c.header('Cache-Control', 'no-store');
  return c.json({ google: googleWalletConfigured(c.env), apple: false, appleConfigured: appleWalletConfigured(c.env) });
});

authRoutes.get('/api/account/wallet/google', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  if (!googleWalletConfigured(c.env)) {
    return c.json({ error: 'Google Wallet is not configured for this deployment yet.' }, 503);
  }
  try {
    const member = await resolveWalletMember(c, authed);
    const url = await createGoogleWalletSaveUrl(c.env, member);
    await recordAuthLog(c, { action: 'wallet_google_issue', status: 'success', email: authed.email, user_id: authed.id });
    c.header('Cache-Control', 'no-store');
    return c.json({ url });
  } catch (error) {
    await recordAuthLog(c, { action: 'wallet_google_issue', status: 'failed', email: authed.email, user_id: authed.id });
    return c.json({ error: error instanceof Error ? error.message : 'Google Wallet could not be prepared' }, 503);
  }
});

authRoutes.get('/api/account/wallet/apple', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  if (!appleWalletConfigured(c.env)) {
    return c.json({ error: 'Apple Wallet signing is not configured for this deployment yet.' }, 503);
  }
  try {
    const pass = await createAppleWalletPass(c.env, await resolveWalletMember(c, authed));
    return new Response(pass as BodyInit, {
      headers: {
        'Content-Type': 'application/vnd.apple.pkpass',
        'Content-Disposition': 'attachment; filename="zuup-membership.pkpass"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : 'Apple Wallet could not be prepared' }, 503);
  }
});

authRoutes.post('/api/account/password', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  const { password } = (await c.req.json()) as { password?: string };
  if (!password || password.length < 6) return c.json({ error: 'Password must be at least 6 characters' }, 400);
  const admin = initSupabaseAdmin(c.env);
  const { error } = await admin.auth.admin.updateUserById(authed.id, { password });
  if (error) return c.json({ error: error.message }, 400);
  await recordAuthLog(c, { action: 'password_change', status: 'success', email: authed.email, user_id: authed.id });
  return c.json({ success: true });
});

authRoutes.get('/api/account/export', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  const admin = initSupabaseAdmin(c.env);
  const [{ data: passkeys }, { data: kyc }, { data: logs }] = await Promise.all([
    admin.from('user_passkeys').select('id, label, alg, created_at, last_used_at').eq('user_id', authed.id),
    admin.from('kyc_verifications').select('verified_name, masked_aadhaar, dob, gender, verified_at, provider').eq('user_id', authed.id).maybeSingle(),
    admin.from('auth_audit_logs').select('action, status, client_name, app_origin, ip_address, country, created_at').eq('user_email', authed.email).order('created_at', { ascending: false }).limit(50),
  ]);
  const tickets = await listUserTickets(c.env, authed.id, authed.email);
  c.header('Content-Disposition', 'attachment; filename="zuup-account-data.json"');
  return c.json({
    exported_at: new Date().toISOString(),
    user: { id: authed.id, email: authed.email, name: authed.name, created_at: authed.user?.created_at },
    kyc: kyc || null,
    passkeys: passkeys || [],
    recent_activity: logs || [],
    support_tickets: tickets,
  });
});

authRoutes.post('/api/account/delete', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  if (!c.env.SUPABASE_URL || !c.env.SUPABASE_SERVICE_ROLE_KEY) return c.json({ error: 'Database not configured' }, 500);
  const admin = initSupabaseAdmin(c.env);
  await admin.from('user_passkeys').delete().eq('user_id', authed.id);
  await admin.from('kyc_verifications').delete().eq('user_id', authed.id);
  await recordAuthLog(c, { action: 'account_delete', status: 'success', email: authed.email, user_id: authed.id });
  const { error } = await admin.auth.admin.deleteUser(authed.id);
  if (error) return c.json({ error: error.message }, 400);
  clearSSOCookies(c);
  return c.json({ success: true });
});

authRoutes.post('/api/account/profile', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  const body = (await c.req.json()) as {
    full_name?: string;
    username?: string;
    mailing_address?: string;
    phone?: string;
    organization?: string;
    bio?: string;
  };
  const admin = initSupabaseAdmin(c.env);
  const { data: userRes } = await admin.auth.admin.getUserById(authed.id);
  const existingMeta = (userRes?.user?.user_metadata || {}) as Record<string, unknown>;
  const cleanStr = (v: unknown, max = 240) => String(v ?? '').trim().slice(0, max);
  const updatedMeta = {
    ...existingMeta,
    ...(body.full_name !== undefined ? { full_name: cleanStr(body.full_name, 120), name: cleanStr(body.full_name, 120) } : {}),
    ...(body.username !== undefined ? { username: cleanStr(body.username, 40).replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase() } : {}),
    ...(body.mailing_address !== undefined ? { mailing_address: cleanStr(body.mailing_address, 300) } : {}),
    ...(body.phone !== undefined ? { phone: cleanStr(body.phone, 40) } : {}),
    ...(body.organization !== undefined ? { organization: cleanStr(body.organization, 120) } : {}),
    ...(body.bio !== undefined ? { bio: cleanStr(body.bio, 400) } : {}),
  };
  const { error } = await admin.auth.admin.updateUserById(authed.id, { user_metadata: updatedMeta });
  if (error) return c.json({ error: error.message }, 400);
  await recordAuthLog(c, { action: 'profile_update', status: 'success', email: authed.email, user_id: authed.id });
  return c.json({ success: true, user_metadata: updatedMeta });
});

// ---------------------------------------------------------------------------
// Unified Photo / Avatar (one picture across GitHub, Google, manual upload)
// ---------------------------------------------------------------------------

authRoutes.get('/api/account/photo', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  const photo = await resolveUserPhoto(c.env, authed.id, authed.email, authed.user as unknown as Record<string, unknown>);
  return c.json({ photo_url: photo || null });
});

authRoutes.post('/api/account/photo', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  const body = (await c.req.json()) as { photo_url?: string; source?: 'google' | 'github' | 'manual' | 'upload' };
  const photoUrl = String(body.photo_url || '').trim();
  if (!photoUrl) return c.json({ error: 'photo_url is required' }, 400);
  try {
    new URL(photoUrl);
  } catch {
    return c.json({ error: 'photo_url must be a valid URL' }, 400);
  }
  await setPrimaryPhoto(c.env, authed.id, authed.email, photoUrl, body.source || 'manual');
  // Mirror into Supabase user_metadata so the session token carries it too
  try {
    const admin = initSupabaseAdmin(c.env);
    const { data: userRes } = await admin.auth.admin.getUserById(authed.id);
    const existingMeta = (userRes?.user?.user_metadata || {}) as Record<string, unknown>;
    await admin.auth.admin.updateUserById(authed.id, {
      user_metadata: { ...existingMeta, photo_url: photoUrl, avatar_url: photoUrl },
    });
  } catch {
    // Non-fatal: photo is already stored in user_photos
  }
  await recordAuthLog(c, { action: 'photo_update', status: 'success', email: authed.email, user_id: authed.id });
  return c.json({ success: true, photo_url: photoUrl, source: body.source || 'manual' });
});

// Public photo lookup (no auth) — embed a user's avatar on code.zuup.dev, validate.zuup.dev, or any new Zuup site.
authRoutes.get('/api/photo/:userId', async (c) => {
  const photo = await getPublicPhoto(c.env, c.req.param('userId'));
  if (!photo) return c.json({ photo_url: null }, 404);
  return c.json({ photo_url: photo });
});

authRoutes.post('/api/account/sessions/revoke-others', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  const tokens = extractAllSessionTokens(c);
  if (tokens[0] && c.env.SUPABASE_URL && c.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const admin = initSupabaseAdmin(c.env);
      await admin.auth.admin.signOut(tokens[0], 'others');
    } catch {
      // Non-fatal if token format doesn't support global signOut scope
    }
  }
  await recordAuthLog(c, { action: 'sessions_revoke_others', status: 'success', email: authed.email, user_id: authed.id });
  return c.json({ success: true, message: 'All other sessions signed out.' });
});

authRoutes.get('/api/account/tickets', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  const tickets = await listUserTickets(c.env, authed.id, authed.email);
  return c.json({ tickets });
});

authRoutes.post('/api/account/tickets', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  const body = (await c.req.json()) as {
    subject?: string;
    category?: string;
    priority?: string;
    body?: string;
  };
  if (!body.subject?.trim() || !body.body?.trim()) {
    return c.json({ error: 'Subject and description are required' }, 400);
  }
  const ticket = await createSupportTicket(c.env, {
    user_id: authed.id,
    user_email: authed.email,
    user_name: authed.name,
    subject: body.subject,
    category: body.category,
    priority: body.priority,
    body: body.body,
    author_role: 'member',
  });
  await recordAuthLog(c, {
    action: 'support_ticket_create',
    status: 'success',
    email: authed.email,
    user_id: authed.id,
    details: { ticket_number: ticket.ticket_number },
  });
  return c.json({ success: true, ticket }, 201);
});

authRoutes.post('/api/account/tickets/:id/reply', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Authentication required' }, 401);
  const id = c.req.param('id');
  const mine = await listUserTickets(c.env, authed.id, authed.email);
  if (!mine.some((t) => t.id === id || t.ticket_number === id)) {
    return c.json({ error: 'Ticket not found' }, 404);
  }
  const { body } = (await c.req.json()) as { body?: string };
  if (!body || !body.trim()) return c.json({ error: 'Reply cannot be empty' }, 400);
  const updated = await updateSupportTicket(c.env, id, {
    status: 'open',
    reply: {
      author_email: authed.email,
      author_name: authed.name,
      author_role: 'member',
      body,
    },
  });
  return c.json({ success: true, ticket: updated });
});

authRoutes.get('/api/toolbox', async (c) => {
  const authed = await resolveAuthenticatedUser(c);
  if (!authed) return c.json({ error: 'Registration and sign-in required to access Zuup Toolbox.', items: [] }, 401);
  const raw = c.env.ZUUP_OAUTH ? await c.env.ZUUP_OAUTH.get('toolbox_items') : null;
  const items = raw ? JSON.parse(raw) : [];
  return c.json({ items });
});
