import type { CityMeshBuilder } from './geometry';
import type { PeriodLot } from './layout';
import { printSlice, signIndex, signPrint, tokyoPanel } from './signs';
import { lateRoomDecode } from './window-suites';

/** Exposed office ends at the Kannai crossing. The concrete piers rise
 * between the sliding windows and stop under a folded copper cornice.
 * All offsets here stay inside the measured 1.1 m clear strip. */
export function kannaiEnd(b: CityMeshBuilder, lot: PeriodLot, h: number, columns: number): void {
  const { side, depth: d, row } = lot;
  const x = lot.width * side / 2;
  const face = (out: number) => x + side * out;
  const box = (out: number, z0: number, z1: number, low: number, high: number) =>
    b.box('metal', Math.min(x, face(out)), Math.max(x, face(out)), low, high, z0, z1, side > 0 ? 'l' : 'r');
  const stone = lot.typology === 'ministry' || row === 2;
  const colour = b.colour.clone();
  const trim = stone ? '#ab9684' : '#819096';
  const shadow = stone ? '#514549' : '#454757';
  const width = (d - 1.6) / columns;
  b.tint(trim);
  for (let i = 0; i <= columns; i += stone ? 1 : 2) {
    const z = .8 + i * width;
    box(.22, z - .14, z + .14, 2.68, h);
  }
  b.tint(shadow);
  for (let y = 2.84; y < h - 1; y += stone ? 6.4 : 3.2) box(.26, .04, d - .04, y - .21, y);
  b.tint(trim);
  box(.34, 0, d, h - .11, h + .22);
  box(.37, 0, d, 2.26, 2.42);
  b.tint(shadow);
  box(.28, 0, d, .04, .66);
  // A row of bulkhead lamps under the ledge by the water.
  for (let z = 1.4; z < d - 1; z += row > 2 ? 6.4 : 4.8) {
    b.tint('#332c34');
    box(.44, z - .31, z + .31, 2.08, 2.26);
    b.colour.setRGB(2.94, 1.21, .31);
    b.side('lamp', face(.42), z - .22, z + .22, 1.94, 2.08, side);
    b.flat('lamp', Math.min(x, face(.42)), Math.max(x, face(.42)), z - .22, z + .22, 1.94, -1);
    if (row <= 2) b.wallLamp(face(.41), 1.93, z, 1.38, lot.p);
  }
  // Lift equipment and a red obstruction lamp at alternating roof corners.
  if (row % 2 === 0) {
    const z = d * (side > 0 ? .31 : .73);
    const a = x - 1.73 * side;
    b.tint('#655763').box('metal', a - 1.2, a + 1.2, h, h + 2.34, z - 2.26, z + 2.26);
    for (let k = 0; k < 4; k++) {
      const low = h + 1.45 + k * .163;
      b.tint('#252334').side('metal', a + 1.22 * side, z - 1.97, z + 1.97, low, low + .094, side);
    }
    b.tint('#42363b').cylinder('metal', a, h + 2.34, z, .081, 3.62, 6);
    b.colour.setRGB(3.77, .015, .004);
    b.cylinder('lamp', a, h + 5.96, z, .19, .35, 6);
    b.beacon(a, h + 6.14, z, 3.6, .026, .008, .85);
  }
  // The two tenants over the first parapets identify the bridge from the water.
  if (row === 1) {
    const z = d * (side > 0 ? .66 : .34), saved = b.print;
    b.tint('#343142');
    for (const end of [z - 3.1, z + 3.1]) box(.15, end - .08, end + .08, h - .27, h + 2.96);
    box(.29, z - 4.52, z + 4.52, h + 1.18, h + 3.51);
    b.colour.setRGB(0, .5, 1);
    b.print = printSlice(signPrint('board', signIndex('board', side > 0 ? '朝凪銀行' : '天空生命')), .35, .88);
    b.side('sign', face(.31), z - 4.44, z + 4.44, h + 1.25, h + 3.44, side);
    b.print = saved;
  }
  b.colour.copy(colour);
}

/** Only the top part of a lit window is screened by warm slatted blinds.
 * Keep the room, its furniture and its changing reflections visible below. */
export function kannaiTransom(b: CityMeshBuilder, lot: PeriodLot, z: number, y: number, windowSeed: number, half: number, height: number): void {
  const { seed, rank } = lateRoomDecode(windowSeed);
  if (rank === undefined || rank >= 1 || (seed * 51.3) % 1 < .18) return;
  const { side, width } = lot, { r, g, b: blue } = b.colour;
  const light = .34 + 1.13 * ((seed * 157.3) % 1);
  const top = y + height - .06, base = top - .28 - .57 * ((seed * 131.2) % 1);
  const warm = (seed * 17.9) % 1 < .74;
  const x = width * .5;
  for (const dz of [-half + .035, .047]) {
    // One sash may be propped open. A desk or the edge of a cabinet
    // interrupts the pool of light reaching the lower slats.
    const shade = (seed * (dz < 0 ? 34.9 : 63.4)) % 1;
    b.colour.setRGB(light, light * (warm ? .428 : .64), light * (warm ? .116 : .32));
    b.colour.multiplyScalar(.46 + .61 * shade);
    b.side('lamp', side * (x + .047), z + dz, z + dz + half - .082, base, top, side);
    b.colour.multiplyScalar(.21 + .27 * shade);
    b.side('lamp', side * (x + .054), z + dz, z + dz + half - .082, base - .165, base, side);
  }
  if (lot.row <= 2) {
    b.tint('#362c39');
    b.side('metal', side * (x + .074), z - half + .02, z + half - .02, base - .216, base - .165, side);
    if ((seed * 29.1) % 1 < .51) {
      b.colour.setRGB(2.43, 1.52, .65);
      b.side('lamp', side * (x + .058), z - half + .13, z - .08, top - .2, top - .11, side);
    }
    if ((seed * 33.5) % 1 < .38) {
      b.tint('#684841');
      for (let h = base + .06; h < top - .04; h += .147)
        b.side('metal', side * (x + .065), z - half + .035, z - .047, h, h + .04, side);
    }
  }
  b.colour.setRGB(r, g, blue);
}

/** Glazing in front of the painted hall. The rails stand proud of the glass so the near
 * stile crosses the interior as the camera passes. Dimensions and offsets are in metres. */
export function lobbyFrame(b: CityMeshBuilder, left: number, right: number, bottom: number, top: number,
  z: number, finish: string, door?: number): void {
  const width = right - left, height = top - bottom;
  if (width < 1.7 || height < 2.5) return;
  const head = bottom + Math.min(2.53, height * .81);
  const stile = (x: number, y: number) => {
    b.tint(finish).box('metal', x - .048, x + .048, bottom, y, z - .125, z, 'btk');
    b.tint('#bbab92').front('metal', x - .043, x - .023, bottom, y, z - .13);
  };
  stile(left + .05, top); stile(right - .05, top);
  if (door === undefined) {
    const count = Math.max(2, Math.round(width / 1.55));
    for (let i = 1; i < count; i++) stile(left + width * i / count, head);
    b.tint('#383838').box('metal', left, right, bottom, bottom + .27, z - .16, z, 'bk');
  } else {
    stile(door, head);
    for (const s of [-1, 1]) {
      const x = door + s * .16;
      stile(door + s * .95, top);
      b.tint('#c0a06c').box('metal', x - .035, x + .035, bottom + .78, bottom + 1.47, z - .245, z - .2, '');
      for (const y of [.8, 1.4]) b.box('metal', x - .03, x + .03, bottom + y, bottom + y + .05, z - .2, z, 'k');
    }
    b.tint('#b7ada0').box('metal', left, right, bottom, bottom + .09, z - .24, z, 'bk');
  }
  b.tint(finish).box('metal', left, right, head - .07, head + .07, z - .16, z, 'k');
  b.box('metal', left, right, top - .13, top, z - .19, z, 'tk');
}

/** A cast bronze wall light, including its bracket and the two end caps. */
export function wallLantern(b: CityMeshBuilder, x: number, y: number, z: number): void {
  b.tint('#453934').box('metal', x - .13, x + .13, y - .49, y + .49, z - .2, z, 'k');
  b.tint('#ffdda4').box('lamp', x - .127, x + .127, y - .32, y + .32, z - .42, z - .2, 'btk');
  b.tint('#584636');
  for (const h of [y - .4, y + .32]) b.box('metal', x - .17, x + .17, h, h + .08, z - .46, z - .16, 'k');
  b.front('metal', x - .016, x + .016, y - .32, y + .32, z - .425);
}

/** Dressed lintels and a bronze or anodised aluminium shopfront on the first row of offices.
 * An even bay count puts a pier under the canopy, with a pair of doors to either side. */
export function officeFront(b: CityMeshBuilder, w: number, ground: number, bays: number, floors: readonly number[],
  ribbon: boolean, bronze: boolean, fitted?: ReadonlySet<number>, canopy = true): void {
  const colour = b.colour.clone(), bay = w / bays, half = w / 2;
  const frame = bronze ? '#594333' : '#43454a', cap = bronze ? '#b6976b' : '#b6b8b6';
  const lip = ground - .9;
  b.tint(bronze ? '#8a7764' : '#75797c').box('metal', -half - .25, half + .25, lip, ground, -.29, -.01, 'k');
  b.tint(frame).box('metal', -half - .3, half + .3, lip - .14, lip + .04, -.42, .27, 'k');
  b.tint(cap).box('metal', -half - .3, half + .3, ground - .11, ground, -.46, -.2, 'k');
  for (let i = 0; i <= bays; i++) {
    const x = -half + i * bay;
    b.tint(bronze ? '#97887a' : '#a6a3a0').box('metal', x - .343, x + .343, 0, lip, -.27, -.095, 'btk');
    b.tint(frame).box('metal', x - .36, x + .36, 0, .47, -.33, .18, 'bk');
    b.tint(cap).front('metal', x - .36, x + .36, .42, .46, -.34);
    if (canopy && Math.abs(x) > .4 && Math.abs(x) <= bay + .01) wallLantern(b, x, 2.26, -.27);
    // A modelled room already includes its own window, handles and threshold.
    // Keep the shared piers and wall lights without a second set of doors.
    if (i === bays || bay < 3.1 || fitted?.has(i)) continue;
    const offset = 2 * i + 1 - bays;
    const door = Math.abs(offset) <= 1 ? offset * 1.53 : undefined;
    lobbyFrame(b, x + .35, x + bay - .35, 0, lip, .285, frame, door);
    if (door !== undefined) {
      b.tint('#a89986').box('metal', door - 1.14, door + 1.14, -.06, .08, -.9, .25, 'bk');
      b.tint('#393533').flat('metal', door - .95, door + .95, -.79, -.12, .091);
    }
  }
  // Folded edge and returns of the entrance canopy. Keep the lit underside clear.
  if (canopy) {
    b.tint(cap).box('metal', -2.66, 2.66, ground - 1.21, ground - 1.11, -2.47, 0, 'k');
    for (const side of [-1, 1]) {
      const x = side * 2.55;
      b.tint(frame).box('metal', x - .08, x + .08, ground - 1.49, ground - 1.2, -2.45, 0, 'k');
    }
  }
  // Long sill flashings cast thin shadows between the bands of glass.
  if (ribbon) for (let i = 0; i + 1 < floors.length; i++) {
    const y = floors[i]! + 1;
    b.tint(frame).box('metal', -half, half, y - .15, y - .04, -.25, 0, 'k');
    b.tint(cap).front('metal', -half, half, y - .095, y - .04, -.26);
  }
  b.colour.copy(colour);
}

/** The lit bronze fascia and sheet-metal returns sit in the gap between
 * a ground floor's ceiling and the first occupied storey. The canopy
 * stays clear of the corner signs and the cinema has its own frontage. */
export function bankStreet(b: CityMeshBuilder, lot: PeriodLot, ground: number, h: number, cinema: boolean): void {
  const colour = b.colour.clone(), saved = b.print;
  const s = lot.side, half = lot.width / 2;
  const bronze = (lot.seed & 1) === 0, frame = bronze ? '#665044' : '#536773';
  const trim = bronze ? '#d2ae7d' : '#afc3c5';
  const head = ground - .94;
  const corner = lot.id === '1:1:5915';
  if (!cinema) {
    // Recessed strips wash separate bays. Keep occasional unlit ones.
    const bays = Math.max(3, Math.round(lot.width / 6));
    for (let j = 0; j < bays; j++) {
      const x = (j + .5) * lot.width / bays - half;
      if (Math.abs(x) < 3.6 || ((lot.seed >>> (j * 3)) & 3) === 0) continue;
      b.tint(frame).box('metal', x-1.56,x+1.56, head-.27,head-.12, -.68,-.12,'kt');
      b.colour.setRGB(1.47,1.05,.59);
      b.flat('lamp',x-1.38,x+1.38,-.634,-.21,head-.28,-1);
      b.colour.multiplyScalar(.42);
      b.front('lamp',x-1.4,x+1.4,head-.263,head-.215,-.69);
    }
    // Tenant plaques stay on their own buildings across both alignments.
    const name = corner ? '朝凪銀行' : lot.id === '1:-1:6491' ? '天空生命'
      : lot.id === '1:1:3619' ? '東雲電気' : lot.id === '1:-1:4447' ? '北辰物産' : undefined;
    if (name) {
      b.tint(frame).box('metal',-2.61,2.61,head-.054,head+.79,-.71,-.279,'k');
      b.print = printSlice(signPrint('board',signIndex('board',name)),.45,.88);
      b.tint('#e8d9c2').front('sign',-2.5,2.5,head+.016,head+.738,-.728);
      b.tint(trim);
      for (const y of [head-.04,head+.74]) b.front('metal',-2.605,2.605,y,y+.04,-.739);
    }
  }
  // A folded eave and twin drain stacks make the depth of a corner
  // visible in silhouette. Leave the warehouse crossing to its own piers.
  if (lot.p > 340 && (lot.realFlankGap?.[s < 0 ? 0 : 1] ?? 0) > .64) {
    const outside = (w: number) => s*(half+w);
    const end = (w: number, a: number, c: number, low: number, high: number) =>
      b.box('metal',Math.min(outside(0),outside(w)),Math.max(outside(0),outside(w)),low,high,a,c,s > 0 ? 'l' : 'r');
    b.tint(frame);
    end(.32,0,lot.depth,h-.14,h+.08);
    end(.26,.04,lot.depth,2.83,2.98);
    // A narrow service chase in front of the first window. The gap between
    // the flank's edge and the first reveal is always at least 1.25 m.
    for (const z of [.34,.58]) {
      b.tint(frame).cylinder('metal',outside(.163),.025,z,.079,h,7);
      for (let y = 2.71; y < h-.35; y += 3.2) {
        b.tint(trim).cylinder('metal',outside(.163),y,z,.104,.097,7,false);
        b.tint(frame); end(.166,z-.096,z+.096,y+.014,y+.083);
      }
    }
    for (let y = 5.95; y < h-.3; y += 3.2) {
      b.tint(frame).side('metal',outside(.084),.61,lot.depth-.12,y,y+.112,s);
      b.tint(trim).side('metal',outside(.096),.61,lot.depth-.12,y+.082,y+.121,s);
    }
    if (corner) {
      // A tall directory turns to face the approach along the side street.
      b.tint('#303f3f'); end(.39,.014,1.29,5.12,9.68);
      b.print = tokyoPanel('朝凪銀行');
      b.tint('#fffbea').side('sign',outside(.409),.065,1.234,5.189,9.598,s);
      for (const y of [5.11,9.59]) {
        b.tint(trim); end(.429,-.009,1.31,y,y+.095);
      }
      b.wallLamp(outside(.51),6.34,.78,1.23,lot.p);
    }
  }
  b.print = saved;
  b.colour.copy(colour);
}
