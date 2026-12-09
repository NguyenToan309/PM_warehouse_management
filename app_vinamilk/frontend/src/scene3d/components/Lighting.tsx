import { BakeShadows, Environment, Lightformer } from "@react-three/drei";

interface LightingProps {
  shadowMapSize?: 1024 | 2048;
  bakeStaticShadows?: boolean;
}

/**
 * 100% offline procedural PBR lighting + Lightformer environment rig (SPEC §2.4).
 * Zero external HDRI/network requests.
 */
export function Lighting({ shadowMapSize = 2048, bakeStaticShadows = true }: LightingProps) {
  return (
    <>
      <Environment resolution={256} frames={1} background={false}>
        {/* 6 high-bay overhead LED strips for steel/glass/clearcoat specular highlights */}
        {[-12, -6, 0, 6, 12, 18].map((x) => (
          <Lightformer
            key={x}
            form="rect"
            intensity={3}
            color="#f4f7ff"
            position={[x, 14, 4]}
            rotation-x={Math.PI / 2}
            scale={[1.2, 40, 1]}
          />
        ))}
        {/* Cool light panel near Cold Storage CL, warm dock panel near loading bays */}
        <Lightformer
          form="rect"
          intensity={1.2}
          color="#cfe6ff"
          position={[-30, 6, 4]}
          rotation-y={Math.PI / 2}
          scale={[30, 8, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.0}
          color="#ffe2c0"
          position={[30, 6, 4]}
          rotation-y={-Math.PI / 2}
          scale={[30, 8, 1]}
        />
        <Lightformer form="ring" intensity={0.6} color="#ffffff" position={[0, 30, 0]} scale={12} />
      </Environment>

      <hemisphereLight args={["#dfe8f2", "#5a5f63", 0.35]} />

      {/* Single tight-frustum shadow-casting directional sun/skylight */}
      <directionalLight
        position={[-18, 30, -16]}
        intensity={1.35}
        castShadow
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-left={-28}
        shadow-camera-right={26}
        shadow-camera-top={26}
        shadow-camera-bottom={-32}
        shadow-camera-near={5}
        shadow-camera-far={95}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />

      {bakeStaticShadows && <BakeShadows />}
    </>
  );
}
