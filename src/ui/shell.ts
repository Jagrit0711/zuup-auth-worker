import { escapeHtml } from '../lib/security';

export const ZUUP_LOGO_SVG = `<img src="/zuupw.png" alt="Zuup" width="26" height="26" style="width:26px;height:26px;object-fit:contain;display:block" />`;

export interface ShellUserBadge {
  email: string;
  name: string;
  role: string;
  isStaff: boolean;
  photoUrl?: string | null;
}

export const BASE_CSS = `
:root {
  --bg: #050505;
  --surface: #0b0b0f;
  --surface-2: #14141a;
  --border: rgba(255, 255, 255, 0.1);
  --border-strong: rgba(255, 255, 255, 0.19);
  --ink: #ffffff;
  --muted: #a1a1aa;
  --accent: #FF3D7F;
  --accent-hover: #e02868;
  --accent-ink: #ffffff;
  --danger: #ef4444;
  --amber: #f59e0b;
  --success: #22c55e;
  --info: #38bdf8;
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
  --radius-card: 12px;
  --radius-ctrl: 8px;
  --sans: 'Inter', ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --accent-font: 'Caveat', cursive;
  --mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--sans);
  font-size: 15px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
a { color: inherit; text-decoration: none; }
code, pre, .mono { font-family: var(--mono); }
.wrap { max-width: 1240px; margin: 0 auto; padding: 0 24px; }
.nav-bar {
  position: sticky; top: 0; z-index: 40;
  background: rgba(5, 5, 5, 0.88);
  backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--border);
}
.nav-inner {
  height: 64px; display: flex; align-items: center; justify-content: space-between; gap: 16px;
}
.brand {
  display: inline-flex; align-items: center; gap: 10px; font-weight: 700; letter-spacing: -0.02em; font-size: 16px;
}
.brand-mark {
  width: 34px; height: 34px; border-radius: var(--radius-ctrl);
  background: #0d0d12;
  border: 1px solid rgba(255, 255, 255, 0.14);
  display: inline-flex; align-items: center; justify-content: center;
  padding: 3px;
  transition: transform 180ms var(--ease-out), border-color 180ms ease;
}
@media (hover: hover) and (pointer: fine) {
  .brand:hover .brand-mark { transform: scale(1.06); border-color: rgba(255, 61, 127, 0.45); }
}
.nav-links { display: flex; align-items: center; gap: 18px; font-size: 14px; color: var(--muted); }
.nav-links a { transition: color 140ms ease; }
.nav-links a:hover, .nav-links a.active { color: var(--ink); }
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  padding: 10px 16px; font-size: 13px; font-weight: 600; font-family: inherit;
  border-radius: var(--radius-ctrl); border: 1px solid transparent;
  cursor: pointer; white-space: nowrap;
  transition: transform 140ms var(--ease-out), background-color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
}
.btn:active { transform: scale(0.97); }
.btn-primary { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); box-shadow: 0 0 22px rgba(255, 61, 127, 0.24); }
.btn-primary:hover { background: var(--accent-hover); }
.btn-secondary { background: var(--surface-2); color: var(--ink); border-color: var(--border-strong); }
.btn-secondary:hover { background: #1e1e26; border-color: rgba(255,255,255,0.28); }
.btn-danger { background: rgba(239, 68, 68, 0.14); color: #fca5a5; border-color: rgba(239, 68, 68, 0.35); }
.btn-danger:hover { background: rgba(239, 68, 68, 0.24); }
.btn-block { width: 100%; }
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-card);
  padding: 24px;
}
@media (hover: hover) and (pointer: fine) {
  .card-lift { transition: transform 180ms var(--ease-out), border-color 180ms ease; }
  .card-lift:hover { transform: translateY(-2px); border-color: rgba(255, 61, 127, 0.36); }
}
.badge {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 3px 10px; border-radius: var(--radius-ctrl);
  font-size: 12px; font-weight: 600;
  background: rgba(255, 61, 127, 0.12); color: #ff8ab3;
  border: 1px solid rgba(255, 61, 127, 0.32);
}
.badge-ok { background: rgba(34, 197, 94, 0.12); color: #86efac; border-color: rgba(34, 197, 94, 0.32); }
.badge-info { background: rgba(56, 189, 248, 0.12); color: #7dd3fc; border-color: rgba(56, 189, 248, 0.32); }
.badge-warn { background: rgba(245, 158, 11, 0.12); color: #fcd34d; border-color: rgba(245, 158, 11, 0.3); }
.badge-err { background: rgba(239, 68, 68, 0.12); color: #fca5a5; border-color: rgba(239, 68, 68, 0.3); }
.dot { width: 7px; height: 7px; border-radius: 999px; background: var(--accent); display: inline-block; }
.field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px; text-align: left; }
.field label { font-size: 13px; font-weight: 500; color: #e4e4e7; }
.field input, .field select, .field textarea {
  width: 100%; padding: 10px 12px; font-size: 14px; font-family: inherit;
  color: var(--ink); background: #0c0c10;
  border: 1px solid var(--border-strong); border-radius: var(--radius-ctrl);
  outline: none; transition: border-color 140ms ease, box-shadow 140ms ease;
}
.field input::placeholder, .field textarea::placeholder { color: #71717a; }
.field input:focus, .field select:focus, .field textarea:focus {
  border-color: var(--accent); box-shadow: 0 0 0 2px rgba(255, 61, 127, 0.22);
}
.alert {
  padding: 10px 12px; border-radius: var(--radius-ctrl); font-size: 13px; margin-bottom: 16px;
  border: 1px solid var(--border);
}
.alert-err { background: rgba(239, 68, 68, 0.12); border-color: rgba(239, 68, 68, 0.35); color: #fecaca; }
.alert-ok { background: rgba(34, 197, 94, 0.12); border-color: rgba(34, 197, 94, 0.35); color: #bbf7d0; }
.grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
.grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; }
.site-footer {
  border-top: 1px solid var(--border); padding: 44px 0; margin-top: 64px;
  font-size: 13px; color: var(--muted);
}
.footer-grid { display: grid; grid-template-columns: 1.5fr 1fr 1fr 1fr; gap: 28px; }
.footer-grid h4 { margin: 0 0 12px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--ink); }
.footer-grid ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.footer-grid a:hover { color: var(--ink); }
.mobile-nav-btn { display: none; }
.mobile-drawer { display: none; border-top: 1px solid var(--border); padding: 14px 24px 18px; background: #08080b; }
.mobile-drawer.open { display: grid; gap: 8px; }
@media (max-width: 900px) {
  .grid-2, .grid-3, .footer-grid { grid-template-columns: 1fr; }
  .nav-hide-mobile { display: none; }
  .mobile-nav-btn { display: inline-flex; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
`;

export function renderShell(options: {
  title: string;
  body: string;
  showNav?: boolean;
  showFooter?: boolean;
  extraHead?: string;
  activeNav?: string;
  userBadge?: ShellUserBadge | null;
}): string {
  const { title, body, showNav = true, showFooter = true, extraHead = '', activeNav = '', userBadge = null } = options;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <link rel="icon" type="image/png" href="/favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Caveat:wght@600&family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>${BASE_CSS}</style>
  ${extraHead}
</head>
<body>
${
  showNav
    ? `<header class="nav-bar">
  <div class="wrap nav-inner">
    <a href="/" class="brand">
      <span class="brand-mark">${ZUUP_LOGO_SVG}</span>
      <span>Zuup <span style="font-family:var(--accent-font);font-size:21px;color:var(--accent);font-weight:600">Auth</span></span>
    </a>
    <nav class="nav-links" aria-label="Primary navigation">
      <a href="/account" class="nav-hide-mobile ${activeNav === 'account' ? 'active' : ''}">My Account</a>
      <a href="/join" class="nav-hide-mobile ${activeNav === 'join' ? 'active' : ''}">Join &amp; KYC</a>
      <a href="/docs" class="nav-hide-mobile ${activeNav === 'docs' ? 'active' : ''}">Docs</a>
      <a href="/api" class="nav-hide-mobile ${activeNav === 'api' ? 'active' : ''}">API Explorer</a>
      <a href="https://zuup.raiseaticket.com/#/dashboard" target="_blank" rel="noopener" class="nav-hide-mobile">Support</a>
      ${
        userBadge
          ? `${userBadge.isStaff ? `<a href="https://dash.zuup.dev" class="btn btn-secondary" style="padding:7px 12px;font-size:12px">Control Plane</a>` : ''}
             <a href="/account" class="btn btn-primary" style="display:inline-flex;align-items:center;gap:7px;padding:6px 11px 6px 7px;font-size:12px">
               <span style="position:relative;width:24px;height:24px;display:grid;place-items:center;border-radius:7px;overflow:hidden;background:rgba(255,255,255,0.14);font-size:11px;font-weight:700">
                 ${userBadge.photoUrl ? `<img src="${escapeHtml(userBadge.photoUrl)}" alt="" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'" style="width:100%;height:100%;object-fit:cover" />` : ''}
                 <span style="${userBadge.photoUrl ? 'display:none;' : ''}position:absolute;inset:0;place-items:center">${escapeHtml(userBadge.name.slice(0, 1).toUpperCase())}</span>
               </span>
               <span>${escapeHtml(userBadge.name)}</span>
             </a>`
          : `<a href="/login" class="btn btn-primary" style="padding:8px 14px">Sign In</a>`
      }
      <button type="button" class="btn btn-secondary mobile-nav-btn" style="padding:7px 10px" onclick="document.getElementById('zuup-mob-nav')?.classList.toggle('open')" aria-label="Toggle Menu">Menu</button>
    </nav>
  </div>
  <div id="zuup-mob-nav" class="mobile-drawer">
    <a href="/account" class="btn btn-secondary" style="justify-content:flex-start">My Account &amp; Zuup Card</a>
    <a href="/join" class="btn btn-secondary" style="justify-content:flex-start">Join &amp; Aadhaar KYC</a>
    <a href="/docs" class="btn btn-secondary" style="justify-content:flex-start">Developer Docs</a>
    <a href="/api" class="btn btn-secondary" style="justify-content:flex-start">API Explorer</a>
    <a href="https://zuup.raiseaticket.com/#/dashboard" target="_blank" rel="noopener" class="btn btn-secondary" style="justify-content:flex-start">Support Tickets ↗</a>
    <a href="https://dash.zuup.dev" class="btn btn-secondary" style="justify-content:flex-start">Control Plane</a>
  </div>
</header>`
    : ''
}
${body}
${
  showFooter
    ? `<footer class="site-footer">
  <div class="wrap">
    <div class="footer-grid">
      <div>
        <div class="brand" style="margin-bottom:10px">
          <span class="brand-mark">${ZUUP_LOGO_SVG}</span>
          <span>Zuup Auth</span>
        </div>
        <p style="margin:0;max-width:34ch;line-height:1.6">Zero-trust edge identity, OIDC single sign-on, DigiLocker KYC, and Razorpay gateway for the Zuup ecosystem.</p>
      </div>
      <div>
        <h4>Identity</h4>
        <ul>
          <li><a href="/login">Sign In</a></li>
          <li><a href="/account">My Account &amp; ID Card</a></li>
          <li><a href="/join">Join &amp; Aadhaar KYC</a></li>
          <li><a href="https://dash.zuup.dev">Control Plane</a></li>
        </ul>
      </div>
      <div>
        <h4>Ecosystem</h4>
        <ul>
          <li><a href="https://zuup.dev">zuup.dev</a></li>
          <li><a href="https://code.zuup.dev">code.zuup.dev</a></li>
          <li><a href="https://validate.zuup.dev">validate.zuup.dev</a></li>
          <li><a href="https://zuup.raiseaticket.com/#/dashboard" target="_blank" rel="noopener">Support Portal</a></li>
        </ul>
      </div>
      <div>
        <h4>Legal &amp; API</h4>
        <ul>
          <li><a href="/docs">Developer Docs</a></li>
          <li><a href="/security">Security Policy</a></li>
          <li><a href="/privacy">Privacy Policy</a></li>
          <li><a href="/.well-known/openid-configuration">OIDC Discovery</a></li>
        </ul>
      </div>
    </div>
    <div style="margin-top:28px;padding-top:18px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px">
      <span>&copy; ${new Date().getUTCFullYear()} Zuup. Edge runtime powered by Cloudflare Workers.</span>
      <span class="mono" style="color:var(--accent)">TLS 1.3 · FIDO2 Passkeys · DigiLocker PKCE</span>
    </div>
  </div>
</footer>`
    : ''
}
</body>
</html>`;
}
