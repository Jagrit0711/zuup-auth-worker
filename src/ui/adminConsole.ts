import { BASE_CSS, ZUUP_LOGO_SVG } from './shell';

export function renderAdminConsole(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Zuup Control Plane — dash.zuup.dev</title>
  <link rel="icon" type="image/png" href="/favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Caveat:wght@600&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
  <script src="https://cdn.jsdelivr.net/npm/alpinejs@3.14.8/dist/cdn.min.js" defer></script>
  <style>
    [x-cloak] { display: none !important; }
    ${BASE_CSS}
    :root {
      --bg: #050505;
      --surface: #0b0b0f;
      --surface-2: #121218;
      --surface-3: #181820;
      --border: rgba(255, 255, 255, 0.085);
      --border-strong: rgba(255, 255, 255, 0.16);
      --ink: #ffffff;
      --muted: #9a9aa6;
      --accent: #FF3D7F;
      --accent-hover: #e62e6e;
      --accent-soft: rgba(255, 61, 127, 0.13);
      --accent-border: rgba(255, 61, 127, 0.34);
      --info: #38bdf8;
      --ok: #22c55e;
      --warn: #f59e0b;
      --err: #ef4444;
      --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
      --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
      --sans: 'Inter', ui-sans-serif, -apple-system, BlinkMacSystemFont, sans-serif;
      --mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
      --radius-card: 12px;
      --radius-ctrl: 8px;
    }

    body {
      display: flex;
      min-height: 100dvh;
      overflow-x: hidden;
      background: #050505;
      color: var(--ink);
      font-family: var(--sans);
      font-variant-numeric: tabular-nums;
    }

    .btn {
      transition: transform 140ms var(--ease-out), background-color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
    }
    .btn:active { transform: scale(0.97); }
    .btn-sm { padding: 6px 11px; font-size: 12px; }
    .btn-ghost { background: transparent; border-color: transparent; color: var(--muted); }
    @media (hover: hover) and (pointer: fine) {
      .btn-ghost:hover { color: var(--ink); background: rgba(255,255,255,0.06); }
      .cp-nav button:hover { color: var(--ink); background: rgba(255,255,255,0.04); }
      .row-hover:hover { background: rgba(255,255,255,0.03); }
      .card-hover:hover { border-color: var(--border-strong); transform: translateY(-1px); }
    }

    .badge {
      background: var(--accent-soft);
      color: #ff8ab3;
      border-color: var(--accent-border);
    }
    .badge-ok { background: rgba(34, 197, 94, 0.12); color: #86efac; border-color: rgba(34, 197, 94, 0.32); }
    .badge-info { background: rgba(56, 189, 248, 0.12); color: #7dd3fc; border-color: rgba(56, 189, 248, 0.32); }
    .badge-warn { background: rgba(245, 158, 11, 0.12); color: #fcd34d; border-color: rgba(245, 158, 11, 0.32); }
    .badge-err { background: rgba(239, 68, 68, 0.12); color: #fca5a5; border-color: rgba(239, 68, 68, 0.32); }
    .alert-ok { background: rgba(34, 197, 94, 0.12); border-color: rgba(34, 197, 94, 0.35); color: #bbf7d0; }

    .cp-shell { display: grid; grid-template-columns: 256px 1fr; width: 100%; min-height: 100dvh; }
    .cp-side {
      background: #08080b;
      border-right: 1px solid var(--border);
      padding: 18px 14px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      position: sticky;
      top: 0;
      height: 100dvh;
      overflow-y: auto;
    }
    .cp-group-label {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #6b6b76;
      padding: 14px 10px 6px;
      font-weight: 600;
    }
    .cp-nav { display: grid; gap: 3px; }
    .cp-nav button {
      display: flex; align-items: center; justify-content: space-between; width: 100%;
      padding: 8px 10px; border-radius: var(--radius-ctrl); border: 1px solid transparent;
      background: transparent; color: var(--muted); font-size: 13px; font-weight: 500;
      cursor: pointer; text-align: left; font-family: inherit;
      transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease, transform 120ms var(--ease-out);
    }
    .cp-nav button:active { transform: scale(0.985); }
    .cp-nav button.active {
      color: var(--ink);
      background: var(--accent-soft);
      border-color: var(--accent-border);
      box-shadow: inset 2px 0 0 var(--accent);
    }
    .cp-nav .nav-count {
      font-family: var(--mono);
      font-size: 11px;
      color: #7c7c89;
    }
    .cp-nav button.active .nav-count { color: #ff8ab3; }

    .cp-main { display: flex; flex-direction: column; min-width: 0; background: #050505; }
    .cp-top {
      height: 58px; border-bottom: 1px solid var(--border); padding: 0 24px;
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      background: rgba(5, 5, 5, 0.88);
      position: sticky; top: 0; z-index: 30; backdrop-filter: blur(14px);
    }
    .cp-body { padding: 24px; max-width: 1520px; width: 100%; margin: 0 auto; }

    .cmd-trigger {
      display: inline-flex; align-items: center; gap: 10px;
      padding: 6px 12px; border-radius: var(--radius-ctrl);
      background: var(--surface-2); border: 1px solid var(--border-strong);
      color: var(--muted); font-size: 12px; cursor: pointer; font-family: inherit;
      transition: border-color 140ms ease, color 140ms ease;
    }
    .cmd-trigger kbd {
      font-family: var(--mono); font-size: 10px; padding: 2px 5px;
      background: #050505; border: 1px solid var(--border-strong); border-radius: 4px; color: var(--ink);
    }

    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 12px; margin-bottom: 20px; }
    .kpi {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius-card); padding: 16px;
      transition: border-color 160ms ease, transform 160ms var(--ease-out);
    }
    .kpi-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center; }
    .kpi-val { font-size: 26px; font-weight: 700; letter-spacing: -0.03em; font-family: var(--mono); line-height: 1.1; }
    .kpi-sub { font-size: 11px; color: var(--muted); margin-top: 6px; font-family: var(--mono); }

    .reports-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 22px; }
    .report-card {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius-card); padding: 16px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .report-head { font-size: 11px; font-family: var(--mono); letter-spacing: 0.07em; text-transform: uppercase; color: var(--muted); display: flex; justify-content: space-between; align-items: center; }
    .report-sub { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #71717a; margin-top: 10px; }
    .report-num { font-size: 24px; font-weight: 700; font-family: var(--mono); margin: 2px 0 12px; letter-spacing: -0.02em; }
    .bar-chart { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 5px; align-items: end; height: 84px; padding-top: 8px; border-bottom: 1px solid var(--border); }
    .bar-col { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; position: relative; }
    .bar-fill {
      width: 100%; min-height: 3px; border-radius: 3px 3px 0 0;
      background: linear-gradient(180deg, #ff5f96 0%, #FF3D7F 100%);
      transition: height 260ms var(--ease-out), opacity 140ms ease;
    }
    .bar-fill.teal { background: linear-gradient(180deg, #f4f4f5 0%, #71717a 100%); }
    .bar-fill.blue { background: linear-gradient(180deg, #60a5fa 0%, #38bdf8 100%); }
    .pill-filter {
      padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 500;
      border: 1px solid var(--border-strong); background: var(--surface-2); color: var(--muted);
      cursor: pointer; transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease, transform 120ms var(--ease-out);
    }
    .pill-filter:hover { color: var(--ink); border-color: rgba(255,255,255,0.28); }
    .pill-filter.active { background: var(--accent-soft); color: #ffc1d6; border-color: var(--accent-border); }
    .pill-filter:active { transform: scale(0.97); }
    .perm-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .perm-chip {
      display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 8px;
      border: 1px solid var(--border); background: #07070a; font-size: 12px; cursor: pointer;
    }
    .support-frame { width: 100%; height: 640px; border: 1px solid var(--border); border-radius: var(--radius-card); background: #ffffff; }
    .bar-axis { display: flex; justify-content: space-between; font-size: 10px; font-family: var(--mono); color: #71717a; margin-top: 6px; }

    .tbl-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: var(--radius-card); background: var(--surface); }
    table { width: 100%; border-collapse: collapse; font-size: 13px; text-align: left; }
    th {
      padding: 10px 14px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em;
      color: var(--muted); border-bottom: 1px solid var(--border); background: #0e0e13; white-space: nowrap;
    }
    td { padding: 10px 14px; border-bottom: 1px solid rgba(255,255,255,0.05); vertical-align: middle; }
    tr:last-child td { border-bottom: none; }

    .inp {
      padding: 9px 12px; font-size: 13px; font-family: inherit; color: var(--ink);
      background: #0b0b0f; border: 1px solid var(--border-strong); border-radius: var(--radius-ctrl);
      outline: none; transition: border-color 140ms ease, box-shadow 140ms ease;
    }
    .inp:focus { border-color: var(--accent); box-shadow: 0 0 0 2px rgba(255, 61, 127, 0.2); }

    .cf-logs-layout { display: grid; grid-template-columns: 240px 1fr; gap: 16px; align-items: start; }
    .facet-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-card); padding: 14px; }
    .facet-item {
      display: grid; gap: 4px; padding: 6px 8px; border-radius: 6px; cursor: pointer;
      transition: background-color 120ms ease;
    }
    .facet-item:hover { background: rgba(255,255,255,0.04); }
    .facet-item.active { background: var(--accent-soft); border: 1px solid var(--accent-border); }
    .facet-bar-bg { height: 4px; border-radius: 99px; background: rgba(255,255,255,0.08); overflow: hidden; }
    .facet-bar-fill { height: 100%; border-radius: 99px; background: var(--info); }
    .facet-bar-fill.err { background: var(--err); }
    .facet-bar-fill.pink { background: var(--accent); }

    .db-layout { display: grid; grid-template-columns: 260px 1fr; gap: 16px; align-items: start; }
    .db-table-btn {
      width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 8px;
      padding: 8px 10px; border-radius: 7px; border: 1px solid transparent; background: transparent;
      color: var(--muted); font-size: 12px; cursor: pointer; text-align: left; font-family: var(--mono);
    }
    .db-table-btn:hover { background: rgba(255,255,255,0.04); color: var(--ink); }
    .db-table-btn.active { background: var(--accent-soft); border-color: var(--accent-border); color: var(--ink); }

    .uptime-strip { display: flex; gap: 3px; height: 22px; align-items: stretch; }
    .uptime-tick { flex: 1; border-radius: 2px; min-width: 4px; }
    .uptime-tick.up { background: #22c55e; }
    .uptime-tick.down { background: #ef4444; }
    .uptime-tick.unknown { background: rgba(255,255,255,0.14); }

    .modal-bg {
      position: fixed; inset: 0; background: rgba(0,0,0,0.76); z-index: 60;
      display: flex; align-items: center; justify-content: center; padding: 20px; backdrop-filter: blur(6px);
    }
    .modal-box {
      width: 100%; max-width: 560px; max-height: 90dvh; overflow-y: auto;
      background: var(--surface); border: 1px solid var(--border-strong); border-radius: var(--radius-card); padding: 22px;
      animation: modalIn 200ms var(--ease-out) forwards;
    }
    @keyframes modalIn {
      from { opacity: 0; transform: scale(0.95) translateY(6px); }
      to { opacity: 1; transform: scale(1) translateY(0); }
    }

    .drawer-bg {
      position: fixed; inset: 0; background: rgba(0,0,0,0.62); z-index: 65;
      display: flex; justify-content: flex-end; backdrop-filter: blur(3px);
    }
    .drawer-box {
      width: 100%; max-width: 560px; height: 100dvh; overflow-y: auto;
      background: #0a0a0e; border-left: 1px solid var(--border-strong); padding: 24px;
      animation: drawerIn 240ms var(--ease-drawer) forwards;
    }
    @keyframes drawerIn {
      from { transform: translateX(100%); }
      to { transform: translateX(0); }
    }

    /* Command Palette: ZERO animation on keyboard shortcut (Raycast rule) */
    .cmd-bg {
      position: fixed; inset: 0; background: rgba(0,0,0,0.68); z-index: 80;
      display: flex; align-items: flex-start; justify-content: center; padding-top: 12vh;
    }
    .cmd-box {
      width: 100%; max-width: 540px; background: #0e0e13; border: 1px solid var(--border-strong);
      border-radius: 12px; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,0.7);
    }

    .toast-float {
      position: fixed; bottom: 20px; right: 20px; z-index: 90;
      padding: 12px 16px; border-radius: 10px; font-size: 13px; font-weight: 500;
      border: 1px solid var(--border-strong); box-shadow: 0 12px 32px rgba(0,0,0,0.5);
      transition: transform 220ms var(--ease-out), opacity 180ms ease;
    }

    .quick-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 20px; }
    .sub-tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
    .grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }

    @media (max-width: 1180px) {
      .reports-grid, .grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .cf-logs-layout, .db-layout { grid-template-columns: 1fr; }
    }
    @media (max-width: 900px) {
      .cp-shell { grid-template-columns: 1fr; }
      .cp-side { display: none; }
      .cp-side.open { display: flex; position: fixed; inset: 0 auto 0 0; width: 264px; z-index: 50; height: 100dvh; }
      .reports-grid, .grid-4 { grid-template-columns: 1fr; }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
    }
  </style>
</head>
<body x-data="controlPlane()" x-init="init()" @keydown.window.meta.k.prevent="toggleCmd()" @keydown.window.ctrl.k.prevent="toggleCmd()" @keydown.window.escape="cmdOpen=false; drawer=null; modal=null">
  <div class="cp-shell">
    <aside class="cp-side" :class="{ open: mobileMenu }">
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;padding:4px 4px 10px;border-bottom:1px solid var(--border)">
          <a href="/" class="brand">
            <span class="brand-mark">${ZUUP_LOGO_SVG}</span>
            <span>Zuup <span style="font-family:var(--accent-font);font-size:20px;color:var(--accent);font-weight:600">Control</span></span>
          </a>
          <button class="btn btn-secondary btn-sm" style="display:none" x-show="mobileMenu" @click="mobileMenu=false">Close</button>
        </div>

        <div class="cp-group-label">Observability</div>
        <nav class="cp-nav">
          <button x-show="canAccess('overview')" :class="{ active: tab === 'overview' }" @click="setTab('overview')"><span>Overview</span><span class="nav-count">01</span></button>
          <button x-show="canAccess('telemetry')" :class="{ active: tab === 'telemetry' }" @click="setTab('telemetry')"><span>Cloudflare Logs</span><span class="nav-count" x-text="telemetry.summary?.totalLogs ?? 'live'"></span></button>
          <button x-show="canAccess('reports')" :class="{ active: tab === 'reports' }" @click="setTab('reports')"><span>Supabase Reports</span><span class="nav-count" x-text="sbReports.reports?.latestMau !== undefined ? sbReports.reports.latestMau + ' MAU' : 'pg'"></span></button>
          <button x-show="canAccess('status')" :class="{ active: tab === 'status' }" @click="setTab('status')"><span>Status &amp; Uptime</span><span class="nav-count" x-text="statusSummaryLabel()"></span></button>
        </nav>

        <div class="cp-group-label">Data &amp; Identity</div>
        <nav class="cp-nav">
          <button x-show="canAccess('tables')" :class="{ active: tab === 'tables' }" @click="setTab('tables')"><span>Database Explorer</span><span class="nav-count" x-text="tables.length">0</span></button>
          <button x-show="canAccess('sql')" :class="{ active: tab === 'sql' }" @click="setTab('sql')"><span>SQL Studio</span><span class="nav-count">pg</span></button>
          <button x-show="canAccess('users')" :class="{ active: tab === 'users' }" @click="setTab('users')"><span>Users &amp; RBAC</span><span class="nav-count" x-text="metrics.totalUsers || 0">0</span></button>
          <button x-show="canAccess('kyc')" :class="{ active: tab === 'kyc' }" @click="setTab('kyc')"><span>MeriPehchaan KYC</span><span class="nav-count" x-text="kycLinks.length || metrics.kycVerifiedCount || 0">0</span></button>
          <button x-show="canAccess('oauth')" :class="{ active: tab === 'oauth' }" @click="setTab('oauth')"><span>OAuth &amp; OIDC</span><span class="nav-count" x-text="oauthApps.length">0</span></button>
        </nav>

        <div class="cp-group-label">Operations</div>
        <nav class="cp-nav">
          <button x-show="canAccess('payments')" :class="{ active: tab === 'payments' }" @click="setTab('payments')"><span>Bills &amp; Payments</span><span class="nav-count" x-text="(metrics.totalPayments || 0) + (bills.length || 0)">0</span></button>
          <button x-show="canAccess('support')" :class="{ active: tab === 'support' }" @click="setTab('support')"><span>Support &amp; Tickets</span><span class="nav-count" x-text="openTicketsCount()">0</span></button>
          <button x-show="canAccess('logs')" :class="{ active: tab === 'logs' }" @click="setTab('logs')"><span>Auth Audit Logs</span><span class="nav-count" x-text="logs.length">0</span></button>
          <button x-show="canAccess('toolbox')" :class="{ active: tab === 'toolbox' }" @click="setTab('toolbox')"><span>Toolbox Manager</span><span class="nav-count" x-text="toolboxItems.length">0</span></button>
          <button x-show="canAccess('infra')" :class="{ active: tab === 'infra' }" @click="setTab('infra')"><span>Edge Bindings</span><span class="nav-count" x-text="infra.colo || 'edge'">edge</span></button>
        </nav>
      </div>

      <div style="border-top:1px solid var(--border);padding-top:14px;display:grid;gap:8px;margin-top:16px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
          <span class="badge" style="font-size:10px" x-text="staffTitle || roleLabel(staffRole)"></span>
          <span class="mono" style="font-size:10px;color:var(--muted)" x-text="allowedSections.length + ' tabs'"></span>
        </div>
        <div class="mono" style="font-size:11px;color:var(--muted);overflow:hidden;text-overflow:ellipsis" x-text="adminEmail"></div>
        <a href="https://auth.zuup.dev/account" class="btn btn-secondary btn-sm btn-block">My Account &amp; Passkeys</a>
        <a href="https://auth.zuup.dev/api/logout?redirect_to=https://zuup.dev" class="btn btn-secondary btn-sm btn-block">Sign Out</a>
      </div>
    </aside>

    <div class="cp-main">
      <header class="cp-top">
        <div style="display:flex;align-items:center;gap:12px;min-width:0">
          <button class="btn btn-secondary btn-sm" @click="mobileMenu = !mobileMenu">Menu</button>
          <strong style="font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" x-text="tabTitles[tab]"></strong>
          <span class="badge" style="font-size:10px" x-text="roleLabel(staffRole)"></span>
        </div>
        <div style="display:flex;align-items:center;gap:10px">
          <button class="cmd-trigger" @click="toggleCmd()" title="Quick Jump (Cmd+K)">
            <span>Quick Jump</span>
            <kbd>⌘K</kbd>
          </button>
          <span class="badge" :class="loading ? 'badge-warn' : ''"><span class="dot"></span><span x-text="loading ? 'Syncing…' : (metrics.databaseLatency || 'Live Edge')"></span></span>
          <button class="btn btn-secondary btn-sm" @click="refreshActive()">Refresh</button>
        </div>
      </header>

      <div class="cp-body">
        <template x-if="generatedUrlBox">
          <div class="card" style="margin-bottom:20px;border-color:var(--accent-border);background:var(--accent-soft)">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
              <div>
                <div class="mono" style="font-size:11px;color:var(--accent);text-transform:uppercase" x-text="generatedUrlBox.title"></div>
                <div class="mono" style="font-size:13px;word-break:break-all;margin-top:4px" x-text="generatedUrlBox.url"></div>
              </div>
              <div style="display:flex;gap:8px">
                <button class="btn btn-primary btn-sm" @click="copyText(generatedUrlBox.url)">Copy Link</button>
                <a :href="generatedUrlBox.url" target="_blank" class="btn btn-secondary btn-sm">Open</a>
                <button class="btn btn-secondary btn-sm" @click="generatedUrlBox=null">Dismiss</button>
              </div>
            </div>
          </div>
        </template>

        <!-- 01 OVERVIEW -->
        <section x-show="tab === 'overview'">
          <div class="quick-actions">
            <button x-show="canAccess('payments')" class="btn btn-primary" @click="openCreateBillModal()">Create Bill / Invoice</button>
            <button x-show="canAccess('payments')" class="btn btn-secondary" @click="openCreatePayLinkModal()">Generate Payment Link</button>
            <button x-show="canAccess('kyc')" class="btn btn-secondary" @click="openCreateKycLinkModal()">Send One-Time KYC Link</button>
            <button x-show="canManageRoles && canAccess('users')" class="btn btn-secondary" @click="modal = { type: 'createUser', data: { email: '', password: '', full_name: '', role: 'member', staff_title: '' } }">Add User / Staff</button>
            <button x-show="canAccess('support')" class="btn btn-secondary" @click="setTab('support')">Support Queue</button>
            <button x-show="canAccess('telemetry')" class="btn btn-secondary" @click="setTab('telemetry')">Open Worker Logs</button>
            <button x-show="canAccess('status')" class="btn btn-secondary" @click="setTab('status')">Live Status</button>
          </div>

          <div class="kpi-grid">
            <div class="kpi card-hover">
              <div class="kpi-label"><span>Registered Users</span><span class="mono">auth</span></div>
              <div class="kpi-val" x-text="fmtNum(metrics.totalUsers ?? 0)"></div>
              <div class="kpi-sub" x-text="(sbReports.reports?.latestMau ?? 0) + ' active 30d MAU'"></div>
            </div>
            <div class="kpi card-hover">
              <div class="kpi-label"><span>Worker Requests (7d)</span><span class="mono">cf</span></div>
              <div class="kpi-val" x-text="fmtNum(telemetry.summary?.totalWorkerRequests7d ?? 0)"></div>
              <div class="kpi-sub" x-text="(telemetry.summary?.totalScripts ?? 0) + ' active workers'"></div>
            </div>
            <div class="kpi card-hover">
              <div class="kpi-label"><span>Revenue Volume</span><span class="mono">rzp</span></div>
              <div class="kpi-val" x-text="'₹' + fmtNum(metrics.totalVolume ?? 0)"></div>
              <div class="kpi-sub" x-text="(metrics.paymentLinksCount ?? 0) + ' payment links'"></div>
            </div>
            <div class="kpi card-hover">
              <div class="kpi-label"><span>KYC &amp; Passkeys</span><span class="mono">fido2</span></div>
              <div class="kpi-val" x-text="(metrics.kycVerifiedCount ?? 0) + ' / ' + (metrics.passkeyCount ?? 0)"></div>
              <div class="kpi-sub" x-text="(metrics.pendingKycLinksCount ?? 0) + ' pending KYC links'"></div>
            </div>
            <div class="kpi card-hover">
              <div class="kpi-label"><span>Database Cache Hit</span><span class="mono">pg</span></div>
              <div class="kpi-val" x-text="(sbReports.database?.cacheHitRatio ?? 99.9) + '%'"></div>
              <div class="kpi-sub" x-text="fmtBytes(sbReports.database?.sizeBytes ?? 0) + ' · ' + (sbReports.database?.activeConnections ?? 0) + ' conn'"></div>
            </div>
            <div class="kpi card-hover">
              <div class="kpi-label"><span>Ecosystem Status</span><span class="mono">edge</span></div>
              <div class="kpi-val" style="font-size:20px" :style="statusProbesOk() === totalProbes() ? 'color:var(--ok)' : 'color:var(--warn)'" x-text="statusProbesOk() + '/' + totalProbes() + ' Up'"></div>
              <div class="kpi-sub" x-text="'status.zuup.dev: ' + (statusData.betterStack?.aggregateState || 'checking')"></div>
            </div>
          </div>

          <div class="reports-grid">
            <div class="report-card">
              <div class="report-head"><span>ALL REQUESTS (AUTH + EDGE)</span><span class="badge badge-ok" style="font-size:10px;padding:1px 6px">7d</span></div>
              <div class="report-sub">MOST RECENTLY</div>
              <div class="report-num" x-text="fmtNum(sbReports.reports?.latestRequests ?? 0)"></div>
              <div class="bar-chart">
                <template x-for="d in (sbReports.reports?.daily || [])" :key="'ov-req-' + d.date">
                  <div class="bar-col" :title="d.date + ': ' + d.requests + ' requests'">
                    <div class="bar-fill teal" :style="'height:' + barPct(d.requests, maxReportVal('requests')) + '%'"></div>
                  </div>
                </template>
              </div>
              <div class="bar-axis"><span x-text="firstReportDate()"></span><span x-text="lastReportDate()"></span></div>
            </div>

            <div class="report-card">
              <div class="report-head"><span>AUTH MONTHLY ACTIVE USER</span><span class="badge" style="font-size:10px;padding:1px 6px">MAU</span></div>
              <div class="report-sub">MOST RECENTLY</div>
              <div class="report-num" x-text="fmtNum(sbReports.reports?.latestMau ?? 0)"></div>
              <div class="bar-chart">
                <template x-for="d in (sbReports.reports?.daily || [])" :key="'ov-mau-' + d.date">
                  <div class="bar-col" :title="d.date + ': ' + d.mau + ' MAU'">
                    <div class="bar-fill" :style="'height:' + barPct(d.mau, maxReportVal('mau')) + '%'"></div>
                  </div>
                </template>
              </div>
              <div class="bar-axis"><span x-text="firstReportDate()"></span><span x-text="lastReportDate()"></span></div>
            </div>

            <div class="report-card">
              <div class="report-head"><span>AVERAGE CPU % USAGE</span><span class="badge badge-info" style="font-size:10px;padding:1px 6px" x-text="(sbReports.reports?.latestAvgCpuMs ?? 0) + 'ms'"></span></div>
              <div class="report-sub">MOST RECENTLY</div>
              <div class="report-num" x-text="(sbReports.reports?.latestCpuPct ?? 0) + '%'"></div>
              <div class="bar-chart">
                <template x-for="d in (sbReports.reports?.daily || [])" :key="'ov-cpu-' + d.date">
                  <div class="bar-col" :title="d.date + ': ' + d.cpuPct + '% (' + d.avgCpuMs + 'ms)'">
                    <div class="bar-fill blue" :style="'height:' + barPct(d.cpuPct, 100) + '%'"></div>
                  </div>
                </template>
              </div>
              <div class="bar-axis"><span x-text="firstReportDate()"></span><span x-text="lastReportDate()"></span></div>
            </div>

            <div class="report-card">
              <div class="report-head"><span>API SUBREQUESTS (SUPABASE)</span><span class="badge badge-ok" style="font-size:10px;padding:1px 6px">egress</span></div>
              <div class="report-sub">MOST RECENTLY</div>
              <div class="report-num" x-text="fmtNum(sbReports.reports?.latestSubrequests ?? 0)"></div>
              <div class="bar-chart">
                <template x-for="d in (sbReports.reports?.daily || [])" :key="'ov-sub-' + d.date">
                  <div class="bar-col" :title="d.date + ': ' + d.supabaseSubrequests + ' subrequests'">
                    <div class="bar-fill teal" :style="'height:' + barPct(d.supabaseSubrequests, maxReportVal('supabaseSubrequests')) + '%'"></div>
                  </div>
                </template>
              </div>
              <div class="bar-axis"><span x-text="firstReportDate()"></span><span x-text="lastReportDate()"></span></div>
            </div>
          </div>

          <div class="grid-2" style="margin-bottom:20px">
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
                <h2 style="margin:0;font-size:15px">Live Worker Fleet (7d)</h2>
                <button class="btn btn-secondary btn-sm" @click="setTab('telemetry')">Full Telemetry</button>
              </div>
              <div class="tbl-wrap">
                <table>
                  <thead><tr><th>Worker</th><th>Requests</th><th>Errors</th><th>Subreq</th><th>CPU P99</th></tr></thead>
                  <tbody>
                    <template x-for="w in (telemetry.workers || []).slice(0, 8)" :key="w.scriptName">
                      <tr class="row-hover" style="cursor:pointer" @click="jumpToWorkerLogs(w.scriptName)">
                        <td class="mono" style="font-weight:600" x-text="w.scriptName"></td>
                        <td class="mono" x-text="fmtNum(w.requests)"></td>
                        <td class="mono" :style="w.errors > 0 ? 'color:var(--err)' : 'color:var(--muted)'" x-text="w.errors"></td>
                        <td class="mono" x-text="fmtNum(w.subrequests)"></td>
                        <td class="mono" x-text="(w.cpuP99Us / 1000).toFixed(1) + 'ms'"></td>
                      </tr>
                    </template>
                  </tbody>
                </table>
              </div>
            </div>

            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
                <h2 style="margin:0;font-size:15px">Ecosystem Endpoints &amp; Status</h2>
                <button class="btn btn-secondary btn-sm" @click="setTab('status')">Open status.zuup.dev</button>
              </div>
              <div style="display:grid;gap:8px">
                <template x-for="p in (statusData.probes || []).slice(0, 8)" :key="p.url">
                  <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:#07070a;border:1px solid var(--border);border-radius:8px">
                    <a :href="p.url" target="_blank" class="mono" style="font-size:12px" x-text="p.name"></a>
                    <span class="badge" :class="p.ok ? 'badge-ok' : 'badge-err'" x-text="(p.status || 'ERR') + ' · ' + p.ms + 'ms'"></span>
                  </div>
                </template>
              </div>
            </div>
          </div>

          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
              <h2 style="margin:0;font-size:15px">Recent Edge &amp; Security Events</h2>
              <button class="btn btn-secondary btn-sm" @click="setTab('logs')">View All Audit Logs</button>
            </div>
            <div class="tbl-wrap">
              <table>
                <thead><tr><th>Time</th><th>Action</th><th>Client / Origin</th><th>User</th><th>Status</th><th>IP</th></tr></thead>
                <tbody>
                  <template x-for="l in logs.slice(0, 10)" :key="l.id">
                    <tr>
                      <td class="mono" x-text="fmtDate(l.created_at)"></td>
                      <td class="mono" x-text="l.action"></td>
                      <td x-text="l.client_name || l.app_origin || 'direct'"></td>
                      <td x-text="l.user_email || '—'"></td>
                      <td><span class="badge" :class="l.status === 'success' ? 'badge-ok' : 'badge-err'" x-text="l.status"></span></td>
                      <td class="mono" x-text="l.ip_address || l.ip || '—'"></td>
                    </tr>
                  </template>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- 02 CLOUDFLARE TELEMETRY & LOGS -->
        <section x-show="tab === 'telemetry'">
          <div class="card" style="padding:14px;margin-bottom:16px">
            <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between">
              <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
                <span class="mono" style="font-size:11px;color:var(--muted);margin-right:4px">DATASET:</span>
                <template x-for="ds in datasets" :key="ds.id">
                  <button class="btn btn-sm" :class="telFilter.dataset === ds.id ? 'btn-primary' : 'btn-secondary'" @click="telFilter.dataset = ds.id; loadTelemetry()" x-text="ds.label"></button>
                </template>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
                <select class="inp" x-model="telFilter.service" @change="loadTelemetry()">
                  <option value="all">All Workers</option>
                  <template x-for="f in (telemetry.facets?.services || [])" :key="'sel-' + f.key">
                    <option :value="f.key" x-text="f.key + ' (' + f.count + ')'"></option>
                  </template>
                </select>
                <select class="inp" x-model="telFilter.level" @change="loadTelemetry()">
                  <option value="all">All Levels</option>
                  <option value="info">info</option>
                  <option value="error">error</option>
                </select>
                <select class="inp" x-model="telFilter.timeframe" @change="loadTelemetry()">
                  <option value="15m">Last 15 min</option>
                  <option value="1h">Last 1 hour</option>
                  <option value="6h">Last 6 hours</option>
                  <option value="24h">Last 24 hours</option>
                  <option value="7d">Last 7 days</option>
                </select>
              </div>
            </div>
            <div style="display:flex;gap:8px;margin-top:10px">
              <input class="inp" style="flex:1" type="search" x-model="telFilter.search" @keydown.enter="loadTelemetry()" placeholder="Search log message, error code, trace ID, or URL..." />
              <button class="btn btn-primary btn-sm" @click="loadTelemetry()">Query Telemetry</button>
              <button class="btn btn-secondary btn-sm" @click="telFilter={dataset:'cloudflare-workers',timeframe:'1h',level:'all',service:'all',search:''}; loadTelemetry()">Reset</button>
            </div>
          </div>

          <div class="card" style="padding:18px;margin-bottom:16px">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:12px">
              <div>
                <div style="font-size:14px;font-weight:600">Invocations by outcome</div>
                <div style="display:flex;gap:16px;margin-top:6px;font-size:12px">
                  <span style="display:inline-flex;align-items:center;gap:6px"><span style="width:8px;height:8px;border-radius:99px;background:var(--info)"></span>Success <strong class="mono" x-text="fmtNum(telemetry.summary?.successLogs ?? 0)"></strong></span>
                  <span style="display:inline-flex;align-items:center;gap:6px"><span style="width:8px;height:8px;border-radius:99px;background:var(--warn)"></span>Errors <strong class="mono" x-text="fmtNum(telemetry.summary?.errorLogs ?? 0)"></strong></span>
                  <span class="mono" style="color:var(--muted)" x-text="telemetry.timeframeLabel || ''"></span>
                </div>
              </div>
              <div style="display:flex;gap:10px;font-size:12px" class="mono">
                <span class="badge badge-info" x-text="(telemetry.summary?.totalScripts ?? 0) + ' Workers'"></span>
                <span class="badge" x-text="fmtNum(telemetry.summary?.kvOperations7d ?? 0) + ' KV Ops (7d)'"></span>
                <span class="badge badge-ok" x-text="(telemetry.summary?.d1Databases ?? 0) + ' D1 · ' + (telemetry.summary?.pagesProjects ?? 0) + ' Pages'"></span>
              </div>
            </div>
            <div style="width:100%;overflow-x:auto">
              <div x-html="renderOutcomeSvg()"></div>
            </div>
          </div>

          <div class="cf-logs-layout" style="margin-bottom:20px">
            <div style="display:grid;gap:12px">
              <div class="facet-card">
                <div class="mono" style="font-size:11px;text-transform:uppercase;color:var(--muted);margin-bottom:10px">Log Level</div>
                <template x-if="!(telemetry.facets?.levels || []).length">
                  <div class="mono" style="font-size:12px;color:var(--muted)">No events in window</div>
                </template>
                <div style="display:grid;gap:6px">
                  <template x-for="lv in (telemetry.facets?.levels || [])" :key="'lv-' + lv.key">
                    <div class="facet-item" :class="{ active: telFilter.level === lv.key }" @click="telFilter.level = (telFilter.level === lv.key ? 'all' : lv.key); loadTelemetry()">
                      <div style="display:flex;justify-content:space-between;font-size:12px" class="mono">
                        <span x-text="lv.key"></span>
                        <span x-text="lv.count + ' (' + pctOf(lv.count, telemetry.summary?.totalLogs || 1) + '%)'"></span>
                      </div>
                      <div class="facet-bar-bg"><div class="facet-bar-fill" :class="lv.key === 'error' ? 'err' : ''" :style="'width:' + pctOf(lv.count, telemetry.summary?.totalLogs || 1) + '%'"></div></div>
                    </div>
                  </template>
                </div>
              </div>

              <div class="facet-card">
                <div class="mono" style="font-size:11px;text-transform:uppercase;color:var(--muted);margin-bottom:10px">Service (Worker)</div>
                <div style="display:grid;gap:6px;max-height:260px;overflow-y:auto">
                  <template x-for="sv in (telemetry.facets?.services || [])" :key="'sv-' + sv.key">
                    <div class="facet-item" :class="{ active: telFilter.service === sv.key }" @click="telFilter.service = (telFilter.service === sv.key ? 'all' : sv.key); loadTelemetry()">
                      <div style="display:flex;justify-content:space-between;font-size:12px" class="mono">
                        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" x-text="sv.key"></span>
                        <span x-text="sv.count"></span>
                      </div>
                      <div class="facet-bar-bg"><div class="facet-bar-fill pink" :style="'width:' + pctOf(sv.count, telemetry.summary?.totalLogs || 1) + '%'"></div></div>
                    </div>
                  </template>
                </div>
              </div>

              <div class="facet-card">
                <div class="mono" style="font-size:11px;text-transform:uppercase;color:var(--muted);margin-bottom:10px">Origin</div>
                <div style="display:grid;gap:6px">
                  <template x-for="or in (telemetry.facets?.origins || [])" :key="'or-' + or.key">
                    <div style="display:flex;justify-content:space-between;font-size:12px;padding:4px 6px" class="mono">
                      <span x-text="or.key"></span>
                      <span style="color:var(--muted)" x-text="or.count"></span>
                    </div>
                  </template>
                </div>
              </div>
            </div>

            <div class="tbl-wrap">
              <table>
                <thead><tr><th>Timestamp</th><th>Service</th><th>$metadata.message</th><th>Type</th><th>Log Level</th></tr></thead>
                <tbody>
                  <template x-if="!(telemetry.events || []).length">
                    <tr><td colspan="5" style="text-align:center;padding:36px;color:var(--muted)">No telemetry events found for this dataset/filter. Try selecting "Workers" or expanding the timeframe to 24 hours.</td></tr>
                  </template>
                  <template x-for="ev in (telemetry.events || [])" :key="ev.id">
                    <tr class="row-hover" style="cursor:pointer" @click="openEventDrawer(ev)">
                      <td class="mono" style="white-space:nowrap;font-size:12px" x-text="fmtDateSec(ev.isoTime)"></td>
                      <td class="mono" style="font-size:12px;color:#ff8ab3;white-space:nowrap" x-text="ev.service"></td>
                      <td class="mono" style="font-size:12px;max-width:460px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" x-text="ev.message"></td>
                      <td><span class="badge" style="background:rgba(255,255,255,0.06);border-color:var(--border);color:var(--muted)" x-text="ev.type"></span></td>
                      <td><span class="badge" :class="ev.level === 'error' ? 'badge-err' : 'badge-info'" x-text="ev.level"></span></td>
                    </tr>
                  </template>
                </tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <h3 style="margin:0 0 12px;font-size:15px">Cloudflare Workers Fleet Breakdown (7 Days)</h3>
            <div class="tbl-wrap">
              <table>
                <thead><tr><th>Script Name</th><th>Requests</th><th>Errors</th><th>Error Rate</th><th>Subrequests</th><th>Total CPU</th><th>P50 CPU</th><th>P99 CPU</th></tr></thead>
                <tbody>
                  <template x-for="w in (telemetry.workers || [])" :key="'wf-' + w.scriptName">
                    <tr class="row-hover" style="cursor:pointer" @click="jumpToWorkerLogs(w.scriptName)">
                      <td class="mono" style="font-weight:600" x-text="w.scriptName"></td>
                      <td class="mono" x-text="fmtNum(w.requests)"></td>
                      <td class="mono" :style="w.errors > 0 ? 'color:var(--err)' : ''" x-text="fmtNum(w.errors)"></td>
                      <td class="mono" x-text="w.requests ? ((w.errors / w.requests) * 100).toFixed(2) + '%' : '0%'"></td>
                      <td class="mono" x-text="fmtNum(w.subrequests)"></td>
                      <td class="mono" x-text="fmtNum(w.cpuTimeMs) + ' ms'"></td>
                      <td class="mono" x-text="(w.cpuP50Us / 1000).toFixed(2) + ' ms'"></td>
                      <td class="mono" x-text="(w.cpuP99Us / 1000).toFixed(2) + ' ms'"></td>
                    </tr>
                  </template>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- 03 SUPABASE REPORTS & POSTGRES HEALTH -->
        <section x-show="tab === 'reports'">
          <div class="reports-grid">
            <div class="report-card">
              <div class="report-head"><span>ALL REQUESTS</span><span class="badge badge-ok" style="font-size:10px;padding:1px 6px">Live</span></div>
              <div class="report-sub">MOST RECENTLY</div>
              <div class="report-num" x-text="fmtNum(sbReports.reports?.latestRequests ?? 0)"></div>
              <div class="bar-chart">
                <template x-for="d in (sbReports.reports?.daily || [])" :key="'sb-req-' + d.date">
                  <div class="bar-col" :title="d.date + ': ' + d.requests">
                    <div class="bar-fill teal" :style="'height:' + barPct(d.requests, maxReportVal('requests')) + '%'"></div>
                  </div>
                </template>
              </div>
              <div class="bar-axis"><span x-text="firstReportDate()"></span><span x-text="lastReportDate()"></span></div>
            </div>

            <div class="report-card">
              <div class="report-head"><span>AUTH MONTHLY ACTIVE USER</span><span class="badge" style="font-size:10px;padding:1px 6px">30d</span></div>
              <div class="report-sub">MOST RECENTLY</div>
              <div class="report-num" x-text="fmtNum(sbReports.reports?.latestMau ?? 0)"></div>
              <div class="bar-chart">
                <template x-for="d in (sbReports.reports?.daily || [])" :key="'sb-mau-' + d.date">
                  <div class="bar-col" :title="d.date + ': ' + d.mau + ' MAU'">
                    <div class="bar-fill teal" :style="'height:' + barPct(d.mau, maxReportVal('mau')) + '%'"></div>
                  </div>
                </template>
              </div>
              <div class="bar-axis"><span x-text="firstReportDate()"></span><span x-text="lastReportDate()"></span></div>
            </div>

            <div class="report-card">
              <div class="report-head"><span>AVERAGE CPU % USAGE</span><span class="badge badge-info" style="font-size:10px;padding:1px 6px" x-text="(sbReports.reports?.latestAvgCpuMs ?? 0) + 'ms'"></span></div>
              <div class="report-sub">MOST RECENTLY</div>
              <div class="report-num" x-text="(sbReports.reports?.latestCpuPct ?? 0) + '%'"></div>
              <div class="bar-chart">
                <template x-for="d in (sbReports.reports?.daily || [])" :key="'sb-cpu-' + d.date">
                  <div class="bar-col" :title="d.date + ': ' + d.cpuPct + '%'">
                    <div class="bar-fill teal" :style="'height:' + barPct(d.cpuPct, 100) + '%'"></div>
                  </div>
                </template>
              </div>
              <div class="bar-axis"><span x-text="firstReportDate()"></span><span x-text="lastReportDate()"></span></div>
            </div>

            <div class="report-card">
              <div class="report-head"><span>API EGRESS / SUBREQUESTS</span><span class="badge" style="font-size:10px;padding:1px 6px">proxy</span></div>
              <div class="report-sub">MOST RECENTLY</div>
              <div class="report-num" x-text="fmtNum(sbReports.reports?.latestSubrequests ?? 0)"></div>
              <div class="bar-chart">
                <template x-for="d in (sbReports.reports?.daily || [])" :key="'sb-sub-' + d.date">
                  <div class="bar-col" :title="d.date + ': ' + d.supabaseSubrequests">
                    <div class="bar-fill teal" :style="'height:' + barPct(d.supabaseSubrequests, maxReportVal('supabaseSubrequests')) + '%'"></div>
                  </div>
                </template>
              </div>
              <div class="bar-axis"><span x-text="firstReportDate()"></span><span x-text="lastReportDate()"></span></div>
            </div>
          </div>

          <div class="kpi-grid">
            <div class="kpi"><div class="kpi-label">Postgres Size</div><div class="kpi-val" x-text="fmtBytes(sbReports.database?.sizeBytes ?? 0)"></div></div>
            <div class="kpi"><div class="kpi-label">Active Connections</div><div class="kpi-val" x-text="sbReports.database?.activeConnections ?? 0"></div></div>
            <div class="kpi"><div class="kpi-label">Buffer Cache Hit</div><div class="kpi-val" x-text="(sbReports.database?.cacheHitRatio ?? 0) + '%'"></div></div>
            <div class="kpi"><div class="kpi-label">Xact Commits</div><div class="kpi-val" x-text="fmtNum(sbReports.database?.commits ?? 0)"></div></div>
            <div class="kpi"><div class="kpi-label">Tuples Returned</div><div class="kpi-val" x-text="fmtNum(sbReports.database?.tuplesReturned ?? 0)"></div></div>
          </div>

          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
              <h3 style="margin:0;font-size:15px">Postgres Schema &amp; Table Footprint</h3>
              <button class="btn btn-primary btn-sm" @click="setTab('tables')">Open Database Explorer</button>
            </div>
            <div class="tbl-wrap">
              <table>
                <thead><tr><th>Schema</th><th>Table</th><th>Live Rows</th><th>Dead Tuples</th><th>Seq Scans</th><th>Idx Scans</th><th>Size</th></tr></thead>
                <tbody>
                  <template x-for="t in (sbReports.tables || [])" :key="t.schemaname + '.' + t.relname">
                    <tr class="row-hover" style="cursor:pointer" @click="jumpToTable(t.schemaname, t.relname)">
                      <td class="mono" style="color:var(--accent)" x-text="t.schemaname"></td>
                      <td class="mono" style="font-weight:600" x-text="t.relname"></td>
                      <td class="mono" x-text="fmtNum(t.n_live_tup)"></td>
                      <td class="mono" :style="t.n_dead_tup > 500 ? 'color:var(--warn)' : 'color:var(--muted)'" x-text="fmtNum(t.n_dead_tup)"></td>
                      <td class="mono" x-text="fmtNum(t.seq_scan)"></td>
                      <td class="mono" x-text="fmtNum(t.idx_scan)"></td>
                      <td class="mono" x-text="fmtBytes(t.total_bytes)"></td>
                    </tr>
                  </template>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- 04 STATUS & UPTIME (status.zuup.dev) -->
        <section x-show="tab === 'status'">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:18px">
            <div style="display:flex;align-items:center;gap:12px">
              <span class="badge" :class="statusData.betterStack?.aggregateState === 'operational' ? 'badge-ok' : 'badge-warn'" x-text="'status.zuup.dev: ' + (statusData.betterStack?.aggregateState || 'live')"></span>
              <span class="mono" style="font-size:12px;color:var(--muted)" x-text="'Updated: ' + fmtDate(statusData.betterStack?.updatedAt)"></span>
            </div>
            <div style="display:flex;gap:8px">
              <button class="btn btn-sm" :class="statusView === 'native' ? 'btn-primary' : 'btn-secondary'" @click="statusView='native'">Telemetry Grid</button>
              <button class="btn btn-sm" :class="statusView === 'embed' ? 'btn-primary' : 'btn-secondary'" @click="statusView='embed'">Embedded status.zuup.dev</button>
              <a href="https://status.zuup.dev" target="_blank" class="btn btn-secondary btn-sm">Open External</a>
            </div>
          </div>

          <div x-show="statusView === 'native'">
            <div class="grid-2" style="margin-bottom:20px">
              <div class="card">
                <h3 style="margin:0 0 14px;font-size:15px">BetterStack Monitors (30-Day History)</h3>
                <div style="display:grid;gap:12px">
                  <template x-for="m in (statusData.betterStack?.monitors || [])" :key="m.id">
                    <div style="padding:12px;background:#07070a;border:1px solid var(--border);border-radius:10px">
                      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                        <div>
                          <div style="font-weight:600;font-size:14px" x-text="m.name"></div>
                          <div class="mono" style="font-size:11px;color:var(--muted)" x-text="m.section"></div>
                        </div>
                        <div style="text-align:right">
                          <span class="badge" :class="m.status === 'operational' ? 'badge-ok' : (m.status === 'downtime' ? 'badge-err' : 'badge-warn')" x-text="m.status"></span>
                          <div class="mono" style="font-size:11px;color:var(--muted);margin-top:4px" x-text="(m.availability * 100).toFixed(2) + '%'"></div>
                        </div>
                      </div>
                      <div class="uptime-strip">
                        <template x-for="(day, idx) in (m.history || [])" :key="m.id + '-' + idx">
                          <div class="uptime-tick" :class="day.status === 'operational' ? 'up' : (day.status === 'downtime' ? 'down' : 'unknown')" :title="(day.day || '') + ': ' + (day.status || '')"></div>
                        </template>
                      </div>
                    </div>
                  </template>
                </div>
              </div>

              <div class="card">
                <h3 style="margin:0 0 14px;font-size:15px">Live Edge Endpoint Probes</h3>
                <div style="display:grid;gap:8px">
                  <template x-for="p in (statusData.probes || [])" :key="'st-' + p.url">
                    <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:#07070a;border:1px solid var(--border);border-radius:8px">
                      <div>
                        <div style="font-weight:600;font-size:13px" x-text="p.name"></div>
                        <div class="mono" style="font-size:11px;color:var(--muted)" x-text="p.url"></div>
                      </div>
                      <span class="badge" :class="p.ok ? 'badge-ok' : 'badge-err'" x-text="(p.status || 'ERR') + ' · ' + p.ms + 'ms'"></span>
                    </div>
                  </template>
                </div>
              </div>
            </div>
          </div>

          <div x-show="statusView === 'embed'" class="card" style="padding:0;overflow:hidden">
            <iframe src="https://status.zuup.dev" title="Zuup Status Page" style="width:100%;height:78dvh;border:none;background:#050505"></iframe>
          </div>
        </section>

        <!-- 05 DATABASE EXPLORER -->
        <section x-show="tab === 'tables'">
          <div class="db-layout">
            <div class="card" style="padding:14px">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                <strong style="font-size:13px">Schemas &amp; Tables</strong>
                <span class="mono" style="font-size:11px;color:var(--muted)" x-text="tables.length"></span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px">
                <template x-for="sc in ['all','public','auth','private','storage']" :key="sc">
                  <button class="btn btn-sm" style="padding:4px 8px;font-size:11px" :class="tableSchemaFilter === sc ? 'btn-primary' : 'btn-secondary'" @click="tableSchemaFilter = sc" x-text="sc"></button>
                </template>
              </div>
              <div style="display:grid;gap:3px;max-height:68dvh;overflow-y:auto">
                <template x-for="t in filteredTables()" :key="t.fullName || t.name">
                  <button class="db-table-btn" :class="{ active: selectedTable === t.name && selectedSchema === (t.schema || 'public') }" @click="selectDbTable(t.schema || 'public', t.name)">
                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" x-text="(t.schema && t.schema !== 'public' ? t.schema + '.' : '') + t.name"></span>
                    <span style="color:#71717a;font-size:11px;flex-shrink:0" x-text="fmtNum(t.rowCount || 0)"></span>
                  </button>
                </template>
              </div>
            </div>

            <div style="min-width:0">
              <div class="card" style="padding:14px;margin-bottom:14px">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
                  <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                    <span class="mono" style="font-size:15px;font-weight:700" x-text="selectedSchema + '.' + selectedTable"></span>
                    <span class="badge" :class="selectedSchema === 'public' ? 'badge-ok' : 'badge-warn'" x-text="selectedSchema === 'public' ? 'Read / Write' : 'Read Only'"></span>
                    <span class="mono" style="font-size:12px;color:var(--muted)" x-text="fmtNum(tableTotal) + ' rows'"></span>
                  </div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap">
                    <input class="inp" type="search" x-model="tableSearch" @keydown.enter="tableOffset=0; loadTableRows()" placeholder="Filter rows..." style="width:200px" />
                    <button class="btn btn-secondary btn-sm" @click="tableOffset=0; loadTableRows()">Search</button>
                    <button class="btn btn-secondary btn-sm" @click="exportTableCsv()">Export CSV</button>
                    <button class="btn btn-primary btn-sm" x-show="selectedSchema === 'public'" @click="openInsertRow()">Insert Row</button>
                  </div>
                </div>
              </div>

              <div class="tbl-wrap">
                <table>
                  <thead>
                    <tr>
                      <template x-for="col in tableColumns()" :key="'th-' + col">
                        <th style="cursor:pointer" @click="toggleTableSort(col)">
                          <span x-text="col"></span>
                          <span x-show="tableOrderCol === col" x-text="tableOrderDir === 'asc' ? ' ↑' : ' ↓'"></span>
                        </th>
                      </template>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    <template x-if="tableRows.length === 0">
                      <tr><td :colspan="Math.max(2, tableColumns().length + 1)" style="text-align:center;padding:28px;color:var(--muted)">No rows match this query.</td></tr>
                    </template>
                    <template x-for="(row, idx) in tableRows" :key="idx">
                      <tr class="row-hover">
                        <template x-for="col in tableColumns()" :key="'td-' + col">
                          <td class="mono" style="max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer" @click="openRowDrawer(row)" x-text="formatCell(row[col])"></td>
                        </template>
                        <td>
                          <div style="display:flex;gap:6px">
                            <button class="btn btn-secondary btn-sm" @click="openRowDrawer(row)">Inspect</button>
                            <button class="btn btn-secondary btn-sm" x-show="selectedSchema === 'public'" @click="openEditRow(row)">Edit</button>
                            <button class="btn btn-danger btn-sm" x-show="selectedSchema === 'public'" @click="deleteRow(row)">Delete</button>
                          </div>
                        </td>
                      </tr>
                    </template>
                  </tbody>
                </table>
              </div>

              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;flex-wrap:wrap;gap:10px">
                <div class="mono" style="font-size:12px;color:var(--muted)" x-text="'Showing ' + (tableRows.length ? tableOffset + 1 : 0) + '–' + (tableOffset + tableRows.length) + ' of ' + tableTotal"></div>
                <div style="display:flex;gap:8px;align-items:center">
                  <select class="inp" x-model.number="tableLimit" @change="tableOffset=0; loadTableRows()">
                    <option value="25">25 / page</option>
                    <option value="50">50 / page</option>
                    <option value="100">100 / page</option>
                  </select>
                  <button class="btn btn-secondary btn-sm" :disabled="tableOffset <= 0" @click="tableOffset = Math.max(0, tableOffset - tableLimit); loadTableRows()">Prev</button>
                  <button class="btn btn-secondary btn-sm" :disabled="tableOffset + tableLimit >= tableTotal" @click="tableOffset += tableLimit; loadTableRows()">Next</button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 06 SQL STUDIO -->
        <section x-show="tab === 'sql'">
          <div class="card" style="margin-bottom:16px">
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px">
              <button class="btn btn-secondary btn-sm" @click="sqlQuery='SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = \\'public\\' ORDER BY tablename'">RLS Coverage</button>
              <button class="btn btn-secondary btn-sm" @click="sqlQuery='SELECT schemaname, relname, n_live_tup, pg_size_pretty(pg_total_relation_size(relid)) AS size FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 25'">Table Sizes</button>
              <button class="btn btn-secondary btn-sm" @click="sqlQuery='SELECT code, name, email, issued_for, issued_date FROM public.validate ORDER BY created_at DESC LIMIT 50'">Validate Certs</button>
              <button class="btn btn-secondary btn-sm" @click="sqlQuery='SELECT action, status, count(*) FROM public.auth_audit_logs GROUP BY 1,2 ORDER BY 3 DESC LIMIT 25'">Audit Summary</button>
              <button class="btn btn-secondary btn-sm" @click="sqlQuery='SELECT pid, usename, state, left(query, 80) AS query FROM pg_stat_activity WHERE datname = current_database()'">Active Connections</button>
              <button class="btn btn-secondary btn-sm" @click="sqlQuery='SELECT id, email, label, created_at FROM public.user_passkeys ORDER BY created_at DESC LIMIT 25'">Passkeys</button>
            </div>
            <div class="field">
              <label for="sql-input">PostgreSQL Query (service_role exec_sql)</label>
              <textarea id="sql-input" class="mono" rows="5" x-model="sqlQuery" placeholder="SELECT now()"></textarea>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
              <div style="display:flex;gap:8px">
                <button class="btn btn-primary" @click="runSql()">Execute SQL</button>
                <button class="btn btn-secondary" x-show="sqlRows.length > 0" @click="exportSqlCsv()">Export CSV</button>
              </div>
              <div style="display:flex;gap:6px;align-items:center">
                <span class="mono" style="font-size:12px;color:var(--muted)" x-show="sqlDurationMs !== null" x-text="sqlRows.length + ' rows · ' + sqlDurationMs + 'ms'"></span>
                <button class="btn btn-sm" :class="sqlView === 'table' ? 'btn-primary' : 'btn-secondary'" @click="sqlView='table'">Table</button>
                <button class="btn btn-sm" :class="sqlView === 'json' ? 'btn-primary' : 'btn-secondary'" @click="sqlView='json'">JSON</button>
              </div>
            </div>
          </div>

          <div x-show="sqlView === 'table' && sqlRows.length > 0" class="tbl-wrap">
            <table>
              <thead>
                <tr><template x-for="col in sqlColumns" :key="'sqlth-' + col"><th x-text="col"></th></template></tr>
              </thead>
              <tbody>
                <template x-for="(r, idx) in sqlRows" :key="'sqlr-' + idx">
                  <tr>
                    <template x-for="col in sqlColumns" :key="'sqltd-' + col"><td class="mono" style="max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" x-text="formatCell(r[col])"></td></template>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
          <pre x-show="sqlView === 'json' || sqlRows.length === 0" class="mono card" style="overflow:auto;font-size:12px" x-text="sqlOutput"></pre>
        </section>

        <!-- 07 BILLS & PAYMENTS -->
        <section x-show="tab === 'payments'">
          <template x-if="razorpayError">
            <div class="card" style="margin-bottom:16px;border-color:rgba(239,68,68,0.45);background:rgba(239,68,68,0.1);color:#fecaca;font-size:13px">
              <strong>Razorpay API Notice:</strong> <span x-text="razorpayError"></span>
            </div>
          </template>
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

          <div class="tbl-wrap" x-show="billingSub === 'bills'">
            <table>
              <thead><tr><th>Invoice #</th><th>Purpose</th><th>Customer</th><th>Amount</th><th>Paid / Due</th><th>Status</th><th>URL</th></tr></thead>
              <tbody>
                <template x-if="bills.length === 0"><tr><td colspan="7" style="color:var(--muted);text-align:center;padding:24px">No Razorpay invoices yet.</td></tr></template>
                <template x-for="b in bills" :key="b.id">
                  <tr>
                    <td class="mono" x-text="b.invoice_number"></td>
                    <td x-text="b.description"></td>
                    <td><div x-text="b.customer_name"></div><div class="mono" style="font-size:11px;color:var(--muted)" x-text="b.customer_email || b.customer_phone || ''"></div></td>
                    <td class="mono" x-text="(b.currency || 'INR') + ' ' + b.amount"></td>
                    <td class="mono" x-text="'Paid ' + b.amount_paid + ' · Due ' + b.amount_due"></td>
                    <td><span class="badge" :class="b.status === 'paid' ? 'badge-ok' : (b.status === 'cancelled' || b.status === 'expired' ? 'badge-err' : 'badge-warn')" x-text="b.status"></span></td>
                    <td>
                      <template x-if="b.short_url">
                        <div style="display:flex;gap:6px">
                          <a :href="b.short_url" target="_blank" class="btn btn-secondary btn-sm">Pay Bill</a>
                          <button class="btn btn-secondary btn-sm" @click="copyText(b.short_url)">Copy</button>
                        </div>
                      </template>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>

          <div class="tbl-wrap" x-show="billingSub === 'links'">
            <table>
              <thead><tr><th>Purpose</th><th>Customer</th><th>Amount</th><th>Status</th><th>Actions</th><th>Created</th></tr></thead>
              <tbody>
                <template x-if="paymentLinks.length === 0"><tr><td colspan="6" style="color:var(--muted);text-align:center;padding:24px">No payment links yet.</td></tr></template>
                <template x-for="l in paymentLinks" :key="l.id">
                  <tr>
                    <td x-text="l.description || l.title || 'Payment Link'"></td>
                    <td class="mono" style="font-size:12px" x-text="l.customer_email || l.customer_name || '—'"></td>
                    <td class="mono" x-text="(l.currency || 'INR') + ' ' + l.amount"></td>
                    <td><span class="badge" :class="l.status === 'paid' ? 'badge-ok' : (l.status === 'cancelled' || l.status === 'expired' ? 'badge-err' : 'badge-warn')" x-text="l.status || 'created'"></span></td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap">
                        <a x-show="l.url || l.short_url" :href="l.url || l.short_url" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Open</a>
                        <button x-show="l.url || l.short_url" class="btn btn-secondary btn-sm" @click="copyText(l.url || l.short_url)">Copy</button>
                        <button x-show="l.status === 'created'" class="btn btn-danger btn-sm" @click="cancelPaymentLink(l.id)">Cancel</button>
                      </div>
                    </td>
                    <td class="mono" x-text="fmtDate(l.created_at)"></td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>

          <div class="tbl-wrap" x-show="billingSub === 'payments'">
            <table>
              <thead><tr><th>Payment ID</th><th>Amount</th><th>Customer</th><th>App / Description</th><th>Status</th><th>Time</th></tr></thead>
              <tbody>
                <template x-if="payments.length === 0"><tr><td colspan="6" style="color:var(--muted);text-align:center;padding:24px">No completed or captured payments found.</td></tr></template>
                <template x-for="p in payments" :key="p.id">
                  <tr>
                    <td class="mono" x-text="p.payment_id || p.id"></td>
                    <td class="mono" x-text="(p.currency || 'INR') + ' ' + p.amount"></td>
                    <td x-text="p.customer_email || p.customer_phone || 'anonymous'"></td>
                    <td x-text="p.client_name || 'Zuup'"></td>
                    <td><span class="badge" :class="p.status === 'paid' || p.status === 'captured' ? 'badge-ok' : 'badge-warn'" x-text="p.status"></span></td>
                    <td class="mono" x-text="fmtDate(p.created_at)"></td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </section>

        <!-- 08 MERIPEHCHAAN KYC -->
        <section x-show="tab === 'kyc'">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px">
            <div>
              <h2 style="margin:0 0 4px;font-size:18px">MeriPehchaan Aadhaar KYC &amp; One-Time Links</h2>
              <p style="margin:0;color:var(--muted);font-size:13px">Issue single-use verification links that expire after one completed DigiLocker check.</p>
            </div>
            <button class="btn btn-primary" @click="openCreateKycLinkModal()">Create One-Time Verification Link</button>
          </div>

          <h3 style="margin:0 0 10px;font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:0.06em">One-Time Verification Links</h3>
          <div class="tbl-wrap" style="margin-bottom:24px">
            <table>
              <thead><tr><th>Recipient</th><th>Client</th><th>Status</th><th>Expires</th><th>Actions</th></tr></thead>
              <tbody>
                <template x-if="kycLinks.length === 0"><tr><td colspan="5" style="color:var(--muted);text-align:center;padding:20px">No one-time KYC links issued yet.</td></tr></template>
                <template x-for="kl in kycLinks" :key="kl.id">
                  <tr>
                    <td><div x-text="kl.recipient_name || 'Any Invited User'"></div><div class="mono" style="font-size:11px;color:var(--muted)" x-text="kl.recipient_email || kl.session_id"></div></td>
                    <td x-text="kl.client_name"></td>
                    <td><span class="badge" :class="kl.status === 'verified' ? 'badge-ok' : (kl.status === 'expired' ? 'badge-err' : 'badge-warn')" x-text="kl.status"></span></td>
                    <td class="mono" x-text="fmtDate(kl.expires_at)"></td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap">
                        <button class="btn btn-secondary btn-sm" @click="copyText('https://auth.zuup.dev/kyc?session_id=' + kl.session_id)">Copy KYC URL</button>
                        <button class="btn btn-secondary btn-sm" @click="copyText('https://auth.zuup.dev/join?kyc_session=' + kl.session_id)">Copy Join URL</button>
                        <button class="btn btn-danger btn-sm" @click="deleteKycLink(kl.id)">Revoke</button>
                      </div>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>

          <h3 style="margin:0 0 10px;font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:0.06em">Verified DigiLocker Identity Records</h3>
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

        <!-- 09 USERS & RBAC -->
        <section x-show="tab === 'users'">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:12px">
            <input class="inp" type="search" x-model="userQuery" placeholder="Filter users by email, role, title, or ID..." style="width:320px" />
            <button x-show="canManageRoles" class="btn btn-primary" @click="modal = { type: 'createUser', data: { email: '', password: '', full_name: '', role: 'member', staff_title: '' } }">Create User / Staff</button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">
            <template x-for="rf in ['all','staff','owner','superadmin','admin','developer','support','assistant','moderator','member']" :key="rf">
              <button class="pill-filter" :class="{ active: userRoleFilter === rf }" @click="userRoleFilter = rf" x-text="rf === 'all' ? 'All (' + users.length + ')' : (rf === 'staff' ? 'All Staff' : roleLabel(rf))"></button>
            </template>
          </div>
          <div class="tbl-wrap">
            <table>
              <thead><tr><th>Email</th><th>Name &amp; Title</th><th>Role</th><th>Passkeys</th><th>KYC</th><th>Last Sign In</th><th>Actions</th></tr></thead>
              <tbody>
                <template x-for="u in filteredUsers()" :key="u.id">
                  <tr>
                    <td class="mono" x-text="u.email"></td>
                    <td>
                      <div x-text="u.user_metadata?.full_name || u.user_metadata?.name || '—'"></div>
                      <div class="mono" style="font-size:11px;color:var(--muted)" x-show="u.app_metadata?.staff_title" x-text="u.app_metadata?.staff_title"></div>
                    </td>
                    <td>
                      <span class="badge" :class="['owner','superadmin','admin'].includes(u.app_metadata?.role) ? '' : (u.app_metadata?.role && u.app_metadata?.role !== 'member' ? 'badge-info' : 'badge-warn')" x-text="roleLabel(u.app_metadata?.role || 'member')"></span>
                    </td>
                    <td class="mono" x-text="(u.passkey_count || 0) + ' key(s)'"></td>
                    <td><span class="badge" :class="u.user_metadata?.aadhaar_verified ? 'badge-ok' : 'badge-warn'" x-text="u.user_metadata?.aadhaar_verified ? 'Verified' : 'Pending'"></span></td>
                    <td class="mono" x-text="fmtDate(u.last_sign_in_at || u.created_at)"></td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap">
                        <button x-show="canManageRoles" class="btn btn-primary btn-sm" @click="openAssignRoleModal(u)">Assign Role</button>
                        <button class="btn btn-secondary btn-sm" @click="modal = { type: 'resetPassword', data: { userId: u.id, email: u.email, password: '' } }">Reset Password</button>
                        <button x-show="canAccess('kyc')" class="btn btn-secondary btn-sm" @click="openCreateKycLinkModal(u.user_metadata?.full_name || '', u.email || '')">Send KYC Link</button>
                        <button x-show="canManageRoles" class="btn btn-danger btn-sm" @click="deleteUser(u)">Delete</button>
                      </div>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </section>

        <!-- 10 OAUTH & OIDC -->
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
                    <td><span class="badge badge-info" x-text="app.source || 'builtin'"></span></td>
                    <td class="mono" x-text="app.is_public ? 'PKCE Public' : 'Confidential'"></td>
                    <td class="mono" style="max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" x-text="(app.allowed_redirect_uris || []).join(', ') || (app.allowed_origins || []).join(', ')"></td>
                    <td>
                      <div style="display:flex;gap:8px" x-show="app.source === 'kv'">
                        <button class="btn btn-secondary btn-sm" @click="rotateOAuthSecret(app.client_id)">Rotate Secret</button>
                        <button class="btn btn-danger btn-sm" @click="deleteOAuthApp(app.client_id)">Revoke</button>
                      </div>
                      <span class="mono" style="font-size:12px;color:var(--muted)" x-show="app.source !== 'kv'">Managed</span>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </section>

        <!-- 11 AUDIT LOGS -->
        <section x-show="tab === 'logs'">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px">
            <h2 style="margin:0;font-size:18px">Authentication &amp; Security Audit Logs</h2>
            <input class="inp" type="search" x-model="logQuery" placeholder="Filter by action, email, client, IP..." style="width:280px" />
          </div>
          <div class="tbl-wrap">
            <table>
              <thead><tr><th>Time</th><th>Action</th><th>Client</th><th>Email</th><th>Status</th><th>Country / IP</th></tr></thead>
              <tbody>
                <template x-for="l in filteredLogs()" :key="l.id">
                  <tr>
                    <td class="mono" x-text="fmtDate(l.created_at)"></td>
                    <td class="mono" x-text="l.action"></td>
                    <td x-text="l.client_name"></td>
                    <td x-text="l.user_email || '—'"></td>
                    <td><span class="badge" :class="l.status === 'success' ? 'badge-ok' : 'badge-err'" x-text="l.status"></span></td>
                    <td class="mono" x-text="(l.country || '—') + ' · ' + (l.ip_address || l.ip || '—')"></td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </section>

        <!-- 12 TOOLBOX -->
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
            <template x-if="toolboxItems.length === 0"><div style="color:var(--muted);font-size:13px">No toolbox items yet.</div></template>
            <div style="display:grid;gap:8px">
              <template x-for="item in toolboxItems" :key="item.id">
                <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border:1px solid var(--border);border-radius:8px;gap:12px">
                  <div>
                    <div style="font-weight:600;font-size:14px" x-text="item.title"></div>
                    <div class="mono" style="font-size:12px;color:var(--muted)" x-text="item.category + ' · ' + item.link"></div>
                  </div>
                  <button class="btn btn-danger btn-sm" @click="deleteToolboxItem(item.id)">Delete</button>
                </div>
              </template>
            </div>
          </div>
        </section>

        <!-- 13 EDGE BINDINGS -->
        <section x-show="tab === 'infra'">
          <div class="grid-2">
            <div class="card">
              <h2 style="margin:0 0 14px;font-size:16px">Worker Bindings &amp; Secret Presence</h2>
              <template x-if="infra.razorpayStatus">
                <div style="margin-bottom:12px;padding:10px 12px;border-radius:8px;border:1px solid var(--border);background:#07070a;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
                  <div>
                    <div class="mono" style="font-size:12px">Razorpay Live API Handshake</div>
                    <div x-show="!infra.razorpayStatus.ok" style="font-size:11px;color:#fca5a5;margin-top:2px" x-text="(infra.razorpayStatus.error || 'Auth failed') + ' — rotate RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in Worker secrets'"></div>
                  </div>
                  <span class="badge" :class="infra.razorpayStatus.ok ? 'badge-ok' : 'badge-err'" x-text="infra.razorpayStatus.ok ? 'Authenticated' : 'Auth Failed'"></span>
                </div>
              </template>
              <div style="display:grid;gap:8px">
                <template x-for="b in (infra.bindings || [])" :key="b.name">
                  <div style="display:flex;justify-content:space-between;padding:8px 10px;background:#07070a;border:1px solid var(--border);border-radius:8px">
                    <span class="mono" style="font-size:13px" x-text="b.name"></span>
                    <span class="badge" :class="b.configured ? 'badge-ok' : 'badge-warn'" x-text="b.configured ? 'Configured' : 'Missing'"></span>
                  </div>
                </template>
              </div>
            </div>
            <div class="card">
              <h2 style="margin:0 0 14px;font-size:16px">Cloudflare D1 &amp; Pages Resources</h2>
              <div style="display:grid;gap:8px">
                <template x-for="d in (telemetry.d1 || [])" :key="d.uuid">
                  <div style="display:flex;justify-content:space-between;padding:8px 10px;background:#07070a;border:1px solid var(--border);border-radius:8px">
                    <span class="mono" style="font-size:12px" x-text="'D1 · ' + d.name"></span>
                    <span class="badge badge-info" x-text="fmtBytes(d.file_size || 0)"></span>
                  </div>
                </template>
                <template x-for="pg in (telemetry.pages || [])" :key="pg.name">
                  <div style="display:flex;justify-content:space-between;padding:8px 10px;background:#07070a;border:1px solid var(--border);border-radius:8px">
                    <span class="mono" style="font-size:12px" x-text="'Pages · ' + pg.name"></span>
                    <span class="mono" style="font-size:11px;color:var(--muted)" x-text="(pg.domains || []).join(', ') || pg.subdomain"></span>
                  </div>
                </template>
              </div>
            </div>
          </div>
        </section>

        <!-- 14 SUPPORT TICKETS & RAISETICKET EMBED -->
        <section x-show="tab === 'support'">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px">
            <div class="sub-tabs" style="margin:0">
              <button class="btn" :class="supportView === 'queue' ? 'btn-primary' : 'btn-secondary'" @click="supportView='queue'">Zuup Support Queue (<span x-text="supportTickets.length"></span>)</button>
              <button class="btn" :class="supportView === 'raiseaticket' ? 'btn-primary' : 'btn-secondary'" @click="supportView='raiseaticket'">RaiseATicket Portal</button>
              <button class="btn" :class="supportView === 'split' ? 'btn-primary' : 'btn-secondary'" @click="supportView='split'">Split View</button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <a href="https://zuup.raiseaticket.com/#/dashboard" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">Open RaiseATicket ↗</a>
              <button class="btn btn-primary" @click="openCreateTicketModal()">New Support Ticket</button>
            </div>
          </div>

          <div x-show="supportView === 'queue' || supportView === 'split'" style="margin-bottom:20px">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <template x-for="sf in ['all','open','in_progress','waiting_user','resolved','closed']" :key="'tf-'+sf">
                  <button class="pill-filter" :class="{ active: ticketFilter === sf }" @click="ticketFilter = sf" x-text="sf === 'all' ? 'All Tickets' : sf.replace('_',' ')"></button>
                </template>
              </div>
              <input class="inp" type="search" x-model="ticketQuery" placeholder="Search ticket #, subject, email..." style="width:280px" />
            </div>
            <div class="tbl-wrap">
              <table>
                <thead><tr><th>Ticket</th><th>Requester</th><th>Priority</th><th>Status</th><th>Assigned</th><th>Updated</th><th>Action</th></tr></thead>
                <tbody>
                  <template x-if="filteredTickets().length === 0"><tr><td colspan="7" style="color:var(--muted);text-align:center;padding:24px">No tickets in queue yet. Members can raise tickets directly from auth.zuup.dev/account.</td></tr></template>
                  <template x-for="t in filteredTickets()" :key="t.id">
                    <tr>
                      <td>
                        <div style="font-weight:600" x-text="t.subject"></div>
                        <div class="mono" style="font-size:11px;color:var(--muted)" x-text="(t.ticket_number || t.id) + ' · ' + (t.category || 'general')"></div>
                      </td>
                      <td class="mono" style="font-size:12px" x-text="t.user_email || t.user_name || '—'"></td>
                      <td><span class="badge" :class="t.priority === 'urgent' ? 'badge-err' : (t.priority === 'high' ? 'badge-warn' : 'badge-info')" x-text="t.priority"></span></td>
                      <td><span class="badge" :class="t.status === 'resolved' || t.status === 'closed' ? 'badge-ok' : (t.status === 'open' ? '' : 'badge-warn')" x-text="(t.status || 'open').replace('_',' ')"></span></td>
                      <td class="mono" style="font-size:12px" x-text="t.assigned_to || t.assigned_role || 'support'"></td>
                      <td class="mono" style="font-size:12px" x-text="fmtDate(t.updated_at)"></td>
                      <td><button class="btn btn-secondary btn-sm" @click="openTicketModal(t)">Triage &amp; Reply</button></td>
                    </tr>
                  </template>
                </tbody>
              </table>
            </div>
          </div>

          <div x-show="supportView === 'raiseaticket' || supportView === 'split'" class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px">
              <div>
                <h3 style="margin:0 0 4px;font-size:15px">RaiseATicket Companion Workspace</h3>
                <p style="margin:0;color:var(--muted);font-size:12px">RaiseATicket enforces <code class="mono">X-Frame-Options: SAMEORIGIN</code>, so browsers block third-party iframes unless an embed policy allows them. Launch any workspace view directly below, or toggle the live frame test.</p>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button class="btn btn-sm" :class="showRaiseFrame ? 'btn-primary' : 'btn-secondary'" @click="showRaiseFrame = !showRaiseFrame" x-text="showRaiseFrame ? 'Hide Live Frame' : 'Try Live Frame'"></button>
                <a href="https://zuup.raiseaticket.com/#/dashboard" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">Launch Dashboard ↗</a>
              </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:12px">
              <a href="https://zuup.raiseaticket.com/#/dashboard" target="_blank" rel="noopener noreferrer" class="card card-hover" style="padding:14px;background:#07070a;text-decoration:none">
                <div class="mono" style="font-size:10px;color:var(--accent)">#/dashboard</div>
                <div style="font-weight:600;font-size:14px;margin-top:4px">Ticket Dashboard ↗</div>
                <div style="font-size:12px;color:var(--muted);margin-top:2px">Live queue overview and SLA status</div>
              </a>
              <a href="https://zuup.raiseaticket.com/#/tickets/new" target="_blank" rel="noopener noreferrer" class="card card-hover" style="padding:14px;background:#07070a;text-decoration:none">
                <div class="mono" style="font-size:10px;color:var(--accent)">#/tickets/new</div>
                <div style="font-weight:600;font-size:14px;margin-top:4px">Submit New Ticket ↗</div>
                <div style="font-size:12px;color:var(--muted);margin-top:2px">Create a new RaiseATicket issue</div>
              </a>
              <a href="https://zuup.raiseaticket.com/support/#/login" target="_blank" rel="noopener noreferrer" class="card card-hover" style="padding:14px;background:#07070a;text-decoration:none">
                <div class="mono" style="font-size:10px;color:var(--accent)">/support/#/login</div>
                <div style="font-weight:600;font-size:14px;margin-top:4px">Agent Portal Sign-In ↗</div>
                <div style="font-size:12px;color:var(--muted);margin-top:2px">Support &amp; Assistant staff desk</div>
              </a>
            </div>
            <div x-show="showRaiseFrame" x-cloak style="margin-top:12px">
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
                <button class="btn btn-sm" :class="raiseUrl.includes('dashboard') ? 'btn-primary' : 'btn-secondary'" @click="raiseUrl='https://zuup.raiseaticket.com/#/dashboard'">Dashboard View</button>
                <button class="btn btn-sm" :class="raiseUrl.includes('login') ? 'btn-primary' : 'btn-secondary'" @click="raiseUrl='https://zuup.raiseaticket.com/support/#/login'">Agent Login View</button>
              </div>
              <iframe :src="showRaiseFrame ? raiseUrl : 'about:blank'" class="support-frame" title="Zuup RaiseATicket Support Desk"></iframe>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>

  <!-- COMMAND PALETTE (ZERO ANIMATION ON KEYBOARD TRIGGER) -->
  <div class="cmd-bg" x-show="cmdOpen" x-cloak @click.self="cmdOpen=false">
    <div class="cmd-box">
      <div style="padding:12px 14px;border-bottom:1px solid var(--border)">
        <input id="cmd-input" class="inp" style="width:100%;border:none;background:transparent;padding:4px" type="search" x-model="cmdQuery" placeholder="Jump to tab or action (Telemetry, Database, Status, Create Bill)..." />
      </div>
      <div style="max-height:320px;overflow-y:auto;padding:6px">
        <template x-for="c in filteredCmds()" :key="c.label">
          <button style="width:100%;display:flex;justify-content:space-between;align-items:center;padding:9px 12px;border:none;border-radius:7px;background:transparent;color:var(--ink);font-size:13px;cursor:pointer;text-align:left" class="row-hover" @click="runCmd(c)">
            <span x-text="c.label"></span>
            <span class="mono" style="font-size:11px;color:var(--muted)" x-text="c.hint"></span>
          </button>
        </template>
      </div>
    </div>
  </div>

  <!-- SLIDE-OVER INSPECTOR DRAWER -->
  <div class="drawer-bg" x-show="drawer" x-cloak @click.self="drawer = null">
    <div class="drawer-box" x-show="drawer">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <strong style="font-size:16px" x-text="drawer?.title || 'Inspector'"></strong>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary btn-sm" @click="copyText(drawer?.json || '')">Copy JSON</button>
          <button class="btn btn-secondary btn-sm" @click="drawer = null">Close</button>
        </div>
      </div>
      <template x-if="drawer?.subtitle">
        <div class="mono" style="font-size:12px;color:var(--accent);margin-bottom:14px" x-text="drawer.subtitle"></div>
      </template>
      <template x-if="drawer?.fields">
        <div style="display:grid;gap:8px;margin-bottom:16px">
          <template x-for="f in drawer.fields" :key="f.k">
            <div style="padding:10px;background:#050505;border:1px solid var(--border);border-radius:8px">
              <div class="mono" style="font-size:10px;text-transform:uppercase;color:var(--muted)" x-text="f.k"></div>
              <div class="mono" style="font-size:12px;margin-top:4px;word-break:break-word" x-text="f.v"></div>
            </div>
          </template>
        </div>
      </template>
      <div class="mono" style="font-size:11px;color:var(--muted);margin-bottom:6px">RAW PAYLOAD</div>
      <pre class="mono card" style="font-size:11px;overflow:auto;padding:12px;max-height:46dvh" x-text="drawer?.json"></pre>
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
          <h3 style="margin:0 0 16px">Create User or Staff Account</h3>
          <div class="field"><label>Full Name</label><input x-model="modal.data.full_name" required /></div>
          <div class="field"><label>Email</label><input type="email" x-model="modal.data.email" required /></div>
          <div class="field"><label>Initial Password</label><input type="password" x-model="modal.data.password" minlength="6" required /></div>
          <div class="field">
            <label>Assigned Role</label>
            <select x-model="modal.data.role">
              <template x-for="rc in roleCatalogList()" :key="'cu-'+rc.id">
                <option :value="rc.id" x-text="rc.label + ' — ' + rc.description"></option>
              </template>
            </select>
          </div>
          <div class="field"><label>Custom Staff Title (optional)</label><input x-model="modal.data.staff_title" placeholder="e.g. Support Lead / Platform Engineer" /></div>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button type="button" class="btn btn-secondary" @click="modal=null">Cancel</button>
            <button type="submit" class="btn btn-primary">Create</button>
          </div>
        </form>
      </template>

      <template x-if="modal?.type === 'assignRole'">
        <form @submit.prevent="submitAssignRole()">
          <h3 style="margin:0 0 6px">Assign Role &amp; Section Permissions</h3>
          <p class="mono" style="margin:0 0 14px;font-size:12px;color:var(--accent)" x-text="modal.data.email"></p>
          <div class="field">
            <label>Primary Role</label>
            <select x-model="modal.data.role" @change="applyRolePresetToModal()">
              <template x-for="rc in roleCatalogList()" :key="'ar-'+rc.id">
                <option :value="rc.id" x-text="rc.label"></option>
              </template>
            </select>
          </div>
          <div class="field"><label>Staff Title (optional display label)</label><input x-model="modal.data.staff_title" placeholder="e.g. Support Assistant, Developer, Admin" /></div>
          <div class="field" x-show="modal.data.role !== 'member'">
            <label>Control Plane Sections Allowed (override role default)</label>
            <div class="perm-grid">
              <template x-for="sec in allSectionsList" :key="'pm-'+sec.id">
                <label class="perm-chip">
                  <input type="checkbox" :value="sec.id" x-model="modal.data.permissions" style="width:auto" />
                  <span x-text="sec.label"></span>
                </label>
              </template>
            </div>
          </div>
          <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:14px">
            <button type="button" class="btn btn-secondary" @click="modal=null">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Role</button>
          </div>
        </form>
      </template>

      <template x-if="modal?.type === 'createTicket'">
        <form @submit.prevent="submitCreateTicket()">
          <h3 style="margin:0 0 16px">Create Support Ticket</h3>
          <div class="field"><label>Subject *</label><input x-model="modal.data.subject" required placeholder="Billing link or KYC check issue" /></div>
          <div class="field"><label>Member Email</label><input type="email" x-model="modal.data.user_email" placeholder="member@zuup.dev" /></div>
          <div class="grid-2" style="margin-bottom:0">
            <div class="field"><label>Priority</label><select x-model="modal.data.priority"><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></div>
            <div class="field"><label>Category</label><select x-model="modal.data.category"><option value="general">General</option><option value="auth">Auth / Passkey</option><option value="kyc">Aadhaar KYC</option><option value="payments">Payments / Bills</option><option value="validate">Validate</option><option value="code">Zuup Code</option></select></div>
          </div>
          <div class="field"><label>Details *</label><textarea rows="4" x-model="modal.data.body" required placeholder="Describe the issue..."></textarea></div>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button type="button" class="btn btn-secondary" @click="modal=null">Cancel</button>
            <button type="submit" class="btn btn-primary">Create Ticket</button>
          </div>
        </form>
      </template>

      <template x-if="modal?.type === 'manageTicket'">
        <form @submit.prevent="submitTicketUpdate()">
          <h3 style="margin:0 0 6px" x-text="modal.data.ticket.subject"></h3>
          <p class="mono" style="margin:0 0 14px;font-size:11px;color:var(--muted)" x-text="(modal.data.ticket.ticket_number || modal.data.ticket.id) + ' · ' + (modal.data.ticket.user_email || '')"></p>
          <div style="display:grid;gap:8px;max-height:220px;overflow-y:auto;margin-bottom:14px" x-show="(modal.data.ticket.messages || []).length > 0">
            <template x-for="r in (modal.data.ticket.messages || [])" :key="r.id">
              <div style="padding:10px;border-radius:8px;border:1px solid var(--border);background:#0c0c12">
                <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted)" class="mono">
                  <span x-text="(r.author_name || r.author_email) + ' (' + r.author_role + ')' + (r.internal ? ' [INTERNAL]' : '')"></span>
                  <span x-text="fmtDate(r.created_at)"></span>
                </div>
                <div style="font-size:13px;margin-top:4px;white-space:pre-wrap" x-text="r.body"></div>
              </div>
            </template>
          </div>
          <div class="grid-2" style="margin-bottom:0">
            <div class="field"><label>Status</label><select x-model="modal.data.status"><option value="open">Open</option><option value="in_progress">In Progress</option><option value="waiting_user">Waiting on User</option><option value="resolved">Resolved</option><option value="closed">Closed</option></select></div>
            <div class="field"><label>Priority</label><select x-model="modal.data.priority"><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></div>
          </div>
          <div class="grid-2" style="margin-bottom:0">
            <div class="field"><label>Assign Role</label><select x-model="modal.data.assigned_role"><option value="support">Support</option><option value="assistant">Assistant</option><option value="developer">Developer</option><option value="admin">Admin</option></select></div>
            <div class="field"><label>Assignee Email</label><input x-model="modal.data.assigned_to" placeholder="staff@zuup.dev" /></div>
          </div>
          <div class="field"><label>Reply / Update Note</label><textarea rows="3" x-model="modal.data.reply_body" placeholder="Write response to member or internal note..."></textarea></div>
          <div class="field"><label><input type="checkbox" x-model="modal.data.internal" style="width:auto;margin-right:8px" />Internal staff note (hidden from member)</label></div>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button type="button" class="btn btn-secondary" @click="modal=null">Close</button>
            <button type="submit" class="btn btn-primary">Save Ticket Update</button>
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

  <!-- FLOATING TOAST -->
  <div class="toast-float" x-show="toast.message" x-cloak :class="toast.ok ? 'alert-ok' : 'alert-err'" x-text="toast.message"></div>

<script>
function controlPlane() {
  return {
    tab: 'overview',
    billingSub: 'bills',
    statusView: 'native',
    sqlView: 'table',
    mobileMenu: false,
    loading: false,
    cmdOpen: false,
    cmdQuery: '',
    drawer: null,
    adminEmail: 'jagrit@zuup.dev',
    staffRole: 'owner',
    staffTitle: '',
    allowedSections: ['overview','telemetry','reports','status','tables','sql','users','kyc','oauth','payments','support','logs','toolbox','infra'],
    canManageRoles: true,
    roleCatalog: [],
    allSectionsList: [
      { id: 'overview', label: 'Overview' },
      { id: 'telemetry', label: 'Cloudflare Logs' },
      { id: 'reports', label: 'Supabase Reports' },
      { id: 'status', label: 'Status & Uptime' },
      { id: 'tables', label: 'Database Explorer' },
      { id: 'sql', label: 'SQL Studio' },
      { id: 'users', label: 'Users & RBAC' },
      { id: 'kyc', label: 'MeriPehchaan KYC' },
      { id: 'oauth', label: 'OAuth & OIDC' },
      { id: 'payments', label: 'Bills & Payments' },
      { id: 'support', label: 'Support & Tickets' },
      { id: 'logs', label: 'Auth Audit Logs' },
      { id: 'toolbox', label: 'Toolbox Manager' },
      { id: 'infra', label: 'Edge Bindings' }
    ],
    razorpayError: '',
    userRoleFilter: 'all',
    supportView: 'queue',
    showRaiseFrame: false,
    raiseUrl: 'https://zuup.raiseaticket.com/#/dashboard',
    supportTickets: [],
    ticketFilter: 'all',
    ticketQuery: '',
    toast: { message: '', ok: true },
    generatedUrlBox: null,
    metrics: {},
    telemetry: { summary: {}, series: [], facets: { levels: [], services: [], origins: [] }, events: [], workers: [], d1: [], pages: [] },
    telFilter: { dataset: 'cloudflare-workers', timeframe: '1h', level: 'all', service: 'all', search: '' },
    datasets: [
      { id: 'cloudflare-workers', label: 'Workers' },
      { id: 'http-requests', label: 'HTTP requests' },
      { id: 'containers', label: 'Containers' },
      { id: 'r2', label: 'R2' },
      { id: 'issues', label: 'Issues' }
    ],
    sbReports: { database: null, tables: [], reports: { daily: [] } },
    statusData: { betterStack: null, probes: [] },
    oauthApps: [],
    users: [],
    userQuery: '',
    logQuery: '',
    payments: [],
    paymentLinks: [],
    bills: [],
    kycLogs: [],
    kycLinks: [],
    tables: [],
    tableSchemaFilter: 'all',
    selectedSchema: 'public',
    selectedTable: '',
    tableRows: [],
    tableColsMeta: [],
    tableTotal: 0,
    tableLimit: 50,
    tableOffset: 0,
    tableSearch: '',
    tableOrderCol: '',
    tableOrderDir: 'desc',
    sqlQuery: "SELECT schemaname, relname, n_live_tup, pg_size_pretty(pg_total_relation_size(relid)) AS size FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 25",
    sqlOutput: 'Ready.',
    sqlRows: [],
    sqlColumns: [],
    sqlDurationMs: null,
    logs: [],
    infra: {},
    toolboxItems: [],
    tbForm: { title: '', category: 'Programs', logo: '', thumbnail: '', description: '', link: '' },
    modal: null,
    tabTitles: {
      overview: 'Zuup Control Plane',
      telemetry: 'Cloudflare Workers Telemetry & Logs',
      reports: 'Supabase Reports & Postgres Analytics',
      status: 'Ecosystem Status — status.zuup.dev',
      payments: 'Bills, Payment Links & Razorpay Ledger',
      kyc: 'MeriPehchaan Aadhaar KYC & One-Time Links',
      users: 'User Directory, RBAC & Passkeys',
      oauth: 'OAuth 2.0 & OIDC Applications',
      tables: 'Supabase Database Explorer',
      sql: 'PostgreSQL SQL Studio',
      logs: 'Security & Auth Audit Logs',
      infra: 'Cloudflare Edge Bindings & Resources',
      toolbox: 'Zuup Toolbox Manager',
      support: 'Support Tickets & RaiseATicket'
    },
    cmds: [
      { label: 'Overview', sec: 'overview', hint: '01 · Control Hub', fn: s => s.setTab('overview') },
      { label: 'Cloudflare Telemetry & Logs', sec: 'telemetry', hint: 'Workers / HTTP / R2 / Issues', fn: s => s.setTab('telemetry') },
      { label: 'Supabase Reports & Postgres', sec: 'reports', hint: 'Requests / MAU / CPU / Sizes', fn: s => s.setTab('reports') },
      { label: 'Status & Uptime (status.zuup.dev)', sec: 'status', hint: 'Live Monitors & Embed', fn: s => s.setTab('status') },
      { label: 'Database Explorer', sec: 'tables', hint: 'Browse public/auth/private tables', fn: s => s.setTab('tables') },
      { label: 'SQL Studio', sec: 'sql', hint: 'Execute Postgres SQL', fn: s => s.setTab('sql') },
      { label: 'Users & RBAC', sec: 'users', hint: 'Manage roles, staff & passkeys', fn: s => s.setTab('users') },
      { label: 'Bills & Payment Links', sec: 'payments', hint: 'Razorpay invoicing', fn: s => s.setTab('payments') },
      { label: 'Support Queue & RaiseATicket', sec: 'support', hint: 'Member tickets & helpdesk', fn: s => s.setTab('support') },
      { label: 'MeriPehchaan KYC', sec: 'kyc', hint: 'One-time DigiLocker links', fn: s => s.setTab('kyc') },
      { label: 'Create Razorpay Bill / Invoice', sec: 'payments', hint: 'Action', fn: s => s.openCreateBillModal() },
      { label: 'Generate Payment Link', sec: 'payments', hint: 'Action', fn: s => s.openCreatePayLinkModal() },
      { label: 'New Support Ticket', sec: 'support', hint: 'Action', fn: s => s.openCreateTicketModal() },
      { label: 'Send One-Time KYC Link', sec: 'kyc', hint: 'Action', fn: s => s.openCreateKycLinkModal() }
    ],
    canAccess(sec) {
      return !sec || this.allowedSections.includes(sec);
    },
    roleLabel(r) {
      const id = String(r || 'member').toLowerCase();
      const hit = (this.roleCatalog || []).find(x => x.id === id);
      if (hit) return hit.label;
      return id.charAt(0).toUpperCase() + id.slice(1);
    },
    roleCatalogList() {
      if (this.roleCatalog && this.roleCatalog.length) return this.roleCatalog;
      return [
        { id: 'owner', label: 'Owner', description: 'Full platform root access', sections: this.allSectionsList.map(x => x.id) },
        { id: 'superadmin', label: 'Super Admin', description: 'Unrestricted infrastructure & user management', sections: this.allSectionsList.map(x => x.id) },
        { id: 'admin', label: 'Admin', description: 'Operations, billing, KYC, users', sections: this.allSectionsList.map(x => x.id) },
        { id: 'developer', label: 'Developer', description: 'Telemetry, SQL, DB, OAuth, edge bindings', sections: ['overview','telemetry','reports','status','tables','sql','oauth','logs','infra','support'] },
        { id: 'support', label: 'Support', description: 'Support queue, KYC links, audit logs, users', sections: ['overview','support','users','kyc','payments','status','logs'] },
        { id: 'assistant', label: 'Assistant', description: 'Overview, status, billing links, support, toolbox', sections: ['overview','support','toolbox','kyc','payments','users','status'] },
        { id: 'moderator', label: 'Moderator', description: 'Overview, support queue, toolbox, status', sections: ['overview','support','users','toolbox','logs','status'] },
        { id: 'member', label: 'Member', description: 'Standard non-staff account', sections: [] }
      ];
    },
    openTicketsCount() {
      return (this.supportTickets || []).filter(t => t.status === 'open' || t.status === 'in_progress').length;
    },
    toggleCmd() {
      this.cmdOpen = !this.cmdOpen;
      this.cmdQuery = '';
      if (this.cmdOpen) this.$nextTick(() => document.getElementById('cmd-input')?.focus());
    },
    filteredCmds() {
      const q = this.cmdQuery.trim().toLowerCase();
      return this.cmds
        .filter(c => this.canAccess(c.sec))
        .filter(c => !q || c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q));
    },
    runCmd(c) {
      this.cmdOpen = false;
      c.fn(this);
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
        this.notify('Copy failed — select manually', false);
      }
    },
    fmtDate(iso) {
      if (!iso) return '—';
      try { return new Date(iso).toISOString().replace('T', ' ').slice(0, 16); } catch { return iso; }
    },
    fmtDateSec(iso) {
      if (!iso) return '—';
      try { return new Date(iso).toISOString().replace('T', ' ').slice(0, 19); } catch { return iso; }
    },
    fmtNum(n) {
      return Number(n || 0).toLocaleString();
    },
    fmtBytes(b) {
      const n = Number(b || 0);
      if (n < 1024) return n + ' B';
      if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
      return (n / (1024 * 1024)).toFixed(2) + ' MB';
    },
    pctOf(part, total) {
      if (!total) return 0;
      return Math.round((Number(part || 0) / Number(total)) * 100);
    },
    barPct(val, maxVal) {
      const m = Math.max(1, Number(maxVal || 1));
      const v = Number(val || 0);
      if (v <= 0) return 4;
      return Math.max(6, Math.min(100, Math.round((v / m) * 100)));
    },
    maxReportVal(key) {
      const arr = this.sbReports.reports?.daily || [];
      return Math.max(1, ...arr.map(d => Number(d[key] || 0)));
    },
    firstReportDate() {
      const arr = this.sbReports.reports?.daily || [];
      return arr.length ? arr[0].date : '';
    },
    lastReportDate() {
      const arr = this.sbReports.reports?.daily || [];
      return arr.length ? arr[arr.length - 1].date : '';
    },
    statusProbesOk() {
      return (this.statusData.probes || []).filter(p => p.ok).length;
    },
    totalProbes() {
      return (this.statusData.probes || []).length;
    },
    statusSummaryLabel() {
      if (!this.statusData.probes?.length) return 'live';
      return this.statusProbesOk() + '/' + this.totalProbes();
    },
    formatCell(v) {
      if (v === null || v === undefined) return 'null';
      return typeof v === 'object' ? JSON.stringify(v) : String(v);
    },
    renderOutcomeSvg() {
      const series = this.telemetry.series || [];
      if (!series.length) {
        return '<div class="mono" style="padding:28px;text-align:center;color:var(--muted);font-size:12px">No invocation time-series buckets in this window.</div>';
      }
      const w = 960, h = 150, padL = 32, padR = 14, padT = 14, padB = 24;
      const plotW = w - padL - padR, plotH = h - padT - padB;
      const maxY = Math.max(4, ...series.map(p => Math.max(p.success || 0, p.errors || 0)));
      const stepX = series.length > 1 ? plotW / (series.length - 1) : plotW;
      const pt = (val, idx) => {
        const x = (padL + idx * stepX).toFixed(1);
        const y = (padT + plotH - ((val || 0) / maxY) * plotH).toFixed(1);
        return x + ',' + y;
      };
      const okPts = series.map((p, i) => pt(p.success, i)).join(' ');
      const errPts = series.map((p, i) => pt(p.errors, i)).join(' ');
      const firstLbl = (series[0]?.time || '').slice(11, 16);
      const midLbl = (series[Math.floor(series.length / 2)]?.time || '').slice(11, 16);
      const lastLbl = (series[series.length - 1]?.time || '').slice(11, 16);
      return '<svg viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;height:150px;display:block">'
        + '<line x1="' + padL + '" y1="' + padT + '" x2="' + (w - padR) + '" y2="' + padT + '" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3 3"/>'
        + '<line x1="' + padL + '" y1="' + (padT + plotH / 2) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH / 2) + '" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3 3"/>'
        + '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(255,255,255,0.14)"/>'
        + '<text x="4" y="' + (padT + 4) + '" fill="#71717a" font-size="10" font-family="monospace">' + maxY + '</text>'
        + '<text x="4" y="' + (padT + plotH) + '" fill="#71717a" font-size="10" font-family="monospace">0</text>'
        + '<text x="' + padL + '" y="' + (h - 4) + '" fill="#71717a" font-size="10" font-family="monospace">' + firstLbl + '</text>'
        + '<text x="' + (padL + plotW / 2 - 14) + '" y="' + (h - 4) + '" fill="#71717a" font-size="10" font-family="monospace">' + midLbl + '</text>'
        + '<text x="' + (w - padR - 32) + '" y="' + (h - 4) + '" fill="#71717a" font-size="10" font-family="monospace">' + lastLbl + '</text>'
        + '<polyline fill="none" stroke="#38bdf8" stroke-width="2" points="' + okPts + '"/>'
        + '<polyline fill="none" stroke="#f59e0b" stroke-width="2" points="' + errPts + '"/>'
        + '</svg>';
    },
    async init() {
      try {
        const s = await fetch('/api/admin/auth-status', { credentials: 'include' }).then(r => r.json());
        if (s.email) this.adminEmail = s.email;
        if (s.role) this.staffRole = s.role;
        if (s.staffTitle !== undefined) this.staffTitle = s.staffTitle || '';
        if (Array.isArray(s.allowedSections) && s.allowedSections.length) this.allowedSections = s.allowedSections;
        if (typeof s.canManageRoles === 'boolean') this.canManageRoles = s.canManageRoles;
        if (Array.isArray(s.roleCatalog)) this.roleCatalog = s.roleCatalog;
        if (!this.canAccess(this.tab) && this.allowedSections.length) this.tab = this.allowedSections[0];
      } catch {}
      await this.refreshActive();
    },
    setTab(t) {
      if (!this.canAccess(t)) return this.notify('Your role (' + this.roleLabel(this.staffRole) + ') cannot access ' + t, false);
      this.tab = t;
      this.mobileMenu = false;
      this.refreshActive();
    },
    jumpToWorkerLogs(scriptName) {
      this.telFilter.dataset = 'cloudflare-workers';
      this.telFilter.service = scriptName;
      this.setTab('telemetry');
    },
    jumpToTable(schema, table) {
      this.selectedSchema = schema || 'public';
      this.selectedTable = table;
      this.tableOffset = 0;
      this.tableSearch = '';
      this.setTab('tables');
    },
    openEventDrawer(ev) {
      this.drawer = {
        title: ev.service + ' · ' + ev.level.toUpperCase(),
        subtitle: ev.isoTime + (ev.requestId ? ' · Req ' + ev.requestId : ''),
        fields: [
          { k: 'Message', v: ev.message },
          { k: 'Origin / Type', v: ev.origin + ' / ' + ev.type },
          { k: 'Trigger', v: ev.trigger || '—' },
          ...(ev.error ? [{ k: 'Error', v: ev.error }] : [])
        ],
        json: JSON.stringify(ev.raw || ev, null, 2)
      };
    },
    openRowDrawer(row) {
      this.drawer = {
        title: this.selectedSchema + '.' + this.selectedTable,
        subtitle: row.id ? 'Row ID: ' + row.id : 'Record Inspector',
        fields: Object.entries(row).slice(0, 12).map(([k, v]) => ({ k, v: this.formatCell(v) })),
        json: JSON.stringify(row, null, 2)
      };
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
        data: { recipient_name: name, recipient_email: email, client_name: 'Zuup Verification', redirect_uri: 'https://auth.zuup.dev/join', expires_in_hours: '168' }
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
    async loadTelemetry() {
      this.loading = true;
      try {
        const qs = new URLSearchParams(this.telFilter).toString();
        const data = await this.api('/api/admin/cloudflare/telemetry?' + qs);
        if (data.configured !== false) this.telemetry = data;
      } catch (e) {
        this.notify(e.message, false);
      } finally {
        this.loading = false;
      }
    },
    async refreshActive() {
      this.loading = true;
      try {
        if (this.tab === 'overview') {
          const safeGet = (sec, url, fb) => this.canAccess(sec) ? this.api(url).catch(() => fb) : Promise.resolve(fb);
          const [m, l, oa, b, kl, tel, sb, st, tk] = await Promise.all([
            this.api('/api/admin/metrics'),
            safeGet('logs', '/api/admin/logs', { logs: [] }),
            safeGet('oauth', '/api/admin/oauth-apps', { apps: [] }),
            safeGet('payments', '/api/admin/bills', { bills: [] }),
            safeGet('kyc', '/api/admin/kyc/links', { links: [] }),
            safeGet('telemetry', '/api/admin/cloudflare/telemetry?timeframe=24h', {}),
            safeGet('reports', '/api/admin/supabase/reports', {}),
            safeGet('status', '/api/admin/status', {}),
            safeGet('support', '/api/admin/support/tickets', { tickets: [] })
          ]);
          this.metrics = m;
          this.logs = l.logs || [];
          this.oauthApps = oa.apps || [];
          this.bills = b.bills || [];
          this.kycLinks = kl.links || [];
          this.supportTickets = tk.tickets || [];
          if (tel.configured) this.telemetry = tel;
          if (sb.reports) this.sbReports = sb;
          if (st.probes) this.statusData = st;
        } else if (this.tab === 'telemetry') {
          await this.loadTelemetry();
        } else if (this.tab === 'reports') {
          this.sbReports = await this.api('/api/admin/supabase/reports');
        } else if (this.tab === 'status') {
          this.statusData = await this.api('/api/admin/status');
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
          this.razorpayError = p.razorpayError || pl.razorpayError || b.razorpayError || '';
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
          if (!this.selectedTable && this.tables.length) {
            this.selectedSchema = this.tables[0].schema || 'public';
            this.selectedTable = this.tables[0].name;
          }
          if (this.selectedTable) await this.loadTableRows();
        } else if (this.tab === 'logs') {
          const d = await this.api('/api/admin/logs');
          this.logs = d.logs || [];
        } else if (this.tab === 'infra') {
          const [inf, tel] = await Promise.all([
            this.api('/api/admin/infra'),
            this.api('/api/admin/cloudflare/telemetry?timeframe=24h').catch(() => ({}))
          ]);
          this.infra = inf;
          if (tel.configured) this.telemetry = tel;
        } else if (this.tab === 'toolbox') {
          const tb = await this.api('/api/admin/toolbox');
          this.toolboxItems = tb.items || [];
        } else if (this.tab === 'support') {
          const sk = await this.api('/api/admin/support/tickets');
          this.supportTickets = sk.tickets || [];
        }
      } catch (e) {
        this.notify(e.message, false);
      } finally {
        this.loading = false;
      }
    },
    filteredUsers() {
      const q = this.userQuery.trim().toLowerCase();
      return this.users.filter(u => {
        const role = (u.app_metadata?.role || 'member').toLowerCase();
        if (this.userRoleFilter === 'staff' && (role === 'member' || role === 'user')) return false;
        if (this.userRoleFilter !== 'all' && this.userRoleFilter !== 'staff' && role !== this.userRoleFilter) return false;
        if (!q) return true;
        return (u.email || '').toLowerCase().includes(q) ||
          (u.id || '').toLowerCase().includes(q) ||
          role.includes(q) ||
          (u.app_metadata?.staff_title || '').toLowerCase().includes(q) ||
          (u.user_metadata?.full_name || '').toLowerCase().includes(q);
      });
    },
    filteredTickets() {
      const q = this.ticketQuery.trim().toLowerCase();
      return (this.supportTickets || []).filter(t => {
        if (this.ticketFilter !== 'all' && t.status !== this.ticketFilter) return false;
        if (!q) return true;
        return (t.ticket_number || '').toLowerCase().includes(q) ||
          (t.id || '').toLowerCase().includes(q) ||
          (t.subject || '').toLowerCase().includes(q) ||
          (t.user_email || '').toLowerCase().includes(q);
      });
    },
    filteredLogs() {
      const q = this.logQuery.trim().toLowerCase();
      if (!q) return this.logs;
      return this.logs.filter(l =>
        (l.action || '').toLowerCase().includes(q) ||
        (l.user_email || '').toLowerCase().includes(q) ||
        (l.client_name || '').toLowerCase().includes(q) ||
        (l.ip_address || '').toLowerCase().includes(q)
      );
    },
    filteredTables() {
      if (this.tableSchemaFilter === 'all') return this.tables;
      return this.tables.filter(t => (t.schema || 'public') === this.tableSchemaFilter);
    },
    selectDbTable(schema, name) {
      this.selectedSchema = schema || 'public';
      this.selectedTable = name;
      this.tableOffset = 0;
      this.tableSearch = '';
      this.tableOrderCol = '';
      this.loadTableRows();
    },
    toggleTableSort(col) {
      if (this.tableOrderCol === col) {
        this.tableOrderDir = this.tableOrderDir === 'asc' ? 'desc' : 'asc';
      } else {
        this.tableOrderCol = col;
        this.tableOrderDir = 'desc';
      }
      this.tableOffset = 0;
      this.loadTableRows();
    },
    async loadTableRows() {
      if (!this.selectedTable) return;
      try {
        const qs = new URLSearchParams({
          schema: this.selectedSchema || 'public',
          table: this.selectedTable,
          limit: String(this.tableLimit),
          offset: String(this.tableOffset),
          ...(this.tableSearch ? { search: this.tableSearch } : {}),
          ...(this.tableOrderCol ? { orderCol: this.tableOrderCol, orderDir: this.tableOrderDir } : {})
        });
        const d = await this.api('/api/admin/tables/data?' + qs.toString());
        this.tableRows = d.rows || [];
        this.tableColsMeta = d.columns || [];
        this.tableTotal = d.total ?? this.tableRows.length;
      } catch (e) { this.notify(e.message, false); }
    },
    tableColumns() {
      if (this.tableRows.length) return Object.keys(this.tableRows[0]);
      if (this.tableColsMeta.length) return this.tableColsMeta.map(c => c.name);
      const meta = this.tables.find(t => t.name === this.selectedTable && (t.schema || 'public') === this.selectedSchema);
      return (meta?.columns || []).map(c => c.name);
    },
    downloadCsvRows(filename, cols, rows) {
      const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
      const lines = [cols.map(esc).join(','), ...rows.map(r => cols.map(c => esc(typeof r[c] === 'object' && r[c] !== null ? JSON.stringify(r[c]) : r[c])).join(','))];
      const blob = new Blob([lines.join('\\n')], { type: 'text/csv' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
    },
    exportTableCsv() {
      if (!this.tableRows.length) return this.notify('No rows to export', false);
      this.downloadCsvRows(this.selectedSchema + '_' + this.selectedTable + '.csv', this.tableColumns(), this.tableRows);
    },
    exportSqlCsv() {
      if (!this.sqlRows.length) return;
      this.downloadCsvRows('zuup_sql_result.csv', this.sqlColumns, this.sqlRows);
    },
    async submitCreateBill() {
      try {
        const res = await this.api('/api/admin/bills/create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.modal.data) });
        this.modal = null;
        if (res.bill?.short_url) this.generatedUrlBox = { title: 'Razorpay Invoice / Bill Ready', url: res.bill.short_url };
        this.notify('Bill created');
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    async submitPayLink() {
      try {
        const res = await this.api('/api/admin/payments/create-link', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.modal.data) });
        this.modal = null;
        const paymentUrl = res.link?.url || res.session_url || res.link?.short_url;
        if (paymentUrl) this.generatedUrlBox = { title: 'Payment Link Ready', url: paymentUrl };
        this.notify('Payment link created');
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    async cancelPaymentLink(id) {
      if (!confirm('Cancel Razorpay payment link ' + id + '?')) return;
      try {
        await this.api('/api/admin/payment-links/' + encodeURIComponent(id) + '/cancel', { method: 'POST' });
        this.notify('Payment link cancelled');
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    async submitCreateKycLink() {
      try {
        const res = await this.api('/api/admin/kyc/create-link', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.modal.data) });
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
        const res = await this.api('/api/admin/toolbox', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.tbForm) });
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
        const res = await this.api('/api/admin/oauth-apps/rotate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_id: clientId }) });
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
        await this.api('/api/admin/users/create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.modal.data) });
        this.modal = null;
        this.notify('User created');
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    openAssignRoleModal(user) {
      const role = user.app_metadata?.role || 'member';
      const catalogItem = this.roleCatalogList().find(r => r.id === role);
      const fallbackSections = catalogItem?.sections || catalogItem?.defaultSections || [];
      const existingPerms = Array.isArray(user.app_metadata?.permissions) && user.app_metadata.permissions.length
        ? user.app_metadata.permissions
        : fallbackSections;
      this.modal = {
        type: 'assignRole',
        data: {
          user_id: user.id,
          email: user.email,
          role,
          staff_title: user.app_metadata?.staff_title || '',
          permissions: [...existingPerms]
        }
      };
    },
    applyRolePresetToModal() {
      const item = this.roleCatalogList().find(r => r.id === this.modal?.data?.role);
      const sec = item?.sections || item?.defaultSections;
      if (Array.isArray(sec)) {
        this.modal.data.permissions = [...sec];
      }
    },
    async submitAssignRole() {
      try {
        const d = this.modal.data;
        await this.api('/api/admin/users/role', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: d.user_id,
            role: d.role,
            staff_title: d.staff_title || undefined,
            permissions: d.role === 'member' ? [] : d.permissions
          })
        });
        this.modal = null;
        this.notify('Updated RBAC role for ' + d.email);
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    openCreateTicketModal() {
      this.modal = {
        type: 'createTicket',
        data: { subject: '', user_email: '', category: 'general', priority: 'normal', body: '' }
      };
    },
    async submitCreateTicket() {
      try {
        const res = await this.api('/api/admin/support/tickets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.modal.data)
        });
        this.modal = null;
        this.notify('Support ticket ' + (res.ticket?.ticket_number || res.ticket?.id || '') + ' created');
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    openTicketModal(t) {
      this.modal = {
        type: 'manageTicket',
        data: {
          ticket: t,
          status: t.status || 'open',
          priority: t.priority || 'normal',
          assigned_role: t.assigned_role || 'support',
          assigned_to: t.assigned_to || '',
          reply_body: '',
          internal: false
        }
      };
    },
    async submitTicketUpdate() {
      try {
        const d = this.modal.data;
        await this.api('/api/admin/support/tickets/' + encodeURIComponent(d.ticket.id), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: d.status,
            priority: d.priority,
            assigned_role: d.assigned_role,
            assigned_to: d.assigned_to || null,
            reply_body: d.reply_body || undefined,
            internal: Boolean(d.internal)
          })
        });
        this.modal = null;
        this.notify('Updated support ticket ' + d.ticket.id);
        await this.refreshActive();
      } catch (e) { this.notify(e.message, false); }
    },
    async submitResetPassword() {
      try {
        const d = this.modal.data;
        await this.api('/api/admin/users/update-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: d.userId, email: d.email, password: d.password || undefined, send_email: !d.password }) });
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
        await this.api('/api/admin/tables/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: this.selectedTable, primaryKey: 'id', primaryKeyValue: row.id }) });
        this.notify('Row deleted');
        await this.loadTableRows();
      } catch (e) { this.notify(e.message, false); }
    },
    async runSql() {
      const t0 = performance.now();
      try {
        const d = await this.api('/api/admin/sql', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: this.sqlQuery }) });
        this.sqlDurationMs = Math.round(performance.now() - t0);
        this.sqlRows = Array.isArray(d.rows) ? d.rows : [];
        this.sqlColumns = d.columns || (this.sqlRows.length ? Object.keys(this.sqlRows[0]) : []);
        this.sqlOutput = JSON.stringify(d, null, 2);
      } catch (e) {
        this.sqlDurationMs = Math.round(performance.now() - t0);
        this.sqlRows = [];
        this.sqlOutput = 'ERROR: ' + e.message;
      }
    }
  };
}
</script>
</body>
</html>`;
}
