import type { Env } from '../types';
import { TABLE_IDENT_RE } from './security';

const DEFAULT_CF_ACCOUNT_ID = '3027841379a9607c44a31c7beeab7fbe';

export async function runExecSql<T = Record<string, unknown>>(
  env: Env,
  query: string,
): Promise<{ ok: boolean; rows: T[]; error?: string }> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return { ok: false, rows: [], error: 'Supabase config missing' };
  }
  try {
    const res = await fetch(new URL('/rest/v1/rpc/exec_sql', env.SUPABASE_URL).toString(), {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, rows: [], error: (data as { message?: string; error?: string })?.message || 'exec_sql failed' };
    }
    if (data && typeof data === 'object' && !Array.isArray(data) && 'error' in (data as Record<string, unknown>)) {
      return { ok: false, rows: [], error: String((data as { error?: unknown }).error || 'SQL error') };
    }
    return { ok: true, rows: Array.isArray(data) ? (data as T[]) : [] };
  } catch (e: unknown) {
    return { ok: false, rows: [], error: e instanceof Error ? e.message : 'exec_sql exception' };
  }
}

export function resolveTimeframeMs(timeframe: string): { fromMs: number; toMs: number; label: string; days: number } {
  const toMs = Date.now();
  switch (timeframe) {
    case '15m':
      return { fromMs: toMs - 15 * 60 * 1000, toMs, label: 'Last 15 minutes', days: 1 };
    case '6h':
      return { fromMs: toMs - 6 * 3600 * 1000, toMs, label: 'Last 6 hours', days: 1 };
    case '24h':
      return { fromMs: toMs - 24 * 3600 * 1000, toMs, label: 'Last 24 hours', days: 1 };
    case '7d':
      return { fromMs: toMs - 7 * 86400 * 1000, toMs, label: 'Last 7 days', days: 7 };
    case '1h':
    default:
      return { fromMs: toMs - 3600 * 1000, toMs, label: 'Last 1 hour', days: 1 };
  }
}

async function cfFetch<T>(token: string, path: string, body?: unknown): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  try {
    const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
      method: body !== undefined ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json()) as { success?: boolean; errors?: Array<{ message?: string }>; result?: T; data?: T };
    if (!res.ok || json.success === false) {
      return {
        ok: false,
        status: res.status,
        data: null,
        error: json.errors?.[0]?.message || `Cloudflare HTTP ${res.status}`,
      };
    }
    return { ok: true, status: res.status, data: (json.result ?? json.data ?? json) as T };
  } catch (e: unknown) {
    return { ok: false, status: 500, data: null, error: e instanceof Error ? e.message : 'Cloudflare request failed' };
  }
}

async function cfGraphQL<T>(token: string, query: string): Promise<{ ok: boolean; data: T | null; error?: string }> {
  try {
    const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    });
    const json = (await res.json()) as { data?: T; errors?: Array<{ message?: string }> };
    if (!res.ok || (json.errors && json.errors.length > 0 && !json.data)) {
      return { ok: false, data: null, error: json.errors?.[0]?.message || `GraphQL HTTP ${res.status}` };
    }
    return { ok: true, data: json.data ?? null, error: json.errors?.[0]?.message };
  } catch (e: unknown) {
    return { ok: false, data: null, error: e instanceof Error ? e.message : 'GraphQL failed' };
  }
}

export interface NormalizedTelemetryEvent {
  id: string;
  timestamp: number;
  isoTime: string;
  level: string;
  service: string;
  origin: string;
  type: string;
  trigger: string;
  message: string;
  error: string;
  requestId: string;
  durationMs: number | null;
  statusCode: number | null;
  method: string;
  url: string;
  raw: Record<string, unknown>;
}

export async function fetchCloudflareTelemetry(
  env: Env,
  opts: { dataset?: string; timeframe?: string; level?: string; service?: string; search?: string },
) {
  const token = env.CLOUDFLARE_API_TOKEN;
  const accountId = env.CLOUDFLARE_ACCOUNT_ID || DEFAULT_CF_ACCOUNT_ID;
  if (!token) {
    return { configured: false, error: 'CLOUDFLARE_API_TOKEN not configured' };
  }

  const allowedDatasets = new Set(['cloudflare-workers', 'http-requests', 'containers', 'r2', 'issues']);
  const dataset = opts.dataset && allowedDatasets.has(opts.dataset) ? opts.dataset : 'cloudflare-workers';
  const tf = resolveTimeframeMs(opts.timeframe || '1h');

  const filters: Array<{ key: string; operation: string; type: string; value?: string }> = [];
  if (opts.level && opts.level !== 'all') {
    filters.push({ key: '$metadata.level', operation: 'eq', type: 'string', value: opts.level });
  }
  if (opts.service && opts.service !== 'all') {
    filters.push({ key: '$workers.scriptName', operation: 'eq', type: 'string', value: opts.service });
  }
  if (opts.search && opts.search.trim()) {
    filters.push({ key: '$metadata.message', operation: 'includes', type: 'string', value: opts.search.trim() });
  }

  const telemetryUrl = `/accounts/${accountId}/workers/observability/telemetry/query`;
  const sinceIso = new Date(Date.now() - Math.max(tf.days, 7) * 86400 * 1000).toISOString();

  const [eventsRes, levelCalcRes, serviceCalcRes, originCalcRes, gqlRes, scriptsRes, d1Res, pagesRes] = await Promise.all([
    cfFetch<{
      events?: { events?: Array<Record<string, unknown>> };
      statistics?: { rows_read?: number; bytes_read?: number; elapsed?: number };
    }>(token, telemetryUrl, {
      queryId: 'dash-events',
      timeframe: { from: tf.fromMs, to: tf.toMs },
      view: 'events',
      limit: 100,
      parameters: {
        datasets: [dataset],
        ...(filters.length ? { filters } : {}),
      },
    }),
    cfFetch<{
      calculations?: Array<{
        aggregates?: Array<{ groupKey?: string; value?: number }>;
        series?: Array<{ time?: string; data?: Array<{ groupKey?: string; value?: number }> }>;
      }>;
    }>(token, telemetryUrl, {
      queryId: 'dash-levels',
      timeframe: { from: tf.fromMs, to: tf.toMs },
      view: 'calculations',
      parameters: {
        datasets: [dataset],
        ...(filters.length ? { filters } : {}),
        calculations: [{ operator: 'count' }],
        groupBys: [{ type: 'string', value: '$metadata.level' }],
      },
    }),
    cfFetch<{
      calculations?: Array<{
        aggregates?: Array<{ groupKey?: string; value?: number }>;
      }>;
    }>(token, telemetryUrl, {
      queryId: 'dash-services',
      timeframe: { from: tf.fromMs, to: tf.toMs },
      view: 'calculations',
      parameters: {
        datasets: [dataset],
        calculations: [{ operator: 'count' }],
        groupBys: [{ type: 'string', value: '$workers.scriptName' }],
      },
    }),
    cfFetch<{
      calculations?: Array<{
        aggregates?: Array<{ groupKey?: string; value?: number }>;
      }>;
    }>(token, telemetryUrl, {
      queryId: 'dash-origins',
      timeframe: { from: tf.fromMs, to: tf.toMs },
      view: 'calculations',
      parameters: {
        datasets: [dataset],
        calculations: [{ operator: 'count' }],
        groupBys: [{ type: 'string', value: '$metadata.origin' }],
      },
    }),
    cfGraphQL<{
      viewer?: {
        accounts?: Array<{
          workersInvocationsAdaptive?: Array<{
            dimensions?: { scriptName?: string; date?: string; status?: string };
            sum?: { requests?: number; errors?: number; subrequests?: number; cpuTimeUs?: number; wallTime?: number };
            quantiles?: { cpuTimeP50?: number; cpuTimeP99?: number; durationP99?: number };
          }>;
          kvOperationsAdaptiveGroups?: Array<{
            dimensions?: { actionType?: string };
            sum?: { requests?: number };
          }>;
        }>;
      };
    }>(
      token,
      `{
        viewer {
          accounts(filter: { accountTag: "${accountId}" }) {
            workersInvocationsAdaptive(limit: 300, filter: { datetime_geq: "${sinceIso}" }) {
              dimensions { scriptName date status }
              sum { requests errors subrequests cpuTimeUs wallTime }
              quantiles { cpuTimeP50 cpuTimeP99 durationP99 }
            }
            kvOperationsAdaptiveGroups(limit: 20, filter: { date_geq: "${sinceIso.slice(0, 10)}" }) {
              dimensions { actionType }
              sum { requests }
            }
          }
        }
      }`,
    ),
    cfFetch<Array<{ id: string; modified_on?: string; created_on?: string }>>(token, `/accounts/${accountId}/workers/scripts`),
    cfFetch<Array<{ uuid: string; name: string; file_size?: number; num_tables?: number }>>(token, `/accounts/${accountId}/d1/database`),
    cfFetch<Array<{ id: string; name: string; subdomain?: string; domains?: string[] }>>(token, `/accounts/${accountId}/pages/projects`),
  ]);

  const rawEvents = eventsRes.data?.events?.events || [];
  const events: NormalizedTelemetryEvent[] = rawEvents.map((ev) => {
    const meta = (ev.$metadata || {}) as Record<string, unknown>;
    const workers = (ev.$workers || {}) as Record<string, unknown>;
    const workerEv = (workers.event || {}) as Record<string, unknown>;
    const reqObj = (workerEv.request || {}) as Record<string, unknown>;
    const respObj = (workerEv.response || {}) as Record<string, unknown>;
    const src = (ev.source || {}) as Record<string, unknown>;
    const ts = Number(ev.timestamp || Date.now());
    const level = String(meta.level || src.level || (meta.error ? 'error' : 'info'));
    const msg = String(
      meta.message ||
        src.message ||
        (reqObj.method && reqObj.url ? `${reqObj.method} ${reqObj.url}` : '') ||
        meta.error ||
        (workerEv.cron ? `Cron triggered (${workerEv.cron})` : '') ||
        'Worker event',
    );
    return {
      id: String(meta.id || `${ts}-${Math.random().toString(36).slice(2, 8)}`),
      timestamp: ts,
      isoTime: new Date(ts).toISOString(),
      level,
      service: String(workers.scriptName || meta.service || 'unknown'),
      origin: String(meta.origin || workers.eventType || 'fetch'),
      type: String(meta.type || workers.eventType || 'log'),
      trigger: String(meta.trigger || workerEv.cron || reqObj.url || ''),
      message: msg,
      error: String(meta.error || ''),
      requestId: String(meta.requestId || workers.requestId || ''),
      durationMs: meta.duration !== undefined ? Number(meta.duration) : null,
      statusCode: respObj.status !== undefined ? Number(respObj.status) : null,
      method: String(reqObj.method || ''),
      url: String(reqObj.url || ''),
      raw: ev,
    };
  });

  const levelCalc = levelCalcRes.data?.calculations?.[0];
  const levelAggs = (levelCalc?.aggregates || []).map((a) => ({
    key: a.groupKey || 'info',
    count: Number(a.value || 0),
  }));
  const totalLogsCount = levelAggs.reduce((acc, x) => acc + x.count, 0);
  const errorLogsCount = levelAggs.filter((x) => x.key === 'error').reduce((acc, x) => acc + x.count, 0);
  const infoLogsCount = levelAggs.filter((x) => x.key !== 'error').reduce((acc, x) => acc + x.count, 0);

  const series = (levelCalc?.series || []).map((pt) => {
    let ok = 0;
    let err = 0;
    for (const d of pt.data || []) {
      if (d.groupKey === 'error') err += Number(d.value || 0);
      else ok += Number(d.value || 0);
    }
    return { time: String(pt.time || ''), success: ok, errors: err };
  });

  const serviceFacets = (serviceCalcRes.data?.calculations?.[0]?.aggregates || [])
    .map((a) => ({ key: a.groupKey || 'unknown', count: Number(a.value || 0) }))
    .sort((a, b) => b.count - a.count);

  const originFacets = (originCalcRes.data?.calculations?.[0]?.aggregates || [])
    .map((a) => ({ key: a.groupKey || 'unknown', count: Number(a.value || 0) }))
    .sort((a, b) => b.count - a.count);

  const adaptiveRows = gqlRes.data?.viewer?.accounts?.[0]?.workersInvocationsAdaptive || [];
  const kvRows = gqlRes.data?.viewer?.accounts?.[0]?.kvOperationsAdaptiveGroups || [];

  const byWorkerMap = new Map<
    string,
    {
      scriptName: string;
      requests: number;
      errors: number;
      subrequests: number;
      cpuTimeMs: number;
      cpuP50Us: number;
      cpuP99Us: number;
    }
  >();
  const dailyMap = new Map<string, { date: string; requests: number; errors: number; subrequests: number; cpuTimeMs: number }>();

  for (const r of adaptiveRows) {
    const name = r.dimensions?.scriptName || 'unknown';
    const date = r.dimensions?.date || '';
    const reqs = Number(r.sum?.requests || 0);
    const errs = Number(r.sum?.errors || 0);
    const subs = Number(r.sum?.subrequests || 0);
    const cpuMs = Math.round(Number(r.sum?.cpuTimeUs || 0) / 1000);

    const w = byWorkerMap.get(name) || {
      scriptName: name,
      requests: 0,
      errors: 0,
      subrequests: 0,
      cpuTimeMs: 0,
      cpuP50Us: 0,
      cpuP99Us: 0,
    };
    w.requests += reqs;
    w.errors += errs;
    w.subrequests += subs;
    w.cpuTimeMs += cpuMs;
    if (r.quantiles?.cpuTimeP50) w.cpuP50Us = Math.max(w.cpuP50Us, Number(r.quantiles.cpuTimeP50));
    if (r.quantiles?.cpuTimeP99) w.cpuP99Us = Math.max(w.cpuP99Us, Number(r.quantiles.cpuTimeP99));
    byWorkerMap.set(name, w);

    if (date) {
      const day = dailyMap.get(date) || { date, requests: 0, errors: 0, subrequests: 0, cpuTimeMs: 0 };
      day.requests += reqs;
      day.errors += errs;
      day.subrequests += subs;
      day.cpuTimeMs += cpuMs;
      dailyMap.set(date, day);
    }
  }

  const workersSummary = Array.from(byWorkerMap.values()).sort((a, b) => b.requests - a.requests);
  const dailyWorkers = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const kvSummary = kvRows.map((k) => ({
    action: k.dimensions?.actionType || 'read',
    requests: Number(k.sum?.requests || 0),
  }));

  return {
    configured: true,
    dataset,
    timeframe: opts.timeframe || '1h',
    timeframeLabel: tf.label,
    summary: {
      totalLogs: totalLogsCount,
      successLogs: infoLogsCount,
      errorLogs: errorLogsCount,
      totalWorkerRequests7d: workersSummary.reduce((acc, w) => acc + w.requests, 0),
      totalWorkerErrors7d: workersSummary.reduce((acc, w) => acc + w.errors, 0),
      totalSubrequests7d: workersSummary.reduce((acc, w) => acc + w.subrequests, 0),
      totalScripts: scriptsRes.data?.length || workersSummary.length,
      d1Databases: (d1Res.data || []).length,
      pagesProjects: (pagesRes.data || []).length,
      kvOperations7d: kvSummary.reduce((acc, k) => acc + k.requests, 0),
    },
    series,
    facets: {
      levels: levelAggs,
      services: serviceFacets,
      origins: originFacets,
    },
    events,
    workers: workersSummary,
    dailyWorkers,
    kvSummary,
    scripts: (scriptsRes.data || []).map((s) => ({ id: s.id, modifiedOn: s.modified_on })),
    d1: d1Res.data || [],
    pages: (pagesRes.data || []).map((p) => ({ name: p.name, subdomain: p.subdomain, domains: p.domains || [] })),
  };
}

export async function fetchSupabaseReports(env: Env) {
  const token = env.CLOUDFLARE_API_TOKEN;
  const accountId = env.CLOUDFLARE_ACCOUNT_ID || DEFAULT_CF_ACCOUNT_ID;
  const sinceDate = new Date(Date.now() - 7 * 86400 * 1000).toISOString().slice(0, 10);

  const [dbStatRes, tableSizesRes, activityRes, mauRes, auditDailyRes, cfAuthWorkerRes] = await Promise.all([
    runExecSql<{
      datname: string;
      numbackends: number;
      xact_commit: number;
      xact_rollback: number;
      blks_read: number;
      blks_hit: number;
      tup_returned: number;
      tup_fetched: number;
      tup_inserted: number;
      tup_updated: number;
      tup_deleted: number;
      db_bytes: number;
    }>(
      env,
      `SELECT datname, numbackends, xact_commit, xact_rollback, blks_read, blks_hit, tup_returned, tup_fetched, tup_inserted, tup_updated, tup_deleted, pg_database_size(datname) AS db_bytes FROM pg_stat_database WHERE datname = current_database()`,
    ),
    runExecSql<{
      schemaname: string;
      relname: string;
      n_live_tup: number;
      n_dead_tup: number;
      seq_scan: number;
      idx_scan: number;
      total_bytes: number;
    }>(
      env,
      `SELECT schemaname, relname, n_live_tup, n_dead_tup, coalesce(seq_scan,0) AS seq_scan, coalesce(idx_scan,0) AS idx_scan, pg_total_relation_size(relid) AS total_bytes FROM pg_stat_user_tables ORDER BY total_bytes DESC LIMIT 40`,
    ),
    runExecSql<{ state: string; count: number }>(
      env,
      `SELECT coalesce(state, 'background') AS state, count(*)::int AS count FROM pg_stat_activity WHERE datname = current_database() GROUP BY 1`,
    ),
    runExecSql<{ day: string; mau: number; signups: number }>(
      env,
      `SELECT d::date::text AS day, (SELECT count(DISTINCT s.user_id)::int FROM auth.sessions s WHERE s.created_at <= d + interval '1 day' AND s.created_at >= d - interval '30 days') AS mau, (SELECT count(*)::int FROM auth.users u WHERE u.created_at::date = d::date) AS signups FROM generate_series(current_date - 6, current_date, interval '1 day') d ORDER BY 1`,
    ),
    runExecSql<{ day: string; events: number }>(
      env,
      `SELECT date_trunc('day', created_at)::date::text AS day, count(*)::int AS events FROM public.auth_audit_logs WHERE created_at >= current_date - 6 GROUP BY 1 ORDER BY 1`,
    ),
    token
      ? cfGraphQL<{
          viewer?: {
            accounts?: Array<{
              workersInvocationsAdaptive?: Array<{
                dimensions?: { date?: string };
                sum?: { requests?: number; errors?: number; subrequests?: number; cpuTimeUs?: number };
              }>;
            }>;
          };
        }>(
          token,
          `{
            viewer {
              accounts(filter: { accountTag: "${accountId}" }) {
                workersInvocationsAdaptive(limit: 50, filter: { date_geq: "${sinceDate}", scriptName: "zuup-auth-worker" }) {
                  dimensions { date }
                  sum { requests errors subrequests cpuTimeUs }
                }
              }
            }
          }`,
        )
      : Promise.resolve({ ok: false, data: null }),
  ]);

  const dbStat = dbStatRes.rows[0] || null;
  const hitRatio = dbStat
    ? Number(((Number(dbStat.blks_hit || 0) / Math.max(1, Number(dbStat.blks_hit || 0) + Number(dbStat.blks_read || 0))) * 100).toFixed(2))
    : 0;

  const cfDailyMap = new Map<string, { requests: number; subrequests: number; cpuTimeUs: number; errors: number }>();
  for (const row of cfAuthWorkerRes.data?.viewer?.accounts?.[0]?.workersInvocationsAdaptive || []) {
    const d = row.dimensions?.date;
    if (!d) continue;
    const prev = cfDailyMap.get(d) || { requests: 0, subrequests: 0, cpuTimeUs: 0, errors: 0 };
    prev.requests += Number(row.sum?.requests || 0);
    prev.subrequests += Number(row.sum?.subrequests || 0);
    prev.cpuTimeUs += Number(row.sum?.cpuTimeUs || 0);
    prev.errors += Number(row.sum?.errors || 0);
    cfDailyMap.set(d, prev);
  }

  const auditDailyMap = new Map<string, number>();
  for (const r of auditDailyRes.rows) {
    auditDailyMap.set(String(r.day), Number(r.events || 0));
  }

  const dailySeries = mauRes.rows.map((m) => {
    const cf = cfDailyMap.get(m.day) || { requests: 0, subrequests: 0, cpuTimeUs: 0, errors: 0 };
    const auditCount = auditDailyMap.get(m.day) || 0;
    const avgCpuMs = cf.requests > 0 ? Number((cf.cpuTimeUs / cf.requests / 1000).toFixed(2)) : 0;
    // Express worker CPU against 50ms Workers limit as a readable load %
    const cpuPct = cf.requests > 0 ? Number(Math.min(100, (avgCpuMs / 50) * 100).toFixed(1)) : 0;
    return {
      date: m.day,
      requests: cf.requests + auditCount,
      supabaseSubrequests: cf.subrequests,
      mau: Number(m.mau || 0),
      signups: Number(m.signups || 0),
      cpuPct,
      avgCpuMs,
      errors: cf.errors,
    };
  });

  const latest = dailySeries[dailySeries.length - 1] || {
    requests: 0,
    supabaseSubrequests: 0,
    mau: 0,
    cpuPct: 0,
    avgCpuMs: 0,
  };

  return {
    database: dbStat
      ? {
          name: dbStat.datname,
          activeConnections: Number(dbStat.numbackends || 0),
          commits: Number(dbStat.xact_commit || 0),
          rollbacks: Number(dbStat.xact_rollback || 0),
          cacheHitRatio: hitRatio,
          tuplesReturned: Number(dbStat.tup_returned || 0),
          tuplesFetched: Number(dbStat.tup_fetched || 0),
          tuplesInserted: Number(dbStat.tup_inserted || 0),
          tuplesUpdated: Number(dbStat.tup_updated || 0),
          tuplesDeleted: Number(dbStat.tup_deleted || 0),
          sizeBytes: Number(dbStat.db_bytes || 0),
        }
      : null,
    activity: activityRes.rows,
    tables: tableSizesRes.rows,
    reports: {
      latestRequests: latest.requests,
      latestMau: latest.mau,
      latestCpuPct: latest.cpuPct,
      latestAvgCpuMs: latest.avgCpuMs,
      latestSubrequests: latest.supabaseSubrequests,
      daily: dailySeries,
    },
  };
}

export async function fetchEcosystemStatus() {
  const targets = [
    { name: 'zuup.dev', url: 'https://zuup.dev' },
    { name: 'auth.zuup.dev', url: 'https://auth.zuup.dev/health' },
    { name: 'dash.zuup.dev', url: 'https://dash.zuup.dev' },
    { name: 'validate.zuup.dev', url: 'https://validate.zuup.dev' },
    { name: 'code.zuup.dev', url: 'https://code.zuup.dev' },
    { name: 'forms.zuup.dev', url: 'https://forms.zuup.dev' },
    { name: 'link.zuup.dev', url: 'https://link.zuup.dev' },
    { name: 'people.zuup.dev', url: 'https://people.zuup.dev' },
    { name: 'events.zuup.dev', url: 'https://events.zuup.dev' },
    { name: 'refer.zuup.dev', url: 'https://refer.zuup.dev' },
    { name: 'clubs.zuup.dev', url: 'https://clubs.zuup.dev' },
    { name: 'status.zuup.dev', url: 'https://status.zuup.dev' },
  ];

  const [betterStack, probes] = await Promise.all([
    fetch('https://status.zuup.dev/index.json')
      .then(async (res) => {
        if (!res.ok) return null;
        const json = (await res.json()) as {
          data?: { attributes?: Record<string, unknown> };
          included?: Array<{ id: string; type: string; attributes: Record<string, unknown> }>;
        };
        const attrs = json.data?.attributes || {};
        const included = json.included || [];
        const sectionMap = new Map<string, string>();
        for (const item of included) {
          if (item.type === 'status_page_section') {
            sectionMap.set(String(item.id), String(item.attributes.name || 'General'));
          }
        }
        const monitors = included
          .filter((i) => i.type === 'status_page_resource')
          .map((i) => ({
            id: i.id,
            name: String(i.attributes.public_name || ''),
            section: sectionMap.get(String(i.attributes.status_page_section_id || '')) || 'General',
            status: String(i.attributes.status || 'unknown'),
            availability: Number(i.attributes.availability ?? 1),
            history: Array.isArray(i.attributes.status_history) ? i.attributes.status_history.slice(-30) : [],
          }));
        const reports = included
          .filter((i) => i.type === 'status_report')
          .map((i) => ({ id: i.id, ...i.attributes }));
        return {
          aggregateState: String(attrs.aggregate_state || 'operational'),
          companyName: String(attrs.company_name || 'zuup'),
          updatedAt: String(attrs.updated_at || ''),
          customDomain: String(attrs.custom_domain || 'status.zuup.dev'),
          monitors,
          reports,
        };
      })
      .catch(() => null),
    Promise.all(
      targets.map(async (t) => {
        const started = Date.now();
        try {
          const res = await fetch(t.url, { method: 'HEAD', redirect: 'manual' });
          return {
            name: t.name,
            url: t.url,
            status: res.status,
            ok: res.status > 0 && res.status < 500,
            ms: Date.now() - started,
          };
        } catch {
          return { name: t.name, url: t.url, status: 0, ok: false, ms: Date.now() - started };
        }
      }),
    ),
  ]);

  return { betterStack, probes };
}

export async function querySchemaTableRows(
  env: Env,
  params: { schema: string; table: string; limit?: number; offset?: number; search?: string; orderCol?: string; orderDir?: string },
) {
  const allowedSchemas = new Set(['public', 'auth', 'storage', 'private']);
  const schema = allowedSchemas.has(params.schema) ? params.schema : 'public';
  if (!TABLE_IDENT_RE.test(params.table)) {
    return { ok: false, error: 'Invalid table identifier', rows: [], total: 0, columns: [] };
  }
  const limit = Math.min(Math.max(Number(params.limit) || 50, 1), 200);
  const offset = Math.max(Number(params.offset) || 0, 0);

  const colsRes = await runExecSql<{ column_name: string; data_type: string; is_nullable: string }>(
    env,
    `SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = '${schema}' AND table_name = '${params.table}' ORDER BY ordinal_position`,
  );
  const columns = colsRes.rows.map((c) => ({ name: c.column_name, type: c.data_type, nullable: c.is_nullable === 'YES' }));
  if (columns.length === 0) {
    return { ok: false, error: `Table ${schema}.${params.table} not found`, rows: [], total: 0, columns: [] };
  }

  // Mask raw password/secret columns when reading auth.* directly
  const selectCols = columns
    .map((c) =>
      schema === 'auth' && (c.name === 'encrypted_password' || c.name === 'confirmation_token' || c.name === 'recovery_token')
        ? `'***redacted***'::text AS "${c.name}"`
        : `"${c.name}"`,
    )
    .join(', ');

  let whereClause = '';
  const search = (params.search || '').trim().replace(/'/g, "''");
  if (search) {
    const textCols = columns.slice(0, 8).map((c) => `coalesce("${c.name}"::text, '') ILIKE '%${search}%'`);
    if (textCols.length > 0) whereClause = `WHERE ${textCols.join(' OR ')}`;
  }

  let orderClause = '';
  if (params.orderCol && TABLE_IDENT_RE.test(params.orderCol) && columns.some((c) => c.name === params.orderCol)) {
    const dir = params.orderDir === 'asc' ? 'ASC' : 'DESC';
    orderClause = `ORDER BY "${params.orderCol}" ${dir} NULLS LAST`;
  } else if (columns.some((c) => c.name === 'created_at')) {
    orderClause = 'ORDER BY "created_at" DESC NULLS LAST';
  } else if (columns.some((c) => c.name === 'id')) {
    orderClause = 'ORDER BY "id" DESC';
  }

  const [countRes, rowsRes] = await Promise.all([
    runExecSql<{ total: number }>(env, `SELECT count(*)::int AS total FROM "${schema}"."${params.table}" ${whereClause}`),
    runExecSql<Record<string, unknown>>(
      env,
      `SELECT ${selectCols} FROM "${schema}"."${params.table}" ${whereClause} ${orderClause} LIMIT ${limit} OFFSET ${offset}`,
    ),
  ]);

  if (!rowsRes.ok) {
    return { ok: false, error: rowsRes.error || 'Query failed', rows: [], total: 0, columns };
  }

  return {
    ok: true,
    rows: rowsRes.rows,
    total: Number(countRes.rows[0]?.total ?? rowsRes.rows.length),
    columns,
    writable: schema === 'public',
  };
}
