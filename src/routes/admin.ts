import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import type { AppEnv } from '../types';
import {
  recordAuthLog,
  TABLE_IDENT_RE,
  verifyAdminAccess,
} from '../lib/security';
import {
  getDefaultTablesMetadata,
  initSupabaseAdmin,
  queryTableRows,
} from '../lib/supabase';
import { listAllOAuthClients } from '../lib/oauthClients';
import { renderAdminConsole } from '../ui/adminConsole';

export const adminRoutes = new Hono<AppEnv>();

const consoleGate = async (c: import('hono').Context<AppEnv>) => {
  const isAuthed = await verifyAdminAccess(c);
  if (!isAuthed) {
    const loginUrl = c.req.url.includes('localhost')
      ? `/login?redirect_to=${encodeURIComponent(c.req.url)}`
      : `https://auth.zuup.dev/login?redirect_to=${encodeURIComponent(c.req.url)}`;
    return c.redirect(loginUrl);
  }
  return c.html(renderAdminConsole());
};

adminRoutes.get('/admin', consoleGate);
adminRoutes.get('/dash', consoleGate);

adminRoutes.get('/api/admin/auth-status', async (c) => {
  const isAuthed = await verifyAdminAccess(c);
  let email = '';
  const token = getCookie(c, '__Secure-zuup_session') || c.req.header('Authorization')?.replace(/^Bearer\s+/i, '');
  if (token && c.env.SUPABASE_URL && c.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const supabaseAdmin = initSupabaseAdmin(c.env);
      const { data } = await supabaseAdmin.auth.getUser(token);
      if (data?.user?.email) email = data.user.email;
    } catch {
      // Ignore lookup error
    }
  }
  return c.json({ authenticated: isAuthed, email: email || 'jagrit@zuup.dev' });
});

adminRoutes.get('/api/admin/metrics', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
  if (!c.env.SUPABASE_URL || !c.env.SUPABASE_SERVICE_ROLE_KEY) {
    return c.json({ error: 'Supabase configuration missing' }, 500);
  }

  const startTime = Date.now();
  let dbLatency = 0;
  let dbHealthy = false;
  let totalUsers = 0;
  let kycVerifiedCount = 0;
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

  let totalPayments = 0;
  let totalVolume = 0;
  try {
    const { data: payData } = await supabaseAdmin.from('payments').select('amount, status');
    if (payData && payData.length > 0) {
      totalPayments = payData.length;
      totalVolume = payData.reduce((acc, p) => acc + (p.status === 'paid' ? Number(p.amount || 0) : 0), 0);
    } else if (c.env.ZUUP_OAUTH) {
      const kvPayRaw = await c.env.ZUUP_OAUTH.get('recent_payments');
      if (kvPayRaw) {
        const kvPays = JSON.parse(kvPayRaw) as Array<{ status?: string; amount?: number }>;
        totalPayments = kvPays.length;
        totalVolume = kvPays.reduce((acc, p) => acc + (p.status === 'paid' ? Number(p.amount || 0) : 0), 0);
      }
    }
  } catch {
    // Keep zeroed metrics
  }

  let paymentLinksCount = 0;
  try {
    const { data: linkData } = await supabaseAdmin.from('payment_links').select('id');
    if (linkData) paymentLinksCount = linkData.length;
  } catch {
    if (c.env.ZUUP_OAUTH) {
      try {
        const kvLinks = await c.env.ZUUP_OAUTH.get('recent_payment_links');
        if (kvLinks) paymentLinksCount = (JSON.parse(kvLinks) as unknown[]).length;
      } catch {
        // Ignore KV error
      }
    }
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
    totalLinksCount: paymentLinksCount,
    paymentLinksCount,
    uptime: '100% (Cloudflare Edge)',
  };

  return c.json({ ...metricsObj, metrics: metricsObj });
});

adminRoutes.get('/api/admin/oauth-apps', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
  const apps = await listAllOAuthClients(c.env);
  return c.json({ apps });
});

adminRoutes.post('/api/admin/oauth-apps', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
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
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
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
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
  if (!c.env.ZUUP_OAUTH) return c.json({ error: 'ZUUP_OAUTH KV missing' }, 500);
  const clientId = c.req.param('id');
  await c.env.ZUUP_OAUTH.delete(`apikey_${clientId}`);
  await recordAuthLog(c, { action: 'admin_oauth_delete', status: 'success', client_id: clientId });
  return c.json({ success: true });
});

adminRoutes.get('/api/admin/payments', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
  const supabaseAdmin = initSupabaseAdmin(c.env);
  try {
    const { data, error } = await supabaseAdmin.from('payments').select('*').order('created_at', { ascending: false }).limit(100);
    if (!error && data && data.length > 0) return c.json({ payments: data });
  } catch {
    // Fallback to KV
  }
  if (c.env.ZUUP_OAUTH) {
    try {
      const kvPayRaw = await c.env.ZUUP_OAUTH.get('recent_payments');
      return c.json({ payments: kvPayRaw ? JSON.parse(kvPayRaw) : [] });
    } catch {
      return c.json({ payments: [] });
    }
  }
  return c.json({ payments: [] });
});

adminRoutes.post('/api/admin/payments/create-link', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json()) as Record<string, unknown>;
  const amount = Number(body.amount);
  if (!amount || Number.isNaN(amount) || amount <= 0) {
    return c.json({ error: 'Valid positive amount is required' }, 400);
  }
  if (!c.env.RAZORPAY_KEY_ID || !c.env.RAZORPAY_KEY_SECRET) {
    return c.json({ error: 'Razorpay API credentials not configured in Worker' }, 500);
  }

  try {
    const authHeader = 'Basic ' + btoa(`${c.env.RAZORPAY_KEY_ID}:${c.env.RAZORPAY_KEY_SECRET}`);
    const rzpRes = await fetch('https://api.razorpay.com/v1/payment_links', {
      method: 'POST',
      headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: Math.round(amount * 100),
        currency: String(body.currency || 'INR'),
        description: String(body.description || body.title || 'Zuup Services'),
        customer: {
          name: String(body.customer_name || body.client_name || 'Zuup Customer'),
          email: body.customer_email ? String(body.customer_email) : undefined,
        },
        callback_url: 'https://auth.zuup.dev/api/payments/verify-redirect',
        callback_method: 'get',
      }),
    });

    const linkData = (await rzpRes.json()) as { id?: string; short_url?: string; status?: string; error?: { description?: string } };
    if (!rzpRes.ok) {
      return c.json({ error: linkData.error?.description || 'Failed to create payment link' }, rzpRes.status as 400);
    }

    const linkRecord = {
      id: linkData.id || `plink_${crypto.randomUUID().slice(0, 8)}`,
      title: String(body.title || body.description || 'Zuup Payment Link'),
      amount,
      currency: String(body.currency || 'INR'),
      short_url: linkData.short_url,
      status: linkData.status || 'created',
      client_name: String(body.client_name || 'Zuup'),
      created_at: new Date().toISOString(),
    };

    try {
      const supabaseAdmin = initSupabaseAdmin(c.env);
      await supabaseAdmin.from('payment_links').insert(linkRecord);
    } catch {
      // Optional table
    }

    if (c.env.ZUUP_OAUTH) {
      try {
        const kvLinksRaw = await c.env.ZUUP_OAUTH.get('recent_payment_links');
        const kvLinks = kvLinksRaw ? (JSON.parse(kvLinksRaw) as unknown[]) : [];
        kvLinks.unshift(linkRecord);
        await c.env.ZUUP_OAUTH.put('recent_payment_links', JSON.stringify(kvLinks.slice(0, 50)));
      } catch {
        // Ignore KV error
      }
    }

    return c.json({ success: true, link: linkRecord });
  } catch (e: unknown) {
    return c.json({ error: e instanceof Error ? e.message : 'Payment link error' }, 500);
  }
});

adminRoutes.get('/api/admin/payment-links', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
  const supabaseAdmin = initSupabaseAdmin(c.env);
  try {
    const { data, error } = await supabaseAdmin.from('payment_links').select('*').order('created_at', { ascending: false }).limit(100);
    if (!error && data && data.length > 0) return c.json({ links: data });
  } catch {
    // Fallback to KV
  }
  if (c.env.ZUUP_OAUTH) {
    try {
      const kvLinksRaw = await c.env.ZUUP_OAUTH.get('recent_payment_links');
      return c.json({ links: kvLinksRaw ? JSON.parse(kvLinksRaw) : [] });
    } catch {
      return c.json({ links: [] });
    }
  }
  return c.json({ links: [] });
});

adminRoutes.get('/api/admin/users', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
  if (!c.env.SUPABASE_URL || !c.env.SUPABASE_SERVICE_ROLE_KEY) return c.json({ error: 'DB missing' }, 500);
  try {
    const supabaseAdmin = initSupabaseAdmin(c.env);
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    if (error) throw error;
    const sorted = (data?.users || []).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return c.json({ users: sorted });
  } catch (e: unknown) {
    return c.json({ error: e instanceof Error ? e.message : 'Failed to list users' }, 500);
  }
});

adminRoutes.post('/api/admin/users/create', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
  const { email, password, name, full_name, phone, role } = (await c.req.json()) as Record<string, string | undefined>;
  const displayName = full_name || name;
  if (!email || !password) return c.json({ error: 'Email and password are required' }, 400);

  try {
    const supabaseAdmin = initSupabaseAdmin(c.env);
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      phone: phone || undefined,
      app_metadata: role === 'admin' ? { role: 'admin' } : undefined,
      user_metadata: { name: displayName, full_name: displayName },
    });
    if (error) throw error;
    await recordAuthLog(c, { action: 'admin_user_create', status: 'success', email, user_id: data.user?.id });
    return c.json({ success: true, user: data.user });
  } catch (e: unknown) {
    return c.json({ error: e instanceof Error ? e.message : 'Failed to create user' }, 400);
  }
});

adminRoutes.post('/api/admin/users/role', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
  const { user_id, role } = (await c.req.json()) as { user_id?: string; role?: string | null };
  if (!user_id) return c.json({ error: 'user_id is required' }, 400);

  try {
    const supabaseAdmin = initSupabaseAdmin(c.env);
    const { data, error } = await supabaseAdmin.auth.admin.updateUserById(user_id, {
      app_metadata: { role: role === 'admin' ? 'admin' : null },
    });
    if (error) throw error;
    await recordAuthLog(c, { action: 'admin_role_change', status: 'success', user_id, details: { role: role || 'member' } });
    return c.json({ success: true, user: data.user });
  } catch (e: unknown) {
    return c.json({ error: e instanceof Error ? e.message : 'Role update failed' }, 400);
  }
});

adminRoutes.post('/api/admin/users/update-password', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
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
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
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

adminRoutes.get('/api/admin/tables', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
  if (!c.env.SUPABASE_URL || !c.env.SUPABASE_SERVICE_ROLE_KEY) return c.json({ error: 'Supabase missing' }, 500);

  try {
    const openApiUrl = new URL('/rest/v1/', c.env.SUPABASE_URL).toString();
    const res = await fetch(openApiUrl, {
      headers: {
        apikey: c.env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${c.env.SUPABASE_SERVICE_ROLE_KEY}`,
      },
    });
    if (res.ok) {
      const schema = (await res.json()) as {
        definitions?: Record<string, { description?: string; required?: string[]; properties?: Record<string, { type?: string; format?: string; description?: string }> }>;
      };
      const definitions = schema.definitions || {};
      const tables = Object.entries(definitions)
        .filter(([name]) => !name.startsWith('rpc/'))
        .map(([name, def]) => {
          const cols = Object.entries(def.properties || {}).map(([colName, meta]) => ({
            name: colName,
            type: meta.type || meta.format || 'text',
            description: meta.description || '',
            required: (def.required || []).includes(colName),
          }));
          return { name, description: def.description || '', columns: cols, columnCount: cols.length };
        });
      if (tables.length > 0) return c.json({ tables });
    }
  } catch {
    // Fallback list
  }

  return c.json({ tables: getDefaultTablesMetadata() });
});

adminRoutes.get('/api/admin/tables/data', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
  return queryTableRows(c, {
    table: c.req.query('table'),
    limit: c.req.query('limit') ? Number(c.req.query('limit')) : undefined,
    offset: c.req.query('offset') ? Number(c.req.query('offset')) : undefined,
    order: c.req.query('order') || 'created_at.desc',
  });
});

adminRoutes.post('/api/admin/tables/data', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json()) as { table?: string; limit?: number; offset?: number; order?: string };
  return queryTableRows(c, body);
});

adminRoutes.post('/api/admin/tables/insert', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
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
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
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
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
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
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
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

  try {
    const pgRes = await fetch(new URL('/pg/query', c.env.SUPABASE_URL).toString(), {
      method: 'POST',
      headers: {
        apikey: c.env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${c.env.SUPABASE_SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query: trimmed }),
    });
    if (pgRes.ok) {
      const data = (await pgRes.json()) as { result?: unknown[] };
      const rows = data.result || (Array.isArray(data) ? data : []);
      const columns = rows.length > 0 && typeof rows[0] === 'object' && rows[0] ? Object.keys(rows[0] as object) : [];
      return c.json({ success: true, rows, columns });
    }
  } catch {
    // Fall through
  }

  return c.json(
    {
      success: false,
      install_needed: true,
      error: 'exec_sql RPC unavailable on upstream Supabase project.',
      rows: [],
    },
    400,
  );
});

adminRoutes.get('/api/admin/logs', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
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
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);
  const supabaseAdmin = initSupabaseAdmin(c.env);
  try {
    const { data, error } = await supabaseAdmin.from('kyc_verifications').select('*').order('verified_at', { ascending: false }).limit(100);
    if (!error && data && data.length > 0) return c.json({ kyc_logs: data });
  } catch {
    // Synthesize from user metadata fallback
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

adminRoutes.get('/api/admin/infra', async (c) => {
  if (!await verifyAdminAccess(c)) return c.json({ error: 'Unauthorized' }, 401);

  const bindings = [
    { name: 'SUPABASE_URL', configured: Boolean(c.env.SUPABASE_URL) },
    { name: 'SUPABASE_ANON_KEY', configured: Boolean(c.env.SUPABASE_ANON_KEY) },
    { name: 'SUPABASE_SERVICE_ROLE_KEY', configured: Boolean(c.env.SUPABASE_SERVICE_ROLE_KEY) },
    { name: 'SUPABASE_JWT_SECRET', configured: Boolean(c.env.SUPABASE_JWT_SECRET) },
    { name: 'GATEWAY_SECRET', configured: Boolean(c.env.GATEWAY_SECRET) },
    { name: 'TURNSTILE_SECRET_KEY', configured: Boolean(c.env.TURNSTILE_SECRET_KEY) },
    { name: 'RAZORPAY_KEY_ID', configured: Boolean(c.env.RAZORPAY_KEY_ID) },
    { name: 'RAZORPAY_KEY_SECRET', configured: Boolean(c.env.RAZORPAY_KEY_SECRET) },
    { name: 'MERIPEHCHAAN_CLIENT_ID', configured: Boolean(c.env.MERIPEHCHAAN_CLIENT_ID) },
    { name: 'RATE_LIMITER KV', configured: Boolean(c.env.RATE_LIMITER) },
    { name: 'ZUUP_OAUTH KV', configured: Boolean(c.env.ZUUP_OAUTH) },
    { name: 'CLOUDFLARE_API_TOKEN', configured: Boolean(c.env.CLOUDFLARE_API_TOKEN && c.env.CLOUDFLARE_ZONE_ID) },
  ];

  const targets = [
    'https://zuup.dev',
    'https://dashboard.zuup.dev',
    'https://code.zuup.dev',
    'https://watch.zuup.dev',
    'https://refer.zuup.dev',
    'https://clubs.zuup.dev',
    'https://people.zuup.dev',
    'https://moza-help-bot.zuup.workers.dev',
  ];

  const probes = await Promise.all(
    targets.map(async (url) => {
      const started = Date.now();
      try {
        const res = await fetch(url, { method: 'HEAD', redirect: 'manual' });
        return { url, status: res.status, ok: res.status < 500, ms: Date.now() - started };
      } catch {
        return { url, status: 0, ok: false, ms: Date.now() - started };
      }
    }),
  );

  let cloudflareAnalytics: unknown = null;
  if (c.env.CLOUDFLARE_API_TOKEN && c.env.CLOUDFLARE_ZONE_ID) {
    try {
      const since = new Date(Date.now() - 86400 * 1000).toISOString().split('T')[0];
      const cfRes = await fetch('https://api.cloudflare.com/client/v4/graphql', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${c.env.CLOUDFLARE_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: `{ viewer { zones(filter: { zoneTag: "${c.env.CLOUDFLARE_ZONE_ID}" }) { httpRequests1dGroups(limit: 1, filter: { date_gt: "${since}" }) { sum { requests bytes threats } } } } }`,
        }),
      });
      if (cfRes.ok) {
        const cfData = (await cfRes.json()) as {
          data?: { viewer?: { zones?: Array<{ httpRequests1dGroups?: Array<{ sum?: unknown }> }> } };
        };
        cloudflareAnalytics = cfData.data?.viewer?.zones?.[0]?.httpRequests1dGroups?.[0]?.sum || null;
      }
    } catch {
      cloudflareAnalytics = null;
    }
  }

  return c.json({
    colo: (c.req.raw as { cf?: { colo?: string } }).cf?.colo || 'edge',
    bindings,
    probes,
    cloudflareAnalytics,
  });
});
