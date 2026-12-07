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

/** Occlusion (0..1) of the contact shadow at a car-local ground point (x across, z along), pure for tests. */
export function contactShadowAt(x: number, z: number, strength = 1): number {
  const { halfWidth, halfLength, soft, core } = CONTACT_SHADOW;
  const qx = Math.abs(x) - (halfWidth - soft), qz = Math.abs(z) - (halfLength - soft);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
  const edge = 1 - smooth(-soft, soft * .6, outside);
  const inner = 1 - smooth(-soft * 1.6, 0, outside);
  return Math.max(0, Math.min(1, strength * ((1 - core) * edge + core * inner)));
}
function smooth(a: number, b: number, x: number): number {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

export class CarContactShadows {
  readonly mesh: THREE.InstancedMesh;
  private readonly strength = { value: .7 };
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly quaternion = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);

  constructor(capacity = 8) {
    const { halfWidth, halfLength } = CONTACT_SHADOW;
    const geometry = new THREE.PlaneGeometry(halfWidth * 2 + .4, halfLength * 2 + .4);
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.ShaderMaterial({
      name: 'SORA real car contact shadows',
      uniforms: { shadowStrength: this.strength },
      vertexShader: /* glsl */ `
        varying vec2 vLocal;
        void main() {
          vLocal = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform float shadowStrength;
        varying vec2 vLocal;
        void main() {
          vec2 q = abs(vLocal) - vec2(${(halfWidth - CONTACT_SHADOW.soft).toFixed(3)}, ${(halfLength - CONTACT_SHADOW.soft).toFixed(3)});
          float outside = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
          float edge = 1. - smoothstep(${(-CONTACT_SHADOW.soft).toFixed(3)}, ${(CONTACT_SHADOW.soft * .6).toFixed(3)}, outside);
          float inner = 1. - smoothstep(${(-CONTACT_SHADOW.soft * 1.6).toFixed(3)}, 0., outside);
          float occlusion = clamp(shadowStrength * (${(1 - CONTACT_SHADOW.core).toFixed(3)} * edge + ${CONTACT_SHADOW.core.toFixed(3)} * inner), 0., 1.);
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
