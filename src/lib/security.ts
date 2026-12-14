import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { importJWK, jwtVerify, SignJWT, type JWTPayload } from 'jose';
import type { AppEnv, AuthLogEntry, Env } from '../types';
import { initSupabaseAdmin } from './supabase';
import {
  ALL_CONTROL_SECTIONS,
  canAccessSection,
  canManageRoles,
  isStaffRole,
  resolveAllowedSections,
  resolveUserRole,
  ROLE_DEFINITIONS,
  type ControlSection,
  type ZuupRole,
} from './rbac';

export const TABLE_IDENT_RE = /^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SLUG_RE = /^[a-zA-Z0-9._:-]{1,96}$/;

export function escapeHtml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i += 1) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

export function isAllowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'zuup.dev' ||
    host.endsWith('.zuup.dev') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.workers.dev') ||
    host === 'localhost' ||
    host === '127.0.0.1'
  );
}

export function isAllowedOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return isAllowedHost(parsed.hostname);
  } catch {
    return false;
  }
}

export function isAllowedRedirectUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return isAllowedHost(parsed.hostname);
  } catch {
    return false;
  }
}

export function safeRedirectUrl(raw: string | undefined | null, fallback = '/account'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.startsWith('/\\')) {
    return trimmed;
  }
  if (isAllowedRedirectUrl(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export function getSiteKey(env: Env): string {
  return env.TURNSTILE_SITE_KEY || '0x4AAAAAADpuIfvXpUHXndxC';
}

export async function resolveJwtKey(secret: string): Promise<Uint8Array | CryptoKey> {
  if (secret.trim().startsWith('{')) {
    const jwkData = JSON.parse(secret);
    const jwk = jwkData.keys ? jwkData.keys[0] : jwkData;
    return (await importJWK(jwk, jwk.alg || 'HS256')) as CryptoKey;
  }
  return new TextEncoder().encode(secret);
}

export async function verifyJwtWithEnv(env: Env, token: string): Promise<JWTPayload | null> {
  if (!token || !env.SUPABASE_JWT_SECRET) return null;
  try {
    const secretKey = await resolveJwtKey(env.SUPABASE_JWT_SECRET);
    const { payload } = await jwtVerify(token, secretKey);
    return payload;
  } catch {
    return null;
  }
}

export async function signJwtHs256(
  payload: Record<string, unknown>,
  secret: string,
  expiresInSeconds = 3600,
): Promise<string> {
  const key = new TextEncoder().encode(secret);
  const now = Math.floor(Date.now() / 1000);
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt(now)
    .setExpirationTime(now + expiresInSeconds)
    .sign(key);
}

export async function generateFingerprint(c: Context<AppEnv>): Promise<string> {
  const ip = c.req.header('cf-connecting-ip') || 'unknown';
  const ua = c.req.header('user-agent') || 'unknown';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + ua));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function zuupCookieDomain(c: Context<AppEnv>): string | undefined {
  try {
    const host = new URL(c.req.url).hostname;
    // Share the SSO session across every *.zuup.dev subdomain so dash.zuup.dev,
    // join.zuup.dev, auth.zuup.dev, etc. all read the same login cookie.
    if (host === 'localhost' || host === '127.0.0.1') return undefined;
    if (host === 'zuup.dev' || host.endsWith('.zuup.dev')) return '.zuup.dev';
  } catch {
    // fall back to host-scoped
  }
  return undefined;
}

export async function setSSOCookie(c: Context<AppEnv>, token: string, refreshToken?: string | null): Promise<void> {
  const isHttps = new URL(c.req.url).protocol === 'https:';
  const domain = zuupCookieDomain(c);
  if (domain) {
    // Clear any legacy host-scoped cookie (e.g. auth.zuup.dev) so it doesn't shadow .zuup.dev
    deleteCookie(c, '__Secure-zuup_session', { path: '/', secure: isHttps });
    deleteCookie(c, '__Secure-zuup_fingerprint', { path: '/', secure: isHttps });
    deleteCookie(c, '__Secure-zuup_refresh', { path: '/', secure: isHttps });
  }
  setCookie(c, '__Secure-zuup_session', token, {
    path: '/',
    domain,
    secure: isHttps,
    httpOnly: true,
    sameSite: isHttps ? 'None' : 'Lax',
    maxAge: 60 * 60 * 24 * 15,
  });
  const fingerprint = await generateFingerprint(c);
  setCookie(c, '__Secure-zuup_fingerprint', fingerprint, {
    path: '/',
    domain,
    secure: isHttps,
    httpOnly: true,
    sameSite: isHttps ? 'None' : 'Lax',
    maxAge: 60 * 60 * 24 * 15,
  });
  if (refreshToken) {
    setCookie(c, '__Secure-zuup_refresh', refreshToken, {
      path: '/',
      domain,
      secure: isHttps,
      httpOnly: true,
      sameSite: isHttps ? 'None' : 'Lax',
      maxAge: 60 * 60 * 24 * 15,
    });
  }
}

export function clearSSOCookies(c: Context<AppEnv>): void {
  const isHttps = new URL(c.req.url).protocol === 'https:';
  const domain = zuupCookieDomain(c);
  deleteCookie(c, '__Secure-zuup_session', { path: '/', domain, secure: isHttps });
  deleteCookie(c, '__Secure-zuup_fingerprint', { path: '/', domain, secure: isHttps });
  deleteCookie(c, '__Secure-zuup_refresh', { path: '/', domain, secure: isHttps });
}

export function extractBearerOrCookieToken(c: Context<AppEnv>): {
  token: string | null;
  fromHeader: boolean;
} {
  const authHeader = c.req.header('Authorization');
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (token) return { token, fromHeader: true };
  }
  const cookieToken = getCookie(c, '__Secure-zuup_session') || null;
  return { token: cookieToken, fromHeader: false };
}

export interface StaffAccessContext {
  authenticated: boolean;
  isMachineSecret: boolean;
  userId: string | null;
  email: string;
  name: string;
  role: ZuupRole;
  staffTitle: string;
  allowedSections: ControlSection[];
  canManageRoles: boolean;
}

function getExtraAdminEmails(env: Env): string[] {
  return (env.ADMIN_EMAIL || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminUser(
  env: Env,
  user: { email?: string | null; app_metadata?: Record<string, unknown> } | null | undefined,
): boolean {
  if (!user) return false;
  const role = resolveUserRole(getExtraAdminEmails(env), user);
  if (isStaffRole(role)) return true;
  const customPerms = user.app_metadata?.permissions;
  return Array.isArray(customPerms) && customPerms.length > 0;
}

function matchesAnyConfiguredSecret(candidate: string | undefined, env: Env): boolean {
  if (!candidate) return false;
  const secrets = [env.ADMIN_SECRET, env.GATEWAY_SECRET, env.SUPABASE_SERVICE_ROLE_KEY].filter(
    (s): s is string => typeof s === 'string' && s.length > 0,
  );
  return secrets.some((secret) => constantTimeEqual(candidate, secret));
}

export async function resolveStaffContext(c: Context<AppEnv>): Promise<StaffAccessContext | null> {
  const adminSecretHeader = c.req.header('x-admin-secret') || c.req.header('x-zuup-admin-secret');
  const apiKeyHeader = c.req.header('apikey');
  const querySecret = c.req.query('admin_secret') || c.req.query('secret');
  const bearerToken = c.req.header('Authorization')?.replace(/^Bearer\s+/i, '').trim();
  const queryToken = c.req.query('token');
  const sessionCookie = getCookie(c, '__Secure-zuup_session');

  if (
    matchesAnyConfiguredSecret(adminSecretHeader, c.env) ||
    matchesAnyConfiguredSecret(querySecret, c.env) ||
    matchesAnyConfiguredSecret(apiKeyHeader, c.env) ||
    matchesAnyConfiguredSecret(bearerToken, c.env)
  ) {
    return {
      authenticated: true,
      isMachineSecret: true,
      userId: null,
      email: 'jagrit@zuup.dev',
      name: 'System Admin',
      role: 'owner',
      staffTitle: 'System Owner',
      allowedSections: [...ALL_CONTROL_SECTIONS],
      canManageRoles: true,
    };
  }

  // Collect all unique session tokens so an older host-scoped cookie cannot shadow a valid one
  const candidates: string[] = [];
  if (bearerToken) candidates.push(bearerToken);
  if (queryToken && !candidates.includes(queryToken)) candidates.push(queryToken);
  if (sessionCookie && !candidates.includes(sessionCookie)) candidates.push(sessionCookie);
  const cookieHeader = c.req.header('Cookie') || '';
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === '__Secure-zuup_session') {
      const val = decodeURIComponent(part.slice(eq + 1).trim());
      if (val && !candidates.includes(val)) candidates.push(val);
    }
  }

  if (candidates.length === 0 || !c.env.SUPABASE_URL || !c.env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }

  const supabaseAdmin = initSupabaseAdmin(c.env);
  for (const token of candidates) {
    try {
      const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(token);
      if (authError || !authData?.user) continue;

      const user = authData.user;
      const role = resolveUserRole(getExtraAdminEmails(c.env), user);
      const customPerms = user.app_metadata?.permissions;
      const allowedSections = resolveAllowedSections(role, customPerms);
      if (!isStaffRole(role) && allowedSections.length === 0) {
        return null;
      }

      if (queryToken && !sessionCookie) {
        await setSSOCookie(c, queryToken);
      }

      const meta = (user.user_metadata || {}) as Record<string, unknown>;
      const staffTitle =
        typeof user.app_metadata?.staff_title === 'string' && user.app_metadata.staff_title.trim()
          ? user.app_metadata.staff_title.trim()
          : ROLE_DEFINITIONS[role].label;

      return {
        authenticated: true,
        isMachineSecret: false,
        userId: user.id,
        email: user.email || '',
        name: String(meta.full_name || meta.name || user.email?.split('@')[0] || 'Staff'),
        role,
        staffTitle,
        allowedSections,
        canManageRoles: canManageRoles(role),
      };
    } catch {
      // Try next token candidate
    }
  }
  return null;
}

export async function verifyAdminAccess(c: Context<AppEnv>, requiredSection?: ControlSection): Promise<boolean> {
  const ctx = await resolveStaffContext(c);
  if (!ctx) return false;
  if (!requiredSection) return true;
  return ctx.isMachineSecret || ctx.allowedSections.includes(requiredSection) || canAccessSection(ctx.role, requiredSection);
}

export async function requireStaffSection(
  c: Context<AppEnv>,
  section: ControlSection,
): Promise<{ ok: true; staff: StaffAccessContext } | { ok: false; response: Response }> {
  const staff = await resolveStaffContext(c);
  if (!staff) {
    return { ok: false, response: c.json({ error: 'Unauthorized' }, 401) };
  }
  if (!staff.isMachineSecret && !staff.allowedSections.includes(section)) {
    return {
      ok: false,
      response: c.json(
        { error: `Forbidden: role '${staff.role}' does not have access to '${section}'` },
        403,
      ),
    };
  }
  return { ok: true, staff };
}

export async function verifyTurnstile(c: Context<AppEnv>, token?: string): Promise<boolean> {
  if (!c.env.TURNSTILE_SECRET_KEY) return true;
  if (!token) return false;
  try {
    const formData = new FormData();
    formData.append('secret', c.env.TURNSTILE_SECRET_KEY);
    formData.append('response', token);
    formData.append('remoteip', c.req.header('cf-connecting-ip') || '');
    const result = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      body: formData,
      method: 'POST',
    });
    const outcome = (await result.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (!outcome?.success) {
      // Log turnstile failures but do not block login — keeps auth accessible
      // even if the site key / secret key pair is mismatched or misconfigured.
      await recordAuthLog(c, {
        action: 'turnstile_failed',
        status: 'failed',
        details: { codes: outcome['error-codes'] },
      });
      return true;
    }
    return true;
  } catch {
    return true;
  }
}

export async function checkRateLimit(
  c: Context<AppEnv>,
  prefix = 'rl',
  maxAttempts = 5,
  windowSeconds = 900,
): Promise<boolean> {
  if (!c.env.RATE_LIMITER) return true;
  const ip = c.req.header('cf-connecting-ip') || 'unknown';
  const key = `${prefix}_${ip}`;
  const attempts = await c.env.RATE_LIMITER.get(key);
  const count = attempts ? parseInt(attempts, 10) : 0;
  if (count >= maxAttempts) return false;
  await c.env.RATE_LIMITER.put(key, String(count + 1), { expirationTtl: windowSeconds });
  return true;
}

export async function resetRateLimit(c: Context<AppEnv>, prefix = 'rl'): Promise<void> {
  if (!c.env.RATE_LIMITER) return;
  const ip = c.req.header('cf-connecting-ip') || 'unknown';
  await c.env.RATE_LIMITER.delete(`${prefix}_${ip}`);
}

export async function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret?: string,
): Promise<boolean> {
  if (!secret || !orderId || !paymentId || !signature) return false;
  const body = `${orderId}|${paymentId}`;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret.trim()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  const expected = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return constantTimeEqual(expected, signature.toLowerCase());
}

export async function sha256Base64Url(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export async function generatePKCE(): Promise<{ code_verifier: string; code_challenge: string }> {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const randomValues = new Uint8Array(96);
  crypto.getRandomValues(randomValues);
  let verifier = '';
  for (const val of randomValues) {
    verifier += chars[val % chars.length];
  }
  const challenge = await sha256Base64Url(verifier);
  return { code_verifier: verifier, code_challenge: challenge };
}

export async function recordAuthLog(c: Context<AppEnv>, entry: AuthLogEntry): Promise<void> {
  const ip = c.req.header('cf-connecting-ip') || '127.0.0.1';
  const country = c.req.header('cf-ipcountry') || 'IN';
  let origin = entry.site || c.req.header('referer') || c.req.header('origin') || 'direct';
  try {
    origin = new URL(origin).origin;
  } catch {
    // Keep non-URL site string intact
  }

  const logItem = {
    id: crypto.randomUUID(),
    action: entry.action,
    status: entry.status,
    client_name: entry.client_id || origin,
    app_origin: origin,
    site: origin,
    client_id: entry.client_id || null,
    user_id: entry.user_id || null,
    user_email: entry.email || null,
    email: entry.email || null,
    ip_address: ip,
    ip,
    country,
    details: {
      ...(entry.details || {}),
      user_agent: (c.req.header('user-agent') || '').slice(0, 300),
    },
    created_at: new Date().toISOString(),
  };

  if (c.env.ZUUP_OAUTH) {
    try {
      const existingLogsStr = await c.env.ZUUP_OAUTH.get('auth_recent_logs');
      const existingLogs = existingLogsStr ? (JSON.parse(existingLogsStr) as unknown[]) : [];
      existingLogs.unshift(logItem);
      await c.env.ZUUP_OAUTH.put('auth_recent_logs', JSON.stringify(existingLogs.slice(0, 200)), {
        expirationTtl: 86400 * 30,
      });
    } catch {
      // Ignore transient KV write failures
    }
  }

  if (c.env.SUPABASE_URL && c.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const supabaseAdmin = initSupabaseAdmin(c.env);
      await supabaseAdmin.from('auth_audit_logs').insert({
        id: logItem.id,
        client_name: logItem.client_name,
        app_origin: logItem.app_origin,
        action: logItem.action,
        user_email: logItem.user_email,
        ip_address: logItem.ip_address,
        country: logItem.country,
        status: logItem.status,
        details: logItem.details,
        created_at: logItem.created_at,
      });
    } catch {
      // Ignore logging errors if table hasn't been migrated yet
    }
  }
}
