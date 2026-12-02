/* eslint-disable react/no-unknown-property -- React Three Fiber elements take three.js properties */
// The 3D hero (F54, spec 13.3): six low-poly fruits floating and slowly turning. Scrolling
// moves the camera through them. The shapes are built in code (no model files, DECISIONS D67).
// Loaded only when the page decides it may run (useCanvasAllowed).
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { Vector2 } from 'three';

// The fruits' own colours; these are the models' materials, not interface colours.
const COLOR = {
  orange: '#F28C28',
  mango: '#F5B041',
  strawberry: '#D9304F',
  banana: '#F7DC6F',
  apple: '#C0392B',
  cherry: '#B71C3C',
  leaf: '#2E8B57',
  stem: '#6B4E2E',
};

const Skin = ({ color }) => <meshStandardMaterial color={color} flatShading roughness={0.7} />;

function Stem({ position, height = 0.35, rotation }) {
  return (
    <mesh position={position} rotation={rotation}>
      <cylinderGeometry args={[0.035, 0.045, height, 5]} />
      <Skin color={COLOR.stem} />
    </mesh>
  );
}
function Leaf({ position, rotation }) {
  return (
    <mesh position={position} rotation={rotation} scale={[0.32, 0.05, 0.16]}>
      <icosahedronGeometry args={[1, 0]} />
      <Skin color={COLOR.leaf} />
    </mesh>
  );
}

const Orange = () => (
  <>
    <mesh>
      <icosahedronGeometry args={[0.85, 2]} />
      <Skin color={COLOR.orange} />
    </mesh>
    <Leaf position={[0.2, 0.9, 0]} rotation={[0, 0.4, 0.3]} />
  </>
);
const Mango = () => (
  <>
    <mesh scale={[0.75, 1.05, 0.62]} rotation={[0, 0, 0.45]}>
      <icosahedronGeometry args={[0.9, 2]} />
      <Skin color={COLOR.mango} />
    </mesh>
    <Stem position={[-0.42, 0.95, 0]} rotation={[0, 0, 0.45]} height={0.2} />
  </>
);
// Half of the outline, from the tip to the top; the lathe turns it around.
const BERRY = [
  [0, -0.85],
  [0.28, -0.6],
  [0.52, -0.15],
  [0.62, 0.25],
  [0.48, 0.5],
  [0, 0.58],
].map(([x, y]) => new Vector2(x, y));
const Strawberry = () => (
  <>
    <mesh>
      <latheGeometry args={[BERRY, 9]} />
      <Skin color={COLOR.strawberry} />
    </mesh>
    {[0, 1, 2, 3, 4].map((i) => (
      <group key={i} rotation={[0, (i * Math.PI * 2) / 5, 0]}>
        <Leaf position={[0.26, 0.6, 0]} rotation={[0, 0, -0.25]} />
      </group>
    ))}
    <Stem position={[0, 0.72, 0]} height={0.25} />
  </>
);

const BEND = 2.1; // radians of the banana's curve
const Banana = () => (
  <group rotation={[0, 0, -2.6]} position={[0, 0.55, 0]}>
    <mesh>
      <torusGeometry args={[0.9, 0.24, 7, 12, BEND]} />
      <Skin color={COLOR.banana} />
    </mesh>
    {[0, BEND].map((angle) => (
      <mesh
        key={angle}
        position={[0.9 * Math.cos(angle), 0.9 * Math.sin(angle), 0]}
        rotation={[0, 0, angle]}
        scale={[0.8, 1.5, 0.8]}
      >
        <icosahedronGeometry args={[0.27, 1]} />
        <Skin color={COLOR.banana} />
      </mesh>
    ))}
  </group>
);
const Apple = () => (
  <>
    <mesh scale={[1, 0.92, 1]}>
      <icosahedronGeometry args={[0.8, 2]} />
      <Skin color={COLOR.apple} />
    </mesh>
    <Stem position={[0, 0.85, 0]} rotation={[0, 0, 0.2]} />
    <Leaf position={[0.28, 0.92, 0]} rotation={[0, 0, 0.4]} />
  </>
);
const Cherry = () => (
  <>
    {[-0.38, 0.38].map((x) => (
      <group key={x} position={[x, -0.3, 0]}>
        <mesh>
          <icosahedronGeometry args={[0.36, 1]} />
          <Skin color={COLOR.cherry} />
        </mesh>
        <Stem position={[-x / 2, 0.6, 0]} rotation={[0, 0, x * 0.8]} height={0.9} />
      </group>
    ))}
  </>
);

// Kept away from the text in the middle: at the sides on wide screens (position), above and
// below it on tall ones such as phones (tall).
const FRUITS = [
  { Shape: Orange, position: [-4.7, 1.4, -0.5], tall: [-1.9, 5.3, 0], speed: 0.5 },
  { Shape: Mango, position: [4.7, 1.5, -0.6], tall: [1.8, 5.5, -0.4], speed: 0.4 },
  { Shape: Strawberry, position: [-4.2, -1.7, 0.2], tall: [-2, -5.1, 0], speed: 0.6 },
  { Shape: Banana, position: [4.2, -1.6, 0], tall: [2, -5, 0], speed: 0.45 },
  { Shape: Apple, position: [-1.6, 2.6, -2.5], tall: [0, 6.2, -2.5], speed: 0.35 },
  { Shape: Cherry, position: [1.7, -2.7, -1.6], tall: [0, -5.6, -1.2], speed: 0.55 },
];

function Fruit({ Shape, position, tall, speed, index }) {
  const ref = useRef(null);
  const isTall = useThree(({ size }) => size.width < size.height);
  const place = isTall ? tall : position;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * speed + index * 1.7;
    ref.current.position.y = place[1] + Math.sin(t) * 0.22;
    ref.current.rotation.set(Math.sin(t * 0.6) * 0.3, t * 0.6, 0);
  });
  return (
    <group ref={ref} position={place}>
      <Shape />
    </group>
  );
}

// progress.current goes 0 -> 1 as the page scrolls; the camera follows smoothly. It starts far
// enough back to show the whole arrangement of this screen shape.
function CameraRig({ progress }) {
  const { camera, size } = useThree();
  useFrame((_, delta) => {
    const aspect = size.width / size.height;
    const start = aspect < 1 ? Math.max(13, 7.6 / aspect) : Math.max(8, 15.5 / aspect);
    const target = start - progress.current * (start - 1.5);
    camera.position.z += (target - camera.position.z) * Math.min(1, delta * 6);
  });
  return null;
}

export default function HeroScene({ progress, onReady, onFail }) {
  const box = useRef(null);
  const [visible, setVisible] = useState(true);

  // Off screen: draw only on demand, so scrolling down costs no battery.
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={box} className="absolute inset-0" aria-hidden="true">
      <Canvas
        dpr={[1, 1.5]}
        frameloop={visible ? 'always' : 'demand'}
        camera={{ position: [0, 0, 9], fov: 45 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', onFail, { once: true });
          onReady();
        }}
      >
        <hemisphereLight args={['#ffffff', '#f3e5c8', 2.2]} />
        <directionalLight position={[4, 6, 6]} intensity={1.8} />
        {FRUITS.map((fruit, i) => (
          <Fruit key={i} index={i} {...fruit} />
        ))}
        <CameraRig progress={progress} />
      </Canvas>
    </div>
  );
}
