import * as THREE from 'three';
import type { DrivingEffectCar } from '../driving-effects';
import { lateSurface, REAL_LATE_LAYER } from './late';
import { MIST_LATTICE_GLSL } from './light-fog';
import { RAIN_SURFACE_GLSL, realGroundUniforms } from './road-glsl';
import { wetLightUniforms, WET_LIGHT_GLSL } from './wet-lights';

const { clamp, smoothstep } = THREE.MathUtils;
const WHEELS = 8 * 4, RANGE = 18;

/** The continuous water at the tread and the discrete packets it sheds
 * must see the same lateral load and outlet velocity at release. */
export function tyrePressure(front: boolean, outside: number, brake: number, hard: number) {
  return 1 + (front ? .31 : -.11) * brake + outside * (.37 + .20 * brake)
    + hard * ((front ? .14 : -.06) + .22 * Math.max(0, outside));
}

export function tyreOutflow(front: boolean, side: number, outside: number, pressure: number, speed: number,
  steer: number, brake: number, hard: number) {
  const jet = hard * (.54 + .46 * outside) * (front ? .037 : .049);
  return (front ? 1.74 : .8) * side * clamp(speed * .049, .6, 1.95) * (1 + (pressure - 1) * brake)
    + side * speed * jet - (front ? .45 * speed * Math.sin(steer) : 0);
}

// The heavier, overlapping streams give the sheet its depth. A second
// population resolves smaller drops as they separate from the surface.
const STREAMS = 128, BEADS = 224;
// Three intervals cover the whole flight even on a sample boundary.
// Front streams separate sooner, so resolve their steering more often.
const REAR_HZ = 20, FRONT_HZ = 30;

/** Keep launch conditions at fixed times. Interpolating by release time
 * leaves water that's already in the air on its original trajectory. */
class LaunchHistory {
  readonly contacts = new Float32Array(16);
  readonly outlets = new Float32Array(16);
  private readonly previous = new THREE.Vector4();
  private readonly velocity = new THREE.Vector4();
  private time = -Infinity;
  private frame = -Infinity;

  sample(contact: THREE.Vector4, outlet: THREE.Vector4, time: number, frame: number, hz: number, continuous: boolean) {
    const tick = Math.floor(time * hz);
    if (!continuous || this.frame !== frame - 1 || time <= this.time) {
      // A cut has no earlier wheel pose. Start on this road's tangent,
      // without drawing any chords back to the previous camera or car.
      const rise = Math.hypot(outlet.x, outlet.y) * outlet.z;
      for (let i = 0; i < 4; i++) {
        const age = time - (tick - i) / hz;
        this.previous.set(contact.x - age * outlet.x, contact.y - age * rise,
          contact.z - age * outlet.y, contact.w).toArray(this.contacts, i * 4);
        outlet.toArray(this.outlets, i * 4);
      }
    } else {
      const count = Math.min(4, tick - Math.floor(this.time * hz));
      if (count > 0) {
        this.contacts.copyWithin(count * 4, 0);
        this.outlets.copyWithin(count * 4, 0);
        // Fill every crossed time, even on frames longer than one tick.
        for (let i = 0; i < count; i++) {
          const t = clamp(((tick - i) / hz - this.time) / (time - this.time), 0, 1);
          for (let k = 0; k < 4; k++) {
            this.contacts[i * 4 + k] = THREE.MathUtils.lerp(this.previous.getComponent(k), contact.getComponent(k), t);
            this.outlets[i * 4 + k] = THREE.MathUtils.lerp(this.velocity.getComponent(k), outlet.getComponent(k), t);
          }
        }
      }
    }
    this.previous.copy(contact);
    this.velocity.copy(outlet);
    this.time = time;
    this.frame = frame;
  }
}

function sheetGeometry() {
  const grid = new THREE.InstancedBufferGeometry();
  const points = [], indices = [];
  // Draw the virtual image first, within the same instance. The
  // rough film resolves the streams. On smooth patches it also
  // catches a few sharp glints from the individual beads.
  for (let i = -STREAMS - BEADS; i < STREAMS + BEADS; i++) {
    if (i < -STREAMS && (-i - 1 - STREAMS) % 4 !== 0) continue;
    const a = points.length / 3;
    points.push(-1, -1, i, 1, -1, i, 1, 1, i, -1, 1, i);
    indices.push(a, a+1, a+2, a, a+2, a+3);
  }
  grid.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  grid.setIndex(indices);
  grid.instanceCount = 0;
  return grid;
}

/** Water in the first fraction of a second, between the tread and the
 * detached drops. The emitter follows the measured contact every frame,
 * including frames on which no new mist packet was due. */
export function tyreSheet(light: Record<string, THREE.IUniform>) {
  const geometry = sheetGeometry();
  function attribute(name: string, size = 4) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(WHEELS * size), size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  }
  const origin = attribute('contact'), path = attribute('path'), flow = attribute('flow');
  const contacts = attribute('pastContact', 16), outlets = attribute('pastOutlet', 16);
  const phase = { value: new THREE.Vector2() };
  const histories = new WeakMap<object, LaunchHistory[]>();
  const launch = new THREE.Vector4(), outlet = new THREE.Vector4();
  let frame = 0;
  const material = new THREE.ShaderMaterial({
    name: 'Real tyre sheets', uniforms: {
      ...wetLightUniforms(light), ...realGroundUniforms,
      wetSurface: lateSurface.image, wetSurfaceActive: lateSurface.active,
      time: light.time!, sprayDensity: light.sprayDensity!, sprayLight: light.sprayLight!,
      sprayLamps: light.sprayLamps!, sprayLampTint: light.sprayLampTint!,
      mistLattice: light.mistLattice!, sprayDetail: light.sprayDetail!, launchPhase: phase,
    },
    defines: { LAMP_COUNT: light.sprayLamps!.value.length },
    side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: /* glsl */ `
      attribute vec4 contact, path, flow;
      attribute mat4 pastContact, pastOutlet;
      uniform vec2 launchPhase;
      uniform float time, sprayDensity;
      uniform vec4 sprayLight, sprayLamps[LAMP_COUNT];
      uniform vec3 sprayLampTint[LAMP_COUNT];
      uniform bool wetSurfaceActive;
      varying vec4 water, colour, mirror;
      varying vec3 grain;
      ${WET_LIGHT_GLSL}
      void main() {
        // Stagger births over a fixed interval. The clock and wheel seed
        // reproduce the same size and release time across frame rates.
        gl_Position = vec4(2., 2., 2., 1.);
        bool reflectedStream = position.z < 0.;
        if (reflectedStream && !wetSurfaceActive) return;
        float id = reflectedStream ? -position.z - 1. : position.z;
        bool fine = id >= ${STREAMS.toFixed(1)};
        float life = mix(.137, .088, flow.z);
        float clock = time / life + fract(id * .618034 + contact.w);
        float u = fract(clock), t = life * u;
        // Use live pose only between now and the latest fixed sample.
        // Two columns per time hold position, pressure, velocity, grade
        // and outflow. The absolute time of each older sample stays put.
        float phase = mix(launchPhase.x, launchPhase.y, flow.z);
        float age = t * mix(${REAR_HZ.toFixed(1)}, ${FRONT_HZ.toFixed(1)}, flow.z);
        float row = max(0., age - phase);
        int recent = min(int(row), 2);
        bool fresh = age < phase;
        int older = fresh ? 0 : recent + 1;
        float f = fresh ? age / max(phase, 1.e-6) : fract(row);
        vec4 launch = mix(fresh ? vec4(contact.xyz, abs(flow.x)) : pastContact[recent], pastContact[older], f);
        vec4 outlet = mix(fresh ? vec4(path.xy * path.z, path.w, flow.y) : pastOutlet[recent], pastOutlet[older], f);
        float speed = length(outlet.xy), load = launch.w;
        vec4 r = fract(vec4(.3721,.7441,.2373,.4511) * (id * 4.14 + floor(clock) * 1.731 + contact.w));
        r = fract((r + dot(r, r.wxyz + 13.83)) * (r.zxyw + 4.));
        // A low fan of displaced water at the shoulder, and faster
        // upward ejections from the rear of the turning tread.
        vec2 along = speed > .001 ? outlet.xy / speed : path.xy;
        vec2 side = vec2(along.y, -along.x) * sign(flow.x);
        float pace = clamp(speed / 30., .48, 1.46);
        float tread = smoothstep(.47, .71, r.x);
        float spread = mix(1. + 4.2 * r.y, -.92 + 2.7 * r.y, tread);
        float outward = outlet.w * mix(1., .46, tread) + spread * (.69 + .31 * load) * pace;
        float lift = mix(.73 + 2.7 * r.z * (1. - .43 * r.y), 1.2 + 3.1 * r.z, tread);
        lift *= pace * (1. - .13 * (load - 1.)) * (fine ? 1.17 : 1.);
        // Integrate from the wheel's position at release. Drag shears
        // the fan backwards as it loses forward speed.
        float drag = 1. / (1. + t * (1.1 + 2.1 * r.w));
        float ahead = speed * (.33 + .34 * r.w);
        float back = mix(-.042, .052, tread) - t * ahead * drag;
        float across = mix(.056 + .047 * r.x, -.065 + .144 * r.y, tread) + t * outward * drag;
        vec2 travel = side * across - along * back;
        float height = .013 + t * (lift * drag - 1.635 * t * (1. + 2. * drag));
        vec3 world = launch.xyz + vec3(travel.x, height - back * outlet.z, travel.y);
        // Mirror the parcel about the sloping road at its release point.
        // Its lights are still evaluated in the air, looking from the
        // virtual eye on the other side of the water.
        vec3 up = normalize(vec3(-along.x * outlet.z, 1., -along.y * outlet.z));
        vec3 projected = reflectedStream ? world - 2. * (up.y * height) * up : world;
        vec4 eye = viewMatrix * vec4(projected, 1.);
        float z = -eye.z;
        if (z < .24 || z > ${RANGE.toFixed(1)} || height <= 0.) return;

        // Project the motion through a short shutter. The fine droplets
        // separate into glints. The overlapping spray spreads into softer
        // tufts with age. Filter both to a pixel before evaluating opacity.
        vec2 drift = (along * ahead + side * outward) * drag * drag;
        float rise = lift * drag * drag - 3.27 * t * (1. + drag + drag * drag);
        vec3 velocity = vec3(drift.x, rise + dot(along, drift) * outlet.z, drift.y);
        vec3 relative = (reflectedStream ? reflect(velocity, up) : velocity)
          - wetCameraVelocity - cross(wetCameraTurn, projected - cameraPosition);
        vec3 motion = mat3(viewMatrix) * relative;
        vec2 tangent = motion.xy - eye.xy * (motion.z / eye.z);
        float rate = length(tangent);
        vec2 axis = rate > .001 ? tangent / rate : vec2(0., 1.);
        float pixels = .5 * max(wetViewport.y, 1.) * projectionMatrix[1][1] / z;
        float radius = (fine ? .00076 + .00137 * r.w * r.w : .009 + .028 * u + .009 * r.w) * pixels;
        float width = sqrt(1. + radius * radius);
        float shutter = fine ? .00043 + .00112 * r.x : .0021 + .0031 * r.y;
        float duration = min(t, shutter);
        float reach = width + min(.14 * pixels, rate * pixels * duration);
        float depth = motion.z * duration * position.y;
        vec2 offset = axis * position.y * reach + vec2(axis.y, -axis.x) * position.x * width;
        eye.xy += eye.xy * (depth / eye.z) + offset / pixels * (1. - depth / z);
        eye.z += depth;
        vec3 view = normalize(projected - cameraPosition);
        mirror = vec4(0.);
        if (reflectedStream) {
          // Intersect each corner ray with the road so the normal depth
          // test still hides water behind a wheel, sill or kerb. A small
          // bias covers the distance between the road mesh and its tangent.
          float altitude = dot(cameraPosition - launch.xyz, up);
          if (altitude < .045 || z > 12.) return;
          vec3 ray = eye.xyz * mat3(viewMatrix);
          float drop = -dot(ray, up);
          float hit = altitude / max(drop, altitude);
          eye.xyz *= hit * (1. - .018 / altitude);
          float incidence = clamp(-dot(up, view), 0., 1.);
          float fresnel = .02 + .98 * pow(1. - incidence, 5.);
          mirror = vec4(cameraPosition.xz + hit * ray.xz, drop - altitude, fresnel);
          view = reflect(view, up);
        }
        gl_Position = projectionMatrix * eye;
        vec3 tint = sprayLight.rgb * vec3(.96, 1.06, 1.18);
        for (int i = 0; i < LAMP_COUNT; i++) {
          vec3 gap = sprayLamps[i].xyz - world;
          float d2 = dot(gap, gap);
          float backlit = max(0., dot(view, gap) * inversesqrt(.04 + d2));
          vec3 reflected = mix(sprayLampTint[i], vec3(dot(sprayLampTint[i], vec3(.2126,.7152,.0722))), .6);
          tint += reflected * ((.025 + .16 * pow(backlit, 6.)) * sprayLamps[i].w) / (1. + .075 * d2);
        }
        tint += 2.35 * sprayLight.a * tailOnWater(world, view) + 1.73 * beamOnWater(world, view);
        float fade = smoothstep(.24, .54, z) * (1. - smoothstep(8., ${RANGE.toFixed(1)}, z));
        fade *= smoothstep(0., .05, u) * (1. - smoothstep(.32 + .27 * r.w, 1., u));
        float coverage = radius * radius / (width * width);
        float alpha = (fine ? .84 : .34) * coverage * fade * flow.w * sprayDensity;
        alpha *= (.37 + .48 * load) / (.37 + .48 * abs(flow.x));
        if (reflectedStream) {
          // The main road shader already integrates red scatter in the
          // distant wake. Hand over to it as these streams disperse.
          alpha *= (1. - smoothstep(6., 12., z)) * (1. - smoothstep(.45, 1., u));
        }
        vec3 scattered = tint * (fine ? 1.18 + 3.88 * r.y * r.y : .77 + .48 * r.z);
        colour = vec4(scattered, alpha);
        water = vec4(position.xy, fine ? -1. : width, r.w);
        grain = vec3(r.xy * 31., 4. * u + r.z * 21.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 water, colour, mirror;
      varying vec3 grain;
      uniform bool sprayDetail;
      uniform sampler2D wetSurface;
      ${RAIN_SURFACE_GLSL}
      ${MIST_LATTICE_GLSL}
      void main() {
        float tip = 1. - smoothstep(.04 + .32 * water.w, 1., abs(water.y));
        float alpha = exp2(-5. * water.x * water.x) * tip * colour.a;
        float glint = 1.;
        if (mirror.w > 0.) {
          // Read the same wet film as the lamp reflections, including
          // interruptions by markings and by the tyre's cleared strip.
          float gloss = 1. - texelFetch(wetSurface, ivec2(gl_FragCoord.xy), 0).a;
          float pool = smoothstep(.94, .98, gloss);
          float footprint = max(length(dFdx(mirror.xy)), length(dFdy(mirror.xy)));
          vec2 patchNoise = soraWetRidge(mirror.xy, footprint);
          float facets = mix(.23 + 2.12 * smoothstep(.23, .84, patchNoise.y), 1., pool);
          float surface = smoothstep(.56, .94, gloss) * smoothstep(0., .016, mirror.z);
          alpha *= surface * mirror.w * mix(.63, 1., pool) * facets;
          glint = mix(.64 + .79 * patchNoise.x, 1., pool);
          if (water.z < 0.) alpha *= smoothstep(.82, .98, gloss);
        } else if (water.z < 0.) {
          // Only a small part of a bead reflects a distinct light source.
          float focus = (water.y - water.w + .5) * 3.5;
          glint = .61 + 1.1 * exp2(-focus * focus);
        } else if (sprayDetail && water.z > 3.) {
          // Keep the small eddies attached to each expanding stream.
          // Sub-pixel strands dissolve into the broad fill.
          vec3 field = grain + vec3(water.xy * vec2(5., 3.), 0.);
          float roll = mistDensity(field);
          float thread = mistDensity(field * vec3(3.7, 2.3, 1.) + roll);
          float visible = smoothstep(3., 14., water.z);
          float granules = mix(1., thread, smoothstep(11., 33., water.z));
          alpha *= mix(1., max(0., 1.5 * roll + 1.4 * granules - 1.9), visible);
          glint = mix(1., .7 + 1.4 * smoothstep(1.11, 1.58, granules), visible);
        }
        gl_FragColor = vec4(colour.rgb * glint, min(.82, alpha));
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.layers.set(REAL_LATE_LAYER);
  mesh.name = 'Tyre contact sheets';
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    mesh,
    clear() { frame++; geometry.instanceCount = 0; mesh.visible = false; },
    add(car: DrivingEffectCar, index: number, trail: {
      tyres: THREE.Vector3[]; brake: number; turn: number; hard: number; steer: number; travel: number;
    }, continuous: boolean, film: number, eye?: { readonly x: number; readonly z: number }) {
      const rear = car.rearTyres.length, count = rear + (car.frontTyres?.length ?? 0);
      const sin = Math.sin(car.heading), cos = Math.cos(car.heading);
      const amount = film * smoothstep(car.speed, 12, 28);
      if (amount <= 0) return;
      const time: number = light.time!.value;
      phase.value.set(time * REAR_HZ - Math.floor(time * REAR_HZ), time * FRONT_HZ - Math.floor(time * FRONT_HZ));
      let wheels = histories.get(trail);
      if (!wheels) histories.set(trail, wheels = []);
      for (let k = 0; k < count && geometry.instanceCount < WHEELS; k++) {
        const front = k >= rear, axle = front ? car.frontTyres! : car.rearTyres;
        const i = front ? k - rear : k, tyre = axle[i]!, other = axle[1 - i];
        if (!other || eye && (tyre.x - eye.x) ** 2 + (tyre.z - eye.z) ** 2 > (RANGE + 4) ** 2) continue;
        const side = Math.sign((tyre.x - other.x) * cos - (tyre.z - other.z) * sin);
        if (!side) continue;
        const prior = continuous && trail.tyres[k];
        const dx = prior ? tyre.x - prior.x : 0, dz = prior ? tyre.z - prior.z : 0;
        const distance = Math.hypot(dx, dz);
        const outside = -side * trail.turn;
        const pressure = tyrePressure(front, outside, trail.brake, trail.hard);
        const fan = tyreOutflow(front, side, outside, pressure, car.speed, trail.steer, trail.brake, trail.hard);
        const n = geometry.instanceCount++;
        origin.setXYZW(n, tyre.x, tyre.y, tyre.z, index * 31.37 + k * 11.89);
        const x = distance > .001 ? dx / distance : Math.sin(trail.travel);
        const z = distance > .001 ? dz / distance : Math.cos(trail.travel);
        path.setXYZW(n, x, z, car.speed, car.grade ?? 0);
        flow.setXYZW(n, side * pressure, side * fan, +front, amount * (.37 + .48 * pressure));
        // Wheel identity must survive a change in instance order when
        // another tyre is culled or a car leaves view.
        const wheel = (front ? 2 : 0) + (side > 0 ? 1 : 0);
        const history = wheels[wheel] ??= new LaunchHistory();
        launch.set(tyre.x, tyre.y, tyre.z, pressure);
        outlet.set(x * car.speed, z * car.speed, car.grade ?? 0, side * fan);
        history.sample(launch, outlet, time, frame, front ? FRONT_HZ : REAR_HZ, continuous);
        contacts.array.set(history.contacts, n * 16);
        outlets.array.set(history.outlets, n * 16);
      }
    },
    upload() {
      if (!geometry.instanceCount) return;
      origin.needsUpdate = path.needsUpdate = flow.needsUpdate = true;
      contacts.needsUpdate = outlets.needsUpdate = true;
      mesh.visible = true;
    },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}
