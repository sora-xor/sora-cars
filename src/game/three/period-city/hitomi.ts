import * as THREE from 'three';
import { walkerBatch } from './walker-detail';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { decodeModel } from './baked-model';
import { combHair } from './hane';

// Bits 0..12 hold dye, shop light and canopy. Bit 13 hides just the
// distant face when the close portrait is present in the companion batch.
export const PORTRAIT_BIT = 8192;

export async function loadFace(signal: AbortSignal) {
  const response = await fetch(import.meta.env.BASE_URL + 'assets/models/hitomi/face.glb', { signal });
  if (!response.ok) throw new Error('face.glb: ' + response.status);
  return decodeModel(await response.arrayBuffer());
}

type Cut = { joint: number; group: number; patch: number; hairline: number[] };

/** Fit the portrait under the existing hair, including the particular
 * parting and nape of this cut. Joint 7 follows the bicycle saddle. */
export function portraitProfile(body: THREE.BufferGeometry): Cut {
  return profile(body).cut;
}

function profile(body: THREE.BufferGeometry) {
  const cloth = body.getAttribute('garment'), p = body.getAttribute('position');
  let face = 0;
  while (face < cloth.count && cloth.getW(face) < 48) face++;
  let hair = face;
  while (hair < cloth.count && !(cloth.getW(hair) >= 12 && cloth.getW(hair) <= 15)) hair++;
  if (hair + 160 > cloth.count) throw Error('Portrait has no matching hairline');
  const cut = { joint: cloth.getX(face), group: cloth.getZ(face), patch: cloth.getW(face),
    hairline: Array.from({ length: 20 }, (_, i) => p.getY(hair + i)) };
  return { cut, hair };
}

// Same order as the five casts in Nagisa. The nape separates the two
// long cuts, whose temple shadows fall on opposite sides of the cheek.
export const BOB = 2, PART = 1;
export function portraitStyle({ patch, hairline }: Cut) {
  if (patch === 54 || patch === 62) return 4;
  if (patch >= 56) return hairline[10]! < 1.43 ? BOB : 3;
  return hairline[0]! > 1.637 ? PART : 0;
}

function fit(model: THREE.BufferGeometry, cut: Cut) {
  const { joint, group, patch, hairline } = cut;
  const style = portraitStyle(cut);
  const masks = model.getAttribute('_surface');
  const p = model.getAttribute('position'), skin = model.getAttribute('color'), keys = model.getAttribute('_finish');
  const positions = new Float32Array(p.count * 3), color = new Float32Array(p.count * 3);
  const pattern = new Float32Array(p.count * 3), garment = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let y = p.getY(i) + 1.578;
    // Only supporters have an inset mouth. Close the half-millimetre
    // opening on everyone else while retaining the separate lip normals.
    // Include the rounding of the compressed seam. Its lower edge
    // decodes up to .36 mm below the centre, still well clear of the
    // next full row at .85 mm.
    if (group !== 2 && Math.abs(y - 1.51) < .00045 && Math.abs(x) < .027 && z > .102) y = 1.51;
    const a = Math.atan2(x * 1.16, z - .013) * 10 / Math.PI + 20;
    const j = Math.floor(a);
    const brow = THREE.MathUtils.lerp(hairline[j % 20]!, hairline[(j + 1) % 20]!, a - j);
    positions.set([x, y, z], i * 3);
    color.set([skin.getX(i), skin.getY(i), skin.getZ(i)], i * 3);
    // The face has a constant roughness. Reuse its channel for four
    // six-bit light samples, exact in a float32. The two extra cuts are
    // the supporter variants, selected per instance in the vertex shader.
    // Zero tags a lash. Legacy heads retain their positive roughness.
    let finish = .68;
    if (masks) {
      const pair = masks.getComponent(i, style >> 1);
      const regular = (pair >> (6 * (style & 1))) & 63;
      const bob = group === 2 ? masks.getY(i) & 63 : 0;
      const part = group === 2 ? masks.getX(i) >> 6 : 0;
      const cavity = Math.round(keys.getZ(i) * 63);
      finish = cavity < 0 ? 0 : -1 - (regular | bob << 6 | part << 12 | cavity << 18);
    }
    garment.set([joint, finish, group, patch], i * 4);
    pattern.set([brow - y, keys.getX(i), keys.getY(i)], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', model.getAttribute('normal'));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.setAttribute('garment', new THREE.BufferAttribute(garment, 4));
  geometry.setAttribute('pattern', new THREE.BufferAttribute(pattern, 3));
  geometry.setIndex(model.index);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.56, 0), .59);
  return geometry;
}

/** One additional batched draw within the first few car lengths. Bodies
 * sharing a face and haircut also share its vertex and index ranges. */
export class StreetPortraits {
  private ids: number[] = [];
  private mesh?: THREE.BatchedMesh;
  private count = 0;

  async prepare(parent: THREE.BatchedMesh, bodies: (THREE.BufferGeometry | null)[], ids: number[], load: typeof loadFace) {
    const controller = new AbortController();
    const dispose = () => {
      controller.abort();
      this.mesh?.removeFromParent();
      this.mesh?.dispose();
      this.mesh = undefined;
      parent.geometry.removeEventListener('dispose', dispose);
    };
    parent.geometry.addEventListener('dispose', dispose);
    let model: THREE.BufferGeometry | undefined;
    try {
      const cuts = new Map<string, { cut: Cut; body: THREE.BufferGeometry; hair: number }>();
      const keys = new Map<number, string>();
      bodies.forEach((body, i) => {
        if (!body) return;
        const { cut, hair } = profile(body), key = JSON.stringify(cut);
        cuts.set(key, { cut, body, hair });
        keys.set(ids[i]!, key);
      });
      model = await load(controller.signal);
      if (controller.signal.aborted) return;
      const p = model.getAttribute('position');
      if (!model.index || !p || ['color', 'normal', '_finish'].some(k => model!.getAttribute(k)?.count !== p.count)) {
        throw Error('Incomplete portrait');
      }
      const masks = model.getAttribute('_surface');
      if (masks && (masks.itemSize !== 3 || masks.count !== p.count)) throw Error('Incomplete forehead lighting');
      // Keep the fallback locks in the close draw with the portrait
      // until the full haircut is ready, including during streaming.
      const heads = new Map<string, THREE.BufferGeometry>();
      let vertices = 0, indices = 0;
      for (const [key, { cut, body, hair }] of cuts) {
        const face = fit(model, cut), locks = combHair(body, hair);
        const head = mergeGeometries([face, locks]);
        face.dispose();
        locks.dispose();
        if (!head) throw Error('Portrait cut mismatch');
        head.boundingSphere = face.boundingSphere;
        heads.set(key, head);
        vertices += head.getAttribute('position').count;
        indices += head.index!.count;
      }
      const mesh = this.mesh = walkerBatch('face', parent.maxInstanceCount, vertices, indices, parent.material);
      mesh.name = 'Hitomi / street portraits';
      mesh.customDepthMaterial = parent.customDepthMaterial;
      mesh.frustumCulled = mesh.sortObjects = false;
      mesh.receiveShadow = true; // The base head casts in the shared pose.
      const lookup = new Map<string, number>();
      for (const [key, head] of heads) {
        lookup.set(key, mesh.addGeometry(head));
        head.dispose();
      }
      for (const [id, key] of keys) this.ids[id] = lookup.get(key)!;
      mesh.setColorAt(mesh.addInstance(0), new THREE.Vector4());
      mesh.setVisibleAt(0, false);
      parent.add(mesh);
    } catch (error) {
      if (!controller.signal.aborted) console.warn('Keeping the original street portraits', error);
      dispose();
    } finally {
      model?.dispose();
    }
  }

  has(body: number) {
    return !!this.mesh && this.ids[body] !== undefined;
  }

  place(body: number, slot: number, matrix: THREE.Matrix4, pose: THREE.Vector4) {
    const mesh = this.mesh, id = this.ids[body];
    if (!mesh || id === undefined) return false;
    if (slot >= mesh.instanceCount) mesh.addInstance(id);
    else { mesh.setGeometryIdAt(slot, id); mesh.setVisibleAt(slot, true); }
    mesh.setMatrixAt(slot, matrix);
    mesh.setColorAt(slot, pose);
    return true;
  }

  finish(used: number) {
    for (let i = used; i < this.count; i++) this.mesh?.setVisibleAt(i, false);
    this.count = used;
  }
}
