import * as THREE from 'three';

const installed = new WeakSet<THREE.WebGLRenderer>();
/**
 * Materials wrapped once for every installed renderer (round 26, PIPELINE): a race world has its own renderer, and a
 * Settings change across real and not real builds a fresh world while module-level materials (the period city's, the
 * shop interiors', the nature assets') are shared. A wrapper per renderer chained another layer and key suffix onto
 * every shared material at each switch (a rebuilt pixel world compiled 8 more programs than the page's first) and kept
 * the disposed renderers reachable from the materials.
 */
const materials = new WeakSet<THREE.Material>();
/**
 * The shader objects already edited. A hook copied from a wrapped material onto a new one (a clone chaining its
 * source's onBeforeCompile, as ArchitectureAmbient's do) stacks two wrappers on one compile: in a rebuilt world the
 * second edit redefined soraDirectionalShadow and the program failed to compile (round 26, PIPELINE).
 */
const edited = new WeakSet<object>();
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
  if (installed.has(renderer) || !chunks()) return;
  installed.add(renderer);
  const renderBufferDirect = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    // Some batches select their final range in onBeforeRender or
    // onBeforeShadow, after frustum culling. Three binds uniforms and a
    // vertex array even for an empty range. The matching after-hook is
    // outside renderBufferDirect, so it still restores the batch.
    const instances = object as THREE.InstancedMesh;
    const batch = object as THREE.BatchedMesh & { _multiDrawCount?: number };
    if (geometry.drawRange.count === 0 || (instances.isInstancedMesh && instances.count === 0) ||
        (batch.isBatchedMesh && batch._multiDrawCount === 0)) return;
    // This public entry point precedes Three's program selection. Decorating
    // once here also covers asynchronously loaded and newly created materials,
    // without traversing the scene again or editing global ShaderChunk state.
    // It runs for every draw (about 1,000 a race frame with the shadow and
    // probe passes): fixed parameters and a direct call, no rest array and apply.
    if ((material as THREE.MeshStandardMaterial).isMeshStandardMaterial === true && !materials.has(material)) decorate(material);
    return renderBufferDirect.call(this, camera, scene, geometry, material, object, group);
  };
}

/** The guarded light chunk and the single-shadow vertex chunk, from Three's own (null if the layout no longer matches). */
let guardedChunks: { guarded: string; shadowChunk: string; singleShadow: string } | null | undefined;
function chunks() {
  if (guardedChunks !== undefined) return guardedChunks;
  const source = THREE.ShaderChunk.lights_fragment_begin;
  // Retain Three's default shading if a future shader layout no longer matches.
  const spots = guardLoop(source, '#if ( NUM_SPOT_LIGHTS > 0 )', directCall, 'directLight.visible');
  if (spots === null) return guardedChunks = null;
  // A black spot light (a late-day route's lamps by afternoon, a pool slot with no lamp near) contributes exactly
  // nothing: skip its direction, attenuation, cookie and shadow as well, on one uniform for the whole draw (no
  // fragments diverge).
  const black = guardSpotBody(spots, 'spotLight.color != vec3( 0.0 )') ?? spots;
  const guarded = guardLoop(black, '#if ( NUM_RECT_AREA_LIGHTS > 0 )', rectAreaCall, 'rectAreaLight.color != vec3( 0.0 )') ?? black;
  const shadowChunk = THREE.ShaderChunk.shadowmap_vertex;
  return guardedChunks = { guarded, shadowChunk, singleShadow: shadowChunk.replace('directionalShadowMatrix[ i ]', 'soraDirectionalShadow') };
}

/** Wraps a standard material once; its guard applies when an installed renderer compiles it, never another one. */
function decorate(material: THREE.Material): void {
  const found = chunks();
  if (!found || !(material as THREE.MeshStandardMaterial).isMeshStandardMaterial || materials.has(material)) return;
  materials.add(material);
  const { guarded, shadowChunk, singleShadow } = found;
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey;
  // Three's default key reads onBeforeCompile.toString(). Preserve the old
  // hook's identity before replacing it; custom keys may remain dynamic.
  const defaultKey = key === THREE.Material.prototype.customProgramCacheKey ? key.call(material) : undefined;
  material.onBeforeCompile = function (shader, activeRenderer) {
    compile.call(this, shader, activeRenderer);
    if (installed.has(activeRenderer) && !edited.has(shader)) {
      edited.add(shader);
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
    // A clone keyed after a wrapped source (ArchitectureAmbient's, in a rebuilt world) carries the suffix inside its
    // own: keep it once, at the end, so the clone shares the program of one made before its source was wrapped (they
    // compile the same text: the edits are made once, on anchors the clone's own edits do not touch). Without this, a
    // rebuilt world compiled 3 programs more than a fresh load (round 26, PIPELINE).
    return `${(defaultKey ?? key.call(this)).split(`:${LIGHT_EARLY_OUT_KEY}`).join('')}:${LIGHT_EARLY_OUT_KEY}`;
  };
  material.needsUpdate = true;
}

/** Decorate every standard material in `scene` now, so renderer.compile()
 * builds the same programs its draws will use (draws decorate lazily). */
export function prepareSpotlightEarlyOut(renderer: THREE.WebGLRenderer, scene: THREE.Object3D): void {
  if (!installed.has(renderer)) return;
  scene.traverse(object => {
    const material = (object as THREE.Mesh).material;
    if (material) for (const each of Array.isArray(material) ? material : [material]) decorate(each);
  });
}
