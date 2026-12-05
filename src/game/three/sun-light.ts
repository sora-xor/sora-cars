import * as THREE from 'three';

/**
 * Graphics round 25 (light): the sun as the cutscene paintings use it.
 *
 * A spring dawn (Nikko's Sakura Pass, Tokyo's last chapter) stood in one even shade: the true sun is about 11 degrees up,
 * the buildings and banks shade the whole near road, and the hemisphere fill (1.45 against a 1.8 key) left the sun about
 * a fifth of the road's light. The paintings (sunrise-wide, the true-light Nikko and Tokyo sunrise repaints, every
 * golden-hour cut) light the road in long warm bands with the cars' and poles' shadows lying across it toward the
 * viewer, cool violet in the shade. The late-day routes already stand their shadow-casting key higher than the painted
 * sun (GOLDEN_KEY_ELEVATION in world.ts); `dawnSunLight` does the same for a dawn and moves light from the fill to the
 * key, so the shade stays cool and the sunlit road reads warm against it. The painted sun stays where it was.
 *
 * In November the same raised dawn key was dropped because its branch shadows "blinked in motion". The shadow camera
 * follows the race and moved by fractions of a shadow texel every frame, so every shadow edge crawled across the
 * texels: `snapShadowTarget` moves it in whole texels of its own view instead, so a still caster always lands on the
 * same texels and its shadow holds still on the road. Where the sun itself moves (Tokyo's chapter clock turns its bearing
 * every frame) snapping cannot hold the shadows still, and the thin pole and branch shadows still reversed from frame to
 * frame (Tokyo's sunrise near road: 2.2% of its cells against 0.5% before). The dawn key's shadows are therefore also
 * softer (`shadowRadius`, the PCF filter radius; a low sun's penumbra is wide): at radius 6 the near road reversed in
 * 1.1% of its cells, while the cars' and banks' long shadows still lie across it.
 */
export interface DawnSunLight {
  /** Elevation (rad) of the shadow-casting key at a full dawn. */
  readonly elevation: number;
  /** Added to the key light's intensity at a full dawn. */
  readonly key: number;
  /** Added to the hemisphere fill's intensity at a full dawn (negative: taken from it). */
  readonly fill: number;
  /** Added to the environment (image-based) light's intensity at a full dawn. */
  readonly environment: number;
  /** The key's PCF shadow radius at a full dawn (three.js's default, 1, otherwise). */
  readonly shadowRadius: number;
}

/** Round 25's dawn sun (see the module comment); tuned on Nikko and Tokyo's sunrise against their repaints. */
export const DAWN_SUN: DawnSunLight = { elevation: .44, key: 1.4, fill: -.6, environment: -.05, shadowRadius: 6 };

export interface SunLightState { elevation: number; key: number; fill: number; environment: number; shadowRadius: number }

/**
 * The dawn's share of the round-25 sun applied to the light the mood gives (`share` 0 returns it unchanged; `dawn` is
 * world.ts's spring-dawn weight, 0 outside a dawn). Writes into and returns `out`.
 */
export function dawnSunLight(out: SunLightState, dawn: number, share: number, sun: DawnSunLight = DAWN_SUN): SunLightState {
  const t = THREE.MathUtils.clamp((Number.isFinite(dawn) ? dawn : 0) * (Number.isFinite(share) ? share : 0), 0, 1);
  if (t <= 0) return out;
  out.elevation = THREE.MathUtils.lerp(out.elevation, Math.max(out.elevation, sun.elevation), t);
  out.key = Math.max(0, out.key + sun.key * t);
  out.fill = Math.max(0, out.fill + sun.fill * t);
  out.environment = Math.max(0, out.environment + sun.environment * t);
  out.shadowRadius = THREE.MathUtils.lerp(out.shadowRadius, Math.max(out.shadowRadius, sun.shadowRadius), t);
  return out;
}

const axisX = new THREE.Vector3(), axisY = new THREE.Vector3(), axisZ = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Moves a directional light's shadow target (and so its shadow camera, which looks at it from along `direction`) by
 * less than one shadow texel, onto the texel grid of the shadow camera's own view. `direction` points from the target
 * toward the light (unit); `camera` is the light's orthographic shadow camera and `mapSize` its shadow map. The basis
 * is the one three.js builds when the shadow camera looks at the target (its up is world up). Returns the target.
 */
export function snapShadowTarget(target: THREE.Vector3, direction: THREE.Vector3, camera: THREE.OrthographicCamera,
  mapSize: THREE.Vector2): THREE.Vector3 {
  axisZ.copy(direction);
  if (!(axisZ.lengthSq() > 1e-12)) return target;
  axisZ.normalize();
  axisX.crossVectors(UP, axisZ);
  if (!(axisX.lengthSq() > 1e-12)) return target;
  axisX.normalize();
  axisY.crossVectors(axisZ, axisX);
  const stepX = (camera.right - camera.left) / Math.max(1, mapSize.x), stepY = (camera.top - camera.bottom) / Math.max(1, mapSize.y);
  if (!(stepX > 0 && stepY > 0)) return target;
  const x = target.dot(axisX), y = target.dot(axisY);
  return target.addScaledVector(axisX, Math.round(x / stepX) * stepX - x).addScaledVector(axisY, Math.round(y / stepY) * stepY - y);
}
