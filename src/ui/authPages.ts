import { escapeHtml } from '../lib/security';
import { BASE_CSS, renderShell, ZUUP_LOGO_SVG } from './shell';

export function renderAuthPage(options: {
  mode: 'login' | 'signup' | 'forgot';
  error?: string;
  siteName?: string;
  turnstileSiteKey: string;
  clientId?: string;
  redirectUri?: string;
  redirectTo?: string;
  scopes?: string[];
  codeChallenge?: string;
  codeChallengeMethod?: string;
}): string {
  const {
    mode,
    error,
    siteName = 'Zuup',
    turnstileSiteKey,
    clientId = '',
    redirectUri = '',
    redirectTo = '',
    scopes = ['openid', 'profile', 'email'],
    codeChallenge = '',
    codeChallengeMethod = '',
  } = options;

  const pageTitle =
    mode === 'signup'
      ? `Create Account — ${siteName} | Zuup Auth`
      : mode === 'forgot'
        ? `Reset Password — ${siteName} | Zuup Auth`
        : `Sign In to ${siteName} | Zuup Auth`;

  const googleParams = new URLSearchParams();
  if (clientId) googleParams.set('client_id', clientId);
  if (redirectUri) googleParams.set('redirect_uri', redirectUri);
  if (redirectTo) googleParams.set('redirect_to', redirectTo);
  const googleHref = `/auth/google${googleParams.toString() ? `?${googleParams.toString()}` : ''}`;

  const body = `
<main style="min-height:100dvh;display:grid;grid-template-columns:1fr 1fr">
  <aside class="auth-aside" style="padding:48px;background:#0c0c10;border-right:1px solid var(--border);display:flex;flex-direction:column;justify-content:space-between">
    <div>
      <a href="/" class="brand">
        <span class="brand-mark">${ZUUP_LOGO_SVG}</span>
        <span>Zuup Auth</span>
      </a>
    </div>
    <div style="max-width:440px">
      <div class="badge" style="margin-bottom:16px"><span class="dot"></span>${escapeHtml(siteName)}</div>
      <h1 style="margin:0 0 14px;font-size:34px;line-height:1.12;letter-spacing:-0.03em">
        ${mode === 'signup' ? 'Create your Zuup identity.' : mode === 'forgot' ? 'Recover account access.' : `Continue to ${escapeHtml(siteName)}.`}
      </h1>
      <p style="margin:0 0 24px;color:var(--muted);font-size:15px;line-height:1.6">
        Single sign-on powered by Cloudflare edge security, Turnstile verification, and isolated session cookies.
      </p>
      ${
        clientId
          ? `<div class="card" style="padding:16px;background:var(--surface)">
              <div class="mono" style="font-size:11px;color:var(--accent);margin-bottom:8px">AUTHORIZED OAUTH CLIENT</div>
              <div style="font-size:13px;font-weight:600;margin-bottom:6px">${escapeHtml(clientId)}</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px">
                ${scopes.map((s) => `<span class="mono" style="font-size:11px;padding:2px 8px;border-radius:4px;background:#18181d;border:1px solid var(--border);color:#d4d4d8">${escapeHtml(s)}</span>`).join('')}
              </div>
            </div>`
          : ''
      }
    </div>
    <div class="mono" style="font-size:12px;color:#71717a">auth.zuup.dev · Zero-Trust Gateway</div>
  </aside>

  <section style="display:flex;align-items:center;justify-content:center;padding:32px 24px">
    <div style="width:100%;max-width:420px">
      <div style="margin-bottom:24px">
        <div class="auth-mobile-brand" style="display:none;margin-bottom:18px">
          <a href="/" class="brand"><span class="brand-mark">${ZUUP_LOGO_SVG}</span><span>Zuup Auth</span></a>
        </div>
        <h2 style="margin:0 0 6px;font-size:24px;letter-spacing:-0.02em">
          ${mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Reset password' : 'Sign in'}
        </h2>
        <p style="margin:0;color:var(--muted);font-size:14px">
          ${mode === 'forgot' ? 'Enter your email for a password recovery link.' : `Authenticate into ${escapeHtml(siteName)}.`}
        </p>
      </div>

      ${error ? `<div id="auth-alert" class="alert alert-err">${escapeHtml(error)}</div>` : '<div id="auth-alert" class="alert" style="display:none"></div>'}

      ${
        mode !== 'forgot'
          ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-ctrl);margin-bottom:18px">
              <button type="button" id="tab-pw" class="btn btn-secondary" style="border-color:transparent" onclick="switchTab('password')">Password</button>
              <button type="button" id="tab-otp" class="btn" style="background:transparent;color:var(--muted)" onclick="switchTab('otp')">Email OTP</button>
            </div>`
          : ''
      }

      <form id="auth-form" onsubmit="handleAuthSubmit(event)">
        ${
          mode === 'signup'
            ? `<div class="field"><label for="name">Full Name</label><input id="name" name="name" type="text" placeholder="Your name" required /></div>`
            : ''
        }
        <div class="field">
          <label for="email">Email Address</label>
          <input id="email" name="email" type="email" autocomplete="email" placeholder="you@zuup.dev" required />
        </div>

        ${
          mode === 'login' || mode === 'signup'
            ? `<div id="pw-group" class="field">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <label for="password">Password</label>
                  ${mode === 'login' ? '<a href="/forgot-password" style="font-size:12px;color:var(--accent)">Forgot password?</a>' : ''}
                </div>
                <input id="password" name="password" type="password" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}" placeholder="Minimum 6 characters" minlength="6" required />
              </div>`
            : ''
        }

        <div id="otp-group" class="field" style="display:none">
          <label for="otp-code">6-Digit Email Code</label>
          <input id="otp-code" name="otp" type="text" inputmode="numeric" placeholder="Enter code from email" />
        </div>

        <div style="margin:14px 0 18px">
          <div class="cf-turnstile" data-sitekey="${escapeHtml(turnstileSiteKey)}" data-theme="dark"></div>
        </div>

        <button id="submit-btn" type="submit" class="btn btn-primary btn-block">
          ${mode === 'signup' ? 'Create Account' : mode === 'forgot' ? 'Send Reset Link' : 'Sign In'}
        </button>
      </form>

      ${
        mode !== 'forgot'
          ? `<div style="margin:20px 0;display:flex;align-items:center;gap:12px;color:#71717a;font-size:12px">
              <div style="flex:1;height:1px;background:var(--border)"></div><span>OR</span><div style="flex:1;height:1px;background:var(--border)"></div>
            </div>
            <a href="${escapeHtml(googleHref)}" class="btn btn-secondary btn-block">
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.5 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"/></svg>
              Continue with Google
            </a>`
          : ''
      }

      <div style="margin-top:22px;text-align:center;font-size:13px;color:var(--muted)">
        ${
          mode === 'signup'
            ? 'Already have an account? <a href="/login" style="color:var(--accent);font-weight:600">Sign in</a>'
            : mode === 'forgot'
              ? 'Remembered your password? <a href="/login" style="color:var(--accent);font-weight:600">Back to sign in</a>'
              : 'New to Zuup? <a href="/signup" style="color:var(--accent);font-weight:600">Create an account</a>'
        }
      </div>
    </div>
  </section>
</main>
<style>
@media (max-width: 900px) {
  main { grid-template-columns: 1fr !important; }
  .auth-aside { display: none !important; }
  .auth-mobile-brand { display: block !important; }
}
</style>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
<script>
const CTX = {
  mode: ${JSON.stringify(mode)},
  client_id: ${JSON.stringify(clientId)},
  redirect_uri: ${JSON.stringify(redirectUri)},
  redirect_to: ${JSON.stringify(redirectTo)},
  code_challenge: ${JSON.stringify(codeChallenge)},
  code_challenge_method: ${JSON.stringify(codeChallengeMethod)}
};
let activeMethod = 'password';
let otpSent = false;

function showAlert(msg, ok) {
  const el = document.getElementById('auth-alert');
  el.style.display = 'block';
  el.className = 'alert ' + (ok ? 'alert-ok' : 'alert-err');
  el.textContent = msg;
}

function switchTab(method) {
  activeMethod = method;
  const pw = document.getElementById('pw-group');
  const pwInput = document.getElementById('password');
  const otp = document.getElementById('otp-group');
  const tabPw = document.getElementById('tab-pw');
  const tabOtp = document.getElementById('tab-otp');
  const btn = document.getElementById('submit-btn');
  if (method === 'otp') {
    if (pw) pw.style.display = 'none';
    if (pwInput) pwInput.required = false;
    otp.style.display = otpSent ? 'flex' : 'none';
    tabOtp.className = 'btn btn-secondary';
    tabPw.className = 'btn';
    tabPw.style.background = 'transparent';
    tabPw.style.color = 'var(--muted)';
    btn.textContent = otpSent ? 'Verify Code' : 'Send Email Code';
  } else {
    if (pw) pw.style.display = 'flex';
    if (pwInput) pwInput.required = true;
    otp.style.display = 'none';
    tabPw.className = 'btn btn-secondary';
    tabOtp.className = 'btn';
    tabOtp.style.background = 'transparent';
    tabOtp.style.color = 'var(--muted)';
    btn.textContent = CTX.mode === 'signup' ? 'Create Account' : 'Sign In';
  }
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('submit-btn');
  const orig = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Processing...';
  const form = e.target;
  const email = form.email.value.trim();
  const password = form.password ? form.password.value : '';
  const name = form.name ? form.name.value.trim() : '';
  const otp = form.otp ? form.otp.value.trim() : '';
  const turnstileInput = form.querySelector('input[name="cf-turnstile-response"]');
  const turnstileToken = turnstileInput ? turnstileInput.value : '';

  try {
    let endpoint = '/api/login';
    let payload = {
      email,
      password,
      turnstileToken,
      client_id: CTX.client_id || undefined,
      redirect_uri: CTX.redirect_uri || undefined,
      redirect_to: CTX.redirect_to || undefined,
      code_challenge: CTX.code_challenge || undefined,
      code_challenge_method: CTX.code_challenge_method || undefined
    };

    if (CTX.mode === 'forgot') {
      endpoint = '/api/reset-password';
      payload = { email, turnstileToken };
    } else if (activeMethod === 'otp') {
      if (!otpSent) {
        endpoint = '/api/otp/send';
        payload = { email, turnstileToken };
      } else {
        endpoint = '/api/otp/verify';
        payload = {
          email,
          token: otp,
          client_id: CTX.client_id || undefined,
          redirect_uri: CTX.redirect_uri || undefined,
          redirect_to: CTX.redirect_to || undefined
        };
      }
    } else if (CTX.mode === 'signup') {
      endpoint = '/api/signup';
      payload.name = name;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');

    if (CTX.mode === 'forgot') {
      showAlert('Password recovery email sent. Check your inbox.', true);
    } else if (activeMethod === 'otp' && !otpSent) {
      otpSent = true;
      switchTab('otp');
      showAlert('Verification code sent to ' + email, true);
    } else if (data.requires_confirmation) {
      showAlert(data.message || 'Check your email to confirm your account.', true);
    } else if (data.redirect_to) {
      window.location.href = data.redirect_to;
    } else {
      window.location.href = CTX.redirect_to || CTX.redirect_uri || 'https://zuup.dev/dashboard';
    }
  } catch (err) {
    showAlert(err.message || 'Authentication failed', false);
    if (window.turnstile) {
      try { window.turnstile.reset(); } catch {}
    }
  } finally {
    btn.disabled = false;
    btn.textContent = orig;
  }
}
</script>`;

  return renderShell({ title: pageTitle, body, showNav: false, showFooter: false });
}

export function renderUpdatePasswordPage(turnstileSiteKey: string): string {
  const body = `
<main style="min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px">
  <div class="card" style="width:100%;max-width:420px">
    <div class="brand" style="margin-bottom:20px"><span class="brand-mark">${ZUUP_LOGO_SVG}</span><span>Zuup Auth</span></div>
    <h1 style="margin:0 0 8px;font-size:22px">Set New Password</h1>
    <p style="margin:0 0 20px;color:var(--muted);font-size:14px">Enter a new strong password for your Zuup account.</p>
    <div id="up-alert" class="alert" style="display:none"></div>
    <form onsubmit="submitNewPassword(event)">
      <div class="field">
        <label for="new-password">New Password</label>
        <input id="new-password" type="password" minlength="6" placeholder="Minimum 6 characters" required />
      </div>
      <div class="field">
        <label for="confirm-password">Confirm Password</label>
        <input id="confirm-password" type="password" minlength="6" placeholder="Repeat password" required />
      </div>
      <div style="margin:12px 0 18px"><div class="cf-turnstile" data-sitekey="${escapeHtml(turnstileSiteKey)}" data-theme="dark"></div></div>
      <button id="up-btn" type="submit" class="btn btn-primary btn-block">Update Password</button>
    </form>
  </div>
</main>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
<script>
async function submitNewPassword(e) {
  e.preventDefault();
  const alertEl = document.getElementById('up-alert');
  const pw = document.getElementById('new-password').value;
  const confirm = document.getElementById('confirm-password').value;
  if (pw !== confirm) {
    alertEl.style.display = 'block';
    alertEl.className = 'alert alert-err';
    alertEl.textContent = 'Passwords do not match.';
    return;
  }
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const access_token = hash.get('access_token') || undefined;
  const code = search.get('code') || undefined;
  const turnstileInput = document.querySelector('input[name="cf-turnstile-response"]');
  const turnstileToken = turnstileInput ? turnstileInput.value : '';
  const res = await fetch('/api/update-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ access_token, code, password: pw, turnstileToken })
  });
  const data = await res.json();
  alertEl.style.display = 'block';
  if (!res.ok) {
    alertEl.className = 'alert alert-err';
    alertEl.textContent = data.error || 'Failed to update password.';
    return;
  }
  alertEl.className = 'alert alert-ok';
  alertEl.textContent = 'Password updated cleanly. Redirecting to sign in...';
  setTimeout(() => { window.location.href = search.get('redirect_to') || '/login'; }, 1500);
}
</script>`;
  return renderShell({ title: 'Update Password — Zuup Auth', body, showNav: false, showFooter: false });
}

export function renderKycPage(options: {
  sessionId: string;
  clientName: string;
  loggedInEmail?: string;
}): string {
  const { sessionId, clientName, loggedInEmail } = options;
  const body = `
<main style="min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px">
  <div class="card" style="width:100%;max-width:460px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px">
      <div class="brand"><span class="brand-mark">${ZUUP_LOGO_SVG}</span><span>Zuup KYC</span></div>
      <span class="badge">Meri Pehchaan PKCE</span>
    </div>
    <h1 style="margin:0 0 8px;font-size:22px">Identity Verification</h1>
    <p style="margin:0 0 20px;color:var(--muted);font-size:14px">
      <strong>${escapeHtml(clientName)}</strong> requests government-verified identity confirmation via DigiLocker.
    </p>
    <div id="kyc-alert" class="alert" style="display:none"></div>
    ${
      loggedInEmail
        ? `<div style="padding:12px;background:#0c0c10;border:1px solid var(--border);border-radius:6px;margin-bottom:18px;font-size:13px">
             Signed in as <strong class="mono">${escapeHtml(loggedInEmail)}</strong>
           </div>
           <button id="kyc-start-btn" class="btn btn-primary btn-block" onclick="startKyc()">Verify with DigiLocker</button>`
        : `<div class="alert alert-err">Sign in first so your verified KYC credential attaches to your Zuup identity.</div>
           <a href="/login?redirect_to=${encodeURIComponent(`https://auth.zuup.dev/kyc?session_id=${sessionId}`)}" class="btn btn-primary btn-block">Sign In to Continue</a>`
    }
  </div>
</main>
<script>
async function startKyc() {
  const btn = document.getElementById('kyc-start-btn');
  const alertEl = document.getElementById('kyc-alert');
  btn.disabled = true;
  btn.textContent = 'Connecting to Meri Pehchaan...';
  try {
    const res = await fetch('/api/kyc/initiate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: ${JSON.stringify(sessionId)} })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to initiate KYC');
    window.location.href = data.authorize_url;
  } catch (err) {
    alertEl.style.display = 'block';
    alertEl.className = 'alert alert-err';
    alertEl.textContent = err.message;
    btn.disabled = false;
    btn.textContent = 'Verify with DigiLocker';
  }
}
</script>`;
  return renderShell({ title: `Verify Identity — ${clientName}`, body, showNav: false, showFooter: false });
}

export function renderPayPage(options: {
  sessionId: string;
  orderId: string;
  amountPaise: number;
  currency: string;
  siteName: string;
  razorpayKeyId: string;
  alreadyPaid: boolean;
}): string {
  const { sessionId, orderId, amountPaise, currency, siteName, razorpayKeyId, alreadyPaid } = options;
  const formattedAmount = (amountPaise / 100).toFixed(2);
  const body = `
<main style="min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px">
  <div class="card" style="width:100%;max-width:440px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px">
      <div class="brand"><span class="brand-mark">${ZUUP_LOGO_SVG}</span><span>Zuup Pay</span></div>
      <span class="badge">${alreadyPaid ? 'Paid' : 'Razorpay Edge'}</span>
    </div>
    <h1 style="margin:0 0 6px;font-size:22px">${escapeHtml(siteName)}</h1>
    <p style="margin:0 0 20px;color:var(--muted);font-size:13px">Order <span class="mono">${escapeHtml(orderId)}</span></p>
    <div style="padding:18px;background:#0c0c10;border:1px solid var(--border);border-radius:6px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:baseline">
      <span style="color:var(--muted);font-size:13px">Total Payable</span>
      <span class="mono" style="font-size:28px;font-weight:700;color:var(--accent)">${escapeHtml(currency)} ${escapeHtml(formattedAmount)}</span>
    </div>
    <div id="pay-alert" class="alert" style="display:none"></div>
    ${
      alreadyPaid
        ? `<div class="alert alert-ok">This session has already been verified and completed.</div>`
        : `<button id="pay-btn" class="btn btn-primary btn-block" onclick="openCheckout()">Pay Now</button>`
    }
  </div>
</main>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<script>
function openCheckout() {
  const alertEl = document.getElementById('pay-alert');
  const rzp = new Razorpay({
    key: ${JSON.stringify(razorpayKeyId)},
    amount: ${JSON.stringify(amountPaise)},
    currency: ${JSON.stringify(currency)},
    name: ${JSON.stringify(siteName)},
    order_id: ${JSON.stringify(orderId)},
    theme: { color: '#10b981' },
    handler: async function(response) {
      const btn = document.getElementById('pay-btn');
      btn.disabled = true;
      btn.textContent = 'Verifying Signature...';
      try {
        const verifyReq = await fetch('/api/payments/verify-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            session_id: ${JSON.stringify(sessionId)},
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature
          })
        });
        const verifyData = await verifyReq.json();
        if (!verifyReq.ok) throw new Error(verifyData.error || 'Verification failed');
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage({ type: 'ZUUP_PAYMENT', status: 'success', url: verifyData.redirect_url }, '*');
          }
        } catch {}
        window.location.href = verifyData.redirect_url;
      } catch (err) {
        alertEl.style.display = 'block';
        alertEl.className = 'alert alert-err';
        alertEl.textContent = err.message;
        btn.disabled = false;
        btn.textContent = 'Pay Now';
      }
    }
  });
  rzp.open();
}
</script>`;
  return renderShell({ title: `Checkout — ${siteName}`, body, showNav: false, showFooter: false });
}

export function renderAdminDeniedPage(currentUrl: string): string {
  const loginRedirect = encodeURIComponent(`https://auth.zuup.dev/login?redirect_to=${encodeURIComponent(currentUrl)}`);
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /><title>Admin Access Required | Zuup</title><style>${BASE_CSS}</style></head>
<body style="min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px">
  <div class="card" style="max-width:420px;width:100%;text-align:center">
    <div class="badge badge-err" style="margin-bottom:14px">403 · Admin Required</div>
    <h1 style="margin:0 0 10px;font-size:20px">Administrator Access Required</h1>
    <p style="margin:0 0 22px;font-size:13px;color:var(--muted)">Your current session does not hold administrator privileges for this control plane.</p>
    <div style="display:grid;gap:10px">
      <a href="/api/logout?redirect_to=${loginRedirect}" class="btn btn-primary btn-block">Sign In with Admin Account</a>
      <a href="https://zuup.dev" class="btn btn-secondary btn-block">Return to Zuup Home</a>
    </div>
  </div>
</body>
</html>`;
}
