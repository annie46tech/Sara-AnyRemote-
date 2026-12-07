import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Keyboard,
  Maximize2,
  Minimize2,
  MousePointerClick,
  PhoneOff,
  RefreshCw,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import { saraApi, type RegisteredDevice } from '../api/saraApi';
import { useAuth } from '../context/AuthContext';
import {
  getModifierMask,
  mapClientPointToNormalized,
  normalizeWheelDelta,
  resolveWindowsKey,
} from '../protocol/keyMap';
import { RemoteMouseButton } from '../protocol/wireCodec';
import {
  BrowserRemoteSessionManager,
  type RtcSessionPhase,
  type RtcTelemetryStats,
} from '../rtc/remoteSessionManager';

const INITIAL_STATS: RtcTelemetryStats = {
  width: 0,
  height: 0,
  fps: 0,
  bitrateKbps: 0,
  rttMs: 0,
  lossPercent: 0,
  dtlsVerified: false,
  isTurnRelayed: false,
  icePathLabel: 'Negotiating',
  isHardwareEncoded: false,
  connectionQuality: 'good',
};

export const RemoteSessionPage: React.FC = () => {
  const { hostId = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { accessToken, identity, endpoints, settings } = useAuth();

  const stateHost = (location.state as { host?: RegisteredDevice } | null)?.host ?? null;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const managerRef = useRef<BrowserRemoteSessionManager | null>(null);
  const lastMoveSentRef = useRef<number>(0);

  const [hostInfo, setHostInfo] = useState<RegisteredDevice | null>(stateHost);
  const [phase, setPhase] = useState<RtcSessionPhase>('connecting_signaling');
  const [statusDetail, setStatusDetail] = useState('Initializing secure browser session...');
  const [stats, setStats] = useState<RtcTelemetryStats>(INITIAL_STATS);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pointerMode, setPointerMode] = useState<'direct' | 'touchpad'>(settings.pointerMode);
  const [showHudKeys, setShowHudKeys] = useState(false);

  const startSession = useCallback(async () => {
    if (!accessToken || !identity || !hostId) return;

    try {
      await managerRef.current?.disconnect(false);

      let target = hostInfo;
      if (!target) {
        const list = await saraApi.listDevices(endpoints.apiBaseUrl, accessToken);
        target = list.devices.find((d) => d.deviceId === hostId) ?? null;
        setHostInfo(target);
      }

      if (!target) {
        setPhase('error');
        setStatusDetail('Target Windows host not found or unauthorized.');
        return;
      }

      const iceRes = await saraApi.getIceConfig(endpoints.apiBaseUrl, accessToken);

      const manager = new BrowserRemoteSessionManager(
        identity,
        {
          hostId: target.deviceId,
          hostName: target.deviceName,
          ed25519PubB64u: target.ed25519PubB64u,
          x25519PubB64u: target.x25519PubB64u,
        },
        {
          onPhaseChanged: (nextPhase, detail) => {
            setPhase(nextPhase);
            setStatusDetail(detail);
          },
          onRemoteStream: (stream) => {
            if (videoRef.current) {
              videoRef.current.srcObject = stream;
            }
          },
          onStatsUpdated: (nextStats) => setStats(nextStats),
        }
      );

      managerRef.current = manager;
      await manager.connect({
        signalingWsUrl: endpoints.signalingWsUrl,
        iceServers: iceRes.iceServers,
        fallbackStunUrls: endpoints.fallbackStunUrls,
      });
    } catch (err) {
      setPhase('error');
      setStatusDetail(err instanceof Error ? err.message : 'Unable to establish session.');
    }
  }, [accessToken, endpoints, hostId, hostInfo, identity]);

  useEffect(() => {
    let cancelled = false;
    void startSession().then(() => {
      if (cancelled) {
        void managerRef.current?.disconnect(true);
      }
    });
    const onPageHide = () => {
      void managerRef.current?.disconnect(true);
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      cancelled = true;
      window.removeEventListener('pagehide', onPageHide);
      void managerRef.current?.disconnect(true);
    };
  }, [hostId]);

  // Safety cleanup hooks: unconditionally release held keys on focus loss or fullscreen exit
  useEffect(() => {
    const releaseAll = () => managerRef.current?.releaseAllHeldInputs();
    const onVisChange = () => {
      if (document.hidden) releaseAll();
    };
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      releaseAll();
    };

    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', onVisChange);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', onVisChange);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  // Keyboard listener active when session is authenticated
  useEffect(() => {
    const handleKey = (e: KeyboardEvent, isDown: boolean) => {
      const mgr = managerRef.current;
      if (!mgr?.isSessionReady) return;
      if (document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement) {
        return;
      }

      const spec = resolveWindowsKey(e.code);
      if (spec) {
        e.preventDefault();
        mgr.sendKey({
          vk: spec.vk,
          scanCode: spec.scanCode,
          isDown,
          isExtended: Boolean(spec.extended),
          modifiers: getModifierMask(e),
        });
      } else if (isDown && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        mgr.sendUnicodeText(e.key);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => handleKey(e, true);
    const onKeyUp = (e: KeyboardEvent) => handleKey(e, false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const mapPointer = (clientX: number, clientY: number) => {
    const stage = containerRef.current;
    const vid = videoRef.current;
    if (!stage) return { x: 0, y: 0 };
    const rect = stage.getBoundingClientRect();
    return mapClientPointToNormalized({
      clientX,
      clientY,
      stageRect: rect,
      videoWidth: vid?.videoWidth || stats.width || 1920,
      videoHeight: vid?.videoHeight || stats.height || 1080,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const mgr = managerRef.current;
    if (!mgr?.isSessionReady) return;
    const now = performance.now();
    if (now - lastMoveSentRef.current < 16) return;
    lastMoveSentRef.current = now;

    if (pointerMode === 'touchpad' && document.pointerLockElement === containerRef.current) {
      mgr.sendMouseRel(Math.round(e.movementX), Math.round(e.movementY), e.buttons);
    } else {
      const coords = mapPointer(e.clientX, e.clientY);
      mgr.sendMouseAbs(coords.x, coords.y, e.buttons);
    }
  };

  const mapButton = (btn: number): RemoteMouseButton => {
    if (btn === 2) return RemoteMouseButton.Right;
    if (btn === 1) return RemoteMouseButton.Middle;
    return RemoteMouseButton.Left;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const mgr = managerRef.current;
    if (!mgr?.isSessionReady) return;
    if (pointerMode === 'touchpad' && e.pointerType === 'mouse' && !document.pointerLockElement) {
      try {
        containerRef.current?.requestPointerLock?.();
      } catch {
        // ignore if disallowed
      }
    }
    const coords = mapPointer(e.clientX, e.clientY);
    mgr.sendMouseButton(mapButton(e.button), true, coords);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const mgr = managerRef.current;
    if (!mgr?.isSessionReady) return;
    const coords = mapPointer(e.clientX, e.clientY);
    mgr.sendMouseButton(mapButton(e.button), false, coords);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const mgr = managerRef.current;
    if (!mgr?.isSessionReady) return;
    const dy = normalizeWheelDelta(e.deltaY, e.deltaMode);
    const dx = Math.round(e.deltaX);
    mgr.sendWheel(dx, dy);
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current?.parentElement;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  };

  const triggerShortcut = (vk: number, scanCode: number, extended = false) => {
    const mgr = managerRef.current;
    if (!mgr?.isSessionReady) return;
    mgr.sendKey({ vk, scanCode, isDown: true, isExtended: extended, modifiers: 0 });
    window.setTimeout(() => {
      mgr.sendKey({ vk, scanCode, isDown: false, isExtended: extended, modifiers: 0 });
    }, 45);
  };

  const handleDisconnect = async () => {
    await managerRef.current?.disconnect(true);
    navigate('/dashboard');
  };

  const resolutionLabel = stats.width > 0 ? `${stats.width}×${stats.height}` : 'Awaiting stream';

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col bg-slate-950">
      {/* Remote Desktop HUD Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/90 px-4 py-2 text-xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void handleDisconnect()}
            className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-slate-300 hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>

          <div>
            <p className="font-semibold text-white">
              {hostInfo?.deviceName ?? hostId}
            </p>
            <p className="text-[11px] text-slate-400">{statusDetail}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1 font-mono text-[11px]">
            <ShieldCheck
              className={`h-3.5 w-3.5 ${stats.dtlsVerified ? 'text-emerald-400' : 'text-amber-400'}`}
            />
            <span>{resolutionLabel}</span>
            <span className="text-slate-600">|</span>
            <span>{stats.fps} FPS</span>
            <span className="text-slate-600">|</span>
            <span>{stats.rttMs} ms</span>
            <span className="text-slate-600">|</span>
            <span>{stats.bitrateKbps} kbps</span>
            <span className="text-slate-600">|</span>
            <span className="inline-flex items-center gap-1 text-sky-300">
              <Wifi className="h-3 w-3" />
              <span className="capitalize">{stats.connectionQuality}</span>
              {stats.icePathLabel ? ` • ${stats.icePathLabel}` : stats.isTurnRelayed ? ' (TURN)' : ''}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setPointerMode((m) => (m === 'direct' ? 'touchpad' : 'direct'))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 font-medium text-slate-200 hover:bg-slate-800"
          >
            <MousePointerClick className="h-3.5 w-3.5" />
            <span>Mode: {pointerMode === 'direct' ? 'Direct' : 'Touchpad'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHudKeys((s) => !s)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 font-medium text-slate-200 hover:bg-slate-800"
          >
            <Keyboard className="h-3.5 w-3.5" />
            <span>Keys</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label="Toggle fullscreen"
            className="rounded-lg border border-slate-700 p-1.5 text-slate-200 hover:bg-slate-800"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>

          {phase === 'error' || phase === 'disconnected' ? (
            <button
              type="button"
              onClick={() => void startSession()}
              className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white hover:bg-sky-500"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Reconnect</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleDisconnect()}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-500"
            >
              <PhoneOff className="h-3.5 w-3.5" />
              <span>Disconnect</span>
            </button>
          )}
        </div>
      </div>

      {/* Desktop Screen Stage */}
      <div
        ref={containerRef}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
        className="relative flex flex-1 cursor-crosshair items-center justify-center overflow-hidden bg-black select-none touch-none"
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="h-full w-full object-contain"
        />

        {phase !== 'connected' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 p-6 text-center backdrop-blur-sm">
            <div className="max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                {phase.replace(/_/g, ' ')}
              </p>
              <h2 className="mt-2 text-lg font-bold text-white">
                {hostInfo?.deviceName ?? hostId}
              </h2>
              <p className="mt-2 text-xs text-slate-300">{statusDetail}</p>
              <div className="mt-4 flex justify-center gap-2">
                {phase === 'error' && (
                  <button
                    type="button"
                    onClick={() => void startSession()}
                    className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
                  >
                    Retry Connection
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDisconnect()}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Touch-friendly Floating Shortcut HUD */}
        {showHudKeys && (
          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/95 p-2 text-xs shadow-xl">
            <button
              type="button"
              onClick={() => triggerShortcut(0x1b, 0x01)}
              className="rounded bg-slate-800 px-2.5 py-1.5 font-mono text-white hover:bg-slate-700"
            >
              Esc
            </button>
            <button
              type="button"
              onClick={() => triggerShortcut(0x09, 0x0f)}
              className="rounded bg-slate-800 px-2.5 py-1.5 font-mono text-white hover:bg-slate-700"
            >
              Tab
            </button>
            <button
              type="button"
              onClick={() => triggerShortcut(0x5b, 0x5b, true)}
              className="rounded bg-slate-800 px-2.5 py-1.5 font-mono text-white hover:bg-slate-700"
            >
              Win
            </button>
            <button
              type="button"
              onClick={() => triggerShortcut(0x2e, 0x53, true)}
              className="rounded bg-slate-800 px-2.5 py-1.5 font-mono text-white hover:bg-slate-700"
            >
              Del
            </button>
            <button
              type="button"
              onClick={() => {
                managerRef.current?.sendMouseButton(RemoteMouseButton.Left, true);
                window.setTimeout(
                  () => managerRef.current?.sendMouseButton(RemoteMouseButton.Left, false),
                  40
                );
              }}
              className="rounded bg-sky-600 px-2.5 py-1.5 font-medium text-white hover:bg-sky-500"
            >
              L-Click
            </button>
            <button
              type="button"
              onClick={() => {
                managerRef.current?.sendMouseButton(RemoteMouseButton.Right, true);
                window.setTimeout(
                  () => managerRef.current?.sendMouseButton(RemoteMouseButton.Right, false),
                  40
                );
              }}
              className="rounded bg-sky-600 px-2.5 py-1.5 font-medium text-white hover:bg-sky-500"
            >
              R-Click
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
