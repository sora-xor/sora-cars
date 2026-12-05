import * as THREE from 'three';
import type { CityMeshBuilder } from './geometry';

/**
 * Light pools on the pavement before the lit fronts (graphics round 25, docs/graphics-r25/city.md).
 *
 * In the night targets (kanda-night-l095, the office street, Aizu Nanokamachi), what separates the painted streets from
 * ours at a glance is light, not geometry: each lit front lays warm light on the pavement before it, out to the kerb,
 * and the pavement falls back to cool shade a few steps along. Round 23's bounce light (world-gi.ts) does this for the
 * eight fronts nearest the camera, so the frame's eye-level band went dark a few shops ahead. Here every lit front
 * carries its own pool, baked into the city's geometry: faces on the frontage, the raised walk's top and the curb's face,
 * a little wider than the opening, whose warm light falls off toward the kerb and fades at its ends. It is added to the frame
 * (no three.js light, no shadow, no depth write) after dark only, so a day frame is unchanged.
 *
 * `shopPools` (PeriodCity.shopPools): 1 builds the pools; 0 builds the street exactly as before (build time; setting it
 * rebuilds). `shopPoolLight` (PeriodCity.shopPoolLight), live: x the light at the facade (scene-linear, times the city's
 * night), y the metres over which it falls by e toward the kerb, z the share of the quad's length its ends fade over, w the
 * light the curb's face keeps of the walk's at its edge.
 */
export const shopPools = { value: 1 };
export const shopPoolLight = { value: new THREE.Vector4(2, 2.4, .22, .6) };
/** The pool's warm light (scene-linear), a shop front's lamps and tubes through its glass. */
const POOL_COLOUR = new THREE.Color(1, .6, .3);
/** A front's pool reaches this far past each end of its opening (m); a front set back further than POOL_DEEPEST (m) has none. */
export const POOL_OVERHANG = .9, POOL_DEEPEST = 8;
/**
 * The street's kerb and raised sidewalk (infrastructure.ts, 'Beveled curb and sidewalk'), in metres out from the road
 * edge and up from the road: the curb's face at 0.25, the walk's top (0.18 up) from 0.31 to 1.6, its back at 1.67. Past
 * it the frontage is the urban ground (urban-ground.ts: the road's height less 0.08, blended between 8 m grid vertices),
 * up to the facade: the frontage's light lies at the road's level (`frontage`), clear of that blend (r9 laid it 0.05
 * below the road and lost it under the ground in places). r6's first pools lay under the raised walk, where the eye looks.
 */
export const KERB_PROFILE = { face: .25, walkFrom: .31, walkTo: 1.6, back: 1.67, top: .18, foot: -.04, lip: .12, frontage: 0 } as const;

/**
 * The pool before a lit opening from x0 to x1 (the lot's local X, facade at z 0, the street toward -Z), across the
 * `clearance` metres from the facade to the road edge, the road's level `road` metres from the lot's frame, at `level` of
 * a lit shop's light (a hall's is less). It follows the ground: the frontage, the raised walk's top and the curb's face.
 * The vertex colour carries the level (red) and, in metres from the facade, where the face starts (green) and how far it
 * runs (blue): the light falls off with that distance. A blue of 0 marks the curb's face (the walk's edge light).
 */
export function shopPool(b: CityMeshBuilder, x0: number, x1: number, clearance: number, road: number, level: number): void {
  if (level <= 0 || clearance > POOL_DEEPEST) return;
  const a = x0 - POOL_OVERHANG, c = x1 + POOL_OVERHANG, kept = b.colour.clone(), k = KERB_PROFILE;
  const back = clearance - k.back, walkTo = Math.max(0, clearance - k.walkTo), walkFrom = clearance - k.walkFrom;
  // The frontage between the facade and the walk's back.
  if (back > .05) { b.colour.setRGB(level, 0, back); b.flat('pool', a, c, 0, -back, road + k.frontage, 1); }
  // The walk's top, then the curb's face toward the road.
  b.colour.setRGB(level, walkTo, walkFrom - walkTo);
  b.flat('pool', a, c, -walkTo, -walkFrom, road + k.top + .012, 1);
  b.colour.setRGB(level, walkFrom, 0);
  b.front('pool', a, c, road + k.foot, road + k.lip, -(clearance - k.face) - .006, -1);
  b.colour.copy(kept);
}

/** The pools' material: added light, after dark only, no depth write, no fog (the pixel-art grade takes the distance), the alpha tag kept. */
export function shopPoolMaterial(night: { value: number }): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    name: 'period-city-shop-pools',
    uniforms: { cityNight: night, cityShopPool: shopPoolLight, cityPoolColour: { value: POOL_COLOUR } },
    vertexColors: true,
    vertexShader: /* glsl */ `
      varying vec2 vPoolUv; varying vec3 vPool;
      void main() {
        vPoolUv = uv; vPool = color;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float cityNight; uniform vec4 cityShopPool; uniform vec3 cityPoolColour;
      varying vec2 vPoolUv; varying vec3 vPool;
      void main() {
        float fade = max(cityShopPool.z, 1e-3);
        float ends = smoothstep(0., fade, vPoolUv.x) * (1. - smoothstep(1. - fade, 1., vPoolUv.x));
        // The pavement: brightest at the facade, falling toward the kerb (green the face's start, blue its run, in metres from
        // the facade). The curb's face (blue 0): the walk's edge light.
        float metres = vPool.g + vPoolUv.y * vPool.b;
        float fall = exp(-metres / max(cityShopPool.y, .01)) * (vPool.b > 0. ? 1. : cityShopPool.w);
        gl_FragColor = vec4(cityPoolColour * (cityShopPool.x * vPool.r * clamp(cityNight, 0., 1.) * ends * fall), 1.);
      }`,
    // Light added to the colour only: the scene target's alpha tags materials for the pixel pass (water .5, the ground's
    // classes; stages.ts resolve), and r7's additive blend raised it under the pools, so the walk lost its wet mottle.
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    transparent: true, depthWrite: false, fog: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  return material;
}
