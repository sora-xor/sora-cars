import * as THREE from 'three';
import { isRealPicture } from '../graphics';
import { realOptions } from './options';

/**
 * The far ridges in autumn (round 27, NATURE; coordinator pass 2 item 4). period-city/far-land.ts colours its wooded
 * ridges in one forest green (LIGHT's light-farland.ts lights it at a conifer slope's share of the horizon), mottled
 * only in brightness: behind Irohazaka's hairpins the ridges read as an even grey-green under the haze where the
 * repaints show a mottled autumn forest. This layer, NATURE's own (neither far-land.ts nor light-farland.ts is
 * edited), adds to the far land's shader, after its ridge colour: stands some 120-400 m across of crimson, orange and
 * gold broadleaves among the dark cedars, each at the ridge's own brightness (the light, its mottle, spurs and gullies
 * kept), the broadleaves a little brighter than the cedars, the finer stands fading with distance as the plan's own
 * mottle does. The haze then takes them as it takes the ridge (far-land.ts mixes toward its haze after), so they pale
 * and grey with distance. Autumn routes only (the share 0 elsewhere), real picture only.
 *
 * The near slopes within some 3 km (far-land.ts's canopy, crown by crown) took every crown at the land's own brightness,
 * so its cedars were as light as its maples: under the haze a pastel camouflage of orange and mint. Here a cedar crown
 * keeps its share of the land's light (`farCedar`, about a cedar's albedo against a turned maple's), so the slopes read
 * as groves of red, orange and gold among dark cedars, as Irohazaka's do (every route with a canopy, any season).
 */
/** The near slopes' broadleaf crowns' share of the land's light on the autumn routes (farAutumnOptions.farBroad). */
export const FAR_BROAD = 1.7;
export const farAutumnOptions = realOptions('nature', {
  /** Share of a far wooded ridge in turned broadleaves (0 off: the plan's green). */
  farAutumn: .62,
  /** A far cedar crown's brightness against the land's (1: the plan's, as light as a maple). */
  farCedar: .42,
  /** Round 27 pass 3: a near slope's turned broadleaf crowns (far-land's canopy within 3 km) at this share over the land's
   * light, so their crimson, orange and gold come through the haze of the middle distance (1: the land's light). */
  farBroad: FAR_BROAD,
});

const farAutumnUniforms = { natureFarAutumn: { value: 0 }, natureFarCedar: { value: 1 }, natureFarBroad: { value: 1 } };
let routeAutumn = 0;

/** The anchor in far-land.ts's canopy: a crown's leaves, at the land's own brightness. */
export const FAR_CANOPY_ANCHOR = 'vec3 leaves = tone * (value / own) *';
/** The anchor in far-land.ts's fragment shader: its ridge colour, once lit and mottled. */
export const FAR_RIDGE_ANCHOR = 'vec3 ridge = mix(farRidgeAway, farRidgeToward, vSunward) * farRidge.w * light;';

export const FAR_AUTUMN_GLSL = /* glsl */ `
          if (natureFarAutumn > 0.) {
            // Stands by species (world-anchored, as the plan's mottle): which turned colour, and whether a stand turned.
            float natureStand = farNoise(q / 210. + 31.) * .65 + mix(.5, farNoise(q / 75. - 17.), fine) * .35;
            float natureHue = farNoise(q / 330. - 5.) * .7 + mix(.5, farNoise(q / 120. + 9.), fine) * .3;
            vec3 natureTurned = natureHue < .42 ? vec3(.30, .035, .02) : natureHue < .58 ? vec3(.44, .12, .02) : vec3(.42, .26, .04);
            float natureLum = dot(ridge, vec3(.2126, .7152, .0722));
            vec3 natureLit = natureTurned * (natureLum * 1.35 / dot(natureTurned, vec3(.2126, .7152, .0722)));
            ridge = mix(ridge, natureLit, natureFarAutumn * smoothstep(.5 - natureFarAutumn * .3, .62 - natureFarAutumn * .3, natureStand));
          }`;

const decorated = new WeakSet<THREE.ShaderMaterial>();

/** The route's autumn share (1 on the momiji routes), as the world last set it: the street trees turn by it too. */
export function realRouteAutumn(): number { return routeAutumn; }

/** Pulls the live option into the uniform (once a frame, from updateRealNature). */
export function updateRealFarAutumn(): void {
  farAutumnUniforms.natureFarAutumn.value = routeAutumn * THREE.MathUtils.clamp(farAutumnOptions.farAutumn!, 0, 1);
  farAutumnUniforms.natureFarCedar.value = THREE.MathUtils.clamp(farAutumnOptions.farCedar!, 0, 1);
  farAutumnUniforms.natureFarBroad.value = 1 + (THREE.MathUtils.clamp(farAutumnOptions.farBroad!, 1, 3) - 1) * routeAutumn;
}

/**
 * Real picture only: adds the autumn stands to every far-land material under `root` (once each; `autumn` the route's
 * share, 1 on the momiji routes, 0 elsewhere). Returns how many it decorated this call.
 */
export function decorateRealFarAutumn(root: THREE.Object3D, autumn: number): number {
  routeAutumn = autumn;
  updateRealFarAutumn();
  if (!isRealPicture()) return 0;
  let count = 0;
  root.traverse(object => {
    const material = (object as THREE.Mesh).material;
    if (!(material instanceof THREE.ShaderMaterial) || decorated.has(material) || !material.uniforms.farRidgeAway) return;
    if (!material.fragmentShader.includes(FAR_RIDGE_ANCHOR) || !material.fragmentShader.includes('uniform vec3 landTint;')) return;
    decorated.add(material);
    Object.assign(material.uniforms, farAutumnUniforms);
    // The uniforms ahead of far-land.ts's own functions (its canopy reads the cedar's share).
    material.fragmentShader = material.fragmentShader
      .replace('uniform vec3 landTint;', 'uniform float natureFarAutumn;\nuniform float natureFarCedar;\nuniform float natureFarBroad;\nuniform vec3 landTint;')
      .replace(FAR_CANOPY_ANCHOR, `${FAR_CANOPY_ANCHOR} (conifer ? natureFarCedar : natureFarBroad) *`)
      .replace(FAR_RIDGE_ANCHOR, `${FAR_RIDGE_ANCHOR}\n${FAR_AUTUMN_GLSL}`);
    material.needsUpdate = true;
    count++;
  });
  return count;
}
