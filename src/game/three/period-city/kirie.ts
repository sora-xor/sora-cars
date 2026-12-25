import * as THREE from 'three';

/** Find individual ribbons by connectivity, independently of vertex order
 * after compression. The chignon has the same finish as the broad locks
 * but closed rows, so leave that sculpture and both ears intact. */
export function combGuides(model: THREE.BufferGeometry, ears: number) {
  const uv = model.getAttribute('_surface'), tag = model.getAttribute('_finish');
  const index = model.index!;
  const parent = Int32Array.from({ length: uv.count }, (_, i) => i);
  function root(i: number) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  }
  for (let k = 0; k < index.count; k += 3) {
    const a = index.getX(k);
    if (tag.getX(a) === ears) continue;
    const id = root(a);
    parent[root(index.getX(k + 1))] = id;
    parent[root(index.getX(k + 2))] = id;
  }
  const pieces = new Map<number, number[]>();
  for (let i = 0; i < uv.count; i++) {
    if (tag.getX(i) === ears) continue;
    const id = root(i);
    if (!pieces.has(id)) pieces.set(id, []);
    pieces.get(id)!.push(i);
  }
  const point = parent;
  for (let i = 0; i < point.length; i++) point[i] = i;
  const guides = Array.from({ length: ears }, () => [] as number[][]);
  // Store the distance from the crest in whole units above the portrait
  // code. A separate range marks the wisps, even under a team headband.
  const layer = new Uint8Array(uv.count);
  for (const piece of pieces.values()) {
    // The salon's short six-point hairline strips use the scalp UV.
    // Place them in the replaceable layer along with the larger locks.
    if (uv.getZ(piece[0]!) === 0) {
      if (piece.length === 6) for (const i of piece) layer[i] = 1;
      continue;
    }
    piece.sort((a, b) => uv.getY(b) - uv.getY(a) || uv.getX(a) - uv.getX(b));
    const first = piece[0]!, lanes = uv.getZ(first) === 1 ? 2 : 3;
    if (piece.length % lanes || piece.length < lanes * 6 || uv.getY(first) !== 1 ||
      uv.getY(piece[lanes]!) === 1 || uv.getY(piece[piece.length - 1]!) !== 0) continue;
    // Replace submillimetre end quads with single tapered points. Reuse
    // the space for another physical layer in the same 16-bit batch.
    for (const start of [0, piece.length - lanes]) {
      for (let i = 0; i < lanes; i++) point[piece[start + i]!] = piece[start + 1]!;
    }
    for (let i = 0; i < piece.length; i++) {
      layer[piece[i]!] = lanes === 2 ? 3 : 2 - Math.abs(i % lanes - 1);
    }
    if (lanes === 3) guides[tag.getX(first)]!.push(piece.filter((_, i) => i % 3 === 1));
  }
  return { point, layer, guides };
}

type Cut = {
  positions: number[]; normals: number[]; colors: number[];
  garment: number[]; pattern: number[]; indices: number[];
};

/** Tuck the rolled edge of a short cut under the shingled ends.
 * Only fit the foundation, leaving the overlying comb and individual
 * hairs full length so they separate in silhouette behind the ear. */
function fitNape(cut: Cut) {
  const { positions, pattern, colors, garment } = cut;
  const { smoothstep, lerp } = THREE.MathUtils;
  for (let j = 0, g = 3; j < positions.length; j += 3, g += 4) {
    const layer = garment[g]!;
    if (layer < 12 || layer > 15 || pattern[j + 2]! >= 2) continue;
    const a = Math.abs(pattern[j]! - .5) / .144;
    const v = pattern[j + 1]!;
    if (layer === 13) {
      // The pageboy covers the pinna. Lift the inner comb at the
      // broadest part of the ear, before the wave turns underneath.
      const lobe = 1 - smoothstep(Math.abs(positions[j+1]! - 1.546),.018,.057);
      const side = 1 - smoothstep(Math.abs(positions[j+2]! - .014),.017,.056);
      positions[j] *= 1 + .069 * lobe * side;
      // Roll the pageboy lining in at the cheek and across the
      // shoulder. The free ends retain their length and direction.
      // The gathered cut shares the layer, but ends above this roll.
      const curl = smoothstep(v,.73,.985) * (1 - smoothstep(positions[j+1]!,1.411,1.522));
      const front = 1 - smoothstep(a,1.42,2.27);
      positions[j] *= 1 - .174 * curl;
      positions[j + 1] += (.019 + .011 * front) * curl;
      positions[j + 2] += (.015 - .033 * front) * curl;
      continue;
    }
    if (v < .71) continue;
    const rim = smoothstep(a, 1.73, 1.98);
    if (!rim) continue;
    // At the side the open edge used to double back on itself over
    // the neck. Carry its height along one rounded arc, then turn it
    // in towards the throat. Keep the crown and temple stationary.
    const blend = rim * smoothstep(v, .882, 1);
    const nape = layer === 14 ? 1.501 : 1.512;
    const side = 1 - smoothstep(a, 1.65, 2.61);
    const back = smoothstep(a, 2.36, 2.83);
    const edge = lerp(nape, 1.574, side * side) + .158 * (1 - v);
    positions[j + 1] = lerp(positions[j + 1]!, edge, (layer === 14 ? .97 : .81) * blend);
    positions[j] *= 1 - .133 * blend;
    positions[j + 2] += (.008 + .004 * back) * blend;
    // The skull narrows sharply just below the lobe. Tuck the whole
    // lining against that arc, including the intermediate rows that
    // can otherwise project past the neck in profile. Keep the ends
    // of the overlying waves separate as they turn past the helix.
    const rise = Math.max(0,positions[j + 1]! - 1.513);
    const radius = Math.hypot(positions[j]!,positions[j + 2]! - .016);
    // The foundation turns under the free ends behind the ear. Give
    // it clearance inside the skull until the neck has broadened.
    const tuck = smoothstep(a,1.86,2.27) * (1 - smoothstep(a,2.56,2.94))
      * smoothstep(positions[j+1]!,1.51,1.529) * (1 - smoothstep(positions[j+1]!,1.535,1.551));
    const limit = .046 + .83 * rise + .008 * back - .0062 * tuck;
    const fold = 1 - rim * smoothstep(v,.71,.87) * Math.max(0,1 - limit / radius);
    positions[j] *= fold;
    positions[j + 2] = .016 + (positions[j + 2]! - .016) * fold;
    // A little of the underlying skin shows through the shortest
    // growth. Grade all three rows so the hairline has no inked border.
    const shade = .31 * blend * blend;
    colors[j] += .135 * shade;
    colors[j + 1] += .061 * shade;
    colors[j + 2] += .045 * shade;
  }
}

/** A shorter lock breaking away from a combed crest. Follow the actual
 * rest-pose curve, including the turned-under pageboy and the sideburns.
 * All offsets here are metres. No new animation or per-frame geometry. */
export function splitEnds(cut: Cut, guides: number[][], lookup: Int32Array) {
  const { positions, normals, colors, garment, pattern, indices } = cut;
  fitNape(cut);
  const position = (i: number) => new THREE.Vector3().fromArray(positions, i * 3);
  for (const guide of guides) {
    const tip = lookup[guide[0]!]!, u = pattern[3 * tip]!;
    const end = position(tip);
    const temple = Math.abs(end.x) > .062 && end.z > -.012 && end.z < .075;
    const phase = u * 761.3;
    const turn = Math.sin(phase);
    // A few loops lift clear of the part and re-enter the crown. Keep
    // the second bank of shorter fringe locks and temple tips free.
    const loop = !temple && guide.length > 10 && Math.cos(phase * 1.83) > .52;
    const start = loop ? guide.length - 6 : 0;
    const drift = .0028 * turn + .0018 * Math.cos(3.6 * phase);
    const drop = (temple ? .009 : .006) + .004 * Math.sin(3.1 * phase);
    const width = .00046 + .00016 * Math.cos(1.93 * phase);
    const tint = 1.08 + .33 * Math.sin(1.61 * phase);
    const base = positions.length / 3;
    const strand = [];
    for (let j = 0; j <= 4; j++) {
      const k = start + j, i = lookup[guide[k]!]!;
      const a = position(lookup[guide[Math.max(0, k - 1)]!]!);
      const b = position(lookup[guide[k + 1]!]!);
      const pos = position(i);
      const out = new THREE.Vector3(pos.x, Math.max(0, pos.y - 1.598) * 1.24, pos.z - .01).normalize();
      const across = b.sub(a).cross(out).normalize();
      const t = j / 4, arch = Math.sin(Math.PI * t);
      const lift = (loop ? .0068 : .0032 + .0015 * turn) * arch;
      // Seat both ends of crown loops, and only the root of loose ends.
      pos.addScaledVector(out, lift - .003 * t * t + (loop ? -.002 : .0017) * (1 - t));
      pos.addScaledVector(across, drift * (1 - t) + .0026 * arch * Math.sin(phase + 2.4 * t));
      if (!loop) pos.y -= drop * (1 - t) ** 2;
      if (pos.z > .08 && Math.abs(pos.x) < .061) pos.y = Math.max(pos.y, 1.603);
      strand.push({pos, out, t, arch, i});
    }
    // The narrower inside bank can turn sharply across the part.
    // Round a reversal in the tangent plane before laying the two
    // ribbon edges so the inside edge cannot fold back on itself.
    for (let j = 1; j < strand.length - 1; j++) {
      const { pos, out } = strand[j]!;
      const a = strand[j - 1]!.pos, b = strand[j + 1]!.pos;
      const before = pos.clone().sub(a).cross(out);
      const after = b.clone().sub(pos).cross(out);
      if (before.dot(after) < 0) pos.lerp(a.clone().lerp(b, .5), .58);
    }
    // Offsets at the tip and the crown change the direction of a
    // short, curled wisp. Bisect its own adjacent segments instead
    // of copying the twist of the much broader underlying wave.
    for (let j = 0; j < strand.length; j++) {
      const {pos, out, t, arch, i} = strand[j]!;
      const edge = j === 0 || j === 4 ? 0 : 1;
      const across = new THREE.Vector3();
      if (edge) {
        across.subVectors(pos, strand[j - 1]!.pos).cross(out).normalize()
          .add(strand[j + 1]!.pos.clone().sub(pos).cross(out).normalize()).normalize();
      }
      for (let side = -edge; side <= edge; side += 2) {
        const w = side * width * arch;
        positions.push(pos.x + w * across.x, pos.y + w * across.y, pos.z + w * across.z);
        normals.push(out.x, out.y, out.z);
        const shade = tint * (.92 + .08 * side);
        colors.push(colors[3 * i]! * shade, colors[3 * i + 1]! * shade, colors[3 * i + 2]! * shade);
        garment.push(garment[4 * i]!, .518 + .036 * t, garment[4 * i + 2]!, garment[4 * i + 3]!);
        pattern.push(u + 3.5 * (drift + w), pattern[3 * i + 1]!, 4 + pattern[3 * i + 2]! % 1);
      }
    }
    indices.push(base, base + 2, base + 1);
    for (const i of [base + 1, base + 3]) indices.push(i, i + 1, i + 3, i, i + 3, i + 2);
    indices.push(base + 5, base + 6, base + 7);
  }
}

/** Average the direction of growth through adjacent sections of a lock.
 * A direction inferred from fragment derivatives alone jumps at triangle
 * edges, particularly in the narrow reflection of a shop window. */
export function combDirections(part: THREE.BufferGeometry) {
  const p = part.getAttribute('position'), uv = part.getAttribute('pattern');
  const index = part.index!, patch = part.getAttribute('garment');
  const sum = new Float32Array(p.count * 3);
  // XYZ carries the tangent. The spare byte records the side and
  // half-width of free Kinu fibres only. Keep single pointed ends at 0.
  const axis = new THREE.BufferAttribute(new Int8Array(4*p.count), 4, true);
  const normal = part.getAttribute('normal');
  for (let k = 0; k < index.count; k += 3) {
    const a = index.getX(k);
    if (patch.getW(a) < 12 || patch.getW(a) >= 16) continue;
    const b = index.getX(k + 1), c = index.getX(k + 2);
    const u = uv.getX(b) - uv.getX(a), v = uv.getX(c) - uv.getX(a);
    const det = u * (uv.getY(c) - uv.getY(a)) - v * (uv.getY(b) - uv.getY(a));
    if (!det) continue;
    const x = u * (p.getX(c) - p.getX(a)) - v * (p.getX(b) - p.getX(a));
    const y = u * (p.getY(c) - p.getY(a)) - v * (p.getY(b) - p.getY(a));
    const z = u * (p.getZ(c) - p.getZ(a)) - v * (p.getZ(b) - p.getZ(a));
    if (uv.getZ(a) === 5.75 && patch.getZ(a) === -8) {
      // The two equal-V stations straddle the centre. Kinu writes
      // U = phase + 3.5 * signed radius in metres. Wind the result
      // along normal × tangent even where the Blender guide reverses.
      const i = uv.getY(b) === uv.getY(c) ? b : a;
      const j = i === a && uv.getY(a) === uv.getY(b) ? b : c;
      const dx = p.getX(i) - p.getX(j), dy = p.getY(i) - p.getY(j), dz = p.getZ(i) - p.getZ(j);
      const orientation = normal.getX(i)*(y*dz-z*dy) + normal.getY(i)*(z*dx-x*dz) + normal.getZ(i)*(x*dy-y*dx);
      const radius = Math.min(1,Math.abs(uv.getX(i)-uv.getX(j))/(7*.000225));
      const offset = Math.sign(orientation*det) * radius;
      axis.setW(i, offset);
      axis.setW(j, -offset);
    }
    const scale = Math.sign(det) / Math.max(1e-12, Math.sqrt(x*x + y*y + z*z));
    for (let j = k; j < k + 3; j++) {
      const i = index.getX(j) * 3;
      sum[i] += x * scale;
      sum[i+1] += y * scale;
      sum[i+2] += z * scale;
    }
  }

  for (let i = 0; i < p.count; i++) {
    const x = sum[i*3]!, y = sum[i*3+1]!, z = sum[i*3+2]!;
    const size = Math.sqrt(x*x + y*y + z*z);
    if (size > 1e-5) axis.setXYZ(i, x/size, y/size, z/size);
  }
  part.setAttribute('combAxis', axis);
}
