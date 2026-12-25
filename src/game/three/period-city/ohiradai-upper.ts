import { tozanCoach } from './deyama';
import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { hydrangea } from './hakone-verge';
import { poseAt, seeded, type PeriodCityLayout, type PeriodCityPose } from './layout';
import { SENNINDAI, sennindaiRail } from './ohiradai-upper-plan';
import { siteBoard } from './signs';
import { face, rock } from './valley-bank';

type Random = () => number;
const sides = [-1, 1] as const;
const outward: Vec3 = [-1, 0, .35];
const mix = (a: Vec3, c: Vec3, t: number): [number, number, number] =>
  [a[0] + t * (c[0] - a[0]), a[1] + t * (c[1] - a[1]), a[2] + t * (c[2] - a[2])];

function section(t: number) {
  const { x, h, z, yaw, gap } = sennindaiRail(t);
  const point = (u: number, y: number): Vec3 => [x + u * Math.cos(yaw), h + y, z - u * Math.sin(yaw)];
  return { point, gap, yaw };
}

/** Use a separate transverse section at road level. The inside railway
 * turns more sharply than Route 1 and reaches the bend a little earlier. */
function toe(layout: PeriodCityLayout, at: PeriodCityPose, t: number) {
  const p = t < -16 ? 4950 + (88 + t) * 70 / 72 : t < 8 ? 5036 + t :
    t < 40 ? 5044 + (t - 8) * 58 / 32 : 5102 + (t - 40) * 43 / 36;
  const road = poseAt(layout.course, p), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const dx = road.x - at.x, dz = road.z - at.z, yaw = road.heading - at.heading;
  const point = (u: number, y: number): Vec3 => [dx * c - dz * s + Math.cos(yaw) * u, road.y - at.y + y,
    dz * c + dx * s - Math.sin(yaw) * u];
  const h = 1.1 + .36 * Math.sin(p * .128) + .67 * Math.cos(p * .051);
  return { p, cut: point(5.34, -.57), rim: point(5.73, h), foot: point(6.4, h + .15) };
}

/** Split the steep upper bank into damp shelves. Foliage trails over
 * the lips, catching small glints of light against the shaded stone. */
function terraces(b: CityMeshBuilder, u: Vec3, v: Vec3, w: Vec3, y: Vec3, t: number, light: number) {
  const shelf = (a: Vec3, d: Vec3, station: number) => {
    const ledge = .44 + .17 * Math.sin(station * .34) + .07 * Math.sin(station * 1.53);
    const toe = mix(a, d, ledge - .17), lip = mix(a, d, ledge), back = mix(a, d, ledge + .23);
    toe[1] -= .33;
    lip[1] += .46 + .35 * Math.sin(station * 1.07);
    back[1] = lip[1] + .12;
    return [a, toe, lip, back, d];
  };
  const a = shelf(u, y, t - 2), d = shelf(v, w, t), rand = seeded(7841 + t);
  for (let j = 0; j < 4; j++) {
    b.tint(j === 1 ? '#867d73' : '#646b43').colour.multiplyScalar((.87 + rand() * .28) * light);
    face(b, 'granite', [a[j]!, d[j]!, d[j + 1]!], [-1, 1, .53]);
    b.colour.multiplyScalar(.82 + rand() * .28);
    face(b, 'granite', [a[j]!, d[j + 1]!, a[j + 1]!], [-1, 1, .53]);
  }
  if (rand() < .34) return;
  const root = mix(a[2]!, d[2]!, .5);
  b.plant(FLORA_KIND.bush, root[0], root[1] - .22, root[2], rand() * 6, .76 + rand(), .23, .37, .16, t + 560);
  for (let j = 0; j < 16; j++) {
    const [x, y, z] = mix(a[2]!, d[2]!, rand()), h = y - rand() ** 2 * .91;
    const d1 = .27 + (y - h) * .43, u = x - d1, v = z + d1 * Math.sin(t * .037), edge = .13 + rand() * .15;
    b.colour.setRGB(.012, .028, .013).multiplyScalar(light * (.07 + .47 * rand()));
    face(b, 'lamp', [[x, y, z], [u, h, v - edge], [u - .16, h - .19, v], [u, h + .07, v + edge]], outward);
  }
}

/** Low stonework at the road, dense leafy bank above, dark rubble
 * supporting the railway and a narrow coping immediately below the poles. */
function bank(b: CityMeshBuilder, layout: PeriodCityLayout, at: PeriodCityPose, rand: Random) {
  const row = (t: number) => {
    const { p, cut, rim, foot } = toe(layout, at, t);
    const { point } = section(t);
    const high = point(-4.27, -3.4), shoulder = mix(foot, high, .53);
    shoulder[1] -= .93 + .39 * Math.cos(.3 * t);
    return { p, points: [cut, rim, foot, shoulder, high, point(-3.52, -.37), point(-3.52, -.13), point(-3, -.13)] };
  };
  const keys = ['granite', 'stone', 'granite', 'granite', 'floodlit', 'stone', 'stone'] as const;
  const colours = [0x948474, 0xa09781, 0x656537, 0x747947, 0x8b8175, 0xb0a389, 0x7e7968];
  let a = row(-88);
  const growth = seeded(905040);
  for (let t = -86; t <= 76; t += 2) {
    const d = row(t);
    // Scattered light from the two work lamps and the rows of lit
    // windows. The body of each carriage shadows the lower slope.
    const light = 1 / (1 + .029 * (t + 26) ** 2) + 1 / (1 + .026 * (t - 17) ** 2);
    const windows = Math.exp(-.0036 * (t + 8) ** 2);
    const lightAtRoad = 1 / (1 + .039 * (a.p - 28 * Math.round(a.p / 28)) ** 2);
    for (let i = 0; i < keys.length; i++) {
      const u = a.points[i]!, v = d.points[i]!, w = d.points[i + 1]!, y = a.points[i + 1]!;
      b.tint(colours[i]!).colour.multiplyScalar(.69 + rand() * .44);
      if (i === 0 || i === 2) b.colour.multiplyScalar(1.72 + 2.6 * lightAtRoad);
      if (i === 3) terraces(b, u, v, w, y, t, 1.47 + 1.97 * light + .5 * windows);
      if (i === 4) b.colour.multiplyScalar(.7 + 1.55 * light + .41 * windows);
      if (i !== 3) face(b, keys[i]!, [u, v, w, y], [-1, 1, .55]);
      if (i !== 2 && i !== 3) continue;
      const plant = mix(u, y, .14 + .72 * rand());
      plant[1] -= .38;
      const screen = t < -54 || t > 48;
      if (screen && rand() < .48) {
        const kind = rand() < .43 ? FLORA_KIND.cedar : rand() < .5 ? FLORA_KIND.beech : FLORA_KIND.maple;
        b.plant(kind, ...plant, rand() * 6.28, .67 + rand() * .86, .17, .39, .23, t * 9 + i);
      } else {
        b.plant(FLORA_KIND.bush, ...plant, rand() * 6.28, 1.16 + rand() * 1.73, .22, .38, .14, i * 34 + t);
        if (rand() < .28) rock(b, mix(v, w, .3), .54 + rand(), .5 + rand(), true, rand);
      }
    }
    // On the shaded side the flowers group along the upper cutting.
    // Trailing branches interrupt the coping without reaching the rails.
    const top = a.points[4]!, crown = a.points[5]!;
    if (t > -56 && t < 50 && (Math.sin(.31 * t) > .12 || light > .59)) {
      const cluster = mix(a.points[3]!, top, .67 + .31 * growth());
      cluster[1] -= .16;
      hydrangea(b, cluster, 1, 9 - 7 * light, 5110 + t);
    }
    if (growth() < .52) {
      const ivy = mix(top, crown, .65 + growth() * .27);
      ivy[0] -= .34; ivy[2] += .14;
      b.plant(FLORA_KIND.bush, ...ivy, growth() * 6.28, 1 + growth(), .27, .47, .17, t + 1432);
    }
    if (growth() < .8) {
      const f = .18 + growth() * .64, rockFace = mix(a.points[2]!, a.points[3]!, f);
      rockFace[1] -= .27;
      rock(b, rockFace, .78 + growth(), .49 + growth(), true, growth, 1.7 + lightAtRoad);
    }
    const root = mix(a.points[1]!, a.points[2]!, .58);
    if (Math.sin(t * .19) > .05 && rand() > .21)
      hydrangea(b, root, 1, a.p - 28 * Math.round(a.p / 28), Math.round(a.p * 10));
    else if (rand() > .34) b.plant(FLORA_KIND.susuki, ...root, rand() * 6, .93, .28, .4, .11, t);
    a = d;
  }
}

function bench(b: CityMeshBuilder, rand: Random) {
  for (let t = -88; t < 76; t++) {
    const a = section(t), d = section(t + 1);
    // The service hut sits over a little platform on the uphill side.
    const bed = (s: ReturnType<typeof section>) => {
      const x = s.gap + 3.6;
      return [s.point(-3, -.13), s.point(x, -.13), s.point(13, 0), s.point(21, 9), s.point(31, -7)];
    };
    const l = bed(a), r = bed(d);
    for (let i = 0; i < 4; i++) {
      b.tint(i === 0 ? '#82766e' : '#565d36').colour.multiplyScalar(.73 + .38 * rand());
      face(b, i === 0 ? 'stone' : 'ground', [l[i]!, r[i]!, r[i + 1]!, l[i + 1]!], [0, 1, 0]);
    }
    if (t % 3 === 0) {
      const tree = rand() < .5 ? FLORA_KIND.cedar : rand() < .5 ? FLORA_KIND.beech : FLORA_KIND.maple;
      const f = rand() * .84;
      const root = mix(l[2]!, l[3]!, f);
      root[1] -= 1.24;
      b.plant(tree, ...root, rand() * 6.3, .95 + rand() * .73, .14, .37, .2, t + 177);
    }
    if (t % 2 === 0 && t > -55 && t < 45 && Math.abs(t + 12) > 7) {
      const root = a.point(a.gap + 4, -.22);
      if (rand() < .45) hydrangea(b, root, 1, 3, 4311 + t);
      else b.plant(FLORA_KIND.bush, ...root, rand() * 6, 1 + rand() * .86, .22, .41, .16, 261 + t);
    }

    // The inner track shares the outer sleepers through the switch.
    const u = section(t + .2), v = section(t + .47);
    for (const inner of [false, true]) {
      if (inner && !a.gap && !d.gap) continue;
      const x = inner ? a.gap : 0, z = inner ? d.gap : 0;
      if (!inner || x > 2.4) {
        const f = inner ? u.gap : 0, g = inner ? v.gap : 0;
        const width = !inner && a.gap < 2.5 ? a.gap + 1.24 : 1.24;
        face(b.tint('#483c32'), 'metal', [u.point(f - 1.24, -.089), u.point(f + width, -.089),
          v.point(g + width, -.089), v.point(g - 1.24, -.089)]);
      }
      for (const sign of sides) {
        const r = sign * .7175;
        face(b.tint('#b1aaa0'), 'metal', [a.point(x + r - .046, 0), a.point(x + r + .046, 0),
          d.point(z + r + .046, 0), d.point(z + r - .046, 0)]);
        face(b.tint('#706254'), 'metal', [a.point(x + r, -.13), a.point(x + r, 0),
          d.point(z + r, 0), d.point(z + r, -.13)], outward);
      }
      const cable = (h: number) => face(b.tint('#77736b'), 'metal', [a.point(x, h), d.point(z, h),
        d.point(z, h + .035), a.point(x, h + .035)], outward);
      cable(4.96); cable(5.62);
    }
  }
}


function localFrame(b: CityMeshBuilder, at: PeriodCityPose, t: number) {
  const { point, yaw, gap } = section(t);
  const [x, y, z] = point(0, 0), c = Math.cos(at.heading), s = Math.sin(at.heading);
  b.frame(at.x + x * c + z * s, at.y + y, at.z - x * s + z * c, at.heading + yaw);
  return gap;
}

function portals(b: CityMeshBuilder, at: PeriodCityPose) {
  for (const t of [-83, -62, -43, -26, -12, 3, 17, 31, 46, 62, 75]) {
    const gap = localFrame(b, at, t);
    const x0 = -2.84, x1 = gap + 2.84;
    for (const x of [x0, x1]) {
      b.tint('#9f9989').cylinder('stone', x, -.18, 0, .146, 7.15, 7);
      b.tint('#695c4d').cylinder('metal', x, -.16, 0, .237, .55, 7);
      for (const h of [4.21, 5.91, 6.73]) b.cylinder('metal', x, h, 0, .18, .09, 7);
    }
    if (t === -26 || t === 17) {
      const x = x0 - .28;
      b.tint('#656655').box('metal', x - .25, x0 + .07, 4.32, 4.44, -.69, .69, '');
      b.colour.setRGB(1.13, 1.28, 1.12);
      b.box('lamp', x - .21, x + .06, 4.18, 4.32, -.59, .59, '');
      b.beacon(x - .23, 4.26, 0, .78, .96, .85, .3);
    }
    b.tint('#566954');
    for (const y of [5.98, 6.72]) b.box('metal', x0, x1, y, y + .096, -.07, .07, '');
    const count = Math.ceil((x1 - x0) * 1.4);
    for (let k = 0; k < count; k++) {
      const x = x0 + k * (x1 - x0) / count, z = x0 + (k + 1) * (x1 - x0) / count;
      const a = k % 2 ? 6 : 6.72, d = k % 2 ? 6.72 : 6;
      b.face('metal', [[x, a, 0], [x, a + .075, 0], [z, d + .075, 0], [z, d, 0]], [0, 0, -1]);
    }
    for (const x of gap > .25 ? [0, gap] : [0]) {
      b.tint('#806e59').cylinder('metal', x, 4.96, 0, .029, 1.08, 4);
      for (const h of [5.72, 5.84, 5.96]) b.tint('#dad3bb').cylinder('metal', x, h, 0, .086, .045, 6);
    }
  }
}

/** The plate and metal access steps face the train. This is a passing
 * place, with no passenger platforms, station forecourt or public path. */
function cabin(b: CityMeshBuilder, at: PeriodCityPose) {
  localFrame(b, at, -12);
  b.tint('#686461').box('stone', 7, 11.5, -.42, .31, -3.65, 3.65);
  b.tint('#c8c1a8').box('wall', 7.36, 11.2, .31, 3.1, -3.2, 3.2);
  b.tint('#746e64').box('roof', 7.04, 11.52, 3.1, 3.33, -3.56, 3.56, '');
  b.tint('#473f36').box('metal', 7.28, 7.36, .31, 2.48, -2.85, -1.84);
  b.tint('#766f62').box('metal', 6.87, 7.36, 2.43, 2.51, -3, -1.69, '');
  for (const z of [-.9, 0, .9]) {
    b.tint('#453b34').side('wall', 7.35, z - .45, z + .45, 1.11, 2.34, -1);
    b.colour.setRGB(.46, .26, .096);
    b.side('lamp', 7.34, z - .39, z + .39, 1.19, 2.27, -1);
  }
  b.tint('#65594b').box('metal', 7.16, 7.37, 1.21, 2.02, 1.49, 3.14);
  b.print = siteBoard('sennindai');
  b.tint('#f5f2e2').side('sign', 7.15, 1.52, 3.11, 1.24, 1.99, -1);
  for (const t of [-26, 18]) {
    localFrame(b, at, t);
    b.tint('#9d998d').box('metal', 5.72, 6.82, .79, .91, -.72, .72, '');
    for (const side of sides) {
      const z = side * .67;
      b.cylinder('metal', 6.74, -.14, z, .044, 1.99, 5);
      b.cylinder('metal', 5.81, -.14, z, .044, 1.99, 5);
      b.box('metal', 5.81, 6.74, 1.8, 1.86, z - .031, z + .031);
      for (let i = 1; i <= 4; i++) {
        const u = side * (.57 + i * .28), h = .92 - i * .22;
        b.box('metal', 5.75, 6.82, h - .06, h, u - .145, u + .145);
      }
    }
  }
}

function starter(b: CityMeshBuilder, at: PeriodCityPose) {
  localFrame(b, at, -33);
  b.tint('#898c77').cylinder('metal', -2.44, -.18, 0, .076, 3.96, 6);
  b.tint('#2a2d29').box('metal', -2.7, -2.18, 2.97, 4.29, -.27, .06);
  b.beacon(-2.44, 3.28, .13, 4.8, .056, .011, .26);
  for (const y of [3.28, 3.94]) {
    b.box('metal', -2.65, -2.23, y + .175, y + .233, .05, .41, '');
    if (y < 3.5) b.colour.setRGB(4.8, .056, .011);
    else b.colour.setRGB(.024, .04, .023);
    const lens = (angle: number): Vec3 => [-2.44 + .155 * Math.cos(angle), y + .155 * Math.sin(angle), .066];
    for (let i = 0; i < 8; i++)
      b.face('lamp', [[-2.44, y, .066], lens(i * .7854), lens((i + 1) * .7854)], [0, 0, 1]);
  }
}

/** 1981 Bernina pair holding on the downhill track. Each body rides
 * the chord between its two bogies, not the tangent at its centre. */
function train(b: CityMeshBuilder, at: PeriodCityPose) {
  for (const end of sides) {
    const t = -8 - 7.25 * end;
    const a = sennindaiRail(t - 4.55), d = sennindaiRail(t + 4.55);
    const x = (a.x + d.x) / 2, z = (a.z + d.z) / 2, c = Math.cos(at.heading), s = Math.sin(at.heading);
    b.frame(at.x + c * x + s * z, at.y + a.h, at.z - s * x + c * z,
      at.heading + Math.atan2(d.x - a.x, d.z - a.z) + Math.PI / 2);
    tozanCoach(b, end);
    b.tint('#393732').box('metal', -7.4 * end - .42, -7.4 * end + .42, .6, .82, -.24, .24);
    if (end === 1) b.beacon(7.06, 1.48, -.85, 2.5, 1.98, 1.37, .31);
  }
}

export function ohiradaiUpper(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  if (from > SENNINDAI || to <= SENNINDAI || !layout.street.hakone1986) return;
  const at = poseAt(layout.course, SENNINDAI), rand = seeded(19865040), saved = b.print;
  b.frame(at.x, at.y, at.z, at.heading);
  bank(b, layout, at, rand);
  bench(b, rand);
  portals(b, at);
  cabin(b, at);
  starter(b, at);
  train(b, at);
  b.print = saved;
  b.frame(0, 0, 0, 0);
}
