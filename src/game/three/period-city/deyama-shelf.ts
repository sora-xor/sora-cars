import { DEYAMA_RAIL } from './deyama-plan';
import { ledgeRail, SHELF, SHELF_HALF, shelfRiver } from './deyama-shelf-plan';
import { deyamaPortal } from './deyama-spans';
import { FLORA_KIND } from './flora';
import type { CityMaterialKey, CityMeshBuilder, Vec3 } from './geometry';
import { poseAt, seeded, type PeriodCityLayout, type PeriodCityPose } from './layout';
import { hydrangea } from './hakone-verge';
import { roadPlantingClear } from './planting';
import { face, rock } from './valley-bank';

const near: Vec3 = [-1, 0, 0], down: Vec3 = [0, -1, 0];
type Point = (x: number, h: number) => Vec3;

/** Join adjacent normal sections of the sloping road and the track. */
function band(b: CityMeshBuilder, key: CityMaterialKey, a: Point, d: Point, x: number, h: number,
  v: number, y: number, toward?: Vec3) {
  face(b, key, [a(x, h), d(x, h), d(v, y), a(v, y)], toward);
}

function railway(z: number): Point {
  const { x, h, yaw } = ledgeRail(z);
  return (u, y) => [x + Math.cos(yaw) * u, h + y, z - Math.sin(yaw) * u];
}

/** The river is on the right, the railway above the road on the left.
 * Deyama and Matsuyama are separate short tunnels. This is the open
 * length between them, exposed where the hillside falls to the river. */
export function deyamaShelf(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  if (from > SHELF || to <= SHELF) return;
  const at = poseAt(layout.course, SHELF), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const rand = seeded(1960);
  const world = (x: number, z: number) => [at.x + x * c + z * s, at.z - x * s + z * c] as const;
  function reset() { b.frame(at.x, at.y, at.z, at.heading); }
  function plant([x, y, z]: Vec3, scale: number, low = false) {
    const pt = world(x, z);
    if (!roadPlantingClear(layout.course, ...pt, low ? 1.6 : 5)) return;
    const kind = low ? FLORA_KIND.bush : rand() < .34 ? FLORA_KIND.cedar : rand() < .5 ? FLORA_KIND.maple : FLORA_KIND.beech;
    b.plant(kind, x, y - .22, z, rand() * Math.PI * 2, scale, .17, .33 + rand() * .12, .14, rand() * 127);
  }
  reset();
  roadShelf(b, layout, at);
  function level(x: number, z: number) { return (layout.groundHeightAt(...world(x, z)) ?? at.y) - at.y; }
  // Gravel bars and short riffles under the road. Both ends run into
  // wooded spurs on the terrain grid, behind the bend in the valley.
  const river = (z: number): Point => {
    const { x, water } = shelfRiver(z);
    return (u, h) => [x + u, water + h, z];
  };
  for (let z = -52; z < 60; z += 4) {
    const a = river(z), d = river(z + 4);
    band(b.tint('#ffffff'), 'water', a, d, -14, 0, 14, 0);
    for (const side of [-1, 1]) {
      for (let j = 0; j < 5; j++) {
        const p = river(z + rand() * 4), off = side * (4 + rand() * 7), r = .57 + rand() * 1.92;
        rock(b, p(off, -.25), r, r * (.5 + rand() * .61), j > 2, rand);
        b.colour.setRGB(.08, .18, .21).multiplyScalar(.55 + rand());
        const [x, y, w] = p(off - r, .055);
        face(b, 'lamp', [[x, y, w], [x + .29, y, w - .56], [x + .74, y, w - 2.17], [x, y, w - .7]]);
      }
      for (let j = 0; j < 4; j++) {
        const [x, , w] = a(side * (14 + 6 * j + rand() * 4), 0);
        const h = level(x, w);
        if (h < shelfRiver(w).water + .5) continue;
        if (j === 0) rock(b, [x, h - .4, w], 2.16, 2.93, true, rand);
        if (side < 0 || j < 2 || Math.abs(z) > 17) plant([x, h - .85, w], .82 + rand() * .74);
        plant([x, h - .38, w], 1.22 + rand() * 1.4, true);
      }
    }
  }
  // The gardens at rail level extend down the face of the cutting.
  // Retain the old road margin wherever the railway curves away.
  for (let p = 2075; p < 2248; p += 2.2) {
    const a = poseAt(layout.course, p);
    const x = (a.x - at.x) * c - (a.z - at.z) * s;
    const z = (a.x - at.x) * s + (a.z - at.z) * c;
    const u = Math.cos(a.heading - at.heading), v = Math.sin(a.heading - at.heading);
    const bank = (d: number): Vec3 => {
      const wx = x + u * (a.width + d), wz = z - v * (a.width + d);
      return [wx, level(wx, wz), wz];
    };
    const bush = bank(2.38 + rand() * .46);
    if (p < 2105 || p > 2188 || Math.sin(p * .18) > -.44)
      hydrangea(b, bush, 1, p - 28 * Math.round(p / 28), Math.round(100 * p));
    else plant(bush, 2.17, true);
    if (p < 2115 || p > 2185) {
      plant(bank(4.37), 2.6 + rand(), true);
      if (p < 2100 || p > 2203) {
        if (rand() < .62) plant(bank(6.42), .94 + rand() * .26);
        plant(bank(9.36 + rand() * 2.76), 1.17 + rand() * .72);
      }
    }
  }
  // Stepped stone and volcanic rock on the exposed face of the cutting.
  for (let i = 0; i < 28; i++) {
    const z = 2 + 85 * i / 28, a = railway(z), d = railway(z + 85 / 28);
    const ivy = i % 7 < 3;
    band(b.tint(ivy ? '#85846a' : '#91857a'), 'stone', a, d, -3.45, -15, -2.43, -.72, near);
    band(b.tint('#c4baa7'), 'stone', a, d, -2.61, -.81, -2.61, -.36, near);
    band(b.tint('#cfc4ad'), 'stone', a, d, -2.61, -.36, 2.65, -.36);
    band(b.tint('#786f5f'), 'ground', a, d, 2.53, -.38, 10, 7.5);
    band(b.tint('#595440'), 'ground', a, d, 10, 7.5, 14, -12, [1, 0, 0]);
    const [fx, , fz] = a(-3.82, 0);
    if (ivy) {
      rock(b, [fx + .52, level(fx, fz) - .49, fz], 1.77, 1.52 + rand() * 1.11, true, rand);
      plant(a(-2.32, -.29), 1.56, true);
      plant([fx, level(fx, fz), fz], 2.61, true);
    } else {
      // Dark drip stains and the small ceramic ends of weep pipes.
      const [x, h, w] = a(-2.64, -3.04);
      b.tint('#5b5748').cylinder('metal', x, h, w, .14, .23, 6);
      band(b.tint('#64634d'), 'stone', a, railway(z + .21), -2.95, -7.54, -2.64, -3.03, near);
    }
    // A second course of stone and a planted ledge half way up the bank.
    band(b.tint('#b4a997'), 'stone', a, d, -3.87, -5.82, -3.87, -5.51, near);
    band(b.tint('#757545'), 'ground', a, d, -3.87, -5.51, -2.72, -5.51);
    band(b.tint('#7a7669'), 'stone', a, d, -3.85, -5.8, -4.22, -14, near);
    band(b.tint('#6b6352'), 'stone', a, d, -3.82, -13.93, -2.48, -14, down);
    if (ivy) {
      plant(a(-3.46, -5.46), 1.78 + rand(), true);
      plant(railway(z + 1.51)(-3.52, -5.47), 1.37 + rand(), true);
    }
    // Small projecting covers over the drains catch the road lamps.
    if (i % 3 === 1) {
      const q = railway(z + .37);
      for (const h of [-6.21, -7.14]) {
        band(b.tint('#3c4038'), 'stone', a, q, -4.02, h, -4.04, h - .21, near);
        band(b.tint('#a39479'), 'stone', a, q, -4.12, h, -3.8, h);
      }
    }
    // Break up the exposed slope with low groups of outcrops. Sink the
    // back of every rock into the bank so no row of tips floats above it.
    const outcrop = .5 + .5 * Math.sin(i * 1.81) * Math.cos(i * .67);
    rock(b, a(5.7 + outcrop, .86), 1.46 + 1.25 * outcrop, 1.19 + 2.47 * outcrop + rand() * .66, true, rand, .72);
    plant(a(9.36, 6.45), 1.2 + .53 * rand());
    plant(a(4.3, 1.4), 1.38 + outcrop * .85, true);
    for (const h of [.17, .78]) band(b.tint('#8b877a'), 'metal', a, d, -2.32, h, -2.32, h + .043, near);
    const [px, h, pz] = a(-2.32, -.4);
    b.tint('#827a72').cylinder('metal', px, h, pz, .053, 1.27, 6);
    if (i % 4 === 2) {
      const [u, v, w] = a(-1.98, 0);
      const [wx, wz] = world(u, w);
      b.frame(wx, at.y + v, wz, at.heading + ledgeRail(z).yaw);
      b.tint('#827d6b').cylinder('metal', 0, -.43, 0, .127, 6.35, 9);
      b.tint('#868e83').box('floodlit', -.22, 2.53, 5.28, 5.4, -.075, .075);
      b.tint('#bfb49c').cylinder('stone', 1.98, 4.95, 0, .09, .37, 6);
      reset();
    }
  }
  // The rail heads continue into each portal. The gauge is measured
  // between the inner faces, and the contact wire follows the same curve.
  for (let i = -6; i < 116; i++) {
    const z = 2 + 85 * i / 110, a = railway(z), d = railway(z + 85 / 110);
    band(b.tint('#504942'), 'ground', a, d, -2, -.34, 2, -.34);
    const end = railway(z + .21);
    band(b.tint('#776552'), 'metal', a, end, -1.24, -.16, 1.24, -.16);
    band(b, 'metal', a, end, -1.24, -.16, -1.24, -.34, near);
    for (const side of [-1, 1]) {
      const edge = side * .7175;
      band(b.tint('#877767'), 'metal', a, d, edge, -.16, edge, 0, [-side, 0, 0]);
      band(b, 'metal', a, d, edge + side * .075, -.16, edge + side * .075, 0, [side, 0, 0]);
      band(b.tint('#c4b6a1'), 'floodlit', a, d, edge, 0, edge + side * .075, 0);
      // A broken reflection on the polished running surface.
      b.colour.setRGB(.065, .072, .089).multiplyScalar(.48 + .41 * Math.cos(z * .17));
      band(b, 'lamp', a, d, edge + side * .01, .004, edge + side * .049, .004);
    }
    band(b.tint('#816951'), 'metal', a, d, -.038, 4.96, .038, 4.96, down);
  }
  for (const side of [-1, 1] as const) {
    const z = side > 0 ? 2 : 87, { x, h, yaw } = ledgeRail(z);
    const [wx, wz] = world(x, z);
    b.frame(wx, at.y + h - DEYAMA_RAIL + .34, wz, at.heading + yaw - Math.PI / 2);
    deyamaPortal(b, 0, side);
    // Embed the curved mouth in solid masonry and close its side reveals.
    const inner = -3.22 * side, spring = DEYAMA_RAIL + 3.18;
    b.tint('#544d42').box('stone', inner - 3.19, inner + 3.19, spring + 2.39, spring + 3.64, -4.95, 4.95);
    for (const edge of [-1, 1]) {
      b.tint('#685f52').box('stone', inner - 3.16, inner + 3.16,
        spring - .1, spring + 2.4, 3.68 * edge - 1.26, 3.68 * edge + 1.26);
    }
    b.tint('#34322d').box('ground', inner - 3.18, inner + 3.18, DEYAMA_RAIL - 1.2, DEYAMA_RAIL - .69, -4.92, 4.92);
    b.tint('#777369').box('stone', side * -5.9 - 5.86, side * -5.9 + 5.86, -9, DEYAMA_RAIL - .98, -5, 5);
    b.tint('#555b44').box('ground', side * -9 - 3.1, side * -9 + 3.1, -9, DEYAMA_RAIL + 7.82, -6, 6);
    reset();
    for (let j = 0; j < 5; j++) {
      const cap = railway(z - side * (1.5 + rand() * 3.6));
      plant(cap(-3.7 + j * 1.89, 7.41), 1.07 + rand() * .36);
      plant(cap(-3.7 + j * 1.89, 7.49), 2.3, true);
    }
    for (let j = 0; j < 7; j++) {
      const p = railway(z - side * (11 + rand() * 7)), off = (rand() - .5) * 9;
      rock(b, p(off, .8), 3.43, 6.9, true, rand);
      plant(p(off, 6.31), 1.19 + rand() * .47);
    }
  }
  b.frame(0, 0, 0, 0);
}

/** The outer road margin projects above the drop for 12 m. The edge
 * beam follows the climbing road and bears on three crossheads. */
function roadShelf(b: CityMeshBuilder, layout: PeriodCityLayout, at: PeriodCityPose) {
  const c = Math.cos(at.heading), s = Math.sin(at.heading);
  const section = (p: number): Point => {
    const a = poseAt(layout.course, SHELF + p);
    const dx = a.x - at.x, dz = a.z - at.z, yaw = a.heading - at.heading;
    return (off, h) => [dx * c - dz * s - Math.cos(yaw) * (a.width + off), a.y - at.y + h,
      dx * s + dz * c + Math.sin(yaw) * (a.width + off)];
  };
  for (let z = -38; z < 50; z += 2) {
    const a = section(z), d = section(z + 2);
    band(b.tint('#888275'), 'stone', a, d, -.39, -.23, 2.18, -.23);
    if (z < -SHELF_HALF || z >= SHELF_HALF) {
      band(b.tint('#918777'), 'stone', a, d, 3.22, -17, 2.18, -.21, near);
      continue;
    }
    band(b.tint('#6d7063'), 'stone', a, d, .75, -16, .75, -.5, near);
    band(b.tint('#726e62'), 'stone', a, d, .68, -.74, 2.5, -.74, down);
    band(b.tint('#c8c3b5'), 'floodlit', a, d, 2.5, -.74, 2.5, -.09, near);
    band(b.tint('#a49b89'), 'stone', a, d, 2.5, -.09, .87, -.09);
  }
  for (const dz of [-5.59, 0, 5.59]) {
    const [x, y, z] = section(dz)(1.65, 0);
    b.tint('#968e80').box('stone', x - .44, x + .45, -16, y - .78, z - .36, z + .36);
    b.tint('#b4aa96').box('stone', x - .76, x + .99, y - 1.25, y - .69, z - .5, z + .5);
  }
}
