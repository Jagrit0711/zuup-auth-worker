import { constantTimeEqual } from './security';

export function b64uEncode(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function b64uDecode(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

interface CborCursor {
  bytes: Uint8Array;
  offset: number;
}

function readUint(cur: CborCursor, add: number): number {
  if (add < 24) return add;
  const view = new DataView(cur.bytes.buffer, cur.bytes.byteOffset, cur.bytes.byteLength);
  if (add === 24) {
    const val = cur.bytes[cur.offset];
    cur.offset += 1;
    return val;
  }
  if (add === 25) {
    const val = view.getUint16(cur.offset, false);
    cur.offset += 2;
    return val;
  }
  if (add === 26) {
    const val = view.getUint32(cur.offset, false);
    cur.offset += 4;
    return val;
  }
  if (add === 27) {
    const hi = view.getUint32(cur.offset, false);
    const lo = view.getUint32(cur.offset + 4, false);
    cur.offset += 8;
    return hi * 2 ** 32 + lo;
  }
  throw new Error(`Unsupported CBOR length info: ${add}`);
}

export function decodeCborValue(cur: CborCursor): unknown {
  if (cur.offset >= cur.bytes.length) throw new Error('Unexpected end of CBOR input');
  const initial = cur.bytes[cur.offset];
  cur.offset += 1;
  const major = initial >> 5;
  const add = initial & 0x1f;

  if (major === 0) return readUint(cur, add);
  if (major === 1) return -1 - readUint(cur, add);
  if (major === 2) {
    const len = readUint(cur, add);
    const slice = cur.bytes.slice(cur.offset, cur.offset + len);
    cur.offset += len;
    return slice;
  }
  if (major === 3) {
    const len = readUint(cur, add);
    const slice = cur.bytes.slice(cur.offset, cur.offset + len);
    cur.offset += len;
    return new TextDecoder().decode(slice);
  }
  if (major === 4) {
    const len = readUint(cur, add);
    const arr: unknown[] = [];
    for (let i = 0; i < len; i += 1) arr.push(decodeCborValue(cur));
    return arr;
  }
  if (major === 5) {
    const len = readUint(cur, add);
    const map = new Map<unknown, unknown>();
    for (let i = 0; i < len; i += 1) {
      const k = decodeCborValue(cur);
      const v = decodeCborValue(cur);
      map.set(k, v);
    }
    return map;
  }
  if (major === 6) {
    readUint(cur, add);
    return decodeCborValue(cur);
  }
  if (major === 7) {
    if (add === 20) return false;
    if (add === 21) return true;
    if (add === 22) return null;
    if (add === 23) return undefined;
    throw new Error(`Unsupported CBOR simple value: ${add}`);
  }
  throw new Error(`Unsupported CBOR major type: ${major}`);
}

export function decodeCbor(bytes: Uint8Array): unknown {
  return decodeCborValue({ bytes, offset: 0 });
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

function encodeDerLength(len: number): Uint8Array {
  if (len < 0x80) return new Uint8Array([len]);
  if (len < 0x100) return new Uint8Array([0x81, len]);
  return new Uint8Array([0x82, (len >> 8) & 0xff, len & 0xff]);
}

function wrapDerTag(tag: number, content: Uint8Array): Uint8Array {
  return concatBytes(new Uint8Array([tag]), encodeDerLength(content.length), content);
}

function encodeDerUnsignedInteger(raw: Uint8Array): Uint8Array {
  let i = 0;
  while (i < raw.length - 1 && raw[i] === 0) i += 1;
  const trimmed = raw.slice(i);
  const needsZero = trimmed.length === 0 || (trimmed[0] & 0x80) !== 0;
  return wrapDerTag(0x02, needsZero ? concatBytes(new Uint8Array([0]), trimmed) : trimmed);
}

export function coseKeyToSpki(coseMap: Map<unknown, unknown>): {
  spkiB64: string;
  alg: number;
} {
  const kty = Number(coseMap.get(1));
  const alg = Number(coseMap.get(3));

  if (kty === 2) {
    // EC2 P-256 (ES256, alg -7)
    const crv = Number(coseMap.get(-1));
    const x = coseMap.get(-2);
    const y = coseMap.get(-3);
    if (crv !== 1 || !(x instanceof Uint8Array) || !(y instanceof Uint8Array) || x.length !== 32 || y.length !== 32) {
      throw new Error('Only P-256 EC2 passkey coordinates are supported');
    }
    const p256SpkiPrefix = new Uint8Array([
      0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01,
      0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00, 0x04,
    ]);
    return {
      spkiB64: b64uEncode(concatBytes(p256SpkiPrefix, x, y)),
      alg: Number.isFinite(alg) ? alg : -7,
    };
  }

  if (kty === 3) {
    // RSA RS256 (alg -257)
    const n = coseMap.get(-1);
    const e = coseMap.get(-2);
    if (!(n instanceof Uint8Array) || !(e instanceof Uint8Array)) {
      throw new Error('Invalid RSA COSE key parameters');
    }
    const rsaSeq = wrapDerTag(0x30, concatBytes(encodeDerUnsignedInteger(n), encodeDerUnsignedInteger(e)));
    const bitString = wrapDerTag(0x03, concatBytes(new Uint8Array([0x00]), rsaSeq));
    const rsaAlgId = new Uint8Array([
      0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00,
    ]);
    const spki = wrapDerTag(0x30, concatBytes(rsaAlgId, bitString));
    return {
      spkiB64: b64uEncode(spki),
      alg: Number.isFinite(alg) ? alg : -257,
    };
  }

  throw new Error(`Unsupported COSE key type: ${kty}`);
}

export async function verifyClientData(
  clientDataJsonB64: string,
  expectedChallenge: string,
  expectedType: 'webauthn.create' | 'webauthn.get',
  expectedRpId: string,
): Promise<Uint8Array> {
  const rawBytes = b64uDecode(clientDataJsonB64);
  const parsed = JSON.parse(new TextDecoder().decode(rawBytes)) as {
    type?: string;
    challenge?: string;
    origin?: string;
  };
  if (parsed.type !== expectedType) {
    throw new Error(`Unexpected WebAuthn ceremony type: ${parsed.type}`);
  }
  if (!parsed.challenge || !constantTimeEqual(parsed.challenge, expectedChallenge)) {
    throw new Error('WebAuthn challenge mismatch');
  }
  if (!parsed.origin) throw new Error('Missing WebAuthn origin');
  const originHost = new URL(parsed.origin).hostname.toLowerCase();
  if (originHost !== expectedRpId.toLowerCase() && !originHost.endsWith(`.${expectedRpId.toLowerCase()}`)) {
    throw new Error(`WebAuthn origin ${originHost} does not match ${expectedRpId}`);
  }
  return rawBytes;
}

export async function parseRegistrationAttestation(input: {
  attestationObjectB64: string;
  clientDataJsonB64: string;
  expectedChallenge: string;
  rpId: string;
}): Promise<{
  credentialId: string;
  publicKeySpkiB64: string;
  alg: number;
  counter: number;
}> {
  await verifyClientData(input.clientDataJsonB64, input.expectedChallenge, 'webauthn.create', input.rpId);
  const attObj = decodeCbor(b64uDecode(input.attestationObjectB64));
  if (!(attObj instanceof Map)) throw new Error('Malformed attestationObject');

  const authData = attObj.get('authData');
  if (!(authData instanceof Uint8Array) || authData.length < 55) {
    throw new Error('Malformed WebAuthn authData');
  }

  const rpIdHash = authData.slice(0, 32);
  const expectedHash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input.rpId)));
  if (!constantTimeEqual(b64uEncode(rpIdHash), b64uEncode(expectedHash))) {
    throw new Error('RP ID hash mismatch in passkey attestation');
  }

  const flags = authData[32];
  const hasAttestedCred = (flags & 0x40) !== 0;
  const userPresent = (flags & 0x01) !== 0;
  if (!userPresent || !hasAttestedCred) {
    throw new Error('Passkey registration did not include user presence or attested credential data');
  }

  const view = new DataView(authData.buffer, authData.byteOffset, authData.byteLength);
  const counter = view.getUint32(33, false);
  const credLen = view.getUint16(53, false);
  const credStart = 55;
  const credEnd = credStart + credLen;
  if (credEnd >= authData.length) throw new Error('Truncated credential ID in authData');

  const credentialId = b64uEncode(authData.slice(credStart, credEnd));
  const coseRaw = authData.slice(credEnd);
  const coseDecoded = decodeCbor(coseRaw);
  if (!(coseDecoded instanceof Map)) throw new Error('Malformed COSE public key');

  const { spkiB64, alg } = coseKeyToSpki(coseDecoded);
  return { credentialId, publicKeySpkiB64: spkiB64, alg, counter };
}

function derEcdsaToP1363(der: Uint8Array): Uint8Array {
  if (der.length === 64) return der;
  if (der[0] !== 0x30) throw new Error('Malformed DER ECDSA signature');
  let pos = 2;
  if (der[1] & 0x80) pos = 2 + (der[1] & 0x7f);

  if (der[pos] !== 0x02) throw new Error('Invalid ECDSA r integer tag');
  const rLen = der[pos + 1];
  const rBytes = der.slice(pos + 2, pos + 2 + rLen);
  pos = pos + 2 + rLen;

  if (der[pos] !== 0x02) throw new Error('Invalid ECDSA s integer tag');
  const sLen = der[pos + 1];
  const sBytes = der.slice(pos + 2, pos + 2 + sLen);

  const out = new Uint8Array(64);
  const rTrim = rBytes.length > 32 ? rBytes.slice(rBytes.length - 32) : rBytes;
  const sTrim = sBytes.length > 32 ? sBytes.slice(sBytes.length - 32) : sBytes;
  out.set(rTrim, 32 - rTrim.length);
  out.set(sTrim, 64 - sTrim.length);
  return out;
}

export async function verifyPasskeyAssertion(input: {
  authenticatorDataB64: string;
  clientDataJsonB64: string;
  signatureB64: string;
  publicKeySpkiB64: string;
  alg: number;
  expectedChallenge: string;
  rpId: string;
  previousCounter: number;
}): Promise<{ verified: boolean; nextCounter: number }> {
  const clientDataBytes = await verifyClientData(
    input.clientDataJsonB64,
    input.expectedChallenge,
    'webauthn.get',
    input.rpId,
  );
  const authData = b64uDecode(input.authenticatorDataB64);
  if (authData.length < 37) throw new Error('Malformed authenticatorData');

  const rpIdHash = authData.slice(0, 32);
  const expectedHash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input.rpId)));
  if (!constantTimeEqual(b64uEncode(rpIdHash), b64uEncode(expectedHash))) {
    throw new Error('RP ID hash mismatch during passkey login');
  }

  const flags = authData[32];
  if ((flags & 0x01) === 0) throw new Error('Passkey user presence check failed');

  const view = new DataView(authData.buffer, authData.byteOffset, authData.byteLength);
  const counter = view.getUint32(33, false);
  if (input.previousCounter > 0 && counter > 0 && counter <= input.previousCounter) {
    throw new Error('Passkey counter replay detected');
  }

  const clientDataHash = new Uint8Array(await crypto.subtle.digest('SHA-256', toArrayBuffer(clientDataBytes)));
  const signedPayload = concatBytes(authData, clientDataHash);
  const spkiBytes = b64uDecode(input.publicKeySpkiB64);
  const rawSig = b64uDecode(input.signatureB64);

  if (input.alg === -257) {
    const key = await crypto.subtle.importKey(
      'spki',
      toArrayBuffer(spkiBytes),
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const verified = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      toArrayBuffer(rawSig),
      toArrayBuffer(signedPayload),
    );
    return { verified, nextCounter: counter };
  }

  const key = await crypto.subtle.importKey(
    'spki',
    toArrayBuffer(spkiBytes),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify'],
  );
  const p1363Sig = derEcdsaToP1363(rawSig);
  const verified = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    toArrayBuffer(p1363Sig),
    toArrayBuffer(signedPayload),
  );
  return { verified, nextCounter: counter };
}
