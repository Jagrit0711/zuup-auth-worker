import { Hono } from 'hono';
import type { AppEnv, Env } from '../types';
import {
  constantTimeEqual,
  isAllowedRedirectUrl,
  recordAuthLog,
  safeRedirectUrl,
  verifyRazorpaySignature,
} from '../lib/security';
import { initSupabaseAdmin } from '../lib/supabase';
import { renderPayPage } from '../ui/authPages';

export const paymentsRoutes = new Hono<AppEnv>();

interface PaymentSession {
  orderId: string;
  amount: number;
  currency?: string;
  status: string;
  redirect_url: string;
  site_name: string;
  notes?: Record<string, unknown>;
  webhook_path?: string;
  webhook_body?: Record<string, unknown>;
  razorpay_payment_id?: string;
  customer_email?: string;
  customer_name?: string;
  customer_phone?: string;
  user_email?: string;
  client_name?: string;
  reason?: string;
  event?: string;
  event_id?: string;
}

async function verifyRazorpayHmac(payload: string, signature: string, secret: string): Promise<boolean> {
  if (!payload || !signature || !secret) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret.trim()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  const expected = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return constantTimeEqual(expected, signature.toLowerCase());
}

async function fulfillPaymentSession(
  env: Env,
  sessionId: string,
  session: PaymentSession,
  paymentId: string,
  orderId: string,
): Promise<void> {
  session.status = 'paid';
  session.razorpay_payment_id = paymentId;

  const notes = session.notes || {};
  const reason = session.reason || notes.reason || null;
  const event = session.event || notes.event || null;
  const eventId = session.event_id || notes.event_id || null;

  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const supabaseAdmin = initSupabaseAdmin(env);
      await supabaseAdmin.from('payments').upsert(
        {
          id: orderId,
          payment_id: paymentId,
          order_id: orderId,
          session_id: sessionId,
          amount: session.amount ? session.amount / 100 : 0,
          currency: session.currency || 'INR',
          status: 'paid',
          reason,
          event,
          event_id: eventId,
          customer_email: session.customer_email || session.user_email || null,
          customer_name: session.customer_name || null,
          customer_phone: session.customer_phone || null,
          client_name: session.client_name || session.site_name || 'Zuup',
          metadata: session,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );
    } catch {
      // Non-fatal if schema isn't migrated yet
    }
  }

  if (env.ZUUP_OAUTH) {
    try {
      const recentRaw = await env.ZUUP_OAUTH.get('recent_payments');
      const recent = recentRaw ? (JSON.parse(recentRaw) as unknown[]) : [];
      recent.unshift({
        id: paymentId,
        amount: session.amount ? session.amount / 100 : 0,
        currency: session.currency || 'INR',
        status: 'paid',
        customer_email: session.customer_email || session.user_email || 'anonymous',
        client_name: session.client_name || session.site_name || 'Zuup',
        created_at: new Date().toISOString(),
      });
      await env.ZUUP_OAUTH.put('recent_payments', JSON.stringify(recent.slice(0, 100)), {
        expirationTtl: 3600 * 24 * 30,
      });
    } catch {
      // Ignore transient KV error
    }
  }

  if (session.webhook_path && session.webhook_path.startsWith('/rest/v1/') && env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const webhookUrl = new URL(session.webhook_path, env.SUPABASE_URL);
      if (webhookUrl.origin === new URL(env.SUPABASE_URL).origin) {
        await fetch(webhookUrl.toString(), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
            apikey: env.SUPABASE_SERVICE_ROLE_KEY,
          },
          body: JSON.stringify(session.webhook_body || {}),
        });
      }
    } catch {
      // Ignore webhook transport failure after persisting payment
    }
  }

  if (env.ZUUP_OAUTH) {
    await env.ZUUP_OAUTH.put(`paysession_${sessionId}`, JSON.stringify(session), {
      expirationTtl: 3600 * 24 * 7,
    });
  }
}

paymentsRoutes.post('/api/payments/create-session', async (c) => {
  const apikey = c.req.header('apikey') || '';
  if (!c.env.GATEWAY_SECRET || !constantTimeEqual(apikey, c.env.GATEWAY_SECRET)) {
    return c.json({ error: 'Unauthorized: Invalid Gateway Secret' }, 401);
  }
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'KV store missing' }, 500);

  const body = (await c.req.json()) as {
    amount?: number;
    currency?: string;
    notes?: Record<string, unknown>;
    receipt?: string;
    redirect_url?: string;
    site_name?: string;
    webhook_path?: string;
    webhook_body?: Record<string, unknown>;
  };

  if (!body.amount || Number(body.amount) <= 0 || !body.redirect_url || !isAllowedRedirectUrl(body.redirect_url)) {
    return c.json({ error: 'Valid positive amount and allowlisted redirect_url are required' }, 400);
  }
  if (!c.env.RAZORPAY_KEY_ID || !c.env.RAZORPAY_KEY_SECRET) {
    return c.json({ error: 'Razorpay keys not configured on gateway' }, 500);
  }

  const authString = btoa(`${c.env.RAZORPAY_KEY_ID.trim()}:${c.env.RAZORPAY_KEY_SECRET.trim()}`);
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${authString}`,
    },
    body: JSON.stringify({
      amount: Math.round(Number(body.amount) * 100),
      currency: body.currency || 'INR',
      receipt: body.receipt || `rcpt_${Math.floor(Date.now() / 1000)}`,
      notes: body.notes || {},
    }),
  });

  if (!response.ok) {
    const err = await response.json();
    return c.json({ error: err }, response.status as 400);
  }

  const order = (await response.json()) as { id: string; amount: number; currency: string };
  const sessionId = crypto.randomUUID();
  await c.env.ZUUP_OAUTH.put(
    `paysession_${sessionId}`,
    JSON.stringify({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency || body.currency || 'INR',
      status: 'pending',
      redirect_url: body.redirect_url,
      site_name: body.site_name || 'Zuup',
      notes: body.notes || {},
      webhook_path: body.webhook_path,
      webhook_body: body.webhook_body,
    }),
    { expirationTtl: 3600 },
  );

  const sessionUrl = `${new URL(c.req.url).origin}/pay?session=${sessionId}`;
  return c.json({ sessionId, sessionUrl, orderId: order.id });
});

paymentsRoutes.get('/pay', async (c) => {
  const sessionId = c.req.query('session');
  if (!sessionId) return c.html('<h1>Invalid Session</h1>', 400);
  if (!c.env.ZUUP_OAUTH) return c.html('<h1>Gateway store unavailable</h1>', 500);

  const sessionDataStr = await c.env.ZUUP_OAUTH.get(`paysession_${sessionId}`);
  if (!sessionDataStr) return c.html('<h1>Session Expired or Not Found</h1>', 404);

  const session = JSON.parse(sessionDataStr) as PaymentSession;
  return c.html(
    renderPayPage({
      sessionId,
      orderId: session.orderId,
      amountPaise: session.amount,
      currency: session.currency || 'INR',
      siteName: session.site_name || 'Zuup',
      razorpayKeyId: (c.env.RAZORPAY_KEY_ID || '').trim(),
      callbackUrl: `${new URL('/api/payments/verify-redirect', c.req.url).toString()}?session_id=${encodeURIComponent(sessionId)}`,
      alreadyPaid: session.status === 'paid',
    }),
  );
});

paymentsRoutes.get('/api/payments/verify-redirect', async (c) => {
  const linkId = c.req.query('razorpay_payment_link_id') || '';
  const referenceId = c.req.query('razorpay_payment_link_reference_id') || '';
  const paymentId = c.req.query('razorpay_payment_id') || '';
  const status = c.req.query('razorpay_payment_link_status') || 'paid';
  const signature = c.req.query('razorpay_signature') || '';
  // Razorpay Payment Link callbacks are user-facing GET redirects. Do not
  // trust a forged `status=paid` query string.
  const linkPayload = `${linkId}|${referenceId}|${status}|${paymentId}`;
  const linkSignatureValid = Boolean(
    linkId && referenceId && paymentId && signature && c.env.RAZORPAY_KEY_SECRET &&
      await verifyRazorpayHmac(linkPayload, signature, c.env.RAZORPAY_KEY_SECRET),
  );
  const verifiedStatus = linkSignatureValid ? status : 'failed';
  if (linkId && linkSignatureValid && c.env.SUPABASE_URL && c.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const supabaseAdmin = initSupabaseAdmin(c.env);
      await supabaseAdmin.from('payment_links').update({ status: verifiedStatus }).eq('id', linkId);
      if (paymentId) {
        await supabaseAdmin.from('payments').upsert(
          {
            id: paymentId,
            payment_id: paymentId,
            order_id: linkId,
            amount: 0,
            currency: 'INR',
            status: verifiedStatus,
            client_name: 'Zuup Payment Link',
            created_at: new Date().toISOString(),
          },
          { onConflict: 'id' },
        );
      }
    } catch {
      // Optional table guard
    }
  }
  if (linkId && c.env.ZUUP_OAUTH) {
    try {
      const raw = await c.env.ZUUP_OAUTH.get('recent_payment_links');
      if (raw) {
        const list = JSON.parse(raw) as Array<Record<string, unknown>>;
        const next = list.map((item) => (item.id === linkId ? { ...item, status: verifiedStatus } : item));
        await c.env.ZUUP_OAUTH.put('recent_payment_links', JSON.stringify(next));
      }
    } catch {
      // Ignore KV update error
    }
  }
  const safeStatus = linkSignatureValid
    ? verifiedStatus === 'paid' ? 'Payment Verified' : `Payment Status: ${verifiedStatus}`
    : 'Payment Callback Could Not Be Verified';
  return c.html(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeStatus} — Zuup</title>
<style>body{margin:0;background:#050505;color:#fff;font-family:Inter,system-ui,sans-serif;min-height:100dvh;display:grid;place-items:center;padding:24px}.card{max-width:440px;width:100%;background:#0d0d10;border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:28px;text-align:center}.badge{display:inline-block;padding:4px 10px;border-radius:6px;background:rgba(255,61,127,.14);color:#FF3D7F;font-size:12px;font-weight:600;margin-bottom:12px}a{display:inline-block;margin-top:18px;padding:10px 18px;background:#FF3D7F;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px}</style>
</head>
<body><div class="card"><span class="badge">Zuup Payments</span><h1 style="margin:0 0 8px;font-size:22px">${safeStatus}</h1><p style="margin:0;color:#a1a1aa;font-size:14px">${paymentId ? `Payment ID: ${paymentId.replace(/</g, '&lt;')}` : 'Transaction recorded.'}</p><a href="https://zuup.dev">Return to Zuup</a></div></body>
  </html>`, linkSignatureValid ? 200 : 400);
});

paymentsRoutes.post('/api/payments/verify-redirect', async (c) => {
  const body = await c.req.parseBody();
  const session_id = c.req.query('session_id');
  const razorpay_order_id = String(body.razorpay_order_id || '');
  const razorpay_payment_id = String(body.razorpay_payment_id || '');
  const razorpay_signature = String(body.razorpay_signature || '');
  const rawError = body.error;
  const error_code =
    typeof rawError === 'object' && rawError !== null && 'code' in rawError
      ? (rawError as Record<string, unknown>).code
      : body['error[code]'];

  if (!session_id) return c.html('<h1>Invalid Session ID</h1>', 400);
  if (!c.env.ZUUP_OAUTH) return c.html('<h1>KV store missing</h1>', 500);

  const sessionDataStr = await c.env.ZUUP_OAUTH.get(`paysession_${session_id}`);
  if (!sessionDataStr) return c.html('<h1>Session expired or not found</h1>', 404);
  const session = JSON.parse(sessionDataStr) as PaymentSession;
  const safeBack = safeRedirectUrl(session.redirect_url, 'https://zuup.dev');

  let status = 'failed';
  if (!error_code && razorpay_order_id === session.orderId && razorpay_signature) {
    const isValid = await verifyRazorpaySignature(
      session.orderId,
      razorpay_payment_id,
      razorpay_signature,
      c.env.RAZORPAY_KEY_SECRET,
    );
    if (isValid) {
      status = 'success';
      await fulfillPaymentSession(c.env, session_id, session, razorpay_payment_id, razorpay_order_id);
    }
  }

  const finalUrl = new URL(safeBack);
  finalUrl.searchParams.set('payment_session', session_id);
  finalUrl.searchParams.set('status', status);

  return c.html(`<!DOCTYPE html>
<html lang="en"><body>
  <script>
    const url = ${JSON.stringify(finalUrl.toString())};
    const origin = new URL(${JSON.stringify(safeBack)}).origin;
    try {
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage({ type: 'ZUUP_PAYMENT', status: ${JSON.stringify(status)}, url }, origin);
        window.close();
      }
    } catch {}
    window.location.href = url;
  </script>
  <p>Completing payment redirect...</p>
</body></html>`);
});

paymentsRoutes.post('/api/payments/verify-session', async (c) => {
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'KV store missing' }, 500);
  const { session_id, razorpay_order_id, razorpay_payment_id, razorpay_signature } = (await c.req.json()) as {
    session_id?: string;
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  };

  if (!session_id || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return c.json({ error: 'Missing payment signature details' }, 400);
  }

  const sessionDataStr = await c.env.ZUUP_OAUTH.get(`paysession_${session_id}`);
  if (!sessionDataStr) return c.json({ error: 'Session expired or not found' }, 404);
  const session = JSON.parse(sessionDataStr) as PaymentSession;

  if (razorpay_order_id !== session.orderId) {
    return c.json({ error: 'Payment order does not match this session' }, 400);
  }

  const isValid = await verifyRazorpaySignature(
    session.orderId,
    razorpay_payment_id,
    razorpay_signature,
    c.env.RAZORPAY_KEY_SECRET,
  );
  if (!isValid) return c.json({ error: 'Invalid payment signature' }, 400);

  await fulfillPaymentSession(c.env, session_id, session, razorpay_payment_id, razorpay_order_id);

  const safeBack = safeRedirectUrl(session.redirect_url, 'https://zuup.dev');
  const finalUrl = new URL(safeBack);
  finalUrl.searchParams.set('payment_session', session_id);
  finalUrl.searchParams.set('status', 'success');

  return c.json({ success: true, redirect_url: finalUrl.toString() });
});

paymentsRoutes.get('/api/payments/session/:id', async (c) => {
  const apikey = c.req.header('apikey') || '';
  if (!c.env.GATEWAY_SECRET || !constantTimeEqual(apikey, c.env.GATEWAY_SECRET)) {
    return c.json({ error: 'Unauthorized: Invalid Gateway Secret' }, 401);
  }
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'KV store missing' }, 500);

  const sessionDataStr = await c.env.ZUUP_OAUTH.get(`paysession_${c.req.param('id')}`);
  if (!sessionDataStr) return c.json({ error: 'Session not found' }, 404);
  return c.json(JSON.parse(sessionDataStr));
});

// ---------------------------------------------------------------------------
// Razorpay webhook — independent source of truth for the payments DB
// ---------------------------------------------------------------------------

async function verifyRazorpayWebhookSignature(body: string, secret: string, signature: string): Promise<boolean> {
  if (!secret || !signature) return false;
  try {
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
  } catch {
    return false;
  }
}

function extractPaymentFromRazorpayWebhook(raw: unknown): {
  payment_id?: string;
  order_id?: string;
  status?: string;
  amount?: number;
  currency?: string;
  reason?: string;
  event?: string;
  event_id?: string;
  customer_email?: string;
  customer_name?: string;
  customer_phone?: string;
  client_name?: string;
  metadata?: Record<string, unknown>;
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const eventName = String(r.event || '');
  const payload = (r.payload || {}) as Record<string, unknown>;
  const payment = (((payload.payment || {}) as Record<string, unknown>)?.entity
    ? ((payload.payment as Record<string, unknown>).entity as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const order = (((payload.order || {}) as Record<string, unknown>)?.entity
    ? ((payload.order as Record<string, unknown>).entity as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const notes = ((payment.notes || order.notes || {}) as Record<string, unknown>) || {};
  const customer = (payment.customer || {}) as Record<string, unknown> | undefined;
  const statusMap: Record<string, string> = {
    payment_captured: 'paid',
    payment_failed: 'failed',
    order_paid: 'paid',
  };
  return {
    payment_id: String(payment.id || ''),
    order_id: String(payment.order_id || order.id || ''),
    status: statusMap[eventName] || String(r.status || 'created'),
    amount: Number(payment.amount || order.amount || 0),
    currency: String(payment.currency || order.currency || 'INR'),
    reason: String(notes.reason || '').trim() || undefined,
    event: String(notes.event || '').trim() || undefined,
    event_id: String(notes.event_id || '').trim() || undefined,
    customer_email: customer?.email ? String(customer.email) : undefined,
    customer_name: customer?.name ? String(customer.name) : undefined,
    customer_phone: customer?.contact ? String(customer.contact) : undefined,
    client_name: String(notes.client_name || 'Zuup') || undefined,
    metadata: { razorpay_event: eventName, razorpay: r },
  };
}

paymentsRoutes.post('/api/payments/webhook', async (c) => {
  if (!c.env.RAZORPAY_KEY_SECRET) {
    return c.json({ error: 'Razorpay webhook secret not configured' }, 500);
  }
  const signature = c.req.header('X-Razorpay-Signature') || '';
  const rawBody = await c.req.text();
  if (!(await verifyRazorpayWebhookSignature(rawBody, c.env.RAZORPAY_KEY_SECRET, signature))) {
    return c.json({ error: 'Invalid Razorpay webhook signature' }, 401);
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return c.json({ error: 'Invalid webhook body' }, 400);
  }

  const payment = extractPaymentFromRazorpayWebhook(parsed) as any;
  if (!payment || !payment.payment_id) {
    return c.json({ error: 'Webhook payload did not contain a payment' }, 400);
  }

  // Persist to the independent payments DB
  if (c.env.SUPABASE_URL && c.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const supabaseAdmin = initSupabaseAdmin(c.env);
      await supabaseAdmin.from('payments').upsert(
        {
          id: payment.order_id || payment.payment_id,
          payment_id: payment.payment_id,
          order_id: payment.order_id || null,
          session_id: null,
          amount: Math.round(payment.amount || 0),
          currency: payment.currency || 'INR',
          status: payment.status || 'created',
          reason: payment.reason || null,
          event: payment.event || null,
          event_id: payment.event_id || null,
          customer_email: payment.customer_email || null,
          customer_name: payment.customer_name || null,
          customer_phone: payment.customer_phone || null,
          client_name: payment.client_name || 'Zuup',
          photo_url: null,
          metadata: payment.metadata || {},
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );
    } catch {
      // Non-fatal if schema isn't migrated yet
    }
  }

  if (c.env.ZUUP_OAUTH) {
    try {
      const raw = await c.env.ZUUP_OAUTH.get('recent_payments');
      const list = raw ? (JSON.parse(raw) as unknown[]) : [];
      list.unshift({
        id: payment.payment_id,
        amount: payment.amount,
        currency: payment.currency,
        status: payment.status,
        reason: payment.reason,
        event: payment.event,
        customer_email: payment.customer_email,
        client_name: payment.client_name,
        created_at: new Date().toISOString(),
        source: 'razorpay_webhook',
      });
      await c.env.ZUUP_OAUTH.put('recent_payments', JSON.stringify(list.slice(0, 100)), {
        expirationTtl: 3600 * 24 * 30,
      });
    } catch {
      // Ignore transient KV error
    }
  }

  await recordAuthLog(c, {
    action: 'razorpay_webhook',
    status: payment.status === 'paid' ? 'success' : 'failed',
    email: payment.customer_email || null,
    details: { payment_id: payment.payment_id, order_id: payment.order_id, event: String(parsed.event || '') },
  });

  return c.json({ success: true, received: payment.payment_id });
});
