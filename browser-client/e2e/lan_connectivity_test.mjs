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

function detectPrimaryLanIpv4() {
  const ifaces = os.networkInterfaces();
  const candidates = [];
  for (const [name, entries] of Object.entries(ifaces)) {
    if (!entries) continue;
    for (const e of entries) {
      if (e.family !== 'IPv4' || e.internal) continue;
      const isVirtual = /vEthernet|Hyper-V|WSL|VirtualBox|VMware|Tailscale|ZeroTier/i.test(name);
      candidates.push({ name, address: e.address, isVirtual });
    }
  }
  candidates.sort((a, b) => Number(a.isVirtual) - Number(b.isVirtual));
  return candidates[0]?.address ?? '127.0.0.1';
}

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

  const lanIp = detectPrimaryLanIpv4();
  const { buildApp } = await import(pathToFileURL(SIGNALING_DIST).href);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sara-phase11-lan-'));
  const dbPath = path.join(tmpDir, 'lan-test.sqlite');
  const previewPort = 4183;
  const clientUrl = `http://127.0.0.1:${previewPort}`;

  const backendCtx = await buildApp({
    nodeEnv: 'test',
    logLevel: 'silent',
    port: 0,
    host: '0.0.0.0',
    dbPath,
    jwtSecret: 'phase11-lan-connectivity-jwt-secret-key-at-least-32-chars!',
    corsOrigins: [clientUrl],
    iceMode: 'stun_only',
    stunUrls: ['stun:stun.l.google.com:19302'],
    turnUrls: [],
    turnSharedSecret: '',
    turnTtlSeconds: 300,
  });
  await backendCtx.app.listen({ port: 0, host: '0.0.0.0' });
  const boundPort = backendCtx.app.server.address().port;
  const apiUrl = `http://${lanIp}:${boundPort}`;
  const wsUrl = `ws://${lanIp}:${boundPort}/ws`;

  const viteBin = path.join(BROWSER_DIR, 'node_modules/vite/bin/vite.js');
  const previewProc = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(previewPort), '--strictPort'],
    { cwd: BROWSER_DIR, stdio: 'ignore' }
  );

  const hostProc = spawn(LIVE_VERIFY_EXE, ['--serve-cloud', wsUrl, '75', '--dry-run'], {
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
  const result = {
    detectedLanIpv4: lanIp,
    signalingEndpoint: wsUrl,
    hostOnlineOverLanIp: false,
    webrtcConnectedOverLan: false,
    hudIcePathLabelShown: '',
    videoDimensions: null,
    cleanTerminateReleasedInputsZero: false,
    consoleErrors: [],
    pageErrors: [],
  };

  try {
    await waitForHttp(clientUrl);
    await waitForCondition(() => Boolean(hostId && qrUri), 15000, 100, 'Windows Host READY');
    try {
      await waitForCondition(
        () => backendCtx.hub.isDeviceOnline(hostId),
        12000,
        100,
        `Host authenticated via LAN IP signaling (${wsUrl})`
      );
    } catch (err) {
      console.error('--- LAN HOST LOGS ---\n' + hostLogs.join('\n'));
      throw err;
    }
    result.hostOnlineOverLanIp = true;

    browser = await chromium.launch({
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      headless: true,
      args: ['--no-sandbox', '--use-fake-ui-for-media-stream'],
    });
    const page = await browser.newPage({ viewport: { width: 1366, height: 860 } });
    page.on('console', (m) => {
      if (m.type() === 'error') result.consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => result.pageErrors.push(e.message));

    const lanInvite = `sara-beta-lan-${Date.now()}`;
    backendCtx.db.createBetaInvite({
      codeHash: crypto.createHash('sha256').update(lanInvite).digest('hex'),
      invitedEmail: 'lan-tester@example.com',
      roleGrant: 'tester',
      maxUses: 1,
      expiresAtIso: new Date(Date.now() + 3600_000).toISOString(),
    });

    await page.goto(`${clientUrl}/login`, { waitUntil: 'networkidle' });
    await page.locator('summary').click();
    await page.getByLabel('API Base URL').fill(apiUrl);
    await page.getByLabel('WebSocket Signaling URL').fill(wsUrl);
    await page.getByRole('tab', { name: /Create Account/i }).click();
    await page.getByLabel('Display Name').fill('LAN Tester');
    await page.getByLabel('Email').fill('lan-tester@example.com');
    await page.getByLabel('Password (10+ characters)').fill('LanStrongPass123!');
    await page.locator('#reg-invite').fill(lanInvite);
    await page.getByRole('button', { name: /Register Account/i }).click();
    try {
      await page.waitForURL('**/dashboard', { timeout: 10000 });
    } catch (navErr) {
      const alertText = await page.locator('[role="alert"]').textContent().catch(() => '');
      console.error('--- LAN REGISTER FAIL ---', { apiUrl, wsUrl, alertText, consoleErrors: result.consoleErrors });
      throw navErr;
    }

    const owner = backendCtx.db.findUserByEmail('lan-tester@example.com');
    const hostRecord = backendCtx.db.findDeviceById(hostId);
    backendCtx.db.upsertDevice({
      deviceId: hostRecord.deviceId,
      ownerUserId: owner.id,
      deviceName: hostRecord.deviceName,
      platform: 'windows',
      ed25519PubB64u: hostRecord.ed25519PubB64u,
      x25519PubB64u: hostRecord.x25519PubB64u,
      appVersion: hostRecord.appVersion,
    });

    await page.getByRole('link', { name: /Pair Device/i }).click();
    await page.waitForURL('**/pair');
    await page.locator('#qr-uri-input').fill(qrUri);
    await page.getByRole('button', { name: /Verify Ed25519 Host Signature/i }).click();
    await page.getByText('Ed25519 Verified').waitFor({ timeout: 5000 });
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /Approve & Trust Windows Host/i }).click();
    await page.getByText(/Trusted link activated/i).waitFor({ timeout: 10000 });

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
    await page.waitForFunction(
      () => /(Direct LAN \(host\)|P2P STUN \(srflx\)|TURN Relay \(relay\))/.test(document.body.innerText),
      { timeout: 6000 }
    ).catch(() => {});
    result.webrtcConnectedOverLan = true;
    result.videoDimensions = await page.evaluate(() => {
      const vid = document.querySelector('video');
      return vid ? { width: vid.videoWidth, height: vid.videoHeight } : null;
    });
    result.hudIcePathLabelShown = await page.evaluate(() => {
      const m = document.body.innerText.match(/(Direct LAN \(host\)|P2P STUN \(srflx\)|TURN Relay \(relay\))/);
      return m ? m[0] : '';
    });

    await page.getByRole('button', { name: /Disconnect/i }).click();
    await page.waitForURL('**/dashboard');
    await waitForCondition(
      () => hostLogs.some((l) => l.includes('[HOST_SESSION] Ended')),
      8000,
      100,
      'Host ended LAN session'
    );
    result.cleanTerminateReleasedInputsZero = hostLogs.some((l) =>
      /ActiveKeys=0 ActiveButtons=None/.test(l)
    );

    try {
      hostProc.stdin.write('EXIT\n');
    } catch {
      // ignore
    }
    await new Promise((resolve) => {
      hostProc.once('exit', resolve);
      setTimeout(resolve, 4000);
    });

    console.log(JSON.stringify(result, null, 2));
    if (
      !result.hostOnlineOverLanIp ||
      !result.webrtcConnectedOverLan ||
      !result.hudIcePathLabelShown ||
      !result.cleanTerminateReleasedInputsZero ||
      result.consoleErrors.length > 0 ||
      result.pageErrors.length > 0
    ) {
      console.error('--- RELEVANT HOST LOGS ---\n' + hostLogs.slice(-30).join('\n'));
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
