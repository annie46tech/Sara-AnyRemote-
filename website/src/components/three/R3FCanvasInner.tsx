import React from 'react';
import { Canvas } from '@react-three/fiber';

interface R3FCanvasInnerProps {
  cameraPosition: [number, number, number];
  fov: number;
  frameloop: 'always' | 'demand';
  onContextLost: () => void;
  children: React.ReactNode;
}

const R3FCanvasInner: React.FC<R3FCanvasInnerProps> = ({
  cameraPosition,
  fov,
  frameloop,
  onContextLost,
  children,
}) => {
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={frameloop}
      camera={{ position: cameraPosition, fov, near: 0.1, far: 60 }}
      gl={{
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener(
          'webglcontextlost',
          (event) => {
            event.preventDefault();
            onContextLost();
          },
          { once: true }
        );
      }}
    >
      {children}
    </Canvas>
  );
};

export default R3FCanvasInner;
