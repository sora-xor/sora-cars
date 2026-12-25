import type { CityMaterialKey, CityMeshBuilder, Vec3 } from './geometry';

// The Shōwa repair records give the radius of the deck. Under the arc,
// the actual load-bearing timbers form a trapezoid. See the Daiya crossing
// in world/research/arcade/nikko-route-119-120.md for the measurements.
const half = 14, radius = 58.782, spring = Math.sqrt(radius ** 2 - half ** 2);
const deck = (z: number) => Math.sqrt(radius ** 2 - z ** 2) - spring;
const red = '#dc3920', shade = '#a12419', gold = '#e6b95a', bronze = '#384541', lacquer = '#2e2625';

/** Section of a timber running along Z. The bearing faces stay plumb. */
function timber(b: CityMeshBuilder, material: CityMaterialKey, x: number, r: number, z0: number, z1: number,
  y0: number, y1: number, height: number, dx = 0) {
  const end = x + dx, pitch = Math.atan2(y0 - y1, z1 - z0), yaw = Math.atan2(dx, z1 - z0);
  for (const s of [-1, 1]) {
    const a = x + s * r, c = end + s * r;
    b.face(material, [[a, y0, z0], [c, y1, z1], [c, y1 + height, z1], [a, y0 + height, z0]],
      [s * Math.cos(yaw), 0, -s * Math.sin(yaw)]);
    const l = s < 0 ? y0 : y0 + height, h = s < 0 ? y1 : y1 + height;
    b.face(material, [[x - r, l, z0], [x + r, l, z0], [end + r, h, z1], [end - r, h, z1]],
      [0, s * Math.cos(pitch), s * Math.sin(pitch)]);
  }
}

/** The two cantilevers project beyond the paired stone columns to
 * receive the middle timber. The clear middle bay frames the river. */
function substructure(b: CityMeshBuilder) {
  const pier = 8.15, tip = 4.8, slope = (z: number) => .08 - (z - tip) * .108;
  for (const end of [-1, 1] as const) {
    const z = end * pier, top = slope(pier) - .94;
    for (const x of [-2.55, 2.55]) {
      b.tint('#8d897d').box('granite', x - .48, x + .48, -7.6, top - .58, z - .65, z + .65, 'bt');
      b.tint('#625f53').box('granite', x - .52, x + .52, -7.55, -6.48, z - .7, z + .7);
    }
    b.tint('#aca696').box('granite', -3.32, 3.32, top - .64, top, z - .69, z + .69, '');
    const a = end < 0 ? -half : tip, c = end < 0 ? -tip : half;
    for (const x of [-2.55, 0, 2.55]) {
      b.tint('#443a30').box('wall', x - .43, x + .43, top, top + .21, z - .63, z + .63);
      b.tint(lacquer);
      timber(b, 'wall', x, .35, a, c, slope(Math.abs(a)) - .8, slope(Math.abs(c)) - .8, .8);
      b.front('wall', x - .35, x + .35, slope(tip) - .8, slope(tip), end * tip, end < 0 ? 1 : -1);
      // Overhanging copper caps protect the keyaki from the rain.
      b.tint('#414641');
      timber(b, 'metal', x, .46, a, c, slope(Math.abs(a)), slope(Math.abs(c)), .09);
    }
  }
  for (const x of [-2.55, 0, 2.55]) {
    b.tint(lacquer).box('wall', x - .35, x + .35, .04, .84, -5.5, 5.5, '');
    b.tint('#414641').box('metal', x - .46, x + .46, .84, .93, -5.55, 5.55, '');
  }
  // The bearing depth varies where the straight beams meet the curved stringers.
  for (let i = -8; i <= 8; i++) {
    const z = i * 1.6, y = deck(z) - .41;
    const base = Math.abs(z) < tip ? .89 : slope(Math.abs(z)) + .04;
    b.tint('#372c28').box('wall', -3.69, 3.69, Math.min(base, y - .21), y, z - .17, z + .17, '');
    for (const side of [-1, 1] as const)
      b.tint('#77654a').side('metal', 3.7 * side, z - .13, z + .13, y - .2, y - .04, side);
  }
}

/** A turned metal gibōshi, with a narrow gilded collar and a pointed crown. */
function finial(b: CityMeshBuilder, x: number, z: number) {
  const y = deck(z);
  b.tint(red).cylinder('floodlit', x, y - .07, z, .193, 1.39, 10, false);
  b.tint(bronze).cylinder('metal', x, y, z, .205, .22, 10);
  b.tint(gold).cylinder('metal', x, y + .18, z, .212, .047, 10, false);
  const profile = [[.2, 1.3], [.2, 1.43], [.224, 1.47], [.107, 1.51], [.172, 1.59],
    [.184, 1.67], [.144, 1.75], [.052, 1.83], [0, 1.91]] as const;
  for (let j = 1; j < profile.length; j++) {
    const [r, h] = profile[j - 1]!, [nr, nh] = profile[j]!, tilt = Math.atan2(r - nr, nh - h);
    b.tint(j === 2 || j === 3 ? gold : bronze);
    const point = (a: number, radius: number, height: number): Vec3 =>
      [x + radius * Math.cos(a), y + height, z + radius * Math.sin(a)];
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5, c = (i + 1) * Math.PI / 5, mid = (a + c) / 2;
      const face = [point(a, r, h), point(c, r, h), point(c, nr, nh)];
      if (nr) face.push(point(a, nr, nh));
      b.face('metal', face, [Math.cos(mid) * Math.cos(tilt), Math.sin(tilt), Math.sin(mid) * Math.cos(tilt)]);
    }
  }
}

/** Small square lantern on the end bearer. */
function lantern(b: CityMeshBuilder, x: number, z: number) {
  const y = deck(z);
  b.tint(bronze).box('metal', x - .09, x + .09, y - .48, y + 1.3, z - .09, z + .09);
  b.box('metal', x - .176, x + .176, y + 1.23, y + 1.31, z - .176, z + .176, '');
  b.tint('#ffce86').box('lamp', x - .14, x + .14, y + 1.31, y + 1.65, z - .14, z + .14);
  b.tint(bronze);
  for (const dx of [-.14, .14]) for (const dz of [-.14, .14])
    b.box('metal', x + dx - .021, x + dx + .021, y + 1.3, y + 1.66, z + dz - .021, z + dz + .021, 'bt');
  b.box('metal', x - .2, x + .2, y + 1.65, y + 1.71, z - .2, z + .2, '');
  const tip: Vec3 = [x, y + 1.86, z];
  for (const s of [-1, 1]) {
    b.face('metal', [[x - .2, y + 1.71, z + s * .2], [x + .2, y + 1.71, z + s * .2], tip], [0, .8, s * .6]);
    b.face('metal', [[x + s * .2, y + 1.71, z - .2], [x + s * .2, y + 1.71, z + .2], tip], [s * .6, .8, 0]);
  }
}

function railing(b: CityMeshBuilder, side: -1 | 1) {
  // Six metres between the main posts. Flare the short wings at the landings.
  const x = 3.225 * side, wing = 3.45 * side;
  const section = (x0: number, x1: number, a: number, c: number) => {
    for (const [colour, r, y, h] of [[shade, .135, .03, .25], [red, .106, .58, .18],
      [red, .115, 1.06, .18], ['#ef5930', .09, 1.24, .043]] as const) {
      b.tint(colour);
      timber(b, 'floodlit', x0, r, a, c, deck(a) + y, deck(c) + y, h, x1 - x0);
    }
  };
  for (let i = -8; i < 8; i++) {
    const z = 1.5 * i, y = deck(z);
    section(x, x, z, z + .75);
    section(x, x, z + .75, z + 1.5);
    if (i === -8 || i === 0) continue;
    b.tint(red).box('floodlit', x - .089, x + .089, y + .22, y + 1.12, z - .107, z + .107, 'bt');
    // Gilt caps just below the upper rail and hardware at the joints.
    b.tint(gold).box('metal', x - .12, x + .12, y + .97, y + 1.075, z - .147, z + .147, '');
    b.side('metal', x + side * .115, z - .085, z + .085, y + .59, y + .74, side);
    const cap = x + side * .119;
    b.tint('#704222').face('metal', [[cap, y + .61, z], [cap, y + .665, z + .053],
      [cap, y + .72, z], [cap, y + .665, z - .053]], [side, 0, 0]);
  }
  finial(b, x, 0);
  section(wing, x, -13.76, -12);
  section(x, wing, 12, 13.76);
  for (const end of [-1, 1]) {
    finial(b, x, end * 12);
    finial(b, wing, end * 13.76);
    lantern(b, side * 3.5, end * 11.2);
  }
}

/** The sacred footbridge, centred at the origin, +Z towards Sannai.
 * Both ends meet the caller's banks at grade 0. Water level is −7 m. */
export function shinkyoBridge(b: CityMeshBuilder): void {
  if (b.sacredBridge) return b.sacredBridge();
  substructure(b);
  for (let i = -42; i < 42; i++) {
    const a = i / 3, c = (i + 1) / 3;
    b.tint(i % 2 ? '#983128' : '#a23929');
    timber(b, 'wall', 0, 3.67, a, c, deck(a) - .15, deck(c) - .15, .15);
  }
  for (const end of [-1, 1] as const) {
    b.tint(lacquer).front('wall', -3.67, 3.67, -.15, 0, half * end, end);
    b.tint('#767164').box('stone', -3.7, 3.7, -7.4, -.14, end * 13.65 - .35, end * 13.65 + .35);
  }
  for (const side of [-1, 1] as const) {
    for (let i = -14; i < 14; i++) {
      const a = deck(i), c = deck(i + 1);
      b.tint(lacquer);
      timber(b, 'wall', side * 3.24, .235, i, i + 1, a - .48, c - .48, .345);
      b.tint(shade);
      timber(b, 'floodlit', side * 3.58, .12, i, i + 1, a - .256, c - .256, .26);
    }
    railing(b, side);
  }
}
