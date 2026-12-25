import { WALL_PATTERN, type CityMeshBuilder, type Vec3 } from './geometry';
import { hashInts, type PeriodLot } from './layout';

/** Secondary construction in the existing wall and metal batches. Dimensions
 * follow the actual openings. No extra draws from the tenant or lighting streams. */
export function officeBays(b: CityMeshBuilder, lot: PeriodLot, floors: readonly number[],
  columns: number, ribbon: boolean, curtain: boolean, fins: boolean): void {
  const { width, character } = lot, half = width / 2;
  const seed = hashInts(lot.seed, 1986, 1217) >>> 0;
  const bank = character === 'kannai', civic = character === 'civic' || character === 'marunouchi';
  const step = (width - (ribbon ? 1 : 0)) / columns;
  const deck = floors[floors.length - 1]!;
  const bronze = bank || !(seed & 1);
  const trim = bronze ? '#654939' : '#485860', chamfer = bronze ? '#b18e65' : '#9eabb1';
  const stone = bank ? '#baa58c' : civic ? '#ada698' : '#968f85';
  if (floors.length < 2) return;
  // Pair or triple the sashes between structural piers. Bronze mullion
  // covers stand clear of the sash flashing. Stop short of the name board.
  if (curtain || (!fins && seed % 5 < (bank ? 4 : 2))) {
    const group = curtain ? 2 : 2 + (seed >>> 3) % 2;
    const radius = curtain ? .056 : ribbon ? .112 : .171;
    const out = curtain ? .206 : bank ? .488 : .352;
    const bottom = floors[0]!, top = deck - 1.38;
    for (let i = 1; i < columns; i++) {
      if (Math.min(i, columns - i) % group !== 0) continue;
      const x = step * (i - columns / 2);
      b.tint(curtain ? trim : stone).box(curtain ? 'metal' : 'stone', x - radius, x + radius, bottom, top, -out, 0, 'k');
      b.tint(curtain ? chamfer : trim).front('metal', x - radius * .42, x + radius * .42, bottom, top, -out - .014);
      if (curtain) continue;
      for (const y of [bottom + .04, top - .28]) {
        b.tint(trim).box('metal', x - radius - .032, x + radius + .032, y, y + .232, -out - .038, 0, 'k');
        b.tint(chamfer).front('metal', x - radius, x + radius, y + .186, y + .222, -out - .048);
      }
    }
    return;
  }
  // Shallow aluminium eyebrows on some blocks, deeper precast bands on
  // others. A return to the wall and a folded fascia give the lip depth
  // when looking along the street. Avoid the last floor's company panel.
  const concrete = civic || (seed & 16) !== 0, reach = fins ? .324 : concrete ? .59 : .43;
  for (let i = 0; i + 2 < floors.length; i++) {
    if (!bank && seed % 3 === 1 && i % 2 === 1) continue;
    const y = Math.min(floors[i]! + (ribbon ? 2.85 : 3.05), floors[i + 1]! - .16);
    const base = y - (concrete ? .176 : .092);
    b.tint(concrete ? stone : trim).box(concrete ? 'stone' : 'metal', -half, half, base, y, -reach, 0, 'k');
    b.tint(chamfer).box('metal', -half, half, y - .043, y + .016, -reach - .03, -reach, 'k');
    b.tint('#433c39').flat('metal', -half, half, -reach + .022, -.026, base - .013, -1);
  }
}

/** Pressed metal covers on the floor beams of narrow mixed-use buildings.
 * Keep the ends open where tenants hang projecting signs. The folded
 * lower edge is visible from below, above each row of windows. */
export function tenantBands(b: CityMeshBuilder, lot: PeriodLot, floors: readonly number[], columns: number, head: number): void {
  const seed = hashInts(lot.seed, 1289) >>> 0;
  if (seed % 4 === 0 || lot.width < 4.6) return;
  const lip = seed & 1 ? '#ac9475' : '#a3aaaa';
  const sheet = ['#545a5c', '#644536', '#4c6464', '#786653'][(seed >>> 2) % 4]!;
  const half = lot.width / 2, margin = .91, reach = seed & 16 ? .286 : .158;
  for (let i = 0; i + 1 < floors.length; i++) {
    const y = floors[i]! + head + .105, top = Math.min(y + .392, floors[i + 1]! - .047);
    if (top < y + .065) continue;
    b.tint(sheet).box('metal', -half + margin, half - margin, y, top, -reach, 0, 'k');
    b.tint(lip).front('metal', -half + margin, half - margin, y + .013, y + .049, -reach - .013);
    for (let j = 1; j < columns; j++) {
      const x = (lot.width - margin * 2) * (j / columns - .5);
      b.tint('#373636').front('metal', x - .014, x + .014, y + .052, top, -reach - .013);
    }
  }
}

/** The low sheet-metal cap and stepped false front of a kanban shop.
 * Keep the original pitched roof, the awning and the sign below intact. */
export function shopCoping(b: CityMeshBuilder, lot: PeriodLot, y: number, copper: boolean): void {
  const seed = hashInts(lot.seed, 1219) >>> 0;
  if (seed % 4 === 0 || lot.width < 4 || lot.storeys < 2) return;
  const half = lot.width / 2, weather = copper ? '#618377' : seed & 4 ? '#797976' : '#876e5c';
  const cap = copper ? '#34574e' : '#4e4c4b';
  const step = (x: number, r: number, height: number) => {
    b.tint(weather).box('metal', x - r, x + r, y - .29, y + height, -.17, .109, '');
    b.tint(cap).box('metal', x - r - .047, x + r + .047, y + height, y + height + .076, -.226, .154, '');
    b.tint('#b8ac91').front('metal', x - r, x + r, y + height + .045, y + height + .073, -.237);
  };
  const centre = seed % 3 !== 0;
  if (centre) {
    const radius = half * (.36 + .08 * ((seed >>> 4) % 3));
    step(0, radius, .264);
    for (const side of [-1, 1]) {
      const x = side * (radius - .125);
      b.tint(cap).box('metal', x - .054, x + .054, y - .27, y + .264, -.211, -.15, 'k');
    }
    // Folded diamond in the sheet above the middle sash.
    const points: Vec3[] = [[0, y + .19, -.183], [.34, y, -.183], [0, y - .19, -.183], [-.34, y, -.183]];
    for (let i = 0; i < 4; i++) {
      b.tint(i === 1 || i === 2 ? cap : '#ad9d78').face('metal',
        [points[i]!, points[(i + 1) % 4]!, [0, y, -.265]], [i < 2 ? .22 : -.22, i === 1 || i === 2 ? -.39 : .39, -.894]);
    }
  } else {
    for (const side of [-1, 1]) step(side * (half - .323), .233, .201);
    b.tint(cap).box('metal', -half + .54, half - .54, y - .26, y - .199, -.191, -.014, 'k');
  }
}

/** Lacquered plywood infills behind the handrail. The units in a building
 * share one specification, but a solid parapet gets just the drainage trim. */
export function balconyFront(b: CityMeshBuilder, lot: PeriodLot, units: number, y: number, depth: number, solid: boolean, ceiling: number): void {
  const seed = hashInts(lot.seed, 1223) >>> 0;
  if (seed % 5 === 0) return;
  const w = lot.width, half = w / 2, pitch = w / units;
  const trim = seed & 8 ? '#69503d' : '#6c7574';
  const panel = lot.typology === 'hotel' ? (seed & 16 ? '#705041' : '#547474')
    : ['#73878a', '#74675b', '#939c8d', '#b0a58a'][seed & 3]!;
  b.tint(trim).box('metal', -half, half, y - .173, y - .113, -depth - .052, -depth, 'k');
  for (let i = 0; i < units; i++) {
    const a = -half + i * pitch + .14, c = a + pitch - .28;
    b.tint('#373731').front('metal', a, a + .31, y - .082, y - .031, -depth - .018);
    if (solid || seed % 5 === 1) continue;
    const top = y + (seed & 4 ? .52 : .77);
    const centre = (a + c) / 2, span = (c - a) * (seed & 16 ? .468 : .312);
    b.tint(panel).front('metal', centre - span, centre + span, y + .089, top, -depth - .012);
    b.tint(trim).box('metal', centre - span, centre + span, top, top + .039, -depth - .037, -depth + .02, 'k');
    for (const x of [centre - span, centre, centre + span])
      b.front('metal', x - .019, x + .019, y + .081, top, -depth - .024);
  }
  // Some end units have a short anodised wind screen on top of the rail.
  // Keep the hotel end sign clear and stop well short of the drying pole.
  if (seed % 3 !== 0 || pitch < 3.9) return;
  const s = lot.typology === 'hotel' ? -lot.side : lot.side;
  const corner = s * (half - .117), end = corner - s * (seed & 64 ? 1.21 : .86);
  const a = Math.min(corner, end), c = Math.max(corner, end);
  const head = ceiling - .47, base = y + 1.033;
  b.tint(trim);
  for (const px of [a, c])
    b.box('metal', px - .027, px + .027, base, head, -depth - .025, -depth + .047, 'tb');
  b.box('metal', a - .027, c + .027, head, head + .046, -depth - .032, -depth + .054, '');
  b.tint(panel);
  for (let k = 1; k < 10; k++) {
    const h = base + (head - base) * k / 10;
    b.front('metal', a + .015, c - .015, h, h + .086, -depth + .009);
  }
}

/** Weatherboards, exposed tie beam and a louvred attic vent viewed across
 * the gaps between houses. Use only on unfitted gables. */
export function atticVent(b: CityMeshBuilder, lot: PeriodLot, eave: number, rise: number, start = 0): void {
  const s = lot.side, d = lot.depth, x = s * lot.width / 2;
  if ((lot.realFlankGap?.[s < 0 ? 0 : 1] ?? 0) < .5 || d < 5) return;
  const centre = (start + d) / 2;
  const seed = hashInts(lot.seed, 1231) >>> 0;
  const wood = lot.character === 'aizuTown' || lot.character === 'nanokamachi' ? '#45322b' : seed & 1 ? '#664835' : '#514137';
  const pattern = b.pattern;
  if (seed % 3 !== 0) {
    b.pattern = WALL_PATTERN.siding;
    const at = x + s * .025;
    b.tint(wood).face('wall', [[at, eave, start + .02], [at, eave, d - .02], [at, eave + rise - .012, centre]], [s, 0, 0]);
    b.pattern = pattern;
  }
  const block = (z0: number, z1: number, low: number, high: number, out: number) =>
    b.box('metal', Math.min(x, x + s * out), Math.max(x, x + s * out), eave + low, eave + high, z0, z1, s < 0 ? 'r' : 'l');
  b.tint('#3b302c');
  block(start, d, -.055, .093, .096);
  const half = Math.min(1.02, (d - start) * .097), top = .62 * rise;
  const base = top - .592;
  block(centre - half, centre + half, base - .04, top + .04, .136);
  b.tint('#211e20').side('metal', x + s * .149, centre - half + .047, centre + half - .047, eave + base, eave + top, s);
  b.tint(seed & 4 ? '#886043' : '#7c7771');
  for (let k = 0; k < 5; k++) {
    const a = eave + top - k * .116;
    const p = (z: number, lip: boolean): Vec3 => [x + s * (lip ? .237 : .154), a - (lip ? .077 : 0), centre + z];
    b.face('metal', [p(-half, false), p(half, false), p(half, true), p(-half, true)], [s * .68, .733, 0]);
  }
  b.tint(wood);
  block(centre - .035, centre + .035, base - .043, top + .04, .249);
  block(centre - half - .13, centre + half + .13, top + .04, top + .106, .277);
}

/** Amado stow in a shallow box at the end of the gallery. Put the
 * box against the sashes and run its lower track below the doorway.
 * All seated rooms, plants and occupied railings are in the inner bays. */
export function galleryJoinery(b: CityMeshBuilder, lot: PeriodLot, y: number, bays: number, deep: number): void {
  if (bays < 4 || lot.clearance < 1.88) return;
  const seed = hashInts(lot.seed, 1986, 1237) >>> 0;
  const half = lot.width / 2, pitch = lot.width / bays;
  const tea = lot.character === 'gion', mountain = lot.district === 'nikko' || lot.district === 'onsen';
  const wood = tea ? '#662c21' : mountain ? seed & 8 ? '#70412a' : '#49322d' : '#523a2e';
  const cap = tea ? '#905230' : seed & 4 ? '#946a41' : '#757060';
  if (seed % 5 === 0 || pitch < 1.7) return;
  const run = lot.side > 0 ? -half : half - pitch;
  const a = run + .145, c = run + pitch - .145;
  const width = Math.min(.95, pitch * .41);
  const left = lot.side > 0 ? a : c - width, right = left + width;
  if (seed % 5 !== 2) {
    b.tint('#302526').box('metal', left, right, y + .086, y + 2.19, -.147, .067, 'k');
    b.tint(wood);
    const pattern = b.pattern;
    b.pattern = WALL_PATTERN.siding;
    b.front('wall', left + .046, right - .046, y + .149, y + 2.13, -.161);
    b.pattern = pattern;
    for (const x of [left + .031, right - .031])
      b.box('metal', x - .026, x + .026, y + .093, y + 2.19, -.206, -.14, 'bkt');
    for (let k = 1; k <= 3; k++) {
      const x = left + width * k / 4;
      b.tint(cap).front('metal', x - .014, x + .014, y + .153, y + 2.13, -.178);
    }
    b.tint('#392620');
    for (const h of [.083, 2.112]) b.box('metal', a - .03, c + .03, y + h, y + h + .066, -.226, 0, 'k');
    const grab = lot.side > 0 ? right - .114 : left + .114;
    b.tint('#241e1c').front('metal', grab - .024, grab + .024, y + .883, y + 1.086, -.19);
  }
  // A projecting gallery has massive corner posts. Some have boarded
  // skirts at the ends, others vertical privacy slats under the beam.
  const start = -half + .07, step = (lot.width - .14) / bays;
  for (const end of [-1, 1]) {
    const x = end * (half - .07), z = -deep - .052;
    b.tint(wood).box('metal', x - .067, x + .067, y + .94, y + 2.42, z, z + .184, 'bt');
    b.tint(cap).box('metal', x - .07, x + .07, y + 1.048, y + 1.117, z - .017, z + .195, 'bt');
    if (end === lot.side) continue; // inn blade
    const l = start + (end === -1 ? 0 : bays - 1) * step + .068, r = l + step - .136;
    if (seed % 5 === 2 || seed % 5 === 3) {
      b.tint(wood).box('metal', l, r, y + .152, y + .828, z + .011, z + .05, 'k');
      b.tint(cap).front('metal', l, r, y + .751, y + .788, z);
      for (let k = 1; k < 7; k++) {
        const px = l + (r - l) * k / 7;
        b.tint('#392520').front('metal', px - .014, px + .014, y + .152, y + .75, z);
      }
    } else {
      const n = tea ? 12 : 7;
      for (let k = 1; k <= n; k++) {
        const px = end > 0 ? r - k * .088 : l + k * .088;
        b.tint(wood).box('metal', px - .021, px + .021, y + .948, y + 2.42, z + .064, z + .136, 'btk');
      }
    }
  }
}

/** Socketed, riveted knees supporting an otherwise floating dock hood.
 * Only place them to the sides of an opening, leaving the roll-up doors
 * and their caged lamps clear. The canopy top stays below the operator's
 * fascia, which can start immediately above it. */
export function dockBrackets(b: CityMeshBuilder, lot: PeriodLot, doors: number): void {
  const seed = hashInts(lot.seed, 1249) >>> 0;
  const pitch = lot.width / doors, half = lot.width / 2;
  const steel = ['#554641', '#486064', '#7d5142', '#595d60'][seed % 4]!;
  const run = seed & 16 ? 1.88 : 1.61, drop = seed & 16 ? .95 : 1.26;
  const slope = Math.hypot(drop, run);
  for (let i = 0; i < doors; i++) for (const side of [-1, 1]) {
    const x = (i + .5) * pitch - half + side * Math.min(pitch / 2 - .81, 2.68);
    b.tint(steel);
    b.box('metal', x - .122, x + .122, 5.2 - drop - .27, 5.2, -.188, 0, 'kt');
    b.box('metal', x - .088, x + .088, 5.054, 5.2, -2.39, -.143, 'tk');
    const point = (dx: number, top: boolean, lip: boolean): Vec3 =>
      [x + dx, 5.09 - (top ? 0 : drop) - (lip ? .149 : 0), -.167 - (top ? run : 0)];
    for (const s of [-1, 1]) {
      const dx = s * .057;
      b.face('metal', [point(dx, false, false), point(dx, true, false), point(dx, true, true), point(dx, false, true)], [s, 0, 0]);
    }
    for (const lower of [true, false]) {
      const k = (lower ? -1 : 1) / slope;
      b.tint(lower ? '#443a36' : '#8c8273').face('metal', [point(-.057, true, lower), point(.057, true, lower),
        point(.057, false, lower), point(-.057, false, lower)], [0, k * run, k * drop]);
    }
    b.tint('#a6a492');
    for (const h of [5.2 - drop - .225, 4.89]) b.front('metal', x - .026, x + .026, h, h + .053, -.199);
  }
  b.tint(steel).box('metal', -half, half, 5.139, 5.202, -2.449, -2.328, 'k');
}

/** Dressed keys and steel shutters flank the sash of an old brick store.
 * A concrete depot instead has an exposed frame aligned to the high lights. */
export function warehousePiers(b: CityMeshBuilder, lot: PeriodLot, height: number, columns: number, brick: boolean): void {
  const pitch = lot.width / columns, half = lot.width / 2;
  const seed = hashInts(lot.seed, 1259) >>> 0;
  if (!brick) {
    const cap = seed & 4 ? '#7d8884' : '#847062';
    for (let i = 1; i < columns; i++) {
      const x = i * pitch - half;
      b.tint('#8a8980').box('wall', x - .19, x + .19, 4.4, height - 2.3, -.273, 0, 'k');
      b.tint(cap).front('metal', x - .162, x + .162, 4.4, height - 2.3, -.286);
    }
    for (let y = 4.4; y < height; y += 4.4) {
      b.tint('#868580').box('wall', -half, half, y - .123, y + .15, -.208, 0, 'k');
      b.tint(cap).front('metal', -half, half, y - .126, y - .031, -.218);
    }
    return;
  }
  const iron = seed % 3 ? '#56463f' : '#445150';
  for (let i = 0; i < columns; i++) {
    const x = (i + .5) * pitch - half;
    for (const y of [0, height / 2]) {
      const foot = y + .9, head = y + height / 2 - .9;
      // portSash already has a deep stone lintel and an optional right
      // shutter. On even bays its left side carries a service board.
      b.tint('#d5be98').box('stone', x - .119, x + .119, head - .027, head + .217, -.312, -.154, 'kt');
      if (pitch < 3 || i % 2 === 0 || (i + seed) % 3 === 1) continue;
      const px = x - 1.081;
      b.tint(iron).box('metal', px - .266, px + .266, foot, head - .05, -.11, 0, 'kt');
      for (const hinge of [foot + .22, head - .36])
        b.tint('#342f2e').front('metal', px - .199, px + .199, hinge, hinge + .066, -.131);
    }
  }
}
