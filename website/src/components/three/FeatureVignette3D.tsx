import React, { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useMotionPreferences } from '../../context/MotionContext';

export type VignetteVariant = 'security' | 'pipeline' | 'diagnostics';

interface FeatureVignette3DProps {
  variant: VignetteVariant;
  isDark?: boolean;
}

export const FeatureVignette3D: React.FC<FeatureVignette3DProps> = ({ variant, isDark = false }) => {
  const outerRef = useRef<THREE.Group>(null);
  const innerRef = useRef<THREE.Mesh>(null);
  const { effectiveReducedMotion } = useMotionPreferences();

  useFrame((state, delta) => {
    if (effectiveReducedMotion) return;
    const t = state.clock.getElapsedTime();
    if (outerRef.current) {
      outerRef.current.rotation.y += delta * 0.45;
      outerRef.current.rotation.x = Math.sin(t * 0.6) * 0.18;
    }
    if (innerRef.current) {
      innerRef.current.rotation.z -= delta * 0.65;
    }
  });

  const accent =
    variant === 'security'
      ? isDark
        ? '#34d399'
        : '#10b981'
      : variant === 'diagnostics'
        ? isDark
          ? '#a5b4fc'
          : '#6366f1'
        : isDark
          ? '#38bdf8'
          : '#4f6ef7';

  return (
    <>
      <ambientLight intensity={isDark ? 0.75 : 1.15} />
      <directionalLight position={[2.5, 3, 4]} intensity={isDark ? 1.5 : 1.9} color="#ffffff" />
      <pointLight position={[-2, -1, 2]} intensity={isDark ? 2.2 : 1.6} color={accent} distance={7} />

      <group ref={outerRef}>
        <mesh>
          <torusGeometry args={[1.05, 0.045, 16, 48]} />
          <meshStandardMaterial color={isDark ? '#94a3b8' : '#cbd5e1'} metalness={0.85} roughness={0.18} />
        </mesh>
        <mesh rotation={[Math.PI / 3, 0.4, 0]}>
          <torusGeometry args={[0.82, 0.028, 12, 42]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={isDark ? 0.65 : 0.35} />
        </mesh>
        <mesh ref={innerRef}>
          {variant === 'security' ? (
            <octahedronGeometry args={[0.42, 0]} />
          ) : variant === 'diagnostics' ? (
            <icosahedronGeometry args={[0.42, 1]} />
          ) : (
            <boxGeometry args={[0.58, 0.58, 0.58]} />
          )}
          <meshStandardMaterial
            color={isDark ? '#0f172a' : '#e0e7ff'}
            emissive={accent}
            emissiveIntensity={isDark ? 0.55 : 0.32}
            metalness={isDark ? 0.85 : 0.45}
            roughness={0.22}
            wireframe={variant === 'diagnostics'}
          />
        </mesh>
      </group>
    </>
  );
};
