import * as THREE from 'three';
import { realFrame, type RealFrame } from './frame';
import { realLight, type RealLight } from './light-state';

/**
 * Contact shadows under the cars in the real picture's world pass (round 26, CARS). The cars themselves are drawn by
 * the pixel layer, so the world pass never sees their bodies: without this the road under a car is as lit as the road
 * beside it and the car floats. One instanced draw of flat quads on the road, per car (Codex's m1b review): four tight
 * tyre contacts at the model's own tyre positions (userData.tyreContacts) blended into a softer undertray over the
 * body's footprint (measured once from its meshes). It multiplies the colour beneath it, and the undertray's visibility
 * also takes the wet film's gloss (the target's alpha, 1 - gloss) under the chassis: a mirror under a car sees its dark
 * floor, so the pipeline's reflections no longer add the street's light back over the shadow.
 */
export const CONTACT_SHADOW = {
  /** A tyre's contact patch: half width and half length (m), and where its shadow ends (multiples of the patch). */
  tyre: { halfWidth: .11, halfLength: .17, reach: 2.6 },
  /** The undertray: inset (m) from the body's footprint, its edge's softness (m) and its share of the darkest point. */
  inset: .02, soft: .32, under: .82,
  /** Clearance below the bumpers admits more sky between the two wheels. */
  overhang: .15,
  /** Depth bias equivalent to this lift (m) along the road normal. */
  lift: .03,
} as const;

/**
 * A car's shadow shape (car-local m, +z the nose): its front and rear tyres' |x| and z, its body's half width and its
 * rear and front ends, and its height above the road. The detailed AE86's where a model has none.
 */
export interface ShadowShape {
  readonly frontX: number; readonly frontZ: number; readonly rearX: number; readonly rearZ: number;
  readonly halfWidth: number; readonly rear: number; readonly front: number; readonly height: number;
  /** Metres inset per metre of rise over the shoulder, boot and bonnet, then the roof height. */
  readonly taper?: THREE.Vector4;
}
export const DEFAULT_SHADOW_SHAPE: ShadowShape = { frontX: .7, frontZ: 1.2, rearX: .7, rearZ: -1.2, halfWidth: .82, rear: -2.1, front: 2.1, height: 1.3 };

// Where the upper body starts narrowing, as a fraction of roof height.
const SHOULDER = { side: .62, rear: .69, front: .53 } as const;

/** A car's shadow shape from its tyre contacts and the box of its visible opaque meshes (car-local). */
export function measureShadowShape(object: THREE.Object3D): ShadowShape {
  const tyres = object.userData.tyreContacts as number[][] | undefined;
  const inverse = new THREE.Matrix4().copy(object.matrixWorld).invert(), toCar = new THREE.Matrix4();
  const body = new THREE.Box3(), box = new THREE.Box3(), glass = new THREE.Box3();
  const panes: THREE.Mesh[] = [];
  object.traverseVisible(child => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.getAttribute('position') || mesh.name === 'Neon underglow') return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    // Boost flames and glows are light, not body.
    if (materials.some(material => material?.blending === THREE.AdditiveBlending)) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    body.union(box.copy(mesh.geometry.boundingBox!).applyMatrix4(toCar.multiplyMatrices(inverse, mesh.matrixWorld)));
    if (materials.some(material => material?.name === 'Windows')) {
      glass.union(box); panes.push(mesh);
    }
  });
  const shape = { ...DEFAULT_SHADOW_SHAPE };
  const measured = tyres && (tyres.length === 4 || tyres.length === 2) && tyres.every(tyre => tyre.length >= 3 && tyre.every(Number.isFinite));
  if (measured && tyres.length === 4) {
    shape.frontX = (Math.abs(tyres[0]![0]!) + Math.abs(tyres[1]![0]!)) / 2; shape.frontZ = (tyres[0]![2]! + tyres[1]![2]!) / 2;
    shape.rearX = (Math.abs(tyres[2]![0]!) + Math.abs(tyres[3]![0]!)) / 2; shape.rearZ = (tyres[2]![2]! + tyres[3]![2]!) / 2;
  } else if (measured) {
    // The parked step-through has two contacts on the centre line.
    shape.frontX = shape.rearX = 0; shape.frontZ = tyres[0]![2]!; shape.rearZ = tyres[1]![2]!;
  }
  if (!body.isEmpty() && body.max.z - body.min.z > 1 && body.max.x - body.min.x > .5) {
    shape.halfWidth = Math.max(-body.min.x, body.max.x); shape.rear = body.min.z; shape.front = body.max.z;
    shape.height = THREE.MathUtils.clamp(body.max.y, .55, 2.5);
    // The coupe measures 2.09 m from mirror to mirror but only 1.64 m at the sills.
    // Limit the footprint to a tyre half-width plus the arch beyond each measured hub.
    if (measured && tyres.length === 4) shape.halfWidth = Math.min(shape.halfWidth, Math.max(shape.frontX, shape.rearX) + .13);
    // Read the top strip of the glazing once. A roof rack, rear wing or
    // raised exhaust should not turn the entire wet silhouette into a van.
    if (glass.max.y - glass.min.y > .15) {
      const roof = new THREE.Box3(), point = new THREE.Vector3();
      for (const pane of panes) {
        toCar.multiplyMatrices(inverse, pane.matrixWorld);
        const vertices = pane.geometry.getAttribute('position');
        for (let i = 0; i < vertices.count; ++i) {
          point.fromBufferAttribute(vertices, i).applyMatrix4(toCar);
          if (point.y > glass.max.y - .055) roof.expandByPoint(point);
        }
      }
      const width = Math.max(roof.max.x, -roof.min.x);
      const height = Math.min(shape.height, roof.max.y + .055);
      if (height > .65 && width > .25 && roof.max.z - roof.min.z > .35) {
        shape.taper = new THREE.Vector4(
          Math.max(0, shape.halfWidth - width) / (height * (1 - SHOULDER.side)),
          Math.max(0, roof.min.z - shape.rear) / (height * (1 - SHOULDER.rear)),
          Math.max(0, shape.front - roof.max.z) / (height * (1 - SHOULDER.front)), height);
      }
    }
  }
  return shape;
}

/**
 * The car's dark mirror image in a wet road film: a road point darkens where its mirrored view ray meets the car's body
 * (measured footprint and roof height, with fallback dimensions in m), softly at the silhouette (`soft`, m of the ray's
 * path through the box) and less the farther the ray runs (`fade` per m). The film loses detail along a sill seen edge
 * on (`edge` metres of blur spreading by `spread` per metre of ray length). `reach` bounds the distance in the film.
 * The car hides only what the film mirrors. The stones below scatter `stones` of the light that falls on them whichever
 * way one looks, so the mask weakens as the eye looks down and the film's Fresnel share of the road's light falls.
 */
export const WET_MIRROR = { halfWidth: .8, halfLength: 2.05, bottom: .2, top: 1.25, soft: .35, fade: .12, reach: 8, edge: .10, spread: .063,
  stones: .05 } as const;

/** The mirrored share of a wet road's light seen with the sine `up` of the eye's elevation. */
export function mirroredShare(up: number): number {
  const fresnel = .02 + .98 * (1 - THREE.MathUtils.clamp(up, 0, 1)) ** 5;
  return fresnel / (fresnel + WET_MIRROR.stones);
}

// The period cars use 28–31 cm wheel radii. Allow a little compression at
// the patch. The wet film loses the tread's narrow silhouette before the body.
const RUBBER = { radius: .30, hub: .27, reach: 3.2 } as const;

/** Closest approach of the reflected ray to each tread below the sill.
 * Stretch into unit-sphere space so a single dot product finds the point
 * on the ray nearest an elliptical tyre, even at a grazing angle. */
function reflectedTyres(x: number, z: number, ray: number[], shape: ShadowShape): number {
  const { radius, hub, reach } = RUBBER;
  const width = shape.rearX === 0 ? .04 : CONTACT_SHADOW.tyre.halfWidth;
  const dx = ray[0]! / width, dy = ray[1]! / radius, dz = ray[2]! / radius;
  const end = Math.min(reach, WET_MIRROR.bottom / Math.max(.001, ray[1]!));
  function tread(tx: number, tz: number) {
    const a = (tx - x) / width, b = hub / radius, c = (tz - z) / radius;
    const t = THREE.MathUtils.clamp((a * dx + b * dy + c * dz) / (dx * dx + dy * dy + dz * dz), 0, end);
    const d2 = (a - dx * t) ** 2 + (b - dy * t) ** 2 + (c - dz * t) ** 2;
    return (1 - smooth(.42, 1.46, d2)) * (1 - smooth(.25, reach, t));
  }
  return Math.max(tread(shape.frontX, shape.frontZ), tread(-shape.frontX, shape.frontZ),
    tread(shape.rearX, shape.rearZ), tread(-shape.rearX, shape.rearZ));
}

/**
 * Darkening (0..1) of the wet road at car-local ground point (x, z) seen from car-local `camera`: the mirrored view ray
 * through the car's tapered upper body, lower body and rubber. Pure, for tests; the shader is the same.
 */
export function wetMirrorAt(x: number, z: number, camera: THREE.Vector3Like, strength = 1, shape?: ShadowShape): number {
  const { halfWidth, halfLength, bottom, top, soft, fade } = WET_MIRROR;
  const p = [x, 0, z];
  const d = [x - camera.x, -camera.y, z - camera.z];
  const length = Math.hypot(d[0]!, d[1]!, d[2]!);
  if (!(length > 0) || d[1]! >= 0) return 0;
  const r = [d[0]! / length, -d[1]! / length, d[2]! / length];
  const width = shape?.halfWidth ?? halfWidth;
  const taper = shape?.taper;
  const height = Math.min(shape?.height ?? top, taper?.w ?? Infinity);
  const lo = [-width, bottom, shape?.rear ?? -halfLength], hi = [width, height, shape?.front ?? halfLength];
  let near = -Infinity, far = Infinity;
  for (let i = 0; i < 3; i++) {
    const inv = 1 / (Math.abs(r[i]!) > 1e-6 ? r[i]! : 1e-6);
    const a = (lo[i]! - p[i]!) * inv, b = (hi[i]! - p[i]!) * inv;
    near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
  }
  if (taper) {
    // Intersect the four sloping planes of the hull above the waist.
    const clip = (margin: number, direction: number, slope: number, shoulder: number) => {
      const rate = direction + slope * r[1]!;
      const t = (margin + slope * shoulder * height) / (Math.abs(rate) > 1e-6 ? rate : 1e-6);
      if (rate < -1e-6) near = Math.max(near, t);
      else far = Math.min(far, t);
    };
    clip(width + x, -r[0]!, taper.x, SHOULDER.side);
    clip(width - x, r[0]!, taper.x, SHOULDER.side);
    clip(z - lo[2]!, -r[2]!, taper.y, SHOULDER.rear);
    clip(hi[2]! - z, r[2]!, taper.z, SHOULDER.front);
  }
  const through = far - Math.max(near, 0);
  const distance = Math.max(near, 0);
  const middle = distance + through * .5;
  const side = width - Math.abs(x + r[0]! * middle) - (taper?.x ?? 0) * Math.max(0, r[1]! * middle - height * SHOULDER.side);
  const coverage = smooth(0, WET_MIRROR.edge + WET_MIRROR.spread * distance, side);
  const body = coverage * smooth(0, soft, through) * Math.exp(-distance * fade)
    * (1 - smooth(.7 * WET_MIRROR.reach, WET_MIRROR.reach, distance));
  const rubber = reflectedTyres(x, z, r, shape ?? DEFAULT_SHADOW_SHAPE);
  return THREE.MathUtils.clamp(strength * mirroredShare(r[1]!) * Math.max(body, rubber), 0, 1);
}

/** A tyre's contact shadow (0..1) at car-local ground point (x, z), from the tyre at (|x| `tx`, `tz`). */
function tyreAt(x: number, z: number, tx: number, tz: number): number {
  const { halfWidth, halfLength, reach } = CONTACT_SHADOW.tyre;
  // Flat at the tread, rounded at the shoulders. The compressed footprint
  // and the softer shadow of the raised rubber share one distance field.
  const dx = Math.max(0, Math.abs(Math.abs(x) - tx) / (tx === 0 ? .04 : halfWidth) - .52);
  const dz = Math.max(0, Math.abs(z - tz) / halfLength - .34);
  const distance = Math.hypot(dx, dz);
  return 1 - .63 * smooth(.29, 1.11, distance) - .37 * smooth(.55, reach - .52, distance);
}

/** Signed distance (m) from car-local ground point (x, z) to the undertray's rounded footprint (negative inside). */
function undertrayDistance(x: number, z: number, shape: ShadowShape): number {
  const { inset, soft } = CONTACT_SHADOW;
  const qx = Math.abs(x) - (shape.halfWidth - inset - soft), qz = Math.abs(z - (shape.front + shape.rear) / 2) - ((shape.front - shape.rear) / 2 - inset - soft);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - soft;
}

/**
 * Occlusion (0..1) of the contact shadow at a car-local ground point (x across, z along): the four tyre contacts, full
 * at the patch, and the softer undertray; `strength` the darkest. Pure, for tests; the shader is the same.
 */
export function contactShadowAt(x: number, z: number, strength = 1, shape = DEFAULT_SHADOW_SHAPE): number {
  const tyre = Math.max(tyreAt(x, z, shape.frontX, shape.frontZ), tyreAt(x, z, shape.rearX, shape.rearZ));
  const under = 1 - smooth(-CONTACT_SHADOW.soft * .52, CONTACT_SHADOW.soft * .95, undertrayDistance(x, z, shape));
  const beyond = Math.max(shape.rearZ - z, z - shape.frontZ);
  const gap = smooth(.08, .71, beyond) * (1 - smooth(.24, .86, Math.abs(x) / shape.halfWidth));
  const floor = under * (CONTACT_SHADOW.under - CONTACT_SHADOW.overhang * gap);
  return Math.max(0, Math.min(1, strength * (1 - (1 - tyre) * (1 - floor))));
}

/** How much of the wet film's gloss the car hides at a car-local ground point (0..`gloss`): under its floor and tyres. */
export function contactGlossAt(x: number, z: number, gloss = 1, shape = DEFAULT_SHADOW_SHAPE): number {
  const tyre = Math.max(tyreAt(x, z, shape.frontX, shape.frontZ), tyreAt(x, z, shape.rearX, shape.rearZ));
  const floor = 1 - smooth(-.3, .05, undertrayDistance(x, z, shape));
  return Math.max(0, Math.min(1, gloss * Math.max(tyre, floor)));
}
/** A GLSL float literal. */
const f = (value: number) => value.toFixed(3);
function smooth(a: number, b: number, x: number): number {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * Pavement in the real pass has its own sky and lamp lighting in addition to
 * the key shadow map. Project the blocked part of this fill onto the car's
 * tangent plane. XY are local metres from the car to its roof shadow, Z the
 * loss of light, W the share coming from the sun rather than local fixtures.
 */
export function pavementCast(out: THREE.Vector4, pose: THREE.Matrix4, height: number,
  frame: Pick<RealFrame, 'camera' | 'lamps' | 'night' | 'courseStyle'>, light: Pick<RealLight, 'key' | 'cloud'>): void {
  out.set(0, 0, 0, 0);
  const e = pose.elements, camera = frame.camera?.position;
  if (!camera) return;
  const dx = e[12] - camera.x, dz = e[14] - camera.z;
  const near = 1 - smooth(35 * 35, 62 * 62, dx * dx + dz * dz);
  if (!near) return;
  const key = light.key, dir = key.direction;
  const above = dir.x * e[4] + dir.y * e[5] + dir.z * e[6];
  const sun = (1 - frame.night) * (1 - light.cloud) * smooth(.05, .65, key.intensity) * smooth(0, .12, above);
  // The eastern sky is open between the two rows of inns. At sunrise
  // the roof of a 1.3 m coupe projects roughly 7 m along level ground.
  // Blend back to the ordinary reach at high sun and in diffuse light.
  // A crest cannot send the projected hull through the next bend.
  const pass = frame.courseStyle === 2 ? sun * (1 - smooth(.17,.39,above)) : 0;
  const slope = -sun / Math.max(.30 - .115 * pass, above);
  let x = slope * (dir.x * e[0] + dir.y * e[1] + dir.z * e[2]);
  let z = slope * (dir.x * e[8] + dir.y * e[9] + dir.z * e[10]);
  let energy = 0;
  if (frame.night > 0) {
    // A moving pool passes smoothly from one lamp to the next. The closest
    // fixtures have the greatest solid angle. Opposite lights soften the cast.
    let u = 0, v = 0;
    for (let i = 0; i < Math.min(frame.lamps.length, 16); i++) {
      const lamp = frame.lamps[i]!, p = lamp.position;
      const a = p.x - e[12], b = p.y - e[13], c = p.z - e[14];
      const d2 = a * a + b * b + c * c;
      if (d2 > 24 * 24 || lamp.intensity <= 0) continue;
      const h = a * e[4] + b * e[5] + c * e[6];
      if (h < 2) continue;
      const w = lamp.intensity * h / (d2 * Math.sqrt(d2)) * (1 - smooth(12 * 12, 24 * 24, d2));
      energy += w;
      u -= w * (a * e[0] + b * e[1] + c * e[2]) / h;
      v -= w * (a * e[8] + b * e[9] + c * e[10]) / h;
    }
    const gain = frame.night / (energy + 1);
    x += u * gain; z += v * gain;
    energy *= gain;
  }
  const strength = sun * (.53 + .286 * pass - .28 * smooth(.22, .7, above)) + energy * .32;
  if (strength > .005) out.set(x * height, z * height, near * strength, sun / (sun + energy));
}

export class CarContactShadows {
  readonly mesh: THREE.InstancedMesh;
  private readonly strength = { value: .7 };
  private readonly mirror = { value: 0 };
  private readonly gloss = { value: 0 };
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly quaternion = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly shapes = new WeakMap<THREE.Object3D, ShadowShape>();
  private readonly occupants: ShadowShape[] = [];
  private readonly tyres: THREE.InstancedBufferAttribute;
  private readonly bodies: THREE.InstancedBufferAttribute;
  private readonly tapers: THREE.InstancedBufferAttribute;
  private readonly casts: THREE.InstancedBufferAttribute;
  private readonly opacities: THREE.InstancedBufferAttribute;
  private readonly cast = new THREE.Vector4();

  constructor(capacity = 8) {
    // One quad per car, fitted by the vertex shader to the visible footprints.
    const geometry = new THREE.PlaneGeometry(2, 2);
    geometry.rotateX(-Math.PI / 2);
    this.tyres = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.bodies = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.tapers = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('shadowTaper', this.tapers);
    this.casts = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.opacities = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('shadowOpacity', this.opacities);
    geometry.setAttribute('shadowCast', this.casts);
    this.tyres.setUsage(THREE.DynamicDrawUsage); this.bodies.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('shadowTyres', this.tyres); geometry.setAttribute('shadowBody', this.bodies);
    const { tyre, inset, soft, under, overhang } = CONTACT_SHADOW;
    const material = new THREE.ShaderMaterial({
      name: 'SORA real car contact shadows',
      uniforms: { shadowStrength: this.strength, mirrorStrength: this.mirror, glossStrength: this.gloss },
      vertexShader: /* glsl */ `
        attribute vec4 shadowTyres;
        attribute vec4 shadowBody;
        attribute vec4 shadowTaper;
        attribute vec4 shadowCast;
        attribute float shadowOpacity;
        uniform float mirrorStrength;
        varying float vShadowOpacity;
        varying vec2 vLocal;
        varying vec3 vCamera;
        varying vec4 vTyres;
        varying vec4 vBody;
        varying vec4 vTaper;
        varying vec4 vCast;
        void main() {
          vTyres = shadowTyres; vBody = shadowBody; vCast = shadowCast;
          vTaper = shadowTaper;
          vShadowOpacity = shadowOpacity;
          // The origin of the rigid pose is the actual tyre plane.
          mat4 pose = modelMatrix * instanceMatrix;
          vCamera = (cameraPosition - pose[3].xyz) * mat3(pose);
          vec2 lo = vec2(-vBody.x, vBody.y), hi = vec2(vBody.x, vBody.z);
          vec2 corner = mix(lo, hi, .5 + .5 * position.xz);
          vec2 reach = vec2(.55) + max(vec2(0.), position.xz * vCast.xy);
          // Project the roof corners towards the eye across the wet plane, including sideways.
          // A fixed strip along the car clips a reflection as that car changes lanes.
          if (mirrorStrength > 0. && vCamera.y > 0.) {
            vec2 delta = (vCamera.xz - corner) * (vBody.w / (vBody.w + vCamera.y));
            reach = max(reach, min(position.xz * delta, vec2(${f(WET_MIRROR.reach)})));
          }
          vLocal = corner + position.xz * reach;
          vec4 view = modelViewMatrix * instanceMatrix * vec4(vLocal.x, 0., vLocal.y, 1.);
          // Lift towards the eye along its ray. Lifting straight up slides
          // the patch off the tyre by 34 cm at 10 m in the bumper camera.
          // Keep the bias bounded as the camera grazes the ground on a crest.
          if (projectionMatrix[2][3] < 0.) view.xyz *= 1. - ${f(CONTACT_SHADOW.lift)} / max(.3, vCamera.y);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform float shadowStrength;
        uniform float mirrorStrength;
        uniform float glossStrength;
        varying float vShadowOpacity;
        varying vec2 vLocal;
        varying vec3 vCamera;
        varying vec4 vTyres;   // front |x|, front z, rear |x|, rear z
        varying vec4 vBody;    // half width, rear z, front z, roof height
        varying vec4 vTaper;   // side, backlight and windscreen slopes, roof above glass
        varying vec4 vCast;
        // Four tyre ellipsoids in parallel, clipped to the gap below the
        // sill. A two-wheeler has paired, coincident contacts on its centreline.
        float reflectedTyres(vec3 p, vec3 r) {
          float width = vTyres.z == 0. ? .04 : ${f(tyre.halfWidth)};
          vec4 x = (vec4(vTyres.x, -vTyres.x, vTyres.z, -vTyres.z) - p.x) / width;
          vec4 y = vec4(${f(RUBBER.hub / RUBBER.radius)});
          vec4 z = (vTyres.yyww - p.z) / ${f(RUBBER.radius)};
          float stop = min(${f(RUBBER.reach)}, ${f(WET_MIRROR.bottom)} / max(.001, r.y));
          vec3 d = r / vec3(width, ${f(RUBBER.radius)}, ${f(RUBBER.radius)});
          vec4 t = clamp((x * d.x + y * d.y + z * d.z) / dot(d, d), 0., stop);
          x -= t * d.x; y -= t * d.y; z -= t * d.z;
          vec4 cover = (1. - smoothstep(.42, 1.46, x * x + y * y + z * z))
                     * (1. - smoothstep(.25, ${f(RUBBER.reach)}, t));
          return max(max(cover.x, cover.y), max(cover.z, cover.w));
        }
        float wetMirror(vec3 p, vec3 eye) {
          vec3 d = p - eye;
          if (d.y >= 0.) return 0.;
          vec3 r = normalize(vec3(d.x, -d.y, d.z));
          vec3 inv = 1. / mix(r, vec3(1e-6), lessThan(abs(r), vec3(1e-6)));
          vec3 a = (vec3(-vBody.x, ${f(WET_MIRROR.bottom)}, vBody.y) - p) * inv;
          vec3 b = (vec3(vBody.x, vTaper.w, vBody.z) - p) * inv;
          vec3 lo = min(a, b), hi = max(a, b);
          float near = max(lo.x, max(lo.y, lo.z)), far = min(hi.x, min(hi.y, hi.z));
          near = max(near, 0.);
          // Clip the ray against both flanks, the rear deck and the
          // windscreen in parallel. Skip rays confined to the lower body.
          const vec4 shoulder = vec4(${f(SHOULDER.side)}, ${f(SHOULDER.side)}, ${f(SHOULDER.rear)}, ${f(SHOULDER.front)});
          if (far > near && far * r.y > shoulder.w * vTaper.w && any(greaterThan(vTaper.xyz, vec3(0.)))) {
            vec4 margin = vec4(vBody.x + p.x, vBody.x - p.x, p.z - vBody.y, vBody.z - p.z);
            vec4 rate = vec4(-r.x, r.x, -r.z, r.z) + vTaper.xxyz * r.y;
            rate = mix(rate, vec4(1e-6), lessThanEqual(abs(rate), vec4(1e-6)));
            vec4 hit = (margin + vTaper.xxyz * shoulder * vTaper.w) / rate;
            vec4 enter = mix(vec4(0.), hit, lessThan(rate, vec4(0.)));
            vec4 leave = mix(vec4(far), hit, greaterThan(rate, vec4(0.)));
            near = max(near, max(max(enter.x, enter.y), max(enter.z, enter.w)));
            far = min(far, min(min(leave.x, leave.y), min(leave.z, leave.w)));
          }
          float through = far - near;
          // At a grazing angle the ray path stays long right up to the sill.
          // Filter this edge across the road as well as along the ray.
          float middle = near + through * .5;
          float side = vBody.x - abs(p.x + r.x * middle) - vTaper.x * max(0., r.y * middle - shoulder.x * vTaper.w);
          float coverage = smoothstep(0., ${f(WET_MIRROR.edge)} + ${f(WET_MIRROR.spread)} * near, side);
          float body = coverage * smoothstep(0., ${f(WET_MIRROR.soft)}, through) * exp(-near * ${f(WET_MIRROR.fade)})
            * (1. - smoothstep(${f(.7 * WET_MIRROR.reach)}, ${f(WET_MIRROR.reach)}, near));
          float fresnel = .02 + .98 * pow(1. - r.y, 5.);
          return fresnel / (fresnel + ${f(WET_MIRROR.stones)}) * max(body, reflectedTyres(p, r));
        }
        float tyreAt(vec2 p) {
          // The two axles use the same profile. Shade the closer patch once.
          vec2 width = vec2(vTyres.z == 0. ? .04 : ${f(tyre.halfWidth)}, ${f(tyre.halfLength)});
          vec2 d = vec2(abs(p.x), p.y);
          vec4 contact = max(abs(d.xyxy - vTyres) / width.xyxy - vec4(.52, .34, .52, .34), 0.);
          float dist = sqrt(min(dot(contact.xy, contact.xy), dot(contact.zw, contact.zw)));
          return 1. - .63 * smoothstep(.29, 1.11, dist) - .37 * smoothstep(.55, ${f(tyre.reach - .52)}, dist);
        }
        // A rectangle swept through a height interval projects to a hexagon.
        // Its edges are normal to X, Z and the perpendicular to the projected ray.
        float projected(vec2 p, vec2 halfSize, vec2 across, float start, float end) {
          p -= .5 * (start + end) * vCast.xy;
          vec2 sides = abs(p) - halfSize - .5 * (end - start) * abs(vCast.xy);
          float cut = abs(dot(p, across)) - dot(halfSize, abs(across));
          return max(cut, max(sides.x, sides.y));
        }
        void main() {
          vec2 p = vLocal;
          float tyre = tyreAt(p);
          vec2 centre = p - vec2(0., (vBody.y + vBody.z) * .5);
          vec2 halfSize = vec2(vBody.x, (vBody.z - vBody.y) * .5);
          vec2 q = abs(centre) - (halfSize - ${f(inset + soft)});
          float outside = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - ${f(soft)};
          float under = 1. - smoothstep(${f(-soft * .52)}, ${f(soft * .95)}, outside);
          // Light reaches the space below the overhang between the wheels.
          // Keep the sills and tread dark even on a bright lane marking.
          float beyond = max(vTyres.w - p.y, p.y - vTyres.y);
          float gap = smoothstep(.08, .71, beyond) * (1. - smoothstep(.24, .86, abs(p.x) / vBody.x));
          float floorCover = under * (${f(under)} - ${f(overhang)} * gap);
          float contact = clamp(shadowStrength * (1. - (1. - tyre) * (1. - floorCover)), 0., 1.);
          float mirror = mirrorStrength > 0. ? clamp(mirrorStrength * wetMirror(vec3(p.x, 0., p.y), vCamera), 0., 1.) : 0.;
          float occlusion = 1. - (1. - contact) * (1. - mirror);
          vec3 shade = vec3(0.);
          if (vCast.z > .001) {
            float reach = length(vCast.xy);
            vec2 across = reach > .001 ? vec2(vCast.y, -vCast.x) / reach : vec2(1., 0.);
            float body = projected(centre, halfSize, across, .09, .61);
            // The swept roof narrows above the shoulder. Use the measured
            // windscreen and rear glass, including cars seen across a lane.
            float reachSun = smoothstep(3.,6.3,reach) * vCast.w;
            vec3 inset = vTaper.xyz * vTaper.w * vec3(.38,.31,.47);
            float fit = reachSun * step(.001, dot(inset,inset));
            vec2 roofSize = max(.41*halfSize, halfSize - vec2(inset.x,.5*(inset.y+inset.z)));
            float offset = mix(.07 * halfSize.y,.5*(inset.z-inset.y),fit);
            float roof = projected(centre + vec2(0.,offset), mix(halfSize*vec2(.86,.57),roofSize,fit), across, .55, 1.);
            float penumbra = mix(.48, .11 + .044 * clamp(outside, 0., 5.), vCast.w);
            penumbra *= 1. - .49*reachSun;
            float cover = 1. - smoothstep(-penumbra, penumbra, min(body, roof));
            // Lose more of the warm direct light than the cool sky. Leave the film's gloss and tail streaks alone.
            shade = vec3(1., .90, .66) * (cover * shadowStrength * vCast.z);
          }
          // The gloss the car hides: under its floor and tyres (a mirror there sees the dark undertray).
          float gloss = clamp(glossStrength * max(tyre, 1. - smoothstep(-.3, .05, outside)), 0., 1.);
          if (occlusion + shade.r < .002 && gloss < .002) discard;
          // Mix the finished shadow with open road once. Fading each term
          // independently would leave a dark patch where they overlap.
          gl_FragColor = vShadowOpacity * vec4(occlusion + (1. - occlusion) * shade, gloss);
        }`,
      // colour x (1 - occlusion); alpha (1 - gloss) -> 1 - (1 - gloss)(1 - hidden): the film's gloss times what shows.
      transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      fog: false, toneMapped: false,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.name = 'SORA real car contact shadows';
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  /** Occlusion strength 0..1 (the darkest point under a car). */
  setStrength(strength: number): void { this.strength.value = THREE.MathUtils.clamp(Number.isFinite(strength) ? strength : 0, 0, 1); }

  /** The wet road's darkening by the car's mirror image (0 dry .. the strongest darkening in a soaked film). */
  setMirror(strength: number): void { this.mirror.value = THREE.MathUtils.clamp(Number.isFinite(strength) ? strength : 0, 0, 1); }

  /** How much of the wet film's gloss the car hides under its floor and tyres (0 none .. 1 all). */
  setGloss(strength: number): void { this.gloss.value = THREE.MathUtils.clamp(Number.isFinite(strength) ? strength : 0, 0, 1); }
  get active(): boolean { return this.strength.value > 0 || this.mirror.value > 0 || this.gloss.value > 0; }

  /** Follows the visible cars (their groups' world matrices are final for this frame). */
  update(cars: readonly THREE.Object3D[]): void {
    let n = 0;
    let shapeChanged = false, opacityChanged = false;
    for (const car of cars) {
      if (!car.visible || n >= this.mesh.instanceMatrix.count) continue;
      // Parked cars have no chase fade.
      const fade = car.userData.chaseOpacity;
      const opacity = Number.isFinite(fade) ? THREE.MathUtils.clamp(fade, 0, 1) : 1;
      if (opacity === 0) continue;
      if (this.opacities.getX(n) !== Math.fround(opacity)) {
        this.opacities.setX(n, opacity);
        opacityChanged = true;
      }
      let shape = this.shapes.get(car);
      if (!shape) { shape = measureShadowShape(car); this.shapes.set(car, shape); }
      // The footprint and roof profile are immutable. Refill the slot
      // only when a car enters, leaves or takes another car's place.
      if (this.occupants[n] !== shape) {
        this.occupants[n] = shape;
        shapeChanged = true;
        this.tyres.setXYZW(n, shape.frontX, shape.frontZ, shape.rearX, shape.rearZ);
        this.bodies.setXYZW(n, shape.halfWidth, shape.rear, shape.front, shape.height);
        const taper = shape.taper;
        if (taper) this.tapers.setXYZW(n, taper.x, taper.y, taper.z, taper.w);
        else this.tapers.setXYZW(n, 0, 0, 0, shape.height);
      }
      car.matrixWorld.decompose(this.position, this.quaternion, this.scale);
      this.matrix.compose(this.position, this.quaternion, this.one);
      pavementCast(this.cast, this.matrix, shape.height, realFrame, realLight);
      this.casts.setXYZW(n, this.cast.x, this.cast.y, this.cast.z, this.cast.w);
      this.mesh.setMatrixAt(n++, this.matrix);
    }
    this.mesh.count = n;
    if (!n) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (shapeChanged) {
      this.tyres.needsUpdate = true; this.bodies.needsUpdate = true;
      this.tapers.needsUpdate = true;
    }
    this.casts.needsUpdate = true;
    if (opacityChanged) this.opacities.needsUpdate = true;
  }

  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
