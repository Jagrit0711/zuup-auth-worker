import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import type { AppEnv, Env } from '../types';
import {
  isAllowedRedirectUrl,
  recordAuthLog,
  requireStaffSection,
  resolveStaffContext,
  TABLE_IDENT_RE,
} from '../lib/security';
import {
  ALL_CONTROL_SECTIONS,
  canManageRoles,
  normalizeZuupRole,
  ROLE_DEFINITIONS,
  type ZuupRole,
} from '../lib/rbac';
import {
  createSupportTicket,
  listAllTickets,
  updateSupportTicket,
  KV_TICKETS_KEY,
  type TicketPriority,
  type TicketStatus,
} from '../lib/tickets';
import {
  getDefaultTablesMetadata,
  initSupabaseAdmin,
  queryTableRows,
} from '../lib/supabase';
import {
  fetchCloudflareTelemetry,
  fetchEcosystemStatus,
  fetchSupabaseReports,
  querySchemaTableRows,
  runExecSql,
} from '../lib/telemetry';
import { listAllOAuthClients } from '../lib/oauthClients';
import { renderAdminConsole } from '../ui/adminConsole';

export const adminRoutes = new Hono<AppEnv>();

const consoleGate = async (c: import('hono').Context<AppEnv>) => {
  const staff = await resolveStaffContext(c);
  if (!staff) {
    const loginUrl = c.req.url.includes('localhost')
      ? `/login?redirect_to=${encodeURIComponent(c.req.url)}`
      : `https://auth.zuup.dev/login?redirect_to=${encodeURIComponent(c.req.url)}`;
    return c.redirect(loginUrl);
  }
  return c.html(renderAdminConsole());
};

adminRoutes.get('/admin', consoleGate);
adminRoutes.get('/dash', consoleGate);

function razorpayAuthHeader(env: Env): string | null {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) return null;
  return 'Basic ' + btoa(`${env.RAZORPAY_KEY_ID.trim()}:${env.RAZORPAY_KEY_SECRET.trim()}`);
}

async function fetchRazorpayResult<T>(
  env: Env,
  path: string,
  init?: RequestInit,
): Promise<{ ok: boolean; data: T | null; error?: string }> {
  const auth = razorpayAuthHeader(env);
  if (!auth) return { ok: false, data: null, error: 'Razorpay API credentials not configured in Worker' };
  try {
    const res = await fetch(`https://api.razorpay.com${path}`, {
      ...init,
      headers: {
        Authorization: auth,
        ...(init?.headers || {}),
      },
    });
    const json = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
    if (!res.ok) {
      return {
        ok: false,
        data: null,
        error: json?.error?.description || `Razorpay error (${res.status})`,
      };
    }
    return { ok: true, data: json as T };
  } catch (e: unknown) {
    return { ok: false, data: null, error: e instanceof Error ? e.message : 'Razorpay network failure' };
  }
}

async function fetchRazorpayJson<T>(env: Env, path: string): Promise<T | null> {
  const res = await fetchRazorpayResult<T>(env, path);
  return res.ok ? res.data : null;
}

adminRoutes.get('/api/admin/auth-status', async (c) => {
  const staff = await resolveStaffContext(c);
  if (!staff) {
    return c.json({
      authenticated: false,
      email: '',
      name: '',
      role: 'member',
      staffTitle: 'Member',
      allowedSections: [],
      canManageRoles: false,
      roleCatalog: Object.values(ROLE_DEFINITIONS),
    });
  }
  return c.json({
    authenticated: true,
    email: staff.email || 'jagrit@zuup.dev',
    name: staff.name,
    role: staff.role,
    staffTitle: staff.staffTitle,
    allowedSections: staff.allowedSections,
    canManageRoles: staff.canManageRoles,
    roleCatalog: Object.values(ROLE_DEFINITIONS),
  });
});

adminRoutes.get('/api/admin/metrics', async (c) => {
  const gate = await requireStaffSection(c, 'overview');
  if (!gate.ok) return gate.response;
  if (!c.env.SUPABASE_URL || !c.env.SUPABASE_SERVICE_ROLE_KEY) {
    return c.json({ error: 'Supabase configuration missing' }, 500);
  }

  const startTime = Date.now();
  let dbLatency = 0;
  let dbHealthy = false;
  let totalUsers = 0;
  let kycVerifiedCount = 0;
  let passkeyCount = 0;
  const supabaseAdmin = initSupabaseAdmin(c.env);

  try {
    const { data: usersData, error } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    dbLatency = Date.now() - startTime;
    if (!error && usersData?.users) {
      dbHealthy = true;
      totalUsers = usersData.users.length;
      kycVerifiedCount = usersData.users.filter((u) => u.user_metadata?.aadhaar_verified === true).length;
    }
  } catch {
    dbLatency = Date.now() - startTime;
  }

  try {
    const { count } = await supabaseAdmin.from('user_passkeys').select('id', { count: 'exact', head: true });
    if (typeof count === 'number') passkeyCount = count;
  } catch {
    // Optional table
  }

  let totalPayments = 0;
  let totalVolume = 0;
  try {
    const { data: payData } = await supabaseAdmin.from('payments').select('amount, status');
    if (payData && payData.length > 0) {
      totalPayments = payData.length;
      totalVolume = payData.reduce((acc, p) => acc + (p.status === 'paid' || p.status === 'captured' ? Number(p.amount || 0) : 0), 0);
    }
  } catch {
    // Keep DB fallback
  }

  if (totalPayments === 0) {
    const rzpPays = await fetchRazorpayJson<{ items?: Array<{ amount?: number; status?: string }> }>(
      c.env,
      '/v1/payments?count=50',
    );
    if (rzpPays?.items?.length) {
      totalPayments = rzpPays.items.length;
      totalVolume = rzpPays.items.reduce(
        (acc, p) => acc + (p.status === 'captured' || p.status === 'authorized' ? Number(p.amount || 0) / 100 : 0),
        0,
      );
    }
  }

  let paymentLinksCount = 0;
  try {
    const { count } = await supabaseAdmin.from('payment_links').select('id', { count: 'exact', head: true });
    if (typeof count === 'number') paymentLinksCount = count;
  } catch {
    // Fallback
  }
  if (paymentLinksCount === 0) {
    const rzpLinks = await fetchRazorpayJson<{ payment_links?: unknown[]; items?: unknown[] }>(
      c.env,
      '/v1/payment_links?count=50',
    );
    paymentLinksCount = rzpLinks?.payment_links?.length || rzpLinks?.items?.length || 0;
  }

  let pendingKycLinksCount = 0;
  try {
    const { count } = await supabaseAdmin
      .from('kyc_verification_links')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending');
    if (typeof count === 'number') pendingKycLinksCount = count;
  } catch {
    // Optional table
  }

  const metricsObj = {
    operational: true,
    edgeRegion: (c.req.raw as { cf?: { colo?: string } }).cf?.colo || 'Global Edge',
    databaseLatency: `${dbLatency}ms`,
    databaseStatus: dbHealthy ? 'Connected & Healthy' : 'Degraded',
    totalUsers,
    totalPaymentsVolume: Math.round(totalVolume * 100) / 100,
    totalVolume: Math.round(totalVolume * 100) / 100,
    totalPaymentsCount: totalPayments,
    totalPayments,
    totalKycCount: kycVerifiedCount,
    kycVerifiedCount,
    passkeyCount,
    pendingKycLinksCount,
    totalLinksCount: paymentLinksCount,
    paymentLinksCount,
    uptime: '100% (Cloudflare Edge)',
  };

  return c.json({ ...metricsObj, metrics: metricsObj });
});

adminRoutes.get('/api/admin/oauth-apps', async (c) => {
  const gate = await requireStaffSection(c, 'oauth');
  if (!gate.ok) return gate.response;
  const apps = await listAllOAuthClients(c.env);
  return c.json({ apps });
});

adminRoutes.post('/api/admin/oauth-apps', async (c) => {
  const gate = await requireStaffSection(c, 'oauth');
  if (!gate.ok) return gate.response;
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'ZUUP_OAUTH KV missing' }, 500);

  const body = (await c.req.json()) as {
    app_name?: string;
    allowed_origins?: string[];
    allowed_redirect_uris?: string[];
    is_public?: boolean;
  };
  if (!body.app_name || (!Array.isArray(body.allowed_origins) && !Array.isArray(body.allowed_redirect_uris))) {
    return c.json({ error: 'app_name and allowed_origins/allowed_redirect_uris are required' }, 400);
  }

  const client_id = 'zuup_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  const client_secret = 'zsec_' + crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '').slice(0, 12);

  await c.env.ZUUP_OAUTH.put(
    `apikey_${client_id}`,
    JSON.stringify({
      client_secret,
      app_name: body.app_name,
      allowed_origins: body.allowed_origins || [],
      allowed_redirect_uris: body.allowed_redirect_uris || [],
      is_public: Boolean(body.is_public),
      created_at: new Date().toISOString(),
    }),
  );

  await recordAuthLog(c, { action: 'admin_oauth_create', status: 'success', client_id });
  return c.json({ client_id, client_secret, app_name: body.app_name }, 201);
});

adminRoutes.post('/api/admin/oauth-apps/rotate', async (c) => {
  const gate = await requireStaffSection(c, 'oauth');
  if (!gate.ok) return gate.response;
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'ZUUP_OAUTH KV missing' }, 500);

  const { client_id } = (await c.req.json()) as { client_id?: string };
  if (!client_id) return c.json({ error: 'client_id required' }, 400);

  const existingRaw = await c.env.ZUUP_OAUTH.get(`apikey_${client_id}`);
  if (!existingRaw) return c.json({ error: 'KV client not found' }, 404);

  const existing = JSON.parse(existingRaw) as Record<string, unknown>;
  const newSecret = 'zsec_' + crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  existing.client_secret = newSecret;
  existing.rotated_at = new Date().toISOString();
  await c.env.ZUUP_OAUTH.put(`apikey_${client_id}`, JSON.stringify(existing));

  await recordAuthLog(c, { action: 'admin_oauth_rotate', status: 'success', client_id });
  return c.json({ client_id, client_secret: newSecret });
});

adminRoutes.delete('/api/admin/oauth-apps/:id', async (c) => {
  const gate = await requireStaffSection(c, 'oauth');
  if (!gate.ok) return gate.response;
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'ZUUP_OAUTH KV missing' }, 500);
  const clientId = c.req.param('id');
  await c.env.ZUUP_OAUTH.delete(`apikey_${clientId}`);
  await recordAuthLog(c, { action: 'admin_oauth_delete', status: 'success', client_id: clientId });
  return c.json({ success: true });
});

// ---------------------------------------------------------------------------
// Payments, Payment Links, and Razorpay Bills / Invoices
// ---------------------------------------------------------------------------

adminRoutes.get('/api/admin/payments', async (c) => {
  const gate = await requireStaffSection(c, 'payments');
  if (!gate.ok) return gate.response;
  const supabaseAdmin = initSupabaseAdmin(c.env);
  const merged = new Map<string, Record<string, unknown>>();

  try {
    const { data } = await supabaseAdmin.from('payments').select('*').order('created_at', { ascending: false }).limit(100);
    for (const row of data || []) {
      const id = String((row as Record<string, unknown>).payment_id || (row as Record<string, unknown>).id);
      merged.set(id, row as Record<string, unknown>);
    }
  } catch {
    // Continue to Razorpay merge
  }

  const rzpPaysRes = await fetchRazorpayResult<{
    items?: Array<{
      id: string;
      order_id?: string;
      amount: number;
      currency: string;
      status: string;
      email?: string;
      contact?: string;
      method?: string;
      description?: string;
      created_at?: number;
      notes?: Record<string, unknown>;
    }>;
  }>(c.env, '/v1/payments?count=50');

  for (const p of rzpPaysRes.data?.items || []) {
    if (!merged.has(p.id)) {
      merged.set(p.id, {
        id: p.id,
        payment_id: p.id,
        order_id: p.order_id || null,
        amount: p.amount / 100,
        currency: p.currency || 'INR',
        status: p.status,
        customer_email: p.email || null,
        customer_phone: p.contact || null,
        client_name: p.description || (p.notes?.site_name as string) || p.method || 'Razorpay',
        created_at: p.created_at ? new Date(p.created_at * 1000).toISOString() : new Date().toISOString(),
      });
    }
  }

  const payments = Array.from(merged.values()).sort(
    (a, b) => new Date(String(b.created_at || 0)).getTime() - new Date(String(a.created_at || 0)).getTime(),
  );
  return c.json({ payments, razorpayError: rzpPaysRes.ok ? null : rzpPaysRes.error });
});

adminRoutes.get('/api/admin/bills', async (c) => {
  const gate = await requireStaffSection(c, 'payments');
  if (!gate.ok) return gate.response;
  const rzpInvoicesRes = await fetchRazorpayResult<{
    items?: Array<{
      id: string;
      invoice_number?: string;
      customer_details?: { name?: string; email?: string; contact?: string };
      amount: number;
      amount_paid?: number;
      amount_due?: number;
      currency: string;
      status: string;
      short_url?: string;
      description?: string;
      created_at?: number;
      expire_by?: number;
    }>;
  }>(c.env, '/v1/invoices?count=50');

  const bills = (rzpInvoicesRes.data?.items || []).map((inv) => ({
    id: inv.id,
    invoice_number: inv.invoice_number || inv.id,
    description: inv.description || 'Zuup Invoice',
    customer_name: inv.customer_details?.name || 'Customer',
    customer_email: inv.customer_details?.email || '',
    customer_phone: inv.customer_details?.contact || '',
    amount: (inv.amount || 0) / 100,
    amount_paid: (inv.amount_paid || 0) / 100,
    amount_due: (inv.amount_due || 0) / 100,
    currency: inv.currency || 'INR',
    status: inv.status,
    short_url: inv.short_url || '',
    created_at: inv.created_at ? new Date(inv.created_at * 1000).toISOString() : new Date().toISOString(),
    expire_by: inv.expire_by ? new Date(inv.expire_by * 1000).toISOString() : null,
  }));

  return c.json({ bills, razorpayError: rzpInvoicesRes.ok ? null : rzpInvoicesRes.error });
});

adminRoutes.post('/api/admin/bills/create', async (c) => {
  const gate = await requireStaffSection(c, 'payments');
  if (!gate.ok) return gate.response;
  const body = (await c.req.json()) as {
    title?: string;
    description?: string;
    amount?: number | string;
    currency?: string;
    customer_name?: string;
    customer_email?: string;
    customer_phone?: string;
    sms_notify?: boolean;
    email_notify?: boolean;
  };
  const amount = Number(body.amount);
  if (!amount || Number.isNaN(amount) || amount <= 0) {
    return c.json({ error: 'Valid positive amount is required' }, 400);
  }
  const auth = razorpayAuthHeader(c.env);
  if (!auth) return c.json({ error: 'Razorpay API credentials not configured in Worker' }, 500);

  const label = String(body.title || body.description || 'Zuup Invoice').trim();
  const payload = {
    type: 'invoice',
    description: label,
    customer: {
      name: String(body.customer_name || 'Zuup Customer').trim(),
      ...(body.customer_email ? { email: String(body.customer_email).trim() } : {}),
      ...(body.customer_phone ? { contact: String(body.customer_phone).trim() } : {}),
    },
    line_items: [
      {
        name: label,
        description: String(body.description || label),
        amount: Math.round(amount * 100),
        currency: String(body.currency || 'INR'),
        quantity: 1,
      },
    ],
    email_notify: body.email_notify !== false && Boolean(body.customer_email) ? 1 : 0,
    sms_notify: body.sms_notify !== false && Boolean(body.customer_phone) ? 1 : 0,
    currency: String(body.currency || 'INR'),
  };

  try {
    const rzpRes = await fetch('https://api.razorpay.com/v1/invoices', {
      method: 'POST',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const invData = (await rzpRes.json()) as {
      id?: string;
      short_url?: string;
      status?: string;
      error?: { description?: string };
    };
    if (!rzpRes.ok) {
      const safeStatus = rzpRes.status === 401 || rzpRes.status === 403 ? 502 : (rzpRes.status as 400);
      return c.json({ error: invData.error?.description || `Razorpay invoice failed (${rzpRes.status})` }, safeStatus);
    }

    await recordAuthLog(c, {
      action: 'admin_bill_create',
      status: 'success',
      email: body.customer_email,
      details: { invoice_id: invData.id, amount },
    });

    return c.json({ success: true, bill: invData });
  } catch (e: unknown) {
    return c.json({ error: e instanceof Error ? e.message : 'Bill creation failed' }, 500);
  }
});

adminRoutes.post('/api/admin/payments/create-link', async (c) => {
  const gate = await requireStaffSection(c, 'payments');
  if (!gate.ok) return gate.response;
  const body = (await c.req.json()) as Record<string, unknown>;
  const amount = Number(body.amount);
  if (!amount || Number.isNaN(amount) || amount <= 0) {
    return c.json({ error: 'Valid positive amount is required' }, 400);
  }

  // Idempotency: replay a previously created link for the same key so a
  // double-submit (or retry) never charges the customer twice.
  const idempotencyKey = String(body.idempotency_key || '').trim();
  if (idempotencyKey && c.env.ZUUP_OAUTH) {
    try {
      const existing = await c.env.ZUUP_OAUTH.get(`payment_link_idempotent_${idempotencyKey}`);
      if (existing) {
        return c.json({ success: true, link: JSON.parse(existing), idempotent_replay: true });
      }
    } catch {
      // Fall through and create a fresh link if KV is unavailable
    }
  }

  const authHeader = razorpayAuthHeader(c.env);
  if (!authHeader) {
    return c.json({ error: 'Razorpay API credentials not configured in Worker' }, 500);
  }

  try {
    const description = String(body.description || body.title || 'Zuup Services');
    const customerName = String(body.customer_name || body.client_name || 'Zuup Customer');
    const customerEmail = body.customer_email ? String(body.customer_email).trim() : null;
    const customerPhone = body.customer_phone ? String(body.customer_phone).trim() : null;
    const reason = String(body.reason || '').trim() || null;
    const event = String(body.event || '').trim() || null;
    const event_id = String(body.event_id || '').trim() || null;
    const redirectUrl = String(body.redirect_url || 'https://zuup.dev');

    // Create a Razorpay order for the Zuup-hosted checkout page (/pay?session=).
    // This replaces the Razorpay rzp.io short link with a Zuup-owned session URL.
    const orderRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: Math.round(amount * 100),
        currency: String(body.currency || 'INR'),
        receipt: `rcpt_${Math.floor(Date.now() / 1000)}`,
        notes: {
          reason: reason || '',
          event: event || '',
          event_id: event_id || '',
          client_name: String(body.client_name || 'Zuup'),
          description,
        },
      }),
    });

    if (!orderRes.ok) {
      const err = (await orderRes.json().catch(() => ({}))) as { error?: { description?: string } };
      const safeStatus = orderRes.status === 401 || orderRes.status === 403 ? 502 : (orderRes.status as 400);
      return c.json({ error: err.error?.description || `Razorpay order failed (${orderRes.status})` }, safeStatus);
    }

    const order = (await orderRes.json()) as { id: string; amount: number; currency: string };
    const sessionId = `plink_${crypto.randomUUID().slice(0, 12)}`;
    const sessionUrl = `${new URL(c.req.url).origin}/pay?session=${sessionId}`;

    const session = {
      orderId: order.id,
      amount: order.amount,
      currency: order.currency || String(body.currency || 'INR'),
      status: 'pending',
      redirect_url: redirectUrl,
      site_name: String(body.client_name || 'Zuup'),
      notes: { reason, event, event_id },
      reason,
      event,
      event_id,
      customer_email: customerEmail,
      customer_name: customerName,
      customer_phone: customerPhone,
      client_name: String(body.client_name || 'Zuup'),
      created_at: new Date().toISOString(),
    };

    if (c.env.ZUUP_OAUTH) {
      await c.env.ZUUP_OAUTH.put(`paysession_${sessionId}`, JSON.stringify(session), {
        expirationTtl: 3600, // 1 hour
      });
    }

    // Persist a "created" payment record in the independent payments DB
    const dbRecord = {
      id: order.id,
      payment_id: null,
      order_id: order.id,
      session_id: sessionId,
      amount,
      currency: String(body.currency || 'INR'),
      status: 'created',
      reason,
      event,
      event_id,
      customer_email: customerEmail,
      customer_name: customerName,
      customer_phone: customerPhone,
      client_name: String(body.client_name || 'Zuup'),
      photo_url: null,
      metadata: {
        title: String(body.title || description),
        client_name: String(body.client_name || 'Zuup'),
        session_url: sessionUrl,
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (c.env.SUPABASE_URL && c.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        const supabaseAdmin = initSupabaseAdmin(c.env);
        await supabaseAdmin.from('payments').insert(dbRecord);
      } catch {
        // Non-fatal if schema isn't migrated yet
      }
    }

    if (c.env.ZUUP_OAUTH) {
      try {
        const kvLinksRaw = await c.env.ZUUP_OAUTH.get('recent_payment_links');
        const kvLinks = kvLinksRaw ? (JSON.parse(kvLinksRaw) as unknown[]) : [];
        kvLinks.unshift({ ...dbRecord, title: description, url: sessionUrl });
        await c.env.ZUUP_OAUTH.put('recent_payment_links', JSON.stringify(kvLinks.slice(0, 50)));
      } catch {
        // Ignore KV error
      }
    }

    const link = {
      id: sessionId,
      url: sessionUrl,
      order_id: order.id,
      amount,
      currency: String(body.currency || 'INR'),
      status: 'created',
      reason,
      event,
      event_id,
      customer_email: customerEmail,
      customer_name: customerName,
      short_url: null,
    };

    if (idempotencyKey && c.env.ZUUP_OAUTH) {
      try {
        await c.env.ZUUP_OAUTH.put(
          `payment_link_idempotent_${idempotencyKey}`,
          JSON.stringify(link),
          { expirationTtl: 3600 * 24 * 7 },
        );
      } catch {
        // Ignore KV write failure
      }
    }

    return c.json({ success: true, link, session_url: sessionUrl }, 201);
  } catch (e: unknown) {
    return c.json({ error: e instanceof Error ? e.message : 'Payment link error' }, 500);
  }
});

adminRoutes.get('/api/admin/payment-links', async (c) => {
  const gate = await requireStaffSection(c, 'payments');
  if (!gate.ok) return gate.response;
  const supabaseAdmin = initSupabaseAdmin(c.env);
  const merged = new Map<string, Record<string, unknown>>();

  try {
    const { data } = await supabaseAdmin.from('payment_links').select('*').order('created_at', { ascending: false }).limit(100);
    for (const row of data || []) {
      const r = row as Record<string, unknown>;
      merged.set(String(r.id), r);
    }
  } catch {
    // Fallback
  }

  // Also surface Zuup-hosted session links stored in the payments table
  try {
    const { data: payRows } = await supabaseAdmin
      .from('payments')
      .select('*')
      .not('session_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(100);
    for (const row of payRows || []) {
      const r = row as Record<string, unknown>;
      const meta = (r.metadata || {}) as Record<string, unknown>;
      merged.set(String(r.session_id || r.id), {
        id: String(r.session_id || r.id),
        url: String(meta.session_url || ''),
        order_id: r.order_id || null,
        amount: Number(r.amount || 0),
        currency: r.currency || 'INR',
        status: r.status || 'created',
        reason: r.reason || null,
        event: r.event || null,
        event_id: r.event_id || null,
        customer_email: r.customer_email || null,
        customer_name: r.customer_name || null,
        short_url: null,
        title: meta.title || r.description || 'Zuup Payment',
        created_at: r.created_at || new Date().toISOString(),
      });
    }
  } catch {
    // payments table may not be migrated yet
  }

  // Keep newly-created Zuup-hosted links visible even when the optional
  // payments table is unavailable or its insert is delayed. The KV record is
  // written in the same request that returns the link to the admin console.
  if (c.env.ZUUP_OAUTH) {
    try {
      const raw = await c.env.ZUUP_OAUTH.get('recent_payment_links');
      const recent = raw ? (JSON.parse(raw) as Array<Record<string, unknown>>) : [];
      for (const row of recent) {
        const meta = (row.metadata || {}) as Record<string, unknown>;
        const sessionId = String(row.session_id || meta.session_id || '').trim();
        const sessionUrl = String(row.url || meta.session_url || '').trim();
        if (!sessionId || !sessionUrl) continue;
        merged.set(sessionId, {
          id: sessionId,
          url: sessionUrl,
          order_id: row.order_id || null,
          amount: Number(row.amount || 0),
          currency: row.currency || 'INR',
          status: row.status || 'created',
          reason: row.reason || null,
          event: row.event || null,
          event_id: row.event_id || null,
          customer_email: row.customer_email || null,
          customer_name: row.customer_name || null,
          short_url: null,
          title: row.title || meta.title || 'Zuup Payment',
          created_at: row.created_at || new Date().toISOString(),
        });
      }
    } catch {
      // Ignore an unavailable or malformed optional KV record.
    }
  }

  const rzpLinksRes = await fetchRazorpayResult<{
    payment_links?: Array<{
      id: string;
      amount: number;
      currency: string;
      description?: string;
      short_url?: string;
      status: string;
      created_at?: number;
      customer?: { name?: string; email?: string; contact?: string };
    }>;
  }>(c.env, '/v1/payment_links?count=50');

  for (const pl of rzpLinksRes.data?.payment_links || []) {
    merged.set(pl.id, {
      ...(merged.get(pl.id) || {}),
      id: pl.id,
      amount: (pl.amount || 0) / 100,
      currency: pl.currency || 'INR',
      description: pl.description || 'Razorpay Link',
      title: pl.description || 'Razorpay Link',
      short_url: pl.short_url || null,
      status: pl.status,
      customer_name: pl.customer?.name || null,
      customer_email: pl.customer?.email || null,
      created_at: pl.created_at ? new Date(pl.created_at * 1000).toISOString() : new Date().toISOString(),
    });
  }

  const links = Array.from(merged.values()).sort(
    (a, b) => new Date(String(b.created_at || 0)).getTime() - new Date(String(a.created_at || 0)).getTime(),
  );
  return c.json({ links, razorpayError: rzpLinksRes.ok ? null : rzpLinksRes.error });
});

adminRoutes.post('/api/admin/payment-links/:id/cancel', async (c) => {
  const gate = await requireStaffSection(c, 'payments');
  if (!gate.ok) return gate.response;
  const id = c.req.param('id');
  const res = await fetchRazorpayResult<Record<string, unknown>>(c.env, `/v1/payment_links/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
  });
  if (!res.ok) return c.json({ error: res.error || 'Cancel failed' }, 502);
  try {
    const supabaseAdmin = initSupabaseAdmin(c.env);
    await supabaseAdmin.from('payment_links').update({ status: 'cancelled' }).eq('id', id);
  } catch {
    // Optional table guard
  }
  return c.json({ success: true, link: res.data });
});

// ---------------------------------------------------------------------------
// Independent Payment DB — manual CRUD for the control panel & event sites
// ---------------------------------------------------------------------------

adminRoutes.get('/api/admin/payments/:id', async (c) => {
  const gate = await requireStaffSection(c, 'payments');
  if (!gate.ok) return gate.response;
  const id = c.req.param('id');
  const supabaseAdmin = initSupabaseAdmin(c.env);
  const { data, error } = await supabaseAdmin.from('payments').select('*').eq('id', id).maybeSingle();
  if (error) return c.json({ error: error.message }, 500);
  if (!data) return c.json({ error: 'Payment not found' }, 404);
  return c.json({ payment: data });
});

adminRoutes.post('/api/admin/payments', async (c) => {
  const gate = await requireStaffSection(c, 'payments');
  if (!gate.ok) return gate.response;
  const body = (await c.req.json()) as {
    amount?: number;
    currency?: string;
    reason?: string;
    event?: string;
    event_id?: string;
    customer_email?: string;
    customer_name?: string;
    customer_phone?: string;
    client_name?: string;
    status?: string;
    metadata?: Record<string, unknown>;
  };
  const amount = Number(body.amount);
  if (!amount || Number.isNaN(amount) || amount <= 0) {
    return c.json({ error: 'Valid positive amount is required' }, 400);
  }
  const id = `plink_${crypto.randomUUID().slice(0, 12)}`;
  const record = {
    id,
    payment_id: id,
    order_id: null,
    session_id: null,
    amount,
    currency: body.currency || 'INR',
    status: body.status || 'created',
    reason: body.reason || null,
    event: body.event || null,
    event_id: body.event_id || null,
    customer_email: body.customer_email || null,
    customer_name: body.customer_name || null,
    customer_phone: body.customer_phone || null,
    client_name: body.client_name || 'Zuup',
    photo_url: null,
    metadata: body.metadata || {},
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  if (c.env.SUPABASE_URL && c.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const supabaseAdmin = initSupabaseAdmin(c.env);
      await supabaseAdmin.from('payments').insert(record);
    } catch (e: unknown) {
      return c.json({ error: e instanceof Error ? e.message : 'Failed to record payment' }, 500);
    }
  }
  if (c.env.ZUUP_OAUTH) {
    try {
      const raw = await c.env.ZUUP_OAUTH.get('recent_payments');
      const list = raw ? (JSON.parse(raw) as unknown[]) : [];
      list.unshift({ ...record, source: 'manual' });
      await c.env.ZUUP_OAUTH.put('recent_payments', JSON.stringify(list.slice(0, 100)), {
        expirationTtl: 3600 * 24 * 30,
      });
    } catch {
      // Ignore transient KV error
    }
  }
  return c.json({ success: true, payment: record }, 201);
});

adminRoutes.patch('/api/admin/payments/:id', async (c) => {
  const gate = await requireStaffSection(c, 'payments');
  if (!gate.ok) return gate.response;
  const id = c.req.param('id');
  const body = (await c.req.json()) as {
    status?: string;
    reason?: string;
    event?: string;
    event_id?: string;
    customer_email?: string;
    customer_name?: string;
    metadata?: Record<string, unknown>;
  };
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.status !== undefined) patch.status = body.status;
  if (body.reason !== undefined) patch.reason = body.reason;
  if (body.event !== undefined) patch.event = body.event;
  if (body.event_id !== undefined) patch.event_id = body.event_id;
  if (body.customer_email !== undefined) patch.customer_email = body.customer_email;
  if (body.customer_name !== undefined) patch.customer_name = body.customer_name;
  if (body.metadata !== undefined) patch.metadata = body.metadata;
  if (c.env.SUPABASE_URL && c.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const supabaseAdmin = initSupabaseAdmin(c.env);
      const { data, error } = await supabaseAdmin.from('payments').update(patch).eq('id', id).select().maybeSingle();
      if (error) return c.json({ error: error.message }, 500);
      if (!data) return c.json({ error: 'Payment not found' }, 404);
      return c.json({ success: true, payment: data });
    } catch (e: unknown) {
      return c.json({ error: e instanceof Error ? e.message : 'Failed to update payment' }, 500);
    }
  }
  return c.json({ error: 'Supabase not configured' }, 500);
});

// ---------------------------------------------------------------------------
// Developer docs / callback spec for Zuup Payments (new sites plug in here)
// ---------------------------------------------------------------------------

adminRoutes.get('/api/docs/payments', async (c) => {
  const base = new URL(c.req.url).origin.replace(/^https:\/\/[^/]+\./, 'https://auth.');
  return c.json({
    name: 'Zuup Payments',
    version: '1.0',
    base_url: base,
    description:
      'Independent payment database shared across the Zuup ecosystem (dash, code, validate, event sites, ...). Any Zuup site can create, list, and reconcile payments through auth.zuup.dev.',
    endpoints: {
      'POST /api/admin/payments': 'Create a manual payment record (amount, reason, event, event_id, customer). Staff only.',
      'GET /api/admin/payments': 'List recent payments (merged Supabase + Razorpay). Staff only.',
      'GET /api/admin/payments/:id': 'Get a single payment record. Staff only.',
      'PATCH /api/admin/payments/:id': 'Update status/reason/event of a payment. Staff only.',
      'POST /api/payments/create-session': 'Create a Razorpay checkout session + pay page. Gateway secret required.',
      'POST /api/payments/webhook': 'Razorpay webhook (X-Razorpay-Signature). Writes to the independent payments DB.',
      'GET /api/payments/verify-redirect': 'Razorpay payment-link callback (GET).',
      'POST /api/payments/verify-redirect': 'Razorpay session callback (POST).',
    },
    webhook: {
      url: `${base}/api/payments/webhook`,
      header: 'X-Razorpay-Signature',
      secret: 'RAZORPAY_KEY_SECRET (Worker secret)',
      events: ['payment.captured', 'payment.failed', 'order.paid'],
      note: 'Configure this URL in the Razorpay dashboard → Webhooks. Add RAZORPAY_KEY_SECRET to auth worker secrets.',
    },
    callback: {
      success: `${base}/api/payments/verify-redirect?razorpay_payment_link_id=<id>&razorpay_payment_id=<id>&razorpay_payment_link_status=paid`,
      note: 'Razorpay payment_links callback_url. Status is synced back to the payments DB.',
    },
    payload_fields: {
      amount: 'number (minor units, e.g. paise) or use /api/admin/payments with major units',
      currency: 'INR | USD | ...',
      reason: 'free-text reason shown on the control panel (e.g. "Conference pass")',
      event: 'event identifier for grouping (e.g. "zuupcon-2027")',
      event_id: 'external event id from your event website',
      customer_email_name_phone: 'customer details',
      client_name: 'display name for the payment line item',
    },
    integration_steps: [
      '1. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in the auth Worker secrets.',
      '2. Apply schema_dash_admin.sql in Supabase (payments + user_photos tables).',
      '3. Register https://auth.zuup.dev/api/payments/webhook as a Razorpay webhook.',
      '4. Call POST /api/admin/payments to seed manual records, or POST /api/payments/create-session for checkout.',
      '5. Display payments on your event site via GET /api/admin/payments (staff) or embed photo/payment UI via GET /api/photo/:userId.',
    ],
    auth: {
      staff_header: 'x-admin-secret or apikey (Worker ADMIN_SECRET / GATEWAY_SECRET)',
      note: 'Admin endpoints require a staff session or a configured gateway secret.',
    },
  });
});

// ---------------------------------------------------------------------------
// One-Time MeriPehchaan KYC Verification Links
// ---------------------------------------------------------------------------

adminRoutes.get('/api/admin/kyc/links', async (c) => {
  const gate = await requireStaffSection(c, 'kyc');
  if (!gate.ok) return gate.response;
  const supabaseAdmin = initSupabaseAdmin(c.env);
  try {
    const { data, error } = await supabaseAdmin
      .from('kyc_verification_links')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) return c.json({ error: error.message }, 500);
    return c.json({ links: data || [] });
  } catch (e: unknown) {
    return c.json({ error: e instanceof Error ? e.message : 'Failed to list KYC links' }, 500);
  }
});

adminRoutes.post('/api/admin/kyc/create-link', async (c) => {
  const gate = await requireStaffSection(c, 'kyc');
  if (!gate.ok) return gate.response;
  const body = (await c.req.json()) as {
    recipient_name?: string;
    recipient_email?: string;
    client_name?: string;
    redirect_uri?: string;
    expires_in_hours?: number;
  };

  const session_id = `kyc1_${crypto.randomUUID().replace(/-/g, '')}`;
  const client_name = (body.client_name || 'Zuup Verification').trim();
  const redirect_uri =
    body.redirect_uri && isAllowedRedirectUrl(body.redirect_uri)
      ? body.redirect_uri
      : 'https://auth.zuup.dev/join';
  const hours = Math.min(Math.max(Number(body.expires_in_hours) || 168, 1), 720);
  const expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();

  const supabaseAdmin = initSupabaseAdmin(c.env);
  const row = {
    session_id,
    recipient_name: body.recipient_name?.trim() || null,
    recipient_email: body.recipient_email?.trim() || null,
    client_name,
    redirect_uri,
    status: 'pending',
    created_by: 'jagrit@zuup.dev',
    expires_at: expiresAt,
  };

  const { data, error } = await supabaseAdmin.from('kyc_verification_links').insert(row).select('*').single();
  if (error) return c.json({ error: error.message }, 500);

  if (c.env.ZUUP_OAUTH) {
    await c.env.ZUUP_OAUTH.put(
      `kyc_checkout_${session_id}`,
      JSON.stringify({
        redirect_uri,
        client_name,
        one_time_link_id: data?.id,
        recipient_name: row.recipient_name,
        recipient_email: row.recipient_email,
        created_at: Date.now(),
      }),
      { expirationTtl: hours * 3600 },
    );
  }

  await recordAuthLog(c, {
    action: 'admin_kyc_link_create',
    status: 'success',
    email: row.recipient_email || undefined,
    client_id: client_name,
    details: { session_id },
  });

  return c.json({
    success: true,
    link: data,
    kyc_url: `https://auth.zuup.dev/kyc?session_id=${session_id}`,
    join_url: `https://auth.zuup.dev/join?kyc_session=${session_id}`,
  });
});

adminRoutes.delete('/api/admin/kyc/links/:id', async (c) => {
  const gate = await requireStaffSection(c, 'kyc');
  if (!gate.ok) return gate.response;
  const id = c.req.param('id');
  const supabaseAdmin = initSupabaseAdmin(c.env);
  const { data: existing } = await supabaseAdmin
    .from('kyc_verification_links')
    .select('session_id')
    .eq('id', id)
    .maybeSingle();

  const { error } = await supabaseAdmin.from('kyc_verification_links').delete().eq('id', id);
  if (error) return c.json({ error: error.message }, 400);

  if (existing?.session_id && c.env.ZUUP_OAUTH) {
    await c.env.ZUUP_OAUTH.delete(`kyc_checkout_${existing.session_id}`);
  }
  return c.json({ success: true });
});

// ---------------------------------------------------------------------------
// Users, Roles, Passkeys & Password Resets
// ---------------------------------------------------------------------------

adminRoutes.get('/api/admin/users', async (c) => {
  const gate = await requireStaffSection(c, 'users');
  if (!gate.ok) return gate.response;
  if (!c.env.SUPABASE_URL || !c.env.SUPABASE_SERVICE_ROLE_KEY) return c.json({ error: 'DB missing' }, 500);
  try {
    const supabaseAdmin = initSupabaseAdmin(c.env);
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    if (error) throw error;

    const passkeyCounts = new Map<string, number>();
    try {
      const { data: pks } = await supabaseAdmin.from('user_passkeys').select('user_id');
      for (const pk of pks || []) {
        const uid = String((pk as { user_id: string }).user_id);
        passkeyCounts.set(uid, (passkeyCounts.get(uid) || 0) + 1);
      }
    } catch {
      // Optional table
    }

    const sorted = (data?.users || [])
      .map((u) => {
        const isOwner = (u.email || '').trim().toLowerCase() === 'jagrit@zuup.dev';
        const effectiveRole: ZuupRole = isOwner ? 'owner' : normalizeZuupRole(u.app_metadata?.role);
        return {
          ...u,
          effective_role: effectiveRole,
          staff_title: typeof u.app_metadata?.staff_title === 'string' ? u.app_metadata.staff_title : '',
          custom_permissions: Array.isArray(u.app_metadata?.permissions) ? u.app_metadata.permissions : [],
          passkey_count: passkeyCounts.get(u.id) || 0,
        };
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return c.json({ users: sorted, roleCatalog: Object.values(ROLE_DEFINITIONS) });
  } catch (e: unknown) {
    return c.json({ error: e instanceof Error ? e.message : 'Failed to list users' }, 500);
  }
});

adminRoutes.post('/api/admin/users/create', async (c) => {
  const gate = await requireStaffSection(c, 'users');
  if (!gate.ok) return gate.response;
  if (!gate.staff.canManageRoles) {
    return c.json({ error: 'Only Owner or Admin can create user accounts directly' }, 403);
  }
  const { email, password, name, full_name, phone, role, staff_title } = (await c.req.json()) as Record<string, string | undefined>;
  const displayName = full_name || name;
  if (!email || !password) return c.json({ error: 'Email and password are required' }, 400);

  const requestedRole = normalizeZuupRole(role);
  if ((requestedRole === 'owner' || requestedRole === 'superadmin') && gate.staff.role !== 'owner') {
    return c.json({ error: 'Only Owner can assign Owner or Super Admin roles' }, 403);
  }

  try {
    const supabaseAdmin = initSupabaseAdmin(c.env);
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      phone: phone || undefined,
      app_metadata: {
        role: requestedRole === 'member' ? null : requestedRole,
        ...(staff_title ? { staff_title: staff_title.trim() } : {}),
      },
      user_metadata: { name: displayName, full_name: displayName },
    });
    if (error) throw error;
    await recordAuthLog(c, {
      action: 'admin_user_create',
      status: 'success',
      email,
      user_id: data.user?.id,
      details: { role: requestedRole, by: gate.staff.email },
    });
    return c.json({ success: true, user: data.user });
  } catch (e: unknown) {
    return c.json({ error: e instanceof Error ? e.message : 'Failed to create user' }, 400);
  }
});

adminRoutes.post('/api/admin/users/role', async (c) => {
  const gate = await requireStaffSection(c, 'users');
  if (!gate.ok) return gate.response;
  if (!gate.staff.canManageRoles) {
    return c.json({ error: 'Forbidden: only Owner, Super Admin, or Admin can assign roles' }, 403);
  }
  const { user_id, role, staff_title, permissions } = (await c.req.json()) as {
    user_id?: string;
    role?: string | null;
    staff_title?: string | null;
    permissions?: string[] | null;
  };
  if (!user_id) return c.json({ error: 'user_id is required' }, 400);

  const normalizedRole = normalizeZuupRole(role);
  if ((normalizedRole === 'owner' || normalizedRole === 'superadmin') && gate.staff.role !== 'owner') {
    return c.json({ error: 'Only Owner can grant Owner or Super Admin role' }, 403);
  }

  const sanitizedPerms = Array.isArray(permissions)
    ? permissions.filter((p): p is string => (ALL_CONTROL_SECTIONS as readonly string[]).includes(p))
    : [];

  try {
    const supabaseAdmin = initSupabaseAdmin(c.env);
    const { data: existingUser } = await supabaseAdmin.auth.admin.getUserById(user_id);
    const prevMeta = (existingUser?.user?.app_metadata || {}) as Record<string, unknown>;
    const nextMeta = {
      ...prevMeta,
      role: normalizedRole === 'member' ? null : normalizedRole,
      staff_title: staff_title && staff_title.trim() ? staff_title.trim() : null,
      permissions: sanitizedPerms.length > 0 ? sanitizedPerms : null,
    };

    const { data, error } = await supabaseAdmin.auth.admin.updateUserById(user_id, {
      app_metadata: nextMeta,
    });
    if (error) throw error;
    await recordAuthLog(c, {
      action: 'admin_role_change',
      status: 'success',
      user_id,
      email: existingUser?.user?.email || undefined,
      details: { role: normalizedRole, staff_title: staff_title || null, permissions: sanitizedPerms, by: gate.staff.email },
    });
    return c.json({ success: true, user: data.user });
  } catch (e: unknown) {
    return c.json({ error: e instanceof Error ? e.message : 'Role update failed' }, 400);
  }
});

adminRoutes.post('/api/admin/users/update-password', async (c) => {
  const gate = await requireStaffSection(c, 'users');
  if (!gate.ok) return gate.response;
  const { userId, user_id, password, send_email, email } = (await c.req.json()) as {
    userId?: string;
    user_id?: string;
    password?: string;
    send_email?: boolean;
    email?: string;
  };
  const targetUserId = userId || user_id;
  if (!targetUserId && !email) return c.json({ error: 'User ID or email required' }, 400);

  try {
    const supabaseAdmin = initSupabaseAdmin(c.env);
    if (send_email && email) {
      const { error } = await supabaseAdmin.auth.resetPasswordForEmail(email, { redirectTo: 'https://auth.zuup.dev/update-password' });
      if (error) throw error;
      return c.json({ success: true, message: 'Password reset email dispatched' });
    }
    if (password && targetUserId) {
      const { data, error } = await supabaseAdmin.auth.admin.updateUserById(targetUserId, { password });
      if (error) throw error;
      await recordAuthLog(c, { action: 'admin_password_reset', status: 'success', user_id: targetUserId });
      return c.json({ success: true, user: data.user });
    }
    return c.json({ error: 'Provide password or send_email' }, 400);
  } catch (e: unknown) {
    return c.json({ error: e instanceof Error ? e.message : 'Update password failed' }, 400);
  }
});

adminRoutes.delete('/api/admin/users/:id', async (c) => {
  const gate = await requireStaffSection(c, 'users');
  if (!gate.ok) return gate.response;
  if (!canManageRoles(gate.staff.role)) {
    return c.json({ error: 'Only Owner or Admin can delete users' }, 403);
  }
  const userId = c.req.param('id');
  try {
    const supabaseAdmin = initSupabaseAdmin(c.env);
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) throw error;
    await recordAuthLog(c, { action: 'admin_user_delete', status: 'success', user_id: userId });
    return c.json({ success: true });
  } catch (e: unknown) {
    return c.json({ error: e instanceof Error ? e.message : 'Delete failed' }, 400);
  }
});

// ---------------------------------------------------------------------------
// Database Explorer, SQL Runner, Logs, KYC Directory & Infrastructure
// ---------------------------------------------------------------------------

adminRoutes.get('/api/admin/tables', async (c) => {
  const gate = await requireStaffSection(c, 'tables');
  if (!gate.ok) return gate.response;
  if (!c.env.SUPABASE_URL || !c.env.SUPABASE_SERVICE_ROLE_KEY) return c.json({ error: 'Supabase missing' }, 500);

  const statsPromise = runExecSql<{
    schemaname: string;
    relname: string;
    n_live_tup: number;
    n_dead_tup: number;
    total_bytes: number;
  }>(
    c.env,
    `SELECT schemaname, relname, n_live_tup, n_dead_tup, pg_total_relation_size(relid) AS total_bytes FROM pg_stat_user_tables ORDER BY schemaname, total_bytes DESC`,
  );

  const openApiPromise = fetch(new URL('/rest/v1/', c.env.SUPABASE_URL).toString(), {
    headers: {
      apikey: c.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${c.env.SUPABASE_SERVICE_ROLE_KEY}`,
    },
  })
    .then(async (res) => (res.ok ? ((await res.json()) as { definitions?: Record<string, { description?: string; required?: string[]; properties?: Record<string, { type?: string; format?: string; description?: string }> }> }) : null))
    .catch(() => null);

  const [statsRes, schema] = await Promise.all([statsPromise, openApiPromise]);
  const statMap = new Map<string, { rows: number; dead: number; bytes: number }>();
  for (const s of statsRes.rows) {
    statMap.set(`${s.schemaname}.${s.relname}`, {
      rows: Number(s.n_live_tup || 0),
      dead: Number(s.n_dead_tup || 0),
      bytes: Number(s.total_bytes || 0),
    });
  }

  const tables: Array<{
    schema: string;
    name: string;
    fullName: string;
    writable: boolean;
    description: string;
    rowCount: number;
    deadTuples: number;
    sizeBytes: number;
    columnCount: number;
    columns: Array<{ name: string; type: string; description?: string; required?: boolean }>;
  }> = [];

  const definitions = schema?.definitions || {};
  for (const [name, def] of Object.entries(definitions)) {
    if (name.startsWith('rpc/')) continue;
    const cols = Object.entries(def.properties || {}).map(([colName, meta]) => ({
      name: colName,
      type: meta.type || meta.format || 'text',
      description: meta.description || '',
      required: (def.required || []).includes(colName),
    }));
    const stat = statMap.get(`public.${name}`);
    tables.push({
      schema: 'public',
      name,
      fullName: `public.${name}`,
      writable: true,
      description: def.description || '',
      rowCount: stat?.rows ?? 0,
      deadTuples: stat?.dead ?? 0,
      sizeBytes: stat?.bytes ?? 0,
      columns: cols,
      columnCount: cols.length,
    });
  }

  for (const s of statsRes.rows) {
    const key = `${s.schemaname}.${s.relname}`;
    if (!tables.some((t) => t.fullName === key)) {
      tables.push({
        schema: s.schemaname,
        name: s.relname,
        fullName: key,
        writable: s.schemaname === 'public',
        description: `${s.schemaname} schema table`,
        rowCount: Number(s.n_live_tup || 0),
        deadTuples: Number(s.n_dead_tup || 0),
        sizeBytes: Number(s.total_bytes || 0),
        columns: [],
        columnCount: 0,
      });
    }
  }

  if (tables.length > 0) return c.json({ tables });
  return c.json({ tables: getDefaultTablesMetadata().map((t) => ({ ...t, schema: 'public', fullName: `public.${t.name}`, writable: true, rowCount: 0, deadTuples: 0, sizeBytes: 0 })) });
});

adminRoutes.get('/api/admin/tables/data', async (c) => {
  const gate = await requireStaffSection(c, 'tables');
  if (!gate.ok) return gate.response;
  const schema = c.req.query('schema') || 'public';
  const table = c.req.query('table') || '';
  const search = c.req.query('search') || '';
  const limit = c.req.query('limit') ? Number(c.req.query('limit')) : 50;
  const offset = c.req.query('offset') ? Number(c.req.query('offset')) : 0;
  const orderCol = c.req.query('orderCol') || '';
  const orderDir = c.req.query('orderDir') || 'desc';

  if (schema !== 'public' || search || orderCol) {
    const result = await querySchemaTableRows(c.env, { schema, table, limit, offset, search, orderCol, orderDir });
    if (!result.ok) return c.json({ error: result.error }, 400);
    return c.json(result);
  }
  return queryTableRows(c, {
    table,
    limit,
    offset,
    order: c.req.query('order') || 'created_at.desc',
  });
});

adminRoutes.post('/api/admin/tables/data', async (c) => {
  const gate = await requireStaffSection(c, 'tables');
  if (!gate.ok) return gate.response;
  const body = (await c.req.json()) as { schema?: string; table?: string; limit?: number; offset?: number; order?: string; search?: string; orderCol?: string; orderDir?: string };
  if ((body.schema && body.schema !== 'public') || body.search || body.orderCol) {
    const result = await querySchemaTableRows(c.env, {
      schema: body.schema || 'public',
      table: body.table || '',
      limit: body.limit,
      offset: body.offset,
      search: body.search,
      orderCol: body.orderCol,
      orderDir: body.orderDir,
    });
    if (!result.ok) return c.json({ error: result.error }, 400);
    return c.json(result);
  }
  return queryTableRows(c, body);
});

adminRoutes.post('/api/admin/tables/insert', async (c) => {
  const gate = await requireStaffSection(c, 'tables');
  if (!gate.ok) return gate.response;
  const body = (await c.req.json()) as { table?: string; record?: unknown; row?: unknown };
  const table = body.table;
  const record = body.record || body.row;
  if (!table || !TABLE_IDENT_RE.test(table) || !record) {
    return c.json({ error: 'Valid table and record are required' }, 400);
  }

  const res = await fetch(new URL(`/rest/v1/${table}`, c.env.SUPABASE_URL).toString(), {
    method: 'POST',
    headers: {
      apikey: c.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${c.env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify(record),
  });
  const data = await res.json();
  if (!res.ok) return c.json({ error: (data as { message?: string }).message || 'Insert failed' }, res.status as 400);
  return c.json({ success: true, data });
});

adminRoutes.post('/api/admin/tables/update', async (c) => {
  const gate = await requireStaffSection(c, 'tables');
  if (!gate.ok) return gate.response;
  const body = (await c.req.json()) as {
    table?: string;
    primaryKey?: string;
    primaryKeyValue?: unknown;
    id?: unknown;
    data?: unknown;
  };
  const table = body.table;
  const pk = body.primaryKey || 'id';
  const pkVal = body.primaryKeyValue !== undefined ? body.primaryKeyValue : body.id;
  if (!table || !TABLE_IDENT_RE.test(table) || !TABLE_IDENT_RE.test(pk) || pkVal === undefined || !body.data) {
    return c.json({ error: 'Valid table, primaryKey, and data required' }, 400);
  }

  const tableUrl = new URL(`/rest/v1/${table}`, c.env.SUPABASE_URL);
  tableUrl.searchParams.set(pk, `eq.${pkVal}`);
  const res = await fetch(tableUrl.toString(), {
    method: 'PATCH',
    headers: {
      apikey: c.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${c.env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify(body.data),
  });
  const result = await res.json();
  if (!res.ok) return c.json({ error: (result as { message?: string }).message || 'Update failed' }, res.status as 400);
  return c.json({ success: true, data: result });
});

adminRoutes.post('/api/admin/tables/delete', async (c) => {
  const gate = await requireStaffSection(c, 'tables');
  if (!gate.ok) return gate.response;
  const body = (await c.req.json()) as {
    table?: string;
    primaryKey?: string;
    primaryKeyValue?: unknown;
    id?: unknown;
  };
  const table = body.table;
  const pk = body.primaryKey || 'id';
  const pkVal = body.primaryKeyValue !== undefined ? body.primaryKeyValue : body.id;
  if (!table || !TABLE_IDENT_RE.test(table) || !TABLE_IDENT_RE.test(pk) || pkVal === undefined) {
    return c.json({ error: 'Valid table and primaryKey required' }, 400);
  }

  const tableUrl = new URL(`/rest/v1/${table}`, c.env.SUPABASE_URL);
  tableUrl.searchParams.set(pk, `eq.${pkVal}`);
  const res = await fetch(tableUrl.toString(), {
    method: 'DELETE',
    headers: {
      apikey: c.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${c.env.SUPABASE_SERVICE_ROLE_KEY}`,
    },
  });
  if (!res.ok) return c.json({ error: await res.text() }, res.status as 400);
  return c.json({ success: true });
});

adminRoutes.post('/api/admin/sql', async (c) => {
  const gate = await requireStaffSection(c, 'sql');
  if (!gate.ok) return gate.response;
  const { query } = (await c.req.json()) as { query?: string };
  if (!query || !query.trim()) return c.json({ error: 'SQL query string is required' }, 400);

  const trimmed = query.trim();
  try {
    const rpcRes = await fetch(new URL('/rest/v1/rpc/exec_sql', c.env.SUPABASE_URL).toString(), {
      method: 'POST',
      headers: {
        apikey: c.env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${c.env.SUPABASE_SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query: trimmed }),
    });
    if (rpcRes.ok) {
      const data = await rpcRes.json();
      if (data && typeof data === 'object' && !Array.isArray(data) && 'error' in (data as Record<string, unknown>)) {
        return c.json({ success: false, error: (data as { error?: string }).error, rows: [] }, 400);
      }
      const rows = Array.isArray(data) ? data : [data];
      return c.json({
        success: true,
        rows,
        columns: rows.length > 0 && typeof rows[0] === 'object' && rows[0] ? Object.keys(rows[0] as object) : ['result'],
      });
    }
  } catch {
    // Try studio endpoint next
  }

  return c.json(
    {
      success: false,
      install_needed: true,
      error: 'exec_sql RPC unavailable or failed on upstream Supabase project.',
      rows: [],
    },
    400,
  );
});

adminRoutes.get('/api/admin/logs', async (c) => {
  const gate = await requireStaffSection(c, 'logs');
  if (!gate.ok) return gate.response;
  const appFilter = c.req.query('app');
  const statusFilter = c.req.query('status');
  const limit = Math.min(Number(c.req.query('limit')) || 100, 200);

  const supabaseAdmin = initSupabaseAdmin(c.env);
  try {
    let query = supabaseAdmin.from('auth_audit_logs').select('*').order('created_at', { ascending: false }).limit(limit);
    if (appFilter) query = query.ilike('client_name', `%${appFilter}%`);
    if (statusFilter) query = query.eq('status', statusFilter);
    const { data, error } = await query;
    if (!error && data && data.length > 0) return c.json({ logs: data });
  } catch {
    // Fallback to KV
  }

  if (c.env.ZUUP_OAUTH) {
    try {
      const kvRaw = await c.env.ZUUP_OAUTH.get('auth_recent_logs');
      let logs = kvRaw ? (JSON.parse(kvRaw) as Array<Record<string, string>>) : [];
      if (appFilter) logs = logs.filter((l) => (l.client_name || '').toLowerCase().includes(appFilter.toLowerCase()));
      if (statusFilter) logs = logs.filter((l) => l.status === statusFilter);
      return c.json({ logs: logs.slice(0, limit) });
    } catch {
      return c.json({ logs: [] });
    }
  }
  return c.json({ logs: [] });
});

adminRoutes.get('/api/admin/kyc', async (c) => {
  const gate = await requireStaffSection(c, 'kyc');
  if (!gate.ok) return gate.response;
  const supabaseAdmin = initSupabaseAdmin(c.env);
  try {
    const { data, error } = await supabaseAdmin.from('kyc_verifications').select('*').order('verified_at', { ascending: false }).limit(100);
    if (!error && data && data.length > 0) return c.json({ kyc_logs: data });
  } catch {
    // Synthesize fallback
  }

  try {
    const { data: usersData } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    const kycLogs: Array<Record<string, unknown>> = [];
    for (const u of usersData?.users || []) {
      const meta = u.user_metadata || {};
      if (meta.aadhaar_verified === true || meta.aadhaar_number || meta.aadhaar_name) {
        kycLogs.push({
          id: `kyc_${u.id.slice(0, 8)}`,
          user_id: u.id,
          user_email: u.email,
          verified_name: meta.aadhaar_name || meta.full_name || meta.name || 'Verified',
          masked_aadhaar: meta.aadhaar_number ? `XXXX-XXXX-${String(meta.aadhaar_number).slice(-4)}` : 'XXXX',
          verified_at: meta.aadhaar_verified_at || u.updated_at || u.created_at,
          provider: 'meripehchaan',
        });
      }
    }
    return c.json({ kyc_logs: kycLogs });
  } catch {
    return c.json({ kyc_logs: [] });
  }
});

adminRoutes.get('/api/admin/cloudflare/telemetry', async (c) => {
  const gate = await requireStaffSection(c, 'telemetry');
  if (!gate.ok) return gate.response;
  const data = await fetchCloudflareTelemetry(c.env, {
    dataset: c.req.query('dataset') || 'cloudflare-workers',
    timeframe: c.req.query('timeframe') || '1h',
    level: c.req.query('level') || 'all',
    service: c.req.query('service') || 'all',
    search: c.req.query('search') || '',
  });
  return c.json(data);
});

adminRoutes.get('/api/admin/supabase/reports', async (c) => {
  const gate = await requireStaffSection(c, 'reports');
  if (!gate.ok) return gate.response;
  const data = await fetchSupabaseReports(c.env);
  return c.json(data);
});

adminRoutes.get('/api/admin/status', async (c) => {
  const gate = await requireStaffSection(c, 'status');
  if (!gate.ok) return gate.response;
  const data = await fetchEcosystemStatus();
  return c.json(data);
});

adminRoutes.get('/api/admin/infra', async (c) => {
  const gate = await requireStaffSection(c, 'infra');
  if (!gate.ok) return gate.response;

  const bindings = [
    { name: 'SUPABASE_URL', configured: Boolean(c.env.SUPABASE_URL) },
    { name: 'SUPABASE_ANON_KEY', configured: Boolean(c.env.SUPABASE_ANON_KEY) },
    { name: 'SUPABASE_SERVICE_ROLE_KEY', configured: Boolean(c.env.SUPABASE_SERVICE_ROLE_KEY) },
    { name: 'SUPABASE_JWT_SECRET', configured: Boolean(c.env.SUPABASE_JWT_SECRET) },
    { name: 'CLOUDFLARE_API_TOKEN', configured: Boolean(c.env.CLOUDFLARE_API_TOKEN) },
    { name: 'CLOUDFLARE_ACCOUNT_ID', configured: Boolean(c.env.CLOUDFLARE_ACCOUNT_ID) },
    { name: 'CLOUDFLARE_ZONE_ID', configured: Boolean(c.env.CLOUDFLARE_ZONE_ID) },
    { name: 'GOOGLE_CLIENT_ID', configured: Boolean(c.env.GOOGLE_CLIENT_ID) },
    { name: 'GOOGLE_CLIENT_SECRET', configured: Boolean(c.env.GOOGLE_CLIENT_SECRET) },
    { name: 'TURNSTILE_SECRET_KEY', configured: Boolean(c.env.TURNSTILE_SECRET_KEY) },
    { name: 'RAZORPAY_KEY_ID', configured: Boolean(c.env.RAZORPAY_KEY_ID) },
    { name: 'RAZORPAY_KEY_SECRET', configured: Boolean(c.env.RAZORPAY_KEY_SECRET) },
    { name: 'MERIPEHCHAAN_CLIENT_ID', configured: Boolean(c.env.MERIPEHCHAAN_CLIENT_ID) },
    { name: 'RATE_LIMITER KV', configured: Boolean(c.env.RATE_LIMITER) },
    { name: 'ZUUP_OAUTH KV', configured: Boolean(c.env.ZUUP_OAUTH) },
  ];

  const [statusData, telemetry, rzpProbe] = await Promise.all([
    fetchEcosystemStatus(),
    fetchCloudflareTelemetry(c.env, { timeframe: '24h', dataset: 'cloudflare-workers' }),
    fetchRazorpayResult<{ items?: unknown[] }>(c.env, '/v1/payments?count=1'),
  ]);

  return c.json({
    colo: (c.req.raw as { cf?: { colo?: string } }).cf?.colo || 'edge',
    bindings,
    razorpayStatus: {
      configured: Boolean(c.env.RAZORPAY_KEY_ID && c.env.RAZORPAY_KEY_SECRET),
      ok: rzpProbe.ok,
      error: rzpProbe.ok ? null : (rzpProbe.error || 'Razorpay authentication failed'),
    },
    probes: statusData.probes,
    betterStack: statusData.betterStack,
    cloudflareAnalytics: telemetry.configured ? telemetry.summary : null,
    workers: telemetry.configured ? telemetry.workers : [],
  });
});

interface ToolboxItem {
  id: string;
  title: string;
  logo: string;
  thumbnail: string;
  description: string;
  link: string;
  category: string;
  created_at: string;
}

adminRoutes.get('/api/admin/toolbox', async (c) => {
  const gate = await requireStaffSection(c, 'toolbox');
  if (!gate.ok) return gate.response;
  const raw = c.env.ZUUP_OAUTH ? await c.env.ZUUP_OAUTH.get('toolbox_items') : null;
  const items: ToolboxItem[] = raw ? JSON.parse(raw) : [];
  return c.json({ items });
});

adminRoutes.post('/api/admin/toolbox', async (c) => {
  const gate = await requireStaffSection(c, 'toolbox');
  if (!gate.ok) return gate.response;
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'KV not configured' }, 500);
  const body = (await c.req.json()) as Partial<ToolboxItem>;
  const title = String(body.title || '').trim();
  const link = String(body.link || '').trim();
  if (!title || !link) return c.json({ error: 'Title and link are required' }, 400);

  const raw = await c.env.ZUUP_OAUTH.get('toolbox_items');
  const items: ToolboxItem[] = raw ? JSON.parse(raw) : [];
  const item: ToolboxItem = {
    id: body.id ? String(body.id) : `tb_${crypto.randomUUID().slice(0, 8)}`,
    title,
    logo: String(body.logo || '').trim(),
    thumbnail: String(body.thumbnail || '').trim(),
    description: String(body.description || '').trim(),
    link,
    category: String(body.category || 'Resources').trim(),
    created_at: new Date().toISOString(),
  };

  const idx = items.findIndex((i) => i.id === item.id);
  if (idx >= 0) items[idx] = item;
  else items.unshift(item);

  await c.env.ZUUP_OAUTH.put('toolbox_items', JSON.stringify(items));
  return c.json({ success: true, item, items });
});

adminRoutes.delete('/api/admin/toolbox/:id', async (c) => {
  const gate = await requireStaffSection(c, 'toolbox');
  if (!gate.ok) return gate.response;
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'KV not configured' }, 500);
  const id = c.req.param('id');
  const raw = await c.env.ZUUP_OAUTH.get('toolbox_items');
  const items: ToolboxItem[] = raw ? JSON.parse(raw) : [];
  const filtered = items.filter((i) => i.id !== id);
  await c.env.ZUUP_OAUTH.put('toolbox_items', JSON.stringify(filtered));
  return c.json({ success: true, items: filtered });
});

// ---------------------------------------------------------------------------
// Support Tickets Queue & Triage (pairs with zuup.raiseaticket.com)
// ---------------------------------------------------------------------------

adminRoutes.get('/api/admin/support/tickets', async (c) => {
  const gate = await requireStaffSection(c, 'support');
  if (!gate.ok) return gate.response;
  const tickets = await listAllTickets(c.env);
  return c.json({ tickets });
});

adminRoutes.post('/api/admin/support/tickets', async (c) => {
  const gate = await requireStaffSection(c, 'support');
  if (!gate.ok) return gate.response;
  const body = (await c.req.json()) as {
    user_email?: string;
    user_name?: string;
    subject?: string;
    category?: string;
    priority?: string;
    body?: string;
  };
  if (!body.subject?.trim() || !body.body?.trim()) {
    return c.json({ error: 'Subject and message body are required' }, 400);
  }
  const ticket = await createSupportTicket(c.env, {
    user_id: gate.staff.userId,
    user_email: body.user_email?.trim() || gate.staff.email,
    user_name: body.user_name?.trim() || gate.staff.name,
    subject: body.subject,
    category: body.category,
    priority: body.priority,
    body: body.body,
    author_role: gate.staff.role,
  });
  return c.json({ success: true, ticket }, 201);
});

adminRoutes.post('/api/admin/support/tickets/:id', async (c) => {
  const gate = await requireStaffSection(c, 'support');
  if (!gate.ok) return gate.response;
  const id = c.req.param('id');
  const body = (await c.req.json()) as {
    status?: TicketStatus;
    priority?: TicketPriority;
    assigned_to?: string | null;
    assigned_role?: string | null;
    reply_body?: string;
    internal?: boolean;
  };
  const updated = await updateSupportTicket(c.env, id, {
    status: body.status,
    priority: body.priority,
    assigned_to: body.assigned_to,
    assigned_role: body.assigned_role,
    ...(body.reply_body && body.reply_body.trim()
      ? {
          reply: {
            author_email: gate.staff.email,
            author_name: gate.staff.name,
            author_role: gate.staff.role,
            body: body.reply_body,
            internal: Boolean(body.internal),
          },
        }
      : {}),
  });
  if (!updated) return c.json({ error: 'Ticket not found' }, 404);
  return c.json({ success: true, ticket: updated });
});

adminRoutes.get('/api/admin/support/migration-status', async (c) => {
  const gate = await requireStaffSection(c, 'support');
  if (!gate.ok) return gate.response;

  let supabaseAccessible = false;
  let supabaseError = null;
  let supabaseCount = 0;
  if (c.env.SUPABASE_URL && c.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const admin = initSupabaseAdmin(c.env);
      const { data, error, count } = await admin
        .from('support_tickets')
        .select('id', { count: 'exact', head: true });
      if (!error) {
        supabaseAccessible = true;
        supabaseCount = count ?? 0;
      } else {
        supabaseError = error.message;
      }
    } catch (e: unknown) {
      supabaseError = e instanceof Error ? e.message : 'Supabase query failed';
    }
  }

  let kvCount = 0;
  if (c.env.ZUUP_OAUTH) {
    try {
      const raw = await c.env.ZUUP_OAUTH.get(KV_TICKETS_KEY);
      if (raw) kvCount = JSON.parse(raw).length;
    } catch {
      // KV read failure; treat as zero
    }
  }

  return c.json({
    supabase: {
      accessible: supabaseAccessible,
      count: supabaseCount,
      error: supabaseError,
    },
    kv: { count: kvCount },
    storage: supabaseAccessible ? 'supabase' : 'kv-fallback',
    note:
      supabaseAccessible
        ? 'Support tickets are persisted in Postgres (support_tickets table migrated).'
        : 'Support tickets are in Cloudflare KV fallback. Apply schema_dash_admin.sql in Supabase to migrate to Postgres.',
  });
});
