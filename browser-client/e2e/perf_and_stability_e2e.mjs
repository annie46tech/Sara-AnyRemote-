import { chromium } from 'playwright';
import { execSync, spawn } from 'node:child_process';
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

async function waitForCondition(fn, timeoutMs = 15000, intervalMs = 80, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = await fn();
    if (val) return val;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

function sampleProcMetrics(pid) {
  try {
    const raw = execSync(
      `powershell -NoProfile -Command "$p = Get-Process -Id ${pid}; Write-Output ('{0},{1}' -f [Math]::Round($p.WorkingSet64 / 1MB, 2), [Math]::Round($p.TotalProcessorTime.TotalMilliseconds, 1))"`,
      { encoding: 'utf8' }
    ).trim();
    const [memMb, cpuMs] = raw.split(',').map(Number);
    return { workingSetMb: memMb, totalCpuMs: cpuMs };
  } catch {
    return null;
  }
}

async function benchmarkProfile(opts) {
  const { maxHeight, targetFps, cycles, backendCtx, apiUrl, wsUrl, clientUrl } = opts;
  const hostLogs = [];
  let hostId = '';
  let qrUri = '';

  const hostProc = spawn(
    LIVE_VERIFY_EXE,
    ['--serve-cloud', wsUrl, '120', '--dry-run', '--max-height', String(maxHeight), '--fps', String(targetFps)],
    { stdio: ['pipe', 'pipe', 'pipe'] }
  );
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

  let browser;
  const profileResult = {
    config: `${maxHeight}p@${targetFps}`,
    cyclesRequested: cycles,
    baselineProcess: null,
    postCyclesProcess: null,
    cycles: [],
    consoleErrors: [],
    pageErrors: [],
  };

  try {
    await waitForCondition(() => Boolean(hostId && qrUri), 15000, 80, 'Host READY');
    await waitForCondition(() => backendCtx.hub.isDeviceOnline(hostId), 15000, 80, 'Host online');
    profileResult.baselineProcess = sampleProcMetrics(hostProc.pid);

    browser = await chromium.launch({
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      headless: true,
      args: ['--no-sandbox', '--use-fake-ui-for-media-stream'],
    });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error') profileResult.consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => profileResult.pageErrors.push(e.message));

    const email = `perf-${maxHeight}p-${Date.now()}@example.com`;
    const inviteCode = `sara-beta-perf-${maxHeight}-${Date.now()}`;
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
    await page.getByLabel('Display Name').fill('Perf Benchmark');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password (10+ characters)').fill('PerfStrongPass123!');
    await page.locator('#reg-invite').fill(inviteCode);
    await page.getByRole('button', { name: /Register Account/i }).click();
    await page.waitForURL('**/dashboard');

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

    for (let i = 1; i <= cycles; i++) {
      const endedBefore = hostLogs.filter((l) => l.includes('[HOST_SESSION] Ended')).length;
      const inputsBefore = hostLogs.filter(
        (l) => l.includes('[HOST_INPUT]') && !l.includes('ReleaseAllInputs')
      ).length;

      const tStart = performance.now();
      await page.getByRole('button', { name: /^Connect$/i }).first().click();
      await page.waitForURL('**/remote/**');

      await page.waitForFunction(
        () => {
          const v = document.querySelector('video');
          return Boolean(v && v.videoWidth > 0 && v.readyState >= 2);
        },
        { timeout: 15000 }
      );
      const timeToFirstFrameMs = Math.round(performance.now() - tStart);

      // Measure ~2.2 seconds of live streaming & stats
      await page.waitForTimeout(2200);
      const vidDims = await page.evaluate(() => {
        const v = document.querySelector('video');
        return v ? { width: v.videoWidth, height: v.videoHeight } : null;
      });
      const hudStats = await page.evaluate(() =>
        document.body.innerText
          .split('\n')
          .filter((l) => /FPS|ms|kbps/i.test(l))
          .slice(0, 6)
      );

      // Measure input latency responsiveness proxy (dispatch mouse + click + keyboard -> host log)
      const box = await page.locator('video').boundingBox();
      await page.mouse.move(box.x + box.width * 0.42, box.y + box.height * 0.42);
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
      await page.keyboard.down('KeyC');
      await page.waitForTimeout(120);
      await page.keyboard.up('KeyC');
      await page.waitForTimeout(150);

      const tDisc = performance.now();
      await page.getByRole('button', { name: /Disconnect/i }).click();
      await page.waitForURL('**/dashboard');
      await waitForCondition(
        () => hostLogs.filter((l) => l.includes('[HOST_SESSION] Ended')).length > endedBefore,
        8000,
        50,
        `Cycle ${i} host ended`
      );
      const disconnectMs = Math.round(performance.now() - tDisc);

      const inputsAfter = hostLogs.filter(
        (l) => l.includes('[HOST_INPUT]') && !l.includes('ReleaseAllInputs')
      ).length;
      const latestEndLine = hostLogs.filter((l) => l.includes('[HOST_SESSION] Ended')).slice(-1)[0] ?? '';

      profileResult.cycles.push({
        cycle: i,
        timeToFirstFrameMs,
        disconnectMs,
        videoDimensions: vidDims,
        hudStats,
        inputsDelivered: inputsAfter - inputsBefore,
        cleanHostRelease: /ActiveKeys=0 ActiveButtons=None/.test(latestEndLine),
        procSample: sampleProcMetrics(hostProc.pid),
      });
    }

    profileResult.postCyclesProcess = sampleProcMetrics(hostProc.pid);
    profileResult.hostTelemetryTail = hostLogs.filter((l) => l.includes('[HOST_SESSION] Peer=')).slice(-6);
  } finally {
    if (browser) await browser.close();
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

  return profileResult;
}

async function main() {
  const { buildApp } = await import(pathToFileURL(SIGNALING_DIST).href);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sara-perf-'));
  const dbPath = path.join(tmpDir, 'perf.sqlite');
  const previewPort = 4180;

  const backendCtx = await buildApp({
    nodeEnv: 'test',
    logLevel: 'silent',
    port: 0,
    host: '127.0.0.1',
    dbPath,
    jwtSecret: 'phase7-perf-benchmark-jwt-secret-key-at-least-32-chars!',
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

  try {
    await waitForHttp(clientUrl);
    const p1080 = await benchmarkProfile({
      maxHeight: 1080,
      targetFps: 60,
      cycles: 5,
      backendCtx,
      apiUrl,
      wsUrl,
      clientUrl,
    });
    const p720 = await benchmarkProfile({
      maxHeight: 720,
      targetFps: 30,
      cycles: 2,
      backendCtx,
      apiUrl,
      wsUrl,
      clientUrl,
    });
    console.log(JSON.stringify({ profile1080p60: p1080, profile720p30: p720 }, null, 2));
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
