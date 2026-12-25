import * as THREE from 'three';
import { isRealPicture } from './graphics';
import { REAL_LATE_LAYER } from './real/late';
import { REAL_STATIC_CASTER_LAYER } from './real/shadows';
import { PAINTED_PUFF_GLSL } from './driving-effects';

/** Presentation of crashes from the local driving model: sparks where metal
 * meets metal or rail, smoke from damaged engines, flames on wrecks, and the
 * panels that break off, tumbling down the road as rigid boxes with their own
 * weight, edges and air drag, and the glass that sprays from lamps. Nothing here feeds back into
 * the simulation; replays regenerate the same events from the same controls.
 */
export interface CrashCarView {
  readonly visible: boolean;
  /** The car's world transform (its group). */
  readonly object: THREE.Object3D;
  /** World velocity (m/s), for smoke drift. */
  readonly velocity: THREE.Vector3;
  /** Damage points; 100 is a wreck. */
  readonly damage: number;
  readonly wreck: boolean;
}
interface Debris {
  object: THREE.Object3D; velocity: THREE.Vector3; spin: THREE.Vector3;
  born: number; resting: boolean; size: number;
  /** Road height under it: where it came off, or as `ground` last reported. */
  floor: number;
  ground: DebrisGround | undefined;
  /** Box centre and half-extents in the object's own frame, and 1 / moment of inertia for a unit mass about each axis. */
  centre: THREE.Vector3; half: THREE.Vector3; inverse: THREE.Vector3;
  /** Air drag face-on (1/m), the thinnest and longest axes, and time spent nearly still. */
  drag: number; thin: 0 | 1 | 2; long: 0 | 1 | 2; still: number;
}
/** Keeps a thrown piece on the course: may turn it back at a rail, and returns the road height under it. */
export type DebrisGround = (position: THREE.Vector3, velocity: THREE.Vector3) => number;

const SPARKS = 220, SMOKE = 160, FIRE = 48, MAX_DEBRIS = 48, SHARDS = 240;
/** Broken glass and lens plastic lies on the road this long. */
const SHARD_LIFE = 7;
/** A detached panel lies on the road this long, then is cleared away. */
const DEBRIS_LIFE = 30;

function quadGeometry(count: number, attributes: Record<string, number>): THREE.InstancedBufferGeometry {
  const geometry = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
  geometry.index = quad.index; geometry.setAttribute('position', quad.attributes.position!); geometry.setAttribute('uv', quad.attributes.uv!);
  for (const [name, size] of Object.entries(attributes)) {
    const array = new Float32Array(count * size);
    if (name === 'born') array.fill(-100);
    geometry.setAttribute(name, new THREE.InstancedBufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage));
  }
  geometry.instanceCount = count;
  return geometry;
}

/** The box round a thrown object, in its own frame. A patch that draws part of a shared sheet does not count. */
function boxOf(object: THREE.Object3D, size: number): { centre: THREE.Vector3; half: THREE.Vector3 } {
  const bounds = new THREE.Box3(), one = new THREE.Box3(), inverse = new THREE.Matrix4(), place = new THREE.Matrix4();
  object.updateMatrixWorld(true); inverse.copy(object.matrixWorld).invert();
  object.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    const geometry = part.geometry as THREE.BufferGeometry, position = geometry.getAttribute('position');
    if (!position || geometry.drawRange.start > 0 || !geometry.index && geometry.drawRange.count < position.count) return;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    bounds.union(one.copy(geometry.boundingBox!).applyMatrix4(place.multiplyMatrices(inverse, part.matrixWorld)));
  });
  const centre = new THREE.Vector3(), half = new THREE.Vector3(size * 0.6, size * 0.1, size * 0.6);
  if (!bounds.isEmpty()) { bounds.getCenter(centre); bounds.getSize(half).multiplyScalar(0.5); }
  half.max(new THREE.Vector3(0.02, 0.02, 0.02));
  return { centre, half };
}

export function createCrashEffects(scene: THREE.Scene) {
  const clock = { value: 0 };
  // Round 25 (cars, carFxPaint): tapered sparks with a hot head, painted engine smoke (0: as before).
  const painted = { value: 0 };
  // Sparks: bright streaks thrown along the scrape, falling under gravity.
  const sparkGeometry = quadGeometry(SPARKS, { origin: 3, velocity: 3, born: 1 });
  const sparkMaterial = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { time: clock, painted },
    vertexShader: /* glsl */ `
      attribute vec3 origin; attribute vec3 velocity; attribute float born;
      uniform float time; uniform float painted; varying float age; varying vec2 vUv;
      void main() {
        age = time - born; vUv = uv;
        vec3 world = origin + velocity * age + vec3(0.0, -4.9 * age * age, 0.0);
        world.y = max(world.y, origin.y - 0.6);
        vec4 head = viewMatrix * vec4(world, 1.0);
        vec4 tail = viewMatrix * vec4(world - (velocity + vec3(0.0, -9.8 * age, 0.0)) * 0.06, 1.0);
        vec2 along = head.xy - tail.xy; float len = max(length(along), 1e-4); vec2 dir = along / len; vec2 side = vec2(-dir.y, dir.x);
        vec4 view = mix(tail, head, position.y + 0.5);
        // Round 25: a spark tapers from its head to a thread, and its head never shrinks below a few centimetres
        // (about an art cell at chase distance), so it stays a point of light as its tail falls under a cell.
        if (painted > 0.5) {
          if (len < 0.05) view.xy = mix(head.xy - dir * 0.05, head.xy, position.y + 0.5);
          view.xy += side * position.x * 0.09 * mix(0.25, 1.0, position.y + 0.5);
        } else view.xy += side * position.x * 0.11;
        gl_Position = projectionMatrix * view;
        if (age < 0.0 || age > 0.55) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float painted;
      varying float age; varying vec2 vUv;
      void main() {
        float fade = 1.0 - smoothstep(0.15, 0.55, age);
        vec3 hot = mix(vec3(1.0, 0.93, 0.62), vec3(1.0, 0.42, 0.12), smoothstep(0.0, 0.4, age));
        if (painted > 0.5) {
          // Round 25: a cream head, an orange body and a red thread, in three steps along the streak.
          float along = vUv.y;
          if (abs(vUv.x - 0.5) * 2.0 > mix(0.35, 1.0, along)) discard;
          vec3 tone = along > 0.72 ? vec3(1.0, 0.95, 0.72) : along > 0.34 ? vec3(1.0, 0.55, 0.16) : vec3(0.85, 0.2, 0.06);
          float heat = along > 0.72 ? 3.2 : along > 0.34 ? 2.2 : 1.2;
          gl_FragColor = vec4(tone * heat * fade, fade);
          return;
        }
        gl_FragColor = vec4(hot * 3.0 * fade, fade);
      }`,
  });
  const sparks = new THREE.Mesh(sparkGeometry, sparkMaterial); sparks.name = 'Crash sparks'; sparks.frustumCulled = false; sparks.renderOrder = 3;
  // Smoke: grey from a hurt engine, black from a wreck.
  const smokeGeometry = quadGeometry(SMOKE, { origin: 3, velocity: 3, born: 1, shade: 2 });
  const smokeMaterial = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: clock, painted },
    vertexShader: /* glsl */ `
      attribute vec3 origin; attribute vec3 velocity; attribute float born; attribute vec2 shade;
      uniform float time; varying float age; varying vec2 vUv; varying vec2 vShade; varying float vSeed;
      void main() {
        age = time - born; vUv = uv; vShade = shade; vSeed = fract(born * 7.31 + origin.x * 3.7) * 6.28318;
        vec3 world = origin + velocity * age + vec3(0.0, 0.9 * age, 0.0);
        vec4 view = viewMatrix * vec4(world, 1.0);
        view.xy += position.xy * (0.35 + age * (0.6 + shade.y * 0.5));
        gl_Position = projectionMatrix * view;
        if (age < 0.0 || age > 2.4) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float painted;
      varying float age; varying vec2 vUv; varying vec2 vShade; varying float vSeed;
      ${PAINTED_PUFF_GLSL}
      void main() {
        vec2 p = vUv * 2.0 - 1.0; float shape = max(0.0, 1.0 - dot(p, p));
        if (painted > 0.5) {
          // Round 25: billows in three hard-cut tones that break up as they rise.
          float tone;
          if (paintedPuff(p, vSeed, clamp(age / 2.4, 0.0, 1.0), tone) < 0.5) discard;
          gl_FragColor = vec4(vec3(vShade.x) * tone, smoothstep(0.0, 0.15, age) * (1.0 - smoothstep(1.2, 2.4, age)) * (0.45 + vShade.y * 0.4));
          #include <colorspace_fragment>
          return;
        }
        float opacity = shape * smoothstep(0.0, 0.15, age) * (1.0 - smoothstep(0.8, 2.4, age)) * (0.25 + vShade.y * 0.4);
        if (opacity < 0.004) discard;
        gl_FragColor = vec4(vec3(vShade.x), opacity);
        #include <colorspace_fragment>
      }`,
  });
  const smoke = new THREE.Mesh(smokeGeometry, smokeMaterial); smoke.name = 'Engine smoke'; smoke.frustumCulled = false; smoke.renderOrder = 2;
  // Flames licking out of a wreck's engine bay.
  const fireGeometry = quadGeometry(FIRE, { origin: 3, velocity: 3, born: 1 });
  const fireMaterial = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { time: clock },
    vertexShader: /* glsl */ `
      attribute vec3 origin; attribute vec3 velocity; attribute float born;
      uniform float time; varying float age; varying vec2 vUv;
      void main() {
        age = time - born; vUv = uv;
        vec3 world = origin + velocity * age + vec3(0.0, 1.6 * age, 0.0);
        vec4 view = viewMatrix * vec4(world, 1.0);
        view.xy += position.xy * vec2(0.32, 0.5) * (1.0 - age * 1.2);
        gl_Position = projectionMatrix * view;
        if (age < 0.0 || age > 0.6) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float age; varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0; float shape = max(0.0, 1.0 - dot(p * vec2(1.0, 0.7), p * vec2(1.0, 0.7)));
        float heat = 1.0 - smoothstep(0.0, 0.6, age);
        vec3 colour = mix(vec3(1.0, 0.25, 0.05), vec3(1.0, 0.85, 0.4), heat * shape);
        gl_FragColor = vec4(colour * 2.2 * shape * heat, shape * heat);
      }`,
  });
  const fire = new THREE.Mesh(fireGeometry, fireMaterial); fire.name = 'Wreck fire'; fire.frustumCulled = false; fire.renderOrder = 3;
  // Lamp glass and lens plastic: small chips that fall, skip once and lie glinting on the road.
  const shardGeometry = quadGeometry(SHARDS, { origin: 3, velocity: 3, born: 1, chip: 3 });
  const shardMaterial = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: clock },
    vertexShader: /* glsl */ `
      attribute vec3 origin; attribute vec3 velocity; attribute float born; attribute vec3 chip;
      uniform float time; varying float age; varying vec2 vUv; varying vec2 vChip;
      void main() {
        age = time - born; vUv = uv; vChip = chip.xy;
        // chip.z is the moment it lands; it then slides a little way.
        float air = min(age, chip.z), slide = (1.0 - exp(-5.0 * max(0.0, age - chip.z))) * 0.12;
        vec3 world = origin + velocity * air + vec3(velocity.x * slide, -4.905 * air * air, velocity.z * slide);
        vec4 view = viewMatrix * vec4(world, 1.0);
        float turn = chip.y * 40.0 + air * 19.0;
        vec2 corner = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (position.xy * vec2(1.0, 0.6));
        view.xy += corner * (0.025 + 0.035 * fract(chip.y * 7.0)) * (1.0 - smoothstep(${(SHARD_LIFE - 1).toFixed(1)}, ${SHARD_LIFE.toFixed(1)}, age));
        gl_Position = projectionMatrix * view;
        if (age < 0.0 || age > ${SHARD_LIFE.toFixed(1)}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float age; varying vec2 vUv; varying vec2 vChip;
      void main() {
        // A chip is a triangle, lit now and then as it turns.
        if (vUv.y > 1.0 - abs(vUv.x - 0.5) * 2.0) discard;
        float glint = pow(max(0.0, sin(vChip.y * 40.0 + min(age, 1.2) * 23.0)), 12.0);
        vec3 tone = vChip.x < 0.5 ? vec3(0.34, 0.38, 0.4) : vChip.x < 1.5 ? vec3(0.42, 0.2, 0.05) : vec3(0.36, 0.04, 0.03);
        gl_FragColor = vec4(tone * (0.45 + 1.6 * glint), 0.8);
        #include <colorspace_fragment>
      }`,
  });
  const shards = new THREE.Mesh(shardGeometry, shardMaterial); shards.name = 'Crash glass'; shards.frustumCulled = false; shards.renderOrder = 2;
  scene.add(sparks, smoke, fire, shards);
  // Round 26 (the real picture): sparks, smoke and fire are real light and air, drawn on the pipeline's late layer
  // (after the pixel cars, depth-tested against them) as HDR radiance; debris stays in the world.
  // A race world outlives a switch of picture: update() moves them between the layers when it changes.
  let real = isRealPicture();
  if (real) for (const mesh of [sparks, smoke, fire, shards]) mesh.layers.set(REAL_LATE_LAYER);
  const followPicture = () => {
    if (isRealPicture() === real) return;
    real = !real;
    for (const mesh of [sparks, smoke, fire, shards]) mesh.layers.set(real ? REAL_LATE_LAYER : 0);
  };

  let nextSpark = 0, nextSmoke = 0, nextFire = 0, nextShard = 0, lastTime = -Infinity, seed = 1;
  /** Spawn counts since load, for tests and diagnosis. */
  const stats = { sparks: 0, smoke: 0, fire: 0, debris: 0, shards: 0 };
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const lastSmoke: number[] = [], lastFire: number[] = [];
  const debris: Debris[] = [];
  const engine = new THREE.Vector3(), axis = new THREE.Vector3(), turn = new THREE.Quaternion();
  const write = (geometry: THREE.InstancedBufferGeometry, name: string, index: number, ...values: number[]) => {
    const attribute = geometry.attributes[name] as THREE.InstancedBufferAttribute;
    (attribute.array as Float32Array).set(values, index * attribute.itemSize); attribute.needsUpdate = true;
  };
  // Panel geometry and materials belong to the car template and its car; only the placement is ours.
  // A dented panel carries its own copies, which it releases.
  const removeDebris = (piece: Debris) => { scene.remove(piece.object); piece.object.userData.release?.(); };

  const mass = new THREE.Vector3(), arm = new THREE.Vector3(), slip = new THREE.Vector3(), push = new THREE.Vector3(), twist = new THREE.Vector3();
  const local = new THREE.Vector3(), back = new THREE.Quaternion(), intoCar = new THREE.Matrix4();
  /** Change of spin from an impulse of `push` (per unit mass) at `arm`, written to `twist`. */
  const spinFrom = (piece: Debris) => twist.crossVectors(arm, push).applyQuaternion(back).multiply(piece.inverse).applyQuaternion(piece.object.quaternion);
  /** How much a push along `push` at `arm` moves that corner. */
  const mobility = (piece: Debris) => { spinFrom(piece); return 1 + local.crossVectors(twist, arm).dot(push); };

  /** One short step of a rigid box over the road: free flight with air drag, then an impulse at every corner that is
   * under the surface and still going down, with friction along the road. */
  function tumble(piece: Debris, dt: number): void {
    const { object, velocity, spin, half } = piece;
    mass.copy(piece.centre).applyQuaternion(object.quaternion).add(object.position);
    // A sheet of steel stops quickly broadside and slips through edge-on.
    const speed = velocity.length();
    if (speed > 0.1) {
      axis.set(Number(piece.thin === 0), Number(piece.thin === 1), Number(piece.thin === 2)).applyQuaternion(object.quaternion);
      const facing = Math.abs(axis.dot(velocity)) / speed;
      velocity.multiplyScalar(1 / (1 + piece.drag * (0.15 + 0.85 * facing) * speed * dt));
    }
    velocity.y -= 9.81 * dt;
    mass.addScaledVector(velocity, dt);
    const rate = spin.length();
    if (rate > 1e-4) object.quaternion.premultiply(turn.setFromAxisAngle(axis.copy(spin).divideScalar(rate), rate * dt)).normalize();
    back.copy(object.quaternion).invert();
    let deepest = 0;
    // Sixteen points: the box's edges part-way along its longest side, and its ends drawn in, so that a bumper lies
    // down instead of balancing on end.
    for (let corner = 0; corner < 16; corner++) {
      const tip = corner >= 8, across = tip ? 0.3 : 1;
      arm.set(corner & 1 ? half.x : -half.x, corner & 2 ? half.y : -half.y, corner & 4 ? half.z : -half.z)
        .multiply(local.set(piece.long === 0 ? tip ? 1 : 0.6 : across, piece.long === 1 ? tip ? 1 : 0.6 : across, piece.long === 2 ? tip ? 1 : 0.6 : across))
        .applyQuaternion(object.quaternion);
      const depth = piece.floor - (mass.y + arm.y);
      if (depth <= 0) continue;
      deepest = Math.max(deepest, depth);
      slip.crossVectors(spin, arm).add(velocity);
      if (slip.y >= 0) continue;
      const falling = -slip.y;
      push.set(0, 1, 0);
      const load = (falling > 1 ? 1.28 : 1) * falling / mobility(piece);
      push.set(0, load, 0); velocity.y += load; spin.add(spinFrom(piece));
      slip.crossVectors(spin, arm).add(velocity).setY(0);
      const sliding = slip.length();
      if (sliding < 1e-4) continue;
      push.copy(slip).divideScalar(-sliding);
      const grip = Math.min(0.55 * load, sliding / mobility(piece));
      push.multiplyScalar(grip); velocity.add(push); spin.add(spinFrom(piece));
    }
    if (deepest > 0) { mass.y += deepest * 0.8; spin.multiplyScalar(1 - Math.min(1, 1.5 * dt)); }
    if (spin.lengthSq() > 900) spin.setLength(30);
    object.position.copy(mass).sub(local.copy(piece.centre).applyQuaternion(object.quaternion));
    piece.still = deepest > 0 && velocity.lengthSq() < 0.05 && spin.lengthSq() < 0.15 ? piece.still + dt : 0;
  }
  /** A car that drives into a piece on the road knocks it along. */
  function kick(piece: Debris, car: CrashCarView): void {
    local.copy(piece.object.position).applyMatrix4(intoCar.copy(car.object.matrixWorld).invert());
    const reach = Math.min(0.5, piece.size * 0.5);
    if (Math.abs(local.x) > 0.85 + reach || Math.abs(local.z) > 2 + reach || local.y > 0.9 || local.y < -0.5) return;
    slip.subVectors(piece.velocity, car.velocity).setY(0);
    const closing = slip.length();
    if (closing < 3) return;
    piece.resting = false; piece.still = 0;
    piece.velocity.addScaledVector(slip, -1.15); piece.velocity.y = Math.max(piece.velocity.y, Math.min(5, 0.5 + closing * 0.12 * random()));
    axis.set(-1, 0, 0).applyQuaternion(car.object.quaternion);
    piece.velocity.addScaledVector(axis, -Math.sign(local.x) * closing * 0.15);
    piece.spin.set(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(Math.min(18, closing));
  }

  return {
    stats,
    /** Round 25 (carFxPaint): tapered sparks and painted engine smoke (true), or as before. */
    setPainted(on: boolean) { painted.value = on ? 1 : 0; },
    reset() {
      for (const piece of debris) removeDebris(piece);
      debris.length = 0; lastSmoke.length = lastFire.length = 0; lastTime = -Infinity;
      for (const geometry of [sparkGeometry, smokeGeometry, fireGeometry, shardGeometry]) {
        const born = geometry.attributes.born as THREE.InstancedBufferAttribute; (born.array as Float32Array).fill(-100); born.needsUpdate = true;
      }
    },
    /** A shower of sparks at a contact point; strength is the delta-v (m/s). */
    sparks(at: THREE.Vector3, along: THREE.Vector3, strength: number, time: number, reduced: boolean) {
      if (reduced) return;
      const count = Math.min(26, 3 + Math.round(strength * 1.6));
      stats.sparks += count;
      for (let i = 0; i < count; i++) {
        const spread = 2 + strength * 0.35;
        write(sparkGeometry, 'origin', nextSpark, at.x, at.y, at.z);
        write(sparkGeometry, 'velocity', nextSpark, along.x * (0.4 + random() * 0.5) + (random() - 0.5) * spread,
          1 + random() * (2 + strength * 0.2), along.z * (0.4 + random() * 0.5) + (random() - 0.5) * spread);
        write(sparkGeometry, 'born', nextSpark, time - random() * 0.03);
        nextSpark = (nextSpark + 1) % SPARKS;
      }
    },
    /** Chips of glass (0), amber (1) or red (2) lens from a broken lamp, window or mirror, falling to the road at `floor`. */
    glass(at: THREE.Vector3, along: THREE.Vector3, count: number, kind: 0 | 1 | 2, time: number, floor: number, reduced: boolean) {
      if (reduced) return;
      stats.shards += count;
      for (let i = 0; i < count; i++) {
        const rise = random() * 2.6, drop = Math.max(0.02, at.y - floor);
        write(shardGeometry, 'origin', nextShard, at.x + (random() - 0.5) * 0.3, floor + drop, at.z + (random() - 0.5) * 0.3);
        write(shardGeometry, 'velocity', nextShard, along.x * (0.35 + random() * 0.5) + (random() - 0.5) * 3.4, rise, along.z * (0.35 + random() * 0.5) + (random() - 0.5) * 3.4);
        write(shardGeometry, 'born', nextShard, time);
        write(shardGeometry, 'chip', nextShard, kind, random(), (rise + Math.sqrt(rise * rise + 2 * 9.81 * (drop - 0.015))) / 9.81);
        nextShard = (nextShard + 1) % SHARDS;
      }
    },
    /** A broken-off panel, already placed in world space, thrown with the given velocity and spin. `ground` follows the
     * road under it; without one it stays at `floor`. */
    debris(object: THREE.Object3D, velocity: THREE.Vector3, spin: THREE.Vector3, time: number, size: number, floor: number, ground?: DebrisGround) {
      // A struck prop is cloned from the roadside. Its children inherit
      // the static shadow layer. Remove that bit before the first draw
      // and keep later scene walks from caching the tumbling copy again.
      object.traverse(part => part.layers.disable(REAL_STATIC_CASTER_LAYER));
      object.userData.realMoving = true;
      object.matrixAutoUpdate = true;
      scene.add(object); stats.debris++;
      const { centre, half } = boxOf(object, size), { x, y, z } = half;
      const thin = x <= y && x <= z ? 0 : y <= z ? 1 : 2, long = x >= y && x >= z ? 0 : y >= z ? 1 : 2;
      debris.push({ object, velocity: velocity.clone(), spin: spin.clone(), born: time, resting: false, size, floor, ground, centre, half,
        inverse: new THREE.Vector3(3 / (y * y + z * z), 3 / (x * x + z * z), 3 / (x * x + y * y)), thin, long, still: 0,
        drag: Math.max(0.008, Math.min(0.09, 0.009 / (half.getComponent(thin) * 2 + 0.04))) });
      while (debris.length > MAX_DEBRIS) removeDebris(debris.shift()!);
    },
    update(cars: readonly CrashCarView[], time: number, reduced: boolean, near: THREE.Vector3) {
      followPicture();
      if (!Number.isFinite(time)) return;
      if (time < lastTime || time - lastTime > 2) { lastSmoke.length = lastFire.length = 0; }
      const dt = Math.min(0.05, Math.max(0, time - lastTime));
      lastTime = time; clock.value = time;
      smoke.visible = fire.visible = sparks.visible = shards.visible = !reduced;
      cars.forEach((car, index) => {
        if (!car.visible || reduced) return;
        const hurt = Math.min(1, Math.max(0, (car.damage - 35) / 55));
        if (car.wreck || hurt > 0) {
          const interval = car.wreck ? 0.05 : 0.22 - hurt * 0.14;
          if (time - (lastSmoke[index] ?? -Infinity) > interval) {
            lastSmoke[index] = time;
            engine.set((random() - 0.5) * 0.5, 0.95, 1.25 + random() * 0.3).applyMatrix4(car.object.matrixWorld);
            write(smokeGeometry, 'origin', nextSmoke, engine.x, engine.y, engine.z);
            write(smokeGeometry, 'velocity', nextSmoke, car.velocity.x * 0.15 + (random() - 0.5) * 0.4, 0.2 + random() * 0.3, car.velocity.z * 0.15 + (random() - 0.5) * 0.4);
            write(smokeGeometry, 'born', nextSmoke, time);
            // Lit grey: black smoke would vanish against the night streets.
            write(smokeGeometry, 'shade', nextSmoke, car.wreck ? 0.2 : 0.5 - hurt * 0.22, car.wreck ? 1 : 0.4 + hurt * 0.6);
            nextSmoke = (nextSmoke + 1) % SMOKE; stats.smoke++;
          }
        }
        if (car.wreck && time - (lastFire[index] ?? -Infinity) > 0.045) {
          lastFire[index] = time;
          engine.set((random() - 0.5) * 0.6, 0.75, 1.3 + random() * 0.4).applyMatrix4(car.object.matrixWorld);
          write(fireGeometry, 'origin', nextFire, engine.x, engine.y, engine.z);
          write(fireGeometry, 'velocity', nextFire, (random() - 0.5) * 0.3, 0.3, (random() - 0.5) * 0.3);
          write(fireGeometry, 'born', nextFire, time);
          nextFire = (nextFire + 1) % FIRE; stats.fire++;
        }
      });
      // Panels: rigid boxes in short steps, until they lie still.
      for (let i = debris.length - 1; i >= 0; i--) {
        const piece = debris[i]!, object = piece.object;
        if (time - piece.born > DEBRIS_LIFE || object.position.distanceToSquared(near) > 500 * 500) { removeDebris(piece); debris.splice(i, 1); continue; }
        if (dt === 0) continue;
        // It leaves from inside its own car; give it time to get clear.
        if (time - piece.born > 0.5) for (const car of cars) if (car.visible) kick(piece, car);
        if (piece.resting) continue;
        if (piece.ground) piece.floor = piece.ground(object.position, piece.velocity);
        const steps = Math.ceil(dt * 120);
        for (let k = 0; k < steps; k++) tumble(piece, dt / steps);
        if (piece.still > 0.2) piece.resting = true;
      }
    },
    dispose() {
      this.reset(); scene.remove(sparks, smoke, fire, shards);
      for (const geometry of [sparkGeometry, smokeGeometry, fireGeometry, shardGeometry]) geometry.dispose();
      for (const material of [sparkMaterial, smokeMaterial, fireMaterial, shardMaterial]) material.dispose();
    },
  };
}
export type CrashEffects = ReturnType<typeof createCrashEffects>;
