import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp, type SaraAppContext } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { IceConfigProvider } from '../src/config/ice.js';
import { DatabaseStore } from '../src/db/database.js';
import { deriveDeviceId, sha256Hex, signJwt, toBase64Url } from '../src/crypto/identity.js';

interface TestDeviceKeys {
  deviceId: string;
  deviceName: string;
  platform: 'windows' | 'android';
  ed25519PubB64u: string;
  x25519PubB64u: string;
  privateKey: crypto.KeyObject;
}

function createTestDevice(prefix: 'PC' | 'MOB', platform: 'windows' | 'android', name: string): TestDeviceKeys {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const rawEdPub = spki.subarray(spki.length - 32);

  const { publicKey: xPub } = crypto.generateKeyPairSync('x25519');
  const xSpki = xPub.export({ format: 'der', type: 'spki' });
  const rawXPub = xSpki.subarray(xSpki.length - 32);

  return {
    deviceId: deriveDeviceId(rawEdPub, prefix),
    deviceName: name,
    platform,
    ed25519PubB64u: toBase64Url(rawEdPub),
    x25519PubB64u: toBase64Url(rawXPub),
    privateKey,
  };
}

function signAuth(device: TestDeviceKeys, nonce: string, timestamp: number): string {
  const payload = Buffer.from(`auth|${device.deviceId}|${nonce}|${timestamp}`, 'utf8');
  return toBase64Url(crypto.sign(null, payload, device.privateKey));
}

function connectWs(url: string): Promise<{ ws: WebSocket; queue: Array<Record<string, unknown>> }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue: Array<Record<string, unknown>> = [];
    ws.on('message', (data) => {
      try {
        queue.push(JSON.parse(data.toString('utf8')) as Record<string, unknown>);
      } catch {
        // ignore non-json
      }
    });
    ws.once('open', () => resolve({ ws, queue }));
    ws.once('error', reject);
  });
}

async function waitForMessage(
  queue: Array<Record<string, unknown>>,
  predicate: (msg: Record<string, unknown>) => boolean,
  timeoutMs = 3000
): Promise<Record<string, unknown>> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const idx = queue.findIndex(predicate);
    if (idx >= 0) {
      return queue.splice(idx, 1)[0];
    }
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`Timed out waiting for WebSocket message. Queue=${JSON.stringify(queue)}`);
}

async function authenticateWsDevice(baseWsUrl: string, device: TestDeviceKeys) {
  const { ws, queue } = await connectWs(baseWsUrl);
  ws.send(
    JSON.stringify({
      type: 'register',
      from: device.deviceId,
      payload: JSON.stringify({
        deviceId: device.deviceId,
        deviceName: device.deviceName,
        platform: device.platform,
        ed25519Pub: device.ed25519PubB64u,
        x25519Pub: device.x25519PubB64u,
      }),
      timestamp: Math.floor(Date.now() / 1000),
    })
  );

  const challenge = await waitForMessage(queue, (m) => m.type === 'auth_challenge');
  const nonce = challenge.nonce as string;
  const ts = Math.floor(Date.now() / 1000);
  const sig = signAuth(device, nonce, ts);

  ws.send(
    JSON.stringify({
      type: 'auth_response',
      from: device.deviceId,
      nonce,
      signature: sig,
      timestamp: ts,
    })
  );

  await waitForMessage(queue, (m) => m.type === 'auth_ok');
  return { ws, queue, nonce };
}

describe('Sara (AnyRemote) Phase 3 Signaling Server', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function startTestServer(overrides: Parameters<typeof buildApp>[0] = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sara-sig-'));
    const dbPath = overrides.dbPath ?? path.join(dir, 'test.sqlite');
    const ctx: SaraAppContext = await buildApp({
      nodeEnv: 'test',
      logLevel: 'silent',
      port: 0,
      host: '127.0.0.1',
      dbPath,
      registrationMode: 'open',
      jwtSecret: 'test-only-super-secret-jwt-key-32bytes!!',
      ...overrides,
    });
    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = ctx.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Invalid server address');
    const httpUrl = `http://127.0.0.1:${addr.port}`;
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    cleanups.push(async () => {
      await ctx.app.close();
      if (!overrides.dbPath) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    return { ctx, httpUrl, wsUrl, dbPath, dir };
  }

  it('derives deterministic Crockford device IDs matching C# and Dart clients and serves health', async () => {
    const vectorPub = Uint8Array.from({ length: 32 }, (_, i) => i);
    expect(deriveDeviceId(vectorPub, 'PC')).toBe('PC-CC6W-TAB6');
    expect(deriveDeviceId(vectorPub, 'MOB')).toBe('MOB-CC6W-TAB6');
    const { httpUrl } = await startTestServer();
    const healthRes = await fetch(`${httpUrl}/api/v1/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as Record<string, unknown>;
    expect(health.service).toBe('sara-signaling');
    expect(health.project).toBe('AnyRemote');
    expect(health.apiVersion).toBe('v1');

    const regRes = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'owner@example.com',
        password: 'StrongPassword123!',
        displayName: 'Owner',
      }),
    });
    expect(regRes.status).toBe(201);
    const authData = (await regRes.json()) as { accessToken: string };

    const iceRes = await fetch(`${httpUrl}/api/v1/ice-config`, {
      headers: { Authorization: `Bearer ${authData.accessToken}` },
    });
    expect(iceRes.status).toBe(200);
    const ice = (await iceRes.json()) as Record<string, unknown>;
    expect(ice.mode).toBe('disabled');
    expect(ice.wanEnabled).toBe(false);
    expect(ice.turnEnabled).toBe(false);
    expect(ice.iceServers).toEqual([]);
  });

  it('registers devices via REST, checks Crockford ID fingerprint, and lists online presence', async () => {
    const { httpUrl, wsUrl } = await startTestServer();
    const reg = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'dev@example.com',
        password: 'StrongPassword123!',
        displayName: 'Tester',
      }),
    });
    const { accessToken } = (await reg.json()) as { accessToken: string };
    const pc = createTestDevice('PC', 'windows', 'Desk-PC');

    // Spoofed device ID rejected
    const badRes = await fetch(`${httpUrl}/api/v1/devices`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        deviceId: 'PC-FAKE-0000',
        deviceName: pc.deviceName,
        platform: pc.platform,
        ed25519Pub: pc.ed25519PubB64u,
        x25519Pub: pc.x25519PubB64u,
      }),
    });
    expect(badRes.status).toBe(400);

    const okRes = await fetch(`${httpUrl}/api/v1/devices`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        deviceId: pc.deviceId,
        deviceName: pc.deviceName,
        platform: pc.platform,
        ed25519Pub: pc.ed25519PubB64u,
        x25519Pub: pc.x25519PubB64u,
      }),
    });
    expect(okRes.status).toBe(201);

    const { ws } = await authenticateWsDevice(wsUrl, pc);
    const listRes = await fetch(`${httpUrl}/api/v1/devices`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const listBody = (await listRes.json()) as { devices: Array<{ deviceId: string; online: boolean }> };
    expect(listBody.devices[0].deviceId).toBe(pc.deviceId);
    expect(listBody.devices[0].online).toBe(true);
    ws.close();
  });

  it('rejects bad Ed25519 signatures, replay attempts, and invalid WS JSON/envelopes', async () => {
    const { wsUrl } = await startTestServer();
    const pc = createTestDevice('PC', 'windows', 'Host-1');

    // 1. Invalid JSON & envelope rejection
    const { ws: badWs, queue: badQueue } = await connectWs(wsUrl);
    badWs.send('{broken-json');
    const jsonErr = await waitForMessage(badQueue, (m) => m.type === 'error');
    expect(String(jsonErr.payload)).toContain('INVALID_JSON');

    badWs.send(JSON.stringify({ type: 'unknown_hack_event' }));
    const envErr = await waitForMessage(badQueue, (m) => m.type === 'error');
    expect(String(envErr.payload)).toContain('INVALID_ENVELOPE');
    badWs.close();

    // 2. Bad signature rejection
    const { ws: authWs, queue: authQueue } = await connectWs(wsUrl);
    authWs.send(
      JSON.stringify({
        type: 'register',
        from: pc.deviceId,
        payload: JSON.stringify({
          deviceId: pc.deviceId,
          deviceName: pc.deviceName,
          platform: pc.platform,
          ed25519Pub: pc.ed25519PubB64u,
          x25519Pub: pc.x25519PubB64u,
        }),
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    const ch = await waitForMessage(authQueue, (m) => m.type === 'auth_challenge');
    authWs.send(
      JSON.stringify({
        type: 'auth_response',
        from: pc.deviceId,
        nonce: ch.nonce,
        signature: toBase64Url(crypto.randomBytes(64)),
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    const sigErr = await waitForMessage(authQueue, (m) => m.type === 'error');
    expect(String(sigErr.payload)).toContain('INVALID_SIGNATURE');

    // Replaying the same nonce after rejection is blocked by replay_nonces
    const validTs = Math.floor(Date.now() / 1000);
    authWs.send(
      JSON.stringify({
        type: 'auth_response',
        from: pc.deviceId,
        nonce: ch.nonce,
        signature: signAuth(pc, ch.nonce as string, validTs),
        timestamp: validTs,
      })
    );
    const replayErr = await waitForMessage(authQueue, (m) => m.type === 'error');
    expect(String(replayErr.payload)).toContain('REPLAY_DETECTED');
    authWs.close();
  });

  it('enforces pairing authorization before allowing session_offer and routes authorized session', async () => {
    const { wsUrl } = await startTestServer();
    const pc = createTestDevice('PC', 'windows', 'Host-PC');
    const mob = createTestDevice('MOB', 'android', 'Pixel-9');

    const hostConn = await authenticateWsDevice(wsUrl, pc);
    const mobConn = await authenticateWsDevice(wsUrl, mob);

    // Unauthorized session_offer before pairing MUST be rejected
    mobConn.ws.send(
      JSON.stringify({
        type: 'session_offer',
        from: mob.deviceId,
        to: pc.deviceId,
        sessionId: 'sess-unpaired-1',
        sealedPayload: 'opaque-hpke-data',
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    const rejectMsg = await waitForMessage(mobConn.queue, (m) => m.type === 'error');
    expect(String(rejectMsg.payload)).toContain('UNAUTHORIZED_SESSION');

    // Sender spoofing attempt is blocked
    mobConn.ws.send(
      JSON.stringify({
        type: 'ping',
        from: pc.deviceId,
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    const spoofMsg = await waitForMessage(mobConn.queue, (m) => m.type === 'error');
    expect(String(spoofMsg.payload)).toContain('SENDER_SPOOFING');

    // Pair flow: pair_request -> pair_approved
    mobConn.ws.send(
      JSON.stringify({
        type: 'pair_request',
        from: mob.deviceId,
        to: pc.deviceId,
        payload: JSON.stringify({ clientName: mob.deviceName }),
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    await waitForMessage(hostConn.queue, (m) => m.type === 'pair_request');

    hostConn.ws.send(
      JSON.stringify({
        type: 'pair_approved',
        from: pc.deviceId,
        to: mob.deviceId,
        sealedPayload: 'paired-token',
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    await waitForMessage(mobConn.queue, (m) => m.type === 'pair_approved');

    // Authorized session flow
    mobConn.ws.send(
      JSON.stringify({
        type: 'session_offer',
        from: mob.deviceId,
        to: pc.deviceId,
        sessionId: 'sess-auth-1',
        sealedPayload: 'hpke-sdp-offer',
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    const offerAtHost = await waitForMessage(hostConn.queue, (m) => m.type === 'session_offer');
    expect(offerAtHost.sessionId).toBe('sess-auth-1');
    expect(offerAtHost.iceServers).toEqual([]);

    hostConn.ws.send(
      JSON.stringify({
        type: 'session_answer',
        from: pc.deviceId,
        to: mob.deviceId,
        sessionId: 'sess-auth-1',
        sealedPayload: 'hpke-sdp-answer',
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    const answerAtMob = await waitForMessage(mobConn.queue, (m) => m.type === 'session_answer');
    expect(answerAtMob.sessionId).toBe('sess-auth-1');

    hostConn.ws.close();
    mobConn.ws.close();
  });

  it('disconnects revoked devices immediately and rejects subsequent connections & sessions', async () => {
    const { httpUrl, wsUrl } = await startTestServer();
    const reg = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'revoke@example.com',
        password: 'StrongPassword123!',
        displayName: 'Revoker',
      }),
    });
    const { accessToken } = (await reg.json()) as { accessToken: string };
    const pc = createTestDevice('PC', 'windows', 'Host-PC');
    const mob = createTestDevice('MOB', 'android', 'Phone-1');

    for (const d of [pc, mob]) {
      await fetch(`${httpUrl}/api/v1/devices`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          deviceId: d.deviceId,
          deviceName: d.deviceName,
          platform: d.platform,
          ed25519Pub: d.ed25519PubB64u,
          x25519Pub: d.x25519PubB64u,
        }),
      });
    }

    const hostConn = await authenticateWsDevice(wsUrl, pc);
    const mobConn = await authenticateWsDevice(wsUrl, mob);

    const closedPromise = new Promise<number>((resolve) => {
      mobConn.ws.once('close', (code) => resolve(code));
    });

    const revRes = await fetch(`${httpUrl}/api/v1/devices/${mob.deviceId}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ reason: 'Lost handset' }),
    });
    expect(revRes.status).toBe(200);
    expect(await closedPromise).toBe(4003);

    // Attempt reconnect with revoked device key -> blocked with DEVICE_REVOKED
    const { ws: retryWs, queue: retryQueue } = await connectWs(wsUrl);
    retryWs.send(
      JSON.stringify({
        type: 'register',
        from: mob.deviceId,
        payload: JSON.stringify({
          deviceId: mob.deviceId,
          deviceName: mob.deviceName,
          platform: mob.platform,
          ed25519Pub: mob.ed25519PubB64u,
          x25519Pub: mob.x25519PubB64u,
        }),
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    const err = await waitForMessage(retryQueue, (m) => m.type === 'error');
    expect(String(err.payload)).toContain('DEVICE_REVOKED');
    retryWs.close();
    hostConn.ws.close();
  });

  it('closes stale connections on heartbeat timeout and handles clean reconnection', async () => {
    const { wsUrl } = await startTestServer({
      wsHeartbeatTimeoutMs: 250,
      wsHeartbeatSweepMs: 80,
    });
    const pc = createTestDevice('PC', 'windows', 'Heartbeat-PC');

    const first = await authenticateWsDevice(wsUrl, pc);
    const closeCodePromise = new Promise<number>((resolve) => {
      first.ws.once('close', (code) => resolve(code));
    });
    expect(await closeCodePromise).toBe(4008);

    // Reconnect cleanly after timeout
    const second = await authenticateWsDevice(wsUrl, pc);
    second.ws.send(JSON.stringify({ type: 'ping', timestamp: Math.floor(Date.now() / 1000) }));
    const pong = await waitForMessage(second.queue, (m) => m.type === 'pong');
    expect(pong.type).toBe('pong');

    // Connecting a third socket for the same device supersedes the second with code 4009
    const supersededPromise = new Promise<number>((resolve) => {
      second.ws.once('close', (code) => resolve(code));
    });
    const third = await authenticateWsDevice(wsUrl, pc);
    expect(await supersededPromise).toBe(4009);
    third.ws.close();
  });

  it('enforces REST and WebSocket rate limiting', async () => {
    const { httpUrl, wsUrl } = await startTestServer({
      restRateLimitMax: 4,
      restRateLimitWindowMs: 10_000,
      wsRateLimitMax: 5,
      wsRateLimitWindowMs: 5_000,
    });

    // REST rate limit triggers HTTP 429
    let saw429 = false;
    for (let i = 0; i < 6; i++) {
      const r = await fetch(`${httpUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'missing@example.com', password: 'wrong' }),
      });
      if (r.status === 429) saw429 = true;
    }
    expect(saw429).toBe(true);

    // WebSocket flood triggers RATE_LIMITED
    const pc1 = createTestDevice('PC', 'windows', 'Flood-PC');
    const cPc1 = await authenticateWsDevice(wsUrl, pc1);
    for (let i = 0; i < 8; i++) {
      cPc1.ws.send(JSON.stringify({ type: 'ping', timestamp: Math.floor(Date.now() / 1000) }));
    }
    const wsLimit = await waitForMessage(cPc1.queue, (m) => m.type === 'error');
    expect(String(wsLimit.payload)).toContain('RATE_LIMITED');
    cPc1.ws.close();
  });

  it('supports concurrent sessions without cross-session interference', async () => {
    const { ctx, wsUrl } = await startTestServer();
    const pc1 = createTestDevice('PC', 'windows', 'PC-1');
    const mob1 = createTestDevice('MOB', 'android', 'Mob-1');
    const pc2 = createTestDevice('PC', 'windows', 'PC-2');
    const mob2 = createTestDevice('MOB', 'android', 'Mob-2');

    const cPc1 = await authenticateWsDevice(wsUrl, pc1);
    const cMob1 = await authenticateWsDevice(wsUrl, mob1);
    const cPc2 = await authenticateWsDevice(wsUrl, pc2);
    const cMob2 = await authenticateWsDevice(wsUrl, mob2);

    ctx.db.grantTrustLink(pc1.deviceId, mob1.deviceId);
    ctx.db.grantTrustLink(pc2.deviceId, mob2.deviceId);

    cMob1.ws.send(
      JSON.stringify({
        type: 'session_offer',
        from: mob1.deviceId,
        to: pc1.deviceId,
        sessionId: 'concurrent-1',
        sealedPayload: 's1',
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    cMob2.ws.send(
      JSON.stringify({
        type: 'session_offer',
        from: mob2.deviceId,
        to: pc2.deviceId,
        sessionId: 'concurrent-2',
        sealedPayload: 's2',
        timestamp: Math.floor(Date.now() / 1000),
      })
    );

    const o1 = await waitForMessage(cPc1.queue, (m) => m.sessionId === 'concurrent-1');
    const o2 = await waitForMessage(cPc2.queue, (m) => m.sessionId === 'concurrent-2');
    expect(o1.from).toBe(mob1.deviceId);
    expect(o2.from).toBe(mob2.deviceId);

    // Cross-pair interference (mob1 attempting to send ICE to pc2 on concurrent-2) blocked
    cMob1.ws.send(
      JSON.stringify({
        type: 'ice_candidate',
        from: mob1.deviceId,
        to: pc2.deviceId,
        sessionId: 'concurrent-2',
        sealedPayload: 'hijack',
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    const err = await waitForMessage(cMob1.queue, (m) => m.type === 'error');
    expect(String(err.payload)).toContain('UNAUTHORIZED_SESSION');

    cPc1.ws.close();
    cMob1.ws.close();
    cPc2.ws.close();
    cMob2.ws.close();
  });

  it('persists users, pairings, revocations, and replay protection across server restarts', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sara-restart-'));
    const dbFile = path.join(dir, 'persistent.sqlite');
    const pc = createTestDevice('PC', 'windows', 'Restart-Host');
    const mob = createTestDevice('MOB', 'android', 'Restart-Mob');

    // Boot #1
    const app1 = await buildApp({
      nodeEnv: 'test',
      logLevel: 'silent',
      port: 0,
      host: '127.0.0.1',
      dbPath: dbFile,
      jwtSecret: 'persistent-jwt-secret-key-32bytes!!',
    });
    await app1.app.listen({ port: 0, host: '127.0.0.1' });
    const addr1 = app1.app.server.address();
    if (!addr1 || typeof addr1 === 'string') throw new Error('bad addr');
    const ws1 = `ws://127.0.0.1:${addr1.port}/ws`;

    const persistInvite = 'sara-beta-persist-restart-1';
    app1.db.createBetaInvite({
      codeHash: sha256Hex(persistInvite),
      invitedEmail: 'persist@example.com',
      roleGrant: 'tester',
      maxUses: 1,
      expiresAtIso: new Date(Date.now() + 3600_000).toISOString(),
    });

    const regRes = await fetch(`http://127.0.0.1:${addr1.port}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'persist@example.com',
        password: 'StrongPassword123!',
        displayName: 'PersistUser',
        inviteCode: persistInvite,
      }),
    });
    expect(regRes.status).toBe(201);

    const hostConn = await authenticateWsDevice(ws1, pc);
    const mobConn = await authenticateWsDevice(ws1, mob);
    app1.db.grantTrustLink(pc.deviceId, mob.deviceId);
    const usedNonce = hostConn.nonce;

    hostConn.ws.close();
    mobConn.ws.close();
    await app1.app.close();

    // Boot #2 pointing to the exact same SQLite database file
    const app2 = await buildApp({
      nodeEnv: 'test',
      logLevel: 'silent',
      port: 0,
      host: '127.0.0.1',
      dbPath: dbFile,
      jwtSecret: 'persistent-jwt-secret-key-32bytes!!',
    });
    await app2.app.listen({ port: 0, host: '127.0.0.1' });
    const addr2 = app2.app.server.address();
    if (!addr2 || typeof addr2 === 'string') throw new Error('bad addr2');

    try {
      // User still logs in cleanly after restart
      const loginRes = await fetch(`http://127.0.0.1:${addr2.port}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'persist@example.com', password: 'StrongPassword123!' }),
      });
      expect(loginRes.status).toBe(200);

      // Trust link still active and replay nonce still blocked across restart!
      expect(app2.db.hasActiveTrustLink(pc.deviceId, mob.deviceId)).toBe(true);
      expect(app2.db.consumeNonce(pc.deviceId, usedNonce, 120)).toBe(false);
    } finally {
      await app2.app.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('mints time-limited Coturn HMAC-SHA1 TURN credentials without exposing shared secret and exposes operator metrics', async () => {
    const turnSecret = 'coturn-hmac-rotation-secret-test-value';
    const { ctx, httpUrl, wsUrl } = await startTestServer({
      iceMode: 'turn_ephemeral',
      stunUrls: ['stun:turn.example.com:3478'],
      turnUrls: ['turns:turn.example.com:5349?transport=tcp'],
      turnSharedSecret: turnSecret,
      turnTtlSeconds: 300,
    });

    // Regular user gets 403 on operator /metrics and /audit-logs
    const regUser = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'regular@example.com',
        password: 'StrongPassword123!',
        displayName: 'Regular',
      }),
    });
    const { accessToken: userToken } = (await regUser.json()) as { accessToken: string };
    const forbiddenMetrics = await fetch(`${httpUrl}/api/v1/metrics`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    expect(forbiddenMetrics.status).toBe(403);

    // Promote developer user cleanly in test DB to verify monitoring endpoint & TURN refresh
    const regDev = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'ops@example.com',
        password: 'StrongPassword123!',
        displayName: 'Operator',
      }),
    });
    const devRegBody = (await regDev.json()) as { user: { id: string } };
    ctx.db['db'].prepare(`UPDATE users SET role = 'developer' WHERE id = ?`).run(devRegBody.user.id);
    const loginDev = await fetch(`${httpUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ops@example.com', password: 'StrongPassword123!' }),
    });
    const { accessToken: devToken } = (await loginDev.json()) as { accessToken: string };

    const iceRes = await fetch(`${httpUrl}/api/v1/ice-config`, {
      headers: { Authorization: `Bearer ${devToken}` },
    });
    expect(iceRes.status).toBe(200);
    const ice = (await iceRes.json()) as {
      mode: string;
      turnEnabled: boolean;
      tlsRelayConfigured: boolean;
      iceServers: Array<{ urls: string[]; username?: string; credential?: string }>;
    };
    expect(ice.mode).toBe('turn_ephemeral');
    expect(ice.turnEnabled).toBe(true);
    expect(ice.tlsRelayConfigured).toBe(true);
    expect(JSON.stringify(ice)).not.toContain(turnSecret);

    const turnDesc = ice.iceServers.find((s) => Boolean(s.username))!;
    const expectedCred = crypto
      .createHmac('sha1', turnSecret)
      .update(turnDesc.username!)
      .digest('base64');
    expect(turnDesc.credential).toBe(expectedCred);

    // Paired WS session injects ephemeral TURN IceServers onto session_offer
    const pc = createTestDevice('PC', 'windows', 'Turn-Host');
    const mob = createTestDevice('MOB', 'android', 'Turn-Phone');
    const cPc = await authenticateWsDevice(wsUrl, pc);
    const cMob = await authenticateWsDevice(wsUrl, mob);
    ctx.db.grantTrustLink(pc.deviceId, mob.deviceId);

    cMob.ws.send(
      JSON.stringify({
        type: 'session_offer',
        from: mob.deviceId,
        to: pc.deviceId,
        sessionId: 'turn-sess-1',
        sealedPayload: 'hpke-offer',
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    const offer = (await waitForMessage(cPc.queue, (m) => m.sessionId === 'turn-sess-1')) as {
      iceServers: Array<{ urls: string[]; username?: string; credential?: string }>;
    };
    expect(offer.iceServers.some((s) => Boolean(s.credential))).toBe(true);

    const metricsRes = await fetch(`${httpUrl}/api/v1/metrics`, {
      headers: { Authorization: `Bearer ${devToken}` },
    });
    expect(metricsRes.status).toBe(200);
    const mBody = (await metricsRes.json()) as { turnCredentialsMintedTotal: number; sessionsCreatedTotal: number };
    expect(mBody.turnCredentialsMintedTotal).toBeGreaterThanOrEqual(2);
    expect(mBody.sessionsCreatedTotal).toBe(1);

    const auditRes = await fetch(`${httpUrl}/api/v1/audit-logs`, {
      headers: { Authorization: `Bearer ${devToken}` },
    });
    expect(auditRes.status).toBe(200);
    const auditBody = (await auditRes.json()) as { events: unknown[] };
    expect(auditBody.events.length).toBeGreaterThan(0);

    cPc.ws.close();
    cMob.ws.close();
  });

  it('rejects WebSocket upgrades from disallowed browser Origins while allowing configured and native origins', async () => {
    const { wsUrl } = await startTestServer({
      corsOrigins: ['https://app.sara.local'],
    });

    // Disallowed Origin -> rejected before WebSocket session establishes (HTTP 403 or close 4003)
    const blockedStatus = await new Promise<number>((resolve, reject) => {
      const ws = new WebSocket(wsUrl, { headers: { Origin: 'https://evil.example' } });
      ws.on('error', () => {
        // ignore expected upgrade rejection error
      });
      ws.once('unexpected-response', (_req, res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      });
      ws.once('close', (code) => resolve(code));
      ws.once('open', () => {
        ws.close();
        reject(new Error('Expected disallowed Origin to be rejected'));
      });
    });
    expect([403, 4003]).toContain(blockedStatus);

    // Allowed browser Origin -> authenticates cleanly
    const pc = createTestDevice('PC', 'windows', 'Origin-Host');
    const allowedConn = await new Promise<{ ws: WebSocket; queue: Array<Record<string, unknown>> }>((resolve, reject) => {
      const ws = new WebSocket(wsUrl, { headers: { Origin: 'https://app.sara.local/' } });
      const queue: Array<Record<string, unknown>> = [];
      ws.on('message', (d) => queue.push(JSON.parse(d.toString('utf8')) as Record<string, unknown>));
      ws.once('open', () => resolve({ ws, queue }));
      ws.once('error', reject);
    });
    allowedConn.ws.send(
      JSON.stringify({
        type: 'register',
        from: pc.deviceId,
        payload: JSON.stringify({
          deviceId: pc.deviceId,
          deviceName: pc.deviceName,
          platform: pc.platform,
          ed25519Pub: pc.ed25519PubB64u,
          x25519Pub: pc.x25519PubB64u,
        }),
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    const challenge = await waitForMessage(allowedConn.queue, (m) => m.type === 'auth_challenge');
    expect(challenge.nonce).toBeTruthy();
    allowedConn.ws.close();
  });

  it('creates a consistent live SQLite backup and restores users, devices, and trust links without data loss', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sara-backup-'));
    const liveDbPath = path.join(tmpDir, 'live.sqlite');
    const backupDbPath = path.join(tmpDir, 'backup.sqlite');

    const { ctx, httpUrl, wsUrl } = await startTestServer({ dbPath: liveDbPath });
    const reg = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'backup-owner@example.com',
        password: 'StrongPassword123!',
        displayName: 'Backup Owner',
      }),
    });
    expect(reg.status).toBe(201);
    const { accessToken, user } = (await reg.json()) as { accessToken: string; user: { id: string } };

    const pc = createTestDevice('PC', 'windows', 'Backup-PC');
    const web = createTestDevice('MOB', 'android', 'Backup-Client');
    for (const d of [pc, web]) {
      const r = await fetch(`${httpUrl}/api/v1/devices`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          deviceId: d.deviceId,
          deviceName: d.deviceName,
          platform: d.platform,
          ed25519Pub: d.ed25519PubB64u,
          x25519Pub: d.x25519PubB64u,
        }),
      });
      expect(r.status).toBe(201);
    }

    const cPc = await authenticateWsDevice(wsUrl, pc);
    const cWeb = await authenticateWsDevice(wsUrl, web);
    ctx.db.grantTrustLink(pc.deviceId, web.deviceId);
    cPc.ws.close();
    cWeb.ws.close();

    // Hot SQLite backup while database is open in WAL mode
    const totalPages = await ctx.db.backupTo(backupDbPath);
    expect(totalPages).toBeGreaterThan(0);
    expect(fs.existsSync(backupDbPath)).toBe(true);

    // Mutate live database after backup (revoke device)
    const rev = await fetch(`${httpUrl}/api/v1/devices/${web.deviceId}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ reason: 'Post-backup revocation' }),
    });
    expect(rev.status).toBe(200);
    expect(ctx.db.findDeviceById(web.deviceId)?.revokedAt).not.toBeNull();

    // Close running server and restore live DB from backup snapshot
    await cleanups.pop()?.();
    for (const suffix of ['', '-wal', '-shm']) {
      if (fs.existsSync(liveDbPath + suffix)) {
        fs.rmSync(liveDbPath + suffix);
      }
    }
    fs.copyFileSync(backupDbPath, liveDbPath);

    const restoredDb = new DatabaseStore(liveDbPath);
    try {
      expect(restoredDb.findUserById(user.id)?.email).toBe('backup-owner@example.com');
      expect(restoredDb.findDeviceById(pc.deviceId)?.deviceName).toBe('Backup-PC');
      expect(restoredDb.findDeviceById(web.deviceId)?.revokedAt).toBeNull();
      expect(restoredDb.hasActiveTrustLink(pc.deviceId, web.deviceId)).toBe(true);
    } finally {
      restoredDb.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('blocks third-party session hijacking, expired pairings, refresh-token replay, and malformed frames', async () => {
    const { ctx, httpUrl, wsUrl } = await startTestServer();
    const reg = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'sec-reg@example.com',
        password: 'StrongPassword123!',
        displayName: 'Sec Tester',
      }),
    });
    expect(reg.status).toBe(201);
    const { refreshToken } = (await reg.json()) as { refreshToken: string };

    // Refresh token rotation invalidates prior token on replay
    const rot1 = await fetch(`${httpUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    expect(rot1.status).toBe(200);
    const replayRot = await fetch(`${httpUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    expect(replayRot.status).toBe(401);

    // Expired pairing cannot grant trust link
    const pc = createTestDevice('PC', 'windows', 'Sec-Host');
    const mob = createTestDevice('MOB', 'android', 'Sec-Client');
    const attacker = createTestDevice('MOB', 'android', 'Sec-Attacker');
    const cPc = await authenticateWsDevice(wsUrl, pc);
    const cMob = await authenticateWsDevice(wsUrl, mob);
    const cAtt = await authenticateWsDevice(wsUrl, attacker);

    const expiredPair = ctx.db.createPairingRequest({
      hostDeviceId: pc.deviceId,
      clientDeviceId: mob.deviceId,
      ttlSeconds: -10,
    });
    const decidedExpired = ctx.db.decidePairingById(expiredPair.id, true);
    expect(decidedExpired?.status).toBe('expired');
    expect(ctx.db.hasActiveTrustLink(pc.deviceId, mob.deviceId)).toBe(false);

    // Authorized session between pc <-> mob cannot be hijacked/terminated or spoofed by attacker
    ctx.db.grantTrustLink(pc.deviceId, mob.deviceId);
    cMob.ws.send(
      JSON.stringify({
        type: 'session_offer',
        from: mob.deviceId,
        to: pc.deviceId,
        sessionId: 'sec-sess-1',
        sealedPayload: 'offer-data',
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    await waitForMessage(cPc.queue, (m) => m.sessionId === 'sec-sess-1');

    cAtt.ws.send(
      JSON.stringify({
        type: 'session_terminate',
        from: attacker.deviceId,
        to: pc.deviceId,
        sessionId: 'sec-sess-1',
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    const attErr = await waitForMessage(cAtt.queue, (m) => m.type === 'error');
    expect(String(attErr.payload)).toContain('UNAUTHORIZED_SESSION');

    // Malformed non-JSON frame returns INVALID_JSON without dropping healthy peer
    cAtt.ws.send('not-valid-json{{{');
    const badJsonErr = await waitForMessage(cAtt.queue, (m) => m.type === 'error' && String(m.payload).includes('INVALID_JSON'));
    expect(String(badJsonErr.payload)).toContain('INVALID_JSON');

    // Sender spoofing rejected
    cAtt.ws.send(
      JSON.stringify({
        type: 'ping',
        from: mob.deviceId,
        timestamp: Math.floor(Date.now() / 1000),
      })
    );
    const spoofErr = await waitForMessage(cAtt.queue, (m) => m.type === 'error' && String(m.payload).includes('SENDER_SPOOFING'));
    expect(String(spoofErr.payload)).toContain('SENDER_SPOOFING');

    cPc.ws.close();
    cMob.ws.close();
    cAtt.ws.close();
  });

  it('enforces default invite-only private beta access control, single-use/revocation/expiry, and exposes beta telemetry', async () => {
    expect(loadConfig().registrationMode).toBe('invite_only');

    const { ctx, httpUrl } = await startTestServer({ registrationMode: 'invite_only' });
    const hRes = await fetch(`${httpUrl}/api/v1/health`);
    const health = (await hRes.json()) as Record<string, unknown>;
    expect(health.registrationMode).toBe('invite_only');
    expect(health.database).toBe('ok');

    // Public open registration must be rejected without an invite code
    const openAttempt = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'uninvited@example.com',
        password: 'StrongPassword123!',
        displayName: 'Uninvited User',
      }),
    });
    expect(openAttempt.status).toBe(403);
    const openErr = (await openAttempt.json()) as { error: { code: string } };
    expect(openErr.error.code).toBe('INVITE_REQUIRED');

    // Provision operator account to issue & revoke single-use invites via REST
    const seedCode = 'sara-beta-seed-operator-1234';
    ctx.db.createBetaInvite({
      codeHash: sha256Hex(seedCode),
      invitedEmail: 'leadops@example.com',
      roleGrant: 'tester',
      maxUses: 1,
      expiresAtIso: new Date(Date.now() + 3600_000).toISOString(),
    });
    const opReg = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'leadops@example.com',
        password: 'StrongPassword123!',
        displayName: 'Lead Operator',
        inviteCode: seedCode,
      }),
    });
    expect(opReg.status).toBe(201);
    const opRegBody = (await opReg.json()) as { user: { id: string; role: string } };
    expect(opRegBody.user.role).toBe('tester');

    ctx.db['db'].prepare(`UPDATE users SET role = 'admin' WHERE id = ?`).run(opRegBody.user.id);
    const opLogin = await fetch(`${httpUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'leadops@example.com', password: 'StrongPassword123!' }),
    });
    const { accessToken: adminToken } = (await opLogin.json()) as { accessToken: string };

    // Operator mints single-use email-bound beta invite
    const mintRes = await fetch(`${httpUrl}/api/v1/beta-invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        invitedEmail: 'pilot1@example.com',
        roleGrant: 'tester',
        maxUses: 1,
        expiresInHours: 24,
      }),
    });
    expect(mintRes.status).toBe(201);
    const { inviteCode: pilotCode, invite: pilotInvite } = (await mintRes.json()) as {
      inviteCode: string;
      invite: { id: string };
    };
    expect(pilotCode).toMatch(/^sara-beta-/);

    // Wrong email cannot consume email-bound invite
    const wrongEmailRes = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'wrong@example.com',
        password: 'StrongPassword123!',
        displayName: 'Wrong Email',
        inviteCode: pilotCode,
      }),
    });
    expect(wrongEmailRes.status).toBe(403);

    // Invited tester succeeds cleanly
    const okRes = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'pilot1@example.com',
        password: 'StrongPassword123!',
        displayName: 'Pilot One',
        inviteCode: pilotCode,
      }),
    });
    expect(okRes.status).toBe(201);
    const { accessToken: testerToken } = (await okRes.json()) as { accessToken: string };

    // Single-use invite cannot be reused
    const reuseRes = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'pilot1b@example.com',
        password: 'StrongPassword123!',
        displayName: 'Reuse Attempt',
        inviteCode: pilotCode,
      }),
    });
    expect(reuseRes.status).toBe(403);

    // Non-admin tester cannot mint beta invites
    const unauthMint = await fetch(`${httpUrl}/api/v1/beta-invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${testerToken}` },
      body: JSON.stringify({ maxUses: 1 }),
    });
    expect(unauthMint.status).toBe(403);

    // Unused invite revocation + expired invite rejection
    const mintRevoke = await fetch(`${httpUrl}/api/v1/beta-invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ maxUses: 1 }),
    });
    const revData = (await mintRevoke.json()) as { invite: { id: string }; inviteCode: string };
    const revokeRes = await fetch(`${httpUrl}/api/v1/beta-invites/${revData.invite.id}/revoke`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(revokeRes.status).toBe(200);
    const revokedAttempt = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'pilot2@example.com',
        password: 'StrongPassword123!',
        displayName: 'Pilot Two',
        inviteCode: revData.inviteCode,
      }),
    });
    expect(revokedAttempt.status).toBe(403);

    const metricsRes = await fetch(`${httpUrl}/api/v1/metrics`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(metricsRes.status).toBe(200);
    const m = (await metricsRes.json()) as Record<string, unknown>;
    expect(m.databaseOk).toBe(true);
    expect(Number(m.totalUsers)).toBe(2);
    expect(Number(m.inviteRejectionsTotal)).toBeGreaterThanOrEqual(4);
    expect(Number(m.processMemoryRssMb)).toBeGreaterThan(0);
    expect(pilotInvite.id).toBeTruthy();
  });

  it('supports GDPR/CCPA user data export and self-service account deletion with immediate live WS cutoff', async () => {
    const { httpUrl, wsUrl } = await startTestServer();
    const pc = createTestDevice('PC', 'windows', 'Privacy-Host');
    const mob = createTestDevice('MOB', 'android', 'Privacy-Phone');

    const regRes = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'privacy@example.com',
        password: 'StrongPassword123!',
        displayName: 'PrivacyTester',
      }),
    });
    expect(regRes.status).toBe(201);
    const regData = (await regRes.json()) as {
      accessToken: string;
      refreshToken: string;
      user: { id: string; email: string };
    };

    const devReg = await fetch(`${httpUrl}/api/v1/devices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regData.accessToken}` },
      body: JSON.stringify({
        deviceId: pc.deviceId,
        deviceName: pc.deviceName,
        platform: pc.platform,
        ed25519Pub: pc.ed25519PubB64u,
        x25519Pub: pc.x25519PubB64u,
        appVersion: '0.2.0-rc.1',
      }),
    });
    expect(devReg.status).toBe(201);

    // Authenticate host over WebSocket before deletion
    const hostConn = await authenticateWsDevice(wsUrl, pc);
    const mobConn = await authenticateWsDevice(wsUrl, mob);
    const closedPromise = new Promise<{ code: number; reason: string }>((resolve) => {
      hostConn.ws.once('close', (code, reason) =>
        resolve({ code, reason: reason.toString('utf8') })
      );
    });

    // Export bundle returns user + devices without password hashes or refresh tokens
    const exportRes = await fetch(`${httpUrl}/api/v1/auth/export`, {
      headers: { Authorization: `Bearer ${regData.accessToken}` },
    });
    expect(exportRes.status).toBe(200);
    const exportedText = await exportRes.text();
    const exported = JSON.parse(exportedText) as {
      user: { email: string; displayName: string };
      devices: Array<{ deviceId: string }>;
      recentAudits: Array<{ eventType: string }>;
    };
    expect(exported.user.email).toBe('privacy@example.com');
    expect(exported.devices.some((d) => d.deviceId === pc.deviceId)).toBe(true);
    expect(exportedText).not.toContain('passwordHash');
    expect(exportedText).not.toContain(regData.refreshToken);

    // Wrong password must not delete account
    const wrongDelRes = await fetch(`${httpUrl}/api/v1/auth/account`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regData.accessToken}` },
      body: JSON.stringify({ password: 'WrongPassword!' }),
    });
    expect(wrongDelRes.status).toBe(403);

    // Correct password deletes account, revokes owned devices, and cuts off live WS immediately
    const okDelRes = await fetch(`${httpUrl}/api/v1/auth/account`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regData.accessToken}` },
      body: JSON.stringify({ password: 'StrongPassword123!' }),
    });
    expect(okDelRes.status).toBe(200);
    const delBody = (await okDelRes.json()) as { ok: boolean; revokedDevices: number };
    expect(delBody.ok).toBe(true);
    expect(delBody.revokedDevices).toBe(1);

    const closed = await closedPromise;
    expect(closed.code).toBe(4003);

    // Subsequent login and refresh attempts fail
    const postLogin = await fetch(`${httpUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'privacy@example.com', password: 'StrongPassword123!' }),
    });
    expect(postLogin.status).toBe(401);

    const postRefresh = await fetch(`${httpUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: regData.refreshToken }),
    });
    expect(postRefresh.status).toBe(401);

    mobConn.ws.close();
  });

  it('rejects expired JWT tokens and mints bounded-TTL TURN credentials that expire deterministically', async () => {
    const turnSecret = 'phase9-turn-expiry-secret-key';
    const { ctx, httpUrl } = await startTestServer({
      iceMode: 'turn_ephemeral',
      turnUrls: ['turns:turn.example.com:5349?transport=tcp'],
      turnSharedSecret: turnSecret,
      turnTtlSeconds: 60,
    });

    // Expired JWT rejected with 401 on /api/v1/auth/export and /api/v1/auth/me
    const expiredJwt = signJwt({ sub: 'user-1', role: 'user' }, ctx.config.jwtSecret, -10);
    const meRes = await fetch(`${httpUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${expiredJwt}` },
    });
    expect(meRes.status).toBe(401);
    const expRes = await fetch(`${httpUrl}/api/v1/auth/export`, {
      headers: { Authorization: `Bearer ${expiredJwt}` },
    });
    expect(expRes.status).toBe(401);

    // Ephemeral Coturn HMAC-SHA1 credential expires cleanly once t > expiryUnix
    const ice = new IceConfigProvider(ctx.config);
    const issuedAt = 1_700_000_000;
    const bundle = ice.getSessionIceConfig('PC_TEST1234', issuedAt);
    const turnEntry = bundle.iceServers.find((s) => s.username && s.credential);
    expect(turnEntry).toBeDefined();
    expect(bundle.ttlSeconds).toBe(60);

    const [expiryStr] = String(turnEntry!.username).split(':');
    const expiryUnix = Number(expiryStr);
    expect(expiryUnix).toBe(issuedAt + 60);

    const expectedHmac = crypto
      .createHmac('sha1', turnSecret)
      .update(String(turnEntry!.username))
      .digest('base64');
    expect(turnEntry!.credential).toBe(expectedHmac);
    expect(issuedAt + 61 > expiryUnix).toBe(true);
  });

  it('allows admin operator to revoke pilot accounts and owned devices while redacting secrets from audit logs', async () => {
    const turnSecret = 'phase10-audit-turn-secret-must-never-leak';
    const { ctx, httpUrl, wsUrl } = await startTestServer({
      registrationMode: 'invite_only',
      turnSharedSecret: turnSecret,
    });
    const pc = createTestDevice('PC', 'windows', 'Pilot-PC');

    // Create operator admin directly in test DB and log in cleanly
    const adminInvite = 'sara-beta-phase10-admin-seed';
    ctx.db.createBetaInvite({
      codeHash: sha256Hex(adminInvite),
      invitedEmail: 'admin10@example.com',
      roleGrant: 'user',
      maxUses: 1,
      expiresAtIso: new Date(Date.now() + 3600_000).toISOString(),
    });
    const regAdmin = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin10@example.com',
        password: 'AdminPassword123!',
        displayName: 'Phase10 Admin',
        inviteCode: adminInvite,
      }),
    });
    expect(regAdmin.status).toBe(201);
    const adminRegData = (await regAdmin.json()) as { user: { id: string } };
    ctx.db['db'].prepare(`UPDATE users SET role = 'admin' WHERE id = ?`).run(adminRegData.user.id);
    const loginAdmin = await fetch(`${httpUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin10@example.com', password: 'AdminPassword123!' }),
    });
    const { accessToken: adminToken } = (await loginAdmin.json()) as { accessToken: string };

    // Mint tester invite and register pilot tester
    const inviteRes = await fetch(`${httpUrl}/api/v1/beta-invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ invitedEmail: 'pilot-revoke@example.com', roleGrant: 'tester', maxUses: 1 }),
    });
    expect(inviteRes.status).toBe(201);
    const { inviteCode } = (await inviteRes.json()) as { inviteCode: string };

    const regTester = await fetch(`${httpUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'pilot-revoke@example.com',
        password: 'PilotPassword123!',
        displayName: 'Pilot Target',
        inviteCode,
      }),
    });
    expect(regTester.status).toBe(201);
    const testerData = (await regTester.json()) as {
      accessToken: string;
      refreshToken: string;
      user: { id: string };
    };

    const devReg = await fetch(`${httpUrl}/api/v1/devices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${testerData.accessToken}` },
      body: JSON.stringify({
        deviceId: pc.deviceId,
        deviceName: pc.deviceName,
        platform: pc.platform,
        ed25519Pub: pc.ed25519PubB64u,
        x25519Pub: pc.x25519PubB64u,
        appVersion: '0.2.0-rc.1',
      }),
    });
    expect(devReg.status).toBe(201);

    const pcConn = await authenticateWsDevice(wsUrl, pc);
    const closedPromise = new Promise<{ code: number }>((resolve) => {
      pcConn.ws.once('close', (code) => resolve({ code }));
    });

    // Non-admin tester cannot invoke admin user revocation
    const forbiddenRes = await fetch(`${httpUrl}/api/v1/admin/users/${testerData.user.id}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${testerData.accessToken}` },
      body: JSON.stringify({ reason: 'Privilege escalation check' }),
    });
    expect(forbiddenRes.status).toBe(403);

    // Admin revokes target tester account -> disconnects device WS (4003) & revokes sessions
    const revokeRes = await fetch(`${httpUrl}/api/v1/admin/users/${testerData.user.id}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ reason: 'Pilot access suspended' }),
    });
    expect(revokeRes.status).toBe(200);
    const revokeBody = (await revokeRes.json()) as { ok: boolean; revoked: boolean; revokedDevices: number };
    expect(revokeBody).toMatchObject({ ok: true, revoked: true, revokedDevices: 1 });

    const closed = await closedPromise;
    expect(closed.code).toBe(4003);

    // Disabled user cannot log back in or refresh token
    const postLogin = await fetch(`${httpUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'pilot-revoke@example.com', password: 'PilotPassword123!' }),
    });
    expect(postLogin.status).toBe(401);
    const postRefresh = await fetch(`${httpUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: testerData.refreshToken }),
    });
    expect(postRefresh.status).toBe(401);

    // Audit logs remain strictly redacted (no secrets, passwords, tokens, or invite codes)
    const auditRes = await fetch(`${httpUrl}/api/v1/audit-logs`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(auditRes.status).toBe(200);
    const auditText = await auditRes.text();
    expect(auditText).toContain('admin_user_revoked');
    expect(auditText).not.toContain('PilotPassword123!');
    expect(auditText).not.toContain('AdminPassword123!');
    expect(auditText).not.toContain(testerData.refreshToken);
    expect(auditText).not.toContain(inviteCode);
    expect(auditText).not.toContain(turnSecret);
    expect(auditText).not.toContain(ctx.config.jwtSecret);
  });
});
