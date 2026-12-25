import type { CityMaterialKey, CityMeshBuilder, Vec3 } from './geometry';

const Z = 28.45;
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const TIMBER = '#4f2c23', DARK = '#291c1d', CEDAR = '#854934', LIME = '#ead9b7';
const TILE = '#515864', SLATE = '#333947', GOLD = '#ecb54d';

// Each elevation is built in its own frame. u follows the eaves, r is the
// distance out from the centre. The half-depth is 3 m less than the half-span.
function elevation(b: CityMeshBuilder, dx: number, dz: number) {
  const out: Vec3 = [dx, 0, dz];
  const p = (u: number, y: number, r: number): Vec3 => [dx * r - dz * u, y, Z + dz * r + dx * u];
  function panel(key: CityMaterialKey, u: number, half: number, y0: number, y1: number, r: number): void {
    b.face(key, [p(u - half, y0, r), p(u + half, y0, r), p(u + half, y1, r), p(u - half, y1, r)], out);
  }
  function beam(u: number, half: number, y0: number, y1: number, r0: number, r1: number): void {
    const [x0, , z0] = p(u - half, y0, r0), [x1, , z1] = p(u + half, y1, r1);
    const hidden = dz < 0 ? 'tk' : dz > 0 ? 'tf' : dx > 0 ? 'tl' : 'tr';
    b.box('wall', Math.min(x0, x1), Math.max(x0, x1), y0, y1, Math.min(z0, z1), Math.max(z0, z1), hidden);
  }
  return { p, panel, beam, out };
}

function gallery(b: CityMeshBuilder, upper: boolean): void {
  const base = upper ? 19 : 1.6, eave = upper ? 31.5 : 14.5, w = upper ? 23 : 26;
  const head = eave - 4.5;
  // The deep overhang is seen from below. Box in the space behind the
  // projecting bracket arms and carry the walls up to the underside.
  b.tint(DARK).box('wall', -w, w, base, eave + 1.98, Z - w + 3, Z + w - 3);
  for (const [dx, dz] of SIDES) {
    const { p, panel, beam } = elevation(b, dx, dz);
    const half = dx ? w - 3 : w, r = dx ? w : w - 3, bays = dx ? 6 : 7;
    const span = 2 * half / bays;
    // Seven bays on the long elevations. Vary the reflected light from
    // the hall behind the doors, strongest at the open central entrance.
    for (let i = 0; i < bays; i++) {
      const u = (i + .5) * span - half, h = span / 2 - .5;
      const entrance = !upper && dz < 0 && Math.abs(u) < 8;
      const light = entrance ? 1.6 : .63 + .18 * Math.cos(i * 2.5 + dz);
      b.tint(i % 2 ? '#613829' : TIMBER);
      panel('wall', u, h, base + .14, head, r + .03);
      if (upper || entrance) {
        b.colour.setRGB(.83, .305, .067).multiplyScalar(light);
        panel('lamp', u, h - .28, base + (upper ? 1.8 : .32), head - .53, r + .06);
        b.tint(DARK);
        for (const j of [-1, 0, 1]) panel('wall', u + j * h / 2, .1, base + .14, head, r + .11);
        for (const y of [base + 3.4, base + 5.25]) panel('wall', u, h, y, y + .15, r + .13);
      } else {
        b.tint(DARK);
        panel('wall', u, .1, base, head, r + .1);
        for (const j of [-1, 1]) {
          panel('wall', u + j * h * .74, .085, base, head, r + .1);
          b.tint('#b38648');
          panel('metal', u + j * .42, .13, base + 2.51, base + 2.94, r + .16);
          b.tint(DARK);
        }
        for (const y of [base + .9, base + 3.26, head - 1]) panel('wall', u, h, y, y + .21, r + .13);
      }
      b.tint(LIME);
      panel('floodlit', u, h, head + .33, head + 2.6, r + .03);
      b.colour.setRGB(1.94, .85, .235).multiplyScalar(light);
      panel('lamp', u, h - .35, head + .58, head + 2.09, r + .07);
      b.tint(TIMBER);
      for (const j of [-1, 0, 1]) panel('wall', u + j * h / 2, .1, head + .4, head + 2.34, r + .12);
      if (upper) {
        b.tint('#956345');
        for (const j of [-1, 0, 1]) panel('wall', u + j * h / 2, .115, base + .2, base + 1.73, r + .5);
      }
    }
    if (upper) {
      b.tint(CEDAR);
      beam(0, half + .72, base + 1.43, base + 1.71, r + .3, r + .72);
      panel('wall', 0, half + .57, base + .8, base + .98, r + .53);
    }
    // Through-beams, round columns and a stepped stack of cantilevers.
    b.tint(TIMBER);
    beam(0, half + .96, head - .08, head + .43, r, r + .82);
    beam(0, half + 1.54, head + 2.29, head + 2.81, r, r + 1.51);
    b.tint(CEDAR);
    panel('wall', 0, half + .96, head + .18, head + .34, r + .84);
    for (let i = 0; i <= bays; i++) {
      const u = i * span - half;
      const [x, , z] = p(u, base, r);
      // Each corner has one column shared by both rows of brackets.
      if (i < bays) {
        b.tint(i % 2 ? '#6d3c2b' : '#623529');
        b.cylinder('wall', x, base, z, .79, head + 2.6 - base, 8, false);
        if (!upper) b.tint('#969084').box('stone', x - .93, x + .93, base, base + .4, z - .93, z + .93);
      }
      for (let level = 0; level < 2; level++) {
        const y = head + 1.86 + 1.14 * level, tip = r + 2.07 + level * 1.26;
        b.tint(level ? TIMBER : CEDAR);
        beam(u, .4, y, y + .63, r + .3, tip);
        b.tint('#c48851');
        panel('wall', u, .31, y + .09, y + .53, tip + .02);
        b.tint(level ? '#72412e' : TIMBER);
        beam(u, level ? 1.77 : 1.16, y + .63, y + 1.14, tip - .94, tip - .14);
      }
      if (!dx && (i === 0 || i === bays)) {
        const side = Math.sign(u);
        b.tint(CEDAR);
        beam(u + side * 1.65, .73, eave - .36, eave + 1.04, r + 1.72, r + 2.96);
      }
    }
  }
}

// Curved hipped skirt below, hip-and-gable above. Each elevation meets
// its neighbours on the same diagonal, including the lifted corner soffit.
function eaves(b: CityMeshBuilder, upper: boolean): void {
  const w = upper ? 29 : 30.5, run = upper ? 8.5 : 7.8, y = upper ? 31.5 : 14.5;
  const rise = upper ? 4 : 5, lift = upper ? 2.42 : 1.97;
  for (const [dx, dz] of SIDES) {
    const { p, panel, out } = elevation(b, dx, dz);
    const half = dx ? w - 3 : w, r = dx ? w : w - 3;
    const height = (u: number, t: number) => y + rise * t * (.48 + .52 * t) + lift * (1 - t) ** 2 * u ** 6;
    const slope = (u: number, t: number, add = 0) => p(u * (half - run * t), height(u, t) + add, r - run * t);
    const count = dx ? 14 : 16;
    for (let i = 0; i < count; i++) {
      const a = i * 2 / count - 1, c = (i + 1) * 2 / count - 1;
      // The same strip climbs towards the ridge and curls sideways up
      // to a corner. Use both slopes so the light follows the tile bed.
      const normal = (from: number, to: number, facing: number): Vec3 => {
        const mid = (a + c) / 2, t = (from + to) / 2;
        const across = (height(c, t) - height(a, t)) / ((c - a) * (half - run * t));
        const pitch = (height(mid, to) - height(mid, from)) / ((to - from) * run) + mid * across;
        const ny = facing / Math.hypot(1, pitch, across);
        return [(dx * pitch + dz * across) * ny, ny, (dz * pitch - dx * across) * ny];
      };
      for (let j = 0; j < 3; j++) {
        const t0 = j / 3, t1 = (j + 1) / 3;
        b.tint(j ? TILE : '#5e6571').face('roof', [slope(a, t0), slope(c, t0), slope(c, t1), slope(a, t1)], normal(t0, t1, 1));
      }
      const band = (key: CityMaterialKey, low: number, high: number) =>
        b.face(key, [slope(a, 0, low), slope(c, 0, low), slope(c, 0, high), slope(a, 0, high)], out);
      b.tint(SLATE);
      band('roof', -.46, 0);
      b.tint('#ba8559');
      band('wall', -.63, -.46);
      b.tint(DARK);
      band('wall', -1.15, -.63);
      b.tint('#452823').face('wall', [slope(a, 0, -1.15), slope(c, 0, -1.15), slope(c, 1, -1.15), slope(a, 1, -1.15)],
        normal(0, 1, -1));
      // Three exposed rafter ends per segment, following the actual
      // straight chord between sample points at the turned-up corners.
      b.tint('#a96841');
      for (let k = 0; k < 3; k++) {
        const t = (k + .5) / 3, h = height(a, 0) * (1 - t) + height(c, 0) * t;
        panel('wall', half * (a + t * (c - a)), .205, h - 1.06, h - .69, r + .035);
      }
    }
    // Built-up cap tiles along both sides of each hip.
    b.tint(SLATE);
    for (const sign of [-1, 1]) for (let j = 0; j < 3; j++) {
      const ridge = (t: number, edge: boolean) => edge
        ? p(sign * (half - run * t - .67), height(1, t) - .4, r - run * t)
        : slope(sign, t, .45);
      const a = j / 3, c = (j + 1) / 3;
      b.face('roof', [ridge(a, false), ridge(c, false), ridge(c, true), ridge(a, true)],
        [dx * .33 + dz * sign * .65, .68, dz * .33 - dx * sign * .65]);
      // Close the spine all the way down to the tiles. Its two flanks
      // can both be seen against the sky from below the far corner.
      b.face('roof', [ridge(a, false), ridge(c, false), slope(sign, c), slope(sign, a)],
        [(dx + dz * sign) * Math.SQRT1_2, 0, (dz - dx * sign) * Math.SQRT1_2]);
      if (j === 0) b.face('roof', [ridge(0, false), ridge(0, true), slope(sign, 0)], out);
      if (j === 2) b.face('roof', [ridge(1, false), ridge(1, true), slope(sign, 1)], [-dx, 0, -dz]);
    }
  }
}

function crown(b: CityMeshBuilder): void {
  const half = 20.5;
  for (const side of [-1, 1] as const) {
    // The main roof steepens from the narrow upper edge of the hips.
    const profile = [[17.5, 35.5], [11.5, 38.15], [5, 42], [0, 45.7]] as const;
    for (let i = 1; i < profile.length; i++) {
      const [r0, y0] = profile[i - 1]!, [r1, y1] = profile[i]!;
      const z0 = Z + side * r0, z1 = Z + side * r1;
      const length = Math.hypot(r0 - r1, y1 - y0);
      b.tint(TILE).face('roof', [[-half, y0, z0], [half, y0, z0], [half, y1, z1], [-half, y1, z1]],
        [0, (r0 - r1) / length, side * (y1 - y0) / length]);
      for (const end of [-1, 1] as const) {
        const x = end * half;
        b.tint(LIME).face('floodlit', [[x, 35.4, z0], [x, 35.4, z1], [x, y1, z1], [x, y0, z0]], [end, 0, 0]);
        const trim = (low: number, high: number, inset: number) => {
          const x = end * (half + inset);
          b.face('wall', [[x, y0 + low, z0], [x, y0 + high, z0], [x, y1 + high, z1], [x, y1 + low, z1]], [end, 0, 0]);
        };
        b.tint(TIMBER);
        trim(-1.31, .12, .09);
        b.tint('#d2a966');
        trim(-.41, -.23, .12);
      }
    }
    const x = side * (half + .045);
    b.tint(DARK);
    b.side('wall', x, Z - 17.5, Z + 17.5, 35.5, 36.13, side);
    for (const j of [-2, -1, 0, 1, 2]) {
      const z = Z + 4.8 * j;
      b.side('wall', x, z - .44, z + .44, 36.13, 45.45 - Math.abs(j) * 3.34, side);
    }
    b.side('wall', x + side * .02, Z - 9.5, Z + 9.5, 38.52, 39.12, side);
  }
  b.tint(SLATE).box('roof', -21, 21, 44.96, 46.12, Z - 1.06, Z + 1.06);
  b.tint('#72777c').box('roof', -21.2, 21.2, 46.12, 46.38, Z - .88, Z + .88);
  // Gilded shibi. Broad feet clasp the ridge, the tips curl outwards.
  for (const sign of [-1, 1]) {
    const sections = [[45.32, 17.8, 21.1, 1.32], [46.5, 18.1, 21.21, 1.15],
      [47.63, 18.95, 21.68, .83], [48.55, 20.53, 22.34, .49], [49, 22.11, 22.89, .27]] as const;
    for (let i = 1; i < sections.length; i++) {
      const [y, a, c, d] = sections[i - 1]!, [h, e, f, g] = sections[i]!;
      for (const face of [-1, 1]) {
        b.tint(i === 1 ? '#bf8536' : GOLD).face('metal', [[sign * a, y, Z + face * d], [sign * c, y, Z + face * d],
          [sign * f, h, Z + face * g], [sign * e, h, Z + face * g]], [0, .28, face * .96]);
      }
      b.tint('#ffcf61').face('metal', [[sign * a, y, Z - d], [sign * a, y, Z + d], [sign * e, h, Z + g], [sign * e, h, Z - g]], [-sign * .8, .6, 0]);
      b.tint('#c38933').face('metal', [[sign * c, y, Z - d], [sign * c, y, Z + d], [sign * f, h, Z + g], [sign * f, h, Z - g]], [sign * .96, -.28, 0]);
    }
    b.tint(GOLD).flat('metal', sign * 22.11, sign * 22.89, Z - .27, Z + .27, 49);
  }
}

// The window over the entrance and its undulating karahafu are a small
// roof in their own right. The skirts sweep out to meet the lower eaves.
function karahafu(b: CityMeshBuilder): void {
  b.tint(TIMBER).box('wall', -5.25, 5.25, 15, 21.86, 2.6, 8.6);
  b.tint(DARK).front('wall', -4.8, 4.8, 15.4, 21.2, 2.53);
  b.colour.setRGB(1.57, .64, .154);
  b.front('lamp', -3.42, 3.42, 15.91, 20.73, 2.48);
  b.tint(TIMBER);
  for (let i = -3; i <= 3; i++) b.front('wall', i, i + .15, 15.91, 20.73, 2.42);
  b.front('wall', -3.42, 3.42, 18.18, 18.41, 2.36);
  b.tint('#aa7145').box('wall', -5.87, 5.87, 15.3, 15.75, 1.74, 3);
  const shape = [[0, 25.4], [1.3, 25.2], [2.56, 24.68], [3.9, 23.61], [5.64, 21.73],
    [6.83, 20.78], [8.44, 20.12], [9.76, 20.06], [10.83, 20.5]] as const;
  for (const sign of [-1, 1] as const) {
    b.tint(DARK).box('wall', sign * 4.12 - .37, sign * 4.12 + .37, 15.76, 22.7, 1.95, 2.65);
    for (let i = 1; i < shape.length; i++) {
      const [a, low] = shape[i - 1]!, [c, high] = shape[i]!;
      const x0 = sign * a, x1 = sign * c, length = Math.hypot(c - a, high - low);
      b.tint(TILE).face('roof', [[x0, low, .36], [x1, high, .36], [x1, high, 8.7], [x0, low, 8.7]],
        [sign * (low - high) / length, (c - a) / length, 0]);
      const line = (key: CityMaterialKey, d0: number, d1: number, z: number) => b.face(key,
        [[x0, low - d0, z], [x1, high - d0, z], [x1, high - d1, z], [x0, low - d1, z]], [0, 0, -1]);
      b.tint(SLATE);
      line('roof', 0, .46, .36);
      b.tint('#472721');
      line('wall', .46, 1.55, .36);
      b.tint(GOLD);
      line('metal', .46, .72, .34);
      line('metal', 1.31, 1.55, .34);
      b.tint('#382323').face('wall', [[x0, low - 1.55, .36], [x1, high - 1.55, .36],
        [x1, high - 1.55, 8.7], [x0, low - 1.55, 8.7]], [sign * (high - low) / length, (a - c) / length, 0]);
      if (i <= 3) b.tint(LIME).face('floodlit', [[x0, 21.58, 2.02], [x1, 21.58, 2.02],
        [x1, high - 1.5, 2.02], [x0, low - 1.5, 2.02]], [0, 0, -1]);
    }
    b.tint(TIMBER).side('wall', sign * 10.83, .36, 8.7, 18.95, 20.5, sign);
    // Heavy cross-arms under the ends of the bargeboard.
    for (let i = 0; i < 3; i++) {
      const width = 5.88 + i * .91, y = 17.53 + i * .51;
      b.tint(i === 1 ? CEDAR : TIMBER).box('wall', sign * width - 1.32, sign * width + 1.32,
        y, y + .51, 1.56, 6.73);
    }
  }
  b.tint(TIMBER).box('wall', -5.28, 5.28, 21.34, 21.96, 1.56, 2.66);
  b.box('wall', -.54, .54, 21.96, 24.4, 1.69, 2.09);
  b.tint(GOLD).face('metal', [[0, 24.93, .28], [1.04, 24.25, .28], [0, 22.81, .28], [-1.04, 24.25, .28]], [0, 0, -1]);
}

// Pairs of bronze-framed hanging lights flank the three central doors.
function lanterns(b: CityMeshBuilder): void {
  const z = 4.74;
  for (const x of [-12.5, -9.7, 9.7, 12.5]) {
    b.tint('#47352c').box('metal', x - .071, x + .071, 8.47, 10.14, z - .07, z + .07, 'bt');
    b.tint('#a47641').cylinder('metal', x, 8.28, z, .72, .23, 6, false);
    b.colour.setRGB(3.41, 1.42, .28);
    b.cylinder('lamp', x, 6.96, z, .49, 1.32, 6, false);
    b.tint('#7e5731').cylinder('metal', x, 6.7, z, .57, .26, 6, false);
    b.tint(GOLD).front('metal', x - .09, x + .09, 6.29, 6.7, z);
  }
}

/** Tōdai-ji's Great Buddha Hall, from the bottom step to the 49 m ridge ornaments. */
export function todaiji(b: CityMeshBuilder): void {
  b.tint('#888076').box('stone', -31, 31, 0, 1.27, 4, 55.5);
  b.tint('#c1b39e').box('stone', -31, 31, 1.27, 1.6, 3.88, 55.62);
  for (let i = 0; i < 8; i++) {
    b.tint(i % 2 ? '#ada28f' : '#b8ab94').box('stone', -11.8, 11.8, 0, (i + 1) * .2, i * .5, i * .5 + .5, 'bk');
  }
  for (const side of [-1, 1] as const) {
    const a = 11.8 * side, c = 12.48 * side;
    b.tint('#d3c6ae').face('stone', [[a, .44, 0], [c, .44, 0], [c, 1.92, 4], [a, 1.92, 4]], [0, .938, -.347]);
    b.tint('#a89984').front('stone', Math.min(a, c), Math.max(a, c), 0, .44, 0);
    for (const x of [a, c]) b.face('stone', [[x, 0, 0], [x, .44, 0], [x, 1.92, 4], [x, 0, 4]], [x === a ? -side : side, 0, 0]);
  }
  const previous = b.animation;
  b.animation = [0, 3];
  gallery(b, false);
  gallery(b, true);
  eaves(b, false);
  eaves(b, true);
  crown(b);
  karahafu(b);
  lanterns(b);
  b.animation = previous;
}
