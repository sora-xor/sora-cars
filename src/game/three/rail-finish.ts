import * as THREE from 'three';
import { REAL_GROUND_GLSL, shareRealGroundUniforms } from './real/road-glsl';
import { decorateRealGloss } from './real/gloss';

/**
 * The guard rail's W-beam by daylight (finish pass, round twenty-two). As dark, mostly metallic steel the beam took
 * its tone from the dim environment: a bright highlight where its upper fold mirrors the sky toward the camera
 * (Irohazaka), one flat dark bar everywhere else (Nara's sunlit rails), where the dry repaints separate a lighter upper
 * fold from the trough and the lower fold. Galvanized zinc is a lighter, half-metallic grey: by day the beam keeps the
 * steel's highlight (the same smoothness, a brighter base) and its folds take the sun and the sky by their own normals.
 *
 * - A matte finish (`#7f868c`, metalness .3, roughness .7) shaded the folds as well but lost the highlight: Umagaeshi's
 *   and the maples' pale rails turned dull grey, visibly so at race size.
 * - Paler (`#a9adb2`) the lit fold went near-white cream.
 * - The posts keep the steel: with any lighter finish their broad faces turned to pale slabs in the sun.
 * - After dark and at dusk the share is 0 and the beam is back on the posts' own material (setRailBeam).
 */
export const RAIL_STEEL = { color: '#727b80', metalness: 0.65, roughness: 0.55 } as const;
export const RAIL_DAY = { color: '#8d9399', metalness: 0.5, roughness: 0.5 } as const;

const day = new THREE.Color(RAIL_DAY.color);

/** How far the beam takes its day finish: a late-day route's golden hours or a spring dawn, whichever is further. */
export function railDayShare(golden: number, sunrise: number): number {
  const share = Math.max(Number.isFinite(golden) ? golden : 0, Number.isFinite(sunrise) ? sunrise : 0);
  return THREE.MathUtils.clamp(share, 0, 1);
}

/** Sets the beam's material between the steel (0) and the day finish (1). */
export function applyRailFinish(material: THREE.MeshStandardMaterial, share: number): void {
  const t = Number.isFinite(share) ? THREE.MathUtils.clamp(share, 0, 1) : 0;
  material.color.set(RAIL_STEEL.color).lerp(day, t);
  material.metalness = THREE.MathUtils.lerp(RAIL_STEEL.metalness, RAIL_DAY.metalness, t);
  material.roughness = THREE.MathUtils.lerp(RAIL_STEEL.roughness, RAIL_DAY.roughness, t);
}

/**
 * Puts the beam mesh on its day finish, or back on the posts' steel. With no share the beam uses the posts' own
 * material, as built: three.js orders opaque draws by material first and by depth only within one, so a second
 * material, even with the steel's exact values, changed the order the posts and the beam draw in, and with it a few
 * art cells where they meet (two at Nara Park, two to seven elsewhere with the materials created in another order;
 * counted against the shared material in one capture run). Sharing it, night and the switch's 0 are the frame as built.
 */
export function setRailBeam(rails: THREE.Mesh, steel: THREE.Material, beam: THREE.MeshStandardMaterial, share: number): void {
  const t = Number.isFinite(share) ? THREE.MathUtils.clamp(share, 0, 1) : 0;
  const material = t > 0 ? beam : steel;
  if (rails.material !== material) rails.material = material;
  if (t > 0) applyRailFinish(beam, t);
}

/**
 * The real picture's guard rail (round 26, ROAD): galvanized zinc as real metal. Spangle and white-rust patches vary
 * its roughness, road grime darkens the lower folds, and rain lays a film on the faces that look up and beads on the
 * rest, so a street lamp draws one narrow highlight along the upper fold. Writes the HDR alpha's `1 - gloss` (a rail
 * is a weak, thin reflector: at most .45). Needs the real ground uniforms (real/road-glsl.ts).
 *
 * `paint` (round 27): the shopping streets' pedestrian pipe rail (infrastructure.ts PedestrianRails), steel painted a
 * cream or indigo, a satin dielectric, chipped to rust here and there, grimed low down, its upward faces filmed in rain.
 */
export function decorateRealRail(material: THREE.MeshStandardMaterial, finish: 'zinc' | 'paint' = 'zinc'): void {
  const paint = finish === 'paint';
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const baseKey = previousKey === THREE.Material.prototype.customProgramCacheKey ? () => previous.toString() : () => previousKey.call(material);
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shareRealGroundUniforms(shader);
    if (!shader.fragmentShader.includes('#include <lights_physical_fragment>') || !shader.vertexShader.includes('#include <project_vertex>'))
      throw new Error('Unsupported rail material shader layout');
    shader.vertexShader = 'varying vec3 soraRailWorld;\nvarying vec3 soraRailLocal;\n' + shader.vertexShader.replace('#include <project_vertex>', /* glsl */ `
      #include <project_vertex>
      vec4 soraRailAt = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        soraRailAt = instanceMatrix * soraRailAt;
      #endif
      soraRailWorld = (modelMatrix * soraRailAt).xyz;
      soraRailLocal = transformed;
      #ifdef USE_INSTANCING
        ${paint ? /* glsl */ `
        // Straight tubes have rings at ±.5, their cast sleeves at ±.118,
        // and the upright reaches .084 at its widest. Keep travel along
        // the tube in metres, independent of the run length and heading.
        if (abs(transformed.z) > .49) {
          float run = length(instanceMatrix[2].xyz);
          soraRailLocal = vec3(run, transformed.y, (.5 - transformed.z) * run);
        } else if (abs(transformed.z) > .1) {
          soraRailLocal.x = -2.;
        } else {
          // Reflector studs stay on the same posts across window refills.
          float stud = step(.54, fract(dot(instanceMatrix[3].xz, vec2(.1732, .1341))));
          soraRailLocal = vec3(-stud, transformed.y, transformed.x);
        }` : /* glsl */ `
        // Metres from the end of a run, including its stretch round a bend. The posts share this
        // material but their unscaled 13 cm section always lies outside the first 20 cm.
        soraRailLocal.z = (.5 - transformed.z) * length(instanceMatrix[2].xyz);`}
      #endif`);
    shader.fragmentShader = REAL_GROUND_GLSL + 'varying vec3 soraRailWorld;\nvarying vec3 soraRailLocal;\nfloat soraRailGloss = 0.;\n'
      + shader.fragmentShader.replace('#include <lights_physical_fragment>', /* glsl */ `
      {
        vec3 rW = soraRailWorld;
        float rLow = 1. - smoothstep(-.12, .12, soraRailLocal.y);
        vec3 rGeo = normalize((vec4(nonPerturbedNormal, 0.) * viewMatrix).xyz);
        float rUp = smoothstep(.2, .7, rGeo.y);
        float rWet = soraRealWet;
        // Recessed and downward faces see less of the sky and overhead lamps.
        float rTrough = smoothstep(.1, .6, -rGeo.y);
        ${paint ? /* glsl */ `
        // Socket, rolled cap and joint collars follow pedestrianPostGeometry's lathe rings.
        // Each long run also passes through a middle post. Grime settles on the tubes on
        // both sides of a collar and under its rim, bright steel shows through on the lip.
        float run = soraRailLocal.x, h = soraRailLocal.y, along = soraRailLocal.z;
        float pixel = max(length(dFdx(rW)), length(dFdy(rW)));
        float detail = 1. - smoothstep(.016, .072, pixel);
        float seam, lip, socket = 0., fastener = 0.;
        if (run > 0.) {
          float gap = min(along, run - along);
          if (run > 2.5) gap = min(gap, abs(along - .5 * run));
          float joint = gap - .118;
          seam = 1. - smoothstep(.007, .076, joint);
          lip = abs(joint - .023);
        } else if (run < -1.5) {
          // A split along the barrel, a stud on each cheek, and the
          // polished binding at the end. Filter all three in metres.
          float centre = h > .19 ? .37 : .02;
          float end = .118 - abs(along);
          lip = abs(end - .011);
          float cut = min(abs(h - centre), abs(end - .022));
          float washer = length(vec2(end - .036, h - centre - .013));
          seam = 1. - smoothstep(.002, .006 + .25 * pixel, min(cut, max(0., washer - .009)));
          fastener = (1. - smoothstep(.005, .008 + .18 * pixel, washer)) * detail;
          seam *= 1. - fastener;
        } else {
          float collar = min(abs(h - .418), min(abs(h - .316), min(abs(h - .061), abs(h + .034))));
          seam = 1. - smoothstep(.002, .014 + .35 * pixel, min(collar, abs(h + .188)));
          lip = min(abs(h - .441), abs(h + .208));
          socket = 1. - smoothstep(-.23, -.102, h);
        }
        float rim = (1. - smoothstep(.002, .009 + .25 * pixel, lip)) * detail;
        float occlusion = (1. - .62 * seam * detail) * (1. - .64 * socket);
        vec2 dirt = soraRGNoiseTex(vec2(rW.x + rW.z, rW.y * 2.) * 3., pixel * 6.).xw;
        vec4 coat = soraRGNoiseTex(vec2(rW.x - rW.z, rW.y) * 23., pixel * 23.);
        vec2 grain = coat.xw;
        float rChip = smoothstep(.76, .95, grain.x + .36 * (dirt.y - .5) + .1 * rLow + .16 * socket);
        float steel = max(.31 * rUp * (.34 + .66 * grain.y), max(fastener, .8 * rim));
        vec3 enamel = diffuseColor.rgb * (.65 + .29 * dirt.x + .13 * (grain.y - .5));
        enamel = mix(enamel, vec3(.31, .30, .28), steel);
        diffuseColor.rgb = mix(enamel, vec3(.094, .042, .017), rChip)
          * (1. - .33 * rLow) * (1. - .44 * rTrough) * occlusion;
        metalnessFactor = .62 * steel * (1. - rChip);
        float patina = max(rChip, max(.74 * socket, seam * detail));
        float rDry = mix(.49 + .11 * grain.x - .17 * steel, .86, patina);
        float rWetRough = mix(mix(.28, .13, rUp) + .08 * (grain.y - .5), .57, patina);
        // Rain darkens the aged enamel. Beaded edges break the reflected
        // shop windows into short glints. The fine noise already carries
        // the two slopes, so the same wet normal drives the lamps and sky.
        float film = smoothstep(.24, .83, rWet) * (1. - patina);
        float bead = smoothstep(.47, .82, grain.x) * detail;
        vec3 slope = vec3(coat.y, coat.z, -coat.y);
        normal = normalize(normal - mat3(viewMatrix) * (slope - rGeo * dot(rGeo, slope))
          * film * (.024 + .17 * bead));
        diffuseColor.rgb *= 1. - film * (.16 + .18 * rLow);
        rWetRough = mix(rWetRough, .11 + .06 * (1. - rUp), max(bead, rim) * (1. - patina));
        if (run < -.5 && run > -1.5) {
          // Amber cat's eye between the two clamp rings, in a zinc ferrule.
          // The return falls off at an oblique angle to the oncoming car.
          float radius = length(vec2(along, h - .207));
          float band = .002 + .55 * pixel;
          float caseMask = (1. - smoothstep(.04 - band, .04 + band, radius)) * detail;
          float glass = (1. - smoothstep(.028 - band, .028 + band, radius)) * detail;
          float returnLight = smoothstep(.46, .91, dot(rGeo, normalize(cameraPosition - rW)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105,.105,.092), caseMask);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.68,.19,.014), glass);
          totalEmissiveRadiance += vec3(.91,.24,.016) * glass * returnLight * (.27 + .48 * rWet);
          metalnessFactor = mix(metalnessFactor, .64, caseMask) * (1. - glass);
          rWetRough = mix(rWetRough, .14, glass);
          rDry = mix(rDry, .24, glass);
        }` : /* glsl */ `
        // Spangle (cm crystals) and white-rust patches (dm) on the zinc; grime on the lower half.
        float rSpangle = soraRGNoise(rW.xz * 31. + rW.y * 17.);
        float rRust = smoothstep(.62, .9, soraRGNoise(vec2(rW.x + rW.z, rW.y * 3.) * 2.3));
        diffuseColor.rgb = vec3(.41, .425, .44) * (.88 + .16 * rSpangle) * mix(1., 1.3, rRust) * (1. - .25 * rLow) * (1. - .45 * rTrough);
        metalnessFactor = mix(.75, .3, rRust) * (1. - .25 * rLow);
        float rDry = mix(.3 + .1 * rSpangle, .72, rRust);
        // Wet: a film on the faces that look up, beads on the rest; both tighten the lamps' highlights, and the spangle
        // still varies them (the highlight breaks along the beam instead of one even stripe).
        float rWetRough = mix(mix(.2, .45, rRust), mix(.08, .3, rRust), rUp) + .08 * (rSpangle - .5);
        // Overlapping sheets with two pairs of coach bolts. Fade the small hardware into the
        // steel as it drops below a pixel, keeping the wider oxide stains below each washer.
        float rLap = soraRailLocal.z;
        float rPixel = max(fwidth(rLap), fwidth(soraRailLocal.y));
        float rDetail = 1. - smoothstep(.018, .065, rPixel);
        float rEdge = 1. - smoothstep(.004, .014 + rPixel, abs(rLap - .2));
        vec2 rBolt = vec2(abs(rLap - .1) - .05, abs(soraRailLocal.y) - .072);
        float rRadius = length(rBolt);
        float rWasher = 1. - smoothstep(.019, .028 + rPixel * .5, rRadius);
        float rHead = 1. - smoothstep(.009, .018 + rPixel * .5, rRadius);
        diffuseColor.rgb *= 1. - rDetail * (.58 * rEdge + .65 * rWasher);
        diffuseColor.rgb += rDetail * rHead * (.54 + 12. * rBolt.y);
        float rStain = (1. - smoothstep(.012, .053, abs(rBolt.x))) * (1. - smoothstep(.05, .18, rPixel))
          * (1. - smoothstep(.068, .085, soraRailLocal.y)) * (.18 + .6 * rRust + .15 * rSpangle);
        // Salt and dirt settle where the posts meet the paving, below the beam's lowest fold.
        float rFoot = 1. - smoothstep(-.25, -.145, soraRailLocal.y + .025 * (rRust - .5));
        float rOxide = max(rStain, rFoot * (.48 + .36 * rRust));
        // The folded lips catch a thin reflection of the mountain sky.
        // Leave the pressed trough cool and dark, and break the glint at a lap.
        float rLip = smoothstep(.036, .11, soraRailLocal.y);
        float rSky = rUp * (.012 + .82 * rLip) * (.91 + .18 * rSpangle);
        totalEmissiveRadiance *= (vec3(.026, .045, .119) * (1. - rTrough) + rSky)
          * (1. - .62 * rDetail * max(rWasher, rEdge)) * (1. - rOxide) * (1. - .6 * rWet);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19, .085, .038), rOxide);
        metalnessFactor *= 1. - .75 * rOxide;
        rDry = mix(rDry, .84, rOxide);
        rWetRough = mix(rWetRough, .48, rOxide);`}
        roughnessFactor = mix(rDry, rWetRough, smoothstep(.3, .8, rWet));
        // The faces that look up mirror like the road; the beam's faces toward the road a little (PIPELINE's reflections
        // run on them too: the street's lights slide along the rail as the car passes).
        soraRailGloss = mix(.2, .45, rUp) * (1. - roughnessFactor) * (1. - rTrough);
      }
      #include <lights_physical_fragment>`);
  };
  material.customProgramCacheKey = () => `${baseKey()}:sora-real-rail-${paint ? 'paint-v1' : 'v2'}`;
  material.needsUpdate = true;
  decorateRealGloss(material, 'soraRailGloss');
}
