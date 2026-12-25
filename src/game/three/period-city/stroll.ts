import * as THREE from 'three';
import { walkerBatch } from './walker-detail';
import { komichiModel } from './komichi-model';
import { INDIGO, MAIKO, YUKATA } from './rainwear';
import { SPRITE_LADDER_ROWS } from './street-sprites';

const patterns = ['salaryman', 'office', 'trench', 'salaryman-rain', 'office-rain', 'trench-rain',
  'yukata', 'yukata-rain', 'sailor', 'sailor-rain', 'blouson', 'blouson-rain',
  'cardigan', 'cardigan-rain', 'jumper', 'jumper-rain',
  'oxford', 'pumps', 'kaban', 'handbag', 'slacks', 'grip', 'relaxed', 'carrying', 'kasa'] as const;
type Model = THREE.BufferGeometry;
export type Outfit = { coat?: Model; shoes?: Model; bag?: Model; slacks?: Model; grip?: Model;
  kasane?: boolean; knit?: boolean; obi?: boolean; relaxed?: Model; carrying?: Model; kasa?: Model };

// Kasane packs the obi with the printed robe. Keep the standard sash if
// the player still has a cached version of the cut without its binding.
const WRAP = -2, WIDE_TRIM = -3;
function includesObi(model: Model) {
  const cuts = model.getAttribute('_finish');
  if (!cuts) return false;
  for (let i = 0; i < cuts.count; i++) if (Math.floor(cuts.getZ(i) / 8) === WRAP) return true;
  return false;
}

/** These are actual replacements for the coarse cloth, down to the elbow
 * joints. Traditional parasols keep their paper gores and bamboo ribs. */
function select(name: string, parts: Map<string, Model>): Outfit | undefined {
  const role = name.replace(/^umbrella-/, '').replace(/^woman$/, 'shopper');
  const ladies = /^(shopper|office-lady|housewife|obaachan)$/.test(role);
  const mens = /^(salaryman|trench|old-man|police|drunk|schoolboy)$/.test(role);
  const rain = name.startsWith('umbrella-');
  const grip = rain ? parts.get('grip') : undefined;
  const kasa = rain && !/maiko|yukata/.test(role) ? parts.get('kasa') : undefined;
  const carrying = /school|salaryman|office-lady|shopper/.test(role) ? parts.get('carrying') : undefined;
  const relaxed = !rain || !carrying ? parts.get('relaxed') : undefined;
  const kasane = /yukata|maiko/.test(role) ? 'yukata' : /schoolgirl|sukeban/.test(role) ? 'sailor'
    : /^(youth|denim|dock|tourist)$/.test(role) ? 'blouson' : undefined;
  const knit = /^(shopper|housewife|obaachan)$/.test(role) ? 'cardigan' : role === 'old-man' ? 'jumper' : undefined;
  const cut = knit ?? kasane ?? (role === 'office-lady' ? 'office' : role);
  const coat = parts.get(cut + (rain ? '-rain' : ''));
  const obi = kasane === 'yukata' && coat !== undefined && includesObi(coat);
  const slacks = mens || kasane === 'blouson' ? parts.get('slacks') : undefined;
  const shoes = ladies ? parts.get('pumps') : mens ? parts.get('oxford') : undefined;
  const bag = /^(salaryman|schoolboy)$/.test(role) ? parts.get('kaban')
    : /^(office-lady|shopper)$/.test(role) ? parts.get('handbag') : undefined;
  if (coat || shoes || bag || slacks || grip || relaxed || carrying || kasa)
    return { coat, shoes, bag, slacks, grip, relaxed, carrying, kasa, obi, kasane: !!kasane, knit: !!(knit && coat) };
}

/** See art/komichi/build.py. _finish.z stores layer and signed dye
 * together, leaving _surface free for all three pattern coordinates. */
export function sewOutfit(parts: Outfit, positions: number[], indices: number[], colors: number[],
  surface: number[], patterns: number[], trousers: number, suit: boolean,
  wrist: number, satchel: boolean, rain: boolean, vinyl: boolean, jacket: number, textile: number) {
  type Attribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  const seams: { start: number; normal: Attribute; mirror: number; waist?: Attribute }[] = [];
  const tint = new THREE.Color(trousers);
  const shell = new THREE.Color(jacket);
  const wool = new THREE.Color(0x293347);
  // The bag hand is already sculpted on the left. For an empty
  // left hand reflect the relaxed right cut, including the winding.
  function sew(model?: Model, dx = 0, mirror = 1) {
    if (!model) return;
    const { position: p, color: c, _finish: f, _surface: s } = model.attributes;
    const start = positions.length / 3;
    // Kasane keeps the main fabric undyed so each tourist's kit and
    // each printed cotton can share the same cut.
    const tailored = (parts.kasane || parts.knit) && model === parts.coat;
    const robe = parts.obi && tailored;
    const narrow = robe && textile === INDIGO;
    const silk = robe ? new THREE.Color(narrow ? 0x50617a : textile === MAIKO ? 0xf7b753 : 0x90b39a) : undefined;
    seams.push({ start, normal: model.getAttribute('normal'), mirror, waist: narrow ? f : undefined });
    for (let i = 0; i < p!.count; i++) {
      const packed = Math.round(f!.getZ(i)), patch = Math.floor(packed / 8);
      const sash = robe && (patch === WRAP || patch === WIDE_TRIM);
      const layer = sash ? -1 : tailored && (patch === 0 || patch === YUKATA) ? textile : patch;
      const joint = mirror * Math.round(f!.getX(i));
      const y = p!.getY(i);
      // The men's yukata is cut wider at the wrist. Leave the shoulder
      // seam and the fixed parasol hand where they were fitted.
      const ease = tailored && patch === YUKATA && Math.abs(joint) === 2
        ? Math.sign(joint) * (wrist - .172) * THREE.MathUtils.smoothstep(1.35 - y, 0, .37) : 0;
      // Tie the narrower men's obi low on the hips. Its upper edge
      // sits below the ribcage, where the robe is a little wider.
      if (narrow && sash) positions.push(p!.getX(i) * 1.055, .955 + .56 * (y - 1.064), p!.getZ(i) * 1.065);
      else positions.push(dx + mirror * p!.getX(i) + ease, y, p!.getZ(i));
      const leg = model === parts.slacks && layer === 9;
      if (tailored && patch >= 0 && patch <= 8)
        colors.push(c!.getX(i)*shell.r, c!.getY(i)*shell.g, c!.getZ(i)*shell.b);
      else if (silk && patch === WRAP)
        colors.push(c!.getX(i)*silk.r, c!.getY(i)*silk.g, c!.getZ(i)*silk.b);
      else if (leg) colors.push(c!.getX(i)*tint.r/wool.r, c!.getY(i)*tint.g/wool.g, c!.getZ(i)*tint.b/wool.b);
      else colors.push(c!.getX(i), c!.getY(i), c!.getZ(i));
      // The collar already has contact shadows from the Blender bake.
      // The head is attached separately. Match the shade cast by its jaw
      // in walkers.ts on the upper buttons and linen at the throat.
      if (parts.knit && tailored && joint === 0 && y >= 1.22) {
        const chin = (y - 1.474) ** 2 + p!.getX(i) ** 2 + (p!.getZ(i) - .061) ** 2;
        const shade = 1 - .64 * Math.max(0, 1 - chin / .036);
        for (let k = 1; k <= 3; k++) colors[colors.length - k] *= shade;
      }
      const clear = model === parts.kasa && layer === 24 && vinyl;
      surface.push(joint, clear ? .23 : f!.getY(i), leg ? +suit : packed - patch * 8 - 2, layer);
      patterns.push(s!.getX(i), s!.getY(i), clear ? 1 : s!.getZ(i));
    }
    const triangles = model.index!;
    for (let i = 0; i < triangles.count; i += 3) {
      // Only the wider sash carries a butterfly bow and braided cord.
      if (narrow && Math.floor(f!.getZ(triangles.getX(i)) / 8) === WIDE_TRIM) continue;
      indices.push(start + triangles.getX(i), start + triangles.getX(i + (mirror < 0 ? 2 : 1)),
        start + triangles.getX(i + (mirror < 0 ? 1 : 2)));
    }
  }
  for (const model of [parts.coat, parts.shoes, parts.bag, parts.slacks, parts.grip, parts.kasa]) sew(model);
  if (!rain) sew(parts.relaxed, wrist);
  if (satchel) sew(parts.carrying, -wrist);
  else sew(parts.relaxed, -wrist, -1);
  // Preserve the sculpted normals across split materials, including
  // the webs, knuckles, nail beds and continuous rolls of the lapels.
  return (target: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
    const n = new THREE.Vector3();
    for (const { start, normal, mirror, waist } of seams) for (let i = 0; i < normal.count; i++) {
      n.set(mirror * normal.getX(i), normal.getY(i), normal.getZ(i));
      // Inverse transpose of the fit above keeps the slanted satin
      // edges facing the light after compressing the men's wrap.
      if (waist && Math.floor(waist.getZ(i) / 8) === WRAP)
        n.set(n.x / 1.055, n.y / .56, n.z / 1.065).normalize();
      target.setXYZ(start + i, n.x, n.y, n.z);
    }
  };
}

/** Retain the 16-bit main crowd. Each distinct near outfit is stitched
 * once, then shared between the rain/dry cast's corresponding card rows. */
export class CloseOutfits {
  private ids = new Map<number, number>();
  private batch?: THREE.BatchedMesh;
  private count = 0;

  async prepare(parent: THREE.BatchedMesh, ids: number[], load: typeof komichiModel,
    dress: (name: string, parts: Outfit, kit: number) => Model) {
    const controller = new AbortController();
    const dispose = () => {
      controller.abort();
      this.batch?.removeFromParent();
      this.batch?.dispose();
      this.batch = undefined;
      this.ids.clear();
      parent.geometry.removeEventListener('dispose', dispose);
    };
    parent.geometry.addEventListener('dispose', dispose);
    const parts = new Map<string, Model>(), bodies = new Map<number, Model>();
    try {
      await Promise.all(patterns.map(async key => {
        try {
          parts.set(key, await load(key, controller.signal));
        } catch (error) {
          if (!controller.signal.aborted) console.warn('Keeping original pedestrian detail', key, error);
        }
      }));
      if (controller.signal.aborted || !parts.size) return;
      let vertices = 0, indices = 0;
      ids.forEach((id, row) => {
        const kit = Math.max(0, row - SPRITE_LADDER_ROWS.length + 1);
        const { name, layout } = SPRITE_LADDER_ROWS[row] ?? { name: 'tourist', layout: 'walker' };
        if (layout !== 'walker' || id < 0 || bodies.has(id)) return;
        const outfit = select(name, parts);
        if (!outfit) return;
        const body = dress(name, outfit, kit);
        vertices += body.getAttribute('position').count;
        indices += body.index!.count;
        bodies.set(id, body);
      });
      if (!vertices) return;
      const batch = this.batch = walkerBatch('coat', parent.maxInstanceCount, vertices, indices, parent.material);
      batch.name = 'Komichi / commuters';
      batch.customDepthMaterial = parent.customDepthMaterial;
      batch.receiveShadow = true; // StreetWalkers reuses the lighter outfit in shadow maps.
      batch.frustumCulled = batch.sortObjects = false;
      for (const [id, body] of bodies) this.ids.set(id, batch.addGeometry(body));
      batch.setColorAt(batch.addInstance(0), new THREE.Vector4());
      batch.setVisibleAt(0, false);
      parent.add(batch);
    } catch (error) {
      dispose();
      console.warn('Keeping original pedestrian wardrobe', error);
    } finally {
      for (const body of bodies.values()) body.dispose();
      for (const part of parts.values()) part.dispose();
    }
  }

  place(id: number, slot: number, matrix: THREE.Matrix4, pose: THREE.Vector4) {
    const batch = this.batch, cut = this.ids.get(id);
    if (!batch || cut === undefined) return false;
    if (slot >= batch.instanceCount) batch.addInstance(cut);
    else { batch.setGeometryIdAt(slot, cut); batch.setVisibleAt(slot, true); }
    batch.setMatrixAt(slot, matrix);
    batch.setColorAt(slot, pose);
    return true;
  }

  finish(used: number) {
    for (let i = used; i < this.count; i++) this.batch?.setVisibleAt(i, false);
    this.count = used;
  }
}
