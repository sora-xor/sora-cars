import * as THREE from 'three';
import { carsOptions } from './real/car-layer';
import { isRealPicture } from './graphics';
import { realFrame } from './real/frame';
import { REAL_LATE_LAYER } from './real/late';

export interface DrivingEffectCar {
  rearTyres: readonly THREE.Vector3[];
  heading: number;
  speed: number;
  slip: number;
  braking: boolean;
  visible: boolean;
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
export const SPRAY = { life: 0.45, wet: [0.6, 0.95] as const, speed: [14, 30] as const, interval: 0.045, reach: 90 } as const;
/**
 * Round 25 (cars): the puff pool's rings. Smoke keeps round 24's 96 slots, cursor and seeds, so `carFxPaint` 0 is
 * its frame exactly; spray has its own slots after them (negative seeds, never drawn by the soft-puff path). Round 27:
 * the real picture's dawn exhaust has its own ring after the spray's (eight idling cars filled 72 of the smoke's 96
 * slots and a drift's smoke was evicted early on a dawn grid).
 */
export const PUFF_SLOTS = { smoke: 96, spray: 96, exhaust: 72, plume: 288 } as const;
/**
 * Round 27 (cars.plume, the real picture): the wet road's spray as one plume behind each rear tyre: longer sprites
 * stretched along their drift, overlapping, densest at the tyre, lifting and thinning as they fall behind (`life`
 * seconds: about 10 m behind a car at 30 m/s), in a ring of their own (`seed` and below marks one).
 */
export const PLUME = { life: 0.8, seed: -2000 } as const;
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
/** Round 27: a lamp's level for the mist: its candela over this (the glass lamps' full level, car-layer.ts). */
const SPRAY_LAMP_FULL = 620;

/** World-space tyre evidence. These meshes only observe the native driving state. */
/** Round 26 (the real picture only; the other pictures' programs are unchanged): the real mist's uniforms and branch. */
const REAL_SPRAY_UNIFORMS = `
      uniform float realSpray;
      uniform vec4 sprayLight; // rgb the hour's light on the mist (linear), a the tail lamps' red glow near the car
      uniform vec4 sprayLamps[${SPRAY_LAMPS}]; // round 27: the nearest street lamps' heads (xyz) and level (w)
      uniform vec3 sprayLampTint[${SPRAY_LAMPS}];
      uniform float sprayExhaust; // round 27: the exhaust haze's strength (a cold dawn)
      varying vec3 sprayWorld;`;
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
            vec3 colour = sprayTint * (sprayLight.rgb * 1.4 + lamps) + vec3(1.0, 0.06, 0.04) * sprayLight.a * 0.5 * exp(-age * 3.0);
            gl_FragColor = vec4(colour, alpha);
            return;
          }
          if (seed < ${PLUME.seed.toFixed(1)}) {
            // Round 27 (cars.plume): one plume, its overlapping sprites densest at the tyre, thinning as they lift.
            float plume01 = clamp(age / ${PLUME.life.toFixed(3)}, 0.0, 1.0);
            float core = max(0.0, 1.0 - dot(p, p));
            float wisps = 0.8 + 0.2 * sin(p.x * 5.0 + seed * 3.1) * sin(p.y * 6.0 - seed * 1.7 + age * 3.0);
            float alpha = core * core * wisps * smoothstep(0.02, 0.1, age) * pow(1.0 - plume01, 1.5) * 0.2;
            if (alpha < 0.003) discard;
            vec3 colour = sprayTint * (sprayLight.rgb + lamps) + vec3(1.0, 0.06, 0.04) * sprayLight.a * exp(-age * 3.0);
            gl_FragColor = vec4(colour, alpha);
            return;
          }
          // Round 26: real mist, a soft lumpy fan thinning as it spreads, linear HDR (the pipeline tone-maps once).
          float age01 = clamp(age / ${SPRAY.life.toFixed(3)}, 0.0, 1.0);
          float body = max(0.0, 1.0 - dot(p * vec2(1.0, 1.25), p * vec2(1.0, 1.25)));
          float lumps = 0.75 + 0.25 * sin(p.x * 6.0 + seed * 3.1) * sin(p.y * 7.0 - seed * 1.7 + age * 4.0);
          // Round 27: it shows only once clear of the car's tail (it never veils the pixel car).
          float alpha = body * body * lumps * smoothstep(0.03, 0.12, age) * pow(1.0 - age01, 1.6) * 0.34;
          if (alpha < 0.004) discard;
          vec3 colour = sprayTint * (sprayLight.rgb + lamps) + vec3(1.0, 0.06, 0.04) * sprayLight.a * exp(-age * 4.0);
          gl_FragColor = vec4(colour, alpha);
          return;
        }
`;

export function createDrivingEffects(scene: THREE.Scene) {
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
  const sprayLight = { value: new THREE.Vector4(.05, .05, .06, 1.5) };
  const sprayLamps = { value: Array.from({ length: SPRAY_LAMPS }, () => new THREE.Vector4()) };
  const sprayLampTint = { value: Array.from({ length: SPRAY_LAMPS }, () => new THREE.Color()) };
  const sprayExhaust = { value: 0 };
  const position = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  const birth = new THREE.BufferAttribute(births, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position); geometry.setAttribute('birth', birth);
  geometry.setDrawRange(0, 0);
  const clock = { value: 0 };
  const material = new THREE.MeshBasicMaterial({ color: '#11141b', transparent: true, opacity: 0.46,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  material.onBeforeCompile = shader => {
    shader.uniforms.tyreTime = clock;
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute float birth; varying float tyreBirth; void main() { tyreBirth = birth;');
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform float tyreTime; varying float tyreBirth; void main() {')
      .replace('#include <alphatest_fragment>', 'diffuseColor.a *= 1.0 - smoothstep(5.0, 9.0, tyreTime - tyreBirth); if(diffuseColor.a < 0.002) discard;\n#include <alphatest_fragment>');
  };
  material.customProgramCacheKey = () => 'sora-world-tyre-marks-v1';
  const marks = new THREE.Mesh(geometry, material); marks.name = 'World-space tyre rubber'; marks.frustumCulled = false; marks.renderOrder = 1; scene.add(marks);

  const smokeSlots = PUFF_SLOTS.smoke, spraySlots = PUFF_SLOTS.spray, exhaustSlots = PUFF_SLOTS.exhaust, plumeSlots = PUFF_SLOTS.plume;
  const exhaustBase = smokeSlots + spraySlots, plumeBase = exhaustBase + exhaustSlots, count = plumeBase + plumeSlots;
  const puffGeometry = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  puffGeometry.index = quad.index; puffGeometry.setAttribute('position', quad.attributes.position!); puffGeometry.setAttribute('uv', quad.attributes.uv!);
  const origins = new Float32Array(count * 3), motion = new Float32Array(count * 4), particleBirths = new Float32Array(count).fill(-100);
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
      uniform float painted;${real ? '\n      uniform float realSpray;\n      varying vec3 sprayWorld;' : ''}
      varying vec2 vUv;
      varying float age;
      varying float seed;
      void main() {
        age = time - particleBirth; seed = motion.w;
        vUv = uv;
        vec3 world = origin + motion.xyz * max(age, 0.0);${real ? `
        sprayWorld = world;
        if (seed < ${PLUME.seed.toFixed(1)}) {
          // Round 27 (cars.plume): a sprite stretched along its drift on screen (the plume's line back from the tyre),
          // lifting and widening as it falls behind.
          float a = max(age, 0.0);
          world.y += a * 0.7;
          sprayWorld = world;
          vec4 view = viewMatrix * vec4(world, 1.0);
          vec3 drift = (viewMatrix * vec4(motion.x, 0.0, motion.z, 0.0)).xyz;
          // The drift's direction on screen at this depth (the projection's derivative along it).
          vec2 axis = drift.xy - view.xy * drift.z / min(view.z, -0.1);
          float along = length(axis);
          vec2 u = along > 1e-3 ? axis / along : vec2(1.0, 0.0), w = vec2(-u.y, u.x);
          float spread = 0.3 + a * 1.6, reach = spread + (0.6 + a * 2.2) * clamp(along / max(length(drift), 1e-3), 0.0, 1.0);
          view.xy += u * position.x * reach + w * position.y * (0.2 + a * 1.1);
          gl_Position = projectionMatrix * view;
          if (realSpray < 0.5 || age < 0.0 || age > ${PLUME.life.toFixed(3)}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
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
    uniforms: { time: clock, tint: { value: new THREE.Color('#9b9ba7') }, painted: painted,
      sprayTint: { value: new THREE.Color('#b9c6d6') }, realSpray, sprayLight, sprayLamps, sprayLampTint, sprayExhaust },
    vertexShader: puffVertex(real),
    fragmentShader: puffFragment(real),
  });
  const puffs = new THREE.Mesh(puffGeometry, puffMaterial); puffs.name = 'Tyre smoke in world space'; puffs.frustumCulled = false; puffs.renderOrder = 2; scene.add(puffs);
  if (real) puffs.layers.set(REAL_LATE_LAYER);
  /** A race world outlives a switch of picture: rebuild the puffs' program and layer when it changes. */
  const followPicture = () => {
    if (isRealPicture() === real) return;
    real = !real;
    puffMaterial.vertexShader = puffVertex(real); puffMaterial.fragmentShader = puffFragment(real); puffMaterial.needsUpdate = true;
    puffs.layers.set(real ? REAL_LATE_LAYER : 0);
    puffGeometry.instanceCount = real ? count : exhaustBase;
    if (!real) realSpray.value = 0;
  };
  let nextMark = 0, markCount = 0, nextPuff = 0, nextSpray = 0, nextExhaust = 0, nextPlume = 0, lastTime = -Infinity;
  const previous: (THREE.Vector3[] | undefined)[] = [];
  const lastEmission: number[] = [], lastSpray: number[] = [], lastExhaust: number[] = [];
  const right = new THREE.Vector3(), corners = Array.from({ length: 4 }, () => new THREE.Vector3());
  const reset = () => {
    markCount = nextMark = nextPuff = nextSpray = nextExhaust = nextPlume = 0; previous.length = lastEmission.length = lastSpray.length = lastExhaust.length = 0;
    births.fill(-100); particleBirths.fill(-100);
    uploadWritten(birth, 0, vertices);
    uploadWritten(puffGeometry.getAttribute('particleBirth') as THREE.InstancedBufferAttribute, 0, count);
    geometry.setDrawRange(0, 0);
    lastTime = -Infinity;
  };
  return {
    reset,
    /** Round 25 (carFxPaint): painted smoke (true), or the soft puffs as before; `spray` (carFxSpray) adds wet-road spray. */
    setPainted(on: boolean, spray = false) { followPicture(); painted.value = on ? 1 : 0; sprayOn = on && spray; },
    /**
     * Round 26 (the real picture): soft real spray on wet roads (`on`), its light (linear rgb on the mist) and the tail
     * lamps' red glow on it near the car. Call after setPainted, which it overrides for the spray.
     */
    setRealSpray(on: boolean, light: THREE.Color, tailGlow: number, dawn = 0, lampGain = 0) {
      realSpray.value = real && on ? 1 : 0;
      if (real && on) sprayOn = true;
      sprayLight.value.set(light.r, light.g, light.b, Math.max(0, tailGlow));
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
      puffMaterial.uniforms.tint!.value.set(wet ? '#8e9aaa' : '#9b9ba7');
      if (time === lastTime) return;
      lastTime = time;
      const firstMark = nextMark, firstPuff = nextPuff, firstSpray = nextSpray, firstExhaust = nextExhaust, firstPlume = nextPlume;
      const plume = real && realSpray.value > 0.5 && carsOptions.plume > 0;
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
          if (near && time - (lastSpray[index] ?? -Infinity) > interval) {
            const sin = Math.sin(car.heading), cos = Math.cos(car.heading), ahead = car.speed * 0.55;
            for (let wheel = 0; wheel < car.rearTyres.length; wheel++) {
              // Outward, away from the other rear tyre.
              const tyre = car.rearTyres[wheel]!, other = car.rearTyres[1 - wheel];
              const out = other ? Math.sign((tyre.x - other.x) * cos - (tyre.z - other.z) * sin) * 0.8 : 0;
              if (plume) {
                // Round 27 (cars.plume): the plume's own ring; its sprites drift less outward (one line back from the tyre).
                const slot = plumeBase + nextPlume;
                origins[slot * 3] = tyre.x; origins[slot * 3 + 1] = tyre.y + 0.1; origins[slot * 3 + 2] = tyre.z;
                motion[slot * 4] = sin * ahead + cos * out * 0.5; motion[slot * 4 + 1] = 0; motion[slot * 4 + 2] = cos * ahead - sin * out * 0.5;
                motion[slot * 4 + 3] = PLUME.seed - 1 - nextPlume * 2.39996;
                particleBirths[slot] = time; nextPlume = (nextPlume + 1) % plumeSlots; writtenPlume++;
                continue;
              }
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
        right.set(Math.cos(car.heading), 0, -Math.sin(car.heading)).multiplyScalar(0.077);
        car.rearTyres.forEach((tyre, wheel) => {
          const previousTyre = old?.[wheel];
          if (!wet && previousTyre && tyre.distanceToSquared(previousTyre) > 0.01 && tyre.distanceToSquared(previousTyre) < 36) {
            corners[0]!.copy(previousTyre).sub(right); corners[1]!.copy(previousTyre).add(right);
            corners[2]!.copy(tyre).add(right); corners[3]!.copy(tyre).sub(right);
            let offset = nextMark * 6;
            for (const corner of [0, 2, 1, 0, 3, 2]) {
              const point = corners[corner]!; positions[offset * 3] = point.x; positions[offset * 3 + 1] = point.y + 0.006;
              positions[offset * 3 + 2] = point.z; births[offset++] = time;
            }
            nextMark = (nextMark + 1) % capacity; markCount = Math.min(capacity, markCount + 1); writtenMarks++;
          }
          if (!reduced && !(sprayOn && wetRoad) && time - (lastEmission[index] ?? -Infinity) > 0.07) {
            origins.set([tyre.x, tyre.y + 0.11, tyre.z], nextPuff * 3);
            motion.set([-Math.sin(car.heading) * 0.4, 0.22, -Math.cos(car.heading) * 0.4, nextPuff * 2.39996], nextPuff * 4);
            particleBirths[nextPuff] = time; nextPuff = (nextPuff + 1) % smokeSlots; writtenPuffs++; emitted = true;
          }
        });
        if (emitted) lastEmission[index] = time;
        previous[index] = car.rearTyres.map(p => p.clone());
      });
      if (writtenMarks) {
        uploadWritten(position, firstMark * 6, writtenMarks * 6);
        uploadWritten(birth, firstMark * 6, writtenMarks * 6);
      }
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
      if (writtenPuffs || writtenSpray || writtenExhaust || writtenPlume) for (const name of ['origin', 'motion', 'particleBirth']) {
        const attribute = puffGeometry.getAttribute(name) as THREE.InstancedBufferAttribute;
        if (writtenPuffs) uploadWritten(attribute, firstPuff, writtenPuffs, 0, smokeSlots);
        if (writtenSpray) uploadWritten(attribute, firstSpray, writtenSpray, smokeSlots, spraySlots);
        if (writtenExhaust) uploadWritten(attribute, firstExhaust, writtenExhaust, exhaustBase, exhaustSlots);
        if (writtenPlume) uploadWritten(attribute, firstPlume, writtenPlume, plumeBase, plumeSlots);
      }
    },
    dispose() { scene.remove(marks, puffs); geometry.dispose(); material.dispose(); puffGeometry.dispose(); quad.dispose(); puffMaterial.dispose(); },
  };
}
