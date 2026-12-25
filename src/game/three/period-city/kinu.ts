import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wetEyes, type loadOrbits } from './shizuku';
import * as THREE from 'three';
import { decodeModel } from './baked-model';
import { BOB, PART, PORTRAIT_BIT, portraitProfile, portraitStyle } from './hitomi';
import { combDirections } from './kirie';
import { GROOM_BIT } from './nagisa';
import { walkerBatch } from './walker-detail';

export async function loadFilaments(signal: AbortSignal) {
  const response = await fetch(import.meta.env.BASE_URL + 'assets/models/kinu/filaments.glb', { signal });
  if (!response.ok) throw Error('filaments.glb: ' + response.status);
  return decodeModel(await response.arrayBuffer());
}

// Five cuts, a pair of eyebrows for each of the sixteen atlas portraits
// and one set of eyelashes. Every stance uses the very same curves.
const PATCH = [14, 12, 13, 13, 15];
const LASHES = 21;

// On the free shafts a small variation in roughness around .50 also
// records the sideways bow. Apply it in rest space before the cap,
// headband, turn and nod, including in the depth pass.
export const KINU_SWEEP = /* glsl */ `
    if (styled && bobbed && (withBand || withCap)) {
      // Draw the whole bob back where it would otherwise cut across
      // the ear. Carry the base, raised waves and flyaways together.
      float sideLock = smoothstep(.044,.072,abs(position.x));
      float under = smoothstep(1.481,1.526,position.y) * (1.-smoothstep(1.562,1.592,position.y));
      float overEar = smoothstep(-.028,.003,position.z) * (1.-smoothstep(.054,.082,position.z));
      float drawBack = sideLock * under * overEar;
      posed.x *= 1.-.187*drawBack;
      posed.z -= .016*drawBack;
    }
    if (fineHair && styled && pattern.z > 5.5) {
      vec2 across = vec2(position.z - .011, -position.x);
      // Behind the ear the loose ends turn in towards the nape.
      // Break their silhouette as well as their spacing in profile.
      across.x -= .061 * (1.-smoothstep(.0,.075,abs(position.z+.013)));
      float bow = .04 * (garment.y - .5);
      posed.xz += across * (bow * inversesqrt(max(.001, dot(across, across))));
    }
`;

/** Relax the long, straight runs beside the ear and between the
 * combed sections at the brow. Both ribbon edges share a station.
 * The interior sweep follows arc length, even on a guide with extra
 * knots near its tip. Leave the follicles and tucked ends in place. */
function dressShafts(cut: THREE.BufferGeometry, style: number) {
  const p = cut.getAttribute('position'), uv = cut.getAttribute('pattern');
  const cloth = cut.getAttribute('garment'), ink = cut.getAttribute('color');
  const swept = p.clone();
  const { smoothstep } = THREE.MathUtils;
  const distance: number[] = [];
  for (let start = 0; start < p.count; start++) {
    if (uv.getZ(start) !== 5.75 || uv.getY(start) !== 0) continue;
    let length = 0, end = start;
    let x = p.getX(start), y = p.getY(start), z = p.getZ(start);
    for (let i = start + 1; i < p.count; i += 2) {
      const last = uv.getY(i) === 1;
      const j = last ? i : i + 1;
      if (j >= p.count || uv.getY(j) !== uv.getY(i) || uv.getZ(j) !== 5.75) break;
      const a = (p.getX(i) + p.getX(j)) * .5, b = (p.getY(i) + p.getY(j)) * .5;
      const c = (p.getZ(i) + p.getZ(j)) * .5;
      length += Math.hypot(a - x, b - y, c - z);
      distance[i - start] = length;
      x = a; y = b; z = c;
      if (last) { end = i; break; }
    }
    if (end === start || length < .001) continue;
    const phase = uv.getX(start) * 347 + style * 3.41;
    const curl = Math.sin(phase), hook = Math.sin(phase * 2.37);
    // A short arc for the fringe, longer behind the helix. Hold the
    // fitted temple against the face where glasses sit above the ear.
    const nape = 1 - smoothstep(z, -.025, .01);
    const free = nape + smoothstep(z, .026, .075);
    const reach = Math.min(.0034, .048 * length) * (.36 + .59 * free + .17 * nape);
    const tint = 1 + .16 * Math.sin(1.73 * phase);
    for (let i = start + 1; i < end; i += 2) {
      const t = distance[i - start]! / length, arc = 4 * t * (1 - t);
      const below = 1 - smoothstep(p.getY(i), 1.602, 1.663);
      const bow = reach * below * arc * arc * (.76 * curl + 1.86 * (t - .5) * hook);
      for (let j = i; j <= i + 1; j++) {
        cloth.setY(j, .5 + 25 * bow);
        const a = p.getX(j), depth = p.getZ(j);
        const b = depth - .011 - .061 * (1 - smoothstep(Math.abs(depth + .013), 0, .075));
        const scale = bow / Math.sqrt(Math.max(.001, a * a + b * b));
        swept.setX(j, a + b * scale);
        swept.setZ(j, p.getZ(j) - a * scale);
        ink.setXYZ(j, ink.getX(j) * tint, ink.getY(j) * tint, ink.getZ(j) * tint);
      }
    }
    start = end;
  }
  // Highlight tangents follow the posed curve. Retain the original
  // bind positions for cap contact, silhouettes and hairstyle fitting.
  cut.setAttribute('position', swept);
  combDirections(cut);
  cut.setAttribute('position', p);
}

/** Separate the fine top hairs from the smooth underlying crown. Both ends
 * stay in their combed positions. Move each pair as one so the taper and
 * the signed radii used for pixel coverage survive the lift. */
function liftCrown(cut: THREE.BufferGeometry, style: number) {
  const p = cut.getAttribute('position'), uv = cut.getAttribute('pattern');
  const { smoothstep } = THREE.MathUtils;
  for (let i=0; i+1<p.count; i++) {
    const v = uv.getY(i);
    if (uv.getZ(i)!==5.75 || v<=0 || v>=1 || uv.getY(i+1)!==v) continue;
    const j = i+1;
    const y = (p.getY(i)+p.getY(j))*.5;
    if (Math.min(p.getY(i),p.getY(j))>1.641) {
      // The transverse coordinate averages to the Blender spline's
      // constant seed. Vary loft between splines, never between knots.
      const u = (uv.getX(i)+uv.getX(j))*.5;
      const height = .5+.5*Math.sin(119*u+5.7*style);
      // A rounded return over the entire guide avoids sharp shoulders
      // on the shortest, sparsely sampled locks near the part.
      const arc = 4*v*(1-v);
      const loft = (.0022+.0073*height*height)*arc/(.62+.38*arc);
      const lift = smoothstep(y,1.641,1.696)*loft;
      const x = (p.getX(i)+p.getX(j))*.5, z = (p.getZ(i)+p.getZ(j))*.5-.01;
      const h = y-1.598, scale = lift/Math.hypot(x,h,z);
      for (let k=i; k<=j; k++)
        p.setXYZ(k, p.getX(k)+x*scale, p.getY(k)+h*scale, p.getZ(k)+z*scale);
    }
    i = j;
  }

  // The shortest sprouts have extra knots around a bend. Their UV
  // steps can be even when consecutive spans differ by a factor of two.
  // Ease a tight shoulder towards its chord, retaining the unequal span
  // lengths and moving both edges together. Never move a single endpoint.
  const before = new THREE.Vector3(), after = new THREE.Vector3(), centre = new THREE.Vector3();
  const station = (v: THREE.Vector3, i: number, side: number) => v.set(
    .5*(p.getX(i)+p.getX(i+side)), .5*(p.getY(i)+p.getY(i+side)), .5*(p.getZ(i)+p.getZ(i+side)));
  const limit = 1 - Math.cos(THREE.MathUtils.degToRad(15));
  const curlLimit = 1 - Math.cos(THREE.MathUtils.degToRad(10));
  // A few shafts double back in less than a millimetre. The two
  // spans then collapse towards the apex under length-weighted
  // smoothing. Redistribute those knots evenly along the return.
  function easeKnot(i: number, uniform: boolean) {
    // Both edges must be above the temple before either moves.
    if (Math.min(p.getY(i), p.getY(i+1)) <= 1.641) return false;
    station(centre,i,1);
    station(before,i-1,uv.getY(i-1)===0 ? 0 : -1).sub(centre);
    station(after,i+2,uv.getY(i+2)===1 ? 0 : 1).sub(centre);
    const a = before.length(), b = after.length();
    if (a*b === 0) return false;
    const bend = 1 + before.dot(after)/(a*b);
    const target = uniform ? curlLimit : limit;
    if (bend <= target) return false;
    const amount = 1 - Math.sqrt(target/bend);
    const shift = uniform
      ? before.add(after).multiplyScalar(.8*amount)
      : before.multiplyScalar(b).addScaledVector(after,a).multiplyScalar(.95*amount/(a+b));
    for (let k=i; k<=i+1; k++)
      p.setXYZ(k, p.getX(k)+shift.x, p.getY(k)+shift.y, p.getZ(k)+shift.z);
    return true;
  }
  // Scan the individual strands once. Keep the extra relaxation
  // local to short, tight curls, with the tip and the root pinned.
  for (let i=1; i+2<p.count; i++) {
    if (uv.getZ(i)!==5.75 || uv.getY(i-1)!==0 || uv.getY(i)<=0 || uv.getY(i)>=1) continue;
    let end = i, uniform = false;
    while (end+1<p.count && uv.getY(end)>0 && uv.getY(end)<1 && uv.getY(end)===uv.getY(end+1)) {
      if (p.getY(end)>1.641) {
        station(centre,end,1);
        station(before,end-1,end===i ? 0 : -1);
        if (before.distanceToSquared(centre)<.00019**2) uniform = true;
      }
      end += 2;
    }
    if (end>=p.count || uv.getY(end)!==1) continue;
    for (let pass=0; pass<(uniform ? 40 : 5); pass++) {
      let changed = false;
      for (let k=i; k<end; k+=2) if (easeKnot(k,uniform)) changed = true;
      if (!changed) break;
    }
    i = end;
  }
}

function separate(model: THREE.BufferGeometry) {
  const p = model.getAttribute('position'), n = model.getAttribute('normal'), ink = model.getAttribute('color');
  const tag = model.getAttribute('_finish'), uv = model.getAttribute('_surface'), index = model.index;
  if (!p || !index || [n, ink, tag, uv].some(a => !a || a.count !== p.count || a.itemSize < 3))
    throw Error('Missing filament attributes');
  const waves = new Uint8Array(PATCH.length);
  const banks = Array.from({ length: LASHES + 1 }, () => ({ vertices: 0, indices: 0 }));
  for (let i = 0; i < p.count; i++) {
    const bank = banks[tag.getX(i)];
    if (!bank) throw Error('Unknown filament');
    if (tag.getZ(i) !== 0) {
      if (tag.getX(i) >= PATCH.length || ![1, 2].includes(tag.getZ(i))) throw Error('Unknown lock');
      waves[tag.getX(i)] |= tag.getZ(i);
    }
    bank.vertices++;
  }
  if (waves.some(mask => mask !== 3)) throw Error('Incomplete locks');
  for (let k = 0; k < index.count; k += 3) {
    const id = tag.getX(index.getX(k));
    if (id !== tag.getX(index.getX(k + 1)) || id !== tag.getX(index.getX(k + 2)))
      throw Error('Crossed filament triangle');
    banks[id]!.indices += 3;
  }
  const parts = banks.map(bank => {
    if (!bank.indices || !bank.vertices || bank.vertices >= 65535) throw Error('Missing filament');
    const part = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color', 'garment', 'pattern']) {
      const size = name === 'garment' ? 4 : 3;
      part.setAttribute(name, new THREE.BufferAttribute(new Float32Array(bank.vertices * size), size));
    }
    part.setIndex(new THREE.BufferAttribute(new Uint16Array(bank.indices), 1));
    part.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.56, 0), .59);
    bank.vertices = bank.indices = 0;
    return part;
  });
  const local = new Uint32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const id = tag.getX(i), part = parts[id]!, j = local[i] = banks[id]!.vertices++;
    part.getAttribute('position').setXYZ(j, p.getX(i), p.getY(i) + 1.578, p.getZ(i));
    part.getAttribute('normal').setXYZ(j, n.getX(i), n.getY(i), n.getZ(i));
    part.getAttribute('color').setXYZ(j, ink.getX(i), ink.getY(i), ink.getZ(i));
    const cut = PATCH[id], wave = tag.getZ(i);
    // Decode the curved sections at the same layer as their salon
    // counterparts. The outermost layer is reserved for free hairs.
    const layer = wave === 1 ? 3.75 - Math.abs(uv.getZ(i)) : wave === 2 ? 4.75 : 5.75;
    const patch = cut ?? (id === LASHES ? 48 : 48 + id - PATCH.length);
    part.getAttribute('garment').setXYZW(j, 0, cut ? (wave === 1 ? .59 : .50) : 0, -8, patch);
    // Keep the transverse coordinate on the shorter shafts. They
    // need no wardrobe UV but use the margin to soften the dark core.
    const u = cut ? uv.getX(i) : uv.getZ(i) + (id === LASHES ? 4 : 0);
    part.getAttribute('pattern').setXYZ(j, u, cut ? uv.getY(i) : 0, cut ? layer : tag.getY(i));
  }
  for (let k = 0; k < index.count; k++) {
    const i = index.getX(k), id = tag.getX(i);
    parts[id]!.index!.setX(banks[id]!.indices++, local[i]!);
  }

  for (let id=0; id<PATCH.length; id++) liftCrown(parts[id]!,id);
  return parts;
}

export class FineHair {
  private readonly cuts: { style: number; patch: number; flags: number }[] = [];
  private readonly pose = new THREE.Vector4();
  private batch?: THREE.BatchedMesh;
  private count = 0;

  async prepare(parent: THREE.BatchedMesh, bodies: (THREE.BufferGeometry | null)[], ids: number[], load: typeof loadFilaments,
    orbits: typeof loadOrbits | null) {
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
    let parts: THREE.BufferGeometry[] = [];
    let eyes: THREE.BufferGeometry | undefined;
    try {
      bodies.forEach((body, i) => {
        if (!body) return;
        const profile = portraitProfile(body);
        const flags = (profile.group === 2 ? PORTRAIT_BIT : 0) + (profile.joint === 7 ? GROOM_BIT : 0);
        this.cuts[ids[i]!] = { style: portraitStyle(profile), patch: profile.patch, flags };
      });
      [model, eyes] = await Promise.all([load(controller.signal), wetEyes(controller.signal, orbits)]);
      if (controller.signal.aborted) return;
      parts = separate(model);
      if (eyes) {
        const lashes = parts[LASHES]!;
        const joined = mergeGeometries([lashes, eyes]);
        if (joined) {
          joined.boundingSphere = lashes.boundingSphere;
          parts[LASHES] = joined;
          lashes.dispose();
        }
      }
      for (const [id, part] of parts.entries()) {
        if (id < PATCH.length) dressShafts(part, id);
        else combDirections(part);
      }
      const batch = this.batch = walkerBatch('strands', parent.maxInstanceCount * 3,
        parts.reduce((n, part) => n + part.getAttribute('position').count, 0),
        parts.reduce((n, part) => n + part.index!.count, 0), parent.material);
      batch.name = 'Kinu / fine hair';
      batch.customDepthMaterial = parent.customDepthMaterial;
      batch.receiveShadow = true; // The base hairstyle casts in the shared pose.
      batch.frustumCulled = batch.sortObjects = false;
      for (const part of parts) batch.addGeometry(part);
      batch.setColorAt(batch.addInstance(0), this.pose);
      batch.setVisibleAt(0, false);
      parent.add(batch);
    } catch (error) {
      if (!controller.signal.aborted) console.warn('Keeping the salon without fine hairs', error);
      dispose();
    } finally {
      eyes?.dispose();
      model?.dispose();
      for (const part of parts) part.dispose();
    }
  }

  has(body: number) {
    return !!this.batch && !!this.cuts[body];
  }

  place(body: number, slot: number, matrix: THREE.Matrix4, pose: THREE.Vector4) {
    const batch = this.batch, cut = this.cuts[body];
    if (!batch || !cut) return slot;
    const scale = Math.fround(matrix.elements[5]);
    let { style, patch } = cut;
    if (cut.flags & PORTRAIT_BIT) {
      const cast = Math.fround(Math.fround(71.27) * scale) % 1;
      if (cast < .38) { style = BOB; patch = 56; }
      if (cast > .78) { style = PART; patch = 52; }
    }
    // Match the single-precision atlas lookup used by the moving face.
    const variant = Math.fround(Math.fround(33.77) * scale) % 1;
    const brow = PATCH.length + patch - 48 + Math.floor(variant * (patch % 8 < 4 ? 4 : 2));
    this.pose.copy(pose).w += cut.flags;
    for (let i = 0; i < 3; i++, slot++) {
      const id = i === 0 ? style : i === 1 ? brow : LASHES;
      if (slot >= batch.instanceCount) batch.addInstance(id);
      else { batch.setGeometryIdAt(slot, id); batch.setVisibleAt(slot, true); }
      batch.setMatrixAt(slot, matrix);
      batch.setColorAt(slot, this.pose);
    }
    return slot;
  }

  finish(used: number) {
    for (let i = used; i < this.count; i++) this.batch?.setVisibleAt(i, false);
    this.count = used;
  }
}
