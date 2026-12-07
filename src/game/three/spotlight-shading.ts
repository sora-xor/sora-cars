import * as THREE from 'three';

const installed = new WeakSet<THREE.WebGLRenderer>();
const decorators = new WeakMap<THREE.WebGLRenderer, (material: THREE.Material) => void>();
const directCall = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
const rectAreaCall = 'RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
/** Program cache suffix of the guarded light chunk. */
export const LIGHT_EARLY_OUT_KEY = 'sora-spotlight-early-out-v3';

/** Guard the one call inside the loop that starts at `marker`; null if the layout no longer matches. */
function guardLoop(source: string, marker: string, call: string, condition: string): string | null {
  const start = source.indexOf(marker);
  const end = source.indexOf('#pragma unroll_loop_end', start);
  if (start < 0 || end < 0) return null;
  const loop = source.slice(start, end);
  if (loop.split(call).length !== 2) return null;
  return source.slice(0, start) + loop.replace(call, `if ( ${condition} ) { ${call} }`) + source.slice(end);
}

const spotFetch = 'spotLight = spotLights[ i ];';

/**
 * Wrap the rest of each spot light's loop body (direction, attenuation, cookie, shadow and BRDF) in `condition`; null if
 * the layout no longer matches. Every later light loop writes `directLight` before reading it, so a skipped body
 * leaves nothing behind.
 */
function guardSpotBody(source: string, condition: string): string | null {
  const start = source.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )');
  const end = source.indexOf('#pragma unroll_loop_end', start);
  if (start < 0 || end < 0) return null;
  const loop = source.slice(start, end);
  const fetch = loop.indexOf(spotFetch), close = loop.lastIndexOf('}');
  if (loop.split(spotFetch).length !== 2 || close < fetch) return null;
  const at = fetch + spotFetch.length;
  return source.slice(0, start) + loop.slice(0, at) + ` if ( ${condition} ) {` + loop.slice(at, close) + '} ' + loop.slice(close)
    + source.slice(end);
}

/** Skip the physical BRDF only when Three has already found exactly zero spot
 * illumination, and the whole light when its colour is exactly black. A lit
 * light's attenuation, cookies and shadows stay unchanged.
 * This saves the many out-of-range street/shop/headlight fragment evaluations.
 *
 * Rect area lights get the same exact skip while their colour is zero: their
 * LTC integrals (two or three per light) ran for every lit fragment even with
 * the shop tubes dark, which they always are beside the period city's fixtures.
 * The condition is one uniform for the whole draw, so no fragments diverge.
 */
export function installSpotlightEarlyOut(renderer: THREE.WebGLRenderer): void {
  if (installed.has(renderer)) return;
  const source = THREE.ShaderChunk.lights_fragment_begin;
  // Retain Three's default shading if a future shader layout no longer matches.
  const spots = guardLoop(source, '#if ( NUM_SPOT_LIGHTS > 0 )', directCall, 'directLight.visible');
  if (spots === null) return;
  // A black spot light (a late-day route's lamps by afternoon, a pool slot with no lamp near) contributes exactly
  // nothing: skip its direction, attenuation, cookie and shadow as well, on one uniform for the whole draw (no
  // fragments diverge).
  const black = guardSpotBody(spots, 'spotLight.color != vec3( 0.0 )') ?? spots;
  const guarded = guardLoop(black, '#if ( NUM_RECT_AREA_LIGHTS > 0 )', rectAreaCall, 'rectAreaLight.color != vec3( 0.0 )') ?? black;
  const shadowChunk = THREE.ShaderChunk.shadowmap_vertex;
  const singleShadow = shadowChunk.replace('directionalShadowMatrix[ i ]', 'soraDirectionalShadow');
  installed.add(renderer);

  const materials = new WeakSet<THREE.Material>();
  const decorate = (material: THREE.Material) => {
    if (!(material as THREE.MeshStandardMaterial).isMeshStandardMaterial || materials.has(material)) return;
    materials.add(material);
    const compile = material.onBeforeCompile, key = material.customProgramCacheKey;
    // Three's default key reads onBeforeCompile.toString(). Preserve the old
    // hook's identity before replacing it; custom keys may remain dynamic.
    const defaultKey = key === THREE.Material.prototype.customProgramCacheKey ? key.call(material) : undefined;
    material.onBeforeCompile = function (shader, activeRenderer) {
      compile.call(this, shader, activeRenderer);
      if (activeRenderer === renderer) {
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', guarded);
        // Three uploads a mat4 array on every material refresh. Its single-matrix path skips
        // an unchanged value, as on the race courses sharing one directional shadow map.
        const shadows = shader.uniforms.directionalShadowMatrix;
        if (shadows && singleShadow !== shadowChunk && shader.vertexShader.includes('#include <shadowmap_pars_vertex>')
          && shader.vertexShader.includes('#include <shadowmap_vertex>')) {
          shader.uniforms.soraDirectionalShadow = { get value() { return shadows.value[0]; } };
          shader.vertexShader = shader.vertexShader
            .replace('#include <shadowmap_pars_vertex>', `#include <shadowmap_pars_vertex>
              #if NUM_DIR_LIGHT_SHADOWS == 1
                uniform mat4 soraDirectionalShadow;
              #endif`)
            .replace('#include <shadowmap_vertex>', `#if NUM_DIR_LIGHT_SHADOWS == 1
              ${singleShadow}
              #else
                #include <shadowmap_vertex>
              #endif`);
        }
      }
    };
    material.customProgramCacheKey = function () {
      return `${defaultKey ?? key.call(this)}:${LIGHT_EARLY_OUT_KEY}`;
    };
    material.needsUpdate = true;
  };
  decorators.set(renderer, decorate);
  const renderBufferDirect = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    // This public entry point precedes Three's program selection. Decorating
    // once here also covers asynchronously loaded and newly created materials,
    // without traversing the scene again or editing global ShaderChunk state.
    // It runs for every draw (about 1,000 a race frame with the shadow and
    // probe passes): fixed parameters and a direct call, no rest array and apply.
    if ((material as THREE.MeshStandardMaterial).isMeshStandardMaterial === true && !materials.has(material)) decorate(material);
    return renderBufferDirect.call(this, camera, scene, geometry, material, object, group);
  };
}

/** Decorate every standard material in `scene` now, so renderer.compile()
 * builds the same programs its draws will use (draws decorate lazily). */
export function prepareSpotlightEarlyOut(renderer: THREE.WebGLRenderer, scene: THREE.Object3D): void {
  const decorate = decorators.get(renderer);
  if (!decorate) return;
  scene.traverse(object => {
    const material = (object as THREE.Mesh).material;
    if (material) for (const each of Array.isArray(material) ? material : [material]) decorate(each);
  });
}
