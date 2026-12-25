import * as THREE from 'three';
import { walkerBatch } from './walker-detail';
import { decodeModel } from './baked-model';
import { BOB, PART, PORTRAIT_BIT, portraitProfile, portraitStyle } from './hitomi';
import { combDirections, combGuides, splitEnds } from './kirie';
import { fitAuricles } from './auricle';

// The bit above the close face flag replaces coarse hair and ears only
// when the salon batch owns a slot. The remaining dye bits are unchanged.
export const GROOM_BIT = 16384;

export async function loadGroom(signal: AbortSignal) {
  const response = await fetch(import.meta.env.BASE_URL + 'assets/models/nagisa/groom.glb', { signal });
  if (!response.ok) throw Error('groom.glb: ' + response.status);
  return decodeModel(await response.arrayBuffer());
}

type Profile = ReturnType<typeof portraitProfile>;
type Selection = { regular: number; bob?: number; sweep?: number };
const EARS = 5;
const patches = [14, 12, 13, 13, 15];

/** The five sculptures and one pair of ears share a single meshopt
 * asset. Extract each style and fit it to the corresponding pose once. */
function groom(model: THREE.BufferGeometry, cut: number, { group, patch, joint }: Profile,
  { point, layer, guides }: ReturnType<typeof combGuides>) {
  const p = model.getAttribute('position'), n = model.getAttribute('normal');
  const ink = model.getAttribute('color'), tag = model.getAttribute('_finish'), uv = model.getAttribute('_surface');
  const positions: number[] = [], normals: number[] = [], colors: number[] = [];
  const garment: number[] = [], pattern: number[] = [], indices: number[] = [];
  const lookup = new Int32Array(p.count).fill(-1);
  let earCount = 0;
  for (let i = 0; i < p.count; i++) {
    const id = tag.getX(i), ear = id === EARS;
    if ((id !== cut && !ear) || point[i] !== i) continue;
    if (ear) earCount++;
    lookup[i] = positions.length / 3;
    positions.push(p.getX(i), p.getY(i) + 1.578, p.getZ(i));
    normals.push(n.getX(i), n.getY(i), n.getZ(i));
    colors.push(ink.getX(i), ink.getY(i), ink.getZ(i));
    // Let the narrow overlying strands catch a finer highlight than
    // the volume below them. Keep the portrait ID in the fractional part.
    const roughness = (ear ? .71 : .64 - .105 * uv.getZ(i)) + .14 * tag.getY(i);
    garment.push(joint, roughness, group, ear ? 20 : patches[cut]!);
    pattern.push(uv.getX(i), uv.getY(i), ear ? uv.getZ(i) : 1 + layer[i]! + patch / 64);
  }
  if (!earCount || earCount === positions.length / 3) throw Error('Incomplete hairstyle');
  const index = model.index!;
  for (let k = 0; k < index.count; k += 3) {
    const a = lookup[point[index.getX(k)]!]!;
    if (a < 0) continue;
    const b = lookup[point[index.getX(k + 1)]!]!, c = lookup[point[index.getX(k + 2)]!]!;
    if (b < 0 || c < 0) throw Error('Crossed hairstyle triangle');
    if (a !== b && b !== c && a !== c) indices.push(a, b, c);
  }
  splitEnds({ positions, normals, colors, garment, pattern, indices }, guides[cut]!, lookup);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('garment', new THREE.Float32BufferAttribute(garment, 4));
  geometry.setAttribute('pattern', new THREE.Float32BufferAttribute(pattern, 3));
  geometry.setIndex(indices);
  combDirections(geometry);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.56, 0), .59);
  return geometry;
}

export class StreetSalon {
  private readonly cuts: Selection[] = [];
  private batch?: THREE.BatchedMesh;
  private count = 0;
  private readonly pose = new THREE.Vector4();

  async prepare(parent: THREE.BatchedMesh, bodies: (THREE.BufferGeometry | null)[], ids: number[], load: typeof loadGroom) {
    const controller = new AbortController();
    const dispose = () => {
      controller.abort();
      this.batch?.removeFromParent();
      this.batch?.dispose();
      this.batch = undefined;
      parent.geometry.removeEventListener('dispose', dispose);
    };
    parent.geometry.addEventListener('dispose', dispose);
    let model: THREE.BufferGeometry | undefined;
    const parts: THREE.BufferGeometry[] = [];
    try {
      const profiles = bodies.map(body => body && portraitProfile(body));
      model = await load(controller.signal);
      if (controller.signal.aborted) return;
      const p = model.getAttribute('position');
      if (!model.index || !p || ['normal', 'color', '_finish', '_surface'].some(name => {
        const attr = model!.getAttribute(name);
        return !attr || attr.count !== p.count || attr.itemSize < 3;
      })) throw Error('Missing salon attributes');
      fitAuricles(model, EARS);
      const shared = new Map<string, number>(), comb = combGuides(model, EARS);
      const add = (profile: Profile, styleId: number) => {
        const key = [profile.patch, profile.group, profile.joint, styleId].join('/');
        if (!shared.has(key)) shared.set(key, parts.push(groom(model!, styleId, profile, comb)) - 1);
        return shared.get(key)!;
      };
      profiles.forEach((profile, i) => {
        if (!profile) return;
        const regular = add(profile, portraitStyle(profile));
        this.cuts[ids[i]!] = profile.group === 2
          ? { regular, bob: add(profile, BOB), sweep: add(profile, PART) } : { regular };
      });
      const batch = this.batch = walkerBatch('hair', parent.maxInstanceCount,
        parts.reduce((total, part) => total + part.getAttribute('position').count, 0),
        parts.reduce((total, part) => total + part.index!.count, 0), parent.material);
      batch.name = 'Nagisa / salon';
      batch.customDepthMaterial = parent.customDepthMaterial;
      batch.receiveShadow = true; // The base hairstyle casts in the shared pose.
      batch.frustumCulled = batch.sortObjects = false;
      for (const part of parts) batch.addGeometry(part);
      batch.setColorAt(batch.addInstance(0), new THREE.Vector4());
      batch.setVisibleAt(0, false);
      parent.add(batch);
    } catch (error) {
      if (!controller.signal.aborted) console.warn('Keeping the original hair and ears', error);
      dispose();
    } finally {
      model?.dispose();
      for (const part of parts) part.dispose();
    }
  }

  place(body: number, slot: number, matrix: THREE.Matrix4, pose: THREE.Vector4, fine = false) {
    const batch = this.batch, cut = this.cuts[body];
    if (!batch || !cut) return false;
    let id = cut.regular;
    if (cut.bob !== undefined) {
      // Match the shader's persistent supporter casting from the vertical
      // axis after the matrix has been rounded to the GPU texture format.
      const cast = Math.fround(Math.fround(71.27) * Math.fround(matrix.elements[5])) % 1;
      id = cast < .38 ? cut.bob : cast > .78 ? cut.sweep! : cut.regular;
    }
    if (slot >= batch.instanceCount) batch.addInstance(id);
    else { batch.setGeometryIdAt(slot, id); batch.setVisibleAt(slot, true); }
    batch.setMatrixAt(slot, matrix);
    // Within this batch the portrait bit changes only the overlapping
    // waves. The foundation, ears and pinned roll stay in place.
    this.pose.copy(pose).w += fine ? PORTRAIT_BIT : 0;
    batch.setColorAt(slot, this.pose);
    return true;
  }

  finish(used: number) {
    for (let i = used; i < this.count; i++) this.batch?.setVisibleAt(i, false);
    this.count = used;
  }
}
