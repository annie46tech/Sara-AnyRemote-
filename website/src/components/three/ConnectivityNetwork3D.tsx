import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedPanel } from './RoundedPanel';
import { useMotionPreferences } from '../../context/MotionContext';

export type ConnectivityMode = 'lan' | 'p2p' | 'turn';

interface ConnectivityNetwork3DProps {
  mode: ConnectivityMode;
  isDark?: boolean;
}

const NODE_POSITIONS: Record<string, [number, number, number]> = {
  host: [-2.35, 0.05, 0],
  android: [2.35, 0.62, 0.18],
  browser: [2.35, -0.62, -0.18],
  signaling: [0, 1.32, -0.28],
  stun: [0, 0.15, 0.28],
  turn: [0, -1.18, 0.22],
};

function buildCurve(a: [number, number, number], b: [number, number, number], arcY = 0.22) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const mid = va.clone().lerp(vb, 0.5);
  mid.y += arcY;
  return new THREE.QuadraticBezierCurve3(va, mid, vb);
}

const NodeBadgeSprite: React.FC<{
  text: string;
  position: [number, number, number];
  active: boolean;
  isDark: boolean;
  accent?: string;
}> = ({ text, position, active, isDark, accent = '#38bdf8' }) => {
  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 72;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (isDark) {
      ctx.fillStyle = active ? 'rgba(15, 23, 42, 0.92)' : 'rgba(15, 23, 42, 0.68)';
      ctx.strokeStyle = active ? accent : 'rgba(100, 116, 139, 0.45)';
    } else {
      ctx.fillStyle = active ? 'rgba(255, 255, 255, 0.96)' : 'rgba(241, 245, 249, 0.9)';
      ctx.strokeStyle = active ? accent : 'rgba(148, 163, 184, 0.55)';
    }
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(12, 10, 336, 52, 26);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isDark
      ? active
        ? '#f8fafc'
        : '#94a3b8'
      : active
        ? '#0f172a'
        : '#475569';
    ctx.font = 'bold 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 180, 36);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [text, active, isDark, accent]);

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  if (!texture) return null;
  return (
    <sprite position={position} scale={[1.38, 0.275, 1]}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  );
};

export const ConnectivityNetwork3D: React.FC<ConnectivityNetwork3DProps> = ({
  mode,
  isDark = false,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const packetRef = useRef<THREE.Mesh>(null);
  const packetSecondaryRef = useRef<THREE.Mesh>(null);
  const { effectiveReducedMotion } = useMotionPreferences();

  const curves = useMemo(() => {
    return {
      lanHostAndroid: buildCurve(NODE_POSITIONS.host, NODE_POSITIONS.android, 0.16),
      lanHostBrowser: buildCurve(NODE_POSITIONS.host, NODE_POSITIONS.browser, -0.14),
      hostSignaling: buildCurve(NODE_POSITIONS.host, NODE_POSITIONS.signaling, 0.3),
      signalingAndroid: buildCurve(NODE_POSITIONS.signaling, NODE_POSITIONS.android, 0.28),
      hostStun: buildCurve(NODE_POSITIONS.host, NODE_POSITIONS.stun, 0.12),
      stunAndroid: buildCurve(NODE_POSITIONS.stun, NODE_POSITIONS.android, 0.14),
      hostTurn: buildCurve(NODE_POSITIONS.host, NODE_POSITIONS.turn, -0.22),
      turnAndroid: buildCurve(NODE_POSITIONS.turn, NODE_POSITIONS.android, -0.22),
    };
  }, []);

  const tubes = useMemo(
    () => ({
      lanHostAndroid: new THREE.TubeGeometry(curves.lanHostAndroid, 40, 0.022, 8, false),
      lanHostBrowser: new THREE.TubeGeometry(curves.lanHostBrowser, 40, 0.018, 8, false),
      hostSignaling: new THREE.TubeGeometry(curves.hostSignaling, 32, 0.015, 8, false),
      signalingAndroid: new THREE.TubeGeometry(curves.signalingAndroid, 32, 0.015, 8, false),
      hostStun: new THREE.TubeGeometry(curves.hostStun, 32, 0.018, 8, false),
      stunAndroid: new THREE.TubeGeometry(curves.stunAndroid, 32, 0.018, 8, false),
      hostTurn: new THREE.TubeGeometry(curves.hostTurn, 36, 0.024, 8, false),
      turnAndroid: new THREE.TubeGeometry(curves.turnAndroid, 36, 0.024, 8, false),
    }),
    [curves]
  );

  useEffect(() => {
    return () => {
      Object.values(tubes).forEach((g) => g.dispose());
    };
  }, [tubes]);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (groupRef.current && !effectiveReducedMotion) {
      groupRef.current.rotation.y = Math.sin(t * 0.35) * 0.1;
    }

    if (effectiveReducedMotion) return;
    const progress = (t * 0.45) % 1;
    if (packetRef.current) {
      if (mode === 'lan') {
        curves.lanHostAndroid.getPointAt(progress, packetRef.current.position);
      } else if (mode === 'p2p') {
        if (progress < 0.5) {
          curves.hostStun.getPointAt(progress * 2, packetRef.current.position);
        } else {
          curves.stunAndroid.getPointAt((progress - 0.5) * 2, packetRef.current.position);
        }
      } else {
        if (progress < 0.5) {
          curves.hostTurn.getPointAt(progress * 2, packetRef.current.position);
        } else {
          curves.turnAndroid.getPointAt((progress - 0.5) * 2, packetRef.current.position);
        }
      }
    }

    if (packetSecondaryRef.current) {
      if (progress < 0.5) {
        curves.hostSignaling.getPointAt(progress * 2, packetSecondaryRef.current.position);
      } else {
        curves.signalingAndroid.getPointAt((progress - 0.5) * 2, packetSecondaryRef.current.position);
      }
    }
  });

  const activeColor =
    mode === 'lan'
      ? isDark
        ? '#34d399'
        : '#10b981'
      : mode === 'p2p'
        ? isDark
          ? '#38bdf8'
          : '#4f6ef7'
        : isDark
          ? '#f59e0b'
          : '#d97706';

  const bodyColor = isDark ? '#1e293b' : '#e2e8f0';
  const screenColor = isDark ? '#0284c7' : '#38bdf8';
  const inactiveRelayColor = isDark ? '#475569' : '#c7d2fe';
  const inactiveRelayEmissive = isDark ? '#1e293b' : '#6366f1';

  return (
    <>
      <ambientLight intensity={isDark ? 0.85 : 1.4} />
      <directionalLight position={[3, 4, 5]} intensity={isDark ? 1.4 : 1.9} color="#ffffff" />
      <pointLight position={[0, 0, 3]} intensity={isDark ? 2.1 : 1.3} color={activeColor} distance={9} />

      <group ref={groupRef}>
        {/* Windows Host Node */}
        <group position={NODE_POSITIONS.host}>
          <RoundedPanel args={[0.72, 0.5, 0.28]} radius={0.05}>
            <meshStandardMaterial color={bodyColor} metalness={isDark ? 0.85 : 0.35} roughness={0.25} />
          </RoundedPanel>
          <mesh position={[0, 0, 0.15]}>
            <planeGeometry args={[0.58, 0.38]} />
            <meshStandardMaterial color={screenColor} emissive="#4f6ef7" emissiveIntensity={isDark ? 0.55 : 0.28} />
          </mesh>
          <NodeBadgeSprite
            text="Windows Host"
            position={[0, -0.45, 0.15]}
            active
            isDark={isDark}
            accent={isDark ? '#38bdf8' : '#4f6ef7'}
          />
        </group>

        {/* Android Client Node */}
        <group position={NODE_POSITIONS.android}>
          <RoundedPanel args={[0.36, 0.62, 0.12]} radius={0.05}>
            <meshStandardMaterial color={isDark ? '#0f172a' : '#f1f5f9'} metalness={isDark ? 0.8 : 0.35} roughness={0.25} />
          </RoundedPanel>
          <mesh position={[0, 0, 0.065]}>
            <planeGeometry args={[0.28, 0.5]} />
            <meshStandardMaterial color="#0ea5e9" emissive="#38bdf8" emissiveIntensity={isDark ? 0.65 : 0.3} />
          </mesh>
          <NodeBadgeSprite
            text="Android Client"
            position={[0, 0.52, 0.15]}
            active
            isDark={isDark}
            accent={isDark ? '#38bdf8' : '#0284c7'}
          />
        </group>

        {/* Browser Client Node */}
        <group position={NODE_POSITIONS.browser}>
          <RoundedPanel args={[0.62, 0.42, 0.16]} radius={0.05}>
            <meshStandardMaterial color={bodyColor} metalness={isDark ? 0.8 : 0.35} roughness={0.28} />
          </RoundedPanel>
          <mesh position={[0, 0, 0.085]}>
            <planeGeometry args={[0.5, 0.3]} />
            <meshStandardMaterial color={isDark ? '#334155' : '#818cf8'} emissive="#38bdf8" emissiveIntensity={isDark ? 0.45 : 0.25} />
          </mesh>
          <NodeBadgeSprite
            text="Browser Client"
            position={[0, -0.42, 0.15]}
            active
            isDark={isDark}
            accent={isDark ? '#38bdf8' : '#7c3aed'}
          />
        </group>

        {/* Signaling Server Node */}
        <group position={NODE_POSITIONS.signaling}>
          <mesh>
            <octahedronGeometry args={[0.25, 0]} />
            <meshStandardMaterial
              color={mode === 'lan' ? inactiveRelayColor : '#818cf8'}
              emissive={mode === 'lan' ? inactiveRelayEmissive : '#6366f1'}
              emissiveIntensity={mode === 'lan' ? (isDark ? 0.2 : 0.12) : 0.75}
              metalness={0.55}
              roughness={0.2}
            />
          </mesh>
          <NodeBadgeSprite
            text="Signaling (WSS)"
            position={[0, 0.42, 0.15]}
            active={mode !== 'lan'}
            isDark={isDark}
            accent={isDark ? '#818cf8' : '#4f6ef7'}
          />
        </group>

        {/* STUN Node */}
        <group position={NODE_POSITIONS.stun}>
          <mesh>
            <icosahedronGeometry args={[0.22, 0]} />
            <meshStandardMaterial
              color={mode === 'p2p' ? '#38bdf8' : inactiveRelayColor}
              emissive={mode === 'p2p' ? '#0ea5e9' : inactiveRelayEmissive}
              emissiveIntensity={mode === 'p2p' ? 0.85 : isDark ? 0.15 : 0.1}
              metalness={0.55}
              roughness={0.22}
            />
          </mesh>
          <NodeBadgeSprite
            text="STUN"
            position={[0, -0.38, 0.15]}
            active={mode === 'p2p'}
            isDark={isDark}
            accent={isDark ? '#38bdf8' : '#4f6ef7'}
          />
        </group>

        {/* TURN Relay Node */}
        <group position={NODE_POSITIONS.turn}>
          <mesh>
            <dodecahedronGeometry args={[0.25, 0]} />
            <meshStandardMaterial
              color={mode === 'turn' ? '#fbbf24' : inactiveRelayColor}
              emissive={mode === 'turn' ? '#f59e0b' : inactiveRelayEmissive}
              emissiveIntensity={mode === 'turn' ? 0.85 : isDark ? 0.15 : 0.1}
              metalness={0.55}
              roughness={0.22}
            />
          </mesh>
          <NodeBadgeSprite
            text="TURN Fallback"
            position={[0, -0.44, 0.15]}
            active={mode === 'turn'}
            isDark={isDark}
            accent="#f59e0b"
          />
        </group>

        {/* Connection Tubes */}
        <mesh geometry={tubes.lanHostAndroid}>
          <meshBasicMaterial color={isDark ? '#34d399' : '#10b981'} transparent opacity={mode === 'lan' ? 0.9 : 0.2} />
        </mesh>
        <mesh geometry={tubes.lanHostBrowser}>
          <meshBasicMaterial color={isDark ? '#34d399' : '#10b981'} transparent opacity={mode === 'lan' ? 0.65 : 0.18} />
        </mesh>
        <mesh geometry={tubes.hostSignaling}>
          <meshBasicMaterial color={isDark ? '#818cf8' : '#4f6ef7'} transparent opacity={mode === 'lan' ? 0.22 : 0.72} />
        </mesh>
        <mesh geometry={tubes.signalingAndroid}>
          <meshBasicMaterial color={isDark ? '#818cf8' : '#4f6ef7'} transparent opacity={mode === 'lan' ? 0.22 : 0.72} />
        </mesh>
        <mesh geometry={tubes.hostStun}>
          <meshBasicMaterial color={isDark ? '#38bdf8' : '#0284c7'} transparent opacity={mode === 'p2p' ? 0.88 : 0.2} />
        </mesh>
        <mesh geometry={tubes.stunAndroid}>
          <meshBasicMaterial color={isDark ? '#38bdf8' : '#0284c7'} transparent opacity={mode === 'p2p' ? 0.88 : 0.2} />
        </mesh>
        <mesh geometry={tubes.hostTurn}>
          <meshBasicMaterial color="#f59e0b" transparent opacity={mode === 'turn' ? 0.9 : 0.2} />
        </mesh>
        <mesh geometry={tubes.turnAndroid}>
          <meshBasicMaterial color="#f59e0b" transparent opacity={mode === 'turn' ? 0.9 : 0.2} />
        </mesh>

        {/* Active Flow Pulse Spheres */}
        <mesh ref={packetRef} position={NODE_POSITIONS.host}>
          <sphereGeometry args={[0.075, 16, 16]} />
          <meshBasicMaterial color={activeColor} />
        </mesh>
        {mode !== 'lan' && (
          <mesh ref={packetSecondaryRef} position={NODE_POSITIONS.signaling}>
            <sphereGeometry args={[0.05, 12, 12]} />
            <meshBasicMaterial color={isDark ? '#a5b4fc' : '#4f6ef7'} />
          </mesh>
        )}
      </group>
    </>
  );
};
