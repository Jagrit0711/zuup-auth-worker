import { importPKCS8, SignJWT } from 'jose';
import type { Env } from '../types';

export interface WalletMember {
  memberId: string;
  name: string;
  role: string;
  status: string;
  memberSince: string;
  profileUrl: string;
  photoUrl?: string;
}

export function googleWalletConfigured(env: Env): boolean {
  return Boolean(env.GOOGLE_WALLET_ISSUER_ID && env.GOOGLE_WALLET_SA_EMAIL && env.GOOGLE_WALLET_PRIVATE_KEY);
}

export function appleWalletConfigured(env: Env): boolean {
  return Boolean(
    env.APPLE_PASS_TYPE_ID &&
      env.APPLE_TEAM_ID &&
      env.APPLE_SIGNING_CERTIFICATE &&
      env.APPLE_SIGNING_KEY &&
      env.APPLE_WWDR_CERTIFICATE,
  );
}

async function googleAccessToken(env: Env): Promise<string> {
  if (!googleWalletConfigured(env)) throw new Error('Google Wallet is not configured');
  const now = Math.floor(Date.now() / 1000);
  const key = await importPKCS8(String(env.GOOGLE_WALLET_PRIVATE_KEY).replace(/\\n/g, '\n'), 'RS256');
  const assertion = await new SignJWT({
    scope: 'https://www.googleapis.com/auth/wallet_object.issuer',
  })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(String(env.GOOGLE_WALLET_SA_EMAIL))
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt(now)
    .setExpirationTime(now + 900)
    .sign(key);
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const data = (await response.json()) as { access_token?: string; error_description?: string; error?: string };
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Google Wallet authentication failed');
  }
  return data.access_token;
}

async function ensureGoogleClass(env: Env, token: string, classId: string): Promise<void> {
  const response = await fetch('https://walletobjects.googleapis.com/walletobjects/v1/genericClass', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      id: classId,
      multipleDevicesAndHoldersAllowedStatus: 'MULTIPLE_HOLDERS',
      hexBackgroundColor: '#0b0b12',
      cardTitle: { defaultValue: { language: 'en-US', value: 'Zuup' } },
      logo: {
        sourceUri: { uri: 'https://auth.zuup.dev/zuupw.png' },
        contentDescription: { defaultValue: { language: 'en-US', value: 'Zuup' } },
      },
    }),
  });
  if (![200, 201, 409].includes(response.status)) {
    throw new Error(`Google Wallet class setup failed (${response.status})`);
  }
}

export async function createGoogleWalletSaveUrl(env: Env, member: WalletMember): Promise<string> {
  if (!googleWalletConfigured(env)) throw new Error('Google Wallet is not configured');
  const issuerId = String(env.GOOGLE_WALLET_ISSUER_ID);
  const classId = `${issuerId}.zuup_member_v1`;
  const objectId = `${issuerId}.zuup_${member.memberId.toLowerCase().replace(/[^a-z0-9_-]/g, '')}`;
  const token = await googleAccessToken(env);
  await ensureGoogleClass(env, token, classId);

  const genericObject = {
    id: objectId,
    classId,
    genericType: 'GENERIC_TYPE_UNSPECIFIED',
    state: 'ACTIVE',
    hexBackgroundColor: '#0b0b12',
    cardTitle: { defaultValue: { language: 'en-US', value: 'Zuup Membership' } },
    header: { defaultValue: { language: 'en-US', value: member.name.slice(0, 120) } },
    subheader: { defaultValue: { language: 'en-US', value: member.role.slice(0, 60) } },
    logo: {
      sourceUri: { uri: 'https://auth.zuup.dev/zuupw.png' },
      contentDescription: { defaultValue: { language: 'en-US', value: 'Zuup' } },
    },
    textModulesData: [
      { id: 'member_id', header: 'MEMBER ID', body: member.memberId },
      { id: 'status', header: 'STATUS', body: member.status },
      { id: 'member_since', header: 'MEMBER SINCE', body: member.memberSince },
    ],
    linksModuleData: {
      uris: [{ id: 'profile', uri: member.profileUrl, description: 'View Zuup profile' }],
    },
    barcode: { type: 'QR_CODE', value: member.profileUrl, alternateText: member.memberId },
  };

  const key = await importPKCS8(String(env.GOOGLE_WALLET_PRIVATE_KEY).replace(/\\n/g, '\n'), 'RS256');
  const jwt = await new SignJWT({
    iss: String(env.GOOGLE_WALLET_SA_EMAIL),
    aud: 'google',
    typ: 'savetowallet',
    payload: { genericObjects: [genericObject] },
  })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(key);
  return `https://pay.google.com/gp/v/save/${jwt}`;
}

export async function createAppleWalletPass(_env: Env, _member: WalletMember): Promise<Uint8Array> {
  // Apple passes require a signed manifest and a PKCS#7 detached signature.
  // Keep this endpoint explicit until the certificate material is configured;
  // never return a misleading HTML file with a .pkpass extension.
  throw new Error('Apple Wallet signing is not configured for this Zuup deployment');
}
