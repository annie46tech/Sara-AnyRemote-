import { chromium, firefox, webkit } from 'playwright';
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

async function waitForCondition(fn, timeoutMs = 12000, intervalMs = 150, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = await fn();
    if (val) return val;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const TARGETS = [
  {
    id: 'chromium-chrome',
    label: 'Google Chrome (Chromium)',
    launch: () =>
      chromium.launch({
        executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        headless: true,
        args: ['--no-sandbox', '--use-fake-ui-for-media-stream'],
      }),
  },
  {
    id: 'chromium-edge',
    label: 'Microsoft Edge (Chromium)',
    launch: () =>
      chromium.launch({
        executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        headless: true,
        args: ['--no-sandbox', '--use-fake-ui-for-media-stream'],
      }),
  },
  {
    id: 'firefox',
    label: 'Mozilla Firefox 159 (Playwright)',
    launch: () =>
      firefox.launch({
        headless: true,
        firefoxUserPrefs: {
          'media.navigator.permission.disabled': true,
        },
      }),
  },
  {
    id: 'webkit',
    label: 'WebKit 27.2 (Playwright)',
    launch: () => webkit.launch({ headless: true }),
  },
];

async function runBrowserTarget(target, backendCtx, apiUrl, wsUrl, clientUrl) {
  const result = {
    browser: target.id,
    label: target.label,
    userAgent: '',
    loginAndAuth: false,
    dashboard: false,
    qrPairingAndSas: false,
    webrtcConnected: false,
    liveVideoRendered: false,
    videoDimensions: null,
    mouseAndKeyboardInput: false,
    sessionTermination: false,
    reconnection: false,
    browserRefreshAuthReset: false,
    failureStage: null,
    failureDetail: null,
    consoleErrors: [],
    pageErrors: [],
    hostSessionLogs: [],
  };

  let hostProc;
  let browser;
  const hostLogs = [];
  let hostId = '';
  let qrUri = '';

  try {
    hostProc = spawn(LIVE_VERIFY_EXE, ['--serve-cloud', wsUrl, '65', '--dry-run'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const onChunk = (chunk) => {
      for (const line of chunk.toString('utf8').split(/\r?\n/)) {
        if (!line.trim()) continue;
        hostLogs.push(line);
        if (line.startsWith('[HOST_READY] HostId=')) hostId = line.split('=')[1].trim();
        if (line.startsWith('[HOST_READY] QrUri=')) qrUri = line.slice('[HOST_READY] QrUri='.length).trim();
      }
    };
    hostProc.stdout.on('data', onChunk);
    hostProc.stderr.on('data', onChunk);

    await waitForCondition(() => Boolean(hostId && qrUri), 15000, 100, 'Host READY');
    await waitForCondition(
      () => backendCtx.hub.isDeviceOnline(hostId),
      15000,
      100,
      'Host authenticated on signaling'
    );

    browser = await target.launch();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error') result.consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => result.pageErrors.push(e.message));
    result.userAgent = await page.evaluate(() => navigator.userAgent);

    const email = `compat-${target.id}-${Date.now()}@example.com`;
    const inviteCode = `sara-beta-${target.id}-${Date.now()}`;
    backendCtx.db.createBetaInvite({
      codeHash: crypto.createHash('sha256').update(inviteCode).digest('hex'),
      invitedEmail: email,
      roleGrant: 'tester',
      maxUses: 1,
      expiresAtIso: new Date(Date.now() + 3600_000).toISOString(),
    });
    await page.goto(`${clientUrl}/login`, { waitUntil: 'networkidle' });
    await page.locator('summary').click();
    await page.getByLabel('API Base URL').fill(apiUrl);
    await page.getByLabel('WebSocket Signaling URL').fill(wsUrl);
    await page.getByRole('tab', { name: /Create Account/i }).click();
    await page.getByLabel('Display Name').fill(`Compat ${target.id}`);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password (10+ characters)').fill('CompatStrongPass123!');
    await page.locator('#reg-invite').fill(inviteCode);
    await page.getByRole('button', { name: /Register Account/i }).click();
    await page.waitForURL('**/dashboard', { timeout: 10000 });
    result.loginAndAuth = (await page.evaluate(() => window.localStorage.length)) === 0;
    result.dashboard = true;

    const owner = backendCtx.db.findUserByEmail(email);
    const hostRec = backendCtx.db.findDeviceById(hostId);
    backendCtx.db.upsertDevice({
      deviceId: hostRec.deviceId,
      ownerUserId: owner.id,
      deviceName: hostRec.deviceName,
      platform: 'windows',
      ed25519PubB64u: hostRec.ed25519PubB64u,
      x25519PubB64u: hostRec.x25519PubB64u,
      appVersion: hostRec.appVersion,
    });

    // QR Pairing + SAS
    await page.getByRole('link', { name: /Pair Device/i }).click();
    await page.waitForURL('**/pair');
    await page.locator('#qr-uri-input').fill(qrUri);
    await page.getByRole('button', { name: /Verify Ed25519 Host Signature/i }).click();
    await page.getByText('Ed25519 Verified').waitFor({ timeout: 5000 });
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /Approve & Trust Windows Host/i }).click();
    await page.getByText(/Trusted link activated/i).waitFor({ timeout: 10000 });
    result.qrPairingAndSas = hostLogs.some((l) => l.includes('[HOST_PAIR_APPROVE]'));

    // Connect -> WebRTC + Video + Input -> Disconnect -> Reconnect
    await page.getByRole('link', { name: /Dashboard/i }).click();
    await page.waitForURL('**/dashboard');
    await page.getByRole('button', { name: /^Connect$/i }).first().click();
    await page.waitForURL('**/remote/**');

    try {
      await page.waitForFunction(
        () => {
          const v = document.querySelector('video');
          return Boolean(v && v.videoWidth > 0 && v.readyState >= 2);
        },
        { timeout: 16000 }
      );
      result.webrtcConnected = true;
      result.liveVideoRendered = true;
      result.videoDimensions = await page.evaluate(() => {
        const v = document.querySelector('video');
        return v ? { width: v.videoWidth, height: v.videoHeight } : null;
      });
    } catch (vidErr) {
      const uiTxt = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 320));
      result.failureStage = 'webrtc_video_render';
      result.failureDetail = `${vidErr.message} | UI: ${uiTxt}`;
      await page.screenshot({ path: path.join(ARTIFACT_DIR, `phase7_compat_${target.id}.png`), fullPage: true });
      return result;
    }

    await page.screenshot({ path: path.join(ARTIFACT_DIR, `phase7_compat_${target.id}.png`), fullPage: true });

    const beforeCount = hostLogs.filter((l) => l.includes('[HOST_INPUT]') && !l.includes('ReleaseAllInputs')).length;
    const box = await page.locator('video').boundingBox();
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.keyboard.press('KeyB');
    await page.waitForTimeout(300);
    const afterCount = hostLogs.filter((l) => l.includes('[HOST_INPUT]') && !l.includes('ReleaseAllInputs')).length;
    result.mouseAndKeyboardInput = afterCount > beforeCount;

    // Session termination
    await page.getByRole('button', { name: /Disconnect/i }).click();
    await page.waitForURL('**/dashboard');
    await waitForCondition(
      () => hostLogs.some((l) => l.includes('[HOST_SESSION] Ended')),
      8000,
      100,
      'Host session ended'
    );
    result.sessionTermination = true;

    // Reconnect (Cycle 2)
    await page.getByRole('button', { name: /^Connect$/i }).first().click();
    await page.waitForURL('**/remote/**');
    await page.waitForFunction(
      () => {
        const v = document.querySelector('video');
        return Boolean(v && v.videoWidth > 0 && v.readyState >= 2);
      },
      { timeout: 15000 }
    );
    result.reconnection = true;

    // Browser refresh while active -> clean redirect to /login (no stored tokens) & Host ends session
    await page.reload({ waitUntil: 'networkidle' });
    result.browserRefreshAuthReset = page.url().includes('/login');
  } catch (err) {
    result.failureStage = result.failureStage ?? 'exception';
    result.failureDetail = result.failureDetail ?? (err instanceof Error ? err.message : String(err));
  } finally {
    result.hostSessionLogs = hostLogs.filter((l) => l.includes('[HOST_SESSION] Peer=')).slice(0, 6);
    if (browser) await browser.close();
    if (hostProc) {
      try {
        hostProc.stdin.write('EXIT\n');
      } catch {}
      await new Promise((r) => {
        hostProc.once('exit', r);
        setTimeout(() => {
          try {
            hostProc.kill();
          } catch {}
          r();
        }, 2500);
      });
    }
  }

  return result;
}

async function main() {
  const { buildApp } = await import(pathToFileURL(SIGNALING_DIST).href);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sara-compat-'));
  const dbPath = path.join(tmpDir, 'compat.sqlite');
  const previewPort = 4179;

  const backendCtx = await buildApp({
    nodeEnv: 'test',
    logLevel: 'silent',
    port: 0,
    host: '127.0.0.1',
    dbPath,
    jwtSecret: 'phase7-browser-compat-matrix-jwt-secret-key-at-least-32-chars!',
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

  const report = [];
  try {
    await waitForHttp(clientUrl);
    for (const target of TARGETS) {
      console.error(`[Compat] Running ${target.label}...`);
      const res = await runBrowserTarget(target, backendCtx, apiUrl, wsUrl, clientUrl);
      report.push(res);
    }
    console.log(JSON.stringify(report, null, 2));
  } finally {
    previewProc.kill();
    await backendCtx.app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
