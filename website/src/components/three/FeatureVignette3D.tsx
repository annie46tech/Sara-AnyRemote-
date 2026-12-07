import React, { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useMotionPreferences } from '../../context/MotionContext';

export type VignetteVariant = 'security' | 'pipeline' | 'diagnostics';

interface FeatureVignette3DProps {
  variant: VignetteVariant;
}

export const FeatureVignette3D: React.FC<FeatureVignette3DProps> = ({ variant }) => {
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
    variant === 'security' ? '#34d399' : variant === 'diagnostics' ? '#a5b4fc' : '#38bdf8';

  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight position={[2.5, 3, 4]} intensity={1.5} color="#f8fafc" />
      <pointLight position={[-2, -1, 2]} intensity={2.2} color={accent} distance={7} />

      <group ref={outerRef}>
        <mesh>
          <torusGeometry args={[1.05, 0.045, 16, 48]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh rotation={[Math.PI / 3, 0.4, 0]}>
          <torusGeometry args={[0.82, 0.028, 12, 42]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.65} />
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
            color="#0f172a"
            emissive={accent}
            emissiveIntensity={0.55}
            metalness={0.85}
            roughness={0.18}
            wireframe={variant === 'diagnostics'}
          />
        </mesh>
      </group>
    </>
  );
};
