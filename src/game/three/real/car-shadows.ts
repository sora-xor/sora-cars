import * as THREE from 'three';

/**
 * Soft contact shadows under the cars in the real picture's world pass (round 26, CARS). The cars themselves are drawn
 * by the pixel layer, so the world pass never sees their bodies: without this the road under a car is as lit as the
 * road beside it and the car floats. One instanced draw of flat quads on the road, each a rounded-rectangle occlusion
 * a little larger than the car with a darker core between the wheels; it multiplies the colour beneath it and leaves
 * the target's alpha (the real picture's gloss channel) untouched, so wet reflections still reach the road under a car.
 */
export const CONTACT_SHADOW = {
  /** Half width and half length (m) of the occluder: an AE86 is 1.63 x 4.2 m. */
  halfWidth: 1.02, halfLength: 2.45,
  /** Softness (m) of the edge, and the core's share of the occlusion. */
  soft: .55, core: .55,
  /** Lift above the car's ground (m) and the depth-test offset. */
  lift: .03,
} as const;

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

/** Occlusion (0..1) of the contact shadow at a car-local ground point (x across, z along), pure for tests. */
export function contactShadowAt(x: number, z: number, strength = 1): number {
  const { halfWidth, halfLength, soft, core } = CONTACT_SHADOW;
  const qx = Math.abs(x) - (halfWidth - soft), qz = Math.abs(z) - (halfLength - soft);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
  const edge = 1 - smooth(-soft * .2, soft, outside);
  const inner = 1 - smooth(-soft * .9, 0, outside);
  return Math.max(0, Math.min(1, strength * ((1 - core) * edge + core * inner)));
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
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly quaternion = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);

  constructor(capacity = 8) {
    const { halfWidth, halfLength } = CONTACT_SHADOW;
    // One quad per car: the contact shadow around it, and room toward either end for its mirror image in a wet film.
    const geometry = new THREE.PlaneGeometry(Math.max(halfWidth * 2 + .4, WET_MIRROR.halfWidth * 2 + 1),
      Math.max(halfLength * 2 + .4, WET_MIRROR.halfLength * 2 + WET_MIRROR.reach * 2));
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.ShaderMaterial({
      name: 'SORA real car contact shadows',
      uniforms: { shadowStrength: this.strength, mirrorStrength: this.mirror },
      vertexShader: /* glsl */ `
        varying vec3 vLocal;
        varying vec3 vCamera;
        void main() {
          vLocal = position;
          // The camera in the car's frame (the quad's instance transform is the car's ground pose).
          vCamera = (inverse(modelMatrix * instanceMatrix) * vec4(cameraPosition, 1.)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform float shadowStrength;
        uniform float mirrorStrength;
        varying vec3 vLocal;
        varying vec3 vCamera;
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
        void main() {
          vec2 q = abs(vLocal.xz) - vec2(${f(halfWidth - CONTACT_SHADOW.soft)}, ${f(halfLength - CONTACT_SHADOW.soft)});
          float outside = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
          float edge = 1. - smoothstep(${f(-CONTACT_SHADOW.soft * .2)}, ${f(CONTACT_SHADOW.soft)}, outside);
          float inner = 1. - smoothstep(${f(-CONTACT_SHADOW.soft * .9)}, 0., outside);
          float contact = clamp(shadowStrength * (${f(1 - CONTACT_SHADOW.core)} * edge + ${f(CONTACT_SHADOW.core)} * inner), 0., 1.);
          float mirror = mirrorStrength > 0. ? clamp(mirrorStrength * wetMirror(vec3(vLocal.x, ${f(CONTACT_SHADOW.lift)}, vLocal.z), vCamera), 0., 1.) : 0.;
          float occlusion = 1. - (1. - contact) * (1. - mirror);
          if (occlusion < .002) discard;
          gl_FragColor = vec4(0., 0., 0., occlusion);
        }`,
      transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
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
  get active(): boolean { return this.strength.value > 0 || this.mirror.value > 0; }

  /** Follows the visible cars (their groups' world matrices are final for this frame). */
  update(cars: readonly THREE.Object3D[]): void {
    let n = 0;
    for (const car of cars) {
      if (!car.visible || n >= this.mesh.instanceMatrix.count) continue;
      car.matrixWorld.decompose(this.position, this.quaternion, this.scale);
      this.position.y += CONTACT_SHADOW.lift;
      this.mesh.setMatrixAt(n++, this.matrix.compose(this.position, this.quaternion, this.one));
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
