import { x25519 } from '@noble/curves/ed25519';
import { chacha20poly1305 } from '@noble/ciphers/chacha';
import { extract, expand } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha256';
import { concatBytes, utf8Encode } from './baseCodecs';

const VERSION_PREFIX = utf8Encode('HPKE-v1');
const KEM_SUITE_ID = new Uint8Array([0x4b, 0x45, 0x4d, 0x00, 0x20]); // KEM || 0x0020
const HPKE_SUITE_ID = new Uint8Array([0x48, 0x50, 0x4b, 0x45, 0x00, 0x20, 0x00, 0x01, 0x00, 0x03]);
export const DEFAULT_HPKE_SIGNALING_INFO = utf8Encode('anyremote-signaling-v1');

function i2osp2(len: number): Uint8Array {
  return new Uint8Array([(len >> 8) & 0xff, len & 0xff]);
}

function labeledExtract(
  salt: Uint8Array,
  suiteId: Uint8Array,
  label: string,
  ikm: Uint8Array
): Uint8Array {
  return extract(sha256, concatBytes(VERSION_PREFIX, suiteId, utf8Encode(label), ikm), salt);
}

function labeledExpand(
  prk: Uint8Array,
  suiteId: Uint8Array,
  label: string,
  info: Uint8Array,
  length: number
): Uint8Array {
  return expand(
    sha256,
    prk,
    concatBytes(i2osp2(length), VERSION_PREFIX, suiteId, utf8Encode(label), info),
    length
  );
}

/**
 * Deterministic RFC 9180 Appendix A.2 DHKEM(X25519, HKDF-SHA256) shared secret derivation.
 */
export function deriveKemSharedSecret(
  senderEphemeralPrivateKey: Uint8Array,
  senderEphemeralPublicKey: Uint8Array,
  recipientPublicKey: Uint8Array
): Uint8Array {
  const dh = x25519.getSharedSecret(senderEphemeralPrivateKey, recipientPublicKey);
  const kemContext = concatBytes(senderEphemeralPublicKey, recipientPublicKey);
  const eaePrk = labeledExtract(new Uint8Array(0), KEM_SUITE_ID, 'eae_prk', dh);
  return labeledExpand(eaePrk, KEM_SUITE_ID, 'shared_secret', kemContext, 32);
}

function deriveKeyAndNonce(
  sharedSecret: Uint8Array,
  info: Uint8Array = new Uint8Array(0)
): { key: Uint8Array; baseNonce: Uint8Array } {
  const pskIdHash = labeledExtract(new Uint8Array(0), HPKE_SUITE_ID, 'psk_id_hash', new Uint8Array(0));
  const infoHash = labeledExtract(new Uint8Array(0), HPKE_SUITE_ID, 'info_hash', info);
  const ksContext = concatBytes(new Uint8Array([0x00]), pskIdHash, infoHash);

  const secret = labeledExtract(sharedSecret, HPKE_SUITE_ID, 'secret', new Uint8Array(0));
  const key = labeledExpand(secret, HPKE_SUITE_ID, 'key', ksContext, 32);
  const baseNonce = labeledExpand(secret, HPKE_SUITE_ID, 'base_nonce', ksContext, 12);
  return { key, baseNonce };
}

/**
 * Seals plaintext under peer's X25519 public key using RFC 9180 HPKE Base Mode (ChaCha20-Poly1305).
 * Output format: [32-byte enc][ciphertext + 16-byte Poly1305 tag].
 */
export function sealHpkeBase(
  recipientPublicKey: Uint8Array,
  plaintext: Uint8Array,
  aad: Uint8Array = new Uint8Array(0),
  info: Uint8Array = DEFAULT_HPKE_SIGNALING_INFO
): Uint8Array {
  if (recipientPublicKey.length !== 32) {
    throw new Error('Recipient X25519 public key must be 32 bytes.');
  }
  const ephPriv = x25519.utils.randomPrivateKey();
  const enc = x25519.getPublicKey(ephPriv);
  const sharedSecret = deriveKemSharedSecret(ephPriv, enc, recipientPublicKey);
  const { key, baseNonce } = deriveKeyAndNonce(sharedSecret, info);
  const sealed = chacha20poly1305(key, baseNonce, aad).encrypt(plaintext);
  return concatBytes(enc, sealed);
}

/**
 * Opens an HPKE-sealed envelope produced by Windows Host (`HpkeEnvelope.SealBase`).
 */
export function openHpkeBase(
  recipientPrivateKey: Uint8Array,
  recipientPublicKey: Uint8Array,
  envelope: Uint8Array,
  aad: Uint8Array = new Uint8Array(0),
  info: Uint8Array = DEFAULT_HPKE_SIGNALING_INFO
): Uint8Array {
  if (envelope.length < 32 + 16) {
    throw new Error('Malformed HPKE envelope.');
  }
  const enc = envelope.subarray(0, 32);
  const ciphertext = envelope.subarray(32);

  const dh = x25519.getSharedSecret(recipientPrivateKey, enc);
  const kemContext = concatBytes(enc, recipientPublicKey);
  const eaePrk = labeledExtract(new Uint8Array(0), KEM_SUITE_ID, 'eae_prk', dh);
  const sharedSecret = labeledExpand(eaePrk, KEM_SUITE_ID, 'shared_secret', kemContext, 32);
  const { key, baseNonce } = deriveKeyAndNonce(sharedSecret, info);
  return chacha20poly1305(key, baseNonce, aad).decrypt(ciphertext);
}
