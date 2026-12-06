import crypto from 'node:crypto';

const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function fromBase64Url(input: string): Buffer {
  let normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  while (normalized.length % 4 !== 0) {
    normalized += '=';
  }
  return Buffer.from(normalized, 'base64');
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

/**
 * Matches DeviceIdentity.DeriveDeviceId in host-windows & mobile-client bit-for-bit:
 * SHA-256 of 32-byte Ed25519 public key -> first 40 bits encoded as 8 Crockford Base32 chars.
 */
export function deriveDeviceId(ed25519PublicKey: Uint8Array, prefix: string): string {
  if (ed25519PublicKey.length !== 32) {
    throw new Error('Ed25519 public key must be exactly 32 bytes.');
  }
  const digest = crypto.createHash('sha256').update(ed25519PublicKey).digest();
  let val = 0n;
  for (let i = 0; i < 5; i++) {
    val = (val << 8n) | BigInt(digest[i]);
  }
  const chars = new Array<string>(8);
  for (let i = 7; i >= 0; i--) {
    chars[i] = CROCKFORD_ALPHABET[Number(val & 0x1fn)];
    val >>= 5n;
  }
  return `${prefix}-${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`;
}

export function expectedPrefixForPlatform(platform: string): string {
  switch (platform) {
    case 'windows':
      return 'PC';
    case 'web':
      return 'WEB';
    default:
      return 'MOB';
  }
}

export function verifyEd25519Signature(
  ed25519PubB64Url: string,
  messageUtf8: string,
  signatureB64Url: string
): boolean {
  try {
    const pubRaw = fromBase64Url(ed25519PubB64Url);
    const sigRaw = fromBase64Url(signatureB64Url);
    if (pubRaw.length !== 32 || sigRaw.length !== 64) {
      return false;
    }
    const spkiDer = Buffer.concat([ED25519_SPKI_PREFIX, pubRaw]);
    const keyObj = crypto.createPublicKey({ key: spkiDer, format: 'der', type: 'spki' });
    return crypto.verify(null, Buffer.from(messageUtf8, 'utf8'), keyObj, sigRaw);
  } catch {
    return false;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${toBase64Url(salt)}$${toBase64Url(derived)}`;
}

export function verifyPassword(password: string, encodedHash: string): boolean {
  const parts = encodedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return false;
  }
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = fromBase64Url(parts[4]);
  const expected = fromBase64Url(parts[5]);
  if (!Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p) || expected.length === 0) {
    return false;
  }
  const actual = crypto.scryptSync(password, salt, expected.length, { N: n, r, p });
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

export interface JwtClaims {
  sub: string;
  role: string;
  jti: string;
  iat: number;
  exp: number;
}

export function signJwt(
  payload: { sub: string; role: string },
  secret: string,
  ttlSeconds = 900
): string {
  const now = Math.floor(Date.now() / 1000);
  const fullClaims: JwtClaims = {
    sub: payload.sub,
    role: payload.role,
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + ttlSeconds,
  };
  const headerB64u = toBase64Url(Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payloadB64u = toBase64Url(Buffer.from(JSON.stringify(fullClaims)));
  const signingInput = `${headerB64u}.${payloadB64u}`;
  const sig = crypto.createHmac('sha256', secret).update(signingInput).digest();
  return `${signingInput}.${toBase64Url(sig)}`;
}

export function verifyJwt(token: string, secret: string): JwtClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64u, payloadB64u, sigB64u] = parts;
  const signingInput = `${headerB64u}.${payloadB64u}`;
  const expectedSig = crypto.createHmac('sha256', secret).update(signingInput).digest();
  const actualSig = fromBase64Url(sigB64u);
  if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
    return null;
  }
  try {
    const claims = JSON.parse(fromBase64Url(payloadB64u).toString('utf8')) as JwtClaims;
    const now = Math.floor(Date.now() / 1000);
    if (!claims.sub || !claims.exp || now >= claims.exp) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}
