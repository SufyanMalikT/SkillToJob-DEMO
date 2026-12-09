import { Float, Sparkles } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useTheme } from '../../theme/useTheme';

interface SkillNetworkSceneProps {
  isPaused: boolean;
}

interface NetworkData {
  nodes: Array<{ position: [number, number, number]; color: string; radius: number }>;
  edgePositions: Float32Array;
}

function buildNetworkData(isDark: boolean): NetworkData {
  const count = 20;
  const radius = 1.68;
  const palette = isDark
    ? ['#5dd6c0', '#34d399', '#38bdf8']
    : ['#0f766e', '#059669', '#0284c7'];
  const points: THREE.Vector3[] = [];

  for (let i = 0; i < count; i += 1) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    points.push(
      new THREE.Vector3(
        radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.sin(phi) * Math.sin(theta),
        radius * Math.cos(phi),
      ),
    );
  }

  const edgeCoords: number[] = [];
  for (let i = 0; i < count; i += 1) {
    for (let j = i + 1; j < count; j += 1) {
      if (points[i].distanceTo(points[j]) < 1.58) {
        edgeCoords.push(
          points[i].x,
          points[i].y,
          points[i].z,
          points[j].x,
          points[j].y,
          points[j].z,
        );
      }
    }
  }

  return {
    nodes: points.map((p, idx) => ({
      position: [p.x, p.y, p.z],
      color: palette[idx % palette.length],
      radius: idx % 4 === 0 ? 0.068 : 0.048,
    })),
    edgePositions: new Float32Array(edgeCoords),
  };
}

function SkillGlobe({ isPaused, isDark }: { isPaused: boolean; isDark: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const ringOneRef = useRef<THREE.Mesh>(null);
  const ringTwoRef = useRef<THREE.Mesh>(null);

  const network = useMemo(() => buildNetworkData(isDark), [isDark]);

  const colors = isDark
    ? {
        core: '#142124',
        wireframe: '#5dd6c0',
        edges: '#38bdf8',
        ringOne: '#5dd6c0',
        ringTwo: '#34d399',
        tileBase: '#19272a',
        tileEmissiveA: '#5dd6c0',
        tileEmissiveB: '#34d399',
      }
    : {
        core: '#eff2ef',
        wireframe: '#0f766e',
        edges: '#0284c7',
        ringOne: '#0f766e',
        ringTwo: '#059669',
        tileBase: '#ffffff',
        tileEmissiveA: '#0f766e',
        tileEmissiveB: '#0284c7',
      };

  useFrame((state, delta) => {
    if (isPaused || !groupRef.current) {
      return;
    }

    const clampedDelta = Math.min(delta, 0.05);
    groupRef.current.rotation.y += clampedDelta * 0.14;

    const targetX = state.pointer.y * 0.18;
    const targetZ = -state.pointer.x * 0.12;
    groupRef.current.rotation.x = THREE.MathUtils.lerp(
      groupRef.current.rotation.x,
      targetX,
      0.04,
    );
    groupRef.current.rotation.z = THREE.MathUtils.lerp(
      groupRef.current.rotation.z,
      targetZ,
      0.04,
    );

    if (ringOneRef.current) {
      ringOneRef.current.rotation.z += clampedDelta * 0.12;
    }
    if (ringTwoRef.current) {
      ringTwoRef.current.rotation.z -= clampedDelta * 0.09;
    }
  });

  return (
    <group ref={groupRef}>
      <mesh>
        <icosahedronGeometry args={[1.18, 2]} />
        <meshStandardMaterial
          color={colors.core}
          roughness={0.55}
          metalness={isDark ? 0.35 : 0.15}
          transparent
          opacity={isDark ? 0.78 : 0.88}
        />
      </mesh>

      <mesh>
        <icosahedronGeometry args={[1.42, 2]} />
        <meshBasicMaterial
          color={colors.wireframe}
          wireframe
          transparent
          opacity={isDark ? 0.18 : 0.22}
        />
      </mesh>

      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[network.edgePositions, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color={colors.edges} transparent opacity={isDark ? 0.35 : 0.42} />
      </lineSegments>

      {network.nodes.map((node, index) => (
        <mesh key={index} position={node.position}>
          <sphereGeometry args={[node.radius, 12, 12]} />
          <meshStandardMaterial
            color={node.color}
            emissive={node.color}
            emissiveIntensity={isDark ? 0.75 : 0.35}
          />
        </mesh>
      ))}

      <mesh ref={ringOneRef} rotation={[Math.PI / 2.6, 0.35, 0]}>
        <torusGeometry args={[2.12, 0.01, 12, 84]} />
        <meshBasicMaterial color={colors.ringOne} transparent opacity={isDark ? 0.4 : 0.35} />
      </mesh>

      <mesh ref={ringTwoRef} rotation={[-Math.PI / 3.1, -0.45, 0.2]}>
        <torusGeometry args={[2.28, 0.008, 12, 84]} />
        <meshBasicMaterial color={colors.ringTwo} transparent opacity={isDark ? 0.32 : 0.28} />
      </mesh>

      <Float speed={isPaused ? 0 : 1.4} rotationIntensity={0.2} floatIntensity={0.25}>
        <mesh position={[2.05, 0.58, 0.55]} rotation={[0.2, -0.4, 0.1]}>
          <boxGeometry args={[0.34, 0.22, 0.025]} />
          <meshStandardMaterial
            color={colors.tileBase}
            emissive={colors.tileEmissiveA}
            emissiveIntensity={isDark ? 0.28 : 0.18}
            roughness={0.35}
          />
        </mesh>
      </Float>

      <Float speed={isPaused ? 0 : 1.2} rotationIntensity={0.18} floatIntensity={0.25}>
        <mesh position={[-1.98, -0.52, 0.65]} rotation={[-0.15, 0.45, -0.1]}>
          <boxGeometry args={[0.32, 0.2, 0.025]} />
          <meshStandardMaterial
            color={colors.tileBase}
            emissive={colors.tileEmissiveB}
            emissiveIntensity={isDark ? 0.28 : 0.18}
            roughness={0.35}
          />
        </mesh>
      </Float>
    </group>
  );
}

export default function SkillNetworkScene({ isPaused }: SkillNetworkSceneProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0.15, 5.4], fov: 42 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      className="h-full w-full"
    >
      <ambientLight intensity={isDark ? 0.7 : 1.15} />
      <pointLight position={[5, 4, 5]} intensity={isDark ? 2.2 : 1.6} color={isDark ? '#5dd6c0' : '#0f766e'} />
      <pointLight position={[-5, -3, -4]} intensity={isDark ? 1.1 : 0.9} color={isDark ? '#38bdf8' : '#0284c7'} />
      <SkillGlobe isPaused={isPaused} isDark={isDark} />
      <Sparkles
        count={36}
        scale={4.8}
        size={1.4}
        speed={isPaused ? 0 : 0.2}
        opacity={isDark ? 0.4 : 0.25}
        color={isDark ? '#5dd6c0' : '#0f766e'}
      />
    </Canvas>
  );
}
