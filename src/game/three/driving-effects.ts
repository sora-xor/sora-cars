import * as THREE from 'three';

export interface DrivingEffectCar {
  rearTyres: readonly THREE.Vector3[];
  heading: number;
  speed: number;
  slip: number;
  braking: boolean;
  visible: boolean;
}

/** Retain the written ring interval until Three uploads it. A wrap can touch both ends of the buffer. */
function uploadWritten(attribute: THREE.BufferAttribute, first: number, written: number): void {
  const wraps = first + written > attribute.count;
  const start = wraps ? 0 : first * attribute.itemSize, end = wraps ? attribute.array.length : (first + written) * attribute.itemSize;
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
/** Round 25 (cars): spray life (s), and the road wetness where tyres start (and fully) throw it at speed. */
export const SPRAY = { life: 0.45, wet: [0.6, 0.95] as const, speed: [14, 30] as const, interval: 0.045 } as const;
/** Seconds between spray puffs behind one car (Infinity: none) for the road's wetness and the car's speed. */
export function sprayInterval(wetness: number, speed: number): number {
  const step = (x: number, [a, b]: readonly [number, number]) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  const amount = step(wetness, SPRAY.wet) * step(speed, SPRAY.speed);
  return amount > 0.02 ? SPRAY.interval / amount : Infinity;
}

/** World-space tyre evidence. These meshes only observe the native driving state. */
export function createDrivingEffects(scene: THREE.Scene) {
  const capacity = 2400, vertices = capacity * 6;
  const positions = new Float32Array(vertices * 3), births = new Float32Array(vertices).fill(-100);
  const geometry = new THREE.BufferGeometry();
  // Round 25 (carFxPaint): painted puffs, spray from wet roads (0: the soft puffs as before).
  const painted = { value: 0 };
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

  const count = 160;
  const puffGeometry = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  puffGeometry.index = quad.index; puffGeometry.setAttribute('position', quad.attributes.position!); puffGeometry.setAttribute('uv', quad.attributes.uv!);
  const origins = new Float32Array(count * 3), motion = new Float32Array(count * 4), particleBirths = new Float32Array(count).fill(-100);
  puffGeometry.setAttribute('origin', new THREE.InstancedBufferAttribute(origins, 3).setUsage(THREE.DynamicDrawUsage));
  puffGeometry.setAttribute('motion', new THREE.InstancedBufferAttribute(motion, 4).setUsage(THREE.DynamicDrawUsage));
  puffGeometry.setAttribute('particleBirth', new THREE.InstancedBufferAttribute(particleBirths, 1).setUsage(THREE.DynamicDrawUsage));
  puffGeometry.instanceCount = count;
  const puffMaterial = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { time: clock, tint: { value: new THREE.Color('#9b9ba7') }, painted: painted,
      sprayTint: { value: new THREE.Color('#b9c6d6') } },
    vertexShader: /* glsl */ `
      attribute vec3 origin;
      attribute vec4 motion;
      attribute float particleBirth;
      uniform float time;
      uniform float painted;
      varying vec2 vUv;
      varying float age;
      varying float seed;
      void main() {
        age = time - particleBirth; seed = motion.w;
        vUv = uv;
        vec3 world = origin + motion.xyz * max(age, 0.0);
        if (painted > 0.5 && seed < 0.0) {
          // Round 25: spray (a negative seed) is thrown low and falls back, a wide flat fan.
          world.y += max(age, 0.0) * 1.1 - age * age * 2.6;
          vec4 view = viewMatrix * vec4(world, 1.0);
          view.xy += position.xy * vec2(0.3 + max(age, 0.0) * 2.4, 0.14 + max(age, 0.0) * 0.7);
          gl_Position = projectionMatrix * view;
          if(age < 0.0 || age > ${SPRAY.life}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        world.y += age * age * 0.18;
        vec4 view = viewMatrix * vec4(world, 1.0);
        view.xy += position.xy * (0.2 + max(age, 0.0) * 0.95);
        gl_Position = projectionMatrix * view;
        if(age < 0.0 || age > 1.45) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 tint;
      uniform vec3 sprayTint;
      uniform float painted;
      varying vec2 vUv;
      varying float age;
      varying float seed;
      ${PAINTED_PUFF_GLSL}
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        if (painted > 0.5) {
          // Round 25: painted puffs (dry smoke) and spray, in hard-cut stepped tones.
          bool spray = seed < 0.0;
          float tone, age01 = clamp(age / (spray ? ${SPRAY.life} : 1.45), 0.0, 1.0);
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
    `,
  });
  const puffs = new THREE.Mesh(puffGeometry, puffMaterial); puffs.name = 'Tyre smoke in world space'; puffs.frustumCulled = false; puffs.renderOrder = 2; scene.add(puffs);
  let nextMark = 0, markCount = 0, nextPuff = 0, lastTime = -Infinity;
  const previous: (THREE.Vector3[] | undefined)[] = [];
  const lastEmission: number[] = [], lastSpray: number[] = [];
  const right = new THREE.Vector3(), corners = Array.from({ length: 4 }, () => new THREE.Vector3());
  const reset = () => {
    markCount = nextMark = nextPuff = 0; previous.length = lastEmission.length = lastSpray.length = 0;
    births.fill(-100); particleBirths.fill(-100);
    uploadWritten(birth, 0, vertices);
    uploadWritten(puffGeometry.getAttribute('particleBirth') as THREE.InstancedBufferAttribute, 0, count);
    geometry.setDrawRange(0, 0);
    lastTime = -Infinity;
  };
  return {
    reset,
    /** Round 25 (carFxPaint): painted smoke and wet-road spray (true), or the soft puffs as before. */
    setPainted(on: boolean) { painted.value = on ? 1 : 0; },
    get painted() { return painted.value > 0.5; },
    /** `wetness` (0-1, the road's; defaults to the rain flag) feeds the spray. */
    update(cars: readonly DrivingEffectCar[], time: number, wet: boolean, reduced: boolean, wetness = wet ? 1 : 0) {
      if (!Number.isFinite(time)) return;
      if (time < lastTime || time - lastTime > 2) reset();
      clock.value = time;
      puffs.visible = !reduced;
      puffMaterial.uniforms.tint!.value.set(wet ? '#8e9aaa' : '#9b9ba7');
      if (time === lastTime) return;
      lastTime = time;
      const firstMark = nextMark, firstPuff = nextPuff;
      const wetRoad = wet || wetness >= SPRAY.wet[0];
      let writtenMarks = 0, writtenPuffs = 0;
      cars.forEach((car, index) => {
        let emitted = false;
        const sliding = car.visible && car.speed > 12 && (Math.abs(car.slip) > 0.09 || car.braking && car.speed > 24);
        // Round 25: a tyre on a wet road throws spray at speed, more the wetter and faster; a sliding one, always.
        if (painted.value > 0.5 && car.visible && !reduced) {
          const interval = Math.min(sprayInterval(wetness, car.speed), wetRoad && sliding ? SPRAY.interval * 2 : Infinity);
          if (time - (lastSpray[index] ?? -Infinity) > interval) {
            const sin = Math.sin(car.heading), cos = Math.cos(car.heading), ahead = car.speed * 0.55;
            for (const [wheel, tyre] of car.rearTyres.entries()) {
              // Outward, away from the other rear tyre.
              const other = car.rearTyres[1 - wheel];
              const out = other ? Math.sign((tyre.x - other.x) * cos - (tyre.z - other.z) * sin) * 0.8 : 0;
              origins.set([tyre.x, tyre.y + 0.08, tyre.z], nextPuff * 3);
              motion.set([sin * ahead + cos * out, 0, cos * ahead - sin * out, -1 - nextPuff * 2.39996], nextPuff * 4);
              particleBirths[nextPuff] = time; nextPuff = (nextPuff + 1) % count; writtenPuffs++;
            }
            lastSpray[index] = time;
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
          if (!reduced && !(painted.value > 0.5 && wetRoad) && time - (lastEmission[index] ?? -Infinity) > 0.07) {
            origins.set([tyre.x, tyre.y + 0.11, tyre.z], nextPuff * 3);
            motion.set([-Math.sin(car.heading) * 0.4, 0.22, -Math.cos(car.heading) * 0.4, nextPuff * 2.39996], nextPuff * 4);
            particleBirths[nextPuff] = time; nextPuff = (nextPuff + 1) % count; writtenPuffs++; emitted = true;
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
      if (writtenPuffs) for (const name of ['origin', 'motion', 'particleBirth']) {
        uploadWritten(puffGeometry.getAttribute(name) as THREE.InstancedBufferAttribute, firstPuff, writtenPuffs);
      }
    },
    dispose() { scene.remove(marks, puffs); geometry.dispose(); material.dispose(); puffGeometry.dispose(); quad.dispose(); puffMaterial.dispose(); },
  };
}
