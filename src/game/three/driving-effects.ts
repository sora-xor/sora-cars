import * as THREE from 'three';
import { carsOptions } from './real/car-layer';
import { isRealPicture } from './graphics';
import { realFrame } from './real/frame';
import { REAL_LATE_LAYER } from './real/late';
import { createWetLights, WET_LIGHT_GLSL } from './real/wet-lights';
import { MIST_LATTICE_GLSL, RealFog } from './real/light-fog';
import { FRONT_SPRAY, SPRAY_INTERVAL, tyreDroplets } from './real/tyre-droplets';
import { tyreOutflow, tyrePressure, tyreSheet } from './real/tyre-sheet';

export interface DrivingEffectCar {
  rearTyres: readonly THREE.Vector3[];
  frontTyres?: readonly THREE.Vector3[];
  steer?: number;
  heading: number;
  /** Rise per metre of forward travel at the rear contact patch. */
  grade?: number;
  speed: number;
  slip: number;
  braking: boolean;
  visible: boolean;
}

/** Smoothed pedal application and hard braking from speed loss (both 0..1).
 * Positive cornering load (-1..1) loads the negative local X tyres. */
interface WaterLoad { brake: number; hard: number; turn: number }

// Filter longitudinal acceleration in m/s² before thresholding it. A
// simulation tick can deliver several render frames' worth of speed loss.
function hardBraking(deceleration: number): number {
  return THREE.MathUtils.smoothstep(deceleration, 2.8, 8.2);
}

/**
 * Retain the written ring interval until Three uploads it. A wrap can touch both ends of the ring. The ring is the
 * attribute's `size` items from item `base` (round 25: the puff pool holds two rings; by default the whole buffer).
 */
function uploadWritten(attribute: THREE.BufferAttribute, first: number, written: number, base = 0, size = attribute.count): void {
  const wraps = first + written > size;
  const start = (base + (wraps ? 0 : first)) * attribute.itemSize, end = (base + (wraps ? size : first + written)) * attribute.itemSize;
  const pending = attribute.updateRanges[0];
  if (pending) {
    const limit = Math.max(pending.start + pending.count, end);
    pending.start = Math.min(pending.start, start);
    pending.count = limit - pending.start;
  } else {
    attribute.addUpdateRange(start, end - start);
  }
  attribute.needsUpdate = true;
}

/**
 * Round 25 (cars, carFxPaint): a painter's puff of smoke or spray. A lumpy silhouette of three lobes about a core, cut
 * hard, lit from above in three tones (cap, body, belly), that breaks up in coarse cells as it ages instead of fading
 * to a soft disc. `age01` runs 0-1 over its life; `tone` is the light multiplier (0 where the puff is cut).
 */
export const PAINTED_PUFF_GLSL = /* glsl */ `
float paintedPuff(vec2 p, float seed, float age01, out float tone) {
  float body = 1. - length(p) / .72;
  for (int i = 0; i < 3; i++) {
    float a = seed * 1.7 + float(i) * 2.0944;
    vec2 c = vec2(cos(a), sin(a) * .8 + .12) * .36;
    body = max(body, 1. - length(p - c) / (.42 + .07 * float(i)));
  }
  vec2 q = floor((p + 1.) * 4.);
  float grain = fract(sin(dot(q, vec2(12.9898, 78.233)) + seed * 7.13) * 43758.5453);
  float cut = mix(.04, .55, age01) + .3 * grain * age01 * age01;
  tone = 0.;
  if (body < cut) return 0.;
  float lit = p.y + .9 * (body - cut);
  tone = lit > .45 ? 1.2 : lit > -.1 ? 1. : .74;
  return 1.;
}`;
/**
 * Round 25 (cars): spray life (s), the road wetness and speed (m/s) where tyres start (and fully) throw it, the
 * shortest interval (s) between puffs, and the distance (m) from the camera beyond which a car throws none.
 */
export const SPRAY = { life: 0.45, wet: [0.6, 0.95] as const, speed: [14, 30] as const, interval: SPRAY_INTERVAL, reach: 90 } as const;
/**
 * Round 25 (cars): the puff pool's rings. Smoke keeps round 24's 96 slots, cursor and seeds, so `carFxPaint` 0 is
 * its frame exactly; spray has its own slots after them (negative seeds, never drawn by the soft-puff path). Round 27:
 * the real picture's dawn exhaust has its own ring after the spray's (eight idling cars filled 72 of the smoke's 96
 * slots and a drift's smoke was evicted early on a dawn grid).
 */
export const PUFF_SLOTS = { smoke: 96, spray: 96, exhaust: 72, plume: 288 } as const;
/**
 * Round 27 (cars.plume, the real picture): the wet road's spray as one plume behind each rear tyre: overlapping
 * ellipsoids aligned with the wake, densest at the tyre, lifting and thinning as they fall behind (`life`
 * seconds: about 10 m behind a car at 30 m/s), in a ring of their own (`seed` and below marks one).
 */
export const PLUME = { life: 0.8, seed: -2000, cloud: 2 } as const;
/**
 * Round 28 (the real picture): the smoke of a sliding tyre on a dry road, in the plume's ring, which a dry road leaves
 * idle. The same ellipsoids laid along the track, so the trail stays whole seen end-on: 40 ms apart, `life` s each.
 */
export const SMOKE = { life: 1.7, seed: -6000, interval: .04 } as const;
/** Seconds between spray puffs behind one car (Infinity: none) for the road's wetness and the car's speed. */
export function sprayInterval(wetness: number, speed: number): number {
  const step = (x: number, [a, b]: readonly [number, number]) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  const amount = step(wetness, SPRAY.wet) * step(speed, SPRAY.speed);
  return amount > 0.02 ? SPRAY.interval / amount : Infinity;
}

/**
 * Round 27 (cars, the real picture): exhaust haze at idle on a cold dawn. Seconds between puffs from one car at full
 * dawn, the speed (m/s) under which a car idles, the distance (m) from the camera beyond which a car makes none, and the
 * seed offset that marks an exhaust puff in the smoke ring.
 */
export const EXHAUST = { interval: 0.16, idle: 3, reach: 60, seed: 1000 } as const;
/** Round 27: the street lamps nearest the camera that light the real mist and exhaust (realFrame.lamps, nearest first). */
export const SPRAY_LAMPS = 4;
/** The tail lamps' share of their light on spray and smoke in full daylight. */
export const SPRAY_DAY_TAIL = .2;
/** Round 27: a lamp's level for the mist: its candela over this (the glass lamps' full level, car-layer.ts). */
const SPRAY_LAMP_FULL = 620;

/** World-space tyre evidence. These meshes only observe the native driving state. */
/** Round 26 (the real picture only; the other pictures' programs are unchanged): the real mist's uniforms and branch. */
const SPRAY_VARYINGS = `
      varying vec3 sprayWorld, sprayFlow, sprayPatch;
      varying float sprayHeight, sprayPace, sprayRadius;`;
const REAL_SPRAY_UNIFORMS = `
      ${SPRAY_VARYINGS}
      ${WET_LIGHT_GLSL}
      ${MIST_LATTICE_GLSL}
      uniform bool sprayDetail;
      uniform float realSpray;
      uniform float sprayDensity;
      uniform vec4 sprayLight; // rgb the hour's light, a the fraction of rear lamp radiance scattered by the wake
      uniform vec4 sprayLamps[${SPRAY_LAMPS}]; // round 27: the nearest street lamps' heads (xyz) and level (w)
      uniform vec3 sprayLampTint[${SPRAY_LAMPS}];
      uniform float sprayExhaust; // round 27: the exhaust haze's strength (a cold dawn)
`;
const REAL_SPRAY_FRAGMENT = `        if (realSpray > 0.5 && painted < 0.5 && (seed < 0.0 || seed > ${EXHAUST.seed.toFixed(1)})) {
          // Round 27: the nearest street lamps light the mist gold (falling off over a few metres), the tail lamps red.
          vec3 lamps = vec3(0.0);
          for (int i = 0; i < ${SPRAY_LAMPS}; i++) {
            vec3 d = sprayLamps[i].xyz - sprayWorld;
            lamps += sprayLampTint[i] * (sprayLamps[i].w / (1.0 + dot(d, d) * 0.035));
          }
          if (seed > ${EXHAUST.seed.toFixed(1)}) {
            // Round 27: exhaust at idle, a faint soft wisp rising and thinning behind the car.
            float shape = max(0.0, 1.0 - dot(p, p));
            float swirl = 0.7 + 0.3 * sin(p.x * 7.0 + seed) * sin(p.y * 8.0 - seed + age * 2.0);
            float alpha = shape * shape * swirl * smoothstep(0.1, 0.4, age) * (1.0 - smoothstep(0.5, 1.4, age)) * 0.055 * sprayExhaust;
            if (alpha < 0.003) discard;
            vec3 tail = tailOnWater(sprayWorld, normalize(sprayWorld - cameraPosition));
            vec3 colour = sprayTint * (sprayLight.rgb * 1.4 + lamps) + tail * sprayLight.a * .5;
            gl_FragColor = vec4(colour, alpha);
            return;
          }
          if (seed < ${SMOKE.seed.toFixed(1)}) {
            // Burnt rubber: folded, thin at its edges, as light as what lights it. The folds thin the trail and never cut
            // it: cut, it lay on a dark road as a row of white lozenges.
            float shape = max(0., 1. - dot(p, p));
            float cell = max(length(fwidth(sprayFlow)), 1.e-5), billow = 1., fold = 1.;
            if (sprayDetail) {
              billow = mix(1., mistDensity(sprayFlow), 1. - smoothstep(.3, .8, cell));
              fold = mix(1., mistDensity(sprayFlow * 3.1 + vec3(billow * .8, age * .4, 0.)), 1. - smoothstep(.13, .34, cell));
            }
            float curl = .22 + 1.5 * smoothstep(.55, 1.66, .62 * billow + .52 * fold);
            float life = smoothstep(0., .07, age) * (1. - smoothstep(.15, ${SMOKE.life}, age));
            float alpha = 1. - exp(-.27 * shape * shape * curl * life / (1. + 1.1 * age) * sprayPace * sprayPatch.y * smoothstep(0., .1, sprayHeight));
            if (alpha < .002) discard;
            vec3 view = normalize(sprayWorld - cameraPosition);
            vec3 colour = tint * (.95 * sprayLight.rgb * (.7 + .3 * curl) + .5 * lamps / (1. + .92 * max(lamps.r, max(lamps.g, lamps.b))));
            colour += (tailOnWater(sprayWorld, view) * sprayLight.a + .9 * beamOnWater(sprayWorld, view)) * (.62 + .38 * curl);
            gl_FragColor = vec4(colour, alpha);
            return;
          }
          if (seed < ${PLUME.seed.toFixed(1)}) {
            // A tyre wake has a dense low core and thin turbulent edges.
            // Advect the noise with the water instead of sticking flecks
            // to the screen-facing quad. The larger drops have their own arcs.
            float lifetime = seed < ${FRONT_SPRAY.seed.toFixed(1)} ? ${FRONT_SPRAY.life} : ${PLUME.life.toFixed(3)};
            float life = clamp(age / lifetime, 0., 1.);
            float r2 = dot(p, p);
            if (r2 >= 1. || sprayHeight <= 0.) discard;
            // The first metre of water breaks up into fine threads. Farther
            // back, larger eddies stretch the sheet into irregular strands.
            // Follow the grade and the local axis of this piece of the wake.
            float nearTyre = 1. - smoothstep(.5, 3.4, sprayPatch.x);
            float curl = 1., glints = 0.;
            if (sprayDetail) {
              // Noise finer than the pixel it is drawn in turns into a mosaic of
              // blocks. Each octave gives way to its mean before it gets there.
              float cell = max(length(fwidth(sprayFlow)), 1.e-5);
              float billow = mix(1., mistDensity(sprayFlow), 1. - smoothstep(.3, .8, cell));
              float fine = mix(1., mistDensity(sprayFlow * vec3(1.32, 3.1, 2.7) + vec3(0., age, billow * .74)), 1. - smoothstep(.1, .27, cell));
              curl = clamp(.72 * billow + .5 * fine - .22, .24, 1.7);
              // At wheel height the water resolves into thin, divergent
              // filaments. Filter by projected size to avoid distant shimmer.
              if (sprayPatch.z > 80.) {
                // Threads of water drawn out along the wake by the exposure.
                float visible = smoothstep(80., 264., sprayPatch.z) * (1. - smoothstep(.035, .1, cell));
                vec3 strands = sprayFlow * vec3(1.7, 7.6, 7.1);
                strands.yz /= 1. + .37 * max(0., sprayPatch.x);
                float thread = mistDensity(strands + vec3(fine, billow, age * 2.));
                curl *= 1. + (thread - 1.) * visible * (.68 + .84 * nearTyre);
                glints = visible * smoothstep(1.29, 1.62, thread);
              }
            }
            float edge = max(0., 1. - r2 / min(1., .68 + .34 * curl));
            // Water is squeezed out at the trailing edge of the tyre.
            // Pinch the root, then open and lift the sheet with distance.
            float contact = smoothstep(.003, .057 + .14 * age, sprayHeight)
              * smoothstep(.04, .38, sprayPatch.x);
            float fade = smoothstep(0., .033, age) * (1. - smoothstep(.04, 1., life));
            float density = edge * edge * curl * contact * fade * sprayDensity * sprayPace;
            // The blue night fill lifts the unlit edges of the mist.
            // In daylight the sky already provides that light directly.
            float daylight = smoothstep(.06, .48, sprayLight.g);
            float opticalDepth = density * sprayPatch.y * (.205 + .095 * nearTyre)
              * (1. - .21 * daylight) / (1. + 1.55 * life);
            float alpha = 1. - exp(-opticalDepth);
            if (alpha < .0015) discard;

            vec3 view = normalize(sprayWorld - cameraPosition);
            vec3 beams = beamOnWater(sprayWorld, view);
            // Leave room for the hard white return from headlights. Sodium
            // streetlights give the wake a broader, less intense fill.
            vec3 warm = lamps / (1. + .92 * max(lamps.r, max(lamps.g, lamps.b)));
            // Water has no colour of its own: a little cooler than the street's light at night, never blue.
            vec3 fill = mix(vec3(1.36, 1.52, 1.74), vec3(1.1, 1.04, .97), daylight);
            vec3 colour = sprayTint * (sprayLight.rgb * fill + .31 * warm);
            // The exposed edges pick up the lamps; the water beneath
            // them sees a softer return through the dense core.
            // A close fan can straddle the edge of a brake lamp's beam.
            // Integrate through its depth rather than lighting the whole
            // chord at its midpoint. For the squared edge profile the
            // RMS distance from centre is the half-chord / sqrt(7).
            float depth = sprayRadius * sqrt(edge / 7.) * smoothstep(26., 95., sprayPatch.z);
            depth = min(depth, sprayHeight / max(.001, abs(view.y)));
            vec3 tail = tailOnWater(sprayWorld - view * depth, view);
            if (depth > .01) tail = mix(tail, tailOnWater(sprayWorld + view * depth, view), .5 * exp(-.5 * opticalDepth));
            tail *= sprayLight.a;
            // The thin torn edges let the lamp through; the core behind them
            // has already spent most of it on the water in front.
            colour += (1.18 * tail + 1.25 * beams) * (.62 + .38 * curl) / (1. + 1.15 * opticalDepth);
            colour += glints * (.58 * colour + .18 * warm + .68 * beams);
            gl_FragColor = vec4(colour, alpha);
            return;
          }
          // Round 26: real mist, a soft lumpy fan thinning as it spreads, linear HDR (the pipeline tone-maps once).
          float age01 = clamp(age / ${SPRAY.life.toFixed(3)}, 0.0, 1.0);
          float body = max(0.0, 1.0 - dot(p * vec2(1.0, 1.25), p * vec2(1.0, 1.25)));
          float lumps = 0.75 + 0.25 * sin(p.x * 6.0 + seed * 3.1) * sin(p.y * 7.0 - seed * 1.7 + age * 4.0);
          // Round 27: it shows only once clear of the car's tail (it never veils the pixel car).
          float alpha = body * body * lumps * smoothstep(0.03, 0.12, age) * pow(1.0 - age01, 1.6) * 0.34 * sprayDensity;
          if (alpha < 0.004) discard;
          vec3 colour = sprayTint * (sprayLight.rgb + lamps) + tailOnWater(sprayWorld, normalize(sprayWorld - cameraPosition)) * sprayLight.a;
          gl_FragColor = vec4(colour, alpha);
          return;
        }
`;

export function createDrivingEffects(scene: THREE.Scene, lights = createWetLights().uniforms) {
  const capacity = 2400, vertices = capacity * 6;
  const positions = new Float32Array(vertices * 3), births = new Float32Array(vertices).fill(-100);
  const geometry = new THREE.BufferGeometry();
  // Round 25 (carFxPaint): painted puffs, spray from wet roads (0: the soft puffs as before).
  const painted = { value: 0 };
  let sprayOn = false;
  // Round 26 (the real picture; setPainted follows a switch of picture): smoke and spray are real, soft and
  // translucent, drawn on the pipeline's late layer (after the pixel cars, depth-tested against them: spray in front of
  // a car veils it). Spray is a low mist fan from the rear tyres, lit by the hour and, near the car, by its own tail lamps.
  let real = isRealPicture();
  const realSpray = { value: 0 };
  const sprayDensity = { value: 1 };
  const mistLattice = { value: null as THREE.Data3DTexture | null }, sprayDetail = { value: false };
  const sprayLight = { value: new THREE.Vector4(.05, .05, .06, 1.5) };
  const sprayLamps = { value: Array.from({ length: SPRAY_LAMPS }, () => new THREE.Vector4()) };
  const sprayLampTint = { value: Array.from({ length: SPRAY_LAMPS }, () => new THREE.Color()) };
  const sprayExhaust = { value: 0 };
  const position = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  const birth = new THREE.BufferAttribute(births, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position); geometry.setAttribute('birth', birth);
  // Round 28 (the real picture): how much rubber lies at each end of a stretch of mark. A slide builds it up, and the
  // leading end stays bare until the next stretch joins it, so a mark has no square ends.
  const heats = real ? new Float32Array(vertices) : null;
  const heat = heats && new THREE.BufferAttribute(heats, 1).setUsage(THREE.DynamicDrawUsage);
  if (heat) geometry.setAttribute('heat', heat);
  const stretches: { quad: number; at: number; since: number }[][] = [];
  let lastMarks = 0;
  geometry.setDrawRange(0, 0);
  const clock = { value: 0 };
  const material = new THREE.MeshBasicMaterial({ color: '#11141b', transparent: true, opacity: 0.46,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  material.onBeforeCompile = shader => {
    shader.uniforms.tyreTime = clock;
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute float birth; varying float tyreBirth; void main() { tyreBirth = birth;');
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform float tyreTime; varying float tyreBirth; void main() {')
      .replace('#include <alphatest_fragment>', 'diffuseColor.a *= 1.0 - smoothstep(5.0, 9.0, tyreTime - tyreBirth); if(diffuseColor.a < 0.002) discard;\n#include <alphatest_fragment>');
    if (!heat) return;
    // Six vertices a stretch: 0 and 3, 4 lie on its left edge.
    shader.vertexShader = shader.vertexShader.replace('void main() {', `attribute float heat; varying vec2 tyreRubber;
      void main() { int corner = gl_VertexID % 6; tyreRubber = vec2(corner == 0 || corner == 3 || corner == 4 ? -1. : 1., heat);`);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec2 tyreRubber; void main() {')
      .replace('#include <alphatest_fragment>', `
        // Heavier under the shoulders, with the tread's ribs while a pixel is finer than they are.
        float edge = abs(tyreRubber.x), wide = fwidth(tyreRubber.x);
        float rib = smoothstep(.08, .34, abs(fract(tyreRubber.x * 1.5 + .5) - .5) * 2.);
        diffuseColor.a *= tyreRubber.y * (1. - smoothstep(.8 - .5 * min(wide, 1.), 1., edge))
          * mix(.86, (.62 + .38 * rib) * (.82 + .3 * edge), 1. - smoothstep(.12, .45, wide));
        #include <alphatest_fragment>`);
  };
  material.customProgramCacheKey = () => real ? 'sora-world-tyre-marks-v2-real28' : 'sora-world-tyre-marks-v1';
  const marks = new THREE.Mesh(geometry, material); marks.name = 'World-space tyre rubber'; marks.frustumCulled = false; marks.renderOrder = 1; scene.add(marks);

  const smokeSlots = PUFF_SLOTS.smoke, spraySlots = PUFF_SLOTS.spray, exhaustSlots = PUFF_SLOTS.exhaust, plumeSlots = PUFF_SLOTS.plume;
  const exhaustBase = smokeSlots + spraySlots, plumeBase = exhaustBase + exhaustSlots, count = plumeBase + plumeSlots;
  const puffGeometry = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  puffGeometry.index = quad.index; puffGeometry.setAttribute('position', quad.attributes.position!); puffGeometry.setAttribute('uv', quad.attributes.uv!);
  const origins = new Float32Array(count * 3), motion = new Float32Array(count * 4), particleBirths = new Float32Array(count).fill(-100);
  // Road grade, speed and the tyre's direction of travel in XZ. The water's
  // outward drift in motion.xz is distinct from the track that releases it.
  const roadData = new Float32Array(count * 4);
  const sprayRoad = new THREE.InstancedBufferAttribute(roadData, 4).setUsage(THREE.DynamicDrawUsage);
  puffGeometry.setAttribute('sprayRoad', sprayRoad);
  puffGeometry.setAttribute('origin', new THREE.InstancedBufferAttribute(origins, 3).setUsage(THREE.DynamicDrawUsage));
  puffGeometry.setAttribute('motion', new THREE.InstancedBufferAttribute(motion, 4).setUsage(THREE.DynamicDrawUsage));
  puffGeometry.setAttribute('particleBirth', new THREE.InstancedBufferAttribute(particleBirths, 1).setUsage(THREE.DynamicDrawUsage));
  // Round 27: the exhaust and plume rings are the real picture's; the old pictures draw round 26's two rings.
  puffGeometry.instanceCount = real ? count : exhaustBase;
  // The puffs' program text for a picture (the pixel and clean pictures' programs exactly as before round 26).
  function puffVertex(real: boolean): string {
    return /* glsl */ `
      attribute vec3 origin;
      attribute vec4 motion;
      attribute float particleBirth;
      uniform float time;
      uniform float painted;${real ? `
      uniform float realSpray;
      uniform vec2 wetViewport;
      attribute vec4 sprayRoad;
      ${SPRAY_VARYINGS}` : ''}
      varying vec2 vUv;
      varying float age;
      varying float seed;
      void main() {
        age = time - particleBirth; seed = motion.w;
        vUv = uv;
        vec3 world = origin + motion.xyz * max(age, 0.0);${real ? `
        sprayWorld = world;
        sprayHeight = 0.;
        if (seed < ${PLUME.seed.toFixed(1)}) {
          bool smoke = seed < ${SMOKE.seed.toFixed(1)}, front = !smoke && seed < ${FRONT_SPRAY.seed.toFixed(1)};
          if (realSpray < .5 || age < 0. || age > (smoke ? ${SMOKE.life} : front ? ${FRONT_SPRAY.life} : ${PLUME.life.toFixed(3)})) {
            gl_Position = vec4(2., 2., 2., 1.);
            return;
          }
          float pace = smoothstep(13., 46., sprayRoad.y);
          // motion.y stores the signed tyre load at release. The outside
          // sheet carries more water and opens up as it leaves the tread.
          float squeeze = motion.y == 0. ? 0. : abs(motion.y) - 1.;
          sprayPace = (.64 + .61 * pace) * (1. + .65 * squeeze);
          // Fine spray loses its forward velocity to drag faster than the
          // larger beads. It expands outwards and curls up in the wake.
          float drag = 1. / (1. + .74 * age);
          vec2 path = sprayRoad.zw;
          vec2 travel = motion.xz * (age * drag);
          float swirl = sin(seed * 2.13 + age * 5.);
          float lift = .083 + age * (.92 + .96 * pace + .31 * swirl) * (1. + .24 * squeeze) / (1. + 1.05 * age);
          if (front) lift *= .62;
          // Hot smoke stops where the tyre left it, then rises and rolls up.
          float grown = 1. - exp(-2.3 * age);
          if (smoke) {
            sprayPace = motion.y;
            travel = motion.xz * ((1. - exp(-2.2 * age)) / 2.2);
            lift = .08 + age * (.3 + .09 * swirl);
            // The car's wake rolls the trail from side to side as it ages.
            travel += vec2(path.y, -path.x) * (.26 * age * sin(dot(origin.xz, path) * .9 + age * 2.4));
          }
          float rise = dot(travel, path) * sprayRoad.x;
          world = origin + vec3(travel.x, lift - .1 + rise, travel.y);
          vec4 view = viewMatrix * vec4(world, 1.);
          // Fade as the camera overtakes the wake. A close sheet of mist
          // should not turn the whole windscreen into a bright rectangle.
          if (view.z >= -.27) {
            gl_Position = vec4(2., 2., 2., 1.);
            return;
          }
          sprayPace *= smoothstep(.27, 1.58, -view.z);
          // At speed the tyres throw far more water, and the wake closes into one soft cloud with the tail lamps glowing
          // in it (touring cars in the rain, 1987). Near the camera it stays thin: the driver sees over their own wake.
          if (!smoke && !front) sprayPace *= 1. + ${PLUME.cloud.toFixed(2)} * pace * pace * smoothstep(4., 9.5, -view.z);
          // The wake points back along the tyre track relative to the
          // slowing water. Give it fixed dimensions along, across and up,
          // even as its long axis passes straight through the camera.
          vec2 axis = smoke ? path : normalize(path * sprayRoad.y - motion.xz * (drag * drag));
          vec2 side = vec2(axis.y, -axis.x);
          float spread = .46 + age * (2.2 + 2.06 * pace);
          vec3 size = vec3(spread + .58 + sprayRoad.y * .028 + age * 2.7,
            spread + age * squeeze * 1.43, .31 + age * (2.34 + 1.24 * pace + .84 * squeeze));
          // The wheel well and sill catch most of the front sheet. The
          // visible part is a low jet curling out along the road.
          if (front) {
            size *= vec3(.93, 1.13, .64);
            sprayPace *= .94;
          }
          if (smoke) {
            spread = .17 + 1.5 * grown;
            size = vec3(.28 + sprayRoad.y * .034 + spread, spread, .13 + .98 * grown);
          }
          // In unit-sphere coordinates the central cross-section normal
          // to the sightline gives the projected ellipse. Map it back to
          // the road so depth, beam lighting and noise use the same surface.
          vec3 eye = cameraPosition - world;
          vec3 sight = vec3(dot(eye.xz, axis), dot(eye.xz, side),
            eye.y - dot(eye.xz, path) * sprayRoad.x) / size;
          float range = length(sight);
          if (range <= .5) {
            gl_Position = vec4(2., 2., 2., 1.);
            return;
          }
          sprayPace *= smoothstep(.5, 1., range);
          sight /= range;
          vec3 u = normalize(abs(sight.z) < .95 ? vec3(-sight.y, sight.x, 0.) : vec3(0., -sight.z, sight.y));
          vec3 section = size * (u * position.x + cross(sight, u) * position.y);
          vec2 planar = axis * section.x + side * section.y;
          vec3 corner = vec3(planar.x, section.z + dot(planar, path) * sprayRoad.x, planar.y);
          sprayWorld = world + corner;
          sprayHeight = lift + section.z;
          float behind = dot(path * (age * sprayRoad.y) - travel, axis) - section.x;
          // Chord length in world space relative to a broadside view.
          // Limit thickening when sighting down several overlapping fans.
          sprayRadius = .5 * length(eye) / range;
          float chord = 2. * sprayRadius / spread;
          float pixels = .5 * wetViewport.y * projectionMatrix[1][1] / -view.z;
          sprayPatch = vec3(behind, clamp(sqrt(chord), .8, 1.31), pixels);
          // A seed-locked volume expands with the wake. Shear vertically
          // to carry fine striations from the tread into the rising fan.
          vec3 flow = vec3(section.xy, section.z + section.x * (.111 - .07 * age));
          sprayFlow = flow * vec3(3.1, 9.2, 10.4) / (1. + 1.64 * age)
            + vec3(fract(seed * .57) * 31., -.44 * age, -.61 * age);
          // The puffs of a trail share one field, fixed to the street, so its folds run through them. A field of their own
          // averaged out where they overlap and left a smooth tube.
          if (smoke) sprayFlow = vec3(sprayWorld.x, sprayWorld.y * 1.3 - .5 * age, sprayWorld.z) * 2.3;
          gl_Position = projectionMatrix * (view + vec4(mat3(viewMatrix) * corner, 0.));
          return;
        }
        if (seed > ${EXHAUST.seed.toFixed(1)}) {
          // Round 27: an exhaust wisp at idle rises slowly and spreads a little, small behind the car.
          world.y += max(age, 0.0) * 0.3;
          sprayWorld = world;
          vec4 view = viewMatrix * vec4(world, 1.0);
          view.xy += position.xy * (0.14 + max(age, 0.0) * 0.42);
          gl_Position = projectionMatrix * view;
          if (realSpray < 0.5 || age < 0.0 || age > 1.45) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }` : ''}
        if (${real ? '(painted > 0.5 || realSpray > 0.5)' : 'painted > 0.5'} && seed < 0.0) {
          // Round 25: spray (a negative seed) is thrown low and falls back, a wide flat fan.
          world.y += max(age, 0.0) * 1.1 - age * age * 2.6;${real ? '\n          sprayWorld = world;' : ''}
          vec4 view = viewMatrix * vec4(world, 1.0);
          view.xy += position.xy * ${real
            // Round 27: the real mist's puffs taller, so they join into one low plume trailing behind the car.
            ? 'vec2(0.36 + max(age, 0.0) * 2.6, 0.24 + max(age, 0.0) * 1.2)'
            : 'vec2(0.3 + max(age, 0.0) * 2.4, 0.14 + max(age, 0.0) * 0.7)'};
          gl_Position = projectionMatrix * view;
          if(age < 0.0 || age > ${SPRAY.life.toFixed(3)}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        world.y += age * age * 0.18;
        vec4 view = viewMatrix * vec4(world, 1.0);
        view.xy += position.xy * (0.2 + max(age, 0.0) * 0.95);
        gl_Position = projectionMatrix * view;
        if(age < 0.0 || age > 1.45) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        // Round 25: spray still in flight when carFxPaint goes off is not drawn as smoke.
        if(seed < 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }
    `;
  }
  function puffFragment(real: boolean): string {
    return /* glsl */ `
      uniform vec3 tint;
      uniform vec3 sprayTint;
      uniform float painted;${real ? REAL_SPRAY_UNIFORMS : ''}
      varying vec2 vUv;
      varying float age;
      varying float seed;
      ${PAINTED_PUFF_GLSL}
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
${real ? REAL_SPRAY_FRAGMENT : ''}        if (painted > 0.5) {
          // Round 25: painted puffs (dry smoke) and spray, in hard-cut stepped tones.
          bool spray = seed < 0.0;
          float tone, age01 = clamp(age / (spray ? ${SPRAY.life.toFixed(3)} : 1.45), 0.0, 1.0);
          if (paintedPuff(p, abs(seed), age01, tone) < 0.5) discard;
          // Spray at speed reads as streaks: whole rows drop out.
          if (spray && fract((p.y + 1.0) * 2.5 + abs(seed) * .37) < .34) discard;
          vec3 colour = (spray ? sprayTint : tint) * tone;
          gl_FragColor = vec4(colour, (spray ? 0.42 : 0.5) * mix(1.0, 0.6, age01) * smoothstep(0.0, 0.06, age));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        float shape = max(0.0, 1.0 - dot(p, p));
        float swirl = 0.72 + 0.28 * sin(p.x * 8.0 + seed) * sin(p.y * 9.0 - seed + age);
        float opacity = shape * shape * swirl * smoothstep(0.0, 0.15, age) * (1.0 - smoothstep(0.3, 1.4, age)) * 0.16;
        if(opacity < 0.003) discard;
        gl_FragColor = vec4(tint, opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;
  }
  const puffMaterial = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { ...lights, mistLattice, sprayDetail, time: clock, tint: { value: new THREE.Color('#9b9ba7') }, painted: painted,
      sprayTint: { value: new THREE.Color('#b9c6d6') }, realSpray, sprayDensity, sprayLight, sprayLamps, sprayLampTint, sprayExhaust },
    vertexShader: puffVertex(real),
    fragmentShader: puffFragment(real),
  });
  const puffs = new THREE.Mesh(puffGeometry, puffMaterial); puffs.name = 'Tyre smoke in world space'; puffs.frustumCulled = false; puffs.renderOrder = 2; scene.add(puffs);
  const drops = tyreDroplets(puffGeometry, puffMaterial.uniforms, PLUME.seed);
  puffs.add(drops);
  // Include the wet contact shader in the late-layer warm-up. Its first
  // visible frame is normally mid-acceleration, well after the countdown.
  let sheets = real ? tyreSheet(puffMaterial.uniforms) : undefined;
  if (sheets) puffs.add(sheets.mesh);
  let lastFan = -Infinity;
  if (real) puffs.layers.set(REAL_LATE_LAYER);
  /** A race world outlives a switch of picture: rebuild the puffs' program and layer when it changes. */
  const followPicture = () => {
    if (isRealPicture() === real) return;
    real = !real;
    // In Real, the short front sheets use the otherwise idle painted
    // spray ring. A change of picture must never reinterpret its contents.
    particleBirths.fill(-100, smokeSlots, exhaustBase);
    uploadWritten(puffGeometry.getAttribute('particleBirth') as THREE.InstancedBufferAttribute, 0, spraySlots, smokeSlots, spraySlots);
    puffMaterial.vertexShader = puffVertex(real); puffMaterial.fragmentShader = puffFragment(real); puffMaterial.needsUpdate = true;
    puffs.layers.set(real ? REAL_LATE_LAYER : 0);
    puffGeometry.instanceCount = real ? count : exhaustBase;
    if (!real) realSpray.value = 0;
  };
  let nextMark = 0, markCount = 0, nextPuff = 0, nextSpray = 0, nextExhaust = 0, nextPlume = 0, lastTime = -Infinity;
  const previous: (THREE.Vector3[] | undefined)[] = [];
  const tracks: (WaterLoad & {
    tyres: THREE.Vector3[]; time: number; birth: number; travel: number; steer: number;
    heading: number; speed: number; deceleration: number;
  })[] = [];
  const contact = new THREE.Vector3();
  const lastEmission: number[] = [], lastSpray: number[] = [], lastExhaust: number[] = [];
  const right = new THREE.Vector3(), corners = Array.from({ length: 4 }, () => new THREE.Vector3());
  const reset = () => {
    markCount = nextMark = nextPuff = nextSpray = nextExhaust = nextPlume = 0; previous.length = lastEmission.length = lastSpray.length = lastExhaust.length = 0;
    tracks.length = stretches.length = lastMarks = 0;
    births.fill(-100); particleBirths.fill(-100);
    uploadWritten(birth, 0, vertices);
    uploadWritten(puffGeometry.getAttribute('particleBirth') as THREE.InstancedBufferAttribute, 0, count);
    geometry.setDrawRange(0, 0);
    drops.visible = false;
    sheets?.clear();
    lastFan = -Infinity;
    lastTime = -Infinity;
  };
  return {
    reset,
    /** Only current, active tyre tracks have a load. Never reuse a
     * previous car's pressure after a reset, cull or picture change. */
    waterLoad(index: number): Readonly<WaterLoad> | undefined {
      const trail = tracks[index];
      return realSpray.value && carsOptions.plume > 0 && puffs.visible && trail?.time === lastTime ? trail : undefined;
    },
    /** Round 25 (carFxPaint): painted smoke (true), or the soft puffs as before; `spray` (carFxSpray) adds wet-road spray. */
    setPainted(on: boolean, spray = false) { followPicture(); painted.value = on ? 1 : 0; sprayOn = on && spray; },
    /**
     * Round 26 (the real picture): soft real spray on wet roads (`on`), its light (linear rgb on the mist) and the tail
     * lamps' red glow on it near the car. Call after setPainted, which it overrides for the spray.
     */
    setRealSpray(on: boolean, light: THREE.Color, tailGlow: number, dawn = 0, lampGain = 0, rain = 1) {
      realSpray.value = real && on ? 1 : 0;
      // A thin film reflects the sky well after the rain has stopped, but throws very little mist.
      // Keep the exhaust independent of how much standing water the tyres pick up.
      sprayDensity.value = THREE.MathUtils.lerp(.12, 1, THREE.MathUtils.smoothstep(rain, 0, .85));
      mistLattice.value = scene.fog instanceof RealFog ? scene.fog.lattice : null;
      sprayDetail.value = !!mistLattice.value;
      if (real && on) sprayOn = true;
      // By day the sky outshines the brake lamps in mist and smoke: they only warm it close to the lens.
      const day = THREE.MathUtils.smoothstep(light.g, .06, .48);
      sprayLight.value.set(light.r, light.g, light.b, Math.max(0, tailGlow) * THREE.MathUtils.lerp(1, SPRAY_DAY_TAIL, day));
      // Round 27: a cold dawn's exhaust at idle, and the nearest street lamps on the mist (realFrame's, last frame's).
      sprayExhaust.value = real && on && Number.isFinite(dawn) ? THREE.MathUtils.clamp(dawn, 0, 1) : 0;
      const gain = Number.isFinite(lampGain) ? Math.max(0, lampGain) : 0;
      for (let i = 0; i < SPRAY_LAMPS; i++) {
        const lamp = realFrame.lamps[i];
        if (!lamp || !(gain > 0)) { sprayLamps.value[i]!.w = 0; continue; }
        sprayLamps.value[i]!.set(lamp.position.x, lamp.position.y, lamp.position.z, gain * Math.max(0, lamp.intensity) / SPRAY_LAMP_FULL);
        sprayLampTint.value[i]!.copy(lamp.color);
      }
    },
    get painted() { return painted.value > 0.5; },
    get spray() { return sprayOn; },
    /** `wetness` (0-1, the road's; defaults to the rain flag) feeds the spray; cars beyond SPRAY.reach of `eye` throw none. */
    update(cars: readonly DrivingEffectCar[], time: number, wet: boolean, reduced: boolean, wetness = wet ? 1 : 0,
      eye?: { readonly x: number; readonly z: number }) {
      if (!Number.isFinite(time)) return;
      if (time < lastTime || time - lastTime > 2) reset();
      clock.value = time;
      puffs.visible = !reduced;
      const plume = real && realSpray.value > 0.5 && carsOptions.plume > 0;
      drops.visible = plume && !reduced && wetness >= SPRAY.wet[0] && time - lastFan < .55;
      const film = plume && !reduced ? THREE.MathUtils.smoothstep(wetness, ...SPRAY.wet) : 0;
      puffMaterial.uniforms.tint!.value.set(wet ? '#8e9aaa' : '#9b9ba7');
      if (time === lastTime) {
        // A paused accessibility toggle should neither advance nor lose the spray.
        if (sheets) sheets.mesh.visible = film > 0 && sheets.mesh.geometry.instanceCount > 0;
        return;
      }
      sheets?.clear();
      const previousTime = lastTime;
      lastTime = time;
      const firstMark = nextMark, firstPuff = nextPuff, firstSpray = nextSpray, firstExhaust = nextExhaust, firstPlume = nextPlume;
      const wetRoad = wet || wetness >= SPRAY.wet[0];
      let writtenMarks = 0, writtenPuffs = 0, writtenSpray = 0, writtenExhaust = 0, writtenPlume = 0;
      cars.forEach((car, index) => {
        let emitted = false;
        const sliding = car.visible && car.speed > 12 && (Math.abs(car.slip) > 0.09 || car.braking && car.speed > 24);
        // Round 25: a tyre on a wet road throws spray at speed, more the wetter and faster; a sliding one, always.
        if (sprayOn && car.visible && !reduced) {
          const interval = Math.min(sprayInterval(wetness, car.speed), wetRoad && sliding ? SPRAY.interval * 2 : Infinity);
          const first = car.rearTyres[0];
          const near = !eye || !first || (first.x - eye.x) ** 2 + (first.z - eye.z) ** 2 < SPRAY.reach ** 2;
          if (plume && near && first && Number.isFinite(interval)) {
            // Keep the release clock independent of rendered frames. At 30 Hz
            // sampling only the latest contact leaves metre-wide holes in the
            // wake. Never connect positions across a pause, teleport or cut.
            const trail = tracks[index] ??= {
              tyres: [], time: -Infinity, birth: -Infinity, travel: 0, turn: 0, brake: 0, steer: 0,
              heading: 0, speed: 0, deceleration: 0, hard: 0,
            };
            const dt = time - trail.time;
            const continuous = trail.time === previousTime && dt < .2 && trail.tyres[0]
              && trail.tyres[0].distanceToSquared(first) < (1.5 + 110 * dt) ** 2;
            const start = continuous ? Math.max(previousTime, trail.birth + interval) : time;
            const yaw = THREE.MathUtils.euclideanModulo(car.heading - trail.heading + Math.PI, 2 * Math.PI) - Math.PI;
            const steer = THREE.MathUtils.clamp(car.steer ?? 0, -.52, .52);
            // Use the change in velocity direction (including sideslip),
            // not body rotation alone. sin(delta) also wraps the yaw seam.
            // A small steering contribution anticipates turn-in and gives
            // a sensible starting load on the first pose after a cut.
            const travel = car.heading - car.slip;
            const steering = THREE.MathUtils.clamp(steer * car.speed * .5, -1, 1);
            const lateral = continuous ? THREE.MathUtils.clamp(car.speed * Math.sin(travel - trail.travel) / (9.81 * dt), -1, 1) : 0;
            const turn = continuous ? lateral + .33 * (1 - Math.abs(lateral)) * steering : steering;
            const brake = car.braking ? 1 : 0;
            // Ignore impacts, cuts and speed corrections. Allow for a
            // 30 Hz speed step arriving between faster display frames.
            const loss = trail.speed - car.speed;
            const deceleration = continuous && brake && Math.abs(loss) < .45 + 16 * dt ? loss / dt : 0;
            const rearCount = car.rearTyres.length, count = rearCount + (car.frontTyres?.length ?? 0);
            for (let birthAt = start; birthAt <= time + 1e-8; birthAt += interval) {
              const t = continuous ? THREE.MathUtils.clamp((birthAt - previousTime) / dt, 0, 1) : 1;
              // Sample suspension response at each release, even when a
              // slow frame spans multiple births. Old spray keeps its arc.
              const elapsed = continuous ? birthAt - previousTime : Infinity;
              const pitch = THREE.MathUtils.damp(trail.brake, brake, 13, elapsed);
              const roll = THREE.MathUtils.damp(trail.turn, turn, 10, elapsed);
              const hard = hardBraking(THREE.MathUtils.damp(trail.deceleration, deceleration, 10, elapsed));
              const speed = THREE.MathUtils.lerp(trail.speed, car.speed, t);
              const heading = car.heading - yaw * (1 - t);
              const sin = Math.sin(heading), cos = Math.cos(heading), ahead = speed * (.55 + .04 * hard);
              const angle = THREE.MathUtils.lerp(trail.steer, steer, t);
              for (let wheel = 0; wheel < count; wheel++) {
                const front = wheel >= rearCount;
                const axle = front ? car.frontTyres! : car.rearTyres, k = front ? wheel - rearCount : wheel;
                const tyre = axle[k]!, other = axle[1 - k];
                const side = other ? Math.sign((tyre.x - other.x) * cos - (tyre.z - other.z) * sin) : 0;
                // Strong deceleration loads the front axle. At turn-in
                // the outside shoulder also displaces a deeper sheet.
                const outside = -side * roll;
                const load = tyrePressure(front, outside, pitch, hard);
                const fan = tyreOutflow(front, side, outside, load, speed, angle, pitch, hard);
                contact.lerpVectors(trail.tyres[wheel] ?? tyre, tyre, t);
                const slot = front ? smokeSlots + nextSpray : plumeBase + nextPlume;
                origins[slot * 3] = contact.x; origins[slot * 3 + 1] = contact.y + .1; origins[slot * 3 + 2] = contact.z;
                const prior = continuous ? trail.tyres[wheel] : undefined;
                const dx = prior ? tyre.x - prior.x : 0, dz = prior ? tyre.z - prior.z : 0;
                const distance = Math.hypot(dx, dz);
                roadData[slot * 4] = car.grade ?? 0; roadData[slot * 4 + 1] = speed;
                roadData[slot * 4 + 2] = distance > .001 ? dx / distance : sin;
                roadData[slot * 4 + 3] = distance > .001 ? dz / distance : cos;
                motion[slot * 4] = sin * ahead + cos * fan; motion[slot * 4 + 2] = cos * ahead - sin * fan;
                motion[slot * 4 + 1] = side * load;
                motion[slot * 4 + 3] = front ? FRONT_SPRAY.seed - 1 - nextSpray * 2.39996 : PLUME.seed - 1 - nextPlume * 2.39996;
                particleBirths[slot] = birthAt;
                if (front) { nextSpray = (nextSpray + 1) % spraySlots; writtenSpray++; }
                else { nextPlume = (nextPlume + 1) % plumeSlots; writtenPlume++; }
              }
              trail.birth = birthAt;
              lastFan = time;
              drops.visible = wetness >= SPRAY.wet[0];
            }
            trail.brake = THREE.MathUtils.damp(trail.brake, brake, 13, continuous ? dt : Infinity);
            trail.turn = THREE.MathUtils.damp(trail.turn, turn, 10, continuous ? dt : Infinity);
            trail.deceleration = THREE.MathUtils.damp(trail.deceleration, deceleration, 10, continuous ? dt : Infinity);
            trail.hard = hardBraking(trail.deceleration);
            trail.speed = car.speed;
            trail.heading = car.heading;
            trail.travel = travel;
            trail.steer = steer;
            trail.time = time;
            if (film > 0) {
              if (!sheets) {
                sheets = tyreSheet(puffMaterial.uniforms);
                puffs.add(sheets.mesh);
              }
              sheets.add(car, index, trail, !!continuous, film, eye);
            }
            trail.tyres.length = count;
            for (let k = 0; k < count; k++) (trail.tyres[k] ??= new THREE.Vector3()).copy(k < rearCount ? car.rearTyres[k]! : car.frontTyres![k - rearCount]!);
          } else if (!plume && near && time - (lastSpray[index] ?? -Infinity) > interval) {
            const sin = Math.sin(car.heading), cos = Math.cos(car.heading), ahead = car.speed * 0.55;
            for (let wheel = 0; wheel < car.rearTyres.length; wheel++) {
              const tyre = car.rearTyres[wheel]!, other = car.rearTyres[1 - wheel];
              const out = other ? Math.sign((tyre.x - other.x) * cos - (tyre.z - other.z) * sin) * 0.8 : 0;
              const slot = smokeSlots + nextSpray;
              origins[slot * 3] = tyre.x; origins[slot * 3 + 1] = tyre.y + 0.08; origins[slot * 3 + 2] = tyre.z;
              motion[slot * 4] = sin * ahead + cos * out; motion[slot * 4 + 1] = 0; motion[slot * 4 + 2] = cos * ahead - sin * out;
              motion[slot * 4 + 3] = -1 - nextSpray * 2.39996;
              particleBirths[slot] = time; nextSpray = (nextSpray + 1) % spraySlots; writtenSpray++;
            }
            lastSpray[index] = time;
          }
        }
        // Round 27 (the real picture): on a cold dawn an idling car breathes a faint exhaust wisp behind it.
        const exhaust = sprayExhaust.value;
        if (exhaust > 0.02 && car.visible && !reduced && Math.abs(car.speed) < EXHAUST.idle && car.rearTyres.length >= 2
          && time - (lastExhaust[index] ?? -Infinity) > EXHAUST.interval / exhaust) {
          const a = car.rearTyres[0]!, b = car.rearTyres[1]!, sin = Math.sin(car.heading), cos = Math.cos(car.heading);
          const x = (a.x + b.x) / 2 - sin * 1.1 - cos * 0.35, z = (a.z + b.z) / 2 - cos * 1.1 + sin * 0.35;
          const near = !eye || (x - eye.x) ** 2 + (z - eye.z) ** 2 < EXHAUST.reach ** 2;
          if (near) {
            const slot = exhaustBase + nextExhaust;
            origins[slot * 3] = x; origins[slot * 3 + 1] = (a.y + b.y) / 2 + 0.2; origins[slot * 3 + 2] = z;
            motion[slot * 4] = -sin * 0.35; motion[slot * 4 + 1] = 0.05; motion[slot * 4 + 2] = -cos * 0.35;
            motion[slot * 4 + 3] = EXHAUST.seed + 1 + nextExhaust * 2.39996;
            particleBirths[slot] = time; nextExhaust = (nextExhaust + 1) % exhaustSlots; writtenExhaust++;
            lastExhaust[index] = time;
          }
        }
        if (!sliding) { previous[index] = undefined; return; }
        const old = previous[index];
        const smokes = plume && !reduced && !wetRoad, sinceLast = time - previousTime;
        const nearSmoke = smokes && (!eye || !car.rearTyres[0] || (car.rearTyres[0].x - eye.x) ** 2 + (car.rearTyres[0].z - eye.z) ** 2 < SPRAY.reach ** 2);
        let smoked = lastEmission[index] ?? -Infinity;
        right.set(Math.cos(car.heading), 0, -Math.sin(car.heading)).multiplyScalar(0.077);
        car.rearTyres.forEach((tyre, wheel) => {
          const previousTyre = old?.[wheel];
          // (The real picture: no rubber takes to a soaked road either, whatever the sky does now.)
          if (!wet && !(real && wetRoad) && previousTyre && tyre.distanceToSquared(previousTyre) > 0.01 && tyre.distanceToSquared(previousTyre) < 36) {
            corners[0]!.copy(previousTyre).sub(right); corners[1]!.copy(previousTyre).add(right);
            corners[2]!.copy(tyre).add(right); corners[3]!.copy(tyre).sub(right);
            let offset = nextMark * 6;
            for (const corner of [0, 2, 1, 0, 3, 2]) {
              const point = corners[corner]!; positions[offset * 3] = point.x; positions[offset * 3 + 1] = point.y + 0.006;
              positions[offset * 3 + 2] = point.z; births[offset++] = time;
            }
            if (heats) {
              const row = stretches[index] ??= [], last = row[wheel], joined = last && last.at === previousTime;
              const since = joined ? last.since : previousTime, quad = nextMark * 6;
              const rubber = (at: number) => THREE.MathUtils.smoothstep(at - since, 0, .28);
              // The far end of the last stretch now carries what this one starts with.
              if (joined) for (const k of [1, 4, 5]) heats[last.quad + k] = rubber(previousTime);
              for (let k = 0; k < 6; k++) heats[quad + k] = k === 1 || k > 3 ? 0 : rubber(previousTime);
              row[wheel] = { quad, at: time, since };
            }
            nextMark = (nextMark + 1) % capacity; markCount = Math.min(capacity, markCount + 1); writtenMarks++;
          }
          if (nearSmoke) {
            // Released on its own clock along the road since the last frame, like the wet plume.
            const rolling = previousTyre && sinceLast < .2 && tyre.distanceToSquared(previousTyre) < 36;
            const last = lastEmission[index] ?? -Infinity;
            for (let birthAt = rolling ? Math.max(previousTime, last + SMOKE.interval) : time; birthAt <= time + 1e-8; birthAt += SMOKE.interval) {
              if (birthAt < last + SMOKE.interval) break;
              const t = rolling ? THREE.MathUtils.clamp((birthAt - previousTime) / sinceLast, 0, 1) : 1, slot = plumeBase + nextPlume;
              contact.lerpVectors(rolling ? previousTyre : tyre, tyre, t);
              const dx = rolling ? tyre.x - previousTyre.x : 0, dz = rolling ? tyre.z - previousTyre.z : 0, distance = Math.hypot(dx, dz);
              const pathX = distance > .001 ? dx / distance : Math.sin(car.heading), pathZ = distance > .001 ? dz / distance : Math.cos(car.heading);
              origins.set([contact.x, contact.y + .1, contact.z], slot * 3);
              roadData.set([car.grade ?? 0, Math.abs(car.speed), pathX, pathZ], slot * 4);
              // The tyre drags a little of its smoke along. A slide burns more rubber than braking does.
              const heat = Math.max(car.braking ? .3 : 0, THREE.MathUtils.smoothstep(Math.abs(car.slip), .06, .4));
              motion.set([pathX * car.speed * .1, heat, pathZ * car.speed * .1, SMOKE.seed - 1 - nextPlume * 2.39996], slot * 4);
              particleBirths[slot] = birthAt; nextPlume = (nextPlume + 1) % plumeSlots; writtenPlume++;
              smoked = birthAt;
            }
          } else if (!smokes && !reduced && !(sprayOn && wetRoad) && time - (lastEmission[index] ?? -Infinity) > 0.07) {
            origins.set([tyre.x, tyre.y + 0.11, tyre.z], nextPuff * 3);
            motion.set([-Math.sin(car.heading) * 0.4, 0.22, -Math.cos(car.heading) * 0.4, nextPuff * 2.39996], nextPuff * 4);
            particleBirths[nextPuff] = time; nextPuff = (nextPuff + 1) % smokeSlots; writtenPuffs++; emitted = true;
          }
        });
        if (emitted) lastEmission[index] = time; else if (nearSmoke) lastEmission[index] = smoked;
        previous[index] = car.rearTyres.map(p => p.clone());
      });
      sheets?.upload();
      if (writtenMarks) {
        uploadWritten(position, firstMark * 6, writtenMarks * 6);
        uploadWritten(birth, firstMark * 6, writtenMarks * 6);
        if (heat) {
          const back = Math.min(lastMarks, capacity - writtenMarks);
          uploadWritten(heat, ((firstMark - back + capacity) % capacity) * 6, (writtenMarks + back) * 6);
        }
      }
      lastMarks = writtenMarks;
      if (markCount) {
        // Births are in time order around the ring. At nine seconds the fragment shader discards the whole mark.
        const shaderTime = Math.fround(time);
        let first = (nextMark + capacity - markCount) % capacity;
        while (markCount && shaderTime - births[first * 6]! >= 9) {
          first = (first + 1) % capacity;
          markCount--;
        }
        // A wrapped live interval uses one draw, including the expired vertices between its two ends.
        if (first + markCount > capacity) geometry.setDrawRange(0, vertices);
        else geometry.setDrawRange(first * 6, markCount * 6);
      }
      if (writtenPlume) uploadWritten(sprayRoad, firstPlume, writtenPlume, plumeBase, plumeSlots);
      if (plume && writtenSpray) uploadWritten(sprayRoad, firstSpray, writtenSpray, smokeSlots, spraySlots);
      if (writtenPuffs || writtenSpray || writtenExhaust || writtenPlume) for (const name of ['origin', 'motion', 'particleBirth']) {
        const attribute = puffGeometry.getAttribute(name) as THREE.InstancedBufferAttribute;
        if (writtenPuffs) uploadWritten(attribute, firstPuff, writtenPuffs, 0, smokeSlots);
        if (writtenSpray) uploadWritten(attribute, firstSpray, writtenSpray, smokeSlots, spraySlots);
        if (writtenExhaust) uploadWritten(attribute, firstExhaust, writtenExhaust, exhaustBase, exhaustSlots);
        if (writtenPlume) uploadWritten(attribute, firstPlume, writtenPlume, plumeBase, plumeSlots);
      }
    },
    dispose() {
      scene.remove(marks, puffs);
      sheets?.dispose();
      drops.geometry.dispose(); drops.material.dispose();
      geometry.dispose(); material.dispose(); puffGeometry.dispose(); quad.dispose(); puffMaterial.dispose();
    },
  };
}
