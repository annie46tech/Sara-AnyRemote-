import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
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
        // Fallback smoothly to emissive glass shader/material if image load fails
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

export const HeroDevicesScene: React.FC = () => {
  const rigRef = useRef<THREE.Group>(null);
  const phoneRef = useRef<THREE.Group>(null);
  const pulseRefs = useRef<Array<THREE.Mesh | null>>([]);
  const { pointer, size } = useThree();
  const { effectiveReducedMotion } = useMotionPreferences();
  const isCompact = size.width < 640;

  const desktopTex = useScreenTexture('/screenshots/release_conn_desktop.png');
  const mobileTex = useScreenTexture('/screenshots/fullscreen_with_hud.png');

  const signalCurve = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-0.35, 0.25, -0.05),
        new THREE.Vector3(0.75, 1.05, 0.65),
        new THREE.Vector3(1.65, 0.1, 0.45)
      ),
    []
  );

  const reverseCurve = useMemo(
    () =>
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(1.65, -0.25, 0.45),
        new THREE.Vector3(0.65, -0.85, 0.35),
        new THREE.Vector3(-0.35, -0.2, -0.05)
      ),
    []
  );

  const tubeGeomFwd = useMemo(() => new THREE.TubeGeometry(signalCurve, 44, 0.014, 8, false), [signalCurve]);
  const tubeGeomRev = useMemo(() => new THREE.TubeGeometry(reverseCurve, 44, 0.012, 8, false), [reverseCurve]);

  const particlePositions = useMemo(() => {
    const count = isCompact ? 180 : 320;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 3.2 + (i % 7) * 0.65;
      const theta = i * 2.39996;
      const y = ((i % 29) - 14) * 0.24;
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
      const targetRotY = effectiveReducedMotion ? -0.14 : pointer.x * 0.18 - 0.12;
      const targetRotX = effectiveReducedMotion ? 0.04 : -pointer.y * 0.1 + 0.04;
      const damp = Math.min(1, delta * 4);
      rigRef.current.rotation.y = THREE.MathUtils.lerp(rigRef.current.rotation.y, targetRotY, damp);
      rigRef.current.rotation.x = THREE.MathUtils.lerp(rigRef.current.rotation.x, targetRotX, damp);
      if (!effectiveReducedMotion) {
        rigRef.current.position.y = Math.sin(t * 0.9) * 0.06;
      }
    }

    if (phoneRef.current && !effectiveReducedMotion) {
      phoneRef.current.position.y = -0.15 + Math.sin(t * 1.4 + 1.1) * 0.08;
      phoneRef.current.rotation.y = -0.38 + Math.sin(t * 0.7) * 0.05;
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
      <ambientLight intensity={0.65} color="#cbd5e1" />
      <directionalLight position={[4.5, 5, 5]} intensity={1.7} color="#e2e8f0" />
      <pointLight position={[-3.5, 1.5, 3]} intensity={2.6} color="#38bdf8" distance={10} />
      <pointLight position={[3, -1.5, 2.5]} intensity={1.8} color="#0284c7" distance={9} />

      <points>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={particlePositions.length / 3}
            array={particlePositions}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial size={0.032} color="#38bdf8" transparent opacity={0.55} sizeAttenuation />
      </points>

      <group ref={rigRef} scale={isCompact ? 0.76 : 1} position={[isCompact ? -0.15 : -0.25, 0.08, 0]}>
        {/* Windows Workstation Monitor */}
        <group position={[-0.75, 0.1, -0.15]} rotation={[0, 0.18, 0]}>
          <RoundedBox args={[3.1, 1.88, 0.1]} radius={0.05} smoothness={3}>
            <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.28} />
          </RoundedBox>
          <RoundedBox args={[3.14, 1.92, 0.04]} radius={0.05} smoothness={3} position={[0, 0, -0.04]}>
            <meshStandardMaterial color="#94a3b8" metalness={0.92} roughness={0.22} />
          </RoundedBox>

          {/* Desktop Display Panel */}
          <mesh position={[0, 0, 0.056]}>
            <planeGeometry args={[2.92, 1.7]} />
            {desktopTex ? (
              <meshBasicMaterial map={desktopTex} toneMapped={false} />
            ) : (
              <meshStandardMaterial color="#0b152b" emissive="#0c4a6e" emissiveIntensity={0.35} />
            )}
          </mesh>

          {/* Brushed Metallic Neck & Base */}
          <mesh position={[0, -1.16, -0.08]}>
            <boxGeometry args={[0.24, 0.56, 0.08]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.25} />
          </mesh>
          <RoundedBox args={[1.25, 0.07, 0.62]} radius={0.02} position={[0, -1.42, 0.08]}>
            <meshStandardMaterial color="#64748b" metalness={0.9} roughness={0.24} />
          </RoundedBox>
        </group>

        {/* Floating Android Smartphone */}
        <group ref={phoneRef} position={[1.75, -0.15, 0.55]} rotation={[0.04, -0.38, -0.03]}>
          <RoundedBox args={[0.92, 1.82, 0.09]} radius={0.09} smoothness={3}>
            <meshStandardMaterial color="#0f172a" metalness={0.78} roughness={0.22} />
          </RoundedBox>
          <RoundedBox args={[0.95, 1.85, 0.05]} radius={0.09} smoothness={3} position={[0, 0, -0.025]}>
            <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.2} />
          </RoundedBox>

          <mesh position={[0, 0, 0.049]}>
            <planeGeometry args={[0.82, 1.68]} />
            {mobileTex ? (
              <meshBasicMaterial map={mobileTex} toneMapped={false} />
            ) : (
              <meshStandardMaterial color="#0b1324" emissive="#0c4a6e" emissiveIntensity={0.35} />
            )}
          </mesh>
        </group>

        {/* Glowing Video & DataChannel Signal Paths */}
        <mesh geometry={tubeGeomFwd}>
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.45} />
        </mesh>
        <mesh geometry={tubeGeomRev}>
          <meshBasicMaterial color="#818cf8" transparent opacity={0.4} />
        </mesh>

        {[0, 1, 2].map((idx) => (
          <mesh
            key={idx}
            ref={(el) => {
              pulseRefs.current[idx] = el;
            }}
          >
            <sphereGeometry args={[idx === 2 ? 0.045 : 0.055, 14, 14]} />
            <meshBasicMaterial color={idx === 2 ? '#a5b4fc' : '#38bdf8'} />
          </mesh>
        ))}

        {/* Floating Frosted Glass Security Ring */}
        <mesh position={[0.68, 0.95, 0.45]} rotation={[0.35, -0.2, 0]}>
          <torusGeometry args={[0.26, 0.018, 12, 36]} />
          <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.8} metalness={0.5} />
        </mesh>
      </group>
    </>
  );
};
