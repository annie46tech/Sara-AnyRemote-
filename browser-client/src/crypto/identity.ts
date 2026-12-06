import { ed25519, x25519 } from '@noble/curves/ed25519';
import { sha256 } from '@noble/hashes/sha256';
import { concatBytes, fromBase64Url, toBase64Url, utf8Encode } from './baseCodecs';

const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const DB_NAME = 'sara-browser-keystore';
const STORE_NAME = 'identities';
const IDENTITY_KEY = 'web-identity-v1';

export interface BrowserDeviceIdentity {
  deviceId: string;
  ed25519PrivateKey: Uint8Array;
  ed25519PublicKey: Uint8Array;
  x25519PrivateKey: Uint8Array;
  x25519PublicKey: Uint8Array;
  ed25519PubB64Url: string;
  x25519PubB64Url: string;
}

/**
 * Deterministic Crockford Base32 Device ID derivation matching Windows C# and Android Dart.
 */
export function deriveDeviceId(ed25519PublicKey: Uint8Array, prefix = 'WEB'): string {
  if (ed25519PublicKey.length !== 32) {
    throw new Error('Ed25519 public key must be 32 bytes.');
  }
  const digest = sha256(ed25519PublicKey);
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

export function generateBrowserIdentity(prefix = 'WEB'): BrowserDeviceIdentity {
  const edPriv = ed25519.utils.randomPrivateKey();
  const edPub = ed25519.getPublicKey(edPriv);
  const xPriv = x25519.utils.randomPrivateKey();
  const xPub = x25519.getPublicKey(xPriv);

  return {
    deviceId: deriveDeviceId(edPub, prefix),
    ed25519PrivateKey: edPriv,
    ed25519PublicKey: edPub,
    x25519PrivateKey: xPriv,
    x25519PublicKey: xPub,
    ed25519PubB64Url: toBase64Url(edPub),
    x25519PubB64Url: toBase64Url(xPub),
  };
}

export function signUtf8Base64Url(identity: BrowserDeviceIdentity, message: string): string {
  const sig = ed25519.sign(utf8Encode(message), identity.ed25519PrivateKey);
  return toBase64Url(sig);
}

export function verifyEd25519(
  ed25519PublicKey: Uint8Array,
  message: Uint8Array,
  signature: Uint8Array
): boolean {
  if (ed25519PublicKey.length !== 32 || signature.length !== 64) return false;
  try {
    return ed25519.verify(signature, message, ed25519PublicKey);
  } catch {
    return false;
  }
}

/**
 * Matches PairingManager.ComputeShortAuthString in Windows C# Host bit-for-bit.
 */
export function computeShortAuthString(
  hostEd25519Pub: Uint8Array,
  clientEd25519Pub: Uint8Array,
  pairSecretUtf8: Uint8Array
): string {
  const digest = sha256(
    concatBytes(utf8Encode('anyremote-sas-v1'), hostEd25519Pub, clientEd25519Pub, pairSecretUtf8)
  );
  const code =
    ((digest[0] << 24) | (digest[1] << 16) | (digest[2] << 8) | digest[3]) >>> 0;
  return String(code % 1_000_000).padStart(6, '0');
}

interface StoredIdentityPayload {
  edPriv: string;
  edPub: string;
  xPriv: string;
  xPub: string;
}

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open keystore DB'));
  });
}

/**
 * Loads or generates the browser cryptographic identity inside IndexedDB.
 * Explicitly avoids localStorage so credentials never leak to sync scripts or JSON dumps.
 */
export async function loadOrCreateBrowserIdentity(): Promise<BrowserDeviceIdentity> {
  try {
    const db = await openKeyDb();
    const existing = await new Promise<StoredIdentityPayload | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(IDENTITY_KEY);
      req.onsuccess = () => resolve(req.result as StoredIdentityPayload | undefined);
      req.onerror = () => reject(req.error);
    });

    if (existing?.edPriv && existing.edPub && existing.xPriv && existing.xPub) {
      const edPriv = fromBase64Url(existing.edPriv);
      const edPub = fromBase64Url(existing.edPub);
      const xPriv = fromBase64Url(existing.xPriv);
      const xPub = fromBase64Url(existing.xPub);
      return {
        deviceId: deriveDeviceId(edPub, 'WEB'),
        ed25519PrivateKey: edPriv,
        ed25519PublicKey: edPub,
        x25519PrivateKey: xPriv,
        x25519PublicKey: xPub,
        ed25519PubB64Url: toBase64Url(edPub),
        x25519PubB64Url: toBase64Url(xPub),
      };
    }

    const fresh = generateBrowserIdentity('WEB');
    const serialized: StoredIdentityPayload = {
      edPriv: toBase64Url(fresh.ed25519PrivateKey),
      edPub: fresh.ed25519PubB64Url,
      xPriv: toBase64Url(fresh.x25519PrivateKey),
      xPub: fresh.x25519PubB64Url,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).put(serialized, IDENTITY_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });

    return fresh;
  } catch {
    return generateBrowserIdentity('WEB');
  }
}

export async function clearBrowserIdentityStore(): Promise<void> {
  try {
    const db = await openKeyDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).delete(IDENTITY_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // ignore in environments without IndexedDB
  }
}
