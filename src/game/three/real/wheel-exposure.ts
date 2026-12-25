import * as THREE from 'three';
import { shutterFraction } from './shutter';

// Exact binary values reserved for the private scene colour pass. The gaps
// between spokes reveal a fixed brake, so they need their own coverage tag.
export const RUBBER_ALPHA = .8125, ALLOY_ALPHA = .828125, BRAKE_ALPHA = .8203125;

export function wheelSweep(speed: number, radius: number, elapsed: number, shutter: number): number {
  const fraction = shutterFraction(shutter, elapsed, Number.isFinite(shutter) && Number.isFinite(speed) && radius > 0);
  if (!fraction) return 0;
  // One full pitch of the eight-spoke casting is already rotationally uniform.
  return Math.min(Math.PI / 4, Math.abs(speed) * fraction * elapsed / radius);
}

const wheels = new WeakMap<THREE.Object3D, WheelExposure>();
export const wheelExposure = (car: THREE.Object3D) => wheels.get(car);
const reduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined;

/** Follow the axle pivots of the instantiated car, including any garage flares.
 * The body drop does not affect wheel centres. */
export class WheelExposure {
  readonly hubs: THREE.Vector4;
  readonly load = new THREE.Vector2();
  speed = 0;
  elapsed = 0;
  steering = 0;

  constructor(readonly car: THREE.Object3D, front: THREE.Vector3, rear: THREE.Vector3,
    readonly radius: number, readonly camber: number) {
    this.hubs = new THREE.Vector4(Math.abs(front.x), front.y, front.z, rear.z);
    wheels.set(car, this);
  }

  update(speed: number, elapsed: number, steering: number, braking: boolean) {
    this.speed = speed;
    this.elapsed = elapsed;
    this.steering = steering;
    // Estimate load transfer directly from the displayed steering, axle
    // spacing and speed. Saturate during a slide. No integration on seeks.
    const wheelbase = Math.max(.1, this.hubs.z - this.hubs.w);
    const lateral = speed * speed * Math.tan(steering) / (9.81 * wheelbase);
    this.load.set(Math.tanh(lateral), braking ? THREE.MathUtils.smoothstep(Math.abs(speed), 0, 3) * Math.sign(speed) : 0);
  }

  /** The four tyres share one material and one current car frame. The
   * wheel matrix distinguishes the four hubs, including on sloping roads. */
  fitTyre(material: THREE.Material) {
    const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + '|loaded-radial';
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer);
      shader.uniforms.tyreFrame = { value: this.car.matrixWorld };
      shader.uniforms.tyreLoad = { value: this.load };
      shader.vertexShader = TYRE_FOOTPRINT_GLSL + shader.vertexShader
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          #ifdef USE_INSTANCING
            vec3 casing = loadedRadial(position, objectNormal, modelMatrix * instanceMatrix);
          #else
            vec3 casing = loadedRadial(position, objectNormal, modelMatrix);
          #endif`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed = casing;`);
    };
  }

  feed(motion: THREE.Vector3, hubs: THREE.Vector4, shutter: number) {
    hubs.copy(this.hubs);
    motion.set(reduced?.matches ? 0 : wheelSweep(this.speed, this.radius, this.elapsed, shutter), this.steering, this.camber);
  }
}

// The hub height is the loaded rolling radius. Let the carcass spread
// into a finite footprint without moving the wheel, brake or suspension
// hardpoints. Position and normal deform together; the mould UVs spin.
export const TYRE_FOOTPRINT_GLSL = /* glsl */ `
  uniform mat4 tyreFrame;
  uniform vec2 tyreLoad;
  vec3 loadedRadial(vec3 p, inout vec3 n, mat4 wheel) {
    vec3 up = tyreFrame[1].xyz;
    vec3 slope = (up * mat3(wheel)) / dot(up, up);
    float below = -dot(slope, p);
    if (below < .154) return p;
    vec3 hub = (wheel[3].xyz - tyreFrame[3].xyz) * mat3(tyreFrame);
    float load = 1. + dot(tyreLoad, vec2(-.35, .28) * sign(hub.xz));
    float r = length(p.yz);
    float pressure = load * smoothstep(.154, .265, below);
    float flank = pressure * smoothstep(.06, .09, abs(p.x));
    float ratio = (r - .251) / .048;
    float fold = max(0., 1. - ratio * ratio);
    p.x += sign(p.x) * .0064 * flank * fold * fold;
    n.yz += abs(n.x) * (.53333 * ratio * fold * flank / max(.1, r)) * p.yz;
    float height = hub.y / dot(up, up) + dot(slope, p);
    float freeHeight = height - .0098 * pressure * smoothstep(.221, .3, r);
    // Ease into the flat over 6 mm so the rolling shoulder stays smooth.
    float t = clamp(freeHeight / .006, 0., 1.);
    float compressed = max(0., freeHeight) * t * (2. - t);
    p += slope * ((compressed - height) / dot(slope, slope));
    float tread = smoothstep(.278, .303, r);
    n = normalize(mix(n, -normalize(slope), (1. - t) * tread));
    return p;
  }
`;

export const WHEEL_EXPOSURE_GLSL = /* glsl */ `
bool wheelSurface(float a) {
  return abs(a - ${RUBBER_ALPHA}) < .001 || abs(a - ${ALLOY_ALPHA}) < .001 || abs(a - ${BRAKE_ALPHA}) < .001;
}

// Rotate the point in its own steered, cambered wheel plane. Projecting
// the arc back into the car buffer preserves foreshortening in chase views.
// The fixed carrier underneath contributes between passing spokes.
vec3 exposeWheel(ivec2 c, int id, float depth, vec4 centre) {
  int slot = id - 1;
  vec3 motion = layerWheelMotion[slot];
  float pixel = max(.00001, artCellWorldSize(depth));
  if (motion.x <= .001 || pixel > .028) return centre.rgb;
  vec4 hubs = layerWheelHubs[slot];
  vec3 view = artViewPosition(vec2(c) + .5, depth);
  mat4 frame = layerToLocal[slot] * artCameraWorld;
  vec3 local = (frame * vec4(view,1.)).xyz;
  float side = sign(local.x);
  bool front = local.z > .5 * (hubs.z + hubs.w);
  float steer = front ? motion.y : 0.;
  float camber = -side * motion.z;
  vec3 axis = vec3(cos(steer) * cos(camber), sin(camber), -sin(steer) * cos(camber));
  vec3 offset = local - vec3(side * hubs.x, hubs.y, front ? hubs.z : hubs.w);
  bool tyre = abs(centre.a - ${RUBBER_ALPHA}) < .001;
  bool brake = abs(centre.a - ${BRAKE_ALPHA}) < .001;
  if (brake) {
    // Intersect the ray to the brake with the front of the casting.
    vec3 ray = normalize(mat3(frame) * view);
    float facing = dot(ray, axis);
    if (abs(facing) > .2) offset += ray * clamp((side * .048 - dot(offset,axis)) / facing,-.20,.20);
  }
  vec3 radial = offset - axis * dot(offset,axis);
  float arc = length(radial) * motion.x / pixel;
  if (arc < .95) return centre.rgb;
  vec3 tangentView = cross(axis, radial) * mat3(frame);
  vec3 radialView = radial * mat3(frame);
  vec2 extent = artSize * float(max(artSupersample,1));
  // Symmetric box shutter with fewer samples over short arcs. The sweep
  // is bounded to +/- pi/8, so cubic sine stays within 0.01% there.
  // Close to the lens a spoke sweeps hundreds of pixels: nine poses drew it
  // nine times over. Take a pose every few pixels and shift the set within
  // one step from pixel to pixel, so what is left between them is fine grain.
  int taps = arc < 4. ? 1 : arc < 10. ? 2 : clamp(int(arc * .11), 4, 16);
  float shift = taps < 5 ? 0. : fract(52.9829189 * fract(dot(vec2(c), vec2(.06711056, .00583715)))) - .5;
  vec3 total = taps < 5 ? centre.rgb : vec3(0.);
  float weight = taps < 5 ? 1. : 0.;
  for (int k = -16; k <= 16; k++) {
    if (abs(k) > taps || (k == 0 && taps < 5)) continue;
    float angle = (float(k) + shift) * motion.x / float(2 * taps + 1);
    float a2 = angle * angle;
    vec3 sampleView = view + tangentView * (angle * (1. - a2 / 6.)) - radialView * (a2 * (.5 - a2 / 24.));
    vec4 clip = artProjection * vec4(sampleView, 1.);
    vec2 uv = .5 + .5 * clip.xy / max(.001,clip.w);
    if (any(lessThan(uv,vec2(0.))) || any(greaterThanEqual(uv,vec2(1.)))) continue;
    vec4 tap = texelFetch(sceneColor, ivec2(uv * extent), 0);
    if (!wheelSurface(tap.a) || tyre != (abs(tap.a - ${RUBBER_ALPHA}) < .001)) continue;
    if (artCarId(ivec2(uv * artSize)) != id) continue;
    total += brake && abs(tap.a - ${BRAKE_ALPHA}) < .001 ? centre.rgb : tap.rgb;
    weight += 1.;
  }
  if (weight < .5) return centre.rgb;
  return mix(centre.rgb, total / weight, smoothstep(.95,2.3,arc) * (1. - smoothstep(.018,.028,pixel)));
}
`;
