import { fromBase64Url, utf8Encode } from './baseCodecs';
import { deriveDeviceId, verifyEd25519 } from './identity';

export interface PairingUriData {
  hostId: string;
  hostName: string;
  hostEd25519Pub: Uint8Array;
  hostX25519Pub: Uint8Array;
  pairingSecretB64Url: string;
  manualCode: string;
  expiresUnix: number;
  signalingUrl: string;
}

export function parseAndVerifyPairingUri(rawUri: string): PairingUriData {
  let url: URL;
  try {
    url = new URL(rawUri.trim());
  } catch {
    throw new Error('Invalid pairing URI format.');
  }

  if (url.protocol !== 'anyremote:' || url.host !== 'pair') {
    throw new Error('Not an AnyRemote pairing URI.');
  }

  const q = url.searchParams;
  if (q.get('v') !== '1') {
    throw new Error(`Unsupported pairing URI version: ${q.get('v') ?? 'missing'}`);
  }

  const hostId = q.get('hid') ?? '';
  const hostName = q.get('hname') ?? 'Windows PC';
  const hpub = q.get('hpub') ?? '';
  const hxpub = q.get('hxpub') ?? '';
  const code = q.get('code') ?? '';
  const mcode = q.get('mcode') ?? '';
  const expStr = q.get('exp') ?? '';
  const ctrl = q.get('ctrl') ?? '';
  const sigStr = q.get('sig') ?? '';

  const expUnix = Number(expStr);
  if (!hostId || !hpub || !hxpub || !code || !Number.isFinite(expUnix) || !sigStr) {
    throw new Error('Pairing URI is missing required fields.');
  }

  const edPub = fromBase64Url(hpub);
  const xPub = fromBase64Url(hxpub);
  const sig = fromBase64Url(sigStr);

  const signedPayload = `v1|${hostId}|${hpub}|${hxpub}|${code}|${expUnix}|${ctrl}`;
  if (!verifyEd25519(edPub, utf8Encode(signedPayload), sig)) {
    throw new Error('Host Ed25519 signature verification failed on pairing URI.');
  }

  const derived = deriveDeviceId(edPub, 'PC');
  if (derived.toUpperCase() !== hostId.toUpperCase()) {
    throw new Error('Host Device ID does not match public key fingerprint.');
  }

  return {
    hostId,
    hostName,
    hostEd25519Pub: edPub,
    hostX25519Pub: xPub,
    pairingSecretB64Url: code,
    manualCode: mcode,
    expiresUnix: expUnix,
    signalingUrl: ctrl,
  };
}
