import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const BROWSER_DIR = path.resolve(import.meta.dirname, '..');
const SIGNALING_DIST = path.resolve(BROWSER_DIR, '../signaling-server/dist/app.js');
const LIVE_VERIFY_EXE = path.resolve(
  BROWSER_DIR,
  '../host-windows/tools/AnyRemote.LiveVerify/bin/Debug/net10.0-windows10.0.22621.0/AnyRemote.LiveVerify.exe'
);

function waitForHttp(url, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      http
        .get(url, (res) => {
          res.resume();
          if (res.statusCode === 200) return resolve();
          retry();
        })
        .on('error', retry);
    };
    const retry = () => {
      if (Date.now() - start > timeoutMs) return reject(new Error(`Timeout waiting for ${url}`));
      setTimeout(check, 250);
    };
    check();
  });
}

async function waitForCondition(fn, timeoutMs = 20000, intervalMs = 150, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = await fn();
    if (val) return val;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function main() {
  if (!fs.existsSync(LIVE_VERIFY_EXE)) {
    throw new Error(`AnyRemote.LiveVerify.exe not found at ${LIVE_VERIFY_EXE}`);
  }

  const { buildApp } = await import(pathToFileURL(SIGNALING_DIST).href);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sara-phase9-reliability-'));
  const dbPath = path.join(tmpDir, 'reliability.sqlite');
  const previewPort = 4181;
  const corsOrigins = [`http://127.0.0.1:${previewPort}`];
  const jwtSecret = 'phase9-reliability-drill-jwt-secret-key-at-least-32-chars!';

  const serverOpts = {
    nodeEnv: 'test',
    logLevel: 'silent',
    port: 0,
    host: '127.0.0.1',
    dbPath,
    jwtSecret,
    corsOrigins,
    iceMode: 'stun_only',
    stunUrls: ['stun:127.0.0.1:3478'],
    turnUrls: [],
    turnSharedSecret: '',
    turnTtlSeconds: 300,
  };

  let backendCtx = await buildApp(serverOpts);
  await backendCtx.app.listen({ port: 0, host: '127.0.0.1' });
  const boundPort = backendCtx.app.server.address().port;
  const apiUrl = `http://127.0.0.1:${boundPort}`;
  const wsUrl = `ws://127.0.0.1:${boundPort}/ws`;

  const viteBin = path.join(BROWSER_DIR, 'node_modules/vite/bin/vite.js');
  const previewProc = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(previewPort), '--strictPort'],
    { cwd: BROWSER_DIR, stdio: 'ignore' }
  );
  const clientUrl = `http://127.0.0.1:${previewPort}`;

  const hostProc = spawn(LIVE_VERIFY_EXE, ['--serve-cloud', wsUrl, '90', '--dry-run'], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const hostLogs = [];
  let hostId = '';
  let qrUri = '';

  const onHostChunk = (chunk) => {
    const text = chunk.toString('utf8');
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      hostLogs.push(line);
      if (line.startsWith('[HOST_READY] HostId=')) hostId = line.split('=')[1].trim();
      if (line.startsWith('[HOST_READY] QrUri=')) qrUri = line.slice('[HOST_READY] QrUri='.length).trim();
    }
  };
  hostProc.stdout.on('data', onHostChunk);
  hostProc.stderr.on('data', onHostChunk);

  let browser;
  const report = {
    hostId: '',
    initialHostOnline: false,
    hostAutoReconnectedAfterServerRestart: false,
    session1Connected: false,
    browserRefreshCleanedUpSession: false,
    refreshReleasedInputsZero: false,
    session2ReconnectedAfterRefresh: false,
    deviceRevokedMidSessionWsClosed: false,
    revokedDeviceRejectedOnNewRegister: false,
    consoleErrors: [],
    pageErrors: [],
  };

  try {
    await waitForHttp(clientUrl);
    await waitForCondition(() => Boolean(hostId && qrUri), 15000, 100, 'Windows Host READY');
    report.hostId = hostId;
    await waitForCondition(
      () => backendCtx.hub.isDeviceOnline(hostId),
      12000,
      100,
      'Host initial signaling online'
    );
    report.initialHostOnline = true;

    // 1) Simulate Signaling Server restart on same port and verify automatic Windows Host reconnect
    await backendCtx.app.close();
    await new Promise((r) => setTimeout(r, 400));

    backendCtx = await buildApp({ ...serverOpts, port: boundPort });
    await backendCtx.app.listen({ port: boundPort, host: '127.0.0.1' });
    await waitForCondition(
      () => backendCtx.hub.isDeviceOnline(hostId),
      15000,
      150,
      'Windows Host automatic reconnect after signaling server restart'
    );
    report.hostAutoReconnectedAfterServerRestart = true;

    browser = await chromium.launch({
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      headless: true,
      args: ['--no-sandbox', '--use-fake-ui-for-media-stream'],
    });
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => report.pageErrors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') {
        const txt = m.text();
        // Ignore expected HTTP 403 error message when verifying revoked device denial
        if (!txt.includes('403') && !txt.includes('DEVICE_REVOKED') && !txt.includes('Revoked')) {
          report.consoleErrors.push(txt);
        }
      }
    });

    // Register beta user via private-beta invite
    const invite = `sara-beta-rel-${Date.now()}`;
    backendCtx.db.createBetaInvite({
      codeHash: crypto.createHash('sha256').update(invite).digest('hex'),
      invitedEmail: 'reliability@example.com',
      roleGrant: 'tester',
      maxUses: 1,
      expiresAtIso: new Date(Date.now() + 3600_000).toISOString(),
    });

    await page.goto(`${clientUrl}/login`, { waitUntil: 'networkidle' });
    await page.locator('summary').click();
    await page.getByLabel('API Base URL').fill(apiUrl);
    await page.getByLabel('WebSocket Signaling URL').fill(wsUrl);
    await page.getByRole('tab', { name: /Create Account/i }).click();
    await page.getByLabel('Display Name').fill('Reliability Tester');
    await page.getByLabel('Email').fill('reliability@example.com');
    await page.getByLabel('Password (10+ characters)').fill('ReliablePass123!');
    await page.locator('#reg-invite').fill(invite);
    await page.getByRole('button', { name: /Register Account/i }).click();
    await page.waitForURL('**/dashboard');

    // Associate Host with owner
    const owner = backendCtx.db.findUserByEmail('reliability@example.com');
    const hostRecord = backendCtx.db.findDeviceById(hostId);
    if (!hostRecord) throw new Error('Host record missing after restart');
    backendCtx.db.upsertDevice({
      deviceId: hostRecord.deviceId,
      ownerUserId: owner.id,
      deviceName: hostRecord.deviceName,
      platform: 'windows',
      ed25519PubB64u: hostRecord.ed25519PubB64u,
      x25519PubB64u: hostRecord.x25519PubB64u,
      appVersion: hostRecord.appVersion,
    });

    // Pair Browser <-> Host
    await page.getByRole('link', { name: /Pair Device/i }).click();
    await page.waitForURL('**/pair');
    await page.locator('#qr-uri-input').fill(qrUri);
    await page.getByRole('button', { name: /Verify Ed25519 Host Signature/i }).click();
    await page.getByText('Ed25519 Verified').waitFor({ timeout: 5000 });
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /Approve & Trust Windows Host/i }).click();
    await page.getByText(/Trusted link activated/i).waitFor({ timeout: 10000 });

    // Session #1
    await page.getByRole('link', { name: /Dashboard/i }).click();
    await page.waitForURL('**/dashboard');
    await page.getByRole('button', { name: /^Connect$/i }).first().click();
    await page.waitForURL('**/remote/**');
    await page.waitForFunction(
      () => {
        const vid = document.querySelector('video');
        return Boolean(vid && vid.videoWidth > 0 && vid.readyState >= 2);
      },
      { timeout: 20000 }
    );
    report.session1Connected = true;

    // 2) Simulate browser page refresh while holding a key -> verifies pagehide terminates session & releases keys
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(150);
    await page.reload({ waitUntil: 'networkidle' });

    await waitForCondition(
      () => hostLogs.filter((l) => l.includes('[HOST_SESSION] Ended')).length >= 1,
      8000,
      100,
      'Host ended Session #1 on browser refresh (pagehide)'
    );
    report.browserRefreshCleanedUpSession = true;
    report.refreshReleasedInputsZero = hostLogs.some((l) => /ActiveKeys=0 ActiveButtons=None/.test(l));

    // 3) Re-login cleanly and establish Session #2 (verifies host recovery across consecutive sessions)
    await page.waitForURL('**/login');
    await page.locator('summary').click();
    await page.getByLabel('API Base URL').fill(apiUrl);
    await page.getByLabel('WebSocket Signaling URL').fill(wsUrl);
    await page.locator('#login-email').fill('reliability@example.com');
    await page.locator('#login-password').fill('ReliablePass123!');
    await page.getByRole('button', { name: /Sign In to Sara/i }).click();
    await page.waitForURL('**/dashboard');
    await page.getByRole('button', { name: /^Connect$/i }).first().click();
    await page.waitForURL('**/remote/**');
    await page.waitForFunction(
      () => {
        const vid = document.querySelector('video');
        return Boolean(vid && vid.videoWidth > 0 && vid.readyState >= 2);
      },
      { timeout: 20000 }
    );
    report.session2ReconnectedAfterRefresh = true;

    // 4) Revoke browser device mid-session via API and confirm immediate WS disconnect + subsequent block
    const webDevice = backendCtx.db
      .listDevicesByOwner(owner.id)
      .find((d) => d.platform === 'web');
    if (!webDevice) throw new Error('Web device not registered under user');

    const loginRes = await fetch(`${apiUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'reliability@example.com',
        password: 'ReliablePass123!',
      }),
    });
    const { accessToken } = await loginRes.json();

    const revokeRes = await fetch(`${apiUrl}/api/v1/devices/${webDevice.deviceId}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ reason: 'Phase 9 reliability drill revocation' }),
    });
    if (revokeRes.status !== 200) throw new Error(`Expected 200 on revoke, got ${revokeRes.status}`);

    await waitForCondition(
      () => !backendCtx.hub.isDeviceOnline(webDevice.deviceId),
      5000,
      100,
      'WebSocket disconnected upon revocation'
    );
    report.deviceRevokedMidSessionWsClosed = true;

    // Verify revoked device ID cannot re-register via API
    const reRegRes = await fetch(`${apiUrl}/api/v1/devices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        deviceId: webDevice.deviceId,
        deviceName: webDevice.deviceName,
        platform: 'web',
        ed25519Pub: webDevice.ed25519PubB64u,
        x25519Pub: webDevice.x25519PubB64u,
        appVersion: '0.2.0-rc.1',
      }),
    });
    report.revokedDeviceRejectedOnNewRegister = reRegRes.status === 403;

    try {
      hostProc.stdin.write('EXIT\n');
    } catch {
      // ignore
    }
    await new Promise((resolve) => {
      hostProc.once('exit', resolve);
      setTimeout(resolve, 4000);
    });

    console.log(JSON.stringify(report, null, 2));

    if (
      !report.initialHostOnline ||
      !report.hostAutoReconnectedAfterServerRestart ||
      !report.session1Connected ||
      !report.browserRefreshCleanedUpSession ||
      !report.refreshReleasedInputsZero ||
      !report.session2ReconnectedAfterRefresh ||
      !report.deviceRevokedMidSessionWsClosed ||
      !report.revokedDeviceRejectedOnNewRegister ||
      report.consoleErrors.length > 0 ||
      report.pageErrors.length > 0
    ) {
      console.error('--- RELEVANT HOST LOGS ---\n' + hostLogs.slice(-40).join('\n'));
      process.exitCode = 1;
    }
  } finally {
    if (browser) await browser.close();
    previewProc.kill();
    try {
      hostProc.kill();
    } catch {
      // ignore
    }
    await backendCtx.app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
