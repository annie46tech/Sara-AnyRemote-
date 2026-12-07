import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedPanel } from './RoundedPanel';
import { useMotionPreferences } from '../../context/MotionContext';

export type ConnectivityMode = 'lan' | 'p2p' | 'turn';

interface ConnectivityNetwork3DProps {
  mode: ConnectivityMode;
}

const NODE_POSITIONS: Record<string, [number, number, number]> = {
  host: [-2.4, 0.1, 0],
  android: [2.4, 0.55, 0.2],
  browser: [2.4, -0.55, -0.2],
  signaling: [0, 1.35, -0.35],
  stun: [0, 0.2, 0.3],
  turn: [0, -1.2, 0.25],
};

function buildCurve(a: [number, number, number], b: [number, number, number], arcY = 0.25) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const mid = va.clone().lerp(vb, 0.5);
  mid.y += arcY;
  return new THREE.QuadraticBezierCurve3(va, mid, vb);
}

export const ConnectivityNetwork3D: React.FC<ConnectivityNetwork3DProps> = ({ mode }) => {
  const groupRef = useRef<THREE.Group>(null);
  const packetRef = useRef<THREE.Mesh>(null);
  const packetSecondaryRef = useRef<THREE.Mesh>(null);
  const { effectiveReducedMotion } = useMotionPreferences();

  const curves = useMemo(() => {
    return {
      lanHostAndroid: buildCurve(NODE_POSITIONS.host, NODE_POSITIONS.android, 0.18),
      lanHostBrowser: buildCurve(NODE_POSITIONS.host, NODE_POSITIONS.browser, -0.12),
      hostSignaling: buildCurve(NODE_POSITIONS.host, NODE_POSITIONS.signaling, 0.35),
      signalingAndroid: buildCurve(NODE_POSITIONS.signaling, NODE_POSITIONS.android, 0.3),
      hostStun: buildCurve(NODE_POSITIONS.host, NODE_POSITIONS.stun, 0.12),
      stunAndroid: buildCurve(NODE_POSITIONS.stun, NODE_POSITIONS.android, 0.15),
      hostTurn: buildCurve(NODE_POSITIONS.host, NODE_POSITIONS.turn, -0.25),
      turnAndroid: buildCurve(NODE_POSITIONS.turn, NODE_POSITIONS.android, -0.25),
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
      groupRef.current.rotation.y = Math.sin(t * 0.35) * 0.12;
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

  const activeColor = mode === 'lan' ? '#34d399' : mode === 'p2p' ? '#38bdf8' : '#f59e0b';

  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight position={[3, 4, 5]} intensity={1.4} color="#f8fafc" />
      <pointLight position={[0, 0, 3]} intensity={2} color={activeColor} distance={9} />

      <group ref={groupRef}>
        {/* Windows Host Node */}
        <group position={NODE_POSITIONS.host}>
          <RoundedPanel args={[0.75, 0.55, 0.32]} radius={0.05}>
            <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.25} />
          </RoundedPanel>
          <mesh position={[0, 0, 0.17]}>
            <planeGeometry args={[0.62, 0.42]} />
            <meshStandardMaterial color="#0284c7" emissive="#38bdf8" emissiveIntensity={0.65} />
          </mesh>
        </group>

        {/* Android Client Node */}
        <group position={NODE_POSITIONS.android}>
          <RoundedPanel args={[0.38, 0.68, 0.12]} radius={0.05}>
            <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.25} />
          </RoundedPanel>
          <mesh position={[0, 0, 0.065]}>
            <planeGeometry args={[0.3, 0.56]} />
            <meshStandardMaterial color="#0ea5e9" emissive="#38bdf8" emissiveIntensity={0.65} />
          </mesh>
        </group>

        {/* Browser Client Node */}
        <group position={NODE_POSITIONS.browser}>
          <RoundedPanel args={[0.64, 0.44, 0.16]} radius={0.05}>
            <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
          </RoundedPanel>
          <mesh position={[0, 0, 0.085]}>
            <planeGeometry args={[0.52, 0.32]} />
            <meshStandardMaterial color="#334155" emissive="#38bdf8" emissiveIntensity={0.45} />
          </mesh>
        </group>

        {/* Signaling Server Node */}
        <mesh position={NODE_POSITIONS.signaling}>
          <octahedronGeometry args={[0.28, 0]} />
          <meshStandardMaterial
            color={mode === 'lan' ? '#475569' : '#818cf8'}
            emissive={mode === 'lan' ? '#1e293b' : '#6366f1'}
            emissiveIntensity={mode === 'lan' ? 0.2 : 0.8}
            metalness={0.75}
            roughness={0.2}
          />
        </mesh>

        {/* STUN Node */}
        <mesh position={NODE_POSITIONS.stun}>
          <icosahedronGeometry args={[0.24, 0]} />
          <meshStandardMaterial
            color={mode === 'p2p' ? '#38bdf8' : '#334155'}
            emissive={mode === 'p2p' ? '#0ea5e9' : '#0f172a'}
            emissiveIntensity={mode === 'p2p' ? 0.9 : 0.15}
            metalness={0.8}
            roughness={0.25}
          />
        </mesh>

        {/* TURN Relay Node */}
        <mesh position={NODE_POSITIONS.turn}>
          <dodecahedronGeometry args={[0.28, 0]} />
          <meshStandardMaterial
            color={mode === 'turn' ? '#fbbf24' : '#334155'}
            emissive={mode === 'turn' ? '#f59e0b' : '#0f172a'}
            emissiveIntensity={mode === 'turn' ? 0.95 : 0.15}
            metalness={0.75}
            roughness={0.22}
          />
        </mesh>

        {/* Connection Tubes */}
        <mesh geometry={tubes.lanHostAndroid}>
          <meshBasicMaterial color="#34d399" transparent opacity={mode === 'lan' ? 0.85 : 0.14} />
        </mesh>
        <mesh geometry={tubes.lanHostBrowser}>
          <meshBasicMaterial color="#34d399" transparent opacity={mode === 'lan' ? 0.55 : 0.12} />
        </mesh>
        <mesh geometry={tubes.hostSignaling}>
          <meshBasicMaterial color="#818cf8" transparent opacity={mode === 'lan' ? 0.14 : 0.65} />
        </mesh>
        <mesh geometry={tubes.signalingAndroid}>
          <meshBasicMaterial color="#818cf8" transparent opacity={mode === 'lan' ? 0.14 : 0.65} />
        </mesh>
        <mesh geometry={tubes.hostStun}>
          <meshBasicMaterial color="#38bdf8" transparent opacity={mode === 'p2p' ? 0.85 : 0.15} />
        </mesh>
        <mesh geometry={tubes.stunAndroid}>
          <meshBasicMaterial color="#38bdf8" transparent opacity={mode === 'p2p' ? 0.85 : 0.15} />
        </mesh>
        <mesh geometry={tubes.hostTurn}>
          <meshBasicMaterial color="#f59e0b" transparent opacity={mode === 'turn' ? 0.85 : 0.14} />
        </mesh>
        <mesh geometry={tubes.turnAndroid}>
          <meshBasicMaterial color="#f59e0b" transparent opacity={mode === 'turn' ? 0.85 : 0.14} />
        </mesh>

        {/* Active Flow Pulse Spheres */}
        <mesh ref={packetRef} position={NODE_POSITIONS.host}>
          <sphereGeometry args={[0.075, 16, 16]} />
          <meshBasicMaterial color={activeColor} />
        </mesh>
        {mode !== 'lan' && (
          <mesh ref={packetSecondaryRef} position={NODE_POSITIONS.signaling}>
            <sphereGeometry args={[0.05, 12, 12]} />
            <meshBasicMaterial color="#a5b4fc" />
          </mesh>
        )}
      </group>
    </>
  );
};
