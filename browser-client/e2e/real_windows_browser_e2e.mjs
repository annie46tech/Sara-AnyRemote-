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
const ARTIFACT_DIR = 'C:/Users/ishan/.gemini/antigravity/brain/f6ded255-a1bd-4b54-8735-ccfddac4dffe';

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

async function waitForCondition(fn, timeoutMs = 15000, intervalMs = 150, label = 'condition') {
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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sara-real-e2e-'));
  const dbPath = path.join(tmpDir, 'real-e2e.sqlite');

  const previewPort = 4178;
  const backendCtx = await buildApp({
    nodeEnv: 'test',
    logLevel: 'silent',
    port: 0,
    host: '127.0.0.1',
    dbPath,
    jwtSecret: 'phase6-real-windows-e2e-jwt-secret-key-at-least-32-chars!',
    corsOrigins: [`http://127.0.0.1:${previewPort}`],
    iceMode: 'stun_only',
    stunUrls: ['stun:127.0.0.1:3478'],
    turnUrls: [],
    turnSharedSecret: '',
    turnTtlSeconds: 300,
  });
  await backendCtx.app.listen({ port: 0, host: '127.0.0.1' });
  const addr = backendCtx.app.server.address();
  const apiUrl = `http://127.0.0.1:${addr.port}`;
  const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

  const viteBin = path.join(BROWSER_DIR, 'node_modules/vite/bin/vite.js');
  const previewProc = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(previewPort), '--strictPort'],
    { cwd: BROWSER_DIR, stdio: 'ignore' }
  );
  const clientUrl = `http://127.0.0.1:${previewPort}`;

  // Launch REAL Windows Host C# binary connected via Cloud Signaling WebSocket
  const hostProc = spawn(LIVE_VERIFY_EXE, ['--serve-cloud', wsUrl, '75', '--dry-run'], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const hostLogs = [];
  let hostId = '';
  let qrUri = '';
  let manualCode = '';

  const onHostChunk = (chunk) => {
    const text = chunk.toString('utf8');
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      hostLogs.push(line);
      if (line.startsWith('[HOST_READY] HostId=')) hostId = line.split('=')[1].trim();
      if (line.startsWith('[HOST_READY] ManualCode=')) manualCode = line.split('=')[1].trim();
      if (line.startsWith('[HOST_READY] QrUri=')) qrUri = line.slice('[HOST_READY] QrUri='.length).trim();
    }
  };
  hostProc.stdout.on('data', onHostChunk);
  hostProc.stderr.on('data', onHostChunk);

  let browser;
  const summary = {
    realHostId: '',
    realHostOnlineOnSignaling: false,
    qrPairedWithRealHost: false,
    hostAcceptedPairRequest: false,
    webrtcConnectedAndVideoRendered: false,
    videoDimensions: null,
    browserTelemetrySample: null,
    hostSessionTelemetry: null,
    hostReceivedBinaryInputs: [],
    blurTriggeredReleaseAllInputs: false,
    cleanDisconnectEndedHostSession: false,
    postDisconnectActiveKeysAndButtonsZero: false,
    consoleErrors: [],
    pageErrors: [],
  };

  try {
    await waitForHttp(clientUrl);
    await waitForCondition(() => Boolean(hostId && qrUri), 15000, 100, 'Windows Host READY');
    summary.realHostId = hostId;

    try {
      await waitForCondition(
        () => backendCtx.hub.isDeviceOnline(hostId),
        12000,
        100,
        'Windows Host authenticated on signaling-server'
      );
    } catch (e) {
      console.error('--- HOST LOGS AT AUTH TIMEOUT ---\n' + hostLogs.join('\n'));
      throw e;
    }
    summary.realHostOnlineOnSignaling = true;

    browser = await chromium.launch({
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      headless: true,
      args: ['--no-sandbox', '--use-fake-ui-for-media-stream'],
    });

    const userCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await userCtx.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error') summary.consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => summary.pageErrors.push(e.message));

    const realInvite = `sara-beta-real-${Date.now()}`;
    backendCtx.db.createBetaInvite({
      codeHash: crypto.createHash('sha256').update(realInvite).digest('hex'),
      invitedEmail: 'phase6-real@example.com',
      roleGrant: 'tester',
      maxUses: 1,
      expiresAtIso: new Date(Date.now() + 3600_000).toISOString(),
    });
    await page.goto(`${clientUrl}/login`, { waitUntil: 'networkidle' });
    await page.locator('summary').click();
    await page.getByLabel('API Base URL').fill(apiUrl);
    await page.getByLabel('WebSocket Signaling URL').fill(wsUrl);
    await page.getByRole('tab', { name: /Create Account/i }).click();
    await page.getByLabel('Display Name').fill('Phase6 Auditor');
    await page.getByLabel('Email').fill('phase6-real@example.com');
    await page.getByLabel('Password (10+ characters)').fill('Phase6StrongPass!');
    await page.locator('#reg-invite').fill(realInvite);
    await page.getByRole('button', { name: /Register Account/i }).click();
    await page.waitForURL('**/dashboard');

    // Associate the real Windows Host device record with the logged-in user (simulating "Link Account")
    const owner = backendCtx.db.findUserByEmail('phase6-real@example.com');
    const hostRecord = backendCtx.db.findDeviceById(hostId);
    if (!hostRecord) throw new Error(`Windows host ${hostId} missing from SQLite`);
    backendCtx.db.upsertDevice({
      deviceId: hostRecord.deviceId,
      ownerUserId: owner.id,
      deviceName: hostRecord.deviceName,
      platform: 'windows',
      ed25519PubB64u: hostRecord.ed25519PubB64u,
      x25519PubB64u: hostRecord.x25519PubB64u,
      appVersion: hostRecord.appVersion,
    });

    // Pair Browser <-> REAL Windows Host using real QR URI + SAS + WS pair_request -> pair_approved
    await page.getByRole('link', { name: /Pair Device/i }).click();
    await page.waitForURL('**/pair');
    await page.locator('#qr-uri-input').fill(qrUri);
    await page.getByRole('button', { name: /Verify Ed25519 Host Signature/i }).click();
    await page.getByText('Ed25519 Verified').waitFor({ timeout: 5000 });
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /Approve & Trust Windows Host/i }).click();
    await page.getByText(/Trusted link activated/i).waitFor({ timeout: 10000 });
    summary.qrPairedWithRealHost = true;
    summary.hostAcceptedPairRequest = hostLogs.some((l) => l.includes('[HOST_PAIR_APPROVE]'));

    // Connect from Dashboard to REAL Windows Host
    await page.getByRole('link', { name: /Dashboard/i }).click();
    await page.waitForURL('**/dashboard');
    await page.getByRole('button', { name: /^Connect$/i }).first().click();
    await page.waitForURL('**/remote/**');

    // Wait for real WGC screen capture -> H.264 encode -> SIPSorcery SRTP -> Chrome WebRTC <video>
    try {
      await page.waitForFunction(
        () => {
          const vid = document.querySelector('video');
          return Boolean(vid && vid.videoWidth > 0 && vid.readyState >= 2);
        },
        { timeout: 20000 }
      );
    } catch (waitErr) {
      const uiSnapshot = await page.evaluate(() => document.body.innerText);
      await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase6_debug_stuck.png'), fullPage: true });
      console.error('--- HOST LOGS ON VIDEO WAIT FAILURE ---\n' + hostLogs.join('\n'));
      console.error('--- BROWSER UI TEXT ---\n' + uiSnapshot);
      console.error('--- BROWSER CONSOLE/PAGE ERRORS ---', summary.consoleErrors, summary.pageErrors);
      throw waitErr;
    }
    await page.waitForTimeout(2000);
    summary.webrtcConnectedAndVideoRendered = true;
    summary.videoDimensions = await page.evaluate(() => {
      const vid = document.querySelector('video');
      return vid ? { width: vid.videoWidth, height: vid.videoHeight } : null;
    });

    summary.browserTelemetrySample = await page.evaluate(() => {
      return document.body.innerText
        .split('\n')
        .filter((l) => /fps|kbps|ms|DTLS|HW|H\.264|x\d{3,4}/i.test(l))
        .slice(0, 10);
    });

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase6_real_win_browser.png'), fullPage: true });

    // Send real pointer move, click, scroll wheel, held key, and blur release over DataChannels
    const stage = page.locator('video');
    const box = await stage.boundingBox();
    await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.45);
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.mouse.wheel(0, 120);
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(150);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.waitForTimeout(400);

    // Clean Disconnect -> verifies HostSessionCoordinator handles session_terminate + ReleaseAllInputs
    await page.getByRole('button', { name: /Disconnect/i }).click();
    await page.waitForURL('**/dashboard');

    await waitForCondition(
      () => hostLogs.some((l) => l.includes('[HOST_SESSION] Ended')),
      8000,
      100,
      'Host session ended on disconnect'
    );
    summary.cleanDisconnectEndedHostSession = true;

    try {
      hostProc.stdin.write('EXIT\n');
    } catch {
      // ignore
    }
    await new Promise((resolve) => {
      hostProc.once('exit', resolve);
      setTimeout(resolve, 4000);
    });

    summary.hostSessionTelemetry = hostLogs.filter((l) => l.includes('[HOST_SESSION] Peer='));
    summary.hostReceivedBinaryInputs = hostLogs
      .filter((l) => l.includes('[HOST_INPUT]'))
      .slice(0, 30);
    summary.blurTriggeredReleaseAllInputs = hostLogs.some((l) => l.includes('ReleaseAllInputs invoked'));
    summary.postDisconnectActiveKeysAndButtonsZero = hostLogs.some((l) =>
      /ActiveKeys=0 ActiveButtons=None/.test(l)
    );

    console.log(JSON.stringify(summary, null, 2));
    console.log('--- HOST MANUAL CODE ---', manualCode);
    if (
      !summary.realHostOnlineOnSignaling ||
      !summary.qrPairedWithRealHost ||
      !summary.hostAcceptedPairRequest ||
      !summary.webrtcConnectedAndVideoRendered ||
      !summary.blurTriggeredReleaseAllInputs ||
      !summary.cleanDisconnectEndedHostSession ||
      !summary.postDisconnectActiveKeysAndButtonsZero ||
      summary.hostReceivedBinaryInputs.length === 0 ||
      summary.consoleErrors.length > 0 ||
      summary.pageErrors.length > 0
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
