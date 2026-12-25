import type { CityMaterialKey, CityMeshBuilder, Vec3 } from './geometry';

// The straight beside Sarusawa-ike looks diagonally up into the eaves. The
// underside, bracket blocks and end grain are as visible as the tile courses.
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const Z = 10;

function tier(b: CityMeshBuilder, floor: number): void {
  const y = 1.4 + floor * 6.3, w = 4.6 - floor * .45, deck = w + .7, eave = w + 3.4;
  const ring = (width: number, low: number, high: number, tint: string) =>
    b.tint(tint).box('wall', -width, width, y + low, y + high, Z - width, Z + width);
  ring(deck, -.1, .19, '#352027');
  ring(w, .19, 3.82, '#2b1d26');
  ring(w + .42, 2.92, 3.22, '#301922');
  ring(w + .95, 3.22, 3.59, '#35212a');
  ring(w + 1.39, 3.59, 3.82, '#231522');
  // Neck of the roof, sealed to the next veranda and narrower on the last.
  const top = floor === 4 ? .96 : w - .1;
  ring(top, 3.82, 6.31, '#31232c');

  for (const [dx, dz] of SIDES) {
    const p = (u: number, v: number, r: number): Vec3 => [dx * r - dz * u, y + v, Z + dz * r + dx * u];
    const outward: Vec3 = [dx, 0, dz];
    const panel = (key: CityMaterialKey, u: number, half: number, low: number, high: number, r: number) =>
      b.face(key, [p(u - half, low, r), p(u + half, low, r), p(u + half, high, r), p(u - half, high, r)], outward);
    // Three bays of paper screens with an amber lower light and a bright transom.
    const previous = b.animation;
    b.animation = [0, 3];
    for (const bay of [-1, 0, 1]) {
      const center = bay * w * 2 / 3, half = w / 3 - .17;
      const gain = 1 + .32 * Math.sin(floor + bay + dx);
      b.colour.setRGB(.44, .122, .023).multiplyScalar(gain);
      panel('lamp', center, half, .86, 1.91, w + .025);
      b.colour.setRGB(2.71, 1.24, .37).multiplyScalar(gain);
      panel('lamp', center, half, 2.13, 2.65, w + .025);
      if (bay === (floor % 3) - 1) {
        b.colour.setRGB(4.6, 1.8, .31);
        panel('lamp', center - .24 * half, .13, .97, 1.58, w + .065);
      }
      b.tint('#261927');
      for (const j of [-1, 0, 1]) panel('wall', center + half * j * .5, .048, .86, 1.98, w + .08);
    }
    b.animation = previous;
    // Posts, a railed veranda and two steps of bracket arms beneath the eaves.
    for (const u of [-1, -1 / 3, 1 / 3, 1]) {
      b.tint('#261923');
      panel('wall', u * w, .19, .2, 3, w + .14);
      panel('wall', u * deck, .12, .1, 1.03, deck + .05);
      b.tint('#9e5634');
      panel('wall', u * deck, .14, 1, 1.12, deck + .065);
      for (let j = 0; j < 2; j++) {
        const r = w + 1.07 + j * .38, h = 3.14 + j * .26;
        b.tint('#71402e');
        panel('wall', u * (r - .38), .38, h, h + .24, r);
        b.tint('#ad6843');
        panel('wall', u * (r - .38), .15, h + .05, h + .24, r + .08);
      }
    }
    b.tint('#321b25');
    panel('wall', 0, deck, .68, .84, deck + .09);
    for (let n = -5; n <= 5; n++) panel('wall', n * deck / 6, .063, .19, .7, deck + .02);
    b.tint('#a16038');
    panel('wall', 0, deck, .84, .9, deck + .1);
    panel('wall', 0, deck, .08, .18, deck + .025);

    // Each hip sweeps up into a pointed corner. The soffit follows that same
    // sweep, so daylight cannot leak through the roof or between the tiers.
    const edge = (u: number) => 4.28 + .94 * u ** 4;
    const tip = (u: number, offset: number, lip = 0) => p(u * eave, edge(u) + offset, eave + lip);
    const belly = (u: number) => p(u * (eave - 1.8), 4.64 + .39 * u ** 4, eave - 1.8);
    const ridge = (u: number) => p(u * top, 6.21, top);
    for (let i = -5; i < 5; i++) {
      const a = i / 5, c = (i + 1) / 5;
      b.tint('#48424b').face('roof', [ridge(a), ridge(c), belly(c), belly(a)], [dx * .54, .84, dz * .54]);
      b.tint('#514c55').face('roof', [belly(a), belly(c), tip(c, 0), tip(a, 0)], [dx * .17, .98, dz * .17]);
      b.tint('#231827').face('roof', [tip(a, -.44), tip(c, -.44), tip(c, 0), tip(a, 0)], outward);
      b.tint('#845039').face('wall', [tip(a, -.13, .028), tip(c, -.13, .028), tip(c, -.05, .028), tip(a, -.05, .028)], outward);
      b.tint('#352027').face('wall', [tip(a, -.44), tip(c, -.44), p(c * (w + 1.39), 3.73, w + 1.39),
        p(a * (w + 1.39), 3.73, w + 1.39)], [dx * .21, -.98, dz * .21]);
    }
    const rafters = Math.round(eave / .31);
    b.tint('#754439');
    for (let i = -rafters; i <= rafters; i++) {
      const h = edge(i / rafters);
      panel('wall', i / rafters * (eave - .095), .09, h - .43, h - .24, eave + .04);
    }
  }
}

/** Kōfuku-ji in the original 50 m landmark envelope. */
export function kofukuji(b: CityMeshBuilder): void {
  b.tint('#8a8478').box('stone', -7.4, 7.4, -.3, 1.4, Z - 7.4, Z + 7.4);
  for (let i = 0; i < 5; i++) tier(b, i);
  // The bronze sōrin has a flared base, nine tapering rings and a jewel.
  const bronze = '#51402f', rim = '#be8646';
  b.tint(bronze).cylinder('metal', 0, 32.87, Z, 1.22, .79);
  b.tint(rim).cylinder('metal', 0, 33.66, Z, .92, .3);
  b.tint(bronze).cylinder('metal', 0, 33.96, Z, .31, 15.52);
  for (let k = 0; k < 9; k++) {
    const h = 34.53 + k * 1.43, r = 1.05 - k * .069;
    b.tint(bronze).cylinder('metal', 0, h, Z, r, .26);
    b.tint(rim).cylinder('metal', 0, h + .26, Z, r, .105);
  }
  b.tint(rim).cylinder('metal', 0, 48.31, Z, .47, .71);
  b.cylinder('metal', 0, 49.45, Z, .17, .55);
}
