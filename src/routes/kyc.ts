import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../types';
import {
  extractBearerOrCookieToken,
  generatePKCE,
  getSiteKey,
  isAllowedRedirectUrl,
  recordAuthLog,
  safeRedirectUrl,
  verifyAdminAccess,
  verifyJwtWithEnv,
} from '../lib/security';
import { extractUserId, initSupabaseAdmin, initSupabaseAnon } from '../lib/supabase';
import { renderJoinPage, renderKycPage } from '../ui/authPages';

export const kycRoutes = new Hono<AppEnv>();

interface CheckoutSessionRecord {
  redirect_uri: string;
  client_name: string;
  one_time_link_id?: string;
  recipient_name?: string;
  recipient_email?: string;
  created_at?: number;
}

async function resolveKycSession(
  c: Context<AppEnv>,
  sessionId: string,
): Promise<CheckoutSessionRecord | null> {
  if (c.env.ZUUP_OAUTH) {
    const raw = await c.env.ZUUP_OAUTH.get(`kyc_checkout_${sessionId}`);
    if (raw) {
      try {
        return JSON.parse(raw) as CheckoutSessionRecord;
      } catch {
        // Check DB fallback
      }
    }
  }

  if (c.env.SUPABASE_URL && c.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const admin = initSupabaseAdmin(c.env);
      const { data: linkRow } = await admin
        .from('kyc_verification_links')
        .select('id, session_id, recipient_name, recipient_email, client_name, redirect_uri, status, expires_at')
        .eq('session_id', sessionId)
        .maybeSingle();

      if (linkRow) {
        if (linkRow.status !== 'pending') return null;
        if (linkRow.expires_at && new Date(String(linkRow.expires_at)).getTime() < Date.now()) {
          await admin.from('kyc_verification_links').update({ status: 'expired' }).eq('id', linkRow.id);
          return null;
        }
        return {
          redirect_uri: String(linkRow.redirect_uri || 'https://auth.zuup.dev/join'),
          client_name: String(linkRow.client_name || 'Zuup Verification'),
          one_time_link_id: String(linkRow.id),
          recipient_name: linkRow.recipient_name ? String(linkRow.recipient_name) : undefined,
          recipient_email: linkRow.recipient_email ? String(linkRow.recipient_email) : undefined,
        };
      }
    } catch {
      return null;
    }
  }

  return null;
}

kycRoutes.post('/api/kyc/create-session', async (c) => {
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'OAuth KV not configured' }, 500);
  try {
    const body = (await c.req.json()) as { redirect_uri?: string; client_name?: string };
    const redirect_uri = body.redirect_uri;
    const client_name = body.client_name || 'Zuup App';
    if (!redirect_uri || !isAllowedRedirectUrl(redirect_uri)) {
      return c.json({ error: 'Valid allowlisted redirect_uri is required' }, 400);
    }

    const session_id = crypto.randomUUID().replace(/-/g, '');
    await c.env.ZUUP_OAUTH.put(
      `kyc_checkout_${session_id}`,
      JSON.stringify({
        redirect_uri,
        client_name,
        created_at: Date.now(),
      }),
      { expirationTtl: 900 },
    );
    return c.json({ session_id });
  } catch {
    return c.json({ error: 'Invalid request' }, 400);
  }
});

kycRoutes.get('/join', async (c) => {
  const kycSessionId = c.req.query('kyc_session') || c.req.query('session_id') || '';
  const kycStatus = c.req.query('kyc_status') || '';
  const kycName = c.req.query('kyc_name') || '';
  const errorMsg = c.req.query('error') || c.req.query('auth_error') || '';

  let linkInfo: { client_name?: string; recipient_name?: string; recipient_email?: string; valid: boolean } | null = null;
  if (kycSessionId) {
    const resolved = await resolveKycSession(c, kycSessionId);
    linkInfo = resolved
      ? {
          client_name: resolved.client_name,
          recipient_name: resolved.recipient_name,
          recipient_email: resolved.recipient_email,
          valid: true,
        }
      : { valid: false };
  }

  let loggedInUser: { id: string; email: string; name: string } | null = null;
  let kycRecord: Record<string, unknown> | null = null;

  const { token } = extractBearerOrCookieToken(c);
  if (token && c.env.SUPABASE_URL && c.env.SUPABASE_ANON_KEY) {
    try {
      const supabase = initSupabaseAnon(c.env);
      const { data } = await supabase.auth.getUser(token);
      if (data?.user) {
        const meta = (data.user.user_metadata || {}) as Record<string, unknown>;
        loggedInUser = {
          id: data.user.id,
          email: data.user.email || '',
          name: String(meta.full_name || meta.name || data.user.email || 'Member'),
        };
        if (c.env.SUPABASE_SERVICE_ROLE_KEY) {
          const admin = initSupabaseAdmin(c.env);
          const { data: kyc } = await admin
            .from('kyc_verifications')
            .select('verified_name, masked_aadhaar, dob, gender, address, verified_at, provider')
            .eq('user_id', data.user.id)
            .maybeSingle();
          if (kyc) kycRecord = kyc as Record<string, unknown>;
        }
      }
    } catch {
      // Unauthenticated visitor starts at step 1
    }
  }

  c.header('Cache-Control', 'no-cache, no-store, must-revalidate');
  return c.html(
    renderJoinPage({
      turnstileSiteKey: getSiteKey(c.env),
      loggedInUser,
      kycRecord,
      kycSessionId,
      linkInfo,
      kycStatus,
      kycName,
      errorMsg,
    }),
  );
});

kycRoutes.get('/kyc', async (c) => {
  const sessionId = c.req.query('session_id');
  if (!sessionId) {
    return c.redirect('/join');
  }

  const checkout = await resolveKycSession(c, sessionId);
  if (!checkout) {
    return c.html(
      renderKycPage({
        sessionId,
        clientName: 'Zuup Verification',
        expired: true,
      }),
      400,
    );
  }

  let loggedInEmail = '';
  const { token } = extractBearerOrCookieToken(c);
  if (token && c.env.SUPABASE_URL && c.env.SUPABASE_ANON_KEY) {
    try {
      const supabase = initSupabaseAnon(c.env);
      const { data } = await supabase.auth.getUser(token);
      if (data?.user?.email) loggedInEmail = data.user.email;
    } catch {
      // Unauthenticated user will see Sign In / Sign Up CTA
    }
  }

  return c.html(
    renderKycPage({
      sessionId,
      clientName: checkout.client_name || 'Zuup App',
      loggedInEmail,
      recipientName: checkout.recipient_name,
    }),
  );
});

kycRoutes.post('/api/kyc/initiate', async (c) => {
  const userId = await extractUserId(c, verifyJwtWithEnv, extractBearerOrCookieToken);
  if (!userId) {
    return c.json({ error: 'Authentication required. Please log in or create an account first.' }, 401);
  }
  if (!c.env.MERIPEHCHAAN_CLIENT_ID) {
    return c.json({ error: 'MeriPehchaan credentials are not configured on this server.' }, 500);
  }
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'KV store missing' }, 500);

  const body = (await c.req.json().catch(() => ({}))) as {
    session_id?: string;
    redirect_uri?: string;
    scopes?: string;
    dl_flow?: string;
    acr?: string;
    amr?: string;
  };

  let checkoutSession: CheckoutSessionRecord | null = null;
  if (body.session_id) {
    checkoutSession = await resolveKycSession(c, body.session_id);
    if (!checkoutSession) {
      return c.json({ error: 'Verification link expired, invalid, or already used' }, 400);
    }
  } else {
    // Direct /join onboarding initiation without pre-created session
    const targetRedirect =
      body.redirect_uri && isAllowedRedirectUrl(body.redirect_uri)
        ? body.redirect_uri
        : `${new URL(c.req.url).origin}/join`;
    checkoutSession = {
      redirect_uri: targetRedirect,
      client_name: 'Join Zuup Onboarding',
    };
  }

  const { code_verifier, code_challenge } = await generatePKCE();
  const state = 'kyc_' + crypto.randomUUID().replace(/-/g, '');

  await c.env.ZUUP_OAUTH.put(
    `kyc_session_${state}`,
    JSON.stringify({
      code_verifier,
      callback_url: checkoutSession.redirect_uri,
      user_id: userId,
      checkout_session_id: body.session_id || null,
      one_time_link_id: checkoutSession.one_time_link_id || null,
      created_at: Date.now(),
    }),
    { expirationTtl: 1800 },
  );

  const scopes = (body.scopes || 'openid email careof address picture avs userdetails').replace(/\+/g, ' ');
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: c.env.MERIPEHCHAAN_CLIENT_ID,
    state,
    redirect_uri: 'https://auth.zuup.dev/api/kyc/callback',
    code_challenge,
    code_challenge_method: 'S256',
    dl_flow: body.dl_flow || 'signin',
    acr: body.acr || 'aadhaar+email+mobile',
    amr: body.amr || 'aadhaar+exists_ac_pin',
    scope: scopes,
  });

  await recordAuthLog(c, {
    action: 'kyc_initiate',
    status: 'success',
    user_id: userId,
    client_id: checkoutSession.client_name,
  });

  return c.json({
    authorize_url: `https://digilocker.meripehchaan.gov.in/public/oauth2/1/authorize?${params.toString()}`,
    state,
  });
});

kycRoutes.get('/api/kyc/callback', async (c) => {
  const code = c.req.query('code');
  const state = c.req.query('state');
  const error = c.req.query('error');
  const errorDesc = c.req.query('error_description');

  if (error) {
    let fallbackUrl = 'https://auth.zuup.dev/join';
    if (state && c.env.ZUUP_OAUTH) {
      const sessionStr = await c.env.ZUUP_OAUTH.get(`kyc_session_${state}`);
      if (sessionStr) {
        const session = JSON.parse(sessionStr) as { callback_url?: string };
        fallbackUrl = safeRedirectUrl(session.callback_url, 'https://auth.zuup.dev/join');
        await c.env.ZUUP_OAUTH.delete(`kyc_session_${state}`);
      }
    }
    const errorUrl = new URL(fallbackUrl);
    errorUrl.searchParams.set('kyc_status', 'failed');
    errorUrl.searchParams.set('error', errorDesc || error);
    return c.redirect(errorUrl.toString());
  }

  if (!code || !state) return c.json({ error: 'Missing code or state parameter' }, 400);
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'KV store missing' }, 500);

  const sessionStr = await c.env.ZUUP_OAUTH.get(`kyc_session_${state}`);
  if (!sessionStr) {
    const errUrl = new URL('https://auth.zuup.dev/account');
    errUrl.searchParams.set('kyc_status', 'failed');
    errUrl.searchParams.set('error', 'KYC session expired or invalid. Please try again.');
    return c.redirect(errUrl.toString());
  }

  const session = JSON.parse(sessionStr) as {
    code_verifier: string;
    callback_url: string;
    user_id: string;
    checkout_session_id?: string | null;
    one_time_link_id?: string | null;
  };
  await c.env.ZUUP_OAUTH.delete(`kyc_session_${state}`);
  const safeCallback = safeRedirectUrl(session.callback_url, 'https://auth.zuup.dev/join');

  try {
    const tokenRes = await fetch('https://digilocker.meripehchaan.gov.in/public/oauth2/2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        client_id: c.env.MERIPEHCHAAN_CLIENT_ID || '',
        client_secret: c.env.MERIPEHCHAAN_CLIENT_SECRET || '',
        redirect_uri: 'https://auth.zuup.dev/api/kyc/callback',
        code_verifier: session.code_verifier,
      }).toString(),
    });

    if (!tokenRes.ok) {
      const errorUrl = new URL(safeCallback);
      errorUrl.searchParams.set('kyc_status', 'failed');
      errorUrl.searchParams.set('error', `Token exchange failed (${tokenRes.status})`);
      return c.redirect(errorUrl.toString());
    }

    const tokenData = (await tokenRes.json()) as Record<string, string | undefined>;
    const accessToken = tokenData.access_token || '';
    const idToken = tokenData.id_token || '';

    const userRes = await fetch('https://digilocker.meripehchaan.gov.in/public/oauth2/1/user', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const userData = userRes.ok ? ((await userRes.json()) as Record<string, unknown>) : {};

    let idTokenClaims: Record<string, unknown> = {};
    if (idToken) {
      try {
        const parts = idToken.split('.');
        if (parts.length === 3) {
          idTokenClaims = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))) as Record<string, unknown>;
        }
      } catch {
        // Best-effort claim parse
      }
    }

    const nowIso = new Date().toISOString();
    const verifiedName = (userData.name as string) || tokenData.name || (idTokenClaims.given_name as string) || null;
    const maskedAadhaar = (idTokenClaims.masked_aadhaar as string) || null;

    const verificationRecord = {
      user_id: session.user_id,
      provider: 'meripehchaan',
      digilocker_id: (userData.digilockerid as string) || tokenData.digilockerid || null,
      verified_name: verifiedName,
      dob: (userData.dob as string) || tokenData.dob || (idTokenClaims.birthdate as string) || null,
      gender: (userData.gender as string) || tokenData.gender || null,
      masked_aadhaar: maskedAadhaar,
      pan_number: (idTokenClaims.pan_number as string) || null,
      email: (idTokenClaims.email as string) || null,
      photo: (idTokenClaims.picture as string) || (userData.picture as string) || null,
      care_of:
        (idTokenClaims.care_of as string) ||
        (idTokenClaims.careof as string) ||
        (idTokenClaims.co as string) ||
        (userData.care_of as string) ||
        null,
      address:
        typeof idTokenClaims.address === 'object'
          ? JSON.stringify(idTokenClaims.address)
          : ((idTokenClaims.address as string) || (userData.address as string) || null),
      verified_at: nowIso,
      raw_id_token: idToken || null,
    };

    const supabaseAdmin = initSupabaseAdmin(c.env);
    const { error: dbError } = await supabaseAdmin
      .from('kyc_verifications')
      .upsert(verificationRecord, { onConflict: 'user_id,provider' });

    // Sync Aadhaar verified state into user_metadata & profile
    try {
      const { data: existingUser } = await supabaseAdmin.auth.admin.getUserById(session.user_id);
      const prevMeta = (existingUser?.user?.user_metadata || {}) as Record<string, unknown>;
      await supabaseAdmin.auth.admin.updateUserById(session.user_id, {
        user_metadata: {
          ...prevMeta,
          aadhaar_verified: true,
          aadhaar_name: verifiedName,
          aadhaar_number: maskedAadhaar,
          aadhaar_verified_at: nowIso,
          ...(verifiedName ? { full_name: prevMeta.full_name || verifiedName } : {}),
        },
      });
    } catch {
      // Best-effort metadata sync
    }

    // Burn one-time verification link if originated from dash.zuup.dev
    if (session.checkout_session_id) {
      await c.env.ZUUP_OAUTH.delete(`kyc_checkout_${session.checkout_session_id}`);
      try {
        await supabaseAdmin
          .from('kyc_verification_links')
          .update({
            status: 'verified',
            verified_user_id: session.user_id,
            verified_at: nowIso,
          })
          .eq('session_id', session.checkout_session_id);
      } catch {
        // Non-fatal
      }
    }

    await recordAuthLog(c, {
      action: 'kyc_verified',
      status: 'success',
      user_id: session.user_id,
      details: { verified_name: verifiedName, provider: 'meripehchaan' },
    });

    const successUrl = new URL(safeCallback);
    successUrl.searchParams.set('kyc_status', 'verified');
    successUrl.searchParams.set('kyc_name', verifiedName || '');
    if (dbError) {
      successUrl.searchParams.set('kyc_warning', 'Verified but failed to persist DB row');
    }
    return c.redirect(successUrl.toString());
  } catch (err: unknown) {
    const errorUrl = new URL(safeCallback);
    errorUrl.searchParams.set('kyc_status', 'failed');
    errorUrl.searchParams.set('error', err instanceof Error ? err.message : 'Verification failed');
    return c.redirect(errorUrl.toString());
  }
});

kycRoutes.get('/api/kyc/status', async (c) => {
  const requesterId = await extractUserId(c, verifyJwtWithEnv, extractBearerOrCookieToken);
  if (!requesterId) return c.json({ error: 'Authentication required' }, 401);
  const supabaseAdmin = initSupabaseAdmin(c.env);
  const { data, error } = await supabaseAdmin
    .from('kyc_verifications')
    .select('verified_name, dob, gender, masked_aadhaar, address, email, verified_at, provider')
    .eq('user_id', requesterId)
    .eq('provider', 'meripehchaan')
    .maybeSingle();
  if (error) return c.json({ error: 'Failed to fetch KYC status' }, 500);
  if (!data) return c.json({ verified: false });
  return c.json({ verified: true, ...data });
});

kycRoutes.get('/api/kyc/status/:userId', async (c) => {
  const requesterId = await extractUserId(c, verifyJwtWithEnv, extractBearerOrCookieToken);
  const isAdmin = await verifyAdminAccess(c);
  if (!requesterId && !isAdmin) {
    return c.json({ error: 'Authentication required' }, 401);
  }

  const targetUserId = c.req.param('userId');
  if (!isAdmin && requesterId !== targetUserId) {
    return c.json({ error: 'You can only check your own KYC status' }, 403);
  }

  const supabaseAdmin = initSupabaseAdmin(c.env);
  const { data, error } = await supabaseAdmin
    .from('kyc_verifications')
    .select('verified_name, dob, gender, masked_aadhaar, email, verified_at, provider')
    .eq('user_id', targetUserId)
    .eq('provider', 'meripehchaan')
    .maybeSingle();

  if (error) return c.json({ error: 'Failed to fetch KYC status' }, 500);
  if (!data) return c.json({ verified: false });
  return c.json({ verified: true, ...data });
});
