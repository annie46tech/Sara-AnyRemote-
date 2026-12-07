import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';

export interface RoundedPanelProps {
  args: [number, number, number];
  radius?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  children: React.ReactNode;
}

/**
 * Pure Three.js rounded prism geometry eliminating heavy helper library imports.
 */
export const RoundedPanel: React.FC<RoundedPanelProps> = ({
  args,
  radius = 0.05,
  position,
  rotation,
  children,
}) => {
  const [width, height, depth] = args;

  const geometry = useMemo(() => {
    const r = Math.min(radius, width * 0.45, height * 0.45);
    const w = Math.max(0.01, width - r * 2);
    const h = Math.max(0.01, height - r * 2);
    const x = -w / 2;
    const y = -h / 2;

    const shape = new THREE.Shape();
    shape.moveTo(x, y - r);
    shape.lineTo(x + w, y - r);
    shape.quadraticCurveTo(x + w + r, y - r, x + w + r, y);
    shape.lineTo(x + w + r, y + h);
    shape.quadraticCurveTo(x + w + r, y + h + r, x + w, y + h + r);
    shape.lineTo(x, y + h + r);
    shape.quadraticCurveTo(x - r, y + h + r, x - r, y + h);
    shape.lineTo(x - r, y);
    shape.quadraticCurveTo(x - r, y - r, x, y - r);

    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.005, depth),
      bevelEnabled: false,
      curveSegments: 6,
    });
    extrude.translate(0, 0, -depth / 2);
    return extrude;
  }, [width, height, depth, radius]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  return (
    <mesh geometry={geometry} position={position} rotation={rotation}>
      {children}
    </mesh>
  );
};
