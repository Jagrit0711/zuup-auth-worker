import type { Env } from '../types';

export async function sendLoginAlert(
  env: Env,
  input: { email: string; name: string; ip: string; country: string; userAgent: string; suspicious: boolean },
): Promise<boolean> {
  if (!env.RESEND_API_KEY || !input.email) return false;
  const device = input.userAgent.slice(0, 180) || 'Unknown browser';
  const subject = input.suspicious ? 'Zuup security check: new sign-in detected' : 'New sign-in to your Zuup account';
  const text = [
    `Hi ${input.name || 'there'},`,
    '',
    input.suspicious
      ? 'We paused this sign-in until you confirm the one-time code sent to your email.'
      : 'Your Zuup account was signed in successfully.',
    '',
    `Time (UTC): ${new Date().toISOString()}`,
    `IP address: ${input.ip || 'Unavailable'}`,
    `Country: ${input.country || 'Unavailable'}`,
    `Device: ${device}`,
    '',
    'If this was not you, change your password and review Security & Sessions in your Zuup account.',
    '',
    'Zuup Security',
  ].join('\n');
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.RESEND_API_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: env.AUTH_ALERT_FROM || 'Zuup Security <security@zuup.dev>',
        to: [input.email],
        subject,
        text,
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
