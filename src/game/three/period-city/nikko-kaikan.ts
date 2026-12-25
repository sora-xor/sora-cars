import { buildWhole } from './build-slices';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';
import { poseAt, type PeriodCityLayout } from './layout';
import { siteBoard } from './signs';
import { face } from './valley-bank';

// Nikkō Sōgō Kaikan, 1972. The gable faces the parking court at an
// angle to Route 120. Its long roof and low conference block are visible
// in GSI gazo1/17/116362/51129. See nikko-route-119-120.md.
const door = 2315, distance = 56, skew = .62;
const sides = [-1, 1] as const;
const plaster = '#d5ccba', precast = '#c1b7a9', aluminium = '#a09987', bronze = '#453a30';

/** Seven upright characters, read down the freestanding brown sign. */
export function kaikanMarker(b: CityMeshBuilder, x: number, z: number) {
  const print = b.print, [u, v, right, upper] = siteBoard('nikkoKaikan');
  const step = (right - u) * 238 / (255 * 7), start = (right + u - step * 7) / 2;
  b.tint('#82776b').box('granite', x - .44, x + .44, -.29, .22, z - .44, z + .44);
  b.tint('#503b30').box('metal', x - .32, x + .32, .2, 4.55, z - .32, z + .32);
  b.tint('#776457').box('metal', x - .34, x + .34, 4.55, 4.61, z - .34, z + .34);
  b.tint('#faf1e6');
  for (let i = 0; i < 7; i++) {
    b.print = [start + step * i, v, start + step * (i + 1), upper];
    const top = 4.45 - .58 * i;
    for (const k of sides) {
      b.front('sign', x - .298, x + .298, top - .58, top, z + k * .325, k);
      b.side('sign', x + k * .325, z - .298, z + .298, top - .58, top, k);
    }
  }
  b.print = print;
}

/** Each aluminium fascia continues above the flat centre of the ridge.
 * The narrow slot is visible against the sky from the Yasukawa stop. */
function auditorium(b: CityMeshBuilder) {
  const ridge = 16.92, boardHeight = (ridge - 12.6) / 14;
  b.tint(precast).box('wall', -15.4, 15.4, -3, 6.1, 0, 52, 'btf');
  b.tint('#7a6d61').box('stone', -15.53, 15.53, -3, .8, -.05, 52.15, 'bt');
  b.tint(plaster).front('wall', -15.4, 15.4, .79, 6.1, 0);
  for (const z of [0, 52]) {
    const n: Vec3 = [0, 0, z ? 1 : -1];
    face(b.tint(plaster), 'wall', [[-15.4, 6.1, z], [15.4, 6.1, z], [7.73, 12.6, z], [-7.73, 12.6, z]], n);
    for (let i = 0; i < 14; i++) {
      const y = 12.6 + i * boardHeight, r = 7.73 - i * .374, t = r - .374;
      face(b.tint(i % 2 ? '#8c6e53' : '#977655'), 'wall', [[-r, y, z], [r, y, z],
        [t, y + boardHeight, z], [-t, y + boardHeight, z]], n);
    }
  }
  b.tint('#69605b').box('metal', -2.52, 2.52, 16.85, 17.15, -.21, 52.21);
  for (const k of sides) {
    const sheet = (x: number, z: number, h = 0): Vec3 => [k * x, ridge - (x - 2.5) * .835 + h, z];
    const strip = (z: number, end: number, h: number, edge = 16.25) =>
      [sheet(2.5, z, h), sheet(edge, z, h), sheet(edge, end, h), sheet(2.5, end, h)];
    face(b.tint('#70797c'), 'roof', strip(-1.37, 53.05, .22));
    face(b.tint('#635951'), 'metal', strip(-1.37, 53.05, -.09), [0, -1, 0]);
    for (let i = 0; i <= 40; i++) face(b.tint('#9aa0a0'), 'metal', strip(1.32 * i, 1.32 * i + .057, .26));
    for (const z of [-1.38, 53.06]) {
      const back = z < 0 ? z + .41 : z - .41;
      const points = (u: number): Vec3[] => [sheet(2.5, u, -.12), sheet(16.43, u, -.12),
        sheet(16.43, u, 2.16), sheet(2.5, u, 2.16)];
      face(b.tint('#a6afb3'), 'metal', points(z), [0, 0, z < 0 ? -1 : 1]);
      face(b.tint('#777d7b'), 'metal', points(back), [0, 0, z < 0 ? 1 : -1]);
      face(b.tint('#c3c9c6'), 'metal', strip(z, back, 2.16, 16.43));
      // Folded zinc edging and the joints of the individual fascia sheets.
      // Both halves terminate at the open ridge.
      const lip = z < 0 ? z - .046 : z + .046, out: Vec3 = [0, 0, z < 0 ? -1 : 1];
      for (const h of [.04, 1.98]) {
        face(b.tint(h > 1 ? '#c3c9c6' : '#555753'), 'metal', [sheet(2.5, lip, h), sheet(16.43, lip, h),
          sheet(16.43, lip, h + .11), sheet(2.5, lip, h + .11)], out);
      }
      for (let i = 1; i < 10; i++) {
        const x = 2.5 + 1.393 * i;
        face(b.tint('#70746e'), 'metal', [sheet(x, lip, .15), sheet(x + .032, lip, .15),
          sheet(x + .032, lip, 1.98), sheet(x, lip, 1.98)], out);
      }
      for (const x of [2.5, 16.43]) face(b.tint('#676563'), 'metal', [sheet(x, z, -.12), sheet(x, back, -.12),
        sheet(x, back, 2.16), sheet(x, z, 2.16)], [x < 10 ? -k : k, 0, 0]);
    }
    const x = k * 15.58;
    b.tint('#6a6560').box('metal', x - .7, x + .7, 5.22, 5.67, -1.36, 53.04);
    for (let i = 0; i < 9; i++) {
      const z = i * 6.4 + .4;
      b.tint('#b1a79a').box('wall', x - .27, x + .27, -2.7, 5.35, z - .21, z + .21);
      if (i % 2 === 0) b.tint('#756e65').cylinder('metal', x + k * .32, -2.7, z, .092, 8.1, 6);
      if (i !== 2 && i !== 5) continue;
      b.tint(bronze).side('metal', k * 15.57, z + 1, z + 5.35, .79, 3.67, k);
      b.tint('#9b9b8e').side('metal', k * 15.61, z + 3.13, z + 3.22, .79, 3.67, k);
      b.tint('#9d9385').box('metal', x - 1.19, x + 1.19, 3.67, 3.88, z + .79, z + 5.56);
    }
  }
}

/** Deep splayed portal, with a double-height window on either side
 * of the two pairs of doors. The sill steps down into the forecourt. */
function entrance(b: CityMeshBuilder) {
  for (let i = 0; i < 5; i++) {
    const z = -6.7 + i * .49, top = .21 + .16 * i;
    b.tint('#8c5347').box('wall', -9.65, 9.65, -.66, top, z, i < 4 ? z + .49 : -.06, 'bk');
    b.tint('#bf7960').box('wall', -9.68, 9.68, top - .035, top + .006, z - .035, z + .157, 'bk');
  }
  b.tint(precast).box('wall', -7.94, 7.94, 7.8, 8.65, -3.17, .05, 'k');
  for (const k of sides) {
    const corner = (dx: number, bottom: boolean, z: number): Vec3 =>
      [k * ((bottom ? 9.28 : 7.94) - dx), bottom ? .8 : 8.65, z];
    const jamb = (z: number) => [corner(0, true, z), corner(.77, true, z), corner(.77, false, z), corner(0, false, z)];
    face(b.tint(plaster), 'wall', jamb(-3.18), [0, 0, -1]);
    for (const dx of [0, .77]) face(b.tint(precast), 'wall', [corner(dx, true, -3.18), corner(dx, false, -3.18),
      corner(dx, false, 0), corner(dx, true, 0)], [dx ? -k : k, 0, 0]);
    b.tint('#64574a').box('metal', k * .21 - .17, k * .21 + .17, 9.4, 12.62, -.29, .01);
    b.tint('#8e8379').box('wall', k * 10.92 - .13, k * 10.92 + .13, .73, 9.65, -.15, .04);
  }
  b.tint(bronze).box('metal', -7.66, 7.66, .85, 7.83, -1.18, .05, 'btk');
  for (let i = 0; i < 12; i++) {
    const x = (i - 5.5) * 1.24, door = i >= 4 && i < 8;
    b.window = [.74 + .015 * i, WINDOW_KIND.lobby];
    b.tint('#ccac81').front('glass', x - .58, x + .58, .91, 3.34, -1.21);
    b.window = [.316 + .037 * i, WINDOW_KIND.hall];
    b.tint('#89958f').front('glass', x - .58, x + .58, 3.48, 7.77, -1.21);
    if (door) {
      b.tint(aluminium).front('metal', x - .58, x + .58, .9, 1.18, -1.24);
      b.tint('#e0c58d').front('metal', x - .56, x + .56, 1.91, 1.97, -1.26);
    } else b.tint('#968172').front('metal', x - .58, x + .58, 2.19, 2.28, -1.24);
  }
  b.tint(aluminium).box('metal', -7.51, 7.51, 3.33, 3.48, -1.32, -1.19);
  for (const x of [-2.51, 0, 2.51]) {
    b.tint('#b9ad96').box('wall', x - .24, x + .24, .85, 7.88, -3.08, -2.57);
    b.tint('#756255').box('metal', x - .26, x + .26, .85, 1.27, -3.1, -2.55);
  }
  // Recessed bronze fascia, soffit lights and rails beside the entrance.
  b.tint(bronze).box('metal', -7.92, 7.92, 7.81, 7.99, -3.26, -3.11);
  b.tint('#979185').box('metal', -7.97, 7.97, 8.61, 8.72, -3.25, -.01);
  for (const k of sides) {
    const u = k * 8.72;
    for (let j = 0; j <= 4; j += 2) {
      b.tint(aluminium).cylinder('metal', u, .21 + .16 * j, -6.46 + j * .49, .044, .88, 6);
    }
    face(b.tint(aluminium), 'metal', [[u, 1.033, -6.58], [u, 1.121, -6.58], [u, 1.833, -4.39], [u, 1.745, -4.39]], [-k, 0, 0]);
    b.box('metal', u - .04, u + .04, 1.73, 1.82, -4.45, -3.1);
  }
  for (const x of [-5.2, -1.25, 1.25, 5.2]) b.wallLamp(x, 7.67, -2.03, .41, door);
  for (const x of [-5.2, -1.25, 1.25, 5.2]) b.tint('#f7c58c').box('lamp', x - .39, x + .39, 7.74, 7.8, -2.24, -1.83);
}

function offices(b: CityMeshBuilder) {
  // The two-storey meeting wing stands forward of the auditorium,
  // with deep fins shading the upper windows.
  b.tint('#797166').box('stone', 14.6, 35.8, -2.5, .49, -13.6, 8);
  b.tint(precast).box('wall', 14.8, 35.58, .48, 8.46, -13.4, 8, 'bt');
  b.tint('#a29684').box('metal', 14.38, 36, 8.45, 8.74, -13.78, 8.45);
  b.tint('#b8ad99').box('wall', 25, 34, 8.69, 11.06, -6.15, 1.72);
  b.tint('#67675d').box('metal', 24.8, 34.2, 11.02, 11.28, -6.35, 1.92);
  for (let i = 0; i < 5; i++) {
    const z = i * 4, x = 15.2 + z;
    b.tint(plaster).box('wall', x - .19, x + .15, .49, 8.5, -13.69, -13.36);
    b.box('wall', 13.92, 14.82, .49, 8.47, z - 13.36, z - 12.91);
    for (const y of [1.56, 5.57]) {
      b.window = [.15 + i * .163, WINDOW_KIND.office];
      b.tint('#85897e').front('glass', x + .25, x + 3.7, y, y + 1.78, -13.44);
      b.side('glass', 14.75, z - 12.88, z - 9.4, y, y + 1.78, -1);
      b.tint(bronze).side('metal', 14.69, z - 11.2, z - 11.09, y, y + 1.78, -1);
      b.front('metal', x + 1.94, x + 2.04, y, y + 1.78, -13.48);
    }
  }
  for (const y of [.48, 4.24, 7.36]) {
    b.tint(plaster).box('wall', 13.96, 14.83, y, y + .76, -13.4, 7.7);
    b.box('wall', 14.35, 35.67, y, y + .5, -13.68, -13.4);
  }
}

/** Join the level stairs to the sloping car park. Work in world
 * coordinates so both ends land on the same road sections as the drive. */
function approach(b: CityMeshBuilder, layout: PeriodCityLayout, x: number, y: number, z: number, yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const street = (u: number): Vec3 => {
    const a = poseAt(layout.course, 2304 - u * 8);
    return [a.x + 40 * Math.cos(a.heading), a.y - .03, a.z - 40 * Math.sin(a.heading)];
  };
  const step = (u: number): Vec3 => [x + 10.4 * u * c - 6.61 * s, y + .12, z - 10.4 * u * s - 6.61 * c];
  b.frame(0, 0, 0, 0);
  for (let i = -8; i < 8; i++) {
    const a = i / 8, v = (i + 1) / 8;
    const u0 = street(a), u1 = street(v), v0 = step(a), v1 = step(v);
    // Stagger the tone of the paving and set narrow bands along the
    // sides. Interpolate both edges to stay on the grade of the forecourt.
    const along = (u: Vec3, v: Vec3, t: number): Vec3 =>
      [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t];
    const curb = i === -8 || i === 7;
    for (let j = 0; j < 12; j++) {
      const row = (j + 1) / 12;
      const d = along(u0, v0, row), e = along(u1, v1, row);
      const t = j / 12;
      b.tint(curb ? '#8a8175' : j % 4 === 0 ? '#bfb098' : '#ccbda3');
      b.colour.multiplyScalar(.9 + .12 * Math.cos(43 * i + j * 71));
      face(b, 'wall', [along(u0, v0, t), along(u1, v1, t), e, d]);
    }
  }
  for (const k of sides) {
    const a = street(k), d = step(k);
    face(b.tint('#756f68'), 'stone', [a, d, [d[0], d[1] - 1, d[2]], [a[0], a[1] - 1, a[2]]], [k * c, 0, -k * s]);
  }
}

function planting(b: CityMeshBuilder) {
  for (const k of sides) {
    const x = k * 11.8;
    b.tint('#8a8279').box('stone', x - 1.62, x + 1.62, -1, .81, -7.98, -.43);
    b.tint('#c8baa4').box('wall', x - 1.71, x + 1.71, .8, .95, -8.05, -.39);
    b.tint('#564a37').flat('ground', x - 1.47, x + 1.47, -7.84, -.57, .98);
    for (let i = 0; i < 4; i++) b.plant(FLORA_KIND.bush, x + .47 * k * Math.sin(i), .89,
      -7 + 1.78 * i, i * 2.4, .89 + i * .116, .23, .36, .12, 1972 + i);
    b.plant(FLORA_KIND.maple, x + .3 * k, .9, -4.5, 2 + k, .68, .36, .51, .18, 1760 + k);
    for (let j = 0; j < 14; j++) {
      b.plant(FLORA_KIND.bush, x + (j % 2 ? .97 : -.97), .93, -7.31 + Math.floor(j / 2) * .97,
        3.74 * j, 1.03 + .26 * Math.sin(j), .22, .427, .126, 106 + j);
    }
    // Bronze standard with a square grille at the edge of the steps.
    const u = k * 10.85;
    b.tint('#4a4339').cylinder('metal', u, .93, -7.41, .079, 4.35, 8);
    b.tint('#f3d8aa').box('lamp', u - .22, u + .22, 5.28, 5.95, -7.63, -7.19);
    for (const v of [5.25, 5.74, 5.9, 6.06]) b.tint('#4e4b40').box('metal', u - .31, u + .31, v, v + .057, -7.72, -7.1);
    for (const t of sides) b.box('metal', u + t * .245 - .022, u + t * .245 + .022, 5.26, 6.08, -7.68, -7.62);
  }
}

export const nikkoKaikan = buildWhole(nikkoKaikanSlices);
export function* nikkoKaikanSlices(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  if (!layout.street.nikkoStations || from > door || to <= door) return;
  const at = poseAt(layout.course, door), yaw = at.heading + skew;
  const x = at.x + Math.cos(at.heading) * distance, z = at.z - Math.sin(at.heading) * distance;
  const y = layout.groundHeightAt(x, z) ?? at.y - .08;
  const window = b.window;
  b.frame(x, y, z, yaw);
  auditorium(b);
  yield;
  entrance(b);
  yield;
  offices(b);
  yield;
  planting(b);
  approach(b, layout, x, y, z, yaw);
  b.window = window;
}
