import { escapeHtml } from '../lib/security';

export const ZUUP_LOGO_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2L4 5.5v6.2c0 5.1 3.4 9.7 8 10.8 4.6-1.1 8-5.7 8-10.8V5.5L12 2z"></path><path d="M8.5 9.5h7l-7 5h7"></path></svg>`;

export const BASE_CSS = `
:root {
  --bg: #050505;
  --surface: #0d0d10;
  --surface-2: #16161b;
  --border: rgba(255, 255, 255, 0.11);
  --border-strong: rgba(255, 255, 255, 0.2);
  --ink: #ffffff;
  --muted: #a1a1aa;
  --accent: #FF3D7F;
  --accent-hover: #e02868;
  --accent-ink: #ffffff;
  --danger: #ef4444;
  --amber: #f59e0b;
  --success: #22c55e;
  --radius-card: 10px;
  --radius-ctrl: 7px;
  --sans: 'Inter', ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --accent-font: 'Caveat', cursive;
  --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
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
.wrap { max-width: 1200px; margin: 0 auto; padding: 0 24px; }
.nav-bar {
  position: sticky; top: 0; z-index: 40;
  background: rgba(9, 9, 11, 0.88);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border);
}
.nav-inner {
  height: 64px; display: flex; align-items: center; justify-content: space-between; gap: 16px;
}
.brand {
  display: inline-flex; align-items: center; gap: 10px; font-weight: 700; letter-spacing: -0.02em; font-size: 16px;
}
.brand-mark {
  width: 32px; height: 32px; border-radius: var(--radius-ctrl);
  background: rgba(255, 61, 127, 0.14); color: var(--accent);
  border: 1px solid rgba(255, 61, 127, 0.35);
  display: inline-flex; align-items: center; justify-content: center;
}
.nav-links { display: flex; align-items: center; gap: 20px; font-size: 14px; color: var(--muted); }
.nav-links a:hover { color: var(--ink); }
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  padding: 10px 16px; font-size: 13px; font-weight: 600;
  border-radius: var(--radius-ctrl); border: 1px solid transparent;
  cursor: pointer; white-space: nowrap; transition: background-color 140ms, border-color 140ms, transform 80ms;
}
.btn:active { transform: translateY(1px) scale(0.985); }
.btn-primary { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); box-shadow: 0 0 20px rgba(255, 61, 127, 0.22); }
.btn-primary:hover { background: var(--accent-hover); }
.btn-secondary { background: var(--surface-2); color: var(--ink); border-color: var(--border-strong); }
.btn-secondary:hover { background: #222229; }
.btn-danger { background: rgba(239, 68, 68, 0.14); color: #fca5a5; border-color: rgba(239, 68, 68, 0.35); }
.btn-danger:hover { background: rgba(239, 68, 68, 0.24); }
.btn-block { width: 100%; }
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-card);
  padding: 24px;
}
.badge {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 3px 10px; border-radius: var(--radius-ctrl);
  font-size: 12px; font-weight: 600;
  background: rgba(255, 61, 127, 0.12); color: #ff85b0;
  border: 1px solid rgba(255, 61, 127, 0.3);
}
.badge-warn { background: rgba(245, 158, 11, 0.12); color: #fcd34d; border-color: rgba(245, 158, 11, 0.3); }
.badge-err { background: rgba(239, 68, 68, 0.12); color: #fca5a5; border-color: rgba(239, 68, 68, 0.3); }
.dot { width: 7px; height: 7px; border-radius: 999px; background: var(--accent); display: inline-block; }
.field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px; text-align: left; }
.field label { font-size: 13px; font-weight: 500; color: #e4e4e7; }
.field input, .field select, .field textarea {
  width: 100%; padding: 10px 12px; font-size: 14px; font-family: inherit;
  color: var(--ink); background: #0c0c0f;
  border: 1px solid var(--border-strong); border-radius: var(--radius-ctrl);
  outline: none; transition: border-color 140ms, box-shadow 140ms;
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
.alert-ok { background: rgba(16, 185, 129, 0.12); border-color: rgba(16, 185, 129, 0.35); color: #a7f3d0; }
.grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
.grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; }
.site-footer {
  border-top: 1px solid var(--border); padding: 40px 0; margin-top: 64px;
  font-size: 13px; color: var(--muted);
}
.footer-grid { display: grid; grid-template-columns: 1.5fr 1fr 1fr 1fr; gap: 28px; }
.footer-grid h4 { margin: 0 0 12px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--ink); }
.footer-grid ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.footer-grid a:hover { color: var(--ink); }
@media (max-width: 900px) {
  .grid-2, .grid-3, .footer-grid { grid-template-columns: 1fr; }
  .nav-hide-mobile { display: none; }
}
`;

export function renderShell(options: {
  title: string;
  body: string;
  showNav?: boolean;
  showFooter?: boolean;
  extraHead?: string;
}): string {
  const { title, body, showNav = true, showFooter = true, extraHead = '' } = options;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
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
      <span>Zuup Auth</span>
    </a>
    <nav class="nav-links">
      <a href="/docs" class="nav-hide-mobile">Docs</a>
      <a href="/api" class="nav-hide-mobile">API Explorer</a>
      <a href="/security" class="nav-hide-mobile">Security</a>
      <a href="https://dash.auth.zuup.dev" class="nav-hide-mobile">Control Plane</a>
      <a href="/login" class="btn btn-primary">Sign In</a>
    </nav>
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
        <h4>Platform</h4>
        <ul>
          <li><a href="/login">Sign In</a></li>
          <li><a href="/docs">Developer Docs</a></li>
          <li><a href="/api">API Explorer</a></li>
          <li><a href="https://dash.auth.zuup.dev">Control Plane</a></li>
        </ul>
      </div>
      <div>
        <h4>Ecosystem</h4>
        <ul>
          <li><a href="https://zuup.dev">zuup.dev</a></li>
          <li><a href="https://code.zuup.dev">code.zuup.dev</a></li>
          <li><a href="https://refer.zuup.dev">refer.zuup.dev</a></li>
          <li><a href="https://clubs.zuup.dev">clubs.zuup.dev</a></li>
        </ul>
      </div>
      <div>
        <h4>Legal</h4>
        <ul>
          <li><a href="/security">Security Policy</a></li>
          <li><a href="/privacy">Privacy Policy</a></li>
          <li><a href="/terms">Terms of Service</a></li>
          <li><a href="/.well-known/openid-configuration">OIDC Discovery</a></li>
        </ul>
      </div>
    </div>
    <div style="margin-top:28px;padding-top:18px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px">
      <span>&copy; ${new Date().getUTCFullYear()} Zuup. Edge runtime powered by Cloudflare Workers.</span>
      <span class="mono" style="color:var(--accent)">TLS 1.3 · Turnstile · HMAC-SHA256</span>
    </div>
  </div>
</footer>`
    : ''
}
</body>
</html>`;
}
