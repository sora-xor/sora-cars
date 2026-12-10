import * as THREE from 'three';

/**
 * Round 27 (FRAME second pass, stability in motion): thin cables at least one world pixel across.
 *
 * The real picture's world target has no MSAA (aa 1 is a spatial edge filter), so a modelled cable thinner than a pixel
 * (infrastructure.ts's overhead lines: 2.4 cm tubes, under a pixel past about 28 m at 1080 rows) is drawn only where a
 * pixel centre happens to fall inside it: broken dashes that crawl along the wire as the car moves (Irohazaka's poles,
 * the `--strip` sheets in output/r27/frame/strip). The edge filter cannot join samples that were never drawn. Here the
 * tube grows along its normals, in the vertex shader, until its narrowest width across is 1.2 world pixels at its depth,
 * so it stays one unbroken pixel-wide line far off, as the city's screen-space wires (period-city/wires.ts) and the
 * reference's cutscene streets draw theirs. Near (thicker than a pixel) it is drawn as modelled. Its shadow is three's
 * depth material, so it keeps the modelled radius.
 *
 * `realThinWire.height` is the world target's drawn height in pixels (the real pass sets it before the world render).
 */
export const realThinWire = { height: { value: 1080 }, minPixels: { value: 1.2 } };

/** `radius` is the tube's (to its vertices), `sides` its radial segments: the narrowest width across is the polygon's. */
export function decorateThinWire(material: THREE.Material, radius: number, sides = 5): void {
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.soraWireHeight = realThinWire.height;
    shader.uniforms.soraWireMinPixels = realThinWire.minPixels;
    // Its inscribed radius (a pentagon's is 0.81 of its vertices'): what a view across its flat side sees.
    shader.uniforms.soraWireRadius = { value: radius };
    shader.uniforms.soraWireInscribed = { value: Math.cos(Math.PI / Math.max(3, sides)) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float soraWireHeight;\nuniform float soraWireMinPixels;\nuniform float soraWireRadius;\nuniform float soraWireInscribed;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    // One world pixel at this vertex's depth, in metres (an orthographic view: its own scale).
    float soraDepth = max(-(modelViewMatrix * vec4(transformed, 1.0)).z, 1e-3);
    float soraPixel = 2.0 * (projectionMatrix[3][3] > 0.5 ? 1.0 : soraDepth) / (projectionMatrix[1][1] * soraWireHeight);
    float soraGrow = max(0.0, 0.5 * soraWireMinPixels * soraPixel / soraWireInscribed - soraWireRadius);
    transformed += normalize(objectNormal) * soraGrow;
  }`);
  };
  material.customProgramCacheKey = () => `${previousKey.call(material)}|sora-thin-wire`;
  material.needsUpdate = true;
}
