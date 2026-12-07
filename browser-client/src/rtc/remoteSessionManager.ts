import {
  fromBase64Url,
  toBase64Url,
  utf8Decode,
  utf8Encode,
} from '../crypto/baseCodecs';
import { openHpkeBase, sealHpkeBase } from '../crypto/hpke';
import {
  signUtf8Base64Url,
  verifyEd25519,
  type BrowserDeviceIdentity,
} from '../crypto/identity';
import {
  decodeWireMessage,
  encodeWireMessage,
  RemoteMouseButton,
} from '../protocol/wireCodec';
import type { IceServerDescriptor } from '../api/saraApi';

export type RtcSessionPhase =
  | 'idle'
  | 'connecting_signaling'
  | 'authenticating_signaling'
  | 'negotiating_webrtc'
  | 'dtls_connecting'
  | 'authenticating_session'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

export interface RtcTelemetryStats {
  width: number;
  height: number;
  fps: number;
  bitrateKbps: number;
  rttMs: number;
  lossPercent: number;
  dtlsVerified: boolean;
  isTurnRelayed: boolean;
  icePathLabel?: string;
  isHardwareEncoded: boolean;
  connectionQuality: 'excellent' | 'good' | 'fair' | 'poor';
}

export function classifySessionError(rawMessage: string, hasTurnServer: boolean): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('turn relay required')) return rawMessage;
  if (lower.includes('rtcp') && lower.includes('not expose')) return rawMessage;
  if (lower.includes('peer_offline') || lower.includes('target_unavailable') || lower.includes('offline')) {
    return 'Host offline — Windows Host is not connected to signaling.';
  }
  if (lower.includes('no_trust_link') || lower.includes('not paired') || lower.includes('unpaired')) {
    return 'Pairing required / Device not trusted — pair this browser with the Windows Host first.';
  }
  if (lower.includes('device_revoked') || lower.includes('revoked')) {
    return 'Device not trusted — this browser identity or trust link was revoked.';
  }
  if (lower.includes('401') || lower.includes('auth') || lower.includes('unauthorized') || lower.includes('expired')) {
    return 'Authentication failed — sign in again or verify browser identity.';
  }
  if (lower.includes('failed to reach') || lower.includes('signaling') || lower.includes('websocket')) {
    return 'Server unavailable — could not reach the configured signaling endpoint.';
  }
  if ((lower.includes('webrtc') || lower.includes('ice')) && !hasTurnServer) {
    return 'TURN relay required but unavailable — direct P2P/STUN could not traverse NAT and no free TURN relay is configured.';
  }
  return rawMessage;
}

export function resolveIcePathFromStats(stats: RTCStatsReport): {
  rttMs: number | null;
  isTurnRelayed: boolean;
  icePathLabel: string;
} {
  let rttMs: number | null = null;
  let selectedPairId: string | null = null;
  let chosenLocalId: string | null = null;
  let chosenRemoteId: string | null = null;

  stats.forEach((report) => {
    const r = report as unknown as Record<string, unknown>;
    if (report.type === 'transport' && typeof r.selectedCandidatePairId === 'string') {
      selectedPairId = r.selectedCandidatePairId;
    }
  });

  const activePair = selectedPairId
    ? (stats.get(selectedPairId) as Record<string, unknown> | undefined)
    : undefined;
  if (activePair) {
    if (typeof activePair.currentRoundTripTime === 'number') {
      rttMs = Math.round(activePair.currentRoundTripTime * 1000);
    }
    if (typeof activePair.localCandidateId === 'string') chosenLocalId = activePair.localCandidateId;
    if (typeof activePair.remoteCandidateId === 'string') chosenRemoteId = activePair.remoteCandidateId;
  }

  if (!chosenLocalId && !chosenRemoteId) {
    stats.forEach((report) => {
      const r = report as unknown as Record<string, unknown>;
      if (report.type === 'candidate-pair' && (r.nominated === true || r.state === 'succeeded')) {
        if (rttMs === null && typeof r.currentRoundTripTime === 'number') {
          rttMs = Math.round(r.currentRoundTripTime * 1000);
        }
        if (!chosenLocalId && typeof r.localCandidateId === 'string') {
          chosenLocalId = r.localCandidateId;
        }
        if (!chosenRemoteId && typeof r.remoteCandidateId === 'string') {
          chosenRemoteId = r.remoteCandidateId;
        }
      }
    });
  }

  if (!chosenLocalId && !chosenRemoteId) {
    return { rttMs, isTurnRelayed: false, icePathLabel: 'Negotiating' };
  }

  const localCand = chosenLocalId ? (stats.get(chosenLocalId) as Record<string, unknown> | undefined) : undefined;
  const remoteCand = chosenRemoteId ? (stats.get(chosenRemoteId) as Record<string, unknown> | undefined) : undefined;
  const localType = String(localCand?.candidateType ?? '');
  const remoteType = String(remoteCand?.candidateType ?? '');

  if (localType === 'relay' || remoteType === 'relay') {
    return { rttMs, isTurnRelayed: true, icePathLabel: 'TURN Relay (relay)' };
  }
  if (localType === 'srflx' || remoteType === 'srflx') {
    return { rttMs, isTurnRelayed: false, icePathLabel: 'P2P STUN (srflx)' };
  }
  if (localType === 'prflx' || remoteType === 'prflx') {
    return { rttMs, isTurnRelayed: false, icePathLabel: 'Peer Reflexive (prflx)' };
  }
  if (localType === 'host' || remoteType === 'host') {
    return { rttMs, isTurnRelayed: false, icePathLabel: 'Direct LAN (host)' };
  }
  return { rttMs, isTurnRelayed: false, icePathLabel: 'Negotiating' };
}

export interface SignalingEnvelopeWire {
  type: string;
  from?: string;
  to?: string;
  sessionId?: string;
  nonce?: string;
  signature?: string;
  sealedPayload?: string;
  payload?: string;
  iceServers?: IceServerDescriptor[];
  timestamp: number;
}

export interface TargetHostKeys {
  hostId: string;
  hostName: string;
  ed25519PubB64u: string;
  x25519PubB64u: string;
}

export interface BrowserSessionCallbacks {
  onPhaseChanged: (phase: RtcSessionPhase, detail: string) => void;
  onRemoteStream: (stream: MediaStream | null) => void;
  onStatsUpdated: (stats: RtcTelemetryStats) => void;
  onClipboardReceived?: (text: string) => void;
}

export function extractDtlsFingerprint(sdp: string): string | null {
  const m = /a=fingerprint:sha-256\s+([0-9A-Fa-f:]+)/i.exec(sdp);
  return m ? `sha-256 ${m[1].toUpperCase()}` : null;
}

export function normalizeDtlsFingerprint(fp: string): string {
  return fp.trim().toLowerCase().replace(/^sha-256\s+/, '');
}

export function buildRtcIceServers(
  serverDescriptors: IceServerDescriptor[],
  fallbackStunUrls: string[]
): RTCIceServer[] {
  const out: RTCIceServer[] = [];
  const seen = new Set<string>();
  for (const d of serverDescriptors) {
    if (!d.urls || d.urls.length === 0) continue;
    out.push({
      urls: d.urls.length === 1 ? d.urls[0] : d.urls,
      ...(d.username ? { username: d.username } : {}),
      ...(d.credential ? { credential: d.credential } : {}),
    });
    for (const u of d.urls) seen.add(u);
  }
  for (const stun of fallbackStunUrls) {
    if (stun && !seen.has(stun)) {
      out.push({ urls: stun });
      seen.add(stun);
    }
  }
  return out;
}

export class BrowserRemoteSessionManager {
  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private controlDc: RTCDataChannel | null = null;
  private mouseMoveDc: RTCDataChannel | null = null;
  private statsTimer: number | null = null;
  private approvalHintTimer: number | null = null;
  private negotiationTimeoutTimer: number | null = null;
  private hasTurnServer = false;
  private sessionId = '';
  private sessionReady = false;
  private intentionallyClosed = false;
  private remoteDescSet = false;
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  private heldKeys = new Set<string>();
  private heldButtons = new Set<RemoteMouseButton>();
  private mouseSeq = 0;

  private lastHostTelemetry: {
    width: number;
    height: number;
    fps: number;
    bitrateKbps: number;
    rttMs: number;
    lossPercent: number;
    isHardwareEncoded: boolean;
  } = {
    width: 0,
    height: 0,
    fps: 0,
    bitrateKbps: 0,
    rttMs: 0,
    lossPercent: 0,
    isHardwareEncoded: false,
  };
  private dtlsVerified = false;
  private lastBytes = 0;
  private lastStatsAt = Date.now();

  constructor(
    private readonly identity: BrowserDeviceIdentity,
    private readonly host: TargetHostKeys,
    private readonly callbacks: BrowserSessionCallbacks
  ) {}

  get isSessionReady(): boolean {
    return this.sessionReady;
  }

  get heldKeyCount(): number {
    return this.heldKeys.size + this.heldButtons.size;
  }

  async connect(params: {
    signalingWsUrl: string;
    iceServers: IceServerDescriptor[];
    fallbackStunUrls: string[];
  }): Promise<void> {
    this.intentionallyClosed = false;
    this.sessionReady = false;
    this.remoteDescSet = false;
    this.pendingRemoteCandidates = [];
    this.sessionId = toBase64Url(crypto.getRandomValues(new Uint8Array(12)));

    this.callbacks.onPhaseChanged('connecting_signaling', `Connecting to signaling for ${this.host.hostName}...`);
    await this.openAndAuthenticateSignaling(params.signalingWsUrl);

    if (typeof RTCPeerConnection === 'undefined') {
      throw new Error(
        'This browser environment does not expose WebRTC (RTCPeerConnection). Use Chrome, Edge, Firefox, or Apple Safari.'
      );
    }

    this.callbacks.onPhaseChanged('negotiating_webrtc', 'Negotiating WebRTC DTLS-SRTP channels...');
    const rtcIce = buildRtcIceServers(params.iceServers, params.fallbackStunUrls);
    this.hasTurnServer = rtcIce.some((s) => {
      const list = Array.isArray(s.urls) ? s.urls : [s.urls];
      return list.some((u) => /^turns?:/i.test(u));
    });
    const pc = new RTCPeerConnection({ iceServers: rtcIce });
    this.pc = pc;

    // Pre-create DataChannels matching Host & Mobile contract before createOffer()
    this.controlDc = pc.createDataChannel('control', { ordered: true });
    this.mouseMoveDc = pc.createDataChannel('mouse-move', { ordered: false, maxRetransmits: 0 });
    this.attachControlChannel(this.controlDc);

    const transceiver = pc.addTransceiver('video', { direction: 'recvonly' });
    this.preferH264Codec(transceiver);

    pc.ontrack = (ev) => {
      if (ev.track.kind !== 'video') return;
      const stream = ev.streams[0] ?? new MediaStream([ev.track]);
      this.callbacks.onRemoteStream(stream);
    };

    pc.onicecandidate = (ev) => {
      if (!ev.candidate || !ev.candidate.candidate) return;
      void this.sendSealedIceCandidate(ev.candidate);
    };

    pc.onconnectionstatechange = () => {
      if (this.intentionallyClosed) return;
      switch (pc.connectionState) {
        case 'connected':
          this.dtlsVerified = true;
          break;
        case 'disconnected':
          this.releaseAllHeldInputs();
          this.callbacks.onPhaseChanged('reconnecting', 'Network interrupted — attempting ICE restart...');
          void this.requestIceRestart();
          break;
        case 'failed':
          this.releaseAllHeldInputs();
          this.callbacks.onPhaseChanged(
            'error',
            classifySessionError('WebRTC ICE connection failed.', this.hasTurnServer)
          );
          break;
        case 'closed':
          this.releaseAllHeldInputs();
          this.callbacks.onPhaseChanged('disconnected', 'Session terminated cleanly.');
          break;
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (this.intentionallyClosed) return;
      if (pc.iceConnectionState === 'failed') {
        this.releaseAllHeldInputs();
        this.callbacks.onPhaseChanged(
          'error',
          classifySessionError('WebRTC ICE connection failed.', this.hasTurnServer)
        );
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    const fp = extractDtlsFingerprint(offer.sdp ?? '') ?? '';
    await this.sendSignedSdpEnvelope('session_offer', 'offer', {
      sdpType: 'offer',
      sdp: offer.sdp ?? '',
      dtlsFingerprint: fp,
      preferHevc: false,
    });

    this.callbacks.onPhaseChanged('dtls_connecting', 'Waiting for Windows Host SDP answer...');
    this.clearNegotiationTimers();
    this.approvalHintTimer = window.setTimeout(() => {
      if (!this.intentionallyClosed && !this.remoteDescSet) {
        this.callbacks.onPhaseChanged(
          'dtls_connecting',
          'Host awaiting approval — confirm session on Windows Host if prompted...'
        );
      }
    }, 3_500);
    this.negotiationTimeoutTimer = window.setTimeout(() => {
      if (!this.intentionallyClosed && !this.remoteDescSet) {
        this.releaseAllHeldInputs();
        this.callbacks.onPhaseChanged(
          'error',
          'Timed out waiting for Windows Host response. Confirm Sara Host is online and paired.'
        );
      }
    }, 20_000);
    this.startStatsPoller();
  }

  private openAndAuthenticateSignaling(wsUrl: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;
      let settled = false;

      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('Signaling connection timed out.'));
          ws.close();
        }
      }, 10_000);

      ws.onopen = () => {
        this.callbacks.onPhaseChanged('authenticating_signaling', 'Authenticating WEB device identity...');
        ws.send(
          JSON.stringify({
            type: 'register',
            from: this.identity.deviceId,
            payload: JSON.stringify({
              deviceId: this.identity.deviceId,
              deviceName: 'Sara Web Browser',
              platform: 'web',
              ed25519Pub: this.identity.ed25519PubB64Url,
              x25519Pub: this.identity.x25519PubB64Url,
              appVersion: '0.2.0-rc.2',
            }),
            timestamp: Math.floor(Date.now() / 1000),
          })
        );
      };

      ws.onmessage = async (event) => {
        try {
          const env = JSON.parse(String(event.data)) as SignalingEnvelopeWire;
          if (env.type === 'auth_challenge' && env.nonce) {
            const ts = Math.floor(Date.now() / 1000);
            const sig = signUtf8Base64Url(
              this.identity,
              `auth|${this.identity.deviceId}|${env.nonce}|${ts}`
            );
            ws.send(
              JSON.stringify({
                type: 'auth_response',
                from: this.identity.deviceId,
                nonce: env.nonce,
                signature: sig,
                timestamp: ts,
              })
            );
            return;
          }

          if (env.type === 'auth_ok') {
            if (!settled) {
              settled = true;
              window.clearTimeout(timer);
              resolve();
            }
            return;
          }

          if (env.type === 'error') {
            const detail = env.payload ? (JSON.parse(env.payload) as { message?: string; code?: string }) : {};
            const rawMsg = detail.message ?? detail.code ?? 'Signaling rejected request.';
            const msg = classifySessionError(`${detail.code ?? ''} ${rawMsg}`.trim(), this.hasTurnServer);
            if (!settled) {
              settled = true;
              window.clearTimeout(timer);
              reject(new Error(msg));
            } else {
              this.callbacks.onPhaseChanged('error', msg);
            }
            return;
          }

          await this.handleSignalingEnvelope(env);
        } catch (err) {
          this.callbacks.onPhaseChanged(
            'error',
            err instanceof Error ? err.message : 'Signaling handling failed.'
          );
        }
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          reject(new Error('Failed to reach signaling WebSocket endpoint.'));
        }
      };

      ws.onclose = () => {
        if (!this.intentionallyClosed && settled) {
          this.releaseAllHeldInputs();
          this.callbacks.onPhaseChanged('disconnected', 'Signaling socket closed.');
        }
      };
    });
  }

  private async handleSignalingEnvelope(env: SignalingEnvelopeWire): Promise<void> {
    const pc = this.pc;
    if (!pc) return;
    const hostEdPub = fromBase64Url(this.host.ed25519PubB64u);

    if (env.type === 'session_rejected' || env.type === 'session_terminate') {
      this.clearNegotiationTimers();
      this.releaseAllHeldInputs();
      const reason = env.payload
        ? ((JSON.parse(env.payload) as { reason?: string }).reason ?? 'Session terminated by host.')
        : 'Session terminated by host.';
      this.callbacks.onPhaseChanged(env.type === 'session_rejected' ? 'error' : 'disconnected', reason);
      await this.disconnect(false);
      return;
    }

    if (env.type === 'session_answer' && env.sealedPayload && env.signature) {
      this.clearNegotiationTimers();
      const signed = `answer|${env.sessionId}|${env.from}|${env.sealedPayload}|${env.timestamp}`;
      if (!verifyEd25519(hostEdPub, utf8Encode(signed), fromBase64Url(env.signature))) {
        throw new Error('Host Ed25519 signature verification failed on session_answer.');
      }
      const plain = openHpkeBase(
        this.identity.x25519PrivateKey,
        this.identity.x25519PublicKey,
        fromBase64Url(env.sealedPayload),
        utf8Encode(this.sessionId)
      );
      const ans = JSON.parse(utf8Decode(plain)) as { sdp: string; dtlsFingerprint: string };
      const sdpFp = normalizeDtlsFingerprint(extractDtlsFingerprint(ans.sdp) ?? '');
      const sealedFp = normalizeDtlsFingerprint(ans.dtlsFingerprint ?? '');
      if (sealedFp && sdpFp && sdpFp !== sealedFp) {
        throw new Error('Answer DTLS fingerprint does not match HPKE-sealed fingerprint.');
      }

      await pc.setRemoteDescription({ type: 'answer', sdp: ans.sdp });
      this.remoteDescSet = true;
      for (const cand of this.pendingRemoteCandidates) {
        await pc.addIceCandidate(cand);
      }
      this.pendingRemoteCandidates = [];
      this.dtlsVerified = Boolean(sealedFp && sdpFp === sealedFp);
      this.callbacks.onPhaseChanged('authenticating_session', 'Completing DataChannel auth handshake...');
      return;
    }

    if (env.type === 'ice_candidate' && env.sealedPayload && env.signature) {
      const signed = `ice|${env.sessionId}|${env.from}|${env.sealedPayload}|${env.timestamp}`;
      if (!verifyEd25519(hostEdPub, utf8Encode(signed), fromBase64Url(env.signature))) return;
      const plain = openHpkeBase(
        this.identity.x25519PrivateKey,
        this.identity.x25519PublicKey,
        fromBase64Url(env.sealedPayload),
        utf8Encode(this.sessionId)
      );
      const cand = JSON.parse(utf8Decode(plain)) as {
        candidate: string;
        sdpMid?: string;
        sdpMLineIndex: number;
      };
      if (!cand.candidate) return;
      const normalized = cand.candidate.startsWith('a=') ? cand.candidate.slice(2) : cand.candidate;
      const rtcCand: RTCIceCandidateInit = {
        candidate: normalized,
        sdpMid: cand.sdpMid || String(cand.sdpMLineIndex),
        sdpMLineIndex: cand.sdpMLineIndex,
      };
      if (this.remoteDescSet) {
        await pc.addIceCandidate(rtcCand);
      } else {
        this.pendingRemoteCandidates.push(rtcCand);
      }
    }
  }

  private attachControlChannel(dc: RTCDataChannel): void {
    dc.binaryType = 'arraybuffer';
    dc.onmessage = (event) => {
      if (!(event.data instanceof ArrayBuffer)) return;
      const msg = decodeWireMessage(new Uint8Array(event.data));
      if (msg.kind === 'ControlJson') {
        const doc = JSON.parse(msg.json) as {
          type: string;
          nonce?: string;
          text?: string;
        };
        if (doc.type === 'session_challenge' && doc.nonce) {
          const sig = signUtf8Base64Url(
            this.identity,
            `session|${this.sessionId}|${this.identity.deviceId}|${doc.nonce}`
          );
          this.sendControl(
            encodeWireMessage({
              kind: 'ControlJson',
              json: JSON.stringify({ type: 'session_auth', signature: sig }),
            })
          );
        } else if (doc.type === 'session_ready') {
          this.sessionReady = true;
          this.callbacks.onPhaseChanged('connected', `Connected to ${this.host.hostName}`);
        } else if (doc.type === 'clipboard_sync' && typeof doc.text === 'string') {
          this.callbacks.onClipboardReceived?.(doc.text);
        }
      } else if (msg.kind === 'Telemetry') {
        this.lastHostTelemetry = {
          width: msg.width,
          height: msg.height,
          fps: msg.fps,
          bitrateKbps: msg.bitrateKbps,
          rttMs: msg.rttMs,
          lossPercent: msg.lossPercent,
          isHardwareEncoded: msg.isHardwareEncoded,
        };
      }
    };

    dc.onclose = () => {
      this.sessionReady = false;
      this.releaseAllHeldInputs();
    };
  }

  sendMouseAbs(x: number, y: number, buttonMask = 0): void {
    if (!this.sessionReady || this.mouseMoveDc?.readyState !== 'open') return;
    this.mouseSeq += 1;
    const pkt = encodeWireMessage({
      kind: 'MouseAbs',
      x,
      y,
      buttonMask,
      seq: this.mouseSeq,
    });
    this.mouseMoveDc.send(pkt);
  }

  sendMouseRel(dx: number, dy: number, buttonMask = 0): void {
    if (!this.sessionReady || this.mouseMoveDc?.readyState !== 'open') return;
    this.mouseSeq += 1;
    this.mouseMoveDc.send(
      encodeWireMessage({
        kind: 'MouseRel',
        dx,
        dy,
        buttonMask,
        seq: this.mouseSeq,
      })
    );
  }

  sendMouseButton(
    button: RemoteMouseButton,
    isDown: boolean,
    coords?: { x: number; y: number }
  ): void {
    if (!this.sessionReady) return;
    if (isDown) this.heldButtons.add(button);
    else this.heldButtons.delete(button);

    this.sendControl(
      encodeWireMessage({
        kind: 'MouseButton',
        button,
        isDown,
        hasNormalizedCoords: Boolean(coords),
        clickCount: 1,
        x: coords?.x ?? 0,
        y: coords?.y ?? 0,
      })
    );
  }

  sendWheel(dx: number, dy: number): void {
    if (!this.sessionReady) return;
    this.sendControl(encodeWireMessage({ kind: 'MouseWheel', dx, dy }));
  }

  sendKey(params: {
    vk: number;
    scanCode: number;
    isDown: boolean;
    isExtended: boolean;
    modifiers: number;
  }): void {
    if (!this.sessionReady) return;
    const keyTag = `${params.vk}:${params.scanCode}:${params.isExtended ? 1 : 0}`;
    if (params.isDown) this.heldKeys.add(keyTag);
    else this.heldKeys.delete(keyTag);

    this.sendControl(
      encodeWireMessage({
        kind: 'KeyEvent',
        virtualKey: params.vk,
        scanCode: params.scanCode,
        isDown: params.isDown,
        isExtended: params.isExtended,
        useScanCode: params.scanCode !== 0,
        modifiers: params.modifiers,
      })
    );
  }

  sendUnicodeText(text: string): void {
    if (!this.sessionReady || !text) return;
    this.sendControl(encodeWireMessage({ kind: 'UnicodeText', text }));
  }

  sendQualityRequest(maxHeight: number, fps: number): void {
    if (!this.sessionReady) return;
    this.sendControl(
      encodeWireMessage({
        kind: 'ControlJson',
        json: JSON.stringify({ type: 'quality_request', maxHeight, fps, auto: true }),
      })
    );
  }

  /**
   * Unconditionally releases every held key and mouse button cleanly upon blur,
   * fullscreen exit, visibility change, or session disconnection.
   */
  releaseAllHeldInputs(): void {
    for (const btn of Array.from(this.heldButtons)) {
      this.sendControl(
        encodeWireMessage({
          kind: 'MouseButton',
          button: btn,
          isDown: false,
          hasNormalizedCoords: false,
          clickCount: 1,
          x: 0,
          y: 0,
        })
      );
    }
    this.heldButtons.clear();

    for (const keyTag of Array.from(this.heldKeys)) {
      const [vkStr, scanStr, extStr] = keyTag.split(':');
      this.sendControl(
        encodeWireMessage({
          kind: 'KeyEvent',
          virtualKey: Number(vkStr),
          scanCode: Number(scanStr),
          isDown: false,
          isExtended: extStr === '1',
          useScanCode: Number(scanStr) !== 0,
          modifiers: 0,
        })
      );
    }
    this.heldKeys.clear();
  }

  async requestIceRestart(): Promise<void> {
    if (!this.pc || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.releaseAllHeldInputs();
    this.pc.restartIce();
    const offer = await this.pc.createOffer({ iceRestart: true });
    await this.pc.setLocalDescription(offer);
    const fp = extractDtlsFingerprint(offer.sdp ?? '') ?? '';
    await this.sendSignedSdpEnvelope('ice_restart', 'ice_restart', {
      sdpType: 'offer',
      sdp: offer.sdp ?? '',
      dtlsFingerprint: fp,
      preferHevc: false,
    });
  }

  private clearNegotiationTimers(): void {
    if (this.approvalHintTimer !== null) {
      window.clearTimeout(this.approvalHintTimer);
      this.approvalHintTimer = null;
    }
    if (this.negotiationTimeoutTimer !== null) {
      window.clearTimeout(this.negotiationTimeoutTimer);
      this.negotiationTimeoutTimer = null;
    }
  }

  async disconnect(notifyHost = true): Promise<void> {
    this.intentionallyClosed = true;
    this.clearNegotiationTimers();
    this.releaseAllHeldInputs();
    this.sessionReady = false;

    if (notifyHost && this.ws && this.ws.readyState === WebSocket.OPEN && this.sessionId) {
      try {
        this.ws.send(
          JSON.stringify({
            type: 'session_terminate',
            from: this.identity.deviceId,
            to: this.host.hostId,
            sessionId: this.sessionId,
            timestamp: Math.floor(Date.now() / 1000),
          })
        );
      } catch {
        // ignore
      }
    }

    if (this.statsTimer !== null) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    try {
      this.controlDc?.close();
      this.mouseMoveDc?.close();
      this.pc?.close();
      this.ws?.close();
    } catch {
      // ignore
    }
    this.controlDc = null;
    this.mouseMoveDc = null;
    this.pc = null;
    this.ws = null;
    this.callbacks.onRemoteStream(null);
    if (notifyHost) {
      this.callbacks.onPhaseChanged('disconnected', 'Disconnected cleanly.');
    }
  }

  private sendControl(bytes: Uint8Array): void {
    if (this.controlDc?.readyState === 'open') {
      this.controlDc.send(bytes);
    }
  }

  private async sendSignedSdpEnvelope(
    type: string,
    prefix: string,
    payload: { sdpType: string; sdp: string; dtlsFingerprint: string; preferHevc: boolean }
  ): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const hostXPub = fromBase64Url(this.host.x25519PubB64u);
    const sealed = sealHpkeBase(
      hostXPub,
      utf8Encode(JSON.stringify(payload)),
      utf8Encode(this.sessionId)
    );
    const sealedB64 = toBase64Url(sealed);
    const ts = Math.floor(Date.now() / 1000);
    const sig = signUtf8Base64Url(
      this.identity,
      `${prefix}|${this.sessionId}|${this.identity.deviceId}|${sealedB64}|${ts}`
    );

    this.ws.send(
      JSON.stringify({
        type,
        from: this.identity.deviceId,
        to: this.host.hostId,
        sessionId: this.sessionId,
        sealedPayload: sealedB64,
        signature: sig,
        timestamp: ts,
      })
    );
  }

  private async sendSealedIceCandidate(cand: RTCIceCandidate): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const hostXPub = fromBase64Url(this.host.x25519PubB64u);
    const candJson = JSON.stringify({
      candidate: cand.candidate,
      sdpMid: cand.sdpMid,
      sdpMLineIndex: cand.sdpMLineIndex ?? 0,
    });
    const sealed = sealHpkeBase(hostXPub, utf8Encode(candJson), utf8Encode(this.sessionId));
    const sealedB64 = toBase64Url(sealed);
    const ts = Math.floor(Date.now() / 1000);
    const sig = signUtf8Base64Url(
      this.identity,
      `ice|${this.sessionId}|${this.identity.deviceId}|${sealedB64}|${ts}`
    );

    this.ws.send(
      JSON.stringify({
        type: 'ice_candidate',
        from: this.identity.deviceId,
        to: this.host.hostId,
        sessionId: this.sessionId,
        sealedPayload: sealedB64,
        signature: sig,
        timestamp: ts,
      })
    );
  }

  private preferH264Codec(transceiver: RTCRtpTransceiver): void {
    try {
      const caps = RTCRtpReceiver.getCapabilities('video');
      if (!caps?.codecs || typeof transceiver.setCodecPreferences !== 'function') return;
      const h264 = caps.codecs.filter((c) => c.mimeType.toLowerCase() === 'video/h264');
      const rest = caps.codecs.filter((c) => c.mimeType.toLowerCase() !== 'video/h264');
      if (h264.length > 0) {
        transceiver.setCodecPreferences([...h264, ...rest]);
      }
    } catch {
      // Codec preference hint not supported in all browsers
    }
  }

  private startStatsPoller(): void {
    this.statsTimer = window.setInterval(async () => {
      if (!this.pc) return;
      try {
        const stats = await this.pc.getStats();
        let fps = this.lastHostTelemetry.fps;
        let width = this.lastHostTelemetry.width;
        let height = this.lastHostTelemetry.height;
        let bitrateKbps = this.lastHostTelemetry.bitrateKbps;
        const iceInfo = resolveIcePathFromStats(stats);
        let rttMs = iceInfo.rttMs ?? this.lastHostTelemetry.rttMs;
        const isTurnRelayed = iceInfo.isTurnRelayed;

        const now = Date.now();
        const elapsedSec = Math.max(0.5, (now - this.lastStatsAt) / 1000);

        stats.forEach((report) => {
          if (report.type === 'inbound-rtp' && report.kind === 'video') {
            if (typeof report.framesPerSecond === 'number') fps = Math.round(report.framesPerSecond);
            if (typeof report.frameWidth === 'number') width = report.frameWidth;
            if (typeof report.frameHeight === 'number') height = report.frameHeight;
            if (typeof report.bytesReceived === 'number' && this.lastBytes > 0) {
              bitrateKbps = Math.round(((report.bytesReceived - this.lastBytes) * 8) / elapsedSec / 1000);
            }
            if (typeof report.bytesReceived === 'number') this.lastBytes = report.bytesReceived;
          }
        });
        this.lastStatsAt = now;

        const quality: RtcTelemetryStats['connectionQuality'] =
          rttMs <= 40 && this.lastHostTelemetry.lossPercent < 1
            ? 'excellent'
            : rttMs <= 100
              ? 'good'
              : rttMs <= 200
                ? 'fair'
                : 'poor';

        this.callbacks.onStatsUpdated({
          width,
          height,
          fps,
          bitrateKbps,
          rttMs,
          lossPercent: this.lastHostTelemetry.lossPercent,
          dtlsVerified: this.dtlsVerified,
          isTurnRelayed,
          icePathLabel: iceInfo.icePathLabel,
          isHardwareEncoded: this.lastHostTelemetry.isHardwareEncoded,
          connectionQuality: quality,
        });
      } catch {
        // Ignore transient stats errors
      }
    }, 1500);
  }
}

export interface WsPairRequestParams {
  wsUrl: string;
  identity: BrowserDeviceIdentity;
  hostId: string;
  pairingSecret: string;
  clientName?: string;
  timeoutMs?: number;
}

/**
 * Sends a cryptographic WebSocket `pair_request` to an online Windows Host so its local DPAPI trust store
 * authorizes subsequent WebRTC session offers from this browser identity.
 */
export function sendWsPairRequest(params: WsPairRequestParams): Promise<'approved' | 'timeout'> {
  const {
    wsUrl,
    identity,
    hostId,
    pairingSecret,
    clientName = 'Sara Web Browser',
    timeoutMs = 5000,
  } = params;

  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let done = false;

    const timer = window.setTimeout(() => {
      if (done) return;
      done = true;
      try {
        ws.close();
      } catch {
        // ignore
      }
      resolve('timeout');
    }, timeoutMs);

    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // ignore
      }
      fn();
    };

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'register',
          from: identity.deviceId,
          payload: JSON.stringify({
            deviceId: identity.deviceId,
            deviceName: clientName,
            platform: 'web',
            ed25519Pub: identity.ed25519PubB64Url,
            x25519Pub: identity.x25519PubB64Url,
            appVersion: '0.2.0-rc.2',
          }),
          timestamp: Math.floor(Date.now() / 1000),
        })
      );
    };

    ws.onmessage = (ev) => {
      try {
        const env = JSON.parse(String(ev.data)) as SignalingEnvelopeWire;
        if (env.type === 'auth_challenge' && env.nonce) {
          const ts = Math.floor(Date.now() / 1000);
          const authSig = signUtf8Base64Url(
            identity,
            `auth|${identity.deviceId}|${env.nonce}|${ts}`
          );
          ws.send(
            JSON.stringify({
              type: 'auth_response',
              from: identity.deviceId,
              nonce: env.nonce,
              signature: authSig,
              timestamp: ts,
            })
          );
          return;
        }

        if (env.type === 'auth_ok') {
          const ts = Math.floor(Date.now() / 1000);
          const pairMsg = `pair-req|${hostId}|${identity.deviceId}|${identity.x25519PubB64Url}|${pairingSecret}|${ts}`;
          const pairSig = signUtf8Base64Url(identity, pairMsg);
          ws.send(
            JSON.stringify({
              type: 'pair_request',
              from: identity.deviceId,
              to: hostId,
              payload: JSON.stringify({
                clientName,
                platform: 'web',
                ed25519Pub: identity.ed25519PubB64Url,
                x25519Pub: identity.x25519PubB64Url,
                pairingSecret,
                signature: pairSig,
                timestamp: ts,
              }),
              timestamp: ts,
            })
          );
          return;
        }

        if (env.type === 'pair_approved' && env.from === hostId) {
          finish(() => resolve('approved'));
          return;
        }

        if (env.type === 'pair_rejected' && env.from === hostId) {
          let reason = 'Pairing declined on Windows Host.';
          if (env.payload) {
            try {
              const p = JSON.parse(env.payload) as { reason?: string };
              if (p.reason) reason = p.reason;
            } catch {
              // ignore
            }
          }
          finish(() => reject(new Error(reason)));
          return;
        }

        if (env.type === 'error' && env.payload) {
          if (env.payload.includes('PEER_OFFLINE') || env.payload.includes('TARGET_UNAVAILABLE')) {
            finish(() => resolve('timeout'));
          }
        }
      } catch {
        // ignore transient JSON parse errors
      }
    };

    ws.onerror = () => {
      finish(() => resolve('timeout'));
    };
  });
}
