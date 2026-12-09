import type { Context } from 'hono';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AppEnv, Env } from '../types';
import { TABLE_IDENT_RE } from './security';

export function createSupabaseFetch(supabaseKey: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }
    if ((supabaseKey.startsWith('sb_publishable_') || supabaseKey.startsWith('sb_secret_')) && headers.get('Authorization') === `Bearer ${supabaseKey}`) {
      headers.delete('Authorization');
    }
    headers.set('apikey', supabaseKey);
    return fetch(input, { ...init, headers });
  };
}

export function initSupabaseAnon(env: Env): SupabaseClient {
  const url = env.SUPABASE_URL || 'https://placeholder.supabase.co';
  const key = env.SUPABASE_ANON_KEY || 'placeholder';
  return createClient(url, key, {
    global: { fetch: createSupabaseFetch(key) },
    auth: { persistSession: false },
  });
}

export function initSupabaseAdmin(env: Env): SupabaseClient {
  const url = env.SUPABASE_URL || 'https://placeholder.supabase.co';
  const key = env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder';
  return createClient(url, key, {
    global: { fetch: createSupabaseFetch(key) },
    auth: { persistSession: false },
  });
}

export async function extractUserId(
  c: Context<AppEnv>,
  verifyJwt: (env: Env, token: string) => Promise<{ sub?: string } | null>,
  extractToken: (c: Context<AppEnv>) => { token: string | null },
): Promise<string | null> {
  const { token } = extractToken(c);
  if (!token) return null;
  const payload = await verifyJwt(c.env, token);
  if (payload?.sub) return String(payload.sub);

  if (c.env.SUPABASE_URL && c.env.SUPABASE_ANON_KEY) {
    try {
      const supabase = initSupabaseAnon(c.env);
      const { data } = await supabase.auth.getUser(token);
      if (data?.user?.id) return data.user.id;
    } catch {
      // Fall through
    }
  }
  return null;
}

export async function queryTableRows(
  c: Context<AppEnv>,
  params: { table?: string; limit?: number; offset?: number; order?: string },
) {
  const table = params.table;
  const limit = Math.min(Math.max(Number(params.limit) || 50, 1), 200);
  const offset = Math.max(Number(params.offset) || 0, 0);
  const rawOrder = params.order || '';

  if (!table || !TABLE_IDENT_RE.test(table)) {
    return c.json({ error: 'Valid table name is required' }, 400);
  }

  try {
    const queryUrl = new URL(`/rest/v1/${table}`, c.env.SUPABASE_URL);
    queryUrl.searchParams.set('select', '*');
    queryUrl.searchParams.set('limit', String(limit));
    queryUrl.searchParams.set('offset', String(offset));
    if (rawOrder && /^[a-zA-Z_][a-zA-Z0-9_]*\.(asc|desc)(\.(nullsfirst|nullslast))?$/.test(rawOrder)) {
      queryUrl.searchParams.set('order', rawOrder);
    }

    const res = await fetch(queryUrl.toString(), {
      headers: {
        apikey: c.env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${c.env.SUPABASE_SERVICE_ROLE_KEY}`,
        Prefer: 'count=exact',
      },
    });

    if (!res.ok && rawOrder) {
      queryUrl.searchParams.delete('order');
      const retry = await fetch(queryUrl.toString(), {
        headers: {
          apikey: c.env.SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${c.env.SUPABASE_SERVICE_ROLE_KEY}`,
          Prefer: 'count=exact',
        },
      });
      const retryData = await retry.json();
      const contentRange = retry.headers.get('content-range');
      const total = contentRange ? parseInt(contentRange.split('/')[1], 10) || 0 : 0;
      if (!retry.ok) return c.json({ error: (retryData as { message?: string }).message || 'Query failed' }, retry.status as 400);
      return c.json({ rows: Array.isArray(retryData) ? retryData : [], total });
    }

    const data = await res.json();
    const contentRange = res.headers.get('content-range');
    const total = contentRange ? parseInt(contentRange.split('/')[1], 10) || 0 : 0;
    if (!res.ok) return c.json({ error: (data as { message?: string }).message || 'Query failed' }, res.status as 400);
    return c.json({ rows: Array.isArray(data) ? data : [], total });
  } catch (e: unknown) {
    return c.json({ error: e instanceof Error ? e.message : 'Query error' }, 500);
  }
}

export function getDefaultTablesMetadata() {
  return [
    {
      name: 'payments',
      description: 'Razorpay payment transactions',
      columns: [
        { name: 'id', type: 'text', required: true },
        { name: 'payment_id', type: 'text' },
        { name: 'order_id', type: 'text' },
        { name: 'session_id', type: 'text' },
        { name: 'amount', type: 'numeric' },
        { name: 'currency', type: 'text' },
        { name: 'status', type: 'text' },
        { name: 'customer_email', type: 'text' },
        { name: 'customer_name', type: 'text' },
        { name: 'client_name', type: 'text' },
        { name: 'metadata', type: 'jsonb' },
        { name: 'created_at', type: 'timestamp' },
      ],
      columnCount: 12,
    },
    {
      name: 'payment_links',
      description: 'Hosted Razorpay payment links',
      columns: [
        { name: 'id', type: 'text', required: true },
        { name: 'title', type: 'text' },
        { name: 'amount', type: 'numeric' },
        { name: 'currency', type: 'text' },
        { name: 'short_url', type: 'text' },
        { name: 'status', type: 'text' },
        { name: 'client_name', type: 'text' },
        { name: 'created_at', type: 'timestamp' },
      ],
      columnCount: 8,
    },
    {
      name: 'auth_audit_logs',
      description: 'Authentication and edge security events',
      columns: [
        { name: 'id', type: 'uuid', required: true },
        { name: 'client_name', type: 'text' },
        { name: 'app_origin', type: 'text' },
        { name: 'action', type: 'text' },
        { name: 'user_email', type: 'text' },
        { name: 'ip_address', type: 'text' },
        { name: 'country', type: 'text' },
        { name: 'status', type: 'text' },
        { name: 'details', type: 'jsonb' },
        { name: 'created_at', type: 'timestamp' },
      ],
      columnCount: 10,
    },
    {
      name: 'kyc_verifications',
      description: 'Meri Pehchaan / DigiLocker verified identities',
      columns: [
        { name: 'user_id', type: 'uuid', required: true },
        { name: 'provider', type: 'text' },
        { name: 'digilocker_id', type: 'text' },
        { name: 'verified_name', type: 'text' },
        { name: 'dob', type: 'text' },
        { name: 'gender', type: 'text' },
        { name: 'masked_aadhaar', type: 'text' },
        { name: 'email', type: 'text' },
        { name: 'verified_at', type: 'timestamp' },
      ],
      columnCount: 9,
    },
  ];
}
