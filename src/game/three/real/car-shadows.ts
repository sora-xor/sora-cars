import * as THREE from 'three';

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
  tyre: { halfWidth: .11, halfLength: .17, reach: 2.2 },
  /** The undertray: inset (m) from the body's footprint, its edge's softness (m) and its share of the darkest point. */
  inset: .1, soft: .45, under: .6,
  /** Lift above the car's ground (m) and the depth-test offset. */
  lift: .03,
} as const;

/**
 * A car's shadow shape (car-local m, +z the nose): its front and rear tyres' |x| and z, its body's half width and its
 * rear and front ends. The detailed AE86's where a model has none.
 */
export interface ShadowShape {
  readonly frontX: number; readonly frontZ: number; readonly rearX: number; readonly rearZ: number;
  readonly halfWidth: number; readonly rear: number; readonly front: number;
}
export const DEFAULT_SHADOW_SHAPE: ShadowShape = { frontX: .7, frontZ: 1.2, rearX: .7, rearZ: -1.2, halfWidth: .82, rear: -2.1, front: 2.1 };

/** A car's shadow shape from its tyre contacts and the box of its visible opaque meshes (car-local). */
export function measureShadowShape(object: THREE.Object3D): ShadowShape {
  const tyres = object.userData.tyreContacts as number[][] | undefined;
  const inverse = new THREE.Matrix4().copy(object.matrixWorld).invert(), toCar = new THREE.Matrix4();
  const body = new THREE.Box3(), box = new THREE.Box3();
  object.traverseVisible(child => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.getAttribute('position') || mesh.name === 'Neon underglow') return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    // Boost flames and glows are light, not body.
    if (materials.some(material => material?.blending === THREE.AdditiveBlending)) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    body.union(box.copy(mesh.geometry.boundingBox!).applyMatrix4(toCar.multiplyMatrices(inverse, mesh.matrixWorld)));
  });
  const shape = { ...DEFAULT_SHADOW_SHAPE };
  if (tyres?.length === 4 && tyres.every(tyre => tyre.length >= 3 && tyre.every(Number.isFinite))) {
    shape.frontX = (Math.abs(tyres[0]![0]!) + Math.abs(tyres[1]![0]!)) / 2; shape.frontZ = (tyres[0]![2]! + tyres[1]![2]!) / 2;
    shape.rearX = (Math.abs(tyres[2]![0]!) + Math.abs(tyres[3]![0]!)) / 2; shape.rearZ = (tyres[2]![2]! + tyres[3]![2]!) / 2;
  }
  if (!body.isEmpty() && body.max.z - body.min.z > 1 && body.max.x - body.min.x > .5) {
    shape.halfWidth = Math.max(-body.min.x, body.max.x); shape.rear = body.min.z; shape.front = body.max.z;
  }
  return shape;
}

/**
 * The car's dark mirror image in a wet road film: a road point darkens where its mirrored view ray meets the car's body
 * (a box: half width, half length, bottom and top above the road, m), softly at the silhouette (`soft`, m of the ray's
 * path through the box) and less the farther the ray runs (`fade` per m). How far the quad reaches toward a camera
 * (`reach`, m beyond the car's ends) bounds how long a mirror image can be.
 */
export const WET_MIRROR = { halfWidth: .8, halfLength: 2.05, bottom: .2, top: 1.25, soft: .35, fade: .12, reach: 8 } as const;

/**
 * Darkening (0..1) of the wet road at car-local ground point (x, z) seen from car-local `camera`: the mirrored view ray
 * through the car's body box (WET_MIRROR). Pure, for tests; the shader is the same.
 */
export function wetMirrorAt(x: number, z: number, camera: THREE.Vector3Like, strength = 1): number {
  const { halfWidth, halfLength, bottom, top, soft, fade } = WET_MIRROR;
  const p = [x, CONTACT_SHADOW.lift, z];
  const d = [x - camera.x, CONTACT_SHADOW.lift - camera.y, z - camera.z];
  const length = Math.hypot(d[0]!, d[1]!, d[2]!);
  if (!(length > 0) || d[1]! >= 0) return 0;
  const r = [d[0]! / length, -d[1]! / length, d[2]! / length];
  const lo = [-halfWidth, bottom, -halfLength], hi = [halfWidth, top, halfLength];
  let near = -Infinity, far = Infinity;
  for (let i = 0; i < 3; i++) {
    const inv = 1 / (Math.abs(r[i]!) > 1e-6 ? r[i]! : 1e-6);
    const a = (lo[i]! - p[i]!) * inv, b = (hi[i]! - p[i]!) * inv;
    near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
  }
  const through = far - Math.max(near, 0);
  if (through <= 0) return 0;
  return Math.max(0, Math.min(1, strength * smooth(0, soft, through) * Math.exp(-Math.max(near, 0) * fade)));
}

/** A tyre's contact shadow (0..1) at car-local ground point (x, z), from the tyre at (|x| `tx`, `tz`). */
function tyreAt(x: number, z: number, tx: number, tz: number): number {
  const { halfWidth, halfLength, reach } = CONTACT_SHADOW.tyre;
  return 1 - smooth(.6, reach, Math.hypot((Math.abs(x) - tx) / halfWidth, (z - tz) / halfLength));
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
  const under = 1 - smooth(-CONTACT_SHADOW.soft, CONTACT_SHADOW.soft * .4, undertrayDistance(x, z, shape));
  return Math.max(0, Math.min(1, strength * (1 - (1 - tyre) * (1 - under * CONTACT_SHADOW.under))));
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
  private readonly tyres: THREE.InstancedBufferAttribute;
  private readonly bodies: THREE.InstancedBufferAttribute;

  constructor(capacity = 8) {
    // One quad per car: the contact shadow under it, and room toward either end for its mirror image in a wet film.
    const geometry = new THREE.PlaneGeometry(2 * DEFAULT_SHADOW_SHAPE.halfWidth + 1.2, 2 * DEFAULT_SHADOW_SHAPE.front + 1 + WET_MIRROR.reach * 2);
    geometry.rotateX(-Math.PI / 2);
    this.tyres = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.bodies = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.tyres.setUsage(THREE.DynamicDrawUsage); this.bodies.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('shadowTyres', this.tyres); geometry.setAttribute('shadowBody', this.bodies);
    const { tyre, inset, soft, under } = CONTACT_SHADOW;
    const material = new THREE.ShaderMaterial({
      name: 'SORA real car contact shadows',
      uniforms: { shadowStrength: this.strength, mirrorStrength: this.mirror, glossStrength: this.gloss },
      vertexShader: /* glsl */ `
        attribute vec4 shadowTyres;
        attribute vec4 shadowBody;
        varying vec3 vLocal;
        varying vec3 vCamera;
        varying vec4 vTyres;
        varying vec4 vBody;
        void main() {
          vLocal = position; vTyres = shadowTyres; vBody = shadowBody;
          // The camera in the car's frame (the quad's instance transform is the car's ground pose).
          vCamera = (inverse(modelMatrix * instanceMatrix) * vec4(cameraPosition, 1.)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform float shadowStrength;
        uniform float mirrorStrength;
        uniform float glossStrength;
        varying vec3 vLocal;
        varying vec3 vCamera;
        varying vec4 vTyres;   // front |x|, front z, rear |x|, rear z
        varying vec4 vBody;    // half width, rear z, front z
        float wetMirror(vec3 p, vec3 eye) {
          vec3 d = p - eye;
          if (d.y >= 0.) return 0.;
          vec3 r = normalize(vec3(d.x, -d.y, d.z));
          vec3 inv = 1. / mix(r, vec3(1e-6), lessThan(abs(r), vec3(1e-6)));
          vec3 a = (vec3(${f(-WET_MIRROR.halfWidth)}, ${f(WET_MIRROR.bottom)}, ${f(-WET_MIRROR.halfLength)}) - p) * inv;
          vec3 b = (vec3(${f(WET_MIRROR.halfWidth)}, ${f(WET_MIRROR.top)}, ${f(WET_MIRROR.halfLength)}) - p) * inv;
          vec3 lo = min(a, b), hi = max(a, b);
          float near = max(lo.x, max(lo.y, lo.z)), far = min(hi.x, min(hi.y, hi.z));
          float through = far - max(near, 0.);
          return through <= 0. ? 0. : smoothstep(0., ${f(WET_MIRROR.soft)}, through) * exp(-max(near, 0.) * ${f(WET_MIRROR.fade)});
        }
        float tyreAt(vec2 p, vec2 tyre) {
          return 1. - smoothstep(.6, ${f(tyre.reach)}, length((vec2(abs(p.x), p.y) - tyre) / vec2(${f(tyre.halfWidth)}, ${f(tyre.halfLength)})));
        }
        void main() {
          vec2 p = vLocal.xz;
          float tyre = max(tyreAt(p, vTyres.xy), tyreAt(p, vTyres.zw));
          vec2 q = abs(p - vec2(0., (vBody.y + vBody.z) * .5)) - (vec2(vBody.x, (vBody.z - vBody.y) * .5) - ${f(inset + soft)});
          float outside = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - ${f(soft)};
          float under = 1. - smoothstep(${f(-soft)}, ${f(soft * .4)}, outside);
          float contact = clamp(shadowStrength * (1. - (1. - tyre) * (1. - under * ${f(under)})), 0., 1.);
          float mirror = mirrorStrength > 0. ? clamp(mirrorStrength * wetMirror(vec3(vLocal.x, ${f(CONTACT_SHADOW.lift)}, vLocal.z), vCamera), 0., 1.) : 0.;
          float occlusion = 1. - (1. - contact) * (1. - mirror);
          // The gloss the car hides: under its floor and tyres (a mirror there sees the dark undertray).
          float gloss = clamp(glossStrength * max(tyre, 1. - smoothstep(-.3, .05, outside)), 0., 1.);
          if (occlusion < .002 && gloss < .002) discard;
          gl_FragColor = vec4(vec3(occlusion), gloss);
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
    for (const car of cars) {
      if (!car.visible || n >= this.mesh.instanceMatrix.count) continue;
      let shape = this.shapes.get(car);
      if (!shape) { shape = measureShadowShape(car); this.shapes.set(car, shape); }
      car.matrixWorld.decompose(this.position, this.quaternion, this.scale);
      this.position.y += CONTACT_SHADOW.lift;
      this.tyres.setXYZW(n, shape.frontX, shape.frontZ, shape.rearX, shape.rearZ);
      this.bodies.setXYZW(n, shape.halfWidth, shape.rear, shape.front, 0);
      this.mesh.setMatrixAt(n++, this.matrix.compose(this.position, this.quaternion, this.one));
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.tyres.needsUpdate = true; this.bodies.needsUpdate = true;
  }

  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
