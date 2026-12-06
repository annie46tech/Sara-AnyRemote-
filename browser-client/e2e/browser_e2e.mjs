import { chromium } from 'playwright';
import { build as esbuild } from 'esbuild';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const BROWSER_DIR = path.resolve(import.meta.dirname, '..');
const SIGNALING_DIST = path.resolve(BROWSER_DIR, '../signaling-server/dist/app.js');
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

async function bundleSimHostScript() {
  const hostEntrySource = `
    import { ed25519, x25519 } from '@noble/curves/ed25519';
    import { deriveDeviceId } from '${BROWSER_DIR.replace(/\\/g, '/')}/src/crypto/identity.ts';
    import { openHpkeBase, sealHpkeBase } from '${BROWSER_DIR.replace(/\\/g, '/')}/src/crypto/hpke.ts';
    import { toBase64Url, fromBase64Url, utf8Decode, utf8Encode } from '${BROWSER_DIR.replace(/\\/g, '/')}/src/crypto/baseCodecs.ts';
    import { decodeWireMessage, encodeWireMessage } from '${BROWSER_DIR.replace(/\\/g, '/')}/src/protocol/wireCodec.ts';

    window.__startSimHost = async function(wsUrl) {
      const edPriv = ed25519.utils.randomPrivateKey();
      const edPub = ed25519.getPublicKey(edPriv);
      const xPriv = x25519.utils.randomPrivateKey();
      const xPub = x25519.getPublicKey(xPriv);
      const hostId = deriveDeviceId(edPub, 'PC');
      const hostName = 'Sim-Win11-Host';
      const receivedInputs = [];
      window.__simHost = { hostId, hostName, edPubB64u: toBase64Url(edPub), xPubB64u: toBase64Url(xPub), receivedInputs, state: 'booting', pc: null, ws: null, qrUri: '' };

      // Create paired offer QR URI matching PairingManager.cs
      const secret = 'simqrsecret123';
      const exp = Math.floor(Date.now() / 1000) + 120;
      const signPayload = 'v1|' + hostId + '|' + toBase64Url(edPub) + '|' + toBase64Url(xPub) + '|' + secret + '|' + exp + '|' + wsUrl;
      const qrSig = toBase64Url(ed25519.sign(utf8Encode(signPayload), edPriv));
      window.__simHost.qrUri = 'anyremote://pair?v=1&hid=' + hostId + '&hname=' + hostName + '&hpub=' + toBase64Url(edPub) + '&hxpub=' + toBase64Url(xPub) + '&code=' + secret + '&mcode=654321&exp=' + exp + '&ctrl=' + encodeURIComponent(wsUrl) + '&sig=' + qrSig;

      // Synthetic animated Windows desktop canvas track
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext('2d');
      let tick = 0;
      setInterval(() => {
        tick++;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, 1280, 720);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(40, 40, 1200, 60);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 28px sans-serif';
        ctx.fillText('Sara Simulated Windows Desktop — Frame ' + tick, 70, 80);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(100, 150, 560, 320);
        ctx.fillStyle = '#34d399';
        ctx.font = '18px monospace';
        ctx.fillText('DTLS-SRTP Active | Events: ' + receivedInputs.length, 130, 220);
      }, 33);
      const desktopStream = canvas.captureStream(30);

      const ws = new WebSocket(wsUrl);
      window.__simHost.ws = ws;

      return new Promise((resolveReady) => {
        ws.onopen = () => {
          ws.send(JSON.stringify({
            type: 'register',
            from: hostId,
            payload: JSON.stringify({
              deviceId: hostId,
              deviceName: hostName,
              platform: 'windows',
              ed25519Pub: toBase64Url(edPub),
              x25519Pub: toBase64Url(xPub),
              appVersion: '0.2.0-beta.1'
            }),
            timestamp: Math.floor(Date.now() / 1000)
          }));
        };

        let peerClientXPub = null;
        let currentSessionId = '';

        ws.onmessage = async (ev) => {
          const env = JSON.parse(String(ev.data));
          if (env.type === 'auth_challenge' && env.nonce) {
            const ts = Math.floor(Date.now() / 1000);
            const sig = toBase64Url(ed25519.sign(utf8Encode('auth|' + hostId + '|' + env.nonce + '|' + ts), edPriv));
            ws.send(JSON.stringify({
              type: 'auth_response',
              from: hostId,
              nonce: env.nonce,
              signature: sig,
              timestamp: ts
            }));
          } else if (env.type === 'auth_ok') {
            window.__simHost.state = 'online';
            resolveReady(window.__simHost);
          } else if (env.type === 'pair_request') {
            ws.send(JSON.stringify({
              type: 'pair_approved',
              from: hostId,
              to: env.from,
              payload: JSON.stringify({ hostId, hostName }),
              timestamp: Math.floor(Date.now() / 1000)
            }));
          } else if (env.type === 'session_offer' && env.sealedPayload) {
            currentSessionId = env.sessionId;
            const ice = env.iceServers || [];
            // Lookup peer X25519 key injected by test harness
            peerClientXPub = fromBase64Url(window.__peerClientXPubB64u);
            const plain = openHpkeBase(xPriv, xPub, fromBase64Url(env.sealedPayload), utf8Encode(currentSessionId));
            const offer = JSON.parse(utf8Decode(plain));

            const pc = new RTCPeerConnection({ iceServers: ice });
            window.__simHost.pc = pc;
            for (const track of desktopStream.getVideoTracks()) {
              pc.addTrack(track, desktopStream);
            }

            pc.ondatachannel = (dcEv) => {
              const dc = dcEv.channel;
              dc.binaryType = 'arraybuffer';
              if (dc.label === 'control') {
                dc.onopen = () => {
                  dc.send(encodeWireMessage({
                    kind: 'ControlJson',
                    json: JSON.stringify({ type: 'session_challenge', sessionId: currentSessionId, nonce: 'sim-sess-nonce-1', hostId })
                  }));
                };
                dc.onmessage = (mEv) => {
                  const decoded = decodeWireMessage(new Uint8Array(mEv.data));
                  if (decoded.kind === 'ControlJson') {
                    const obj = JSON.parse(decoded.json);
                    if (obj.type === 'session_auth') {
                      dc.send(encodeWireMessage({ kind: 'ControlJson', json: JSON.stringify({ type: 'session_ready', hostId }) }));
                      dc.send(encodeWireMessage({
                        kind: 'Telemetry',
                        width: 1280,
                        height: 720,
                        fps: 30,
                        lossPercent: 0.0,
                        bitrateKbps: 2500,
                        rttMs: 4,
                        encodeTimeUs: 1200,
                        isHardwareEncoded: true,
                        isHevc: false
                      }));
                    }
                  } else {
                    receivedInputs.push(decoded);
                  }
                };
              } else if (dc.label === 'mouse-move') {
                dc.onmessage = (mEv) => {
                  receivedInputs.push(decodeWireMessage(new Uint8Array(mEv.data)));
                };
              }
            };

            pc.onicecandidate = (cEv) => {
              if (!cEv.candidate || !cEv.candidate.candidate) return;
              const candJson = JSON.stringify({
                candidate: cEv.candidate.candidate,
                sdpMid: cEv.candidate.sdpMid,
                sdpMLineIndex: cEv.candidate.sdpMLineIndex ?? 0
              });
              const sealed = toBase64Url(sealHpkeBase(peerClientXPub, utf8Encode(candJson), utf8Encode(currentSessionId)));
              const ts = Math.floor(Date.now() / 1000);
              const sig = toBase64Url(ed25519.sign(utf8Encode('ice|' + currentSessionId + '|' + hostId + '|' + sealed + '|' + ts), edPriv));
              ws.send(JSON.stringify({
                type: 'ice_candidate',
                from: hostId,
                to: env.from,
                sessionId: currentSessionId,
                sealedPayload: sealed,
                signature: sig,
                timestamp: ts
              }));
            };

            await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
            const ans = await pc.createAnswer();
            await pc.setLocalDescription(ans);
            const fpMatch = /a=fingerprint:sha-256\\s+([0-9A-Fa-f:]+)/i.exec(ans.sdp || '');
            const fp = fpMatch ? 'sha-256 ' + fpMatch[1].toUpperCase() : '';
            const ansJson = JSON.stringify({ sdpType: 'answer', sdp: ans.sdp, dtlsFingerprint: fp, preferHevc: false });
            const sealedAns = toBase64Url(sealHpkeBase(peerClientXPub, utf8Encode(ansJson), utf8Encode(currentSessionId)));
            const ts = Math.floor(Date.now() / 1000);
            const sig = toBase64Url(ed25519.sign(utf8Encode('answer|' + currentSessionId + '|' + hostId + '|' + sealedAns + '|' + ts), edPriv));
            ws.send(JSON.stringify({
              type: 'session_answer',
              from: hostId,
              to: env.from,
              sessionId: currentSessionId,
              sealedPayload: sealedAns,
              signature: sig,
              timestamp: ts
            }));
          } else if (env.type === 'ice_candidate' && env.sealedPayload && window.__simHost.pc) {
            const plain = openHpkeBase(xPriv, xPub, fromBase64Url(env.sealedPayload), utf8Encode(currentSessionId));
            const cand = JSON.parse(utf8Decode(plain));
            await window.__simHost.pc.addIceCandidate({ candidate: cand.candidate, sdpMid: cand.sdpMid, sdpMLineIndex: cand.sdpMLineIndex });
          } else if (env.type === 'session_terminate') {
            window.__simHost.state = 'terminated_by_client';
            window.__simHost.pc?.close();
          }
        };
      });
    };
  `;

  const res = await esbuild({
    stdin: { contents: hostEntrySource, resolveDir: BROWSER_DIR, loader: 'ts' },
    bundle: true,
    write: false,
    format: 'iife',
  });
  return res.outputFiles[0].text;
}

async function main() {
  const { buildApp } = await import(pathToFileURL(SIGNALING_DIST).href);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sara-e2e-'));
  const dbPath = path.join(tmpDir, 'e2e.sqlite');

  const previewPort = 4176;
  const simBundle = await bundleSimHostScript();
  const simServer = http.createServer((req, res) => {
    if (req.url === '/simhost.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(simBundle);
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><html><body><h1>SimHost</h1><script src="/simhost.js"></script></body></html>');
  });
  await new Promise((resolve) => simServer.listen(0, '127.0.0.1', resolve));
  const simAddr = simServer.address();
  const simUrl = `http://127.0.0.1:${simAddr.port}`;

  const backendCtx = await buildApp({
    nodeEnv: 'test',
    logLevel: 'silent',
    port: 0,
    host: '127.0.0.1',
    dbPath,
    jwtSecret: 'e2e-test-jwt-secret-key-at-least-32-chars!',
    corsOrigins: [`http://127.0.0.1:${previewPort}`, simUrl],
    iceMode: 'turn_ephemeral',
    stunUrls: ['stun:127.0.0.1:3478'],
    turnUrls: ['turns:turn.example.com:5349?transport=tcp'],
    turnSharedSecret: 'e2e-turn-secret-never-exposed-to-browser',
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
  let browser;
  const summary = {
    unauthorizedRedirected: false,
    registeredAndLocalStorageEmpty: false,
    qrPairedWithSas: false,
    turnSecretNeverLeaked: false,
    webrtcVideoRendered: false,
    binaryInputsReceivedCount: 0,
    blurReleasedKeys: false,
    cleanSessionTerminate: false,
    deviceRevokedBlocked: false,
    consoleErrors: [],
    pageErrors: [],
  };

  try {
    await waitForHttp(clientUrl);

    browser = await chromium.launch({
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      headless: true,
      args: ['--no-sandbox', '--disable-gpu', '--use-fake-ui-for-media-stream'],
    });

    // 1. Page B: Simulated Windows Host Peer running real Chromium RTCPeerConnection
    const hostCtx = await browser.newContext();
    const hostPage = await hostCtx.newPage();
    await hostPage.goto(simUrl, { waitUntil: 'load' });
    const simHostInfo = await hostPage.evaluate((u) => window.__startSimHost(u), wsUrl);

    // 2. Page A: Real Browser Client user session
    const userCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await userCtx.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error') summary.consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => summary.pageErrors.push(e.message));

    // Unauthenticated access redirects to /login
    await page.goto(`${clientUrl}/dashboard`, { waitUntil: 'networkidle' });
    summary.unauthorizedRedirected = page.url().includes('/login');

    // Configure local backend endpoints in Login UI & register with single-use beta invite
    const inviteCode = `sara-beta-e2e-${Date.now()}`;
    backendCtx.db.createBetaInvite({
      codeHash: crypto.createHash('sha256').update(inviteCode).digest('hex'),
      invitedEmail: 'browser@example.com',
      roleGrant: 'tester',
      maxUses: 1,
      expiresAtIso: new Date(Date.now() + 3600_000).toISOString(),
    });
    await page.locator('summary').click();
    await page.getByLabel('API Base URL').fill(apiUrl);
    await page.getByLabel('WebSocket Signaling URL').fill(wsUrl);
    await page.getByRole('tab', { name: /Create Account/i }).click();
    await page.getByLabel('Display Name').fill('Browser User');
    await page.getByLabel('Email').fill('browser@example.com');
    await page.getByLabel('Password (10+ characters)').fill('BrowserPass123!');
    await page.locator('#reg-invite').fill(inviteCode);
    await page.getByRole('button', { name: /Register Account/i }).click();
    await page.waitForURL('**/dashboard');

    const lsLen = await page.evaluate(() => window.localStorage.length);
    summary.registeredAndLocalStorageEmpty = lsLen === 0;

    // Bind Simulated Host to the test user in SQLite (simulating "Link to Account" on PC)
    const ownerUser = backendCtx.db.findUserByEmail('browser@example.com');
    backendCtx.db.upsertDevice({
      deviceId: simHostInfo.hostId,
      ownerUserId: ownerUser.id,
      deviceName: simHostInfo.hostName,
      platform: 'windows',
      ed25519PubB64u: simHostInfo.edPubB64u,
      x25519PubB64u: simHostInfo.xPubB64u,
    });

    // Get browser client's X25519 public key so SimHost can HPKE-seal the SDP answer
    const webDev = backendCtx.db.listDevicesByOwner(ownerUser.id).find((d) => d.platform === 'web');
    await hostPage.evaluate((xPub) => {
      window.__peerClientXPubB64u = xPub;
    }, webDev.x25519PubB64u);

    // Pair using real QR URI + Ed25519 verify + 6-digit SAS confirmation
    await page.getByRole('link', { name: /Pair Device/i }).click();
    await page.waitForURL('**/pair');
    await page.locator('#qr-uri-input').fill(simHostInfo.qrUri);
    await page.getByRole('button', { name: /Verify Ed25519 Host Signature/i }).click();
    await page.getByText('Ed25519 Verified').waitFor({ timeout: 5000 });
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: /Approve & Trust Windows Host/i }).click();
    await page.getByText(/Trusted link activated/i).waitFor({ timeout: 10000 });
    summary.qrPairedWithSas = true;

    // Verify TURN shared secret never appears in browser DOM/storage
    const htmlSnapshot = await page.content();
    summary.turnSecretNeverLeaked =
      !htmlSnapshot.includes('e2e-turn-secret-never-exposed-to-browser') &&
      (await page.evaluate(() => window.localStorage.length)) === 0;

    // Navigate back to Dashboard -> Click Connect on online Windows Host
    await page.getByRole('link', { name: /Dashboard/i }).click();
    await page.waitForURL('**/dashboard');
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'browser_01_dashboard.png'), fullPage: true });
    await page.getByRole('button', { name: /^Connect$/i }).first().click();
    await page.waitForURL('**/remote/**');

    // Wait for real WebRTC DTLS-SRTP video stream + DataChannel session_auth!
    await page.waitForFunction(() => {
      const vid = document.querySelector('video');
      return Boolean(vid && vid.videoWidth > 0 && vid.readyState >= 2);
    }, { timeout: 12000 });
    await page.waitForTimeout(1600); // allow stats poller to capture live FPS/bitrate/RTT
    summary.webrtcVideoRendered = true;

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'browser_02_remote_live.png'), fullPage: true });

    // Send real Mouse Move, Click, Wheel, and Key input over WebRTC DataChannels
    const stage = page.locator('video');
    const box = await stage.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 120);
    await page.keyboard.down('KeyA');
    // Trigger window blur to test unconditional held-key safety cleanup
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.waitForTimeout(300);

    const hostInputs = await hostPage.evaluate(() => window.__simHost.receivedInputs);
    summary.binaryInputsReceivedCount = hostInputs.length;
    const hasKeyDown = hostInputs.some((i) => i.kind === 'KeyEvent' && i.virtualKey === 65 && i.isDown === true);
    const hasKeyUp = hostInputs.some((i) => i.kind === 'KeyEvent' && i.virtualKey === 65 && i.isDown === false);
    summary.blurReleasedKeys = hasKeyDown && hasKeyUp;

    // Clean Disconnect sends session_terminate
    await page.getByRole('button', { name: /Disconnect/i }).click();
    await page.waitForURL('**/dashboard');
    await page.waitForTimeout(200);
    summary.cleanSessionTerminate =
      (await hostPage.evaluate(() => window.__simHost.state)) === 'terminated_by_client';

    // Revoke host and verify Dashboard marks Connect disabled
    await page.getByRole('button', { name: /Revoke Sim-Win11-Host/i }).click();
    await page.waitForTimeout(300);
    summary.deviceRevokedBlocked =
      (await page.getByRole('button', { name: /Pair Required|Connect/i }).count()) === 0;

    console.log(JSON.stringify(summary, null, 2));
    if (
      !summary.unauthorizedRedirected ||
      !summary.registeredAndLocalStorageEmpty ||
      !summary.qrPairedWithSas ||
      !summary.turnSecretNeverLeaked ||
      !summary.webrtcVideoRendered ||
      summary.binaryInputsReceivedCount < 4 ||
      !summary.blurReleasedKeys ||
      !summary.cleanSessionTerminate ||
      !summary.deviceRevokedBlocked ||
      summary.consoleErrors.length > 0 ||
      summary.pageErrors.length > 0
    ) {
      process.exitCode = 1;
    }
  } finally {
    if (browser) await browser.close();
    previewProc.kill();
    simServer.close();
    await backendCtx.app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
