import { BASE_CSS, ZUUP_LOGO_SVG } from './shell';

export function renderAdminConsole(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Zuup Control Plane — dash.zuup.dev</title>
  <script src="https://cdn.jsdelivr.net/npm/alpinejs@3.14.8/dist/cdn.min.js" defer></script>
  <style>
    [x-cloak] { display: none !important; }
    ${BASE_CSS}
    body { display: flex; min-height: 100dvh; overflow-x: hidden; background: #070709; }
    .cp-shell { display: grid; grid-template-columns: 248px 1fr; width: 100%; min-height: 100dvh; }
    .cp-side {
      background: #0c0c10; border-right: 1px solid var(--border); padding: 20px 14px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .cp-nav { display: grid; gap: 4px; margin-top: 20px; }
    .cp-nav button {
      display: flex; align-items: center; justify-content: space-between; width: 100%;
      padding: 9px 12px; border-radius: var(--radius-ctrl); border: 1px solid transparent;
      background: transparent; color: var(--muted); font-size: 13px; font-weight: 500;
      cursor: pointer; text-align: left; font-family: inherit; transition: all 120ms ease;
    }
    .cp-nav button:hover { color: var(--ink); background: rgba(255,255,255,0.04); }
    .cp-nav button.active {
      color: var(--ink); background: rgba(16, 185, 129, 0.12);
      border-color: rgba(16, 185, 129, 0.3);
    }
    .cp-main { display: flex; flex-direction: column; min-width: 0; }
    .cp-top {
      height: 60px; border-bottom: 1px solid var(--border); padding: 0 24px;
      display: flex; align-items: center; justify-content: space-between; background: rgba(9,9,11,0.92);
      position: sticky; top: 0; z-index: 20; backdrop-filter: blur(12px);
    }
    .cp-body { padding: 24px; max-width: 1440px; width: 100%; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 12px; margin-bottom: 22px; }
    .kpi { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-card); padding: 16px; }
    .kpi-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); margin-bottom: 8px; }
    .kpi-val { font-size: 26px; font-weight: 700; letter-spacing: -0.025em; font-family: var(--mono); }
    .tbl-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: var(--radius-card); background: var(--surface); }
    table { width: 100%; border-collapse: collapse; font-size: 13px; text-align: left; }
    th { padding: 10px 14px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); border-bottom: 1px solid var(--border); background: #0f0f13; white-space: nowrap; }
    td { padding: 11px 14px; border-bottom: 1px solid rgba(255,255,255,0.05); vertical-align: middle; }
    tr:last-child td { border-bottom: none; }
    .modal-bg {
      position: fixed; inset: 0; background: rgba(0,0,0,0.74); z-index: 60;
      display: flex; align-items: center; justify-content: center; padding: 20px; backdrop-filter: blur(4px);
    }
    .modal-box {
      width: 100%; max-width: 540px; max-height: 90dvh; overflow-y: auto;
      background: var(--surface); border: 1px solid var(--border-strong); border-radius: var(--radius-card); padding: 22px;
    }
    .quick-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 20px; }
    .sub-tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
    @media (max-width: 900px) {
      .cp-shell { grid-template-columns: 1fr; }
      .cp-side { display: none; }
      .cp-side.open { display: flex; position: fixed; inset: 0 auto 0 0; width: 256px; z-index: 50; }
    }
  </style>
</head>
<body x-data="controlPlane()" x-init="init()">
  <div class="cp-shell">
    <aside class="cp-side" :class="{ open: mobileMenu }">
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between">
          <a href="/" class="brand"><span class="brand-mark">${ZUUP_LOGO_SVG}</span><span>Zuup Dash</span></a>
          <button class="btn btn-secondary" style="padding:4px 8px;display:none" x-show="mobileMenu" @click="mobileMenu=false">Close</button>
        </div>
        <nav class="cp-nav">
          <button :class="{ active: tab === 'overview' }" @click="setTab('overview')"><span>Overview</span><span class="mono">01</span></button>
          <button :class="{ active: tab === 'payments' }" @click="setTab('payments')"><span>Bills &amp; Payments</span><span class="mono" x-text="(metrics.totalPayments || 0) + (bills.length || 0)">0</span></button>
          <button :class="{ active: tab === 'kyc' }" @click="setTab('kyc')"><span>MeriPehchaan KYC</span><span class="mono" x-text="kycLinks.length || metrics.kycVerifiedCount || 0">0</span></button>
          <button :class="{ active: tab === 'users' }" @click="setTab('users')"><span>Users &amp; RBAC</span><span class="mono" x-text="metrics.totalUsers || 0">0</span></button>
          <button :class="{ active: tab === 'oauth' }" @click="setTab('oauth')"><span>OAuth &amp; OIDC</span><span class="mono" x-text="oauthApps.length">0</span></button>
          <button :class="{ active: tab === 'tables' }" @click="setTab('tables')"><span>Database Explorer</span><span class="mono" x-text="tables.length">0</span></button>
          <button :class="{ active: tab === 'sql' }" @click="setTab('sql')"><span>SQL Runner</span><span class="mono">pg</span></button>
          <button :class="{ active: tab === 'logs' }" @click="setTab('logs')"><span>Audit Logs</span><span class="mono" x-text="logs.length">0</span></button>
          <button :class="{ active: tab === 'infra' }" @click="setTab('infra')"><span>Cloudflare Edge</span><span class="mono" x-text="infra.colo || 'edge'">edge</span></button>
          <button :class="{ active: tab === 'toolbox' }" @click="setTab('toolbox')"><span>Toolbox</span><span class="mono" x-text="toolboxItems.length">0</span></button>
        </nav>
      </div>
      <div style="border-top:1px solid var(--border);padding-top:14px;display:grid;gap:8px">
        <div class="mono" style="font-size:11px;color:var(--muted);overflow:hidden;text-overflow:ellipsis" x-text="adminEmail"></div>
        <a href="https://auth.zuup.dev/account" class="btn btn-secondary btn-block">My Account &amp; Passkeys</a>
        <a href="https://auth.zuup.dev/api/logout?redirect_to=https://zuup.dev" class="btn btn-secondary btn-block">Sign Out</a>
      </div>
    </aside>

    <div class="cp-main">
      <header class="cp-top">
        <div style="display:flex;align-items:center;gap:12px">
          <button class="btn btn-secondary" @click="mobileMenu = !mobileMenu" style="padding:6px 10px">Menu</button>
          <strong style="font-size:15px" x-text="tabTitles[tab]"></strong>
        </div>
        <div style="display:flex;align-items:center;gap:10px">
          <span class="badge"><span class="dot"></span><span x-text="metrics.databaseLatency || 'Live Edge'"></span></span>
          <button class="btn btn-secondary" @click="refreshActive()">Refresh</button>
        </div>
      </header>

      <div class="cp-body">
        <template x-if="toast.message">
          <div class="alert" :class="toast.ok ? 'alert-ok' : 'alert-err'" x-text="toast.message" style="margin-bottom:18px"></div>
        </template>

        <template x-if="generatedUrlBox">
          <div class="card" style="margin-bottom:20px;border-color:rgba(16,185,129,0.45);background:rgba(16,185,129,0.06)">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
              <div>
                <div class="mono" style="font-size:11px;color:var(--accent);text-transform:uppercase" x-text="generatedUrlBox.title"></div>
                <div class="mono" style="font-size:13px;word-break:break-all;margin-top:4px" x-text="generatedUrlBox.url"></div>
              </div>
              <div style="display:flex;gap:8px">
                <button class="btn btn-primary" @click="copyText(generatedUrlBox.url)">Copy Link</button>
                <a :href="generatedUrlBox.url" target="_blank" class="btn btn-secondary">Open</a>
                <button class="btn btn-secondary" @click="generatedUrlBox=null">Dismiss</button>
              </div>
            </div>
          </div>
        </template>

        <!-- OVERVIEW -->
        <section x-show="tab === 'overview'">
          <div class="quick-actions">
            <button class="btn btn-primary" @click="openCreateBillModal()">Create Bill / Invoice</button>
            <button class="btn btn-secondary" @click="openCreatePayLinkModal()">Generate Payment Link</button>
            <button class="btn btn-secondary" @click="openCreateKycLinkModal()">Send One-Time KYC Link</button>
            <button class="btn btn-secondary" @click="modal = { type: 'createUser', data: { email: '', password: '', full_name: '', role: 'user' } }">Add User</button>
            <a href="https://auth.zuup.dev/join" target="_blank" class="btn btn-secondary">Open Join Portal</a>
          </div>

          <div class="kpi-grid">
            <div class="kpi"><div class="kpi-label">Registered Users</div><div class="kpi-val" x-text="metrics.totalUsers ?? 0"></div></div>
            <div class="kpi"><div class="kpi-label">Revenue Volume</div><div class="kpi-val" x-text="'₹' + (metrics.totalVolume ?? 0)"></div></div>
            <div class="kpi"><div class="kpi-label">KYC Verified</div><div class="kpi-val" x-text="metrics.kycVerifiedCount ?? 0"></div></div>
            <div class="kpi"><div class="kpi-label">Pending KYC Links</div><div class="kpi-val" x-text="metrics.pendingKycLinksCount ?? 0"></div></div>
            <div class="kpi"><div class="kpi-label">Passkeys Active</div><div class="kpi-val" x-text="metrics.passkeyCount ?? 0"></div></div>
            <div class="kpi"><div class="kpi-label">Payment Links</div><div class="kpi-val" x-text="metrics.paymentLinksCount ?? 0"></div></div>
          </div>

          <div class="card" style="margin-bottom:20px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
              <h2 style="margin:0;font-size:16px">Recent Edge &amp; Security Events</h2>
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

        <!-- BILLS & PAYMENTS -->
        <section x-show="tab === 'payments'">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px">
            <div class="sub-tabs" style="margin:0">
              <button class="btn" :class="billingSub === 'bills' ? 'btn-primary' : 'btn-secondary'" @click="billingSub='bills'">Bills &amp; Invoices (<span x-text="bills.length"></span>)</button>
              <button class="btn" :class="billingSub === 'links' ? 'btn-primary' : 'btn-secondary'" @click="billingSub='links'">Payment Links (<span x-text="paymentLinks.length"></span>)</button>
              <button class="btn" :class="billingSub === 'payments' ? 'btn-primary' : 'btn-secondary'" @click="billingSub='payments'">Transactions (<span x-text="payments.length"></span>)</button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn btn-secondary" @click="openCreatePayLinkModal()">New Payment Link</button>
              <button class="btn btn-primary" @click="openCreateBillModal()">Create Bill / Invoice</button>
            </div>
          </div>

          <!-- Bills / Invoices Table -->
          <div class="tbl-wrap" x-show="billingSub === 'bills'">
            <table>
              <thead><tr><th>Invoice #</th><th>Purpose</th><th>Customer</th><th>Amount</th><th>Paid / Due</th><th>Status</th><th>URL</th></tr></thead>
              <tbody>
                <template x-if="bills.length === 0">
                  <tr><td colspan="7" style="color:var(--muted);text-align:center;padding:24px">No Razorpay invoices yet. Click "Create Bill / Invoice" to issue one.</td></tr>
                </template>
                <template x-for="b in bills" :key="b.id">
                  <tr>
                    <td class="mono" x-text="b.invoice_number"></td>
                    <td x-text="b.description"></td>
                    <td>
                      <div x-text="b.customer_name"></div>
                      <div class="mono" style="font-size:11px;color:var(--muted)" x-text="b.customer_email || b.customer_phone || ''"></div>
                    </td>
                    <td class="mono" x-text="(b.currency || 'INR') + ' ' + b.amount"></td>
                    <td class="mono" x-text="'Paid ' + b.amount_paid + ' · Due ' + b.amount_due"></td>
                    <td><span class="badge" :class="b.status === 'paid' ? '' : (b.status === 'cancelled' || b.status === 'expired' ? 'badge-err' : 'badge-warn')" x-text="b.status"></span></td>
                    <td>
                      <template x-if="b.short_url">
                        <div style="display:flex;gap:6px">
                          <a :href="b.short_url" target="_blank" class="btn btn-secondary" style="padding:4px 8px;font-size:12px">Pay Bill</a>
                          <button class="btn btn-secondary" style="padding:4px 8px;font-size:12px" @click="copyText(b.short_url)">Copy</button>
                        </div>
                      </template>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>

          <!-- Payment Links Table -->
          <div class="tbl-wrap" x-show="billingSub === 'links'">
            <table>
              <thead><tr><th>Purpose</th><th>Customer</th><th>Amount</th><th>Status</th><th>Link</th><th>Created</th></tr></thead>
              <tbody>
                <template x-if="paymentLinks.length === 0">
                  <tr><td colspan="6" style="color:var(--muted);text-align:center;padding:24px">No payment links yet. Click "New Payment Link" to generate one.</td></tr>
                </template>
                <template x-for="l in paymentLinks" :key="l.id">
                  <tr>
                    <td x-text="l.description || l.title || 'Payment Link'"></td>
                    <td class="mono" style="font-size:12px" x-text="l.customer_email || l.customer_name || '—'"></td>
                    <td class="mono" x-text="(l.currency || 'INR') + ' ' + l.amount"></td>
                    <td><span class="badge" :class="l.status === 'paid' ? '' : 'badge-warn'" x-text="l.status || 'created'"></span></td>
                    <td>
                      <div style="display:flex;gap:6px" x-show="l.short_url">
                        <a :href="l.short_url" target="_blank" class="btn btn-secondary" style="padding:4px 8px;font-size:12px">Open</a>
                        <button class="btn btn-secondary" style="padding:4px 8px;font-size:12px" @click="copyText(l.short_url)">Copy</button>
                      </div>
                    </td>
                    <td class="mono" x-text="fmtDate(l.created_at)"></td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>

          <!-- Payments Table -->
          <div class="tbl-wrap" x-show="billingSub === 'payments'">
            <table>
              <thead><tr><th>Payment ID</th><th>Amount</th><th>Customer</th><th>App / Description</th><th>Status</th><th>Time</th></tr></thead>
              <tbody>
                <template x-if="payments.length === 0">
                  <tr><td colspan="6" style="color:var(--muted);text-align:center;padding:24px">No completed or captured payments found.</td></tr>
                </template>
                <template x-for="p in payments" :key="p.id">
                  <tr>
                    <td class="mono" x-text="p.payment_id || p.id"></td>
                    <td class="mono" x-text="(p.currency || 'INR') + ' ' + p.amount"></td>
                    <td x-text="p.customer_email || p.customer_phone || 'anonymous'"></td>
                    <td x-text="p.client_name || 'Zuup'"></td>
                    <td><span class="badge" :class="p.status === 'paid' || p.status === 'captured' ? '' : 'badge-warn'" x-text="p.status"></span></td>
                    <td class="mono" x-text="fmtDate(p.created_at)"></td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </section>

        <!-- MERIPEHCHAAN KYC & ONE-TIME LINKS -->
        <section x-show="tab === 'kyc'">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px">
            <div>
              <h2 style="margin:0 0 4px;font-size:18px">MeriPehchaan Aadhaar KYC &amp; One-Time Links</h2>
              <p style="margin:0;color:var(--muted);font-size:13px">Issue single-use verification links that expire after one completed DigiLocker check.</p>
            </div>
            <button class="btn btn-primary" @click="openCreateKycLinkModal()">Create One-Time Verification Link</button>
          </div>

          <h3 style="margin:0 0 10px;font-size:14px;color:var(--muted);text-transform:uppercase;letter-spacing:0.06em">One-Time Verification Links</h3>
          <div class="tbl-wrap" style="margin-bottom:24px">
            <table>
              <thead><tr><th>Recipient</th><th>Client</th><th>Status</th><th>Expires</th><th>Actions</th></tr></thead>
              <tbody>
                <template x-if="kycLinks.length === 0">
                  <tr><td colspan="5" style="color:var(--muted);text-align:center;padding:20px">No one-time KYC links issued yet.</td></tr>
                </template>
                <template x-for="kl in kycLinks" :key="kl.id">
                  <tr>
                    <td>
                      <div x-text="kl.recipient_name || 'Any Invited User'"></div>
                      <div class="mono" style="font-size:11px;color:var(--muted)" x-text="kl.recipient_email || kl.session_id"></div>
                    </td>
                    <td x-text="kl.client_name"></td>
                    <td><span class="badge" :class="kl.status === 'verified' ? '' : (kl.status === 'expired' ? 'badge-err' : 'badge-warn')" x-text="kl.status"></span></td>
                    <td class="mono" x-text="fmtDate(kl.expires_at)"></td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap">
                        <button class="btn btn-secondary" style="padding:5px 10px;font-size:12px" @click="copyText('https://auth.zuup.dev/kyc?session_id=' + kl.session_id)">Copy KYC URL</button>
                        <button class="btn btn-secondary" style="padding:5px 10px;font-size:12px" @click="copyText('https://auth.zuup.dev/join?kyc_session=' + kl.session_id)">Copy Join URL</button>
                        <button class="btn btn-danger" style="padding:5px 10px;font-size:12px" @click="deleteKycLink(kl.id)">Revoke</button>
                      </div>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>

          <h3 style="margin:0 0 10px;font-size:14px;color:var(--muted);text-transform:uppercase;letter-spacing:0.06em">Verified DigiLocker Identity Records</h3>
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

        <!-- USERS & RBAC -->
        <section x-show="tab === 'users'">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px">
            <input type="search" x-model="userQuery" placeholder="Filter users by email or ID..." style="max-width:320px;padding:9px 12px;border-radius:6px;background:#0c0c0f;border:1px solid var(--border-strong);color:var(--ink)" />
            <button class="btn btn-primary" @click="modal = { type: 'createUser', data: { email: '', password: '', full_name: '', role: 'user' } }">Create User</button>
          </div>
          <div class="tbl-wrap">
            <table>
              <thead><tr><th>Email</th><th>Name</th><th>Role</th><th>Passkeys</th><th>KYC</th><th>Created</th><th>Actions</th></tr></thead>
              <tbody>
                <template x-for="u in filteredUsers()" :key="u.id">
                  <tr>
                    <td class="mono" x-text="u.email"></td>
                    <td x-text="u.user_metadata?.full_name || u.user_metadata?.name || '—'"></td>
                    <td><span class="badge" :class="u.app_metadata?.role === 'admin' ? '' : 'badge-warn'" x-text="u.app_metadata?.role || 'member'"></span></td>
                    <td class="mono" x-text="(u.passkey_count || 0) + ' key(s)'"></td>
                    <td><span class="badge" :class="u.user_metadata?.aadhaar_verified ? '' : 'badge-warn'" x-text="u.user_metadata?.aadhaar_verified ? 'Verified' : 'Pending'"></span></td>
                    <td class="mono" x-text="fmtDate(u.created_at)"></td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap">
                        <button class="btn btn-secondary" style="padding:5px 9px;font-size:12px" @click="toggleUserAdmin(u)" x-text="u.app_metadata?.role === 'admin' ? 'Revoke Admin' : 'Make Admin'"></button>
                        <button class="btn btn-secondary" style="padding:5px 9px;font-size:12px" @click="modal = { type: 'resetPassword', data: { userId: u.id, email: u.email, password: '' } }">Reset Password</button>
                        <button class="btn btn-secondary" style="padding:5px 9px;font-size:12px" @click="openCreateKycLinkModal(u.user_metadata?.full_name || '', u.email || '')">Send KYC Link</button>
                        <button class="btn btn-danger" style="padding:5px 9px;font-size:12px" @click="deleteUser(u)">Delete</button>
                      </div>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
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
              <button class="btn btn-secondary" @click="sqlQuery='SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = \\'public\\' ORDER BY tablename'">RLS Coverage</button>
              <button class="btn btn-secondary" @click="sqlQuery='SELECT action, status, count(*) FROM public.auth_audit_logs GROUP BY 1,2 ORDER BY 3 DESC LIMIT 20'">Audit Summary</button>
              <button class="btn btn-secondary" @click="sqlQuery='SELECT id, email, label, created_at FROM public.user_passkeys ORDER BY created_at DESC LIMIT 20'">Passkeys</button>
              <button class="btn btn-secondary" @click="sqlQuery='SELECT session_id, recipient_email, status, expires_at FROM public.kyc_verification_links ORDER BY created_at DESC LIMIT 20'">KYC Links</button>
            </div>
            <div class="field">
              <label for="sql-input">SQL Query (PostgreSQL via service_role exec_sql)</label>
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

        <!-- CLOUDFLARE EDGE -->
        <section x-show="tab === 'toolbox'">
          <div class="card" style="margin-bottom:16px">
            <h3 style="margin:0 0 12px;font-size:15px">Add Toolbox Item</h3>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:10px">
              <input class="inp" type="text" placeholder="Title *" x-model="tbForm.title" />
              <input class="inp" type="text" placeholder="Category (Programs, Hackathons, Resources, Perks)" x-model="tbForm.category" />
              <input class="inp" type="url" placeholder="Logo URL" x-model="tbForm.logo" />
              <input class="inp" type="url" placeholder="Thumbnail URL" x-model="tbForm.thumbnail" />
              <input class="inp" type="url" placeholder="Link URL *" x-model="tbForm.link" />
            </div>
            <textarea class="inp" rows="2" placeholder="Description" x-model="tbForm.description" style="width:100%;margin-bottom:10px"></textarea>
            <button class="btn btn-primary" @click="submitToolboxItem()">Add to Toolbox</button>
          </div>
          <div class="card">
            <h3 style="margin:0 0 12px;font-size:15px">Published Toolbox Items</h3>
            <template x-if="toolboxItems.length === 0">
              <div class="muted" style="font-size:13px">No toolbox items yet.</div>
            </template>
            <div style="display:grid;gap:8px">
              <template x-for="item in toolboxItems" :key="item.id">
                <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border:1px solid var(--border);border-radius:6px;gap:12px">
                  <div>
                    <div style="font-weight:600;font-size:14px" x-text="item.title"></div>
                    <div class="muted" style="font-size:12px" x-text="item.category + ' · ' + item.link"></div>
                  </div>
                  <button class="btn btn-danger" style="padding:5px 10px;font-size:12px" @click="deleteToolboxItem(item.id)">Delete</button>
                </div>
              </template>
            </div>
          </div>
        </section>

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
              <h2 style="margin:0 0 14px;font-size:16px">Zuup Ecosystem Probes</h2>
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
        </section>
      </div>
    </div>
  </div>

  <!-- MODAL -->
  <div class="modal-bg" x-show="modal" x-cloak @click.self="modal = null">
    <div class="modal-box" x-show="modal">
      <template x-if="modal?.type === 'createBill'">
        <form @submit.prevent="submitCreateBill()">
          <h3 style="margin:0 0 16px">Create Razorpay Bill / Invoice</h3>
          <div class="field"><label>Bill Title / Line Item</label><input x-model="modal.data.title" required placeholder="Zuup Infrastructure Services" /></div>
          <div class="field"><label>Amount (INR)</label><input type="number" min="1" step="0.01" x-model="modal.data.amount" required /></div>
          <div class="field"><label>Customer Name</label><input x-model="modal.data.customer_name" required placeholder="Client name" /></div>
          <div class="field"><label>Customer Email (optional, auto-emails bill)</label><input type="email" x-model="modal.data.customer_email" placeholder="client@example.com" /></div>
          <div class="field"><label>Customer Phone (optional, SMS bill)</label><input x-model="modal.data.customer_phone" placeholder="+91..." /></div>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button type="button" class="btn btn-secondary" @click="modal=null">Cancel</button>
            <button type="submit" class="btn btn-primary">Issue Bill</button>
          </div>
        </form>
      </template>

      <template x-if="modal?.type === 'createPayLink'">
        <form @submit.prevent="submitPayLink()">
          <h3 style="margin:0 0 16px">Generate Razorpay Payment Link</h3>
          <div class="field"><label>Title / Purpose</label><input x-model="modal.data.title" required placeholder="Zuup Pass" /></div>
          <div class="field"><label>Amount (INR)</label><input type="number" min="1" step="0.01" x-model="modal.data.amount" required /></div>
          <div class="field"><label>Customer Name</label><input x-model="modal.data.customer_name" placeholder="Zuup Customer" /></div>
          <div class="field"><label>Customer Email (optional)</label><input type="email" x-model="modal.data.customer_email" /></div>
          <div class="field"><label>Customer Phone (optional)</label><input x-model="modal.data.customer_phone" /></div>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button type="button" class="btn btn-secondary" @click="modal=null">Cancel</button>
            <button type="submit" class="btn btn-primary">Generate Link</button>
          </div>
        </form>
      </template>

      <template x-if="modal?.type === 'createKycLink'">
        <form @submit.prevent="submitCreateKycLink()">
          <h3 style="margin:0 0 16px">Issue One-Time MeriPehchaan KYC Link</h3>
          <div class="field"><label>Recipient Name (optional)</label><input x-model="modal.data.recipient_name" placeholder="Applicant name" /></div>
          <div class="field"><label>Recipient Email (optional)</label><input type="email" x-model="modal.data.recipient_email" placeholder="applicant@domain.com" /></div>
          <div class="field"><label>Requesting App / Purpose</label><input x-model="modal.data.client_name" required placeholder="Zuup Verification" /></div>
          <div class="field"><label>Post-KYC Redirect URL</label><input x-model="modal.data.redirect_uri" required placeholder="https://auth.zuup.dev/join" /></div>
          <div class="field">
            <label>Expires In</label>
            <select x-model="modal.data.expires_in_hours">
              <option value="24">24 Hours</option>
              <option value="168">7 Days (Default)</option>
              <option value="720">30 Days</option>
            </select>
          </div>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button type="button" class="btn btn-secondary" @click="modal=null">Cancel</button>
            <button type="submit" class="btn btn-primary">Create One-Time Link</button>
          </div>
        </form>
      </template>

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
          <p style="margin:0 0 14px;font-size:13px;color:var(--muted)">Store this credential securely.</p>
          <div class="field"><label>Client ID</label><input class="mono" readonly :value="modal.data.client_id" /></div>
          <div class="field"><label>Client Secret</label><input class="mono" readonly :value="modal.data.client_secret" /></div>
          <button class="btn btn-primary btn-block" @click="modal=null">Done</button>
        </div>
      </template>

      <template x-if="modal?.type === 'createUser'">
        <form @submit.prevent="submitCreateUser()">
          <h3 style="margin:0 0 16px">Create User</h3>
          <div class="field"><label>Full Name</label><input x-model="modal.data.full_name" required /></div>
          <div class="field"><label>Email</label><input type="email" x-model="modal.data.email" required /></div>
          <div class="field"><label>Initial Password</label><input type="password" x-model="modal.data.password" minlength="6" required /></div>
          <div class="field"><label>Role</label><select x-model="modal.data.role"><option value="user">Member</option><option value="admin">Admin</option></select></div>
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
          <div class="field"><label>New Password (leave empty to email a recovery link)</label><input type="password" x-model="modal.data.password" placeholder="Optional direct password" /></div>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button type="button" class="btn btn-secondary" @click="modal=null">Cancel</button>
            <button type="submit" class="btn btn-primary">Apply</button>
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
    billingSub: 'bills',
    mobileMenu: false,
    adminEmail: 'jagrit@zuup.dev',
    toast: { message: '', ok: true },
    generatedUrlBox: null,
    metrics: {},
    oauthApps: [],
    users: [],
    userQuery: '',
    payments: [],
    paymentLinks: [],
    bills: [],
    kycLogs: [],
    kycLinks: [],
    tables: [],
    selectedTable: '',
    tableRows: [],
    tableTotal: 0,
    sqlQuery: "SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    sqlOutput: 'Ready.',
    logs: [],
    infra: {},
    toolboxItems: [],
    tbForm: { title: '', category: 'Programs', logo: '', thumbnail: '', description: '', link: '' },
    modal: null,
    tabTitles: {
      overview: 'Zuup Control Plane',
      payments: 'Bills, Payment Links & Razorpay Ledger',
      kyc: 'MeriPehchaan Aadhaar KYC & One-Time Links',
      users: 'User Directory, RBAC & Passkeys',
      oauth: 'OAuth 2.0 & OIDC Applications',
      tables: 'Supabase Table Explorer',
      sql: 'SQL Query Runner',
      logs: 'Security Audit Logs',
      infra: 'Cloudflare Edge & Infrastructure',
      toolbox: 'Zuup Toolbox Manager'
    },
    notify(message, ok = true) {
      this.toast = { message, ok };
      setTimeout(() => { if (this.toast.message === message) this.toast = { message: '', ok: true }; }, 5000);
    },
    async copyText(txt) {
      try {
        await navigator.clipboard.writeText(txt);
        this.notify('Copied to clipboard');
      } catch {
        this.notify('Copy failed — select and copy manually', false);
      }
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
    openCreateBillModal() {
      this.modal = { type: 'createBill', data: { title: '', amount: '', customer_name: '', customer_email: '', customer_phone: '' } };
    },
    openCreatePayLinkModal() {
      this.modal = { type: 'createPayLink', data: { title: '', amount: '', customer_name: 'Zuup Customer', customer_email: '', customer_phone: '' } };
    },
    openCreateKycLinkModal(name = '', email = '') {
      this.modal = {
        type: 'createKycLink',
        data: {
          recipient_name: name,
          recipient_email: email,
          client_name: 'Zuup Verification',
          redirect_uri: 'https://auth.zuup.dev/join',
          expires_in_hours: '168'
        }
      };
    },
    async api(path, opts = {}) {
      const res = await fetch(path, { credentials: 'include', ...opts });
      if (res.status === 401) {
        this.notify('Session expired — please sign in again.', false);
        window.location.href = 'https://auth.zuup.dev/login?redirect_to=' + encodeURIComponent(window.location.href);
        throw new Error('Session expired');
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');
      return data;
    },
    async refreshActive() {
      try {
        if (this.tab === 'overview') {
          const [m, l, oa, b, kl] = await Promise.all([
            this.api('/api/admin/metrics'),
            this.api('/api/admin/logs'),
            this.api('/api/admin/oauth-apps'),
            this.api('/api/admin/bills').catch(() => ({ bills: [] })),
            this.api('/api/admin/kyc/links').catch(() => ({ links: [] }))
          ]);
          this.metrics = m;
          this.logs = l.logs || [];
          this.oauthApps = oa.apps || [];
          this.bills = b.bills || [];
          this.kycLinks = kl.links || [];
        } else if (this.tab === 'oauth') {
          const d = await this.api('/api/admin/oauth-apps');
          this.oauthApps = d.apps || [];
        } else if (this.tab === 'users') {
          const d = await this.api('/api/admin/users');
          this.users = d.users || [];
        } else if (this.tab === 'payments') {
          const [p, pl, b] = await Promise.all([
            this.api('/api/admin/payments'),
            this.api('/api/admin/payment-links'),
            this.api('/api/admin/bills').catch(() => ({ bills: [] }))
          ]);
          this.payments = p.payments || [];
          this.paymentLinks = pl.links || [];
          this.bills = b.bills || [];
        } else if (this.tab === 'kyc') {
          const [d, kl] = await Promise.all([
            this.api('/api/admin/kyc'),
            this.api('/api/admin/kyc/links').catch(() => ({ links: [] }))
          ]);
          this.kycLogs = d.kyc_logs || [];
          this.kycLinks = kl.links || [];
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
        } else if (this.tab === 'toolbox') {
          const tb = await this.api('/api/admin/toolbox');
          this.toolboxItems = tb.items || [];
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
    async submitCreateBill() {
      try {
        const res = await this.api('/api/admin/bills/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.modal.data)
        });
        this.modal = null;
        if (res.bill?.short_url) {
          this.generatedUrlBox = { title: 'Razorpay Invoice / Bill Ready', url: res.bill.short_url };
        }
        this.notify('Bill created');
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    async submitPayLink() {
      try {
        const res = await this.api('/api/admin/payments/create-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.modal.data)
        });
        this.modal = null;
        if (res.link?.short_url) {
          this.generatedUrlBox = { title: 'Payment Link Ready', url: res.link.short_url };
        }
        this.notify('Payment link created');
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    async submitCreateKycLink() {
      try {
        const res = await this.api('/api/admin/kyc/create-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.modal.data)
        });
        this.modal = null;
        this.generatedUrlBox = { title: 'One-Time MeriPehchaan KYC Link', url: res.kyc_url };
        this.notify('One-time verification link generated');
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    async deleteKycLink(id) {
      if (!confirm('Revoke this KYC verification link?')) return;
      try {
        await this.api('/api/admin/kyc/links/' + encodeURIComponent(id), { method: 'DELETE' });
        this.notify('KYC link revoked');
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    async submitToolboxItem() {
      try {
        const res = await this.api('/api/admin/toolbox', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.tbForm)
        });
        this.toolboxItems = res.items || [];
        this.tbForm = { title: '', category: 'Programs', logo: '', thumbnail: '', description: '', link: '' };
        this.notify('Toolbox item added');
      } catch (e) { this.notify(e.message, false); }
    },
    async deleteToolboxItem(id) {
      if (!confirm('Delete this toolbox item?')) return;
      try {
        const res = await this.api('/api/admin/toolbox/' + encodeURIComponent(id), { method: 'DELETE' });
        this.toolboxItems = res.items || [];
        this.notify('Toolbox item deleted');
      } catch (e) { this.notify(e.message, false); }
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
