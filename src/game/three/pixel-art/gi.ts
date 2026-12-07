import * as THREE from 'three';
import { GI_COMPOSITE_GLSL } from './gi-composite';
import { createGiRadiance } from './gi-radiance';
import { artTarget, PIXEL_ART_GRADE, stageMaterial, type createGradeStage, type PixelArtFrame, type PixelArtSharedUniforms, type PixelArtStage } from './stages';

export interface GiOptions {
  /** Strength of local bounce and ambient fill (0–4). Zero bypasses every GI draw. */
  giBounce: number;
  /** Strength of the blue-violet ambient fill relative to the local bounce (0–4). */
  giAmbient: number;
}

export const GI_DEFAULTS: GiOptions = { giBounce: .75, giAmbient: .8 };

export function createGiStage(shared: PixelArtSharedUniforms,
  grade: Pick<ReturnType<typeof createGradeStage>, 'uniforms' | 'done'>,
  reflectReady: THREE.IUniform<number>) {
  const bounce = { value: GI_DEFAULTS.giBounce }, ambient = { value: GI_DEFAULTS.giAmbient };
  // The configured bounce and the frame governor's fade of it (1: the configured picture exactly).
  let configuredBounce = GI_DEFAULTS.giBounce, fade = 1;
  const night = { value: 0 };
  // Round 23 (dusk): how much of the ambient fill the hour allows; 1 by default and at full night (world.ts GI_FILL_NIGHT).
  const fill = { value: 1 };
  const radiance = createGiRadiance(shared, grade.uniforms.toneMappingExposure);
  const output = artTarget(THREE.HalfFloatType, 'SORA pixel-art GI HDR and grade', 2);
  const material = stageMaterial('SORA pixel-art GI composite', shared, /* glsl */ `
${GI_COMPOSITE_GLSL}
${PIXEL_ART_GRADE}
layout(location = 0) out vec4 outHdr;
layout(location = 1) out vec4 outGraded;
void main() {
  ivec2 cell = artCell();
  vec4 base = texelFetch(hdr, cell, 0);
  outHdr = vec4(base.rgb + artGiIndirect(cell, base), base.a);
  outGraded = vec4(artGrade(cell, outHdr.rgb), 1.);
}`, { ...grade.uniforms, ...radiance.uniforms, giExposure: grade.uniforms.toneMappingExposure,
    giBounce: bounce, giNight: night, giAmbient: ambient, giFill: fill, giReflectReady: reflectReady });
  // Inspection reads the actual pair of HDR textures used this frame, even if a later stage rebinds a uniform.
  const input = { value: null as THREE.Texture | null };
  function composite(frame: PixelArtFrame) {
    input.value = shared.hdr.value;
    frame.draw(material, output);
    shared.hdr.value = output.textures[0]!;
    shared.graded.value = output.textures[1]!;
    grade.done.value = true;
  }
  const stage: PixelArtStage = {
    name: 'gi', enabled: true,
    setSize(grid) {
      radiance.setSize(grid);
      output.setSize(grid.artWidth, grid.artHeight);
    },
    beginFrame() { input.value = null; },
    prepare(frame) {
      radiance.render(frame);
      if (stage.enabled) composite(frame);
      else frame.draw(material, output); // Compile it and preserve the disabled stage's HDR/grade handoff.
    },
    render(frame) {
      if (night.value > 0) radiance.render(frame);
      composite(frame);
    },
    dispose() {
      radiance.dispose();
      material.dispose();
      output.dispose();
    },
  };
  return {
    stage, input, output: output.textures[0]!,
    setNight(value: number) { night.value = value; },
    /** Draw the radiance chain once (pass.warmSwitches): history-free, rewritten before each night composite reads it. */
    warmRadiance(frame: PixelArtFrame) { radiance.render(frame); },
    setFill(value: number) { fill.value = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1; },
    /**
     * The frame governor's GI step fades the light in and out (race-governor.ts) instead of switching it in one frame:
     * the indirect light is linear in the bounce, so this scales all of it. No history is touched and the stage stays
     * on; 1 restores the configured bounce exactly.
     */
    setFade(value: number) {
      fade = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1;
      bounce.value = fade === 1 ? configuredBounce : configuredBounce * fade;
    },
    configure(options: GiOptions) {
      configuredBounce = options.giBounce;
      bounce.value = fade === 1 ? configuredBounce : configuredBounce * fade;
      ambient.value = options.giAmbient;
      stage.enabled = configuredBounce > 0;
    },
  };
}
