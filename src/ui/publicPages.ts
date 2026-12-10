import { escapeHtml } from '../lib/security';
import { renderShell, ZUUP_LOGO_SVG, type ShellUserBadge } from './shell';

export function renderHomePage(user: ShellUserBadge | null = null): string {
  const body = `
<main>
  <section style="position:relative;min-height:calc(100dvh - 64px);display:flex;align-items:center;padding:36px 0 56px;overflow:hidden">
    <div aria-hidden="true" style="position:absolute;inset:0;pointer-events:none;background:radial-gradient(55% 50% at 80% 15%, rgba(255,61,127,0.16), transparent 70%)"></div>
    <div class="wrap" style="width:100%;position:relative;z-index:1">
      <div class="grid-2" style="align-items:center;gap:42px">
        <div>
          <div class="badge" style="margin-bottom:16px"><span class="dot"></span>auth.zuup.dev · Unified Identity</div>
          <h1 style="margin:0 0 16px;font-size:clamp(2.35rem,4.6vw,3.75rem);line-height:1.05;letter-spacing:-0.035em;font-weight:800">
            One Zuup Identity. Zero-Trust Everywhere.
          </h1>
          <p style="margin:0 0 24px;color:var(--muted);font-size:16px;max-width:48ch;line-height:1.6">
            Passkeys, Google SSO, Aadhaar DigiLocker KYC, and role-scoped access powering every Zuup product from one Cloudflare edge gateway.
          </p>
          <div style="display:flex;flex-wrap:wrap;gap:12px;margin-bottom:26px">
            ${
              user
                ? `<a href="/account" class="btn btn-primary">Open My Zuup Account</a>
                   ${user.isStaff ? `<a href="https://dash.zuup.dev" class="btn btn-secondary">Open Control Plane</a>` : `<a href="/account#support" class="btn btn-secondary">Support Desk</a>`}`
                : `<a href="/login" class="btn btn-primary">Sign In to Zuup</a>
                   <a href="/join" class="btn btn-secondary">Join with Aadhaar KYC</a>`
            }
            <a href="/docs" class="btn btn-secondary">API Docs</a>
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;max-width:460px">
            <div style="padding:10px 12px;border:1px solid var(--border);border-radius:8px;background:rgba(11,11,15,0.8)">
              <div class="mono" style="font-size:11px;color:var(--accent)">FIDO2</div>
              <div style="font-size:13px;font-weight:600;margin-top:2px">Passkey SSO</div>
            </div>
            <div style="padding:10px 12px;border:1px solid var(--border);border-radius:8px;background:rgba(11,11,15,0.8)">
              <div class="mono" style="font-size:11px;color:var(--accent)">PKCE</div>
              <div style="font-size:13px;font-weight:600;margin-top:2px">Aadhaar KYC</div>
            </div>
            <div style="padding:10px 12px;border:1px solid var(--border);border-radius:8px;background:rgba(11,11,15,0.8)">
              <div class="mono" style="font-size:11px;color:var(--accent)">RBAC</div>
              <div style="font-size:13px;font-weight:600;margin-top:2px">8 Staff Roles</div>
            </div>
          </div>
        </div>

        <div id="hero-stage-card" class="card" style="padding:0;overflow:hidden;background:#0a0a0e;border-color:var(--border-strong);box-shadow:0 32px 80px -30px rgba(0,0,0,0.85);transition:transform 220ms var(--ease-out)">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid var(--border);background:#101016;flex-wrap:wrap;gap:8px">
            <div style="display:flex;gap:4px;background:#050505;padding:3px;border-radius:8px;border:1px solid var(--border)">
              <button type="button" id="hero-tab-card" class="btn btn-primary" style="padding:5px 10px;font-size:12px" onclick="switchHeroTab('card')">Zuup ID Pass</button>
              <button type="button" id="hero-tab-health" class="btn" style="padding:5px 10px;font-size:12px;background:transparent;color:var(--muted)" onclick="switchHeroTab('health')">Edge Health</button>
              <button type="button" id="hero-tab-oidc" class="btn" style="padding:5px 10px;font-size:12px;background:transparent;color:var(--muted)" onclick="switchHeroTab('oidc')">OIDC Flow</button>
            </div>
            <span id="live-pill" class="badge badge-ok">Operational</span>
          </div>

          <div id="hero-pane-card" style="padding:22px">
            <div style="border:1px solid rgba(255,61,127,0.38);border-radius:14px;padding:20px;background:radial-gradient(circle at 100% 0%, rgba(255,61,127,0.16), rgba(14,14,20,0.96) 55%)">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px">
                <div style="display:flex;align-items:center;gap:10px">
                  <span class="brand-mark" style="width:32px;height:32px">${ZUUP_LOGO_SVG}</span>
                  <div>
                    <div style="font-weight:700;font-size:14px">Zuup Citizen Pass</div>
                    <div class="mono" style="font-size:10px;color:var(--muted)">auth.zuup.dev / verified-id</div>
                  </div>
                </div>
                <span class="badge badge-ok" style="font-size:11px">Aadhaar KYC ✓</span>
              </div>
              <div style="margin-bottom:16px">
                <div style="font-size:20px;font-weight:700;letter-spacing:-0.02em">${user ? escapeHtml(user.name) : 'Aarav Sharma'}</div>
                <div class="mono" style="font-size:12px;color:var(--muted)">${user ? escapeHtml(user.email) : 'builder@zuup.dev'}</div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding-top:14px;border-top:1px solid rgba(255,255,255,0.1)">
                <div>
                  <div class="mono" style="font-size:10px;color:var(--muted)">ROLE</div>
                  <div style="font-size:12px;font-weight:600;color:#ff8ab3">${user ? escapeHtml(user.role.toUpperCase()) : 'DEVELOPER'}</div>
                </div>
                <div>
                  <div class="mono" style="font-size:10px;color:var(--muted)">PASSKEYS</div>
                  <div style="font-size:12px;font-weight:600">FIDO2 Ready</div>
                </div>
                <div>
                  <div class="mono" style="font-size:10px;color:var(--muted)">SCOPE</div>
                  <div style="font-size:12px;font-weight:600">All Zuup Apps</div>
                </div>
              </div>
            </div>
            <div style="margin-top:14px;display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--muted)">
              <span>Sign in to view your live Member Card, sessions, &amp; apps.</span>
              <a href="/account" style="color:var(--accent);font-weight:600">Open Portal →</a>
            </div>
          </div>

          <div id="hero-pane-health" style="padding:20px;display:none;gap:10px">
            <div style="display:flex;justify-content:space-between;padding:10px 12px;background:#121218;border:1px solid var(--border);border-radius:8px">
              <span style="font-size:13px;color:var(--muted)">Cloudflare Edge</span>
              <span id="probe-edge" class="mono" style="font-size:13px">Checking</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:10px 12px;background:#121218;border:1px solid var(--border);border-radius:8px">
              <span style="font-size:13px;color:var(--muted)">Supabase Upstream</span>
              <span id="probe-db" class="mono" style="font-size:13px">Checking</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:10px 12px;background:#121218;border:1px solid var(--border);border-radius:8px">
              <span style="font-size:13px;color:var(--muted)">Razorpay Gateway</span>
              <span id="probe-pay" class="mono" style="font-size:13px">Checking</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:10px 12px;background:#121218;border:1px solid var(--border);border-radius:8px">
              <span style="font-size:13px;color:var(--muted)">Round-Trip Probe</span>
              <span id="probe-ms" class="mono" style="font-size:13px;color:var(--info)">—</span>
            </div>
          </div>

          <div id="hero-pane-oidc" style="padding:20px;display:none">
            <pre class="mono" style="margin:0;padding:14px;background:#07070a;border:1px solid var(--border);border-radius:8px;font-size:12px;color:#d4d4d8;overflow-x:auto">GET  /.well-known/openid-configuration
GET  /authorize?client_id=validate&amp;response_type=code
POST /api/oauth/token
POST /api/passkey/login/verify
POST /api/kyc/create-session
POST /api/payments/create-session</pre>
            <div style="margin-top:12px;display:flex;justify-content:space-between;align-items:center">
              <a href="/.well-known/openid-configuration" target="_blank" class="mono" style="font-size:12px;color:var(--accent)">View Discovery JSON ↗</a>
              <a href="/api" class="btn btn-secondary" style="padding:6px 12px;font-size:12px">Open API Explorer</a>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="wrap" style="padding:32px 24px 20px;border-top:1px solid var(--border)">
    <div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:14px;margin-bottom:22px">
      <div>
        <div class="mono" style="font-size:11px;color:var(--accent);text-transform:uppercase;letter-spacing:0.08em;margin-bottom:6px">Connected Zuup Ecosystem</div>
        <h2 style="margin:0;font-size:26px;letter-spacing:-0.025em">One account across every Zuup surface</h2>
      </div>
      <a href="/account" class="btn btn-secondary" style="font-size:12px">Manage Connected Apps →</a>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px">
      ${[
        { name: 'Member Account & ID Card', host: 'auth.zuup.dev/account', desc: 'Your Zuup Citizen Pass, FIDO2 Passkeys, Aadhaar KYC, active sessions, and activity logs.', href: '/account' },
        { name: 'Zuup Code IDE', host: 'code.zuup.dev', desc: 'Browser IDE with 20+ languages, live preview, GitHub sync, and cloud projects.', href: 'https://code.zuup.dev' },
        { name: 'Zuup Validate', host: 'validate.zuup.dev', desc: 'Cryptographic certificate verification ledger and Mailmerge PDF batch studio.', href: 'https://validate.zuup.dev' },
        { name: 'Zuup Support Desk', host: 'zuup.raiseaticket.com', desc: 'Submit support requests and track live engineering or KYC resolution.', href: 'https://zuup.raiseaticket.com/#/dashboard' },
        { name: 'Zuup Forms & Link', host: 'forms.zuup.dev · link.zuup.dev', desc: 'Form builder and custom slug short-links with QR analytics.', href: 'https://forms.zuup.dev' },
        { name: 'Staff Control Plane', host: 'dash.zuup.dev', desc: 'Role-gated telemetry, database studio, support triage, and Razorpay billing.', href: 'https://dash.zuup.dev' },
      ]
        .map(
          (app) => `<a href="${escapeHtml(app.href)}" class="card card-lift" style="display:flex;flex-direction:column;justify-content:space-between;padding:20px;gap:12px">
            <div>
              <div class="mono" style="font-size:11px;color:var(--accent);margin-bottom:6px">${escapeHtml(app.host)}</div>
              <h3 style="margin:0 0 6px;font-size:16px">${escapeHtml(app.name)}</h3>
              <p style="margin:0;color:var(--muted);font-size:13px;line-height:1.55">${escapeHtml(app.desc)}</p>
            </div>
            <span class="mono" style="font-size:12px;color:var(--ink)">Launch ↗</span>
          </a>`,
        )
        .join('')}
    </div>
  </section>

  <section class="wrap" style="padding:36px 24px 10px">
    <div style="margin-bottom:20px">
      <div class="mono" style="font-size:11px;color:var(--accent);text-transform:uppercase;letter-spacing:0.08em;margin-bottom:6px">Architecture &amp; Compliance</div>
      <h2 style="margin:0;font-size:24px;letter-spacing:-0.02em">Built for civic trust and developer speed</h2>
    </div>
    <div class="grid-3">
      <div class="card">
        <div class="mono" style="font-size:12px;color:var(--accent);margin-bottom:8px">01 / PASSKEYS &amp; OIDC</div>
        <h3 style="margin:0 0 8px;font-size:17px">Single Sign-On &amp; PKCE</h3>
        <p style="margin:0;color:var(--muted);font-size:14px">Hardware-backed Touch ID / Face ID passkeys, Google OAuth, OTP, and standard OIDC discovery.</p>
      </div>
      <div class="card">
        <div class="mono" style="font-size:12px;color:var(--accent);margin-bottom:8px">02 / CIVIC IDENTITY</div>
        <h3 style="margin:0 0 8px;font-size:17px">Meri Pehchaan KYC</h3>
        <p style="margin:0;color:var(--muted);font-size:14px">DigiLocker PKCE verification storing masked Aadhaar and legal identity claims with 1-click delink.</p>
      </div>
      <div class="card">
        <div class="mono" style="font-size:12px;color:var(--accent);margin-bottom:8px">03 / ROLE GOVERNANCE</div>
        <h3 style="margin:0 0 8px;font-size:17px">Granular RBAC &amp; DPDP</h3>
        <p style="margin:0;color:var(--muted);font-size:14px">Scoped staff tiers (Owner, Admin, Developer, Support, Assistant) plus self-service JSON export and deletion.</p>
      </div>
    </div>
  </section>
</main>
<script>
function switchHeroTab(which) {
  ['card', 'health', 'oidc'].forEach((k) => {
    const p = document.getElementById('hero-pane-' + k);
    const b = document.getElementById('hero-tab-' + k);
    if (p) p.style.display = k === which ? (k === 'health' ? 'grid' : 'block') : 'none';
    if (b) {
      b.className = k === which ? 'btn btn-primary' : 'btn';
      if (k !== which) { b.style.background = 'transparent'; b.style.color = 'var(--muted)'; }
      else { b.style.background = ''; b.style.color = ''; }
    }
  });
}
(function() {
  const stage = document.getElementById('hero-stage-card');
  const canTilt = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (stage && canTilt) {
    stage.addEventListener('mousemove', (e) => {
      const r = stage.getBoundingClientRect();
      const rx = ((e.clientY - r.top) / r.height - 0.5) * -4;
      const ry = ((e.clientX - r.left) / r.width - 0.5) * 5;
      stage.style.transform = 'perspective(1200px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg)';
    });
    stage.addEventListener('mouseleave', () => { stage.style.transform = ''; });
  }
})();
(async function() {
  const t0 = performance.now();
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    const ms = Math.round(performance.now() - t0);
    const setStatus = (id, ok) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = ok ? 'Operational' : 'Unconfigured';
      el.style.color = ok ? '#86efac' : '#fcd34d';
    };
    setStatus('probe-edge', data.edge === 'operational');
    setStatus('probe-db', data.database === 'operational');
    setStatus('probe-pay', data.payments === 'operational');
    const msEl = document.getElementById('probe-ms');
    if (msEl) msEl.textContent = ms + ' ms';
    const pill = document.getElementById('live-pill');
    if (pill) {
      pill.textContent = data.edge === 'operational' ? 'Live · ' + ms + 'ms' : 'Degraded';
      pill.className = data.edge === 'operational' ? 'badge badge-ok' : 'badge badge-warn';
    }
  } catch {
    const pill = document.getElementById('live-pill');
    if (pill) { pill.textContent = 'Offline'; pill.className = 'badge badge-err'; }
  }
})();
</script>`;
  return renderShell({ title: 'Zuup Auth — Edge Identity & Control Plane', body, userBadge: user });
}

export function renderDocsPage(user: ShellUserBadge | null = null): string {
  const body = `
<main class="wrap" style="padding:48px 24px">
  <div style="margin-bottom:32px">
    <div class="badge" style="margin-bottom:12px">Developer Reference</div>
    <h1 style="margin:0 0 10px;font-size:32px;letter-spacing:-0.025em">Zuup Auth API &amp; OIDC Guide</h1>
    <p style="margin:0;color:var(--muted);max-width:65ch">Integrate Zuup Single Sign-On, DigiLocker KYC, and Razorpay checkout across any service in minutes.</p>
  </div>

  <div style="display:grid;gap:20px">
    <section class="card">
      <h2 style="margin:0 0 8px;font-size:18px">1. OpenID Connect Discovery &amp; Login</h2>
      <p style="margin:0 0 14px;color:var(--muted);font-size:14px">Use OIDC discovery or redirect users directly to <code class="mono">/login</code> with your registered <code class="mono">client_id</code> and <code class="mono">redirect_uri</code>.</p>
      <pre class="mono" style="margin:0;padding:16px;background:#09090c;border:1px solid var(--border);border-radius:6px;font-size:13px;overflow-x:auto">GET https://auth.zuup.dev/.well-known/openid-configuration

// Redirect user:
https://auth.zuup.dev/authorize?client_id=zuupclubs&amp;redirect_uri=https://clubs.zuup.dev/callback&amp;response_type=code&amp;code_challenge=...&amp;code_challenge_method=S256</pre>
    </section>

    <section class="card">
      <h2 style="margin:0 0 8px;font-size:18px">2. Exchange Authorization Code (OAuth 2.0 / PKCE)</h2>
      <p style="margin:0 0 14px;color:var(--muted);font-size:14px">Public PKCE SPAs pass <code class="mono">code</code> + <code class="mono">code_verifier</code> (or registered first-party <code class="mono">redirect_uri</code>). Confidential servers pass <code class="mono">client_secret</code>.</p>
      <pre class="mono" style="margin:0;padding:16px;background:#09090c;border:1px solid var(--border);border-radius:6px;font-size:13px;overflow-x:auto">POST https://auth.zuup.dev/api/oauth/token
Content-Type: application/json

{
  "grant_type": "authorization_code",
  "client_id": "zuupclubs",
  "code": "zcode_...",
  "redirect_uri": "https://clubs.zuup.dev/callback"
}</pre>
    </section>

    <section class="card">
      <h2 style="margin:0 0 8px;font-size:18px">3. DigiLocker / Meri Pehchaan KYC Session</h2>
      <pre class="mono" style="margin:0;padding:16px;background:#09090c;border:1px solid var(--border);border-radius:6px;font-size:13px;overflow-x:auto">POST https://auth.zuup.dev/api/kyc/create-session
{
  "redirect_uri": "https://events.zuup.dev/checkin",
  "client_name": "Zuup Events"
}
// Open popup: https://auth.zuup.dev/kyc?session_id={session_id}</pre>
    </section>

    <section class="card">
      <h2 style="margin:0 0 8px;font-size:18px">4. Unified Razorpay Checkout Session</h2>
      <pre class="mono" style="margin:0;padding:16px;background:#09090c;border:1px solid var(--border);border-radius:6px;font-size:13px;overflow-x:auto">POST https://auth.zuup.dev/api/payments/create-session
apikey: YOUR_GATEWAY_SECRET

{
  "amount": 499,
  "currency": "INR",
  "site_name": "Zuup Events",
  "redirect_url": "https://events.zuup.dev/tickets/confirm",
  "webhook_path": "/rest/v1/rpc/mark_ticket_paid",
  "webhook_body": { "ticket_id": "evt_123" }
}</pre>
    </section>
  </div>
</main>`;
  return renderShell({ title: 'Developer Docs — Zuup Auth', body, activeNav: 'docs', userBadge: user });
}

export function renderApiExplorerPage(user: ShellUserBadge | null = null): string {
  const body = `
<main class="wrap" style="padding:48px 24px">
  <div style="margin-bottom:28px">
    <div class="badge" style="margin-bottom:12px">Live Diagnostics</div>
    <h1 style="margin:0 0 10px;font-size:32px;letter-spacing:-0.025em">Edge API Explorer</h1>
    <p style="margin:0;color:var(--muted)">Inspect public discovery and health endpoints directly from your browser.</p>
  </div>

  <div class="grid-2" style="align-items:start">
    <div class="card">
      <h2 style="margin:0 0 14px;font-size:16px">Public Endpoints</h2>
      <div style="display:grid;gap:10px">
        <button class="btn btn-secondary" style="justify-content:space-between" onclick="probe('/health')"><span>GET /health</span><span class="mono" style="color:var(--accent)">Run</span></button>
        <button class="btn btn-secondary" style="justify-content:space-between" onclick="probe('/.well-known/openid-configuration')"><span>GET /.well-known/openid-configuration</span><span class="mono" style="color:var(--accent)">Run</span></button>
        <button class="btn btn-secondary" style="justify-content:space-between" onclick="probe('/api/me')"><span>GET /api/me</span><span class="mono" style="color:var(--muted)">Check Session</span></button>
      </div>
    </div>

    <div class="card" style="background:#0c0c10">
      <div style="display:flex;justify-content:space-between;margin-bottom:10px">
        <span id="probe-path" class="mono" style="font-size:12px;color:var(--muted)">Select an endpoint</span>
        <span id="probe-code" class="mono" style="font-size:12px;color:var(--accent)">—</span>
      </div>
      <pre id="probe-out" class="mono" style="margin:0;padding:14px;background:#09090c;border:1px solid var(--border);border-radius:6px;min-height:220px;font-size:12px;overflow:auto;color:#e4e4e7">Click an endpoint to inspect live JSON response.</pre>
    </div>
  </div>
</main>
<script>
async function probe(path) {
  const pathEl = document.getElementById('probe-path');
  const codeEl = document.getElementById('probe-code');
  const outEl = document.getElementById('probe-out');
  pathEl.textContent = path;
  codeEl.textContent = '...';
  try {
    const res = await fetch(path, { credentials: 'include' });
    codeEl.textContent = 'HTTP ' + res.status;
    const text = await res.text();
    try {
      outEl.textContent = JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      outEl.textContent = text;
    }
  } catch (err) {
    codeEl.textContent = 'ERR';
    outEl.textContent = String(err);
  }
}
</script>`;
  return renderShell({ title: 'API Explorer — Zuup Auth', body, activeNav: 'api', userBadge: user });
}

export function renderLegalPage(kind: 'security' | 'privacy' | 'terms'): string {
  const contentMap = {
    security: {
      title: 'Security Policy — Zuup Auth',
      heading: 'Edge Security Architecture',
      items: [
        'Database credentials (SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY) never leave Cloudflare Worker secrets.',
        'All administrative routes verify signed Supabase JWTs plus server-side role/email RBAC allowlists and constant-time API secrets.',
        'Authentication mutations enforce Cloudflare Turnstile verification and distributed KV rate limiting.',
        'Razorpay payments are validated via server-side HMAC-SHA256 signatures before marking orders paid or invoking database webhooks.',
      ],
    },
    privacy: {
      title: 'Privacy Policy — Zuup Auth',
      heading: 'Privacy & Identity Data Handling',
      items: [
        'Zuup Auth stores only authentication identifiers, audit timestamps, and explicitly consented DigiLocker KYC fields.',
        'Session cookies are marked HttpOnly, Secure, and bound to request fingerprints.',
        'Raw Aadhaar credentials are never stored; only DigiLocker verified metadata and masked last-4 references are persisted.',
      ],
    },
    terms: {
      title: 'Terms of Service — Zuup Auth',
      heading: 'Platform Terms of Service',
      items: [
        'Use of Zuup Auth APIs and subdomains is restricted to authorized Zuup applications and approved partner OAuth clients.',
        'Automated scraping, credential stuffing, or unauthorized PostgREST/RPC probing is rate-limited and logged.',
        'Payment links and event tickets processed via Razorpay remain subject to applicable local regulations and issuer rules.',
      ],
    },
  };
  const cfg = contentMap[kind];
  const body = `
<main class="wrap" style="padding:48px 24px;max-width:860px">
  <h1 style="margin:0 0 18px;font-size:32px;letter-spacing:-0.025em">${cfg.heading}</h1>
  <div class="card">
    <ul style="margin:0;padding-left:20px;display:grid;gap:12px;color:var(--muted)">
      ${cfg.items.map((item) => `<li>${item}</li>`).join('')}
    </ul>
  </div>
</main>`;
  return renderShell({ title: cfg.title, body });
}
