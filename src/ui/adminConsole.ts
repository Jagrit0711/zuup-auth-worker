import { BASE_CSS, ZUUP_LOGO_SVG } from './shell';

export function renderAdminConsole(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Zuup Unified Control Plane</title>
  <script src="https://cdn.jsdelivr.net/npm/alpinejs@3.14.8/dist/cdn.min.js" defer></script>
  <style>
    [x-cloak] { display: none !important; }
    ${BASE_CSS}
    body { display: flex; min-height: 100dvh; overflow-x: hidden; }
    .cp-shell { display: grid; grid-template-columns: 240px 1fr; width: 100%; min-height: 100dvh; }
    .cp-side {
      background: #0c0c10; border-right: 1px solid var(--border); padding: 20px 14px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .cp-nav { display: grid; gap: 4px; margin-top: 20px; }
    .cp-nav button {
      display: flex; align-items: center; justify-content: space-between; width: 100%;
      padding: 9px 12px; border-radius: var(--radius-ctrl); border: 1px solid transparent;
      background: transparent; color: var(--muted); font-size: 13px; font-weight: 500;
      cursor: pointer; text-align: left; font-family: inherit;
    }
    .cp-nav button:hover { color: var(--ink); background: rgba(255,255,255,0.04); }
    .cp-nav button.active {
      color: var(--ink); background: rgba(16, 185, 129, 0.12);
      border-color: rgba(16, 185, 129, 0.28);
    }
    .cp-main { display: flex; flex-direction: column; min-width: 0; }
    .cp-top {
      height: 60px; border-bottom: 1px solid var(--border); padding: 0 24px;
      display: flex; align-items: center; justify-content: space-between; background: rgba(9,9,11,0.9);
      position: sticky; top: 0; z-index: 20; backdrop-filter: blur(10px);
    }
    .cp-body { padding: 24px; max-width: 1400px; width: 100%; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 14px; margin-bottom: 22px; }
    .kpi { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-card); padding: 16px; }
    .kpi-label { font-size: 12px; color: var(--muted); margin-bottom: 6px; }
    .kpi-val { font-size: 26px; font-weight: 700; letter-spacing: -0.025em; font-family: var(--mono); }
    .tbl-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: var(--radius-card); background: var(--surface); }
    table { width: 100%; border-collapse: collapse; font-size: 13px; text-align: left; }
    th { padding: 10px 14px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); border-bottom: 1px solid var(--border); background: #0f0f13; white-space: nowrap; }
    td { padding: 11px 14px; border-bottom: 1px solid rgba(255,255,255,0.05); vertical-align: middle; }
    tr:last-child td { border-bottom: none; }
    .modal-bg {
      position: fixed; inset: 0; background: rgba(0,0,0,0.72); z-index: 60;
      display: flex; align-items: center; justify-content: center; padding: 20px;
    }
    .modal-box {
      width: 100%; max-width: 520px; max-height: 90dvh; overflow-y: auto;
      background: var(--surface); border: 1px solid var(--border-strong); border-radius: var(--radius-card); padding: 22px;
    }
    @media (max-width: 900px) {
      .cp-shell { grid-template-columns: 1fr; }
      .cp-side { display: none; }
      .cp-side.open { display: flex; position: fixed; inset: 0 auto 0 0; width: 250px; z-index: 50; }
    }
  </style>
</head>
<body x-data="controlPlane()" x-init="init()">
  <div class="cp-shell">
    <aside class="cp-side" :class="{ open: mobileMenu }">
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between">
          <a href="/" class="brand"><span class="brand-mark">${ZUUP_LOGO_SVG}</span><span>Zuup Admin</span></a>
          <button class="btn btn-secondary" style="padding:4px 8px;display:none" x-show="mobileMenu" @click="mobileMenu=false">Close</button>
        </div>
        <nav class="cp-nav">
          <button :class="{ active: tab === 'overview' }" @click="setTab('overview')"><span>Overview</span><span class="mono">01</span></button>
          <button :class="{ active: tab === 'oauth' }" @click="setTab('oauth')"><span>OAuth &amp; OIDC</span><span class="mono" x-text="oauthApps.length">0</span></button>
          <button :class="{ active: tab === 'users' }" @click="setTab('users')"><span>Users &amp; RBAC</span><span class="mono" x-text="metrics.totalUsers || 0">0</span></button>
          <button :class="{ active: tab === 'payments' }" @click="setTab('payments')"><span>Payments &amp; Links</span><span class="mono" x-text="metrics.totalPayments || 0">0</span></button>
          <button :class="{ active: tab === 'kyc' }" @click="setTab('kyc')"><span>KYC Verifications</span><span class="mono" x-text="metrics.kycVerifiedCount || 0">0</span></button>
          <button :class="{ active: tab === 'tables' }" @click="setTab('tables')"><span>Database Explorer</span><span class="mono" x-text="tables.length">0</span></button>
          <button :class="{ active: tab === 'sql' }" @click="setTab('sql')"><span>SQL Runner</span><span class="mono">pg</span></button>
          <button :class="{ active: tab === 'logs' }" @click="setTab('logs')"><span>Audit Logs</span><span class="mono" x-text="logs.length">0</span></button>
          <button :class="{ active: tab === 'infra' }" @click="setTab('infra')"><span>Cloudflare Edge</span><span class="mono" x-text="infra.colo || 'edge'">edge</span></button>
        </nav>
      </div>
      <div style="border-top:1px solid var(--border);padding-top:14px;display:grid;gap:8px">
        <div class="mono" style="font-size:11px;color:var(--muted);overflow:hidden;text-overflow:ellipsis" x-text="adminEmail"></div>
        <a href="/api/logout?redirect_to=https://zuup.dev" class="btn btn-secondary btn-block">Sign Out</a>
      </div>
    </aside>

    <div class="cp-main">
      <header class="cp-top">
        <div style="display:flex;align-items:center;gap:12px">
          <button class="btn btn-secondary" @click="mobileMenu = !mobileMenu" style="padding:6px 10px">Menu</button>
          <strong style="font-size:15px" x-text="tabTitles[tab]"></strong>
        </div>
        <div style="display:flex;align-items:center;gap:10px">
          <span class="badge"><span class="dot"></span><span x-text="metrics.databaseLatency || 'Checking'"></span></span>
          <button class="btn btn-secondary" @click="refreshActive()">Refresh</button>
        </div>
      </header>

      <div class="cp-body">
        <template x-if="toast.message">
          <div class="alert" :class="toast.ok ? 'alert-ok' : 'alert-err'" x-text="toast.message" style="margin-bottom:18px"></div>
        </template>

        <!-- OVERVIEW -->
        <section x-show="tab === 'overview'">
          <div class="kpi-grid">
            <div class="kpi"><div class="kpi-label">Registered Users</div><div class="kpi-val" x-text="metrics.totalUsers ?? 0"></div></div>
            <div class="kpi"><div class="kpi-label">Revenue Volume (INR)</div><div class="kpi-val" x-text="'₹' + (metrics.totalVolume ?? 0)"></div></div>
            <div class="kpi"><div class="kpi-label">KYC Verified</div><div class="kpi-val" x-text="metrics.kycVerifiedCount ?? 0"></div></div>
            <div class="kpi"><div class="kpi-label">OAuth Apps</div><div class="kpi-val" x-text="oauthApps.length"></div></div>
            <div class="kpi"><div class="kpi-label">Payment Links</div><div class="kpi-val" x-text="metrics.paymentLinksCount ?? 0"></div></div>
          </div>

          <div class="card" style="margin-bottom:20px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
              <h2 style="margin:0;font-size:16px">Recent Edge Audit Events</h2>
              <button class="btn btn-secondary" @click="setTab('logs')">View All Logs</button>
            </div>
            <div class="tbl-wrap">
              <table>
                <thead><tr><th>Time</th><th>Action</th><th>Client / Origin</th><th>User</th><th>Status</th><th>IP</th></tr></thead>
                <tbody>
                  <template x-for="l in logs.slice(0, 12)" :key="l.id">
                    <tr>
                      <td class="mono" x-text="fmtDate(l.created_at)"></td>
                      <td class="mono" x-text="l.action"></td>
                      <td x-text="l.client_name || l.app_origin || 'direct'"></td>
                      <td x-text="l.user_email || '—'"></td>
                      <td><span class="badge" :class="l.status === 'success' ? '' : 'badge-err'" x-text="l.status"></span></td>
                      <td class="mono" x-text="l.ip_address || l.ip || '—'"></td>
                    </tr>
                  </template>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- OAUTH & OIDC -->
        <section x-show="tab === 'oauth'">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px">
            <div>
              <h2 style="margin:0 0 4px;font-size:18px">OAuth 2.0 &amp; OIDC Registry</h2>
              <p style="margin:0;color:var(--muted);font-size:13px">Discovery: <code class="mono">https://auth.zuup.dev/.well-known/openid-configuration</code></p>
            </div>
            <button class="btn btn-primary" @click="modal = { type: 'createOAuth', data: { app_name: '', allowed_origins: '', allowed_redirect_uris: '', is_public: false } }">Create OAuth App</button>
          </div>

          <div class="tbl-wrap">
            <table>
              <thead><tr><th>Client ID</th><th>Name</th><th>Source</th><th>Mode</th><th>Redirect URIs</th><th>Actions</th></tr></thead>
              <tbody>
                <template x-for="app in oauthApps" :key="app.client_id">
                  <tr>
                    <td class="mono" x-text="app.client_id"></td>
                    <td x-text="app.name"></td>
                    <td><span class="badge" x-text="app.source || 'builtin'"></span></td>
                    <td class="mono" x-text="app.is_public ? 'PKCE Public' : 'Confidential'"></td>
                    <td class="mono" style="max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" x-text="(app.allowed_redirect_uris || []).join(', ') || (app.allowed_origins || []).join(', ')"></td>
                    <td>
                      <div style="display:flex;gap:8px" x-show="app.source === 'kv'">
                        <button class="btn btn-secondary" @click="rotateOAuthSecret(app.client_id)">Rotate Secret</button>
                        <button class="btn btn-danger" @click="deleteOAuthApp(app.client_id)">Revoke</button>
                      </div>
                      <span class="mono" style="font-size:12px;color:var(--muted)" x-show="app.source !== 'kv'">Managed</span>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </section>

        <!-- USERS & RBAC -->
        <section x-show="tab === 'users'">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px">
            <input type="search" x-model="userQuery" placeholder="Filter users by email or ID..." style="max-width:320px;padding:9px 12px;border-radius:6px;background:#0c0c0f;border:1px solid var(--border-strong);color:var(--ink)" />
            <button class="btn btn-primary" @click="modal = { type: 'createUser', data: { email: '', password: '', full_name: '', role: 'user' } }">Create User</button>
          </div>
          <div class="tbl-wrap">
            <table>
              <thead><tr><th>Email</th><th>Name</th><th>Role</th><th>KYC</th><th>Created</th><th>Actions</th></tr></thead>
              <tbody>
                <template x-for="u in filteredUsers()" :key="u.id">
                  <tr>
                    <td class="mono" x-text="u.email"></td>
                    <td x-text="u.user_metadata?.full_name || u.user_metadata?.name || '—'"></td>
                    <td><span class="badge" :class="u.app_metadata?.role === 'admin' ? '' : 'badge-warn'" x-text="u.app_metadata?.role || 'member'"></span></td>
                    <td x-text="u.user_metadata?.aadhaar_verified ? 'Verified' : 'Unverified'"></td>
                    <td class="mono" x-text="fmtDate(u.created_at)"></td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap">
                        <button class="btn btn-secondary" @click="toggleUserAdmin(u)" x-text="u.app_metadata?.role === 'admin' ? 'Revoke Admin' : 'Make Admin'"></button>
                        <button class="btn btn-secondary" @click="modal = { type: 'resetPassword', data: { userId: u.id, email: u.email, password: '' } }">Reset Password</button>
                        <button class="btn btn-danger" @click="deleteUser(u)">Delete</button>
                      </div>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </section>

        <!-- PAYMENTS -->
        <section x-show="tab === 'payments'">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
            <h2 style="margin:0;font-size:18px">Razorpay Transactions &amp; Payment Links</h2>
            <button class="btn btn-primary" @click="modal = { type: 'createPayLink', data: { title: '', amount: '', client_name: 'Zuup', customer_email: '' } }">Create Payment Link</button>
          </div>
          <div class="tbl-wrap" style="margin-bottom:20px">
            <table>
              <thead><tr><th>Title</th><th>Amount</th><th>Status</th><th>Short URL</th><th>Created</th></tr></thead>
              <tbody>
                <template x-for="l in paymentLinks" :key="l.id">
                  <tr>
                    <td x-text="l.title || l.description || 'Payment Link'"></td>
                    <td class="mono" x-text="(l.currency || 'INR') + ' ' + l.amount"></td>
                    <td><span class="badge" x-text="l.status || 'created'"></span></td>
                    <td><a :href="l.short_url" target="_blank" style="color:var(--accent)" class="mono" x-text="l.short_url"></a></td>
                    <td class="mono" x-text="fmtDate(l.created_at)"></td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
          <div class="tbl-wrap">
            <table>
              <thead><tr><th>Payment ID</th><th>Amount</th><th>Customer</th><th>App</th><th>Status</th><th>Time</th></tr></thead>
              <tbody>
                <template x-for="p in payments" :key="p.id">
                  <tr>
                    <td class="mono" x-text="p.payment_id || p.id"></td>
                    <td class="mono" x-text="(p.currency || 'INR') + ' ' + p.amount"></td>
                    <td x-text="p.customer_email || 'anonymous'"></td>
                    <td x-text="p.client_name || 'Zuup'"></td>
                    <td><span class="badge" x-text="p.status"></span></td>
                    <td class="mono" x-text="fmtDate(p.created_at)"></td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </section>

        <!-- KYC -->
        <section x-show="tab === 'kyc'">
          <h2 style="margin:0 0 16px;font-size:18px">Meri Pehchaan / DigiLocker Verifications</h2>
          <div class="tbl-wrap">
            <table>
              <thead><tr><th>Verified Name</th><th>Masked Aadhaar</th><th>Email</th><th>Provider</th><th>Verified At</th></tr></thead>
              <tbody>
                <template x-for="k in kycLogs" :key="k.id || k.user_id">
                  <tr>
                    <td x-text="k.verified_name || k.aadhaar_name || 'Verified'"></td>
                    <td class="mono" x-text="k.masked_aadhaar || k.aadhaar_masked || 'XXXX'"></td>
                    <td x-text="k.email || k.user_email || '—'"></td>
                    <td class="mono" x-text="k.provider || 'meripehchaan'"></td>
                    <td class="mono" x-text="fmtDate(k.verified_at)"></td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </section>

        <!-- TABLES -->
        <section x-show="tab === 'tables'">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px">
            <div style="display:flex;align-items:center;gap:10px">
              <select x-model="selectedTable" @change="loadTableRows()" style="padding:9px 12px;border-radius:6px;background:#0c0c0f;border:1px solid var(--border-strong);color:var(--ink)">
                <template x-for="t in tables" :key="t.name"><option :value="t.name" x-text="t.name"></option></template>
              </select>
              <span class="mono" style="font-size:12px;color:var(--muted)" x-text="tableTotal + ' total rows'"></span>
            </div>
            <button class="btn btn-primary" @click="openInsertRow()">Insert Row</button>
          </div>
          <div class="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <template x-for="col in tableColumns()" :key="col"><th x-text="col"></th></template>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                <template x-for="(row, idx) in tableRows" :key="idx">
                  <tr>
                    <template x-for="col in tableColumns()" :key="col"><td class="mono" style="max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" x-text="formatCell(row[col])"></td></template>
                    <td>
                      <div style="display:flex;gap:6px">
                        <button class="btn btn-secondary" @click="openEditRow(row)">Edit</button>
                        <button class="btn btn-danger" @click="deleteRow(row)">Delete</button>
                      </div>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </section>

        <!-- SQL RUNNER -->
        <section x-show="tab === 'sql'">
          <div class="card" style="margin-bottom:18px">
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px">
              <button class="btn btn-secondary" @click="sqlQuery='SELECT tablename FROM pg_tables WHERE schemaname = \\'public\\' ORDER BY tablename'">List Public Tables</button>
              <button class="btn btn-secondary" @click="sqlQuery='SELECT action, status, count(*) FROM public.auth_audit_logs GROUP BY 1,2 ORDER BY 3 DESC LIMIT 20'">Audit Summary</button>
              <button class="btn btn-secondary" @click="sqlQuery='SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = \\'public\\' ORDER BY tablename'">RLS Coverage</button>
            </div>
            <div class="field">
              <label for="sql-input">SQL Query (PostgreSQL via exec_sql RPC)</label>
              <textarea id="sql-input" class="mono" rows="5" x-model="sqlQuery" placeholder="SELECT now()"></textarea>
            </div>
            <button class="btn btn-primary" @click="runSql()">Execute SQL</button>
          </div>
          <pre class="mono card" style="overflow:auto;font-size:12px" x-text="sqlOutput"></pre>
        </section>

        <!-- AUDIT LOGS -->
        <section x-show="tab === 'logs'">
          <h2 style="margin:0 0 16px;font-size:18px">Full Authentication &amp; Edge Audit Logs</h2>
          <div class="tbl-wrap">
            <table>
              <thead><tr><th>Time</th><th>Action</th><th>Client</th><th>Email</th><th>Status</th><th>Country / IP</th></tr></thead>
              <tbody>
                <template x-for="l in logs" :key="l.id">
                  <tr>
                    <td class="mono" x-text="fmtDate(l.created_at)"></td>
                    <td class="mono" x-text="l.action"></td>
                    <td x-text="l.client_name"></td>
                    <td x-text="l.user_email || '—'"></td>
                    <td><span class="badge" :class="l.status === 'success' ? '' : 'badge-err'" x-text="l.status"></span></td>
                    <td class="mono" x-text="(l.country || '—') + ' · ' + (l.ip_address || l.ip || '—')"></td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </section>

        <!-- CLOUDFLARE EDGE & INFRASTRUCTURE -->
        <section x-show="tab === 'infra'">
          <div class="grid-2" style="margin-bottom:20px">
            <div class="card">
              <h2 style="margin:0 0 14px;font-size:16px">Worker Bindings &amp; Secret Presence</h2>
              <div style="display:grid;gap:8px">
                <template x-for="b in (infra.bindings || [])" :key="b.name">
                  <div style="display:flex;justify-content:space-between;padding:8px 10px;background:#0c0c10;border:1px solid var(--border);border-radius:6px">
                    <span class="mono" style="font-size:13px" x-text="b.name"></span>
                    <span class="badge" :class="b.configured ? '' : 'badge-warn'" x-text="b.configured ? 'Configured' : 'Missing'"></span>
                  </div>
                </template>
              </div>
            </div>
            <div class="card">
              <h2 style="margin:0 0 14px;font-size:16px">Cloudflare Ecosystem Endpoint Probes</h2>
              <div style="display:grid;gap:8px">
                <template x-for="p in (infra.probes || [])" :key="p.url">
                  <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:#0c0c10;border:1px solid var(--border);border-radius:6px">
                    <a :href="p.url" target="_blank" class="mono" style="font-size:12px;color:var(--ink)" x-text="p.url"></a>
                    <span class="badge" :class="p.ok ? '' : 'badge-err'" x-text="p.status + ' · ' + p.ms + 'ms'"></span>
                  </div>
                </template>
              </div>
            </div>
          </div>
          <template x-if="infra.cloudflareAnalytics">
            <div class="card">
              <h2 style="margin:0 0 10px;font-size:16px">Cloudflare Zone 24h Traffic</h2>
              <pre class="mono" style="margin:0;font-size:12px" x-text="JSON.stringify(infra.cloudflareAnalytics, null, 2)"></pre>
            </div>
          </template>
        </section>
      </div>
    </div>
  </div>

  <!-- MODAL -->
  <div class="modal-bg" x-show="modal" x-cloak @click.self="modal = null">
    <div class="modal-box" x-show="modal">
      <template x-if="modal?.type === 'createOAuth'">
        <form @submit.prevent="submitCreateOAuth()">
          <h3 style="margin:0 0 16px">Create OAuth 2.0 / OIDC Client</h3>
          <div class="field"><label>Application Name</label><input x-model="modal.data.app_name" required placeholder="Zuup Events" /></div>
          <div class="field"><label>Allowed Origins (comma separated)</label><input x-model="modal.data.allowed_origins" required placeholder="https://events.zuup.dev, https://zuup.dev" /></div>
          <div class="field"><label>Allowed Redirect URIs (comma separated)</label><input x-model="modal.data.allowed_redirect_uris" placeholder="https://events.zuup.dev/callback" /></div>
          <div class="field"><label><input type="checkbox" x-model="modal.data.is_public" style="width:auto;margin-right:8px" />Public SPA (PKCE allowed without client_secret)</label></div>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button type="button" class="btn btn-secondary" @click="modal=null">Cancel</button>
            <button type="submit" class="btn btn-primary">Create App</button>
          </div>
        </form>
      </template>

      <template x-if="modal?.type === 'secretNotice'">
        <div>
          <h3 style="margin:0 0 12px">Copy Client Secret Now</h3>
          <p style="margin:0 0 12px;color:var(--muted);font-size:13px">Store this securely — it will be masked in future listings.</p>
          <pre class="mono" style="padding:12px;background:#09090c;border:1px solid var(--border);border-radius:6px;font-size:12px;overflow:auto" x-text="JSON.stringify(modal.data, null, 2)"></pre>
          <button class="btn btn-primary btn-block" @click="modal=null">Done</button>
        </div>
      </template>

      <template x-if="modal?.type === 'createUser'">
        <form @submit.prevent="submitCreateUser()">
          <h3 style="margin:0 0 16px">Create User</h3>
          <div class="field"><label>Email</label><input type="email" x-model="modal.data.email" required /></div>
          <div class="field"><label>Password</label><input type="password" minlength="6" x-model="modal.data.password" required /></div>
          <div class="field"><label>Full Name</label><input x-model="modal.data.full_name" /></div>
          <div class="field"><label>Role</label><select x-model="modal.data.role"><option value="user">user</option><option value="admin">admin</option></select></div>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button type="button" class="btn btn-secondary" @click="modal=null">Cancel</button>
            <button type="submit" class="btn btn-primary">Create</button>
          </div>
        </form>
      </template>

      <template x-if="modal?.type === 'resetPassword'">
        <form @submit.prevent="submitResetPassword()">
          <h3 style="margin:0 0 16px">Reset User Password</h3>
          <div class="field"><label>Email</label><input type="email" x-model="modal.data.email" readonly /></div>
          <div class="field"><label>New Password (leave empty to send recovery email)</label><input type="password" x-model="modal.data.password" /></div>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button type="button" class="btn btn-secondary" @click="modal=null">Cancel</button>
            <button type="submit" class="btn btn-primary">Apply</button>
          </div>
        </form>
      </template>

      <template x-if="modal?.type === 'createPayLink'">
        <form @submit.prevent="submitPayLink()">
          <h3 style="margin:0 0 16px">Create Razorpay Payment Link</h3>
          <div class="field"><label>Title / Purpose</label><input x-model="modal.data.title" required placeholder="Zuup Pass" /></div>
          <div class="field"><label>Amount (INR)</label><input type="number" min="1" step="0.01" x-model="modal.data.amount" required /></div>
          <div class="field"><label>Customer Email (optional)</label><input type="email" x-model="modal.data.customer_email" /></div>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button type="button" class="btn btn-secondary" @click="modal=null">Cancel</button>
            <button type="submit" class="btn btn-primary">Generate Link</button>
          </div>
        </form>
      </template>

      <template x-if="modal?.type === 'rowJson'">
        <form @submit.prevent="submitRowJson()">
          <h3 style="margin:0 0 16px" x-text="modal.data.editing ? 'Edit Row' : 'Insert Row'"></h3>
          <div class="field"><label>JSON Record</label><textarea class="mono" rows="10" x-model="modal.data.json"></textarea></div>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button type="button" class="btn btn-secondary" @click="modal=null">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Row</button>
          </div>
        </form>
      </template>
    </div>
  </div>

<script>
function controlPlane() {
  return {
    tab: 'overview',
    mobileMenu: false,
    adminEmail: 'jagrit@zuup.dev',
    toast: { message: '', ok: true },
    metrics: {},
    oauthApps: [],
    users: [],
    userQuery: '',
    payments: [],
    paymentLinks: [],
    kycLogs: [],
    tables: [],
    selectedTable: '',
    tableRows: [],
    tableTotal: 0,
    sqlQuery: "SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    sqlOutput: 'Ready.',
    logs: [],
    infra: {},
    modal: null,
    tabTitles: {
      overview: 'Control Plane Overview',
      oauth: 'OAuth 2.0 & OIDC Applications',
      users: 'User Directory & RBAC',
      payments: 'Payments & Razorpay Links',
      kyc: 'DigiLocker KYC Verifications',
      tables: 'Supabase Table Explorer',
      sql: 'SQL Query Runner',
      logs: 'Security Audit Logs',
      infra: 'Cloudflare Edge & Infrastructure'
    },
    notify(message, ok = true) {
      this.toast = { message, ok };
      setTimeout(() => { if (this.toast.message === message) this.toast = { message: '', ok: true }; }, 4500);
    },
    fmtDate(iso) {
      if (!iso) return '—';
      try { return new Date(iso).toISOString().replace('T', ' ').slice(0, 16); } catch { return iso; }
    },
    formatCell(v) {
      if (v === null || v === undefined) return 'null';
      return typeof v === 'object' ? JSON.stringify(v) : String(v);
    },
    async init() {
      try {
        const s = await fetch('/api/admin/auth-status', { credentials: 'include' }).then(r => r.json());
        if (s.email) this.adminEmail = s.email;
      } catch {}
      await this.refreshActive();
    },
    setTab(t) {
      this.tab = t;
      this.mobileMenu = false;
      this.refreshActive();
    },
    async api(path, opts = {}) {
      const res = await fetch(path, { credentials: 'include', ...opts });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');
      return data;
    },
    async refreshActive() {
      try {
        if (this.tab === 'overview') {
          const [m, l, oa] = await Promise.all([
            this.api('/api/admin/metrics'),
            this.api('/api/admin/logs'),
            this.api('/api/admin/oauth-apps')
          ]);
          this.metrics = m;
          this.logs = l.logs || [];
          this.oauthApps = oa.apps || [];
        } else if (this.tab === 'oauth') {
          const d = await this.api('/api/admin/oauth-apps');
          this.oauthApps = d.apps || [];
        } else if (this.tab === 'users') {
          const d = await this.api('/api/admin/users');
          this.users = d.users || [];
        } else if (this.tab === 'payments') {
          const [p, pl] = await Promise.all([this.api('/api/admin/payments'), this.api('/api/admin/payment-links')]);
          this.payments = p.payments || [];
          this.paymentLinks = pl.links || [];
        } else if (this.tab === 'kyc') {
          const d = await this.api('/api/admin/kyc');
          this.kycLogs = d.kyc_logs || [];
        } else if (this.tab === 'tables') {
          const d = await this.api('/api/admin/tables');
          this.tables = d.tables || [];
          if (!this.selectedTable && this.tables.length) this.selectedTable = this.tables[0].name;
          if (this.selectedTable) await this.loadTableRows();
        } else if (this.tab === 'logs') {
          const d = await this.api('/api/admin/logs');
          this.logs = d.logs || [];
        } else if (this.tab === 'infra') {
          this.infra = await this.api('/api/admin/infra');
        }
      } catch (e) {
        this.notify(e.message, false);
      }
    },
    filteredUsers() {
      const q = this.userQuery.trim().toLowerCase();
      if (!q) return this.users;
      return this.users.filter(u => (u.email || '').toLowerCase().includes(q) || (u.id || '').toLowerCase().includes(q));
    },
    async submitCreateOAuth() {
      try {
        const d = this.modal.data;
        const res = await this.api('/api/admin/oauth-apps', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            app_name: d.app_name,
            allowed_origins: d.allowed_origins.split(',').map(s => s.trim()).filter(Boolean),
            allowed_redirect_uris: d.allowed_redirect_uris.split(',').map(s => s.trim()).filter(Boolean),
            is_public: Boolean(d.is_public)
          })
        });
        this.modal = { type: 'secretNotice', data: res };
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    async rotateOAuthSecret(clientId) {
      try {
        const res = await this.api('/api/admin/oauth-apps/rotate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ client_id: clientId })
        });
        this.modal = { type: 'secretNotice', data: res };
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    async deleteOAuthApp(clientId) {
      if (!confirm('Revoke OAuth client ' + clientId + '?')) return;
      try {
        await this.api('/api/admin/oauth-apps/' + encodeURIComponent(clientId), { method: 'DELETE' });
        this.notify('Revoked ' + clientId);
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    async submitCreateUser() {
      try {
        await this.api('/api/admin/users/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.modal.data)
        });
        this.modal = null;
        this.notify('User created');
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    async toggleUserAdmin(user) {
      const nextRole = user.app_metadata?.role === 'admin' ? null : 'admin';
      try {
        await this.api('/api/admin/users/role', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: user.id, role: nextRole })
        });
        this.notify('Updated role for ' + user.email);
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    async submitResetPassword() {
      try {
        const d = this.modal.data;
        await this.api('/api/admin/users/update-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: d.userId, email: d.email, password: d.password || undefined, send_email: !d.password })
        });
        this.modal = null;
        this.notify('Password action completed');
      } catch (e) { this.notify(e.message, false); }
    },
    async deleteUser(user) {
      if (!confirm('Delete user ' + user.email + '?')) return;
      try {
        await this.api('/api/admin/users/' + encodeURIComponent(user.id), { method: 'DELETE' });
        this.notify('Deleted user');
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    async submitPayLink() {
      try {
        await this.api('/api/admin/payments/create-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.modal.data)
        });
        this.modal = null;
        this.notify('Payment link created');
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    async loadTableRows() {
      if (!this.selectedTable) return;
      try {
        const d = await this.api('/api/admin/tables/data?table=' + encodeURIComponent(this.selectedTable));
        this.tableRows = d.rows || [];
        this.tableTotal = d.total ?? this.tableRows.length;
      } catch (e) { this.notify(e.message, false); }
    },
    tableColumns() {
      if (this.tableRows.length) return Object.keys(this.tableRows[0]);
      const meta = this.tables.find(t => t.name === this.selectedTable);
      return (meta?.columns || []).map(c => c.name);
    },
    openInsertRow() {
      this.modal = { type: 'rowJson', data: { editing: false, json: '{}' } };
    },
    openEditRow(row) {
      this.modal = { type: 'rowJson', data: { editing: true, pk: row.id, json: JSON.stringify(row, null, 2) } };
    },
    async submitRowJson() {
      try {
        const parsed = JSON.parse(this.modal.data.json);
        const endpoint = this.modal.data.editing ? '/api/admin/tables/update' : '/api/admin/tables/insert';
        const body = this.modal.data.editing
          ? { table: this.selectedTable, primaryKey: 'id', primaryKeyValue: this.modal.data.pk, data: parsed }
          : { table: this.selectedTable, record: parsed };
        await this.api(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        this.modal = null;
        this.notify('Saved row');
        await this.loadTableRows();
      } catch (e) { this.notify(e.message, false); }
    },
    async deleteRow(row) {
      if (!row.id || !confirm('Delete row ' + row.id + '?')) return;
      try {
        await this.api('/api/admin/tables/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ table: this.selectedTable, primaryKey: 'id', primaryKeyValue: row.id })
        });
        this.notify('Row deleted');
        await this.loadTableRows();
      } catch (e) { this.notify(e.message, false); }
    },
    async runSql() {
      try {
        const d = await this.api('/api/admin/sql', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: this.sqlQuery })
        });
        this.sqlOutput = JSON.stringify(d, null, 2);
      } catch (e) {
        this.sqlOutput = 'ERROR: ' + e.message;
      }
    }
  };
}
</script>
</body>
</html>`;
}
