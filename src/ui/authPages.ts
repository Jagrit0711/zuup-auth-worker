import { escapeHtml } from '../lib/security';
import { BASE_CSS, renderShell, ZUUP_LOGO_SVG } from './shell';

const PASSKEY_ICON_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 18v3c0 .6.4 1 1 1h4v-3h3v-3h2l1.4-1.4a6.5 6.5 0 1 0-4-4Z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/></svg>`;

const GOOGLE_ICON_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.5 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"/></svg>`;

const WEBAUTHN_CLIENT_HELPERS = `
function b64uToBuf(b64u) {
  const padded = b64u.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64u.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
function bufToB64u(buf) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/g, '');
}
`;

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

  const ssoParams = new URLSearchParams();
  if (clientId) ssoParams.set('client_id', clientId);
  if (redirectUri) ssoParams.set('redirect_uri', redirectUri);
  if (redirectTo) ssoParams.set('redirect_to', redirectTo);
  const qs = ssoParams.toString() ? `?${ssoParams.toString()}` : '';
  const googleHref = `/auth/google${qs}`;
  const loginHref = `/login${qs}`;
  const signupHref = `/signup${qs}`;
  const forgotHref = `/forgot-password${qs}`;

  const body = `
<main style="min-height:100dvh;display:grid;grid-template-columns:1fr 1fr">
  <aside class="auth-aside" style="padding:48px;background:#0c0c10;border-right:1px solid var(--border);display:flex;flex-direction:column;justify-content:space-between;background-image:radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px);background-size:24px 24px">
    <div style="display:flex;align-items:center;justify-content:space-between">
      <a href="/" class="brand">
        <span class="brand-mark">${ZUUP_LOGO_SVG}</span>
        <span>Zuup Auth</span>
      </a>
      <span class="badge"><span class="dot"></span>Edge Identity</span>
    </div>
    <div style="max-width:440px">
      <div class="mono" style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:var(--accent);margin-bottom:12px">${escapeHtml(siteName)}</div>
      <h1 style="margin:0 0 14px;font-size:36px;line-height:1.1;letter-spacing:-0.03em">
        ${mode === 'signup' ? 'Create your Zuup identity.' : mode === 'forgot' ? 'Recover account access.' : `Continue to ${escapeHtml(siteName)}.`}
      </h1>
      <p style="margin:0 0 24px;color:var(--muted);font-size:15px;line-height:1.65">
        Unified authentication powered by FIDO2 Passkeys, branded Google OAuth, OTP verification, and MeriPehchaan Aadhaar KYC.
      </p>
      ${
        clientId
          ? `<div class="card" style="padding:16px;background:rgba(17,17,20,0.92)">
              <div class="mono" style="font-size:11px;color:var(--accent);margin-bottom:8px">AUTHORIZED OAUTH CLIENT</div>
              <div style="font-size:13px;font-weight:600;margin-bottom:8px">${escapeHtml(clientId)}</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px">
                ${scopes.map((s) => `<span class="mono" style="font-size:11px;padding:2px 8px;border-radius:4px;background:#18181d;border:1px solid var(--border);color:#d4d4d8">${escapeHtml(s)}</span>`).join('')}
              </div>
            </div>`
          : `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              <div style="padding:12px;border:1px solid var(--border);border-radius:6px;background:rgba(17,17,20,0.8)">
                <div style="font-size:12px;font-weight:600;margin-bottom:4px">FIDO2 Passkeys</div>
                <div style="font-size:12px;color:var(--muted)">Hardware-backed login with Touch ID &amp; Face ID.</div>
              </div>
              <div style="padding:12px;border:1px solid var(--border);border-radius:6px;background:rgba(17,17,20,0.8)">
                <div style="font-size:12px;font-weight:600;margin-bottom:4px">Aadhaar Onboarding</div>
                <div style="font-size:12px;color:var(--muted)">New member? <a href="/join" style="color:var(--accent);text-decoration:underline">Complete KYC signup</a>.</div>
              </div>
            </div>`
      }
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#71717a" class="mono">
      <span>auth.zuup.dev</span>
      <span><a href="/account" style="color:var(--muted)">Manage Passkeys</a> · <a href="/join" style="color:var(--muted)">Join Zuup</a></span>
    </div>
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
          ${mode === 'forgot' ? 'Enter your email and we will send a password recovery link.' : `Authenticate into ${escapeHtml(siteName)}.`}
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
            ? `<div class="field"><label for="name">Full Name</label><input id="name" name="name" type="text" autocomplete="name" placeholder="Your full name" required /></div>`
            : ''
        }
        <div class="field">
          <label for="email">Email Address</label>
          <input id="email" name="email" type="email" autocomplete="email webauthn" placeholder="you@zuup.dev" required />
        </div>

        ${
          mode === 'login' || mode === 'signup'
            ? `<div id="pw-group" class="field">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <label for="password">Password</label>
                  ${mode === 'login' ? `<a href="${escapeHtml(forgotHref)}" style="font-size:12px;color:var(--accent)">Forgot password?</a>` : ''}
                </div>
                <input id="password" name="password" type="password" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}" placeholder="Minimum 6 characters" minlength="6" required />
              </div>`
            : ''
        }

        <div id="otp-group" class="field" style="display:none">
          <label for="otp-code">Email Verification Code</label>
          <input id="otp-code" name="otp" type="text" inputmode="numeric" placeholder="Enter code from email" />
        </div>

        <div style="margin:14px 0 18px">
          <div id="turnstile-widget" class="cf-turnstile" data-sitekey="${escapeHtml(turnstileSiteKey)}" data-theme="dark" data-callback="onTurnstileSolved" data-error-callback="onTurnstileError"></div>
          <div id="ts-hint" style="display:none;font-size:12px;color:var(--amber);margin-top:6px">Security widget still loading. <button type="button" onclick="retryTurnstile()" style="background:none;border:none;color:var(--accent);cursor:pointer;padding:0;font-size:12px;text-decoration:underline">Retry check</button></div>
        </div>

        <button id="submit-btn" type="submit" class="btn btn-primary btn-block">
          ${mode === 'signup' ? 'Create Account' : mode === 'forgot' ? 'Send Reset Link' : 'Sign In'}
        </button>
      </form>

      ${
        mode !== 'forgot'
          ? `<div style="margin:18px 0;display:flex;align-items:center;gap:12px;color:#71717a;font-size:12px">
              <div style="flex:1;height:1px;background:var(--border)"></div><span>OR</span><div style="flex:1;height:1px;background:var(--border)"></div>
            </div>
            <div style="display:grid;gap:10px">
              <a href="${escapeHtml(googleHref)}" class="btn btn-secondary btn-block">
                ${GOOGLE_ICON_SVG}
                Continue with Google
              </a>
              ${
                mode === 'login'
                  ? `<button type="button" id="passkey-btn" class="btn btn-secondary btn-block" onclick="handlePasskeyLogin()">
                      ${PASSKEY_ICON_SVG}
                      Sign in with Passkey
                    </button>`
                  : ''
              }
            </div>`
          : ''
      }

      <div style="margin-top:22px;text-align:center;font-size:13px;color:var(--muted);display:grid;gap:6px">
        <div>
        ${
          mode === 'signup'
            ? `Already have an account? <a href="${escapeHtml(loginHref)}" style="color:var(--accent);font-weight:600">Sign in</a>`
            : mode === 'forgot'
              ? `Remembered your password? <a href="${escapeHtml(loginHref)}" style="color:var(--accent);font-weight:600">Back to sign in</a>`
              : `New to Zuup? <a href="${escapeHtml(signupHref)}" style="color:var(--accent);font-weight:600">Create account</a>`
        }
        </div>
        <div><a href="/join" style="color:var(--muted);font-size:12px;text-decoration:underline">Need Aadhaar KYC onboarding? Open Join Portal</a></div>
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
${WEBAUTHN_CLIENT_HELPERS}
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
let solvedTurnstileToken = '';

window.onTurnstileSolved = function(token) {
  solvedTurnstileToken = token || '';
  const hint = document.getElementById('ts-hint');
  if (hint) hint.style.display = 'none';
};
window.onTurnstileError = function() {
  const hint = document.getElementById('ts-hint');
  if (hint) hint.style.display = 'block';
};
function retryTurnstile() {
  if (window.turnstile) {
    try { window.turnstile.reset('#turnstile-widget'); } catch {}
  }
}

function getTurnstileToken() {
  const input = document.querySelector('input[name="cf-turnstile-response"]');
  return (input && input.value) || solvedTurnstileToken || '';
}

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

async function handlePasskeyLogin() {
  const btn = document.getElementById('passkey-btn');
  if (!window.PublicKeyCredential) {
    showAlert('Passkeys are not supported in this browser.', false);
    return;
  }
  const origHtml = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = 'Waiting for Passkey...';
  try {
    const email = (document.getElementById('email')?.value || '').trim();
    const optRes = await fetch('/api/passkey/login/options', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email || undefined })
    });
    const opts = await optRes.json();
    if (!optRes.ok) throw new Error(opts.error || 'Could not initialize passkey sign-in');

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: b64uToBuf(opts.challenge),
        rpId: opts.rpId,
        timeout: opts.timeout || 60000,
        userVerification: opts.userVerification || 'preferred',
        allowCredentials: (opts.allowCredentials || []).map((c) => ({
          id: b64uToBuf(c.id),
          type: c.type,
          transports: c.transports
        }))
      }
    });
    if (!assertion) throw new Error('Passkey prompt cancelled');

    const verifyRes = await fetch('/api/passkey/login/verify', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: assertion.id,
        rawId: bufToB64u(assertion.rawId),
        client_id: CTX.client_id || undefined,
        redirect_uri: CTX.redirect_uri || undefined,
        redirect_to: CTX.redirect_to || undefined,
        code_challenge: CTX.code_challenge || undefined,
        code_challenge_method: CTX.code_challenge_method || undefined,
        response: {
          clientDataJSON: bufToB64u(assertion.response.clientDataJSON),
          authenticatorData: bufToB64u(assertion.response.authenticatorData),
          signature: bufToB64u(assertion.response.signature)
        }
      })
    });
    const data = await verifyRes.json();
    if (!verifyRes.ok) throw new Error(data.error || 'Passkey verification failed');
    window.location.href = data.redirect_to || CTX.redirect_to || CTX.redirect_uri || '/account';
  } catch (err) {
    showAlert(err.message || 'Passkey sign-in failed', false);
  } finally {
    btn.disabled = false;
    btn.innerHTML = origHtml;
  }
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('submit-btn');
  const orig = btn.textContent;
  const turnstileToken = getTurnstileToken();
  const hasWidget = Boolean(document.querySelector('.cf-turnstile'));
  if (hasWidget && !turnstileToken) {
    const hint = document.getElementById('ts-hint');
    if (hint) hint.style.display = 'block';
    showAlert('Waiting for Cloudflare security verification. Please wait a second and try again.', false);
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Processing...';
  const form = e.target;
  const email = form.email.value.trim();
  const password = form.password ? form.password.value : '';
  const name = form.name ? form.name.value.trim() : '';
  const otp = form.otp ? form.otp.value.trim() : '';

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
      payload = {
        email,
        turnstileToken,
        client_id: CTX.client_id || undefined,
        redirect_uri: CTX.redirect_uri || undefined,
        redirect_to: CTX.redirect_to || undefined
      };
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
      showAlert('Recovery link sent to ' + email + '. Check your inbox (and spam folder) and click the link to set a new password.', true);
    } else if (activeMethod === 'otp' && !otpSent) {
      otpSent = true;
      switchTab('otp');
      showAlert('Verification code sent to ' + email, true);
    } else if (data.requires_confirmation) {
      showAlert(data.message || 'Check your email to confirm your account.', true);
    } else if (data.redirect_to) {
      window.location.href = data.redirect_to;
    } else {
      window.location.href = CTX.redirect_to || CTX.redirect_uri || '/account';
    }
  } catch (err) {
    showAlert(err.message || 'Authentication failed', false);
    solvedTurnstileToken = '';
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
  <div class="card" style="width:100%;max-width:440px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px">
      <a href="/" class="brand"><span class="brand-mark">${ZUUP_LOGO_SVG}</span><span>Zuup Auth</span></a>
      <span class="badge">Password Recovery</span>
    </div>
    <h1 style="margin:0 0 8px;font-size:22px">Set New Password</h1>
    <p style="margin:0 0 20px;color:var(--muted);font-size:14px">Choose a strong password for your Zuup account.</p>
    <div id="up-alert" class="alert" style="display:none"></div>
    <form id="up-form" onsubmit="submitNewPassword(event)">
      <div class="field">
        <label for="new-password">New Password</label>
        <input id="new-password" type="password" autocomplete="new-password" minlength="6" placeholder="Minimum 6 characters" required />
      </div>
      <div class="field">
        <label for="confirm-password">Confirm Password</label>
        <input id="confirm-password" type="password" autocomplete="new-password" minlength="6" placeholder="Repeat password" required />
      </div>
      <div style="margin:12px 0 18px"><div class="cf-turnstile" data-sitekey="${escapeHtml(turnstileSiteKey)}" data-theme="dark"></div></div>
      <button id="up-btn" type="submit" class="btn btn-primary btn-block">Update Password</button>
    </form>
    <div style="margin-top:16px;text-align:center;font-size:13px;color:var(--muted)">
      Link expired? <a href="/forgot-password" style="color:var(--accent)">Request a new reset link</a>
    </div>
  </div>
</main>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
<script>
(function checkRecoveryUrl() {
  const alertEl = document.getElementById('up-alert');
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const errDesc = hash.get('error_description') || search.get('error_description') || hash.get('error') || search.get('error');
  if (errDesc) {
    alertEl.style.display = 'block';
    alertEl.className = 'alert alert-err';
    alertEl.textContent = errDesc + ' Please request a fresh recovery link.';
    return;
  }
  const hasToken = hash.get('access_token') || search.get('code') || search.get('token_hash');
  if (!hasToken) {
    alertEl.style.display = 'block';
    alertEl.className = 'alert alert-ok';
    alertEl.textContent = 'Using active Zuup session if signed in, or open this page via your email reset link.';
  }
})();

async function submitNewPassword(e) {
  e.preventDefault();
  const btn = document.getElementById('up-btn');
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
  const token_hash = search.get('token_hash') || undefined;
  const type = search.get('type') || hash.get('type') || undefined;
  const turnstileInput = document.querySelector('input[name="cf-turnstile-response"]');
  const turnstileToken = turnstileInput ? turnstileInput.value : '';

  btn.disabled = true;
  btn.textContent = 'Updating Password...';
  try {
    const res = await fetch('/api/update-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ access_token, code, token_hash, type, password: pw, turnstileToken })
    });
    const data = await res.json();
    alertEl.style.display = 'block';
    if (!res.ok) throw new Error(data.error || 'Failed to update password.');
    alertEl.className = 'alert alert-ok';
    alertEl.textContent = 'Password updated! Redirecting to sign in...';
    setTimeout(() => { window.location.href = search.get('redirect_to') || '/login'; }, 1400);
  } catch (err) {
    alertEl.style.display = 'block';
    alertEl.className = 'alert alert-err';
    alertEl.textContent = err.message || 'Update failed.';
    if (window.turnstile) { try { window.turnstile.reset(); } catch {} }
  } finally {
    btn.disabled = false;
    btn.textContent = 'Update Password';
  }
}
</script>`;
  return renderShell({ title: 'Set New Password — Zuup Auth', body, showNav: false, showFooter: false });
}

export function renderAccountPage(options: {
  user: { id: string; email: string; name: string };
  passkeys: Array<{ id: string; label: string; alg: number; created_at: string; last_used_at: string | null }>;
  kyc: Record<string, unknown> | null;
  loginHistory?: Array<{ action: string; status: string; site?: string; ip?: string; created_at: string }>;
  toolboxItems?: Array<Record<string, unknown>>;
  currentIp?: string;
  userAgent?: string;
  turnstileSiteKey: string;
}): string {
  const { user, passkeys, kyc, loginHistory = [], toolboxItems = [], currentIp = 'Edge', userAgent = 'Browser' } = options;
  const displayName = String(kyc?.verified_name || (user.name && user.name !== 'unknown' ? user.name : '') || user.email.split('@')[0] || 'Builder');
  const completedSteps = (kyc ? 1 : 0);
  const progressPct = Math.round((completedSteps / 3) * 100);
  const uaShort = /Chrome\/[\d.]+/.exec(userAgent)?.[0] || /Safari\/[\d.]+/.exec(userAgent)?.[0] || 'Browser';
  const osShort = /Mac OS X/.test(userAgent) ? 'macOS' : /Windows/.test(userAgent) ? 'Windows' : /Linux/.test(userAgent) ? 'Linux' : 'Device';
  const categories = ['All', ...Array.from(new Set(toolboxItems.map((i) => String(i.category || 'Resources'))))];
  const body = `
<section class="wrap" style="padding:40px 24px 72px;max-width:1040px">
  <div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:16px;margin-bottom:28px">
    <div>
      <div class="badge" style="margin-bottom:10px"><span class="dot"></span>Zuup Identity</div>
      <h1 style="margin:0 0 4px;font-size:32px;letter-spacing:-0.025em">Hello ${escapeHtml(displayName)} !</h1>
      <div class="mono" style="font-size:13px;color:var(--muted)">${escapeHtml(user.email)}</div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <a href="/join" class="btn btn-secondary">Onboarding &amp; KYC</a>
      <a href="/api/logout?redirect_to=https://zuup.dev" class="btn btn-secondary">Sign Out</a>
    </div>
  </div>

  <div id="acc-alert" class="alert" style="display:none"></div>

  <!-- Complete your profile -->
  <div class="card" style="margin-bottom:20px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <h2 style="margin:0;font-size:17px">Complete your profile</h2>
      <span id="prof-count" class="mono" style="font-size:12px;color:var(--muted)">${completedSteps} of 3 complete</span>
    </div>
    <div style="height:6px;background:#1a1a20;border-radius:999px;overflow:hidden;margin-bottom:16px">
      <div id="prof-bar" style="height:100%;width:${progressPct}%;background:var(--accent);transition:width .25s ease"></div>
    </div>
    <div style="display:grid;gap:10px">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border:1px solid var(--border);border-radius:8px;background:#0c0c0f;cursor:pointer" onclick="toggleProfileField('addr')">
        <div>
          <div style="font-size:14px;font-weight:600">Add a mailing address</div>
          <div style="font-size:12px;color:var(--muted)">Help us send you stickers and swag!</div>
        </div>
        <span style="color:var(--accent);font-size:16px">→</span>
      </div>
      <div id="prof-addr-box" style="display:none;padding:12px;border:1px solid var(--border);border-radius:8px;background:#09090c">
        <div style="display:flex;gap:8px">
          <input id="prof-addr-input" type="text" placeholder="Full mailing address with PIN/ZIP" style="flex:1;padding:9px 12px;border-radius:6px;background:#0c0c0f;border:1px solid var(--border-strong);color:var(--ink)" />
          <button class="btn btn-primary" onclick="saveProfileField('mailing_address', 'prof-addr-input')">Save</button>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border:1px solid var(--border);border-radius:8px;background:#0c0c0f;cursor:pointer" onclick="${kyc ? '' : "window.location.href='/join'"}">
        <div>
          <div style="font-size:14px;font-weight:600;${kyc ? 'text-decoration:line-through;color:var(--accent)' : ''}">Identity verification</div>
          <div style="font-size:12px;color:var(--muted)">${kyc ? 'Aadhaar KYC verified via MeriPehchaan' : 'Verify your identity with Aadhaar DigiLocker'}</div>
        </div>
        <span style="color:${kyc ? 'var(--accent)' : 'var(--muted)'};font-size:16px">${kyc ? '✓' : '→'}</span>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border:1px solid var(--border);border-radius:8px;background:#0c0c0f;cursor:pointer" onclick="toggleProfileField('phone')">
        <div>
          <div style="font-size:14px;font-weight:600">Add a phone number</div>
          <div style="font-size:12px;color:var(--muted)">Help international packages reach you</div>
        </div>
        <span style="color:var(--accent);font-size:16px">→</span>
      </div>
      <div id="prof-phone-box" style="display:none;padding:12px;border:1px solid var(--border);border-radius:8px;background:#09090c">
        <div style="display:flex;gap:8px">
          <input id="prof-phone-input" type="tel" placeholder="+91 98765 43210" style="flex:1;padding:9px 12px;border-radius:6px;background:#0c0c0f;border:1px solid var(--border-strong);color:var(--ink)" />
          <button class="btn btn-primary" onclick="saveProfileField('phone', 'prof-phone-input')">Save</button>
        </div>
      </div>
    </div>
  </div>

  <div class="grid-2">
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
        <h2 style="margin:0;font-size:17px">Passkeys (FIDO2)</h2>
        <span class="mono" style="font-size:12px;color:var(--muted)">${passkeys.length} enrolled</span>
      </div>
      <p style="margin:0 0 16px;color:var(--muted);font-size:13px">
        Use Touch ID, Face ID, Windows Hello, or a hardware security key to sign in across Zuup without typing a password.
      </p>
      <div style="display:flex;gap:8px;margin-bottom:16px">
        <input id="pk-label" type="text" placeholder="Device label (e.g. MacBook Touch ID)" style="flex:1;padding:9px 12px;border-radius:6px;background:#0c0c0f;border:1px solid var(--border-strong);color:var(--ink)" />
        <button id="pk-add-btn" class="btn btn-primary" onclick="enrollPasskey()">Add Passkey</button>
      </div>
      <div style="display:grid;gap:8px">
        ${
          passkeys.length === 0
            ? '<div style="padding:14px;border:1px dashed var(--border);border-radius:6px;color:var(--muted);font-size:13px">No passkeys enrolled yet.</div>'
            : passkeys
                .map(
                  (pk) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border:1px solid var(--border);border-radius:6px;background:#0c0c0f">
                    <div>
                      <div style="font-size:13px;font-weight:600">${escapeHtml(pk.label || 'Passkey')}</div>
                      <div class="mono" style="font-size:11px;color:var(--muted)">Alg ${pk.alg} · Added ${escapeHtml(String(pk.created_at).slice(0, 10))}</div>
                    </div>
                    <button class="btn btn-danger" style="padding:6px 10px;font-size:12px" onclick="removePasskey(${JSON.stringify(pk.id)})">Remove</button>
                  </div>`,
                )
                .join('')
        }
      </div>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
        <h2 style="margin:0;font-size:17px">MeriPehchaan Aadhaar KYC</h2>
        <span class="badge ${kyc ? '' : 'badge-warn'}">${kyc ? 'Verified' : 'Unverified'}</span>
      </div>
      ${
        kyc
          ? `<div style="display:grid;gap:10px;font-size:13px">
              <div style="padding:12px;background:#0c0c0f;border:1px solid var(--border);border-radius:6px">
                <div style="color:var(--muted);font-size:11px">VERIFIED LEGAL NAME</div>
                <div style="font-weight:600;margin-top:2px">${escapeHtml(String(kyc.verified_name || user.name))}</div>
              </div>
              <div style="padding:12px;background:#0c0c0f;border:1px solid var(--border);border-radius:6px">
                <div style="color:var(--muted);font-size:11px">MASKED AADHAAR</div>
                <div class="mono" style="margin-top:2px">${escapeHtml(String(kyc.masked_aadhaar || 'Verified via DigiLocker'))}</div>
              </div>
              <div class="mono" style="font-size:11px;color:var(--muted)">Verified at ${escapeHtml(String(kyc.verified_at || '').slice(0, 19))}</div>
            </div>`
          : `<p style="margin:0 0 18px;color:var(--muted);font-size:13px">
              Complete instant paperless Aadhaar identity verification using DigiLocker / MeriPehchaan.
            </p>
            <button class="btn btn-primary btn-block" onclick="startDirectKyc()">Verify Aadhaar with DigiLocker</button>`
      }
      ${
        kyc
          ? `<div style="margin-top:12px">
              <button type="button" class="btn btn-secondary btn-block" style="border-color:rgba(239,68,68,0.4);color:#fca5a5" onclick="delinkAadhaar()">Delink Aadhaar KYC</button>
            </div>`
          : ''
      }
      <div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">
        <span style="font-size:13px;color:var(--muted)">Password settings</span>
        <a href="/update-password" class="btn btn-secondary" style="padding:6px 12px;font-size:12px">Change Password</a>
      </div>
    </div>
  </div>

  <div class="card" style="margin-top:24px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
      <h2 style="margin:0;font-size:17px">Last Logins &amp; Security Activity</h2>
      <span class="mono" style="font-size:12px;color:var(--muted)">${loginHistory.length} recent</span>
    </div>
    ${
      loginHistory.length === 0
        ? '<div style="padding:14px;border:1px dashed var(--border);border-radius:6px;color:var(--muted);font-size:13px">No recent login activity recorded.</div>'
        : `<div style="overflow-x:auto">
            <table style="width:100%;border-collapse:collapse;font-size:13px">
              <thead>
                <tr style="border-bottom:1px solid var(--border);color:var(--muted);text-align:left">
                  <th style="padding:8px 10px">Event</th>
                  <th style="padding:8px 10px">Status</th>
                  <th style="padding:8px 10px">Target</th>
                  <th style="padding:8px 10px">Time</th>
                </tr>
              </thead>
              <tbody>
                ${loginHistory
                  .map(
                    (l) => `<tr style="border-bottom:1px solid var(--border)">
                      <td class="mono" style="padding:8px 10px">${escapeHtml(l.action)}</td>
                      <td style="padding:8px 10px"><span style="color:${l.status === 'success' ? '#4ade80' : '#f87171'}">${escapeHtml(l.status)}</span></td>
                      <td class="mono" style="padding:8px 10px;color:var(--muted)">${escapeHtml(l.site || 'auth.zuup.dev')}</td>
                      <td class="mono" style="padding:8px 10px;color:var(--muted)">${escapeHtml(new Date(l.created_at).toLocaleString())}</td>
                    </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>
          </div>`
    }
  </div>

  <div class="grid-2" style="margin-top:24px">
    <div class="card">
      <h2 style="margin:0 0 8px;font-size:17px">Zuup Newsletter</h2>
      <p style="margin:0 0 16px;color:var(--muted);font-size:13px">
        Get product drops, hackathon invites, and engineering updates from Zuup directly in your inbox.
      </p>
      <a href="https://joinzuup.substack.com" target="_blank" rel="noopener" class="btn btn-primary btn-block">Subscribe on Substack</a>
    </div>

    <div class="card" style="border-color:rgba(239,68,68,0.28)">
      <h2 style="margin:0 0 8px;font-size:17px">Privacy, Compliance &amp; Account</h2>
      <p style="margin:0 0 14px;color:var(--muted);font-size:13px">
        Export your personal data (DPDP / GDPR) or permanently delete your Zuup account and all linked credentials.
      </p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">
        <a href="/api/account/export" class="btn btn-secondary" style="font-size:12px">Download My Data (JSON)</a>
        <a href="https://zuup.dev/privacy" target="_blank" rel="noopener" class="btn btn-secondary" style="font-size:12px">Privacy Policy</a>
      </div>
      <button type="button" class="btn btn-secondary btn-block" style="border-color:rgba(239,68,68,0.5);color:#f87171" onclick="deleteAccount()">Delete My Account</button>
    </div>
  </div>

  <!-- Active Sessions -->
  <div style="margin-top:32px">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px">
      <h2 style="margin:0;font-size:20px">Active Sessions</h2>
      <button type="button" class="btn btn-secondary" style="font-size:12px" onclick="revokeOtherSessions()">Log out all other sessions</button>
    </div>
    <div class="card" style="border-color:rgba(255,61,127,0.45);background:linear-gradient(180deg, rgba(255,61,127,0.06), rgba(12,12,15,0.9));max-width:440px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px">
        <div>
          <div style="font-size:15px;font-weight:700">${escapeHtml(uaShort)}</div>
          <div style="font-size:12px;color:var(--muted)">${escapeHtml(osShort)}</div>
        </div>
        <span class="badge" style="background:rgba(255,61,127,0.18);color:var(--accent);border-color:rgba(255,61,127,0.4)">CURRENT</span>
      </div>
      <div class="mono" style="display:grid;gap:6px;font-size:12px;color:var(--muted)">
        <div>IP Address: <span style="color:var(--ink)">${escapeHtml(currentIp)}</span></div>
        <div>Last active: <span style="color:var(--ink)">less than a minute ago</span></div>
        <div>Login method: <span style="color:var(--ink)">Zuup SSO</span></div>
      </div>
    </div>
  </div>

  <!-- Connected Apps -->
  <div style="margin-top:32px">
    <h2 style="margin:0 0 14px;font-size:20px">Connected Apps</h2>
    <div class="grid-2">
      ${[
        { name: 'Zuup Code', domain: 'code.zuup.dev', perms: 'OpenID Connect, Profile, Email, Verification status' },
        { name: 'Zuup Forms', domain: 'forms.zuup.dev', perms: 'OpenID Connect, Profile, Email' },
        { name: 'Zuup Link', domain: 'link.zuup.dev', perms: 'OpenID Connect, Profile, Email' },
        { name: 'Zuup Validate', domain: 'validate.zuup.dev', perms: 'OpenID Connect, Profile, Verification status' },
      ]
        .map(
          (app) => `<div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
              <div style="font-size:15px;font-weight:700">${escapeHtml(app.name)}</div>
              <span class="mono" style="font-size:11px;color:var(--muted)">${escapeHtml(app.domain)}</span>
            </div>
            <div style="font-size:12px;color:var(--muted);margin-bottom:14px">Permissions: ${escapeHtml(app.perms)}</div>
            <a href="https://${escapeHtml(app.domain)}" target="_blank" rel="noopener" class="btn btn-secondary" style="font-size:12px">Open App ↗</a>
          </div>`,
        )
        .join('')}
    </div>
  </div>

  <!-- Zuup Toolbox -->
  <div style="margin-top:36px">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px">
      <div>
        <h2 style="margin:0 0 4px;font-size:22px">Zuup Toolbox</h2>
        <div style="font-size:13px;color:var(--muted)">Programs, hackathons, perks, and tools. You are registered and ready to participate.</div>
      </div>
      <input id="tb-search" type="search" placeholder="Search resources..." oninput="filterToolbox()" style="padding:9px 14px;border-radius:8px;background:#0c0c0f;border:1px solid var(--border-strong);color:var(--ink);min-width:240px" />
    </div>
    <div style="display:grid;grid-template-columns:180px 1fr;gap:20px;align-items:start">
      <div id="tb-cats" style="display:grid;gap:6px">
        ${categories
          .map(
            (cat, idx) =>
              `<button type="button" class="btn ${idx === 0 ? 'btn-primary' : 'btn-secondary'}" style="justify-content:flex-start;font-size:13px;padding:8px 12px" onclick="selectToolboxCategory(${JSON.stringify(cat)}, this)">${escapeHtml(cat)}</button>`,
          )
          .join('')}
      </div>
      <div id="tb-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px">
        ${
          toolboxItems.length === 0
            ? `<div class="card" style="grid-column:1/-1;text-align:center;padding:28px;color:var(--muted)">No toolbox items published yet. Admins can add items in Control Centre (dash.zuup.dev).</div>`
            : toolboxItems
                .map((item) => {
                  const title = String(item.title || '');
                  const desc = String(item.description || '');
                  const logo = String(item.logo || '');
                  const thumb = String(item.thumbnail || '');
                  const link = String(item.link || '#');
                  const cat = String(item.category || 'Resources');
                  return `<a href="${escapeHtml(link)}" target="_blank" rel="noopener" class="card tb-card" data-cat="${escapeHtml(cat)}" data-title="${escapeHtml(title.toLowerCase())}" data-desc="${escapeHtml(desc.toLowerCase())}" style="text-decoration:none;color:inherit;display:flex;flex-direction:column;justify-content:space-between;min-height:150px;position:relative;overflow:hidden;${thumb ? `background:linear-gradient(180deg, rgba(5,5,5,0.55), rgba(5,5,5,0.92)), url('${escapeHtml(thumb)}') center/cover;` : ''}">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px">
                      ${logo ? `<img src="${escapeHtml(logo)}" alt="" style="width:32px;height:32px;border-radius:6px;object-fit:contain;background:#050505;padding:3px" />` : `<span class="badge">${escapeHtml(cat)}</span>`}
                      <span style="font-size:13px;color:var(--muted)">↗</span>
                    </div>
                    <div>
                      <div style="font-size:15px;font-weight:700;margin-bottom:4px">${escapeHtml(title)}</div>
                      <div style="font-size:12px;color:var(--muted);line-height:1.45">${escapeHtml(desc)}</div>
                    </div>
                  </a>`;
                })
                .join('')
        }
      </div>
    </div>
  </div>
</section>
<script>
${WEBAUTHN_CLIENT_HELPERS}
function accMsg(msg, ok) {
  const el = document.getElementById('acc-alert');
  el.style.display = 'block';
  el.className = 'alert ' + (ok ? 'alert-ok' : 'alert-err');
  el.textContent = msg;
}
function toggleProfileField(which) {
  const box = document.getElementById('prof-' + which + '-box');
  if (box) box.style.display = box.style.display === 'none' ? 'block' : 'none';
}
async function saveProfileField(key, inputId) {
  const val = document.getElementById(inputId)?.value?.trim();
  if (!val) return accMsg('Please enter a value first.', false);
  try {
    const res = await fetch('/api/account/profile', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [key]: val }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not save profile');
    accMsg('Profile updated.', true);
  } catch (e) {
    accMsg(e.message, false);
  }
}
async function revokeOtherSessions() {
  try {
    const res = await fetch('/api/account/sessions/revoke-others', { method: 'POST', credentials: 'same-origin' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to revoke sessions');
    accMsg(data.message || 'All other sessions signed out.', true);
  } catch (e) {
    accMsg(e.message, false);
  }
}
let activeTbCat = 'All';
function selectToolboxCategory(cat, btn) {
  activeTbCat = cat;
  document.querySelectorAll('#tb-cats button').forEach((b) => {
    b.className = b === btn ? 'btn btn-primary' : 'btn btn-secondary';
  });
  filterToolbox();
}
function filterToolbox() {
  const q = (document.getElementById('tb-search')?.value || '').trim().toLowerCase();
  document.querySelectorAll('.tb-card').forEach((card) => {
    const cat = card.getAttribute('data-cat') || '';
    const title = card.getAttribute('data-title') || '';
    const desc = card.getAttribute('data-desc') || '';
    const matchCat = activeTbCat === 'All' || cat === activeTbCat;
    const matchQ = !q || title.includes(q) || desc.includes(q);
    card.style.display = matchCat && matchQ ? 'flex' : 'none';
  });
}
async function delinkAadhaar() {
  if (!confirm('Delink your Aadhaar KYC verification from this account?')) return;
  try {
    const res = await fetch('/api/kyc/delink', { method: 'POST', credentials: 'same-origin' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not delink Aadhaar');
    accMsg('Aadhaar KYC delinked.', true);
    setTimeout(() => location.reload(), 600);
  } catch (err) {
    accMsg(err.message || 'Could not delink Aadhaar', false);
  }
}
async function deleteAccount() {
  if (!confirm('Permanently delete your Zuup account, passkeys, and KYC data? This cannot be undone.')) return;
  try {
    const res = await fetch('/api/account/delete', { method: 'POST', credentials: 'same-origin' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not delete account');
    window.location.href = 'https://zuup.dev';
  } catch (err) {
    accMsg(err.message || 'Could not delete account', false);
  }
}
async function enrollPasskey() {
  if (!window.PublicKeyCredential) {
    accMsg('Your browser does not support WebAuthn Passkeys.', false);
    return;
  }
  const btn = document.getElementById('pk-add-btn');
  btn.disabled = true;
  btn.textContent = 'Creating...';
  try {
    const optRes = await fetch('/api/passkey/register/options', { method: 'POST' });
    const opts = await optRes.json();
    if (!optRes.ok) throw new Error(opts.error || 'Could not start registration');
    const cred = await navigator.credentials.create({
      publicKey: {
        rp: opts.rp,
        user: { ...opts.user, id: b64uToBuf(opts.user.id) },
        challenge: b64uToBuf(opts.challenge),
        pubKeyCredParams: opts.pubKeyCredParams,
        timeout: opts.timeout || 60000,
        attestation: opts.attestation || 'none',
        authenticatorSelection: opts.authenticatorSelection,
        excludeCredentials: (opts.excludeCredentials || []).map((c) => ({ id: b64uToBuf(c.id), type: c.type }))
      }
    });
    if (!cred) throw new Error('Passkey creation cancelled');
    const label = (document.getElementById('pk-label')?.value || '').trim() || 'Zuup Device Passkey';
    const transports = cred.response.getTransports ? cred.response.getTransports() : [];
    const verifyRes = await fetch('/api/passkey/register/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: cred.id,
        label,
        transports,
        response: {
          clientDataJSON: bufToB64u(cred.response.clientDataJSON),
          attestationObject: bufToB64u(cred.response.attestationObject)
        }
      })
    });
    const out = await verifyRes.json();
    if (!verifyRes.ok) throw new Error(out.error || 'Verification failed');
    accMsg('Passkey registered cleanly! Reloading...', true);
    setTimeout(() => window.location.reload(), 900);
  } catch (e) {
    accMsg(e.message || 'Passkey enrollment failed', false);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Add Passkey';
  }
}
async function removePasskey(id) {
  if (!confirm('Remove this passkey?')) return;
  try {
    const res = await fetch('/api/passkey/' + encodeURIComponent(id), { method: 'DELETE' });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || 'Delete failed');
    window.location.reload();
  } catch (e) {
    accMsg(e.message, false);
  }
}
async function startDirectKyc() {
  try {
    const res = await fetch('/api/kyc/initiate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ redirect_uri: window.location.origin + '/account' })
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || 'KYC initiation failed');
    window.location.href = d.authorize_url;
  } catch (e) {
    accMsg(e.message, false);
  }
}
</script>`;
  return renderShell({ title: 'Account & Passkeys — Zuup Auth', body, showNav: true, showFooter: true });
}

export function renderJoinPage(options: {
  turnstileSiteKey: string;
  loggedInUser: { id: string; email: string; name: string } | null;
  kycRecord: Record<string, unknown> | null;
  kycSessionId?: string;
  linkInfo?: { client_name?: string; recipient_name?: string; recipient_email?: string; valid: boolean } | null;
  kycStatus?: string;
  kycName?: string;
  errorMsg?: string;
}): string {
  const { turnstileSiteKey, loggedInUser, kycRecord, kycSessionId = '', linkInfo, kycStatus = '', kycName = '', errorMsg = '' } = options;
  const isVerified = Boolean(kycRecord) || kycStatus === 'verified';
  const currentStep = isVerified ? 3 : loggedInUser ? 2 : 1;
  const invalidOneTimeLink = Boolean(kycSessionId && linkInfo && !linkInfo.valid && !isVerified);

  const body = `
<main style="min-height:100dvh;display:grid;grid-template-columns:1fr 1.15fr">
  <aside class="auth-aside" style="padding:48px;background:#0c0c10;border-right:1px solid var(--border);display:flex;flex-direction:column;justify-content:space-between;background-image:radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px);background-size:24px 24px">
    <div>
      <a href="https://zuup.dev" class="brand"><span class="brand-mark">${ZUUP_LOGO_SVG}</span><span>join.zuup.dev</span></a>
    </div>
    <div style="max-width:440px">
      <div class="badge" style="margin-bottom:14px"><span class="dot"></span>MeriPehchaan · Aadhaar Onboarding</div>
      <h1 style="margin:0 0 14px;font-size:36px;line-height:1.1;letter-spacing:-0.03em">
        Join Zuup with Verified Identity.
      </h1>
      <p style="margin:0 0 26px;color:var(--muted);font-size:15px;line-height:1.65">
        One unified credential unlocks Code, Validate, Events, People, and Clubs—backed by government DigiLocker Aadhaar verification.
      </p>

      <div style="display:grid;gap:10px">
        <div style="padding:14px;border-radius:6px;border:1px solid ${currentStep === 1 ? 'var(--accent)' : 'var(--border)'};background:${currentStep === 1 ? 'rgba(16,185,129,0.08)' : '#111114'}">
          <div class="mono" style="font-size:11px;color:${currentStep > 1 ? 'var(--accent)' : 'var(--muted)'}">STEP 01 ${currentStep > 1 ? '· COMPLETE' : ''}</div>
          <div style="font-size:14px;font-weight:600;margin-top:2px">Create or connect Zuup account</div>
        </div>
        <div style="padding:14px;border-radius:6px;border:1px solid ${currentStep === 2 ? 'var(--accent)' : 'var(--border)'};background:${currentStep === 2 ? 'rgba(16,185,129,0.08)' : '#111114'}">
          <div class="mono" style="font-size:11px;color:${currentStep > 2 ? 'var(--accent)' : 'var(--muted)'}">STEP 02 ${currentStep > 2 ? '· COMPLETE' : ''}</div>
          <div style="font-size:14px;font-weight:600;margin-top:2px">Verify Aadhaar via MeriPehchaan</div>
        </div>
        <div style="padding:14px;border-radius:6px;border:1px solid ${currentStep === 3 ? 'var(--accent)' : 'var(--border)'};background:${currentStep === 3 ? 'rgba(16,185,129,0.08)' : '#111114'}">
          <div class="mono" style="font-size:11px;color:${currentStep === 3 ? 'var(--accent)' : 'var(--muted)'}">STEP 03 ${currentStep === 3 ? '· VERIFIED' : ''}</div>
          <div style="font-size:14px;font-weight:600;margin-top:2px">Zuup Citizen Badge Issued</div>
        </div>
      </div>
    </div>
    <div class="mono" style="font-size:12px;color:#71717a">Zero-Trust Onboarding · DigiLocker PKCE</div>
  </aside>

  <section style="display:flex;align-items:center;justify-content:center;padding:32px 24px">
    <div style="width:100%;max-width:460px">
      ${
        invalidOneTimeLink
          ? `<div class="card">
              <div class="badge badge-err" style="margin-bottom:12px">Link Expired or Used</div>
              <h2 style="margin:0 0 8px;font-size:22px">Verification link unavailable</h2>
              <p style="margin:0 0 18px;color:var(--muted);font-size:14px">This one-time verification link has already been completed or expired. You can still start a fresh verification below.</p>
              <a href="/join" class="btn btn-primary btn-block">Start Fresh Onboarding</a>
            </div>`
          : currentStep === 3
            ? `<div class="card">
                <div class="badge" style="margin-bottom:14px"><span class="dot"></span>Aadhaar Verified</div>
                <h2 style="margin:0 0 6px;font-size:24px">Welcome to Zuup, ${escapeHtml(String(kycRecord?.verified_name || kycName || loggedInUser?.name || 'Member'))}</h2>
                <p style="margin:0 0 20px;color:var(--muted);font-size:14px">Your MeriPehchaan Aadhaar identity check is complete and attached to your Zuup account.</p>
                <div style="display:grid;gap:10px;margin-bottom:20px">
                  <div style="padding:12px;background:#0c0c0f;border:1px solid var(--border);border-radius:6px;display:flex;justify-content:space-between">
                    <span style="color:var(--muted);font-size:12px">Account</span>
                    <span class="mono" style="font-size:13px">${escapeHtml(loggedInUser?.email || '')}</span>
                  </div>
                  <div style="padding:12px;background:#0c0c0f;border:1px solid var(--border);border-radius:6px;display:flex;justify-content:space-between">
                    <span style="color:var(--muted);font-size:12px">Masked Aadhaar</span>
                    <span class="mono" style="font-size:13px">${escapeHtml(String(kycRecord?.masked_aadhaar || 'Verified'))}</span>
                  </div>
                </div>
                <div style="display:grid;gap:10px">
                  <a href="/account" class="btn btn-primary btn-block">Configure Passkeys &amp; Identity</a>
                  <a href="https://zuup.dev" class="btn btn-secondary btn-block">Launch Zuup Ecosystem</a>
                </div>
              </div>`
            : currentStep === 2
              ? `<div class="card">
                  <div class="badge" style="margin-bottom:12px">Step 2 of 2 · KYC</div>
                  <h2 style="margin:0 0 8px;font-size:24px">Verify with MeriPehchaan</h2>
                  <p style="margin:0 0 18px;color:var(--muted);font-size:14px">
                    Signed in as <strong class="mono">${escapeHtml(loggedInUser?.email || '')}</strong>.
                    ${linkInfo?.client_name ? ` Requested by <strong>${escapeHtml(linkInfo.client_name)}</strong>.` : ''}
                  </p>
                  ${errorMsg ? `<div class="alert alert-err">${escapeHtml(errorMsg)}</div>` : ''}
                  <div id="join-alert" class="alert" style="display:none"></div>
                  <div style="padding:14px;background:#0c0c0f;border:1px solid var(--border);border-radius:6px;margin-bottom:18px;font-size:13px;color:var(--muted)">
                    You will be redirected to DigiLocker / MeriPehchaan to authorize Aadhaar &amp; profile verification via OAuth PKCE.
                  </div>
                  <button id="join-kyc-btn" class="btn btn-primary btn-block" onclick="launchJoinKyc()">Verify Aadhaar Now</button>
                  <div style="margin-top:14px;display:flex;justify-content:space-between;font-size:12px;color:var(--muted)">
                    <a href="/account" style="color:var(--accent)">Manage account</a>
                    <a href="/api/logout?redirect_to=${encodeURIComponent('/join')}">Switch account</a>
                  </div>
                </div>`
              : `<div class="card">
                  <div class="badge" style="margin-bottom:12px">Step 1 of 2 · Account</div>
                  <h2 style="margin:0 0 6px;font-size:24px">Create your Zuup Member ID</h2>
                  <p style="margin:0 0 18px;color:var(--muted);font-size:14px">
                    ${linkInfo?.recipient_name ? `Invited: <strong>${escapeHtml(linkInfo.recipient_name)}</strong>. ` : ''}Create an account or sign in first, then verify your Aadhaar in step 2.
                  </p>
                  ${errorMsg ? `<div class="alert alert-err">${escapeHtml(errorMsg)}</div>` : ''}
                  <div id="join-alert" class="alert" style="display:none"></div>
                  <form onsubmit="submitJoinSignup(event)">
                    <div class="field"><label for="j-name">Full Name (match Aadhaar)</label><input id="j-name" required placeholder="Full legal name" value="${escapeHtml(linkInfo?.recipient_name || '')}" /></div>
                    <div class="field"><label for="j-email">Email Address</label><input id="j-email" type="email" required placeholder="you@zuup.dev" value="${escapeHtml(linkInfo?.recipient_email || '')}" /></div>
                    <div class="field"><label for="j-pw">Password</label><input id="j-pw" type="password" autocomplete="new-password" minlength="6" required placeholder="Minimum 6 characters" /></div>
                    <div style="margin:12px 0 16px"><div class="cf-turnstile" data-sitekey="${escapeHtml(turnstileSiteKey)}" data-theme="dark"></div></div>
                    <button id="join-submit" type="submit" class="btn btn-primary btn-block">Create Account &amp; Continue to Aadhaar KYC</button>
                  </form>
                  <div style="margin:16px 0;display:flex;align-items:center;gap:12px;color:#71717a;font-size:12px">
                    <div style="flex:1;height:1px;background:var(--border)"></div><span>OR</span><div style="flex:1;height:1px;background:var(--border)"></div>
                  </div>
                  <div style="display:grid;gap:8px">
                    <a href="/auth/google?redirect_to=${encodeURIComponent(kycSessionId ? `https://auth.zuup.dev/join?kyc_session=${kycSessionId}` : 'https://auth.zuup.dev/join')}" class="btn btn-secondary btn-block">${GOOGLE_ICON_SVG} Continue with Google</a>
                    <a href="/login?redirect_to=${encodeURIComponent(kycSessionId ? `https://auth.zuup.dev/join?kyc_session=${kycSessionId}` : 'https://auth.zuup.dev/join')}" class="btn btn-secondary btn-block">Already have a Zuup account? Sign In</a>
                  </div>
                </div>`
      }
    </div>
  </section>
</main>
<style>
@media (max-width: 900px) {
  main { grid-template-columns: 1fr !important; }
  .auth-aside { display: none !important; }
}
</style>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
<script>
const KYC_SESSION = ${JSON.stringify(kycSessionId)};
function showJoinErr(msg) {
  const el = document.getElementById('join-alert');
  if (!el) return;
  el.style.display = 'block';
  el.className = 'alert alert-err';
  el.textContent = msg;
}
async function submitJoinSignup(e) {
  e.preventDefault();
  const btn = document.getElementById('join-submit');
  const turnstileInput = document.querySelector('input[name="cf-turnstile-response"]');
  const turnstileToken = turnstileInput ? turnstileInput.value : '';
  if (document.querySelector('.cf-turnstile') && !turnstileToken) {
    showJoinErr('Completing Cloudflare security verification. Wait a second and try again.');
    return;
  }
  btn.disabled = true;
  btn.textContent = 'Creating identity...';
  try {
    const res = await fetch('/api/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: document.getElementById('j-name').value.trim(),
        email: document.getElementById('j-email').value.trim(),
        password: document.getElementById('j-pw').value,
        turnstileToken,
        redirect_to: window.location.href
      })
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || 'Signup failed');
    window.location.reload();
  } catch (err) {
    showJoinErr(err.message);
    if (window.turnstile) { try { window.turnstile.reset(); } catch {} }
    btn.disabled = false;
    btn.textContent = 'Create Account & Continue to Aadhaar KYC';
  }
}
async function launchJoinKyc() {
  const btn = document.getElementById('join-kyc-btn');
  btn.disabled = true;
  btn.textContent = 'Connecting to MeriPehchaan...';
  try {
    const payload = KYC_SESSION
      ? { session_id: KYC_SESSION }
      : { redirect_uri: window.location.origin + '/join' };
    const res = await fetch('/api/kyc/initiate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || 'Could not initiate DigiLocker KYC');
    window.location.href = d.authorize_url;
  } catch (err) {
    showJoinErr(err.message);
    btn.disabled = false;
    btn.textContent = 'Verify Aadhaar Now';
  }
}
</script>`;
  return renderShell({ title: 'Join Zuup — Aadhaar Onboarding', body, showNav: false, showFooter: false });
}

export function renderKycPage(options: {
  sessionId: string;
  clientName: string;
  loggedInEmail?: string;
  recipientName?: string;
  expired?: boolean;
}): string {
  const { sessionId, clientName, loggedInEmail, recipientName, expired = false } = options;
  const body = `
<main style="min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px">
  <div class="card" style="width:100%;max-width:460px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px">
      <div class="brand"><span class="brand-mark">${ZUUP_LOGO_SVG}</span><span>Zuup KYC</span></div>
      <span class="badge ${expired ? 'badge-err' : ''}">${expired ? 'Expired' : 'Meri Pehchaan PKCE'}</span>
    </div>
    ${
      expired
        ? `<h1 style="margin:0 0 8px;font-size:22px">Verification Link Expired</h1>
           <p style="margin:0 0 20px;color:var(--muted);font-size:14px">This one-time verification session has already been used or expired. Request a new link or verify via Join Zuup.</p>
           <a href="/join" class="btn btn-primary btn-block">Go to Join Onboarding</a>`
        : `<h1 style="margin:0 0 8px;font-size:22px">Identity Verification</h1>
           <p style="margin:0 0 20px;color:var(--muted);font-size:14px">
             <strong>${escapeHtml(clientName)}</strong> requests government-verified identity confirmation via DigiLocker${recipientName ? ` for <strong>${escapeHtml(recipientName)}</strong>` : ''}.
           </p>
           <div id="kyc-alert" class="alert" style="display:none"></div>
           ${
             loggedInEmail
               ? `<div style="padding:12px;background:#0c0c10;border:1px solid var(--border);border-radius:6px;margin-bottom:18px;font-size:13px">
                    Signed in as <strong class="mono">${escapeHtml(loggedInEmail)}</strong>
                  </div>
                  <button id="kyc-start-btn" class="btn btn-primary btn-block" onclick="startKyc()">Verify with DigiLocker</button>`
               : `<div class="alert alert-err">Sign in or create an account so your verified KYC credential attaches to your Zuup identity.</div>
                  <div style="display:grid;gap:10px">
                    <a href="/login?redirect_to=${encodeURIComponent(`https://auth.zuup.dev/kyc?session_id=${sessionId}`)}" class="btn btn-primary btn-block">Sign In to Continue</a>
                    <a href="/join?kyc_session=${encodeURIComponent(sessionId)}" class="btn btn-secondary btn-block">New to Zuup? Create Account</a>
                  </div>`
           }`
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
