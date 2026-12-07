import type * as THREE from 'three';

/**
 * Static against moving sun-shadow casters in the real picture (round 26, PIPELINE's cached caster path in pass.ts).
 *
 * A shadow-casting light marked static (`markStaticShadowLight`) holds only the static scenery's casters: the pass
 * re-renders its map only when the light's shadow frame changes (the light's or its target's world position, its shadow
 * camera's box or map size: snap the target to whole texels, or coarser, so it changes in steps) or when its owner sets
 * `light.shadow.needsUpdate = true` (the scenery itself changed: re-placed trees, a streamed chunk). Its casters are the
 * objects on `REAL_STATIC_CASTER_LAYER` (with `castShadow`), and only those.
 *
 * Every other shadow-casting light is moving: its map is re-rendered every frame from the casters on the main camera's
 * layers, as before (the cars, the people). An object on the main camera's layers that casts is therefore in every
 * moving map every frame: a static caster must cast from REAL_STATIC_CASTER_LAYER alone (a shadow proxy that shares the
 * visible mesh's geometry and matrix, `castShadow` true, `layers.set(REAL_STATIC_CASTER_LAYER)`), never from the visible
 * mesh, so neither the moving maps nor the world pass draw it. How a material combines the static map with a moving
 * one is the light's owner's (LIGHT's) shader.
 */
export const REAL_STATIC_CASTER_LAYER = 5;

/** A light that casts (three's Light type leaves `shadow` to its subclasses). */
type CastingLight = THREE.Light & { shadow?: THREE.LightShadow; target?: THREE.Object3D };

/** Marks a shadow-casting light as static (see above). Three's own renders then never re-render its map either. */
export function markStaticShadowLight(light: THREE.Light): void {
  light.userData.realShadow = 'static';
  const shadow = (light as CastingLight).shadow;
  if (shadow) { shadow.autoUpdate = false; shadow.needsUpdate = true; }
}

export function isStaticShadowLight(light: THREE.Light): boolean { return light.userData.realShadow === 'static'; }

/** The frame of a light's shadow map, for the static map's re-render test (exported for tests). */
export function shadowFrameKey(light: THREE.Light, out: number[] = []): number[] {
  const shadow = (light as CastingLight).shadow!, camera = shadow.camera as THREE.OrthographicCamera & THREE.PerspectiveCamera;
  const m = light.matrixWorld.elements, target = (light as CastingLight).target?.matrixWorld.elements;
  out.length = 0;
  out.push(m[12]!, m[13]!, m[14]!, target ? target[12]! : 0, target ? target[13]! : 0, target ? target[14]! : 0,
    camera.left ?? 0, camera.right ?? 0, camera.top ?? 0, camera.bottom ?? 0, camera.near, camera.far, camera.fov ?? 0,
    shadow.mapSize.x, shadow.mapSize.y);
  return out;
}

/**
 * The static lights' last drawn frames: `due(light)` says whether its map must be drawn now (its frame changed, its
 * owner set `needsUpdate`, or it has no map yet), and keeps three's own renders off it (`autoUpdate` false).
 */
export function staticShadowFrames() {
  const frames = new WeakMap<THREE.Light, number[]>(), key: number[] = [];
  return {
    due(light: THREE.Light): boolean {
      const shadow = (light as CastingLight).shadow!;
      shadow.autoUpdate = false;
      shadowFrameKey(light, key);
      const last = frames.get(light);
      const moved = !last || key.some((value, i) => value !== last[i]);
      if (moved) frames.set(light, key.slice());
      return moved || shadow.needsUpdate || shadow.map === null;
    },
  };
}
