import * as THREE from 'three';
import { barkThin, natureUniforms } from './nature-trees';

// One template box for a crown and its trunk. WIND_GLSL pulls the outer
// tiers inward and lowers them by at most .65 m. The Ha transition mixes
// the result toward the shoot socket, which can be outside the leaf card.
function treeEnvelope(crown: THREE.BufferGeometry, bark: THREE.BufferGeometry) {
  const box = new THREE.Box3().setFromBufferAttribute(crown.getAttribute('position') as THREE.BufferAttribute);
  box.union(new THREE.Box3().setFromBufferAttribute(bark.getAttribute('position') as THREE.BufferAttribute));
  box.expandByPoint(new THREE.Vector3());
  box.min.y -= .65;
  box.max.y += .26;
  const socket = crown.getAttribute('haSite'), tip = new THREE.Vector3();
  if (socket) for (let i = 0; i < socket.count; i++) {
    if (socket.getW(i) < 0) box.expandByPoint(tip.fromBufferAttribute(socket, i).multiplyScalar(32));
  }
  const tube = bark.getAttribute('natureBarkRadius');
  let radius = 0;
  for (let i = 0; i < tube.count; i++) radius = Math.max(radius, tube.getX(i));
  return { x: Math.max(-box.min.x, box.max.x), z: Math.max(-box.min.z, box.max.z),
    y: (box.max.y - box.min.y) * .5, centre: (box.max.y + box.min.y) * .5, radius };
}

/** Compact a matched crown/trunk pair just for one colour view. Keep the
 * full planting for the nearby shoot generator and every subsequent lens.
 * The GPU buffer stays attached to the same attribute and VAO. */
export class ForestView {
  private readonly envelope;
  private readonly fields;
  private readonly slots: Uint16Array;
  private full = 0;
  private readonly clip = new THREE.Matrix4();
  private readonly view = new THREE.Frustum();

  constructor(private readonly crown: THREE.InstancedMesh, private readonly bark: THREE.InstancedMesh,
    tint: THREE.InstancedBufferAttribute, lamp: THREE.InstancedBufferAttribute) {
    this.envelope = treeEnvelope(crown.geometry, bark.geometry);
    this.slots = new Uint16Array(crown.instanceMatrix.count);
    this.fields = [crown.instanceMatrix, tint, lamp].map(attribute => ({
      attribute, original: attribute.array, compact: new Float32Array(attribute.array.length),
    }));
  }

  begin(camera: THREE.Camera) {
    const { crown, bark, envelope, slots } = this;
    if (!crown.count || !crown.visible || !bark.visible || crown.count !== bark.count ||
        !crown.matrixWorld.equals(bark.matrixWorld)) return;
    this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(crown.matrixWorld);
    this.view.setFromProjectionMatrix(this.clip, camera.coordinateSystem, camera.reversedDepth);
    // BARK_THIN_GLSL changes a tube's radius by at most its full radius
    // or pixels / cut times that radius. Below cut it contracts to zero.
    const pixels = barkThin.pixels.value, cut = barkThin.cut.value;
    if (!(cut > 0)) return;
    const limb = pixels > 0 ? envelope.radius * Math.max(1, pixels / cut) : 0;
    // Max bend 1.6, combined sway amplitude .9 and leaf flutter .018 m.
    const extra = limb + 1.6 * (.075 * .9 + .018) * Math.abs(natureUniforms.natureWind.value);
    const dx = envelope.x + extra, dy = envelope.y + extra, dz = envelope.z + extra;
    const m = crown.instanceMatrix.array, planes = this.view.planes;
    let kept = 0;
    trees: for (let i = 0, at = 0; i < crown.count; i++, at += 16) {
      const x = m[at+12] + envelope.centre * m[at+4];
      const y = m[at+13] + envelope.centre * m[at+5];
      const z = m[at+14] + envelope.centre * m[at+6];
      // Project all three half-axes, including the cedar's lean. Leave
      // room for float32 arithmetic at the far end of a mountain course.
      const ex = Math.abs(m[at]) * dx + Math.abs(m[at+4]) * dy + Math.abs(m[at+8]) * dz + .025;
      const ey = Math.abs(m[at+1]) * dx + Math.abs(m[at+5]) * dy + Math.abs(m[at+9]) * dz + .025;
      const ez = Math.abs(m[at+2]) * dx + Math.abs(m[at+6]) * dy + Math.abs(m[at+10]) * dz + .025;
      for (let j = 0; j < 6; j++) {
        const { normal: n, constant } = planes[j]!;
        if (n.x*x + n.y*y + n.z*z + constant + Math.abs(n.x)*ex + Math.abs(n.y)*ey + Math.abs(n.z)*ez < 0)
          continue trees;
      }
      slots[kept++] = i;
    }
    if (kept === crown.count) return;
    // Three sorts by the original instance bounds, even for unculled rows.
    if (!crown.boundingSphere) crown.computeBoundingSphere();
    if (!bark.boundingSphere) bark.computeBoundingSphere();
    this.full = crown.count;
    crown.count = bark.count = kept;
    if (!kept) { crown.visible = bark.visible = false; return; }
    if (slots[kept - 1] === kept - 1) return; // Already a prefix.
    for (const { attribute, original, compact } of this.fields) {
      const stride = attribute.itemSize;
      let out = 0;
      for (let i = 0; i < kept; i++) {
        const start = slots[i] * stride;
        for (let j = start; j < start + stride; j++) compact[out++] = original[j];
      }
      attribute.array = compact;
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, out);
      attribute.needsUpdate = true;
    }
  }

  end() {
    if (!this.full) return;
    this.crown.visible = this.bark.visible = true;
    this.crown.count = this.bark.count = this.full;
    for (const { attribute, original } of this.fields) {
      if (attribute.array === original) continue;
      attribute.array = original;
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.full * attribute.itemSize);
      attribute.needsUpdate = true;
    }
    this.full = 0;
  }
}
