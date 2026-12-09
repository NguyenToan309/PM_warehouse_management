import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";

export type QualityPreset = "HIGH" | "MEDIUM" | "LOW";

interface EffectsProps {
  quality: QualityPreset;
}

/**
 * Offline post-processing stack calibrated for React 18 / Three 0.169 (SPEC §2.4).
 * Note: Canvas gl.toneMapping is set to THREE.NoToneMapping so ToneMapping here runs strictly once.
 */
export function Effects({ quality }: EffectsProps) {
  if (quality === "LOW") {
    return (
      <EffectComposer multisampling={0} enableNormalPass={false}>
        <SMAA />
        <Vignette offset={0.25} darkness={0.35} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    );
  }

  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO
        halfRes
        aoRadius={1.2}
        intensity={2.4}
        distanceFalloff={1}
        quality={quality === "HIGH" ? "medium" : "performance"}
      />
      <Bloom mipmapBlur luminanceThreshold={1.0} intensity={0.55} />
      <SMAA />
      <Vignette offset={0.25} darkness={0.38} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
