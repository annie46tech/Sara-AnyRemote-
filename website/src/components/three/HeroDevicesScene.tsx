import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RoundedPanel } from './RoundedPanel';
import { useMotionPreferences } from '../../context/MotionContext';

function useScreenTexture(url: string): THREE.Texture | null {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let active = true;
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (loaded) => {
        if (!active) {
          loaded.dispose();
          return;
        }
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = 4;
        setTexture(loaded);
      },
      undefined,
      () => {
        // Ignore decode errors gracefully
      }
    );

    return () => {
      active = false;
    };
  }, [url]);

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  return texture;
}

/**
 * Generates a crisp 16:9 (1024x576) procedural Windows desktop & Sara Host dashboard texture
 * so the 3D widescreen monitor stays razor-sharp without portrait aspect stretching.
 */
function useDesktopWorkstationTexture(isDark: boolean): THREE.CanvasTexture | null {
  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 576;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Theme-matched desktop wallpaper gradient
    const bg = ctx.createLinearGradient(0, 0, 1024, 576);
    if (isDark) {
      bg.addColorStop(0, '#071326');
      bg.addColorStop(0.55, '#0b1c38');
      bg.addColorStop(1, '#050b18');
    } else {
      bg.addColorStop(0, '#eef2ff');
      bg.addColorStop(0.55, '#e0e7ff');
      bg.addColorStop(1, '#cffafe');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 576);

    // Subtle radial aurora accent
    const glow = ctx.createRadialGradient(720, 200, 20, 720, 200, 380);
    glow.addColorStop(0, isDark ? 'rgba(56, 189, 248, 0.24)' : 'rgba(79, 110, 247, 0.22)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1024, 576);

    // Editor / Workspace App Window (left)
    ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.25)' : 'rgba(79, 110, 247, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(42, 42, 560, 444, 14);
    ctx.fill();
    ctx.stroke();

    // Window title bar
    ctx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.9)' : 'rgba(241, 245, 249, 0.95)';
    ctx.beginPath();
    ctx.roundRect(42, 42, 560, 38, [14, 14, 0, 0]);
    ctx.fill();
    ctx.fillStyle = isDark ? '#38bdf8' : '#4f6ef7';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('SARA // HARDWARE ENCODER PIPELINE (DXGI + AMF)', 62, 66);

    // Code / pipeline lines
    const lines = [
      'capture : Windows.Graphics.Capture (1920x1080 @ 60Hz)',
      'convert : ID3D11VideoProcessor BGRA -> NV12',
      'encode  : MediaFoundation H.264 LowLatencyVBR',
      'crypto  : Ed25519 + X25519 HPKE (DTLS-SRTP Verified)',
      'channel : control [SCTP Ordered] + mouse-move [Unreliable]',
      'safety  : ReleaseAllInputs() watchdog armed',
      'bitrate : 4.8 Mbps  |  loss: 0.0%  |  encode: 1.9 ms',
    ];
    lines.forEach((line, idx) => {
      ctx.fillStyle = idx >= 5 ? (isDark ? '#34d399' : '#059669') : (isDark ? '#cbd5e1' : '#334155');
      ctx.font = '15px monospace';
      ctx.fillText(line, 66, 122 + idx * 38);
    });

    // Live telemetry sparkline bars inside workspace window
    for (let i = 0; i < 24; i++) {
      const h = 22 + ((i * 19) % 44);
      ctx.fillStyle = i > 18 ? (isDark ? '#34d399' : '#10b981') : (isDark ? '#38bdf8' : '#4f6ef7');
      ctx.fillRect(66 + i * 21, 448 - h, 13, h);
    }

    // Floating Sara Host Tray Panel (right)
    ctx.fillStyle = isDark ? 'rgba(9, 20, 42, 0.95)' : 'rgba(255, 255, 255, 0.96)';
    ctx.strokeStyle = isDark ? 'rgba(56, 189, 248, 0.55)' : 'rgba(79, 110, 247, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(634, 72, 346, 386, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isDark ? '#ffffff' : '#0f172a';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Sara Host • ISHANPC', 662, 114);
    ctx.fillStyle = isDark ? '#34d399' : '#059669';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('● LIVE STREAMING • DIRECT LAN', 662, 142);

    const pills = [
      ['Peer Device', 'SM-A166P (Android 16)'],
      ['Transport', 'WebRTC DTLS-SRTP'],
      ['Resolution', '1920 × 1080  •  60 FPS'],
      ['Session RTT', '2 ms  (AES-GCM + Ed25519)'],
    ];
    pills.forEach(([k, v], idx) => {
      const y = 172 + idx * 62;
      ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.85)' : 'rgba(241, 245, 249, 0.95)';
      ctx.beginPath();
      ctx.roundRect(660, y, 294, 48, 10);
      ctx.fill();
      ctx.fillStyle = isDark ? '#94a3b8' : '#64748b';
      ctx.font = '12px sans-serif';
      ctx.fillText(k, 676, y + 19);
      ctx.fillStyle = isDark ? '#e2e8f0' : '#0f172a';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(v, 676, y + 38);
    });

    // Windows-style centered glass taskbar
    ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.9)' : 'rgba(255, 255, 255, 0.92)';
    ctx.fillRect(0, 528, 1024, 48);
    ctx.fillStyle = isDark ? '#38bdf8' : '#4f6ef7';
    ctx.fillRect(460, 542, 20, 20);
    ctx.fillStyle = isDark ? '#94a3b8' : '#64748b';
    ctx.fillRect(496, 542, 20, 20);
    ctx.fillStyle = isDark ? '#34d399' : '#10b981';
    ctx.fillRect(532, 542, 20, 20);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }, [isDark]);

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  return texture;
}

export const HeroDevicesScene: React.FC<{ isDark?: boolean }> = ({ isDark = false }) => {
  const rigRef = useRef<THREE.Group>(null);
  const phoneRef = useRef<THREE.Group>(null);
  const pulseRefs = useRef<Array<THREE.Mesh | null>>([]);
  const { pointer, size } = useThree();
  const { effectiveReducedMotion } = useMotionPreferences();
  const isCompact = size.width < 640;

  const desktopTex = useDesktopWorkstationTexture(isDark);
  // Real portrait (1080x2400) Android control screenshot matches 9:20 phone aspect ratio cleanly
  const mobileTex = useScreenTexture('/screenshots/release_conn_desktop.png');

  const signalCurve = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-0.25, 0.25, -0.05),
        new THREE.Vector3(0.75, 1.0, 0.65),
        new THREE.Vector3(1.62, 0.12, 0.45)
      ),
    []
  );

  const reverseCurve = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(1.62, -0.22, 0.45),
        new THREE.Vector3(0.65, -0.82, 0.35),
        new THREE.Vector3(-0.25, -0.2, -0.05)
      ),
    []
  );

  const tubeGeomFwd = useMemo(() => new THREE.TubeGeometry(signalCurve, 44, 0.014, 8, false), [signalCurve]);
  const tubeGeomRev = useMemo(() => new THREE.TubeGeometry(reverseCurve, 44, 0.012, 8, false), [reverseCurve]);

  const particlePositions = useMemo(() => {
    const count = isCompact ? 150 : 280;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 3.2 + (i % 7) * 0.6;
      const theta = i * 2.39996;
      const y = ((i % 29) - 14) * 0.22;
      arr[i * 3] = Math.cos(theta) * r;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = Math.sin(theta) * r * 0.6 - 1.5;
    }
    return arr;
  }, [isCompact]);

  useEffect(() => {
    return () => {
      tubeGeomFwd.dispose();
      tubeGeomRev.dispose();
    };
  }, [tubeGeomFwd, tubeGeomRev]);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    if (rigRef.current) {
      const targetRotY = effectiveReducedMotion ? -0.12 : pointer.x * 0.16 - 0.12;
      const targetRotX = effectiveReducedMotion ? 0.04 : -pointer.y * 0.09 + 0.04;
      const damp = Math.min(1, delta * 4);
      rigRef.current.rotation.y = THREE.MathUtils.lerp(rigRef.current.rotation.y, targetRotY, damp);
      rigRef.current.rotation.x = THREE.MathUtils.lerp(rigRef.current.rotation.x, targetRotX, damp);
      if (!effectiveReducedMotion) {
        rigRef.current.position.y = Math.sin(t * 0.9) * 0.05;
      }
    }

    if (phoneRef.current && !effectiveReducedMotion) {
      phoneRef.current.position.y = -0.12 + Math.sin(t * 1.4 + 1.1) * 0.07;
      phoneRef.current.rotation.y = -0.34 + Math.sin(t * 0.7) * 0.04;
    }

    if (!effectiveReducedMotion) {
      const curves = [signalCurve, signalCurve, reverseCurve];
      pulseRefs.current.forEach((mesh, idx) => {
        if (!mesh) return;
        const speed = idx === 2 ? 0.42 : 0.34;
        const phase = (t * speed + idx * 0.37) % 1;
        curves[idx].getPointAt(phase, mesh.position);
      });
    }
  });

  return (
    <>
      <ambientLight intensity={isDark ? 0.8 : 1.35} color={isDark ? '#cbd5e1' : '#ffffff'} />
      <directionalLight position={[4.5, 5.5, 5]} intensity={isDark ? 1.8 : 2.1} color="#ffffff" />
      <directionalLight position={[-4, 3, -2]} intensity={isDark ? 0.95 : 1.1} color={isDark ? '#93c5fd' : '#c7d2fe'} />
      <pointLight position={[-3.2, 1.5, 3]} intensity={isDark ? 2.6 : 1.8} color={isDark ? '#38bdf8' : '#4f6ef7'} distance={10} />
      <pointLight position={[3, -1.2, 2.5]} intensity={isDark ? 1.9 : 1.4} color={isDark ? '#0284c7' : '#06b6d4'} distance={9} />

      <points>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={particlePositions.length / 3}
            array={particlePositions}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          size={0.032}
          color={isDark ? '#38bdf8' : '#6366f1'}
          transparent
          opacity={isDark ? 0.5 : 0.35}
          sizeAttenuation
        />
      </points>

      <group ref={rigRef} scale={isCompact ? 0.68 : 1} position={[isCompact ? -0.18 : -0.22, 0.06, 0]}>
        {/* Studio Halo Ring Beneath Devices */}
        <mesh position={[0.25, -1.52, 0.1]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.95, 2.04, 64]} />
          <meshBasicMaterial color={isDark ? '#38bdf8' : '#4f6ef7'} transparent opacity={isDark ? 0.24 : 0.3} side={THREE.DoubleSide} />
        </mesh>

        {/* Windows Workstation Monitor (16:9 Widescreen) */}
        <group position={[-0.78, 0.12, -0.15]} rotation={[0, 0.18, 0]}>
          <RoundedPanel args={[3.14, 1.84, 0.1]} radius={0.05}>
            <meshStandardMaterial color={isDark ? '#1e293b' : '#f1f5f9'} metalness={isDark ? 0.85 : 0.35} roughness={0.24} />
          </RoundedPanel>
          <RoundedPanel args={[3.18, 1.88, 0.04]} radius={0.05} position={[0, 0, -0.04]}>
            <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
          </RoundedPanel>

          {/* 16:9 Desktop Display */}
          <mesh position={[0, 0, 0.056]}>
            <planeGeometry args={[2.96, 1.66]} />
            {desktopTex ? (
              <meshBasicMaterial map={desktopTex} toneMapped={false} />
            ) : (
              <meshStandardMaterial color={isDark ? '#0b152b' : '#e0e7ff'} emissive="#4f6ef7" emissiveIntensity={0.25} />
            )}
          </mesh>

          {/* Brushed Metallic Neck & Base */}
          <mesh position={[0, -1.16, -0.08]}>
            <boxGeometry args={[0.24, 0.56, 0.08]} />
            <meshStandardMaterial color={isDark ? '#94a3b8' : '#cbd5e1'} metalness={0.85} roughness={0.24} />
          </mesh>
          <RoundedPanel args={[1.25, 0.07, 0.62]} radius={0.02} position={[0, -1.42, 0.08]}>
            <meshStandardMaterial color={isDark ? '#64748b' : '#94a3b8'} metalness={0.85} roughness={0.22} />
          </RoundedPanel>
        </group>

        {/* Floating Android Smartphone (9:20 Portrait) */}
        <group ref={phoneRef} position={[1.76, -0.12, 0.55]} rotation={[0.04, -0.34, -0.03]}>
          <RoundedPanel args={[0.9, 1.9, 0.09]} radius={0.09}>
            <meshStandardMaterial color={isDark ? '#0f172a' : '#f8fafc'} metalness={isDark ? 0.82 : 0.3} roughness={0.22} />
          </RoundedPanel>
          <RoundedPanel args={[0.93, 1.93, 0.05]} radius={0.09} position={[0, 0, -0.025]}>
            <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.18} />
          </RoundedPanel>

          {/* Portrait 9:20 Phone Display */}
          <mesh position={[0, 0, 0.049]}>
            <planeGeometry args={[0.81, 1.8]} />
            {mobileTex ? (
              <meshBasicMaterial map={mobileTex} toneMapped={false} />
            ) : (
              <meshStandardMaterial color={isDark ? '#0b1324' : '#e0e7ff'} emissive="#4f6ef7" emissiveIntensity={0.25} />
            )}
          </mesh>
        </group>

        {/* Glowing Video & DataChannel Signal Paths */}
        <mesh geometry={tubeGeomFwd}>
          <meshBasicMaterial color={isDark ? '#38bdf8' : '#4f6ef7'} transparent opacity={isDark ? 0.52 : 0.72} />
        </mesh>
        <mesh geometry={tubeGeomRev}>
          <meshBasicMaterial color={isDark ? '#818cf8' : '#7c3aed'} transparent opacity={isDark ? 0.45 : 0.6} />
        </mesh>

        {[0, 1, 2].map((idx) => (
          <mesh
            key={idx}
            ref={(el) => {
              pulseRefs.current[idx] = el;
            }}
          >
            <sphereGeometry args={[idx === 2 ? 0.045 : 0.055, 14, 14]} />
            <meshBasicMaterial color={idx === 2 ? '#7c3aed' : isDark ? '#38bdf8' : '#06b6d4'} />
          </mesh>
        ))}

        {/* Floating Encrypted Security Ring */}
        <mesh position={[0.7, 0.94, 0.45]} rotation={[0.35, -0.2, 0]}>
          <torusGeometry args={[0.24, 0.016, 12, 36]} />
          <meshStandardMaterial color={isDark ? '#38bdf8' : '#4f6ef7'} emissive={isDark ? '#38bdf8' : '#4f6ef7'} emissiveIntensity={0.75} metalness={0.5} />
        </mesh>
      </group>
    </>
  );
};
