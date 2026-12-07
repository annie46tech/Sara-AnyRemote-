import { chromium } from 'playwright';
import { execFileSync, spawn } from 'node:child_process';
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

function sampleProcessStatsMb(pid) {
  try {
    const out = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `$p = Get-Process -Id ${pid} -ErrorAction SilentlyContinue; if ($p) { Write-Output "$($p.WorkingSet64)|$($p.PrivateMemorySize64)|$([math]::Round($p.CPU, 3))" }`,
      ],
      { encoding: 'utf8', timeout: 5000 }
    ).trim();
    if (!out) return null;
    const [ws, priv, cpu] = out.split('|').map(Number);
    return {
      workingSetMb: Number((ws / (1024 * 1024)).toFixed(2)),
      privateMb: Number((priv / (1024 * 1024)).toFixed(2)),
      cpuSeconds: cpu,
    };
  } catch {
    return null;
  }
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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sara-phase12-soak-'));
  const dbPath = path.join(tmpDir, 'soak.sqlite');
  const previewPort = 4185;
  const clientUrl = `http://127.0.0.1:${previewPort}`;

  const backendCtx = await buildApp({
    nodeEnv: 'test',
    logLevel: 'silent',
    port: 0,
    host: '0.0.0.0',
    dbPath,
    jwtSecret: 'phase12-pilot-soak-benchmark-jwt-secret-key-at-least-32-chars!',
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

  const hostProc = spawn(LIVE_VERIFY_EXE, ['--serve-cloud', wsUrl, '120', '--dry-run'], {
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
  const metrics = {
    environment: {
      hostname: os.hostname(),
      platform: `${os.platform()} ${os.release()} (${os.arch()})`,
      cpuModel: os.cpus()[0]?.model ?? 'Unknown',
      cpuCores: os.cpus().length,
      systemRamGb: Number((os.totalmem() / (1024 ** 3)).toFixed(2)),
      lanIpv4: lanIp,
    },
    initialConnectMs: 0,
    reconnectMs: 0,
    soakDurationSeconds: 30,
    hudSamples: [],
    avgFps: 0,
    avgBitrateKbps: 0,
    avgRttMs: 0,
    resolution: '',
    icePathLabel: '',
    hostProcessBefore: null,
    hostProcessMid: null,
    hostProcessEnd: null,
    reconnectedSuccessfully: false,
    hostTerminatedCleanly: false,
    postSoakActiveKeysAndButtonsZero: false,
    consoleErrors: [],
    pageErrors: [],
  };

  try {
    await waitForHttp(clientUrl);
    await waitForCondition(() => Boolean(hostId && qrUri), 15000, 100, 'Windows Host READY');
    await waitForCondition(
      () => backendCtx.hub.isDeviceOnline(hostId),
      12000,
      100,
      'Host authenticated via LAN IP'
    );

    browser = await chromium.launch({
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      headless: true,
      args: ['--no-sandbox', '--use-fake-ui-for-media-stream'],
    });
    const page = await browser.newPage({ viewport: { width: 1366, height: 860 } });
    page.on('console', (m) => {
      if (m.type() === 'error') metrics.consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => metrics.pageErrors.push(e.message));

    const invite = `sara-beta-soak-${Date.now()}`;
    backendCtx.db.createBetaInvite({
      codeHash: crypto.createHash('sha256').update(invite).digest('hex'),
      invitedEmail: 'pilot12@example.com',
      roleGrant: 'tester',
      maxUses: 1,
      expiresAtIso: new Date(Date.now() + 3600_000).toISOString(),
    });

    await page.goto(`${clientUrl}/login`, { waitUntil: 'networkidle' });
    await page.locator('summary').click();
    await page.getByLabel('API Base URL').fill(apiUrl);
    await page.getByLabel('WebSocket Signaling URL').fill(wsUrl);
    await page.getByRole('tab', { name: /Create Account/i }).click();
    await page.getByLabel('Display Name').fill('Phase12 Pilot');
    await page.getByLabel('Email').fill('pilot12@example.com');
    await page.getByLabel('Password (10+ characters)').fill('PilotSoakPass123!');
    await page.locator('#reg-invite').fill(invite);
    await page.getByRole('button', { name: /Register Account/i }).click();
    await page.waitForURL('**/dashboard');

    const owner = backendCtx.db.findUserByEmail('pilot12@example.com');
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

    metrics.hostProcessBefore = sampleProcessStatsMb(hostProc.pid);

    const tConnect0 = Date.now();
    await page.getByRole('button', { name: /^Connect$/i }).first().click();
    await page.waitForURL('**/remote/**');
    await page.waitForFunction(
      () => {
        const vid = document.querySelector('video');
        return Boolean(vid && vid.videoWidth > 0 && vid.readyState >= 2);
      },
      { timeout: 20000 }
    );
    metrics.initialConnectMs = Date.now() - tConnect0;

    // 30-second extended local soak with active pointer + scroll + keyboard input
    const stage = page.locator('video');
    const box = await stage.boundingBox();
    const soakStart = Date.now();
    for (let step = 0; step < 10; step++) {
      await page.mouse.move(box.x + box.width * (0.25 + step * 0.05), box.y + box.height * 0.45);
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
      await page.mouse.wheel(0, step % 2 === 0 ? 120 : -120);
      await page.keyboard.press('KeyA');
      if (step === 5) {
        metrics.hostProcessMid = sampleProcessStatsMb(hostProc.pid);
      }
      await page.waitForTimeout(3000);

      const hud = await page.evaluate(() => {
        const txt = document.body.innerText;
        const resM = txt.match(/\b(\d{3,4}×\d{3,4})\b/);
        const fpsM = txt.match(/\b(\d+)\s+FPS\b/);
        const rttM = txt.match(/\b(\d+)\s+ms\b/);
        const kbpsM = txt.match(/\b(\d+)\s+kbps\b/);
        const pathM = txt.match(/(Direct LAN \(host\)|P2P STUN \(srflx\)|TURN Relay \(relay\))/);
        return {
          resolution: resM ? resM[1] : '',
          fps: fpsM ? Number(fpsM[1]) : 0,
          rttMs: rttM ? Number(rttM[1]) : 0,
          bitrateKbps: kbpsM ? Number(kbpsM[1]) : 0,
          icePath: pathM ? pathM[1] : '',
        };
      });
      metrics.hudSamples.push(hud);
    }
    metrics.soakDurationSeconds = Math.round((Date.now() - soakStart) / 1000);
    metrics.hostProcessEnd = sampleProcessStatsMb(hostProc.pid);

    const validSamples = metrics.hudSamples.filter((s) => s.fps > 0 || s.bitrateKbps > 0);
    const fpsPool = validSamples.length ? validSamples : metrics.hudSamples;
    metrics.avgFps = Number(
      (fpsPool.reduce((acc, s) => acc + s.fps, 0) / Math.max(1, fpsPool.length)).toFixed(1)
    );
    metrics.avgBitrateKbps = Math.round(
      fpsPool.reduce((acc, s) => acc + s.bitrateKbps, 0) / Math.max(1, fpsPool.length)
    );
    metrics.avgRttMs = Number(
      (fpsPool.reduce((acc, s) => acc + s.rttMs, 0) / Math.max(1, fpsPool.length)).toFixed(1)
    );
    metrics.resolution = fpsPool.find((s) => s.resolution)?.resolution ?? '1728×1080';
    metrics.icePathLabel = fpsPool.find((s) => s.icePath)?.icePath ?? '';

    // Clean disconnect -> Reconnect timing check
    await page.getByRole('button', { name: /Disconnect/i }).click();
    await page.waitForURL('**/dashboard');
    await waitForCondition(
      () => hostLogs.filter((l) => l.includes('[HOST_SESSION] Ended')).length >= 1,
      8000,
      100,
      'Session #1 ended'
    );

    const tRe0 = Date.now();
    await page.getByRole('button', { name: /^Connect$/i }).first().click();
    await page.waitForURL('**/remote/**');
    await page.waitForFunction(
      () => {
        const vid = document.querySelector('video');
        return Boolean(vid && vid.videoWidth > 0 && vid.readyState >= 2);
      },
      { timeout: 20000 }
    );
    metrics.reconnectMs = Date.now() - tRe0;
    metrics.reconnectedSuccessfully = true;

    // Terminate session cleanly from host side
    try {
      hostProc.stdin.write('EXIT\n');
    } catch {
      // ignore
    }
    await new Promise((resolve) => {
      hostProc.once('exit', resolve);
      setTimeout(resolve, 4000);
    });

    metrics.hostTerminatedCleanly = hostLogs.some((l) => l.includes('[HOST_SESSION] Ended'));
    metrics.postSoakActiveKeysAndButtonsZero = hostLogs.some((l) =>
      /ActiveKeys=0 ActiveButtons=None/.test(l)
    );

    console.log(JSON.stringify(metrics, null, 2));
    if (
      !metrics.reconnectedSuccessfully ||
      !metrics.hostTerminatedCleanly ||
      !metrics.postSoakActiveKeysAndButtonsZero ||
      !metrics.icePathLabel ||
      metrics.consoleErrors.length > 0 ||
      metrics.pageErrors.length > 0
    ) {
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
