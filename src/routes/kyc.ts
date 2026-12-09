import { Hono } from 'hono';
import type { AppEnv } from '../types';
import {
  extractBearerOrCookieToken,
  generatePKCE,
  isAllowedRedirectUrl,
  safeRedirectUrl,
  verifyAdminAccess,
  verifyJwtWithEnv,
} from '../lib/security';
import { extractUserId, initSupabaseAdmin, initSupabaseAnon } from '../lib/supabase';
import { renderKycPage } from '../ui/authPages';

export const kycRoutes = new Hono<AppEnv>();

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

kycRoutes.get('/kyc', async (c) => {
  const sessionId = c.req.query('session_id');
  if (!sessionId) {
    return c.text('Missing session_id. Restart verification from the calling app.', 400);
  }
  if (!c.env.ZUUP_OAUTH) return c.text('KYC store not configured', 500);

  const checkoutStr = await c.env.ZUUP_OAUTH.get(`kyc_checkout_${sessionId}`);
  if (!checkoutStr) {
    return c.text('KYC session expired or invalid. Restart verification from the app.', 400);
  }
  const checkout = JSON.parse(checkoutStr) as { client_name?: string };

  let loggedInEmail = '';
  const { token } = extractBearerOrCookieToken(c);
  if (token && c.env.SUPABASE_URL && c.env.SUPABASE_ANON_KEY) {
    try {
      const supabase = initSupabaseAnon(c.env);
      const { data } = await supabase.auth.getUser(token);
      if (data?.user?.email) loggedInEmail = data.user.email;
    } catch {
      // Unauthenticated user will see Sign In CTA
    }
  }

  return c.html(
    renderKycPage({
      sessionId,
      clientName: checkout.client_name || 'Zuup App',
      loggedInEmail,
    }),
  );
});

kycRoutes.post('/api/kyc/initiate', async (c) => {
  const userId = await extractUserId(c, verifyJwtWithEnv, extractBearerOrCookieToken);
  if (!userId) {
    return c.json({ error: 'Authentication required. Please log in first.' }, 401);
  }
  if (!c.env.MERIPEHCHAAN_CLIENT_ID) {
    return c.json({ error: 'Meri Pehchaan is not configured on this server.' }, 500);
  }
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'KV store missing' }, 500);

  const body = (await c.req.json()) as {
    session_id?: string;
    scopes?: string;
    dl_flow?: string;
    acr?: string;
    amr?: string;
  };
  if (!body.session_id) return c.json({ error: 'session_id is required' }, 400);

  const checkoutStr = await c.env.ZUUP_OAUTH.get(`kyc_checkout_${body.session_id}`);
  if (!checkoutStr) return c.json({ error: 'Session expired or invalid' }, 400);

  const checkoutSession = JSON.parse(checkoutStr) as { redirect_uri: string };
  const { code_verifier, code_challenge } = await generatePKCE();
  const state = 'kyc_' + crypto.randomUUID().replace(/-/g, '');

  await c.env.ZUUP_OAUTH.put(
    `kyc_session_${state}`,
    JSON.stringify({
      code_verifier,
      callback_url: checkoutSession.redirect_uri,
      user_id: userId,
      created_at: Date.now(),
    }),
    { expirationTtl: 600 },
  );

  const scopes = (body.scopes || 'openid email careof address picture avs apaardetails userdetails').replace(/\+/g, ' ');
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
    let fallbackUrl = 'https://zuup.dev';
    if (state && c.env.ZUUP_OAUTH) {
      const sessionStr = await c.env.ZUUP_OAUTH.get(`kyc_session_${state}`);
      if (sessionStr) {
        const session = JSON.parse(sessionStr) as { callback_url?: string };
        fallbackUrl = safeRedirectUrl(session.callback_url, 'https://zuup.dev');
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
    return c.json({ error: 'KYC session expired or invalid. Please try again.' }, 400);
  }

  const session = JSON.parse(sessionStr) as {
    code_verifier: string;
    callback_url: string;
    user_id: string;
  };
  await c.env.ZUUP_OAUTH.delete(`kyc_session_${state}`);
  const safeCallback = safeRedirectUrl(session.callback_url, 'https://zuup.dev');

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

    const verificationRecord = {
      user_id: session.user_id,
      provider: 'meripehchaan',
      digilocker_id: (userData.digilockerid as string) || tokenData.digilockerid || null,
      verified_name: (userData.name as string) || tokenData.name || (idTokenClaims.given_name as string) || null,
      dob: (userData.dob as string) || tokenData.dob || (idTokenClaims.birthdate as string) || null,
      gender: (userData.gender as string) || tokenData.gender || null,
      masked_aadhaar: (idTokenClaims.masked_aadhaar as string) || null,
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
      verified_at: new Date().toISOString(),
      raw_id_token: idToken || null,
    };

    const supabaseAdmin = initSupabaseAdmin(c.env);
    const { error: dbError } = await supabaseAdmin
      .from('kyc_verifications')
      .upsert(verificationRecord, { onConflict: 'user_id,provider' });

    const successUrl = new URL(safeCallback);
    successUrl.searchParams.set('kyc_status', 'verified');
    successUrl.searchParams.set('kyc_name', verificationRecord.verified_name || '');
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
