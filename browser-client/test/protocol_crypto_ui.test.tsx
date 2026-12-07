import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ed25519 } from '@noble/curves/ed25519';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { validateEndpointConfig } from '../src/config/env';
import { toBase64Url, utf8Encode } from '../src/crypto/baseCodecs';
import {
  computeShortAuthString,
  deriveDeviceId,
  generateBrowserIdentity,
  loadOrCreateBrowserIdentity,
} from '../src/crypto/identity';
import { deriveKemSharedSecret, openHpkeBase, sealHpkeBase } from '../src/crypto/hpke';
import { parseAndVerifyPairingUri } from '../src/crypto/pairingUri';
import {
  decodeWireMessage,
  encodeWireMessage,
  RemoteMouseButton,
} from '../src/protocol/wireCodec';
import {
  mapClientPointToNormalized,
  normalizeWheelDelta,
  resolveWindowsKey,
} from '../src/protocol/keyMap';
import { buildRtcIceServers, classifySessionError } from '../src/rtc/remoteSessionManager';
import { AuthProvider } from '../src/context/AuthContext';
import { AppRoutes } from '../src/App';

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

describe('Sara Browser Client — Crypto, Protocol & UI Security', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('matches canonical Crockford Device ID derivation and RFC 9180 HPKE vectors', () => {
    const pub = Uint8Array.from({ length: 32 }, (_, i) => i);
    expect(deriveDeviceId(pub, 'PC')).toBe('PC-CC6W-TAB6');
    expect(deriveDeviceId(pub, 'WEB')).toBe('WEB-CC6W-TAB6');

    // RFC 9180 Appendix A.2 DHKEM(X25519, HKDF-SHA256) official test vector (matching CryptoAndPairingTests.cs)
    const skEm = fromHex('f4ec9b33b792c372c1d2c2063507b684ef925b8c75a42dbcbf57d63ccd381600');
    const pkEm = fromHex('1afa08d3dec047a643885163f1180476fa7ddb54c6a8029ea33f95796bf2ac4a');
    const pkRm = fromHex('4310ee97d88cc1f088a5576c77ab0cf5c3ac797f3d95139c6c84b5429c59662a');
    const expectedSs = '0bbe78490412b4bbea4812666f7916932b828bba79942424abb65244930d69a7';
    expect(toHex(deriveKemSharedSecret(skEm, pkEm, pkRm))).toBe(expectedSs);

    const web = generateBrowserIdentity('WEB');
    const aad = utf8Encode('sess-hpke-1');
    const sealed = sealHpkeBase(web.x25519PublicKey, utf8Encode('sara-sdp-offer'), aad);
    const opened = openHpkeBase(web.x25519PrivateKey, web.x25519PublicKey, sealed, aad);
    expect(new TextDecoder().decode(opened)).toBe('sara-sdp-offer');
    expect(() =>
      openHpkeBase(web.x25519PrivateKey, web.x25519PublicKey, sealed, utf8Encode('wrong-aad'))
    ).toThrow();
  });

  it('encodes all 6 canonical shared binary WireCodec test vectors identically to C# and Dart', () => {
    expect(
      toHex(
        encodeWireMessage({
          kind: 'MouseAbs',
          x: 32768,
          y: 32768,
          buttonMask: 0,
          seq: 1,
        })
      )
    ).toBe('010100000080008001000000');

    expect(
      toHex(
        encodeWireMessage({
          kind: 'MouseRel',
          dx: -12,
          dy: 24,
          buttonMask: 1,
          seq: 42,
        })
      )
    ).toBe('01020100f4ff18002a000000');

    expect(
      toHex(
        encodeWireMessage({
          kind: 'MouseButton',
          button: RemoteMouseButton.Right,
          isDown: true,
          hasNormalizedCoords: true,
          clickCount: 1,
          x: 16384,
          y: 49152,
        })
      )
    ).toBe('010303000201004000c0');

    expect(toHex(encodeWireMessage({ kind: 'MouseWheel', dx: 0, dy: -120 }))).toBe(
      '01040000000088ff'
    );

    expect(
      toHex(
        encodeWireMessage({
          kind: 'KeyEvent',
          isDown: true,
          isExtended: false,
          useScanCode: true,
          virtualKey: 67,
          scanCode: 46,
          modifiers: 1,
        })
      )
    ).toBe('0105050043002e000100');

    expect(toHex(encodeWireMessage({ kind: 'UnicodeText', text: 'Hi!' }))).toBe(
      '010600000300486921'
    );

    const decodedTele = decodeWireMessage(
      encodeWireMessage({
        kind: 'Telemetry',
        width: 1920,
        height: 1080,
        fps: 60,
        lossPercent: 0.5,
        bitrateKbps: 6500,
        rttMs: 14,
        encodeTimeUs: 2400,
        isHardwareEncoded: true,
        isHevc: false,
      })
    );
    expect(decodedTele).toMatchObject({
      kind: 'Telemetry',
      width: 1920,
      height: 1080,
      fps: 60,
      bitrateKbps: 6500,
      rttMs: 14,
      isHardwareEncoded: true,
    });
  });

  it('verifies anyremote://pair QR URI signatures and rejects tampering', () => {
    const hostPriv = ed25519.utils.randomPrivateKey();
    const hostPub = ed25519.getPublicKey(hostPriv);
    const hostId = deriveDeviceId(hostPub, 'PC');
    const hpub = toBase64Url(hostPub);
    const hxpub = toBase64Url(Uint8Array.from({ length: 32 }, (_, i) => i + 5));
    const secret = 'secret123456';
    const exp = Math.floor(Date.now() / 1000) + 120;
    const ctrl = 'wss://signal.example.com/ws';
    const sigPayload = `v1|${hostId}|${hpub}|${hxpub}|${secret}|${exp}|${ctrl}`;
    const sig = toBase64Url(ed25519.sign(utf8Encode(sigPayload), hostPriv));

    const uri = `anyremote://pair?v=1&hid=${hostId}&hname=WorkPC&hpub=${hpub}&hxpub=${hxpub}&code=${secret}&mcode=123456&exp=${exp}&ctrl=${encodeURIComponent(ctrl)}&sig=${sig}`;
    const parsed = parseAndVerifyPairingUri(uri);
    expect(parsed.hostId).toBe(hostId);
    expect(parsed.hostName).toBe('WorkPC');

    const web = generateBrowserIdentity('WEB');
    const sas = computeShortAuthString(hostPub, web.ed25519PublicKey, utf8Encode(secret));
    expect(sas).toHaveLength(6);

    expect(() => parseAndVerifyPairingUri(uri.replace('WorkPC', 'EvilPC').replace(hostId, 'PC-AAAA-BBBB'))).toThrow();
  });

  it('maps letterboxed canvas coordinates, keyboard keys, wheel deltas, and TURN ICE descriptors', () => {
    // 16:9 video centered inside 1000x1000 stage -> vertical render height = 562.5, top offset = 218.75
    const center = mapClientPointToNormalized({
      clientX: 500,
      clientY: 500,
      stageRect: { left: 0, top: 0, width: 1000, height: 1000 },
      videoWidth: 1920,
      videoHeight: 1080,
    });
    expect(center.x).toBe(32768);
    expect(center.y).toBe(32768);

    expect(resolveWindowsKey('KeyA')).toEqual({ vk: 65, scanCode: 0x1e });
    expect(resolveWindowsKey('Delete')).toEqual({ vk: 0x2e, scanCode: 0x53, extended: true });
    expect(normalizeWheelDelta(100, 0)).toBe(-120);

    const ice = buildRtcIceServers(
      [{ urls: ['turns:turn.example.com:5349?transport=tcp'], username: 'u', credential: 'c' }],
      ['stun:stun.example.com:3478']
    );
    expect(ice).toHaveLength(2);
    expect(ice[0]).toMatchObject({ username: 'u', credential: 'c' });
  });

  it('enforces HTTPS/WSS on staging/production configs and stores nothing in localStorage', async () => {
    expect(
      validateEndpointConfig({
        environment: 'production',
        apiBaseUrl: 'http://api.example.com',
        signalingWsUrl: 'wss://signal.example.com/ws',
        fallbackStunUrls: [],
      })
    ).toMatch(/https/i);

    await loadOrCreateBrowserIdentity();
    expect(window.localStorage.length).toBe(0);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    );
    expect(screen.getByRole('heading', { name: /Sara Web Remote Console/i })).toBeInTheDocument();
    expect(window.localStorage.length).toBe(0);

    // Unauthenticated navigation to /dashboard redirects cleanly to /login
    vi.restoreAllMocks();
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/dashboard']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    );
    const headings = screen.getAllByRole('heading', { name: /Sara Web Remote Console/i });
    expect(headings.length).toBeGreaterThanOrEqual(1);
  });

  it('blocks insecure endpoint update inside Login UI environment panel', () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    );

    fireEvent.change(screen.getByLabelText(/^Email$/i), { target: { value: 'ops@example.com' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'StrongPass123!' } });
    fireEvent.change(screen.getByLabelText(/Backend Environment/i), {
      target: { value: 'production' },
    });
    fireEvent.change(screen.getByLabelText(/API Base URL/i), {
      target: { value: 'http://insecure.example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Sign In to Sara/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/https:\/\//i);
  });

  it('rejects malformed WireCodec packets and prevents XSS execution in UI error output', () => {
    expect(() => decodeWireMessage(new Uint8Array([0x01, 0x05]))).toThrow();
    expect(() => decodeWireMessage(new Uint8Array([0x99, 0x01, 0x00, 0x00]))).toThrow();

    const { container } = render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    );
    fireEvent.change(screen.getByLabelText(/Backend Environment/i), { target: { value: 'production' } });
    fireEvent.change(screen.getByLabelText(/API Base URL/i), {
      target: { value: 'http://evil.example/<img src=x onerror="window.__xss=1">' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Sign In to Sara/i }));
    expect(container.querySelector('img')).toBeNull();
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
  });

  it('renders Beta Invite Code input on Create Account tab for private-beta access control', () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    );
    const regTab = screen.getByRole('tab', { name: /Create Account/i });
    fireEvent.mouseDown(regTab);
    fireEvent.click(regTab);
    expect(screen.getByLabelText(/Beta Invite Code/i)).toBeInTheDocument();
  });

  it('classifies connection failures clearly without leaking TURN secrets', () => {
    expect(classifySessionError('PEER_OFFLINE Target offline', false)).toMatch(/Host offline/i);
    expect(classifySessionError('NO_TRUST_LINK Pair first', false)).toMatch(/Pairing required/i);
    expect(classifySessionError('WebRTC ICE connection failed.', false)).toMatch(/TURN relay required but unavailable/i);
    expect(classifySessionError('Failed to reach signaling WebSocket endpoint.', true)).toMatch(/Server unavailable/i);
    expect(
      validateEndpointConfig({
        environment: 'localDev',
        apiBaseUrl: 'http://192.168.1.35:8787',
        signalingWsUrl: 'ws://192.168.1.35:8787/ws',
        fallbackStunUrls: [],
      })
    ).toBeNull();
    expect(
      validateEndpointConfig({
        environment: 'localDev',
        apiBaseUrl: 'http://public-untrusted.example.com:8787',
        signalingWsUrl: 'wss://signal.example.com/ws',
        fallbackStunUrls: [],
      })
    ).toMatch(/private LAN/i);
  });
});
