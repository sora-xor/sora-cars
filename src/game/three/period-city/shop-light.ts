import * as THREE from 'three';
import type { CityMeshBuilder } from './geometry';

/**
 * Light pools on the pavement before the lit fronts (graphics round 25, docs/graphics-r25/city.md).
 *
 * In the night targets (kanda-night-l095, the office street, Aizu Nanokamachi), what separates the painted streets from
 * ours at a glance is light, not geometry: each lit front lays warm light on the pavement before it, out to the kerb,
 * and the pavement falls back to cool shade a few steps along. Round 23's bounce light (world-gi.ts) does this for the
 * eight fronts nearest the camera, so the frame's eye-level band went dark a few shops ahead. Here every lit front
 * carries its own pool, baked into the city's geometry: one quad on the pavement from the facade to the kerb, a little
 * wider than the opening, whose warm light falls off toward the kerb and fades at its ends. It is added to the frame
 * (no three.js light, no shadow, no depth write) after dark only, so a day frame is unchanged.
 *
 * `shopPools` (PeriodCity.shopPools): 1 builds the pools; 0 builds the street exactly as before (build time; setting it
 * rebuilds). `shopPoolLight` (PeriodCity.shopPoolLight), live: x the light at the facade (scene-linear, times the city's
 * night), y its fall toward the kerb (e-folds over the pavement's depth), z the share of the quad's length its ends fade
 * over, w the light the kerb's face keeps of the pavement's at its edge.
 */
export const shopPools = { value: 1 };
export const shopPoolLight = { value: new THREE.Vector4(.8, 1.8, .22, .8) };
/** The pool's warm light (scene-linear), a shop front's lamps and tubes through its glass. */
const POOL_COLOUR = new THREE.Color(1, .6, .3);
/** A front's pool reaches this far past each end of its opening (m), and never deeper than this from the facade (m). */
export const POOL_OVERHANG = .9, POOL_DEEPEST = 3.9;
/**
 * The street's kerb and raised sidewalk (infrastructure.ts, 'Beveled curb and sidewalk'), in metres out from the road
 * edge and up from the road: the curb's face at 0.25, the walk's top (0.18 up) from 0.31 to 1.6, its back at 1.67; past
 * it the frontage is the urban ground, 0.08 below the road (urban-ground.ts HEIGHT_OFFSET), up to the facade. r6's first
 * pools lay flat a little above the frontage and so under the raised walk, where the eye looks.
 */
export const KERB_PROFILE = { face: .25, walkFrom: .31, walkTo: 1.6, back: 1.67, top: .18, foot: -.04, lip: .12, frontage: -.08 } as const;

/**
 * The pool before a lit opening from x0 to x1 (the lot's local X, facade at z 0, the street toward -Z), across the
 * `clearance` metres from the facade to the road edge, the road's level `road` metres from the lot's frame, at `level` of
 * a lit shop's light (a hall's is less). It follows the ground: the frontage, the raised walk's top and the curb's face.
 * The vertex colour carries the level (red) and where the face starts and how far it runs across the pavement as shares of
 * its depth (green, blue: the light falls off with that share); a blue of 0 marks the curb's face (the walk's edge light).
 */
export function shopPool(b: CityMeshBuilder, x0: number, x1: number, clearance: number, road: number, level: number): void {
  if (level <= 0) return;
  const a = x0 - POOL_OVERHANG, c = x1 + POOL_OVERHANG, kept = b.colour.clone(), k = KERB_PROFILE;
  const deep = Math.min(clearance, POOL_DEEPEST), back = clearance - k.back, walkTo = clearance - k.walkTo, walkFrom = clearance - k.walkFrom;
  // The frontage between the facade and the walk's back, a little above the urban ground. Its blue is 1 only where the
  // pool stops short of the walk (a deep setback): the shader then fades it out before its end.
  if (back > .05) { b.colour.setRGB(level, 0, Math.min(back, deep) / deep); b.flat('pool', a, c, 0, -Math.min(back, deep), road + k.frontage + .03, 1); }
  if (deep >= clearance - 1e-6) {
    // The walk's top, then the curb's face toward the road.
    b.colour.setRGB(level, Math.max(0, walkTo) / deep, (walkFrom - Math.max(0, walkTo)) / deep);
    b.flat('pool', a, c, -Math.max(0, walkTo), -walkFrom, road + k.top + .012, 1);
    b.colour.setRGB(level, 1, 0);
    b.front('pool', a, c, road + k.foot, road + k.lip, -(clearance - k.face) - .006, -1);
  }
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
        float ends = smoothstep(0., cityShopPool.z, vPoolUv.x) * smoothstep(1., 1. - cityShopPool.z, vPoolUv.x);
        // The pavement: brightest at the facade, falling toward the kerb (green the face's start, blue its run, as shares of
        // the pavement's depth). The curb's face (blue 0): the walk's edge light.
        float share = vPool.g + vPoolUv.y * vPool.b;
        float fall = vPool.b > 0. ? exp(-cityShopPool.y * share) : exp(-cityShopPool.y) * cityShopPool.w;
        // A frontage cut short of the walk (blue 1) fades out before its end rather than stopping at a ruled line.
        if (vPool.b > .999) fall *= 1. - smoothstep(.65, 1., share);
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
