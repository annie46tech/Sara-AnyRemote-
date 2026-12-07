import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useMotionPreferences } from '../../context/MotionContext';

export type ConnectivityMode = 'lan' | 'p2p' | 'turn';

interface ConnectivityNetwork3DProps {
  mode: ConnectivityMode;
  isDark?: boolean;
}

const CRYSTAL_POINTS: Array<[number, number, number]> = [
  [-2.6, 0.9, -1.2],
  [0, 1.35, -1.6],
  [2.6, 0.8, -1.1],
  [-1.6, -1.2, -1.5],
  [1.7, -1.1, -1.3],
];

export const ConnectivityNetwork3D: React.FC<ConnectivityNetwork3DProps> = ({
  mode,
  isDark = false,
}) => {
  const rigRef = useRef<THREE.Group>(null);
  const orbRefs = useRef<Array<THREE.Mesh | null>>([]);
  const { effectiveReducedMotion } = useMotionPreferences();

  const particlePositions = useMemo(() => {
    const count = 90;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = ((i * 37) % 100) / 14 - 3.5;
      arr[i * 3 + 1] = ((i * 53) % 100) / 28 - 1.8;
      arr[i * 3 + 2] = -1.2 - ((i * 19) % 10) * 0.25;
    }
    return arr;
  }, []);

  const ringGeomOuter = useMemo(() => new THREE.TorusGeometry(2.05, 0.014, 12, 80), []);
  const ringGeomInner = useMemo(() => new THREE.TorusGeometry(1.42, 0.012, 12, 72), []);

  useEffect(() => {
    return () => {
      ringGeomOuter.dispose();
      ringGeomInner.dispose();
    };
  }, [ringGeomOuter, ringGeomInner]);

  useFrame((state, delta) => {
    if (effectiveReducedMotion) return;
    const t = state.clock.getElapsedTime();
    if (rigRef.current) {
      rigRef.current.rotation.z += delta * 0.08;
      rigRef.current.rotation.y = Math.sin(t * 0.3) * 0.14;
    }
    orbRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      mesh.rotation.y += delta * (0.4 + idx * 0.08);
      mesh.rotation.x += delta * 0.22;
      mesh.position.y = CRYSTAL_POINTS[idx][1] + Math.sin(t * 1.1 + idx) * 0.08;
    });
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

  return (
    <>
      <ambientLight intensity={isDark ? 0.9 : 1.45} />
      <directionalLight position={[3, 4, 5]} intensity={isDark ? 1.4 : 1.9} color="#ffffff" />
      <pointLight position={[0, 0, 2.5]} intensity={isDark ? 2.2 : 1.2} color={activeColor} distance={9} />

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
          size={0.045}
          color={activeColor}
          transparent
          opacity={isDark ? 0.35 : 0.25}
          sizeAttenuation
        />
      </points>

      <group ref={rigRef} position={[0, 0, -0.8]}>
        <mesh geometry={ringGeomOuter} rotation={[0.45, 0.2, 0]}>
          <meshBasicMaterial color={activeColor} transparent opacity={isDark ? 0.18 : 0.16} />
        </mesh>
        <mesh geometry={ringGeomInner} rotation={[-0.35, -0.25, 0]}>
          <meshBasicMaterial color={isDark ? '#818cf8' : '#7c3aed'} transparent opacity={isDark ? 0.16 : 0.14} />
        </mesh>
      </group>

      {CRYSTAL_POINTS.map((pos, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            orbRefs.current[idx] = el;
          }}
          position={pos}
        >
          {idx % 2 === 0 ? <octahedronGeometry args={[0.16, 0]} /> : <icosahedronGeometry args={[0.15, 0]} />}
          <meshStandardMaterial
            color={isDark ? '#334155' : '#c7d2fe'}
            emissive={activeColor}
            emissiveIntensity={isDark ? 0.45 : 0.22}
            metalness={0.45}
            roughness={0.25}
            transparent
            opacity={0.55}
          />
        </mesh>
      ))}
    </>
  );
};
