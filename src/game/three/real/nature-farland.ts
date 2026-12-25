import * as THREE from 'three';
import { isRealPicture } from '../graphics';
import { realLight } from './light-state';
import { STANDS_GLSL, woodlandUniforms } from './nature-stands';
import { addSurveyTreelines } from './nature-survey';
import { realOptions } from './options';
import { RANGE_CANOPY_GLSL, realCanopyTile, realTerrainUniforms } from './nature-terrain';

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
/** The forest seen below the road, before its lighting, distance haze and snow. */
export const FAR_SLOPE_ANCHOR = 'vec3 land = ground * landTint';
const FAR_SLOPE_GLSL = /* glsl */ `
        // Project along the ground with an oblique component for steep
        // banks. Crowns stay put as the camera moves over the valley.
        float foliage = natureRangeContrast(canopyFace, canopyDx, canopyDy);
        // The survey stores the downhill gradient in world XZ. Carry the
        // same key as the trees across gullies and ridges. Open fields and
        // the snow face above the forest retain their own lighting.
        vec3 slopeNormal = normalize(vec3(vSlope.x, 1., vSlope.y));
        float facing = dot(slopeNormal, natureRangeKey);
        float aspect = smoothstep(-.26, .54, facing + .17 * foliage);
        float clear = (1. - .79 * natureRangeCloud) * smoothstep(.04, .47, length(vSlope));
        vec3 flank = mix(vec3(.64, .77, .86), vec3(1.47, 1.26, 1.04), aspect);
        ground *= (1. + .78 * foliage * vWood) * mix(vec3(1.), flank, vWood * clear);
        // Down in the valley only the tops of the crowns catch the low sun. Grade the reflected
        // light towards skylight in the shade, keeping each stand's own colour on its lit face.
        float forest = clamp(natureFarAutumn * 1.62, 0., 1.) * vWood;
        float value = dot(ground, vec3(.2126, .7152, .0722));
        vec3 skylight = (value + .024) * vec3(.054, .085, .145);
        ground = mix(ground, ground * vec3(.22, .16, .13) + skylight, forest);
        `;

export const FAR_AUTUMN_GLSL = /* glsl */ `
          if (natureFarAutumn > 0.) {
            // Stands by species (world-anchored, as the plan's mottle): which turned colour, and whether a stand turned.
            float natureStand = farNoise(q / 210. + 31.) * .65 + mix(.5, farNoise(q / 75. - 17.), fine) * .35;
            float natureHue = farNoise(q / 330. - 5.) * .7 + mix(.5, farNoise(q / 120. + 9.), fine) * .3;
            vec3 natureTurned = natureHue < .42 ? vec3(.30, .035, .02) : natureHue < .58 ? vec3(.44, .12, .02) : vec3(.42, .26, .04);
            float natureLum = dot(ridge, vec3(.2126, .7152, .0722));
            vec3 natureLit = natureTurned * (natureLum * 1.35 / dot(natureTurned, vec3(.2126, .7152, .0722)));
            ridge = mix(ridge, natureLit, natureFarAutumn * smoothstep(.5 - natureFarAutumn * .3, .62 - natureFarAutumn * .3, natureStand));
            ridge = mix(ridge, natureLum * vec3(.33, .36, .44), natureFarAutumn);
          }`;

const decorated = new WeakSet<THREE.ShaderMaterial>();

// Apply the side view of a crown to slopes facing the valley. The original
// plan's vWood fades out by 3500 m, so carry the survey's full forest mask
// separately. Roofs, park clearings and the summit stay in their own light.
const SURVEY_WOODS = /* glsl */ `
        float canopyRange = length(vWorld - cameraPosition);
        // The low resolution survey can give the top of a convex hill
        // almost no gradient. Its visible face still carries a full grove.
        vec3 normal = abs(cross(faceDx,faceDy));
        float pitch = length(normal.xz) / max(.000001,normal.y);
        float rise = max(smoothstep(.012,.17,length(vSlope)), .58 * smoothstep(.025,.14,pitch));
        float coverage = rise * smoothstep(.12,.74,vStandWood);
        coverage *= smoothstep(115.,430.,canopyRange) * (1. - smoothstep(8200.,15100.,canopyRange));
        // Protect the small light sources along the valley floor.
        coverage *= 1. - smoothstep(.28,.51,max(result.r,result.b));
        if (coverage > .001) {
          vec4 site = forestSite(vWorld);
          // The forest thins on exposed shoulders. The last low stands
          // survive in sheltered folds below the first snow. Keep the
          // upper rock and summit free of the crown layer.
          float altitude = vWorld.y + 85. * foliage + 174. * (site.b - .5);
          float treeline = 1. - smoothstep(1750.,2060.,altitude);
          if (treeline > .001) {
            // On broad shelves the side projection collapses to a single
            // scanline. Blend back into the plan view before this happens.
            // Blend the true face normal toward the survey normal so
            // individual triangles do not have their own tree colour.
            vec3 weights = mix(abs(slopeNormal),normal / max(1.e-8,length(normal)),.4);
            weights *= weights;
            // Favour the upright tree elevations on sloping ground.
            // Gravity keeps trunks vertical even on a steep escarpment.
            weights.y *= 1. - .91 * rise;
            weights /= max(1.e-12,dot(weights,vec3(1.)));
            vec2 shift = forestShift(site);
            vec3 crowns = weights.y * forestSample(vWorld.xz+shift,faceDx.xz,faceDy.xz)
              + weights.z * forestSample(vWorld.xy+shift,faceDx.xy,faceDy.xy)
              + weights.x * forestSample(vWorld.zy+shift,faceDx.zy,faceDy.zy);
            float turn = clamp(natureFarAutumn * 1.62,0.,1.);
            float stand = farNoise(canopyFace / 124. + foliage * .41);
            vec3 mass = forestLight(result, crowns, mix(forestKey.x,forestKey.z,weights.x),
              aspect, turn, stand, canopyRange, 1. - rise,site,vWorld);
            result = mix(result, mass, coverage * treeline);
          }
          if (treeline < .999) {
            float level = dot(result,vec3(.2126,.7152,.0722));
            float stone = farNoise(canopyFace / 67. + site.rg * 1.7);
            vec3 shoulder = level * vec3(.80,.87,.98) * (.79 + .33 * site.b + .14 * stone);
            vec3 high = mix(shoulder, min(hazeColour,vec3(.39)), .055 + .08 * forestRain);
            float rock = (1. - treeline) * (1. - smoothstep(2140.,2340.,vWorld.y));
            result = mix(result,high,coverage * rock * .63);
          }
        }
        `;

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
    if (!(material instanceof THREE.ShaderMaterial) || !material.uniforms.farRidgeAway) return;
    if (!material.fragmentShader.includes(FAR_RIDGE_ANCHOR) || !material.fragmentShader.includes('uniform vec3 landTint;')) return;
    if (decorated.has(material)) {
      material.uniforms.natureRangeMap!.value = realCanopyTile(autumn > .5);
      return;
    }
    decorated.add(material);
    Object.assign(material.uniforms, farAutumnUniforms, woodlandUniforms(), {
      natureRangeMap: { value: realCanopyTile(autumn > .5) },
      natureCanopyRelief: realTerrainUniforms.natureCanopyRelief,
      natureRangeKey: { value: realLight.key.direction },
      natureRangeCloud: { get value() { return realLight.cloud; } },
    });
    material.vertexShader = material.vertexShader
      .replace('varying float vWood;', 'varying float vWood, vStandWood;')
      .replace('vWood = landWood', 'vStandWood = landWood; vWood = landWood');
    // The uniforms ahead of far-land.ts's own functions (its canopy reads the cedar's share).
    material.fragmentShader = material.fragmentShader
      .replace('uniform vec3 landTint;', `${RANGE_CANOPY_GLSL}
${STANDS_GLSL}
varying float vStandWood;
uniform vec3 natureRangeKey;
uniform float natureRangeCloud;
uniform float natureFarAutumn;\nuniform float natureFarCedar;\nuniform float natureFarBroad;\nuniform vec3 landTint;`)
      .replace('void main() {', `void main() {
        vec3 faceDx = dFdx(vWorld), faceDy = dFdy(vWorld);
        vec2 canopyFace = vWorld.xz + vWorld.y * vec2(.28, -.61);
        vec2 canopyDx = dFdx(canopyFace), canopyDy = dFdy(canopyFace);`)
      .replace(FAR_CANOPY_ANCHOR, `${FAR_CANOPY_ANCHOR} (conifer ? natureFarCedar : natureFarBroad) *`)
      .replace('return mix(shade, leaves, inside);', `return mix(shade, leaves, mix(inside, .34 + .64 * clump, natureFarAutumn));`)
      .replace(FAR_SLOPE_ANCHOR, FAR_SLOPE_GLSL + FAR_SLOPE_ANCHOR)
      .replace(FAR_RIDGE_ANCHOR, `${FAR_RIDGE_ANCHOR}\n${FAR_AUTUMN_GLSL}
          ridge *= (1. + foliage * .61) * mix(vec3(1.), flank, clear * .73);`)
      .replace(/if \(vNantai.x > 0\.\) result|gl_FragColor = vec4\(result, 1\.\);/, SURVEY_WOODS + '$&');
    if (object instanceof THREE.Mesh && material.defines.WOODED_RANGE) addSurveyTreelines(object.geometry, object, material);
    material.needsUpdate = true;
    count++;
  });
  return count;
}
