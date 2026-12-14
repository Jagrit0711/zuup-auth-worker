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
    } else if (data.requires_otp) {
      otpSent = true;
      switchTab('otp');
      showAlert(data.message || 'We sent a one-time code to confirm this sign-in.', true);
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
  user: {
    id: string;
    email: string;
    name: string;
    role?: string;
    roleLabel?: string;
    staffTitle?: string;
    isStaff?: boolean;
    userMetadata?: Record<string, unknown>;
    providers?: string[];
    createdAt?: string;
    lastSignInAt?: string;
  };
  passkeys: Array<{ id: string; label: string; alg: number; created_at: string; last_used_at: string | null }>;
  kyc: Record<string, unknown> | null;
  loginHistory?: Array<{ action: string; status: string; site?: string; ip?: string; country?: string; created_at: string }>;
  toolboxItems?: Array<Record<string, unknown>>;
  tickets?: Array<{
    id: string;
    ticket_number: string;
    subject: string;
    category: string;
    priority: string;
    status: string;
    created_at: string;
    updated_at: string;
    messages: Array<{ author_email: string; author_name: string; author_role: string; body: string; created_at: string }>;
  }>;
  currentIp?: string;
  userAgent?: string;
  wallets?: { google: boolean; apple: boolean };
  turnstileSiteKey: string;
}): string {
  const {
    user,
    passkeys,
    kyc,
    loginHistory = [],
    toolboxItems = [],
    tickets = [],
    currentIp = 'Edge',
    userAgent = 'Browser',
    wallets = { google: false, apple: false },
  } = options;
  const meta = user.userMetadata || {};
  const displayName = String(
    kyc?.verified_name ||
      meta.full_name ||
      meta.name ||
      (user.name && user.name !== 'unknown' ? user.name : '') ||
      user.email.split('@')[0] ||
      'Builder',
  );
  const username = String(meta.username || user.email.split('@')[0] || 'member');
  const mailingAddress = String(meta.mailing_address || '');
  const phone = String(meta.phone || '');
  const organization = String(meta.organization || '');
  const bio = String(meta.bio || '');
  const photoUrl = String(meta.photo_url || meta.avatar_url || meta.picture || meta.avatar || '').trim();
  const roleLabel = user.roleLabel || 'Member';
  const staffTitle = user.staffTitle || roleLabel;
  const shortMemberId = `ZUP-${user.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  const publicUsername = username.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64);
  const profileUrl = publicUsername ? `https://people.zuup.dev/${encodeURIComponent(publicUsername)}` : 'https://people.zuup.dev';
  const memberSince = (user.createdAt || '').slice(0, 10) || 'Member';
  const maskedPhone = phone ? `${phone.slice(0, 3)}••••${phone.slice(-2)}` : 'Not set';

  const completedSteps = (mailingAddress ? 1 : 0) + (kyc ? 1 : 0) + (phone ? 1 : 0);
  const progressPct = Math.round((completedSteps / 3) * 100);
  const uaShort = /Chrome\/[\d.]+/.exec(userAgent)?.[0] || /Safari\/[\d.]+/.exec(userAgent)?.[0] || 'Browser';
  const osShort = /Mac OS X/.test(userAgent) ? 'macOS' : /Windows/.test(userAgent) ? 'Windows' : /Linux/.test(userAgent) ? 'Linux' : 'Device';
  const categories = ['All', ...Array.from(new Set(toolboxItems.map((i) => String(i.category || 'Resources'))))];
  const providersList = user.providers && user.providers.length > 0 ? user.providers : ['email'];
  const avatarFallback = escapeHtml(displayName.slice(0, 1).toUpperCase());

  const extraHead = `<style>
body { background: #07070b; background-image: radial-gradient(900px 520px at 82% -10%, rgba(255,61,127,0.13), transparent 68%), radial-gradient(700px 420px at 5% 22%, rgba(56,189,248,0.07), transparent 72%); }
.acc-shell { max-width: 1360px; margin: 0 auto; padding: 34px 28px 84px; display: grid; grid-template-columns: 264px minmax(0, 1fr); gap: 30px; align-items: start; }
.acc-side { position: sticky; top: 84px; background: linear-gradient(180deg, rgba(19,19,27,0.96), rgba(10,10,15,0.96)); border: 1px solid rgba(255,255,255,0.13); border-radius: 18px; padding: 14px; display: grid; gap: 12px; box-shadow: 0 24px 70px rgba(0,0,0,0.28); }
.acc-side::before { content: 'IDENTITY CONSOLE'; display: block; padding: 4px 10px 0; color: #ff8ab3; font: 600 10px/1.2 var(--mono); letter-spacing: 0.16em; }
.acc-main { min-width: 0; }
.acc-commandbar { display: flex; align-items: flex-end; justify-content: space-between; gap: 18px; flex-wrap: wrap; padding: 4px 2px 26px; }
.acc-commandbar h1 { margin: 0 0 5px; font-size: clamp(28px, 3.4vw, 44px); line-height: 1.04; letter-spacing: -0.045em; }
.acc-commandbar p { margin: 0; max-width: 58ch; color: var(--muted); font-size: 13px; }
.acc-commandbar .eyebrow { margin-bottom: 9px; color: #ff8ab3; font: 600 11px/1 var(--mono); letter-spacing: 0.12em; text-transform: uppercase; }
.acc-command-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.acc-section-label { margin: 0 0 16px; color: var(--muted); font: 600 11px/1 var(--mono); letter-spacing: 0.14em; text-transform: uppercase; }
.acc-side .btn { border-radius: 10px; }
.acc-nav { display: grid; gap: 4px; }
.acc-nav-btn {
  display: flex; align-items: center; justify-content: space-between; width: 100%;
  padding: 9px 11px; border-radius: 8px; border: 1px solid transparent;
  background: transparent; color: var(--muted); font-size: 13px; font-weight: 500;
  cursor: pointer; text-align: left; font-family: inherit;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease, transform 120ms var(--ease-out);
}
.acc-nav-btn:active { transform: scale(0.985); }
.acc-nav-btn.active { color: var(--ink); background: linear-gradient(90deg, rgba(255,61,127,0.2), rgba(255,61,127,0.06)); border-color: rgba(255,61,127,0.38); box-shadow: inset 3px 0 0 #ff3d7f; }
.acc-nav-pill { font-family: var(--mono); font-size: 11px; color: var(--muted); }
.acc-nav-btn.active .acc-nav-pill { color: #ff8ab3; }
.acc-mob-tabs { display: none; gap: 6px; overflow-x: auto; padding-bottom: 6px; margin-bottom: 16px; }
.id-card-stage { perspective: 1200px; }
.id-card {
  position: relative; border-radius: 16px; padding: 24px;
  border: 1px solid rgba(255,61,127,0.38);
  background: radial-gradient(360px circle at var(--mx, 90%) var(--my, 8%), rgba(255,61,127,0.22), transparent 55%),
              radial-gradient(120% 90% at 92% 4%, rgba(255,61,127,0.16), rgba(11,11,16,0.98) 58%);
  box-shadow: 0 28px 70px -30px rgba(0,0,0,0.9), 0 0 0 1px rgba(255,255,255,0.03) inset;
  transition: transform 240ms var(--ease-out), border-color 180ms ease;
  transform-style: preserve-3d;
  overflow: hidden;
}
.id-card.flipping { transform: rotateY(90deg) scale(0.98); }
.id-card::after { content: ''; position:absolute; inset:0; pointer-events:none; background:linear-gradient(120deg, transparent 18%, rgba(255,255,255,0.08) 42%, transparent 58%); transform:translateX(-120%); transition:transform 700ms var(--ease-out); }
.id-card:hover::after { transform:translateX(120%); }
.card-photo { width:72px; height:86px; border-radius:12px; object-fit:cover; border:1px solid rgba(255,61,127,0.5); background:#101018; box-shadow:0 10px 22px rgba(0,0,0,0.35); }
.wallet-panel { margin-top:14px; padding:14px; border:1px solid rgba(255,255,255,0.11); border-radius:14px; background:linear-gradient(135deg,rgba(255,255,255,0.045),rgba(255,61,127,0.07)); }
.wallet-actions { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin-top:12px; }
.wallet-actions .btn { min-height:42px; }
.wallet-note { margin:8px 0 0; color:var(--muted); font-size:11px; line-height:1.5; }
.acc-hero { position:relative; overflow:hidden; margin-bottom:22px; padding:24px; border:1px solid rgba(255,255,255,0.12); border-radius:20px; background:linear-gradient(120deg,rgba(255,61,127,0.16),rgba(56,189,248,0.06) 42%,rgba(255,255,255,0.03)); }
.acc-hero::after { content:''; position:absolute; width:260px; height:260px; right:-90px; top:-130px; border-radius:50%; border:1px solid rgba(255,255,255,0.12); box-shadow:0 0 0 22px rgba(255,255,255,0.02),0 0 0 44px rgba(255,255,255,0.015); }
.acc-hero-grid { position:relative; z-index:1; display:grid; grid-template-columns:minmax(0,1fr) auto; gap:18px; align-items:end; }
.acc-hero-kicker { color:#ffb0c9; font:600 10px/1 var(--mono); letter-spacing:.16em; text-transform:uppercase; }
.acc-hero h1 { max-width:12ch; }
.acc-hero-status { display:grid; gap:8px; min-width:210px; padding:12px; border:1px solid rgba(255,255,255,.12); border-radius:14px; background:rgba(4,4,8,.32); }
.acc-shell { display:flex; align-items:flex-start; gap:24px; width:min(1440px,calc(100% - 40px)); padding:30px 0 76px; }
.acc-side { flex:0 0 252px; width:252px; min-width:252px; }
.acc-side > *, .acc-nav { width:100%; min-width:0; }
.acc-main { flex:1 1 auto; width:calc(100% - 276px); min-width:0; }
.acc-panel .grid-2 > * { min-width:0; }
.acc-panel .id-card-layout { grid-template-columns:minmax(0,620px) minmax(320px,1fr); }
.acc-panel .id-card-stage { width:100%; max-width:620px; min-width:0; margin:0 auto; }
.acc-panel .id-card { display:flex; flex-direction:column; width:100%; max-width:620px; min-width:0; min-height:388px; height:auto; padding:22px; border-radius:20px; }
.id-card-header { flex:0 0 auto; }
.id-card-face { min-height:0; }
.id-card-face#id-card-front { display:flex; flex:1 1 auto; flex-direction:column; }
.id-card-front-body { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:18px; align-items:center; flex:1 1 auto; min-height:0; padding:24px 0 18px; }
.id-card-front-body > * { min-width:0; }
.card-photo-wrap { position:relative; width:100px; height:124px; flex:0 0 100px; overflow:hidden; border-radius:14px; border:1px solid rgba(255,61,127,.52); background:linear-gradient(145deg,#251326,#0c0c14 72%); box-shadow:0 14px 32px rgba(0,0,0,.38); }
.card-photo-wrap img { display:block; width:100%; height:100%; object-fit:cover; object-position:center top; }
.card-photo-fallback { display:grid; place-items:center; width:100%; height:100%; color:#ffb0c9; font-size:42px; font-weight:800; background:radial-gradient(circle at 30% 20%,rgba(255,61,127,.3),transparent 52%); }
.member-code { position:relative; display:grid; place-items:center; width:88px; height:88px; flex-shrink:0; overflow:hidden; border:6px solid #fff; border-radius:10px; background:repeating-conic-gradient(#050505 0 8deg,#fff 8deg 16deg); box-shadow:0 8px 20px rgba(0,0,0,.22); }
.member-code::before { content:''; position:absolute; inset:12px; border:3px solid #050505; background:radial-gradient(circle at 30% 30%,#fff 0 4px,#050505 4px 8px,#fff 8px 12px,#050505 12px 15px,#fff 15px 100%); mix-blend-mode:screen; }
.member-code-mark { position:relative; z-index:1; display:grid; place-items:center; width:24px; height:24px; border:2px solid #fff; border-radius:6px; color:#fff; background:#050505; font:800 12px/1 var(--sans); }
.id-card-meta { flex:0 0 auto; margin-top:auto; padding-top:14px; border-top:1px solid rgba(255,255,255,0.1); }
.id-card-barcode { flex:0 0 48px; height:48px; margin:18px -22px -22px; padding:8px 18px; display:flex; align-items:center; justify-content:space-between; gap:12px; color:#0b0b12; background:#fff; border-radius:0 0 19px 19px; }
.id-card-barcode-lines { flex:1; height:26px; background:repeating-linear-gradient(90deg,#050505 0 2px,transparent 2px 5px,#050505 5px 7px,transparent 7px 11px,#050505 11px 12px,transparent 12px 16px); }
.id-card-barcode-label { max-width:45%; overflow:hidden; text-overflow:ellipsis; font:700 10px/1 var(--mono); letter-spacing:.04em; white-space:nowrap; }
.card-photo { width:100%; height:100%; border:0; border-radius:0; box-shadow:none; }
.acc-panel { display: none; }
.acc-panel.active { display: block; animation: accFade 180ms var(--ease-out); }
.acc-panel > .card, .acc-panel .grid-2 > .card, .acc-panel .grid-3 > .card { background: linear-gradient(180deg, rgba(18,18,24,0.92), rgba(10,10,14,0.92)); border-color: rgba(255,255,255,0.11); }
.acc-panel .card h2, .acc-panel .card h3 { letter-spacing: -0.025em; }
.acc-metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin: 0 0 20px; }
.acc-metric { padding: 15px 16px; border: 1px solid var(--border); border-radius: 12px; background: rgba(255,255,255,0.025); }
.acc-metric-label { color: var(--muted); font: 600 10px/1.2 var(--mono); letter-spacing: 0.1em; text-transform: uppercase; }
.acc-metric-value { margin-top: 7px; font-size: 19px; font-weight: 750; letter-spacing: -0.03em; }
@keyframes accFade { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
@media (hover: hover) and (pointer: fine) {
  .acc-nav-btn:hover { color: var(--ink); background: rgba(255,255,255,0.04); }
}
@media (max-width: 960px) {
  .acc-shell { display:block; width:calc(100% - 28px); padding:22px 0 56px; }
  .acc-side { display: none; }
  .acc-mob-tabs { display: flex; }
  .acc-commandbar { padding-bottom: 20px; }
  .acc-command-actions { width: 100%; }
  .acc-command-actions .btn { flex: 1; }
  .acc-metrics { grid-template-columns: 1fr; }
  .acc-hero-grid { grid-template-columns:1fr; }
  .acc-hero-status { min-width:0; }
  .wallet-actions { grid-template-columns:1fr; }
  .acc-main { width:100%; }
  .acc-panel .id-card-layout { grid-template-columns:1fr; }
  .acc-panel .id-card-layout > .id-card-stage { max-width:620px; justify-self:center; }
  .acc-panel .id-card { min-height:0; padding:18px; }
  .id-card-front-body { grid-template-columns:1fr; min-height:0; }
  .id-card-meta { margin-top:0; }
  .id-card-barcode { margin:18px -18px -18px; border-radius:0 0 17px 17px; }
}
</style>`;

  const navItems = [
    { id: 'overview', label: 'Overview & ID Card', pill: 'ID' },
    { id: 'details', label: 'My Details', pill: `${completedSteps}/3` },
    { id: 'kyc', label: 'Aadhaar KYC', pill: kyc ? '✓' : '—' },
    { id: 'security', label: 'Security & Sessions', pill: String(passkeys.length) },
    { id: 'apps', label: 'Connected Apps', pill: '8' },
    { id: 'toolbox', label: 'Zuup Toolbox', pill: String(toolboxItems.length) },
    { id: 'support', label: 'Support Tickets', pill: String(tickets.length) },
    { id: 'privacy', label: 'Privacy & Data', pill: 'DPDP' },
  ];

  const body = `
<div class="acc-shell">
  <aside class="acc-side" aria-label="Account navigation">
    <div style="padding:10px 10px 14px;border-bottom:1px solid var(--border)">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
        ${photoUrl
          ? `<div style="position:relative;width:38px;height:38px;flex:0 0 38px">
              <img src="${escapeHtml(photoUrl)}" alt="" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'" style="width:38px;height:38px;border-radius:10px;object-fit:cover;border:1px solid rgba(255,61,127,0.36);background:#0b0b0f" />
              <span style="display:none;position:absolute;inset:0;border-radius:10px;background:rgba(255,61,127,0.16);border:1px solid rgba(255,61,127,0.36);place-items:center;font-weight:700;color:#ff8ab3">${avatarFallback}</span>
            </div>`
          : `<div style="width:38px;height:38px;border-radius:10px;background:rgba(255,61,127,0.16);border:1px solid rgba(255,61,127,0.36);display:grid;place-items:center;font-weight:700;color:#ff8ab3">${escapeHtml(displayName.slice(0, 1).toUpperCase())}</div>`}
        <div style="min-width:0">
          <div style="font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(displayName)}</div>
          <div class="mono" style="font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">@${escapeHtml(username)}</div>
        </div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <span class="badge" style="font-size:11px;padding:2px 8px">${escapeHtml(roleLabel)}</span>
        ${kyc ? `<span class="badge badge-ok" style="font-size:11px;padding:2px 8px">KYC ✓</span>` : ''}
      </div>
    </div>

    <nav class="acc-nav">
      ${navItems
        .map(
          (item, idx) => `<button type="button" id="nav-btn-${item.id}" class="acc-nav-btn ${idx === 0 ? 'active' : ''}" onclick="switchAccSection('${item.id}')">
            <span>${item.label}</span>
            <span class="acc-nav-pill">${escapeHtml(item.pill)}</span>
          </button>`,
        )
        .join('')}
    </nav>

    <div style="padding-top:12px;border-top:1px solid var(--border);display:grid;gap:8px">
      ${user.isStaff ? `<a href="https://dash.zuup.dev" class="btn btn-primary btn-block" style="padding:8px 12px;font-size:12px">Open Control Plane ↗</a>` : ''}
      <a href="/join" class="btn btn-secondary btn-block" style="padding:8px 12px;font-size:12px">Onboarding Portal</a>
      <a href="/api/logout?redirect_to=https://zuup.dev" class="btn btn-secondary btn-block" style="padding:8px 12px;font-size:12px">Sign Out</a>
    </div>
  </aside>

  <main class="acc-main">
    <section class="acc-hero" aria-labelledby="account-hero-title">
      <div class="acc-hero-grid">
        <div>
          <div class="acc-hero-kicker">Your Zuup identity, carried everywhere</div>
          <h1 id="account-hero-title" style="margin:9px 0 8px;font-size:clamp(28px,4vw,48px);line-height:1.02;letter-spacing:-.05em">One account. Every Zuup door.</h1>
          <p style="margin:0;max-width:58ch;color:rgba(255,255,255,.72);font-size:14px">Manage your profile, membership card, verification, passkeys, and connected apps without losing your place.</p>
        </div>
        <div class="acc-hero-status">
          <div style="display:flex;justify-content:space-between;gap:12px"><span class="mono" style="font-size:10px;color:var(--muted)">SESSION</span><span class="badge badge-ok" style="font-size:10px;padding:2px 7px">Protected</span></div>
          <div style="font-size:13px;font-weight:700">15-day continuity</div>
          <div style="font-size:11px;color:var(--muted)">New devices may ask for an email code.</div>
        </div>
      </div>
    </section>
    <header class="acc-commandbar">
      <div>
        <div class="eyebrow">Personal identity console · ${escapeHtml(shortMemberId)}</div>
        <h1>Welcome back, ${escapeHtml(displayName)}.</h1>
        <p>Your Zuup identity, security, verification, connected apps, and data controls in one place.</p>
      </div>
      <div class="acc-command-actions">
        <button type="button" class="btn btn-secondary" onclick="copyAccText(${JSON.stringify(shortMemberId)}, 'Member ID copied')">Copy ID</button>
        <button type="button" class="btn btn-primary" onclick="switchAccSection('details')">Edit profile</button>
      </div>
    </header>
    <div class="acc-mob-tabs" role="tablist" aria-label="Account sections">
      ${navItems
        .map(
          (item, idx) => `<button type="button" id="mob-btn-${item.id}" class="btn ${idx === 0 ? 'btn-primary' : 'btn-secondary'}" style="padding:7px 12px;font-size:12px;flex-shrink:0" onclick="switchAccSection('${item.id}')">${item.label}</button>`,
        )
        .join('')}
    </div>

    <div id="acc-alert" class="alert" style="display:none"></div>

    <!-- 01 OVERVIEW & ZUUP ID CARD -->
    <section id="sec-overview" class="acc-panel active">
      <div class="acc-section-label">01 / Identity snapshot</div>
      <div class="acc-metrics">
        <div class="acc-metric"><div class="acc-metric-label">Access tier</div><div class="acc-metric-value">${escapeHtml(staffTitle)}</div></div>
        <div class="acc-metric"><div class="acc-metric-label">Identity status</div><div class="acc-metric-value" style="color:${kyc ? '#86efac' : '#fcd34d'}">${kyc ? 'Verified' : 'Action needed'}</div></div>
        <div class="acc-metric"><div class="acc-metric-label">Member since</div><div class="acc-metric-value">${escapeHtml((user.createdAt || '').slice(0, 10) || '2026')}</div></div>
      </div>

      <div class="grid-2 id-card-layout" style="align-items:stretch;margin-bottom:20px">
        <div class="id-card-stage">
          <div id="zuup-id-card" class="id-card">
            <div class="id-card-header" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0;gap:10px">
              <div style="display:flex;align-items:center;gap:10px">
                <span class="brand-mark" style="width:32px;height:32px">${ZUUP_LOGO_SVG}</span>
                <div>
                  <div style="font-weight:700;font-size:14px">Zuup Citizen ID</div>
                  <div class="mono" style="font-size:11px;color:var(--muted)">${escapeHtml(shortMemberId)}</div>
                </div>
              </div>
              <div style="display:flex;gap:6px;align-items:center">
                <span class="badge ${kyc ? 'badge-ok' : 'badge-warn'}" style="font-size:11px">${kyc ? 'Aadhaar Verified' : 'Unverified'}</span>
                <button type="button" class="btn btn-secondary" style="padding:5px 9px;font-size:11px" onclick="toggleIdCardSide()" id="id-flip-btn">Details</button>
              </div>
            </div>

            <div id="id-card-front" class="id-card-face">
              <div class="id-card-front-body">
                <div style="display:flex;align-items:center;gap:16px;min-width:0">
                  <div class="card-photo-wrap">
                    ${photoUrl
                      ? `<img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(displayName)}" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false" /><span class="card-photo-fallback" hidden>${escapeHtml(avatarFallback)}</span>`
                      : `<span class="card-photo-fallback">${escapeHtml(avatarFallback)}</span>`}
                  </div>
                  <div style="min-width:0">
                    <div class="mono" style="font-size:10px;color:#ff8ab3;letter-spacing:.14em;text-transform:uppercase;margin-bottom:7px">Zuup member</div>
                    <div style="font-size:clamp(22px,3vw,32px);font-weight:800;letter-spacing:-0.04em;margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(displayName)}</div>
                    <div class="mono" style="font-size:12px;color:var(--muted);margin-bottom:12px">@${escapeHtml(username)}</div>
                    <div style="display:flex;flex-wrap:wrap;gap:6px">
                      <span class="badge" style="font-size:11px">${escapeHtml(staffTitle)}</span>
                      <span class="badge badge-info" style="font-size:11px">${passkeys.length} Passkey${passkeys.length === 1 ? '' : 's'}</span>
                    </div>
                  </div>
                </div>
                <div class="member-code" title="Profile code for ${escapeHtml(profileUrl)}" aria-label="Profile code">
                  <span class="member-code-mark">Z</span>
                </div>
              </div>
              <div class="id-card-meta" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">
                <div>
                  <div class="mono" style="font-size:10px;color:var(--muted)">MEMBER SINCE</div>
                  <div class="mono" style="font-size:12px;margin-top:2px">${escapeHtml((user.createdAt || '').slice(0, 10) || '2026')}</div>
                </div>
                <div>
                  <div class="mono" style="font-size:10px;color:var(--muted)">AADHAAR</div>
                  <div class="mono" style="font-size:12px;margin-top:2px">${kyc ? escapeHtml(String(kyc.masked_aadhaar || 'Verified')) : 'Pending'}</div>
                </div>
                <div>
                  <div class="mono" style="font-size:10px;color:var(--muted)">SESSION</div>
                  <div class="mono" style="font-size:12px;margin-top:2px;color:#86efac">PROTECTED</div>
                </div>
              </div>
              <div class="id-card-barcode" aria-label="Public profile link">
                <div class="id-card-barcode-lines" aria-hidden="true"></div>
                <span class="id-card-barcode-label">people.zuup.dev/${escapeHtml(publicUsername || 'member')}</span>
              </div>
            </div>

            <div id="id-card-back" class="id-card-face" style="display:none">
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;font-size:12px">
                <div style="padding:10px;border-radius:8px;background:rgba(5,5,5,0.65);border:1px solid var(--border)">
                  <div class="mono" style="font-size:10px;color:var(--muted)">LEGAL NAME</div>
                  <div style="font-weight:600;margin-top:3px">${escapeHtml(String(kyc?.verified_name || displayName))}</div>
                </div>
                <div style="padding:10px;border-radius:8px;background:rgba(5,5,5,0.65);border:1px solid var(--border)">
                  <div class="mono" style="font-size:10px;color:var(--muted)">ORGANIZATION</div>
                  <div style="font-weight:600;margin-top:3px">${escapeHtml(organization || 'Zuup Community')}</div>
                </div>
                <div style="padding:10px;border-radius:8px;background:rgba(5,5,5,0.65);border:1px solid var(--border)">
                  <div class="mono" style="font-size:10px;color:var(--muted)">PHONE</div>
                  <div class="mono" style="margin-top:3px">${escapeHtml(maskedPhone)}</div>
                </div>
                <div style="padding:10px;border-radius:8px;background:rgba(5,5,5,0.65);border:1px solid var(--border)">
                  <div class="mono" style="font-size:10px;color:var(--muted)">PROVIDERS</div>
                  <div class="mono" style="margin-top:3px">${escapeHtml(providersList.join(', '))}</div>
                </div>
              </div>
              <div style="margin-top:12px;padding:10px;border-radius:8px;background:rgba(5,5,5,0.65);border:1px solid var(--border);font-size:12px">
                <div class="mono" style="font-size:10px;color:var(--muted)">PRIVACY NOTE</div>
                <div style="margin-top:3px;color:var(--muted)">Contact details and full address stay in your private account settings.</div>
              </div>
            </div>
          </div>
        </div>

        <div class="card" style="display:flex;flex-direction:column;justify-content:space-between">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
              <h2 style="margin:0;font-size:17px">Profile Setup</h2>
              <span id="prof-count" class="mono" style="font-size:12px;color:var(--accent)">${completedSteps} of 3 complete</span>
            </div>
            <div style="height:6px;background:#1a1a20;border-radius:999px;overflow:hidden;margin-bottom:16px">
              <div id="prof-bar" style="height:100%;width:${progressPct}%;background:var(--accent);transition:width .25s var(--ease-out)"></div>
            </div>
            <div style="display:grid;gap:8px">
              <button type="button" onclick="switchAccSection('details')" style="display:flex;justify-content:space-between;align-items:center;padding:11px 13px;border:1px solid var(--border);border-radius:8px;background:#07070a;color:inherit;cursor:pointer;text-align:left">
                <div>
                  <div style="font-size:13px;font-weight:600">${mailingAddress ? '✓ Mailing address saved' : 'Add mailing address'}</div>
                  <div style="font-size:12px;color:var(--muted)">${mailingAddress ? escapeHtml(mailingAddress) : 'Receive event kits, stickers & swag'}</div>
                </div>
                <span style="color:var(--accent)">→</span>
              </button>
              <button type="button" onclick="switchAccSection('kyc')" style="display:flex;justify-content:space-between;align-items:center;padding:11px 13px;border:1px solid var(--border);border-radius:8px;background:#07070a;color:inherit;cursor:pointer;text-align:left">
                <div>
                  <div style="font-size:13px;font-weight:600">${kyc ? '✓ Aadhaar KYC verified' : 'Verify identity via Aadhaar'}</div>
                  <div style="font-size:12px;color:var(--muted)">${kyc ? 'Verified with MeriPehchaan DigiLocker' : 'Instant DigiLocker verification'}</div>
                </div>
                <span style="color:${kyc ? '#86efac' : 'var(--accent)'}">${kyc ? '✓' : '→'}</span>
              </button>
              <button type="button" onclick="switchAccSection('details')" style="display:flex;justify-content:space-between;align-items:center;padding:11px 13px;border:1px solid var(--border);border-radius:8px;background:#07070a;color:inherit;cursor:pointer;text-align:left">
                <div>
                  <div style="font-size:13px;font-weight:600">${phone ? '✓ Phone number saved' : 'Add phone number'}</div>
                  <div style="font-size:12px;color:var(--muted)">${phone ? escapeHtml(phone) : 'Used for security notices and dispatches'}</div>
                </div>
                <span style="color:var(--accent)">→</span>
              </button>
            </div>
          </div>
          <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-secondary" style="font-size:12px;padding:7px 12px" onclick="switchAccSection('security')">Manage Passkeys (${passkeys.length})</button>
            <button type="button" class="btn btn-secondary" style="font-size:12px;padding:7px 12px" onclick="switchAccSection('support')">Need Help?</button>
          </div>
          <div class="wallet-panel">
            <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
              <div>
                <div style="font-size:14px;font-weight:750">Carry your membership card</div>
                <div style="font-size:12px;color:var(--muted);margin-top:3px">Save a privacy-safe version to your phone or wallet.</div>
              </div>
              <span class="badge badge-info" style="font-size:10px;padding:2px 7px">${kyc ? 'Verified' : 'Active'}</span>
            </div>
            <div class="wallet-actions">
              <button type="button" class="btn btn-secondary" onclick="downloadMembershipCard()">Download card</button>
              <button type="button" class="btn ${wallets.google ? 'btn-primary' : 'btn-secondary'}" ${wallets.google ? '' : 'disabled title="Google Wallet is being configured"'} onclick="addToGoogleWallet()">${wallets.google ? 'Google Wallet' : 'Google Wallet · setup'}</button>
              <button type="button" class="btn btn-secondary" ${wallets.apple ? '' : 'disabled title="Apple Wallet signing is being configured"'} onclick="addToAppleWallet()">${wallets.apple ? 'Apple Wallet' : 'Apple Wallet · setup'}</button>
              <button type="button" class="btn btn-secondary" onclick="copyAccText(${JSON.stringify(profileUrl)}, 'Profile link copied')">Copy profile link</button>
            </div>
            <p class="wallet-note">Wallet passes are issued from your authenticated account. Zuup never accepts card identity fields from the browser.</p>
          </div>
        </div>
      </div>

      <div class="grid-3">
        <div class="card card-lift" style="padding:18px;cursor:pointer" onclick="switchAccSection('security')">
          <div class="mono" style="font-size:11px;color:var(--muted)">RECENT LOGINS</div>
          <div class="mono" style="font-size:24px;font-weight:700;margin:6px 0">${loginHistory.length}</div>
          <div style="font-size:12px;color:var(--muted)">View IP &amp; app sign-in trail →</div>
        </div>
        <div class="card card-lift" style="padding:18px;cursor:pointer" onclick="switchAccSection('apps')">
          <div class="mono" style="font-size:11px;color:var(--muted)">CONNECTED ECOSYSTEM</div>
          <div class="mono" style="font-size:24px;font-weight:700;margin:6px 0">8 Apps</div>
          <div style="font-size:12px;color:var(--muted)">Code, Validate, Forms, Link &amp; more →</div>
        </div>
        <div class="card card-lift" style="padding:18px;cursor:pointer" onclick="switchAccSection('toolbox')">
          <div class="mono" style="font-size:11px;color:var(--muted)">ZUUP TOOLBOX</div>
          <div class="mono" style="font-size:24px;font-weight:700;margin:6px 0">${toolboxItems.length}</div>
          <div style="font-size:12px;color:var(--muted)">Member perks &amp; programs →</div>
        </div>
      </div>
    </section>

    <!-- 02 MY DETAILS -->
    <section id="sec-details" class="acc-panel">
      <div class="card" style="margin-bottom:20px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:18px">
          <div>
            <h2 style="margin:0 0 4px;font-size:20px">Personal Details &amp; Profile</h2>
            <p style="margin:0;font-size:13px;color:var(--muted)">Synced across Zuup Code, Validate, Events, and Clubs.</p>
          </div>
          <span class="badge">${escapeHtml(staffTitle)}</span>
        </div>
        <form onsubmit="saveAllProfileDetails(event)">
          <div class="grid-2">
            <div class="field"><label for="det-name">Full Name</label><input id="det-name" value="${escapeHtml(displayName)}" placeholder="Your full name" /></div>
            <div class="field"><label for="det-user">Username / Handle</label><input id="det-user" value="${escapeHtml(username)}" placeholder="handle" /></div>
            <div class="field"><label for="det-phone">Phone Number</label><input id="det-phone" type="tel" value="${escapeHtml(phone)}" placeholder="+91 98765 43210" /></div>
            <div class="field"><label for="det-org">School / Organization</label><input id="det-org" value="${escapeHtml(organization)}" placeholder="School, college, or studio" /></div>
          </div>
          <div class="field"><label for="det-addr">Mailing Address</label><input id="det-addr" value="${escapeHtml(mailingAddress)}" placeholder="Street, City, State, PIN / ZIP" /></div>
          <div class="field"><label for="det-bio">Bio</label><textarea id="det-bio" rows="2" placeholder="What are you building at Zuup?">${escapeHtml(bio)}</textarea></div>
          <button type="submit" id="det-save-btn" class="btn btn-primary">Save Details</button>
        </form>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3 style="margin:0 0 10px;font-size:16px">Role &amp; Access Level</h3>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:#07070a;border:1px solid var(--border);border-radius:8px;margin-bottom:12px">
            <div>
              <div style="font-weight:700">${escapeHtml(roleLabel)}</div>
              <div class="mono" style="font-size:11px;color:var(--muted)">Title: ${escapeHtml(staffTitle)}</div>
            </div>
            <span class="badge ${user.isStaff ? 'badge-ok' : ''}">${user.isStaff ? 'Staff Access' : 'Member'}</span>
          </div>
          ${
            user.isStaff
              ? `<a href="https://dash.zuup.dev" class="btn btn-primary btn-block">Open Staff Control Plane ↗</a>`
              : `<p style="margin:0;font-size:12px;color:var(--muted)">Role assignments (Support, Assistant, Developer, Admin) are managed by Zuup Admins in dash.zuup.dev.</p>`
          }
        </div>
        <div class="card">
          <h3 style="margin:0 0 10px;font-size:16px">Linked Identity Providers</h3>
          <div style="display:grid;gap:8px">
            ${providersList
              .map(
                (p) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:#07070a;border:1px solid var(--border);border-radius:8px">
                  <span style="text-transform:capitalize;font-weight:600;font-size:13px">${escapeHtml(p)}</span>
                  <span class="badge badge-ok" style="font-size:11px">Connected</span>
                </div>`,
              )
              .join('')}
          </div>
        </div>
      </div>
    </section>

    <!-- 03 AADHAAR KYC -->
    <section id="sec-kyc" class="acc-panel">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
          <div>
            <h2 style="margin:0 0 4px;font-size:20px">MeriPehchaan Aadhaar KYC</h2>
            <p style="margin:0;font-size:13px;color:var(--muted)">Paperless DigiLocker PKCE identity verification.</p>
          </div>
          <span class="badge ${kyc ? 'badge-ok' : 'badge-warn'}">${kyc ? 'Verified' : 'Unverified'}</span>
        </div>
        ${
          kyc
            ? `<div class="grid-2" style="margin-bottom:18px">
                <div style="padding:14px;background:#07070a;border:1px solid var(--border);border-radius:8px">
                  <div class="mono" style="color:var(--muted);font-size:11px">VERIFIED LEGAL NAME</div>
                  <div style="font-weight:700;font-size:16px;margin-top:4px">${escapeHtml(String(kyc.verified_name || displayName))}</div>
                </div>
                <div style="padding:14px;background:#07070a;border:1px solid var(--border);border-radius:8px">
                  <div class="mono" style="color:var(--muted);font-size:11px">MASKED AADHAAR</div>
                  <div class="mono" style="font-size:16px;margin-top:4px">${escapeHtml(String(kyc.masked_aadhaar || 'Verified via DigiLocker'))}</div>
                </div>
                <div style="padding:14px;background:#07070a;border:1px solid var(--border);border-radius:8px">
                  <div class="mono" style="color:var(--muted);font-size:11px">DOB / GENDER</div>
                  <div class="mono" style="margin-top:4px">${escapeHtml(String(kyc.dob || '—'))} · ${escapeHtml(String(kyc.gender || '—'))}</div>
                </div>
                <div style="padding:14px;background:#07070a;border:1px solid var(--border);border-radius:8px">
                  <div class="mono" style="color:var(--muted);font-size:11px">VERIFIED AT</div>
                  <div class="mono" style="margin-top:4px">${escapeHtml(String(kyc.verified_at || '').slice(0, 19))}</div>
                </div>
              </div>
              <button type="button" class="btn btn-danger" onclick="delinkAadhaar()">Delink Aadhaar KYC</button>`
            : `<p style="margin:0 0 18px;color:var(--muted);font-size:14px">Complete instant paperless Aadhaar verification via MeriPehchaan / DigiLocker to unlock verified creator badges across Zuup.</p>
               <button class="btn btn-primary" onclick="startDirectKyc()">Verify Aadhaar with DigiLocker</button>`
        }
      </div>
    </section>

    <!-- 04 SECURITY, PASSKEYS & SESSIONS -->
    <section id="sec-security" class="acc-panel">
      <div class="grid-2" style="margin-bottom:20px">
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
            <h2 style="margin:0;font-size:17px">Passkeys (FIDO2)</h2>
            <span class="mono" style="font-size:12px;color:var(--muted)">${passkeys.length} enrolled</span>
          </div>
          <p style="margin:0 0 14px;color:var(--muted);font-size:13px">Use Touch ID, Face ID, Windows Hello, or a hardware security key across Zuup.</p>
          <div style="display:flex;gap:8px;margin-bottom:14px">
            <input id="pk-label" type="text" placeholder="Device label (e.g. MacBook Touch ID)" style="flex:1;padding:9px 12px;border-radius:8px;background:#07070a;border:1px solid var(--border-strong);color:var(--ink)" />
            <button id="pk-add-btn" class="btn btn-primary" onclick="enrollPasskey()">Add Passkey</button>
          </div>
          <div style="display:grid;gap:8px">
            ${
              passkeys.length === 0
                ? '<div style="padding:14px;border:1px dashed var(--border);border-radius:8px;color:var(--muted);font-size:13px">No passkeys enrolled yet.</div>'
                : passkeys
                    .map(
                      (pk) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border:1px solid var(--border);border-radius:8px;background:#07070a">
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
            <h2 style="margin:0;font-size:17px">Active Session &amp; Password</h2>
            <button type="button" class="btn btn-secondary" style="padding:6px 10px;font-size:11px" onclick="revokeOtherSessions()">Log Out Other Devices</button>
          </div>
          <div style="padding:14px;border:1px solid rgba(255,61,127,0.38);background:rgba(255,61,127,0.06);border-radius:10px;margin-bottom:16px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
              <strong>${escapeHtml(uaShort)} · ${escapeHtml(osShort)}</strong>
              <span class="badge" style="font-size:10px">CURRENT</span>
            </div>
            <div class="mono" style="font-size:12px;color:var(--muted);display:grid;gap:4px">
              <div>IP: <span style="color:var(--ink)">${escapeHtml(currentIp)}</span></div>
              <div>Last Login: <span style="color:var(--ink)">${escapeHtml((user.lastSignInAt || '').slice(0, 19).replace('T', ' ') || 'Active now')}</span></div>
            </div>
          </div>
          <form onsubmit="changePasswordInline(event)">
            <div class="field" style="margin-bottom:10px">
              <label for="new-acc-pw">Change Password</label>
              <div style="display:flex;gap:8px">
                <input id="new-acc-pw" type="password" minlength="6" placeholder="New password (min 6 chars)" required />
                <button type="submit" class="btn btn-secondary">Update</button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
          <h2 style="margin:0;font-size:17px">Last Logins &amp; Security Activity</h2>
          <span class="mono" style="font-size:12px;color:var(--muted)">${loginHistory.length} events</span>
        </div>
        ${
          loginHistory.length === 0
            ? '<div style="padding:14px;border:1px dashed var(--border);border-radius:8px;color:var(--muted);font-size:13px">No recent login activity recorded yet.</div>'
            : `<div style="overflow-x:auto">
                <table style="width:100%;border-collapse:collapse;font-size:13px">
                  <thead>
                    <tr style="border-bottom:1px solid var(--border);color:var(--muted);text-align:left">
                      <th style="padding:8px 10px">Action</th>
                      <th style="padding:8px 10px">Status</th>
                      <th style="padding:8px 10px">App / Origin</th>
                      <th style="padding:8px 10px">IP / Region</th>
                      <th style="padding:8px 10px">Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${loginHistory
                      .map(
                        (l) => `<tr style="border-bottom:1px solid var(--border)">
                          <td class="mono" style="padding:8px 10px">${escapeHtml(l.action)}</td>
                          <td style="padding:8px 10px"><span class="badge ${l.status === 'success' ? 'badge-ok' : 'badge-err'}" style="font-size:11px;padding:2px 7px">${escapeHtml(l.status)}</span></td>
                          <td class="mono" style="padding:8px 10px;color:var(--muted)">${escapeHtml(l.site || 'auth.zuup.dev')}</td>
                          <td class="mono" style="padding:8px 10px;color:var(--muted)">${escapeHtml((l.country ? l.country + ' · ' : '') + (l.ip || 'Edge'))}</td>
                          <td class="mono" style="padding:8px 10px;color:var(--muted)">${escapeHtml(String(l.created_at).slice(0, 19).replace('T', ' '))}</td>
                        </tr>`,
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
        }
      </div>
    </section>

    <!-- 05 CONNECTED APPS -->
    <section id="sec-apps" class="acc-panel">
      <div style="margin-bottom:16px">
        <h2 style="margin:0 0 4px;font-size:20px">Connected Zuup Applications</h2>
        <p style="margin:0;font-size:13px;color:var(--muted)">Your Zuup SSO session works seamlessly across these apps.</p>
      </div>
      <div class="grid-2">
        ${[
          { name: 'Zuup Code', domain: 'code.zuup.dev', perms: 'OpenID Connect, Profile, Email, Verification status' },
          { name: 'Zuup Validate', domain: 'validate.zuup.dev', perms: 'OpenID Connect, Profile, Verification status' },
          { name: 'Zuup Forms', domain: 'forms.zuup.dev', perms: 'OpenID Connect, Profile, Email' },
          { name: 'Zuup Link', domain: 'link.zuup.dev', perms: 'OpenID Connect, Profile, Email' },
          { name: 'Zuup People', domain: 'people.zuup.dev', perms: 'OpenID Connect, Profile, KYC badge' },
          { name: 'Zuup Events', domain: 'events.zuup.dev', perms: 'OpenID Connect, Profile, Email' },
          { name: 'Zuup Clubs', domain: 'clubs.zuup.dev', perms: 'OpenID Connect, Profile, Email' },
          ...(user.isStaff ? [{ name: 'Zuup Control Plane', domain: 'dash.zuup.dev', perms: `Staff Role (${roleLabel}) · Operations & RBAC` }] : []),
        ]
          .map(
            (app) => `<div class="card card-lift" style="padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                  <strong style="font-size:15px">${escapeHtml(app.name)}</strong>
                  <span class="mono" style="font-size:11px;color:var(--accent)">${escapeHtml(app.domain)}</span>
                </div>
                <div style="font-size:12px;color:var(--muted)">Permissions: ${escapeHtml(app.perms)}</div>
              </div>
              <a href="https://${escapeHtml(app.domain)}" target="_blank" rel="noopener" class="btn btn-secondary" style="font-size:12px;align-self:flex-start">Open App ↗</a>
            </div>`,
          )
          .join('')}
      </div>
    </section>

    <!-- 06 ZUUP TOOLBOX -->
    <section id="sec-toolbox" class="acc-panel">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px">
        <div>
          <h2 style="margin:0 0 4px;font-size:20px">Zuup Toolbox</h2>
          <div style="font-size:13px;color:var(--muted)">Programs, hackathons, perks, and tools unlocked for registered members.</div>
        </div>
        <input id="tb-search" type="search" placeholder="Search resources..." oninput="filterToolbox()" style="padding:9px 14px;border-radius:8px;background:#0c0c10;border:1px solid var(--border-strong);color:var(--ink);min-width:240px" />
      </div>
      <div style="display:grid;grid-template-columns:180px 1fr;gap:18px;align-items:start">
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
              ? `<div class="card" style="grid-column:1/-1;text-align:center;padding:28px;color:var(--muted)">No toolbox items published yet. Admins and Assistants can add items in Control Centre (dash.zuup.dev).</div>`
              : toolboxItems
                  .map((item) => {
                    const title = String(item.title || '');
                    const desc = String(item.description || '');
                    const logo = String(item.logo || '');
                    const thumb = String(item.thumbnail || '');
                    const link = String(item.link || '#');
                    const cat = String(item.category || 'Resources');
                    return `<a href="${escapeHtml(link)}" target="_blank" rel="noopener" class="card card-lift tb-card" data-cat="${escapeHtml(cat)}" data-title="${escapeHtml(title.toLowerCase())}" data-desc="${escapeHtml(desc.toLowerCase())}" style="text-decoration:none;color:inherit;display:flex;flex-direction:column;justify-content:space-between;min-height:150px;position:relative;overflow:hidden;${thumb ? `background:linear-gradient(180deg, rgba(5,5,5,0.55), rgba(5,5,5,0.92)), url('${escapeHtml(thumb)}') center/cover;` : ''}">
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
    </section>

    <!-- 07 SUPPORT & TICKETS -->
    <section id="sec-support" class="acc-panel">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px">
        <div>
          <h2 style="margin:0 0 4px;font-size:20px">Zuup Support &amp; Helpdesk</h2>
          <p style="margin:0;font-size:13px;color:var(--muted)">Submit a ticket directly with your Zuup identity or open the RaiseATicket portal.</p>
        </div>
        <a href="https://zuup.raiseaticket.com/#/dashboard" target="_blank" rel="noopener" class="btn btn-primary" style="font-size:12px">Open RaiseATicket Portal ↗</a>
      </div>

      <div class="grid-2" style="align-items:start;margin-bottom:20px">
        <div class="card">
          <h3 style="margin:0 0 14px;font-size:16px">Submit a Support Ticket</h3>
          <form onsubmit="submitUserTicket(event)">
            <div class="field"><label for="tkt-subj">Subject</label><input id="tkt-subj" required placeholder="Short summary of your request" /></div>
            <div class="grid-2" style="gap:10px">
              <div class="field">
                <label for="tkt-cat">Category</label>
                <select id="tkt-cat">
                  <option value="auth">Account &amp; Passkeys</option>
                  <option value="kyc">Aadhaar KYC</option>
                  <option value="payments">Payments &amp; Billing</option>
                  <option value="validate">Zuup Validate</option>
                  <option value="code">Zuup Code IDE</option>
                  <option value="general">General</option>
                </select>
              </div>
              <div class="field">
                <label for="tkt-pri">Priority</label>
                <select id="tkt-pri">
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>
            <div class="field"><label for="tkt-body">Description</label><textarea id="tkt-body" rows="4" required placeholder="Include any error message, app URL, or certificate code..."></textarea></div>
            <button type="submit" id="tkt-btn" class="btn btn-primary btn-block">Create Support Ticket</button>
          </form>
        </div>

        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <h3 style="margin:0;font-size:16px">Your Tickets (${tickets.length})</h3>
            <span class="mono" style="font-size:11px;color:var(--muted)">Handled by Zuup Support</span>
          </div>
          <div id="user-ticket-list" style="display:grid;gap:10px;max-height:420px;overflow-y:auto">
            ${
              tickets.length === 0
                ? '<div style="padding:18px;border:1px dashed var(--border);border-radius:8px;color:var(--muted);font-size:13px;text-align:center">No support tickets yet.</div>'
                : tickets
                    .map(
                      (t) => `<div style="padding:12px;border:1px solid var(--border);border-radius:8px;background:#07070a">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
                          <strong style="font-size:13px">${escapeHtml(t.subject)}</strong>
                          <span class="badge ${t.status === 'resolved' || t.status === 'closed' ? 'badge-ok' : 'badge-warn'}" style="font-size:10px">${escapeHtml(t.status)}</span>
                        </div>
                        <div class="mono" style="font-size:11px;color:var(--muted);margin-bottom:8px">${escapeHtml(t.ticket_number)} · ${escapeHtml(t.category)} · ${escapeHtml(t.priority)}</div>
                        <div style="display:grid;gap:6px">
                          ${(t.messages || [])
                            .slice(-3)
                            .map(
                              (m) => `<div style="font-size:12px;padding:6px 8px;border-radius:6px;background:rgba(255,255,255,0.03)">
                                <span class="mono" style="font-size:10px;color:var(--accent)">${escapeHtml(m.author_name)} (${escapeHtml(m.author_role)})</span>: ${escapeHtml(m.body)}
                              </div>`,
                            )
                            .join('')}
                        </div>
                      </div>`,
                    )
                    .join('')
            }
          </div>
        </div>
      </div>

      <div class="card" style="padding:18px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
          <div>
            <div style="font-size:15px;font-weight:700">RaiseATicket Helpdesk (<code class="mono" style="font-size:12px;color:var(--accent)">zuup.raiseaticket.com</code>)</div>
            <div style="font-size:12px;color:var(--muted);margin-top:2px">Open the external RaiseATicket portal directly, or test the embedded frame below (some browsers block third-party frames via SAMEORIGIN).</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" id="mem-raise-toggle" class="btn btn-secondary" style="padding:6px 10px;font-size:12px" onclick="toggleMemberRaiseFrame()">Try Live Frame</button>
            <a href="https://zuup.raiseaticket.com/#/dashboard" target="_blank" rel="noopener" class="btn btn-primary" style="padding:6px 12px;font-size:12px">Launch RaiseATicket ↗</a>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px">
          <a href="https://zuup.raiseaticket.com/#/dashboard" target="_blank" rel="noopener" class="card card-lift" style="padding:13px;background:#07070a">
            <div class="mono" style="font-size:10px;color:var(--accent)">#/dashboard</div>
            <div style="font-weight:600;font-size:13px;margin-top:3px">Helpdesk Dashboard ↗</div>
          </a>
          <a href="https://zuup.raiseaticket.com/#/tickets/new" target="_blank" rel="noopener" class="card card-lift" style="padding:13px;background:#07070a">
            <div class="mono" style="font-size:10px;color:var(--accent)">#/tickets/new</div>
            <div style="font-weight:600;font-size:13px;margin-top:3px">Raise New Ticket ↗</div>
          </a>
          <a href="https://zuup.raiseaticket.com/#/tickets" target="_blank" rel="noopener" class="card card-lift" style="padding:13px;background:#07070a">
            <div class="mono" style="font-size:10px;color:var(--accent)">#/tickets</div>
            <div style="font-weight:600;font-size:13px;margin-top:3px">My Open Tickets ↗</div>
          </a>
        </div>
        <div id="mem-raise-wrap" style="display:none;margin-top:12px">
          <iframe id="mem-raise-frame" src="about:blank" title="Zuup Support Desk" style="width:100%;height:500px;border:1px solid var(--border);border-radius:8px;background:#050505"></iframe>
        </div>
      </div>
    </section>

    <!-- 08 PRIVACY & DATA -->
    <section id="sec-privacy" class="acc-panel">
      <div class="grid-2">
        <div class="card">
          <h2 style="margin:0 0 8px;font-size:17px">Zuup Newsletter</h2>
          <p style="margin:0 0 16px;color:var(--muted);font-size:13px">Get product drops, hackathon invites, and engineering updates from Zuup directly in your inbox.</p>
          <a href="https://joinzuup.substack.com" target="_blank" rel="noopener" class="btn btn-primary btn-block">Subscribe on Substack</a>
        </div>
        <div class="card" style="border-color:rgba(239,68,68,0.28)">
          <h2 style="margin:0 0 8px;font-size:17px">Privacy, Compliance &amp; Account</h2>
          <p style="margin:0 0 14px;color:var(--muted);font-size:13px">Export your personal data (DPDP / GDPR) or permanently delete your Zuup account and linked credentials.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">
            <a href="/api/account/export" class="btn btn-secondary" style="font-size:12px">Download My Data (JSON)</a>
            <a href="/privacy" class="btn btn-secondary" style="font-size:12px">Privacy Policy</a>
          </div>
          <button type="button" class="btn btn-danger btn-block" onclick="deleteAccount()">Delete My Account</button>
        </div>
      </div>
    </section>
  </main>
</div>

<script>
${WEBAUTHN_CLIENT_HELPERS}
function accMsg(msg, ok) {
  const el = document.getElementById('acc-alert');
  el.style.display = 'block';
  el.className = 'alert ' + (ok ? 'alert-ok' : 'alert-err');
  el.textContent = msg;
}
function copyAccText(txt, label) {
  navigator.clipboard.writeText(txt).then(() => accMsg(label || 'Copied', true)).catch(() => accMsg('Copy failed', false));
}
function downloadMembershipCard() {
  const canvas = document.createElement('canvas');
  canvas.width = 1200; canvas.height = 760;
  const ctx = canvas.getContext('2d');
  if (!ctx) return accMsg('Card download is not available in this browser.', false);
  const bg = ctx.createLinearGradient(0, 0, 1200, 760);
  bg.addColorStop(0, '#14111f'); bg.addColorStop(0.55, '#0b0b12'); bg.addColorStop(1, '#270f20');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1200, 760);
  ctx.fillStyle = 'rgba(255,61,127,.18)'; ctx.beginPath(); ctx.arc(1060, 80, 300, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,61,127,.55)'; ctx.lineWidth = 3; ctx.strokeRect(24, 24, 1152, 712);
  ctx.fillStyle = '#fff'; ctx.font = '700 42px Inter, sans-serif'; ctx.fillText('Zuup', 62, 86);
  ctx.fillStyle = '#ff8ab3'; ctx.font = '600 19px JetBrains Mono, monospace'; ctx.fillText('MEMBERSHIP CARD', 64, 125);
  ctx.fillStyle = '#fff'; ctx.font = '800 54px Inter, sans-serif'; ctx.fillText(${JSON.stringify(displayName)}.slice(0, 24), 64, 300);
  ctx.fillStyle = '#a1a1aa'; ctx.font = '22px JetBrains Mono, monospace'; ctx.fillText(${JSON.stringify(shortMemberId)}, 66, 348);
  ctx.fillStyle = '#ff8ab3'; ctx.font = '600 22px Inter, sans-serif'; ctx.fillText(${JSON.stringify(staffTitle)}, 66, 410);
  ctx.fillStyle = '#a1a1aa'; ctx.font = '18px Inter, sans-serif'; ctx.fillText('Member since ' + ${JSON.stringify(memberSince)}, 66, 468);
  ctx.fillStyle = '#86efac'; ctx.fillText(${JSON.stringify(kyc ? 'Identity verified' : 'Active Zuup member')}, 66, 510);
  ctx.fillStyle = '#fff'; ctx.font = '700 26px JetBrains Mono, monospace'; ctx.fillText('people.zuup.dev', 66, 676);
  const link = document.createElement('a'); link.download = ${JSON.stringify(`zuup-${shortMemberId.toLowerCase()}.png`)}; link.href = canvas.toDataURL('image/png'); link.click();
  accMsg('Membership card downloaded.', true);
}
async function addToGoogleWallet() {
  const btn = [...document.querySelectorAll('.wallet-actions button')].find((b) => b.textContent.includes('Google Wallet'));
  if (btn && btn.disabled) return accMsg('Google Wallet is still being configured for this deployment.', false);
  if (btn) { btn.disabled = true; btn.textContent = 'Preparing…'; }
  try {
    const res = await fetch('/api/account/wallet/google', { credentials: 'same-origin', cache: 'no-store' });
    const data = await res.json();
    if (!res.ok || !data.url) throw new Error(data.error || 'Google Wallet could not be prepared');
    window.open(data.url, '_blank', 'noopener,noreferrer');
    accMsg('Google Wallet is ready. Finish saving it in the Google window.', true);
  } catch (e) { accMsg(e.message || 'Google Wallet could not be prepared.', false); }
  finally { if (btn) { btn.disabled = false; btn.textContent = 'Google Wallet'; } }
}
async function addToAppleWallet() {
  const res = await fetch('/api/account/wallet/apple', { credentials: 'same-origin', cache: 'no-store' });
  if (!res.ok) { const data = await res.json().catch(() => ({})); return accMsg(data.error || 'Apple Wallet is not configured yet.', false); }
  const blob = await res.blob(); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'zuup-membership.pkpass'; link.click(); URL.revokeObjectURL(link.href);
}
function switchAccSection(id) {
  document.querySelectorAll('.acc-panel').forEach((p) => p.classList.remove('active'));
  document.querySelectorAll('.acc-nav-btn').forEach((b) => b.classList.remove('active'));
  document.querySelectorAll('.acc-mob-tabs button').forEach((b) => b.className = 'btn btn-secondary');
  document.getElementById('sec-' + id)?.classList.add('active');
  document.getElementById('nav-btn-' + id)?.classList.add('active');
  const mob = document.getElementById('mob-btn-' + id);
  if (mob) mob.className = 'btn btn-primary';
  if (history.replaceState) history.replaceState(null, '', '#' + id);
}
(function initAccHash() {
  const h = (window.location.hash || '').replace('#', '');
  if (h && document.getElementById('sec-' + h)) switchAccSection(h);
})();

function toggleMemberRaiseFrame() {
  const wrap = document.getElementById('mem-raise-wrap');
  const frame = document.getElementById('mem-raise-frame');
  const btn = document.getElementById('mem-raise-toggle');
  if (!wrap || !frame) return;
  const open = wrap.style.display === 'none';
  wrap.style.display = open ? 'block' : 'none';
  frame.src = open ? 'https://zuup.raiseaticket.com/#/dashboard' : 'about:blank';
  if (btn) btn.textContent = open ? 'Hide Live Frame' : 'Try Live Frame';
}

function toggleIdCardSide() {
  const card = document.getElementById('zuup-id-card');
  const front = document.getElementById('id-card-front');
  const back = document.getElementById('id-card-back');
  const btn = document.getElementById('id-flip-btn');
  const showBack = back.style.display === 'none';
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const swap = () => {
    front.style.display = showBack ? 'none' : 'block';
    back.style.display = showBack ? 'block' : 'none';
    if (btn) btn.textContent = showBack ? 'Front' : 'Details';
  };
  if (card && !reduced) {
    card.classList.add('flipping');
    setTimeout(() => {
      swap();
      card.classList.remove('flipping');
    }, 120);
  } else {
    swap();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const card = document.getElementById('zuup-id-card');
  const canTilt = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (card && canTilt) {
    card.addEventListener('mousemove', (e) => {
      const r = card.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * 100;
      const py = ((e.clientY - r.top) / r.height) * 100;
      const rx = ((e.clientY - r.top) / r.height - 0.5) * -6;
      const ry = ((e.clientX - r.left) / r.width - 0.5) * 7;
      card.style.setProperty('--mx', px.toFixed(1) + '%');
      card.style.setProperty('--my', py.toFixed(1) + '%');
      card.style.transform = 'rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg)';
    });
    card.addEventListener('mouseleave', () => { card.style.transform = ''; });
  }
});

async function saveAllProfileDetails(e) {
  e.preventDefault();
  const btn = document.getElementById('det-save-btn');
  btn.disabled = true;
  btn.textContent = 'Saving...';
  try {
    const res = await fetch('/api/account/profile', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: document.getElementById('det-name').value.trim(),
        username: document.getElementById('det-user').value.trim(),
        phone: document.getElementById('det-phone').value.trim(),
        organization: document.getElementById('det-org').value.trim(),
        mailing_address: document.getElementById('det-addr').value.trim(),
        bio: document.getElementById('det-bio').value.trim(),
      }),
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || 'Could not save details');
    accMsg('Profile details saved! Reloading...', true);
    setTimeout(() => location.reload(), 650);
  } catch (err) {
    accMsg(err.message, false);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save Details';
  }
}

async function changePasswordInline(e) {
  e.preventDefault();
  const pw = document.getElementById('new-acc-pw').value;
  try {
    const res = await fetch('/api/account/password', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pw }),
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || 'Password update failed');
    document.getElementById('new-acc-pw').value = '';
    accMsg('Password updated cleanly.', true);
  } catch (err) {
    accMsg(err.message, false);
  }
}

async function submitUserTicket(e) {
  e.preventDefault();
  const btn = document.getElementById('tkt-btn');
  btn.disabled = true;
  btn.textContent = 'Submitting...';
  try {
    const res = await fetch('/api/account/tickets', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subject: document.getElementById('tkt-subj').value.trim(),
        category: document.getElementById('tkt-cat').value,
        priority: document.getElementById('tkt-pri').value,
        body: document.getElementById('tkt-body').value.trim(),
      }),
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || 'Failed to submit ticket');
    accMsg('Ticket ' + d.ticket.ticket_number + ' created!', true);
    setTimeout(() => location.reload(), 700);
  } catch (err) {
    accMsg(err.message, false);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Create Support Ticket';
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
  return renderShell({
    title: 'My Zuup Account & ID Card — Zuup Auth',
    body,
    showNav: true,
    showFooter: true,
    extraHead,
    activeNav: 'account',
    userBadge: {
      email: user.email,
      name: displayName,
      role: user.role || 'member',
      isStaff: Boolean(user.isStaff),
      photoUrl: photoUrl || null,
    },
  });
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
        <div style="padding:14px;border-radius:6px;border:1px solid ${currentStep === 1 ? 'var(--accent)' : 'var(--border)'};background:${currentStep === 1 ? 'rgba(255,61,127,0.1)' : '#111114'}">
          <div class="mono" style="font-size:11px;color:${currentStep > 1 ? 'var(--accent)' : 'var(--muted)'}">STEP 01 ${currentStep > 1 ? '· COMPLETE' : ''}</div>
          <div style="font-size:14px;font-weight:600;margin-top:2px">Create or connect Zuup account</div>
        </div>
        <div style="padding:14px;border-radius:6px;border:1px solid ${currentStep === 2 ? 'var(--accent)' : 'var(--border)'};background:${currentStep === 2 ? 'rgba(255,61,127,0.1)' : '#111114'}">
          <div class="mono" style="font-size:11px;color:${currentStep > 2 ? 'var(--accent)' : 'var(--muted)'}">STEP 02 ${currentStep > 2 ? '· COMPLETE' : ''}</div>
          <div style="font-size:14px;font-weight:600;margin-top:2px">Verify Aadhaar via MeriPehchaan</div>
        </div>
        <div style="padding:14px;border-radius:6px;border:1px solid ${currentStep === 3 ? 'var(--accent)' : 'var(--border)'};background:${currentStep === 3 ? 'rgba(255,61,127,0.1)' : '#111114'}">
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
  callbackUrl: string;
  alreadyPaid: boolean;
}): string {
  const { sessionId, orderId, amountPaise, currency, siteName, razorpayKeyId, callbackUrl, alreadyPaid } = options;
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
  const rzp = new Razorpay({
    key: ${JSON.stringify(razorpayKeyId)},
    amount: ${JSON.stringify(amountPaise)},
    currency: ${JSON.stringify(currency)},
    name: ${JSON.stringify(siteName)},
    order_id: ${JSON.stringify(orderId)},
    // Server-side fallback for UPI/app flows and browsers that do not return
    // reliably to the Checkout handler.
    callback_url: ${JSON.stringify(callbackUrl)},
    redirect: true,
    theme: { color: '#FF3D7F' },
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
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /><title>Staff Access Required | Zuup</title><link rel="icon" type="image/png" href="/favicon.png" /><style>${BASE_CSS}</style></head>
<body style="min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px">
  <div class="card" style="max-width:440px;width:100%;text-align:center">
    <div style="display:flex;justify-content:center;margin-bottom:16px"><span class="brand-mark">${ZUUP_LOGO_SVG}</span></div>
    <div class="badge badge-err" style="margin-bottom:14px">403 · Staff Role Required</div>
    <h1 style="margin:0 0 10px;font-size:20px">Control Plane Access Required</h1>
    <p style="margin:0 0 22px;font-size:13px;color:var(--muted)">Your current account holds a standard Member role. Ask an Owner or Admin to assign Support, Assistant, Developer, or Admin access.</p>
    <div style="display:grid;gap:10px">
      <a href="https://auth.zuup.dev/account" class="btn btn-primary btn-block">Open My Zuup Account</a>
      <a href="https://auth.zuup.dev/api/logout?redirect_to=${loginRedirect}" class="btn btn-secondary btn-block">Switch Account</a>
    </div>
  </div>
</body>
</html>`;
}
