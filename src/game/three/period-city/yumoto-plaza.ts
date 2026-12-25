import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';
import { FLORA_KIND } from './flora';
import { poseAt, seeded, type PeriodCityCourse, type PeriodLandmark } from './layout';
import { flowerBox } from './mountain-shops';
import { shopPools } from './shop-light';
import { siteBoard } from './signs';
import { stationBus } from './station-bus';
import { face } from './valley-bank';

const iron = '#333834', ivory = '#eee6d1', red = '#cb4328';

function light(b: CityMeshBuilder, x: number, y: number, z: number, h: number) {
  b.tint(iron).cylinder('metal', x, y, z, .065, h, 8);
  b.cylinder('metal', x, y + h, z, .21, .1);
  b.colour.setRGB(2.15, 1.64, .85);
  b.cylinder('lamp', x, y + h + .1, z, .17, .4);
  b.beacon(x, y + h + .29, z, 1.55, .89, .32, .55);
  b.tint(iron).cylinder('metal', x, y + h + .5, z, .23, .075);
}

/** The town's 1985 photograph shows a flared, louvred plinth with a
 * shallow arch over the display. Render a static visitor message. */
function welcome(b: CityMeshBuilder) {
  b.tint('#8e8781').box('stone', -1.48, 1.48, -.12, .35, -.4, .48);
  b.tint('#323633').box('metal', -.86, .86, .34, 2.59, -.2, .2);
  for (let j = 0; j < 7; j++) {
    const w = .83 + j * .094, y = .43 + j * .305;
    b.tint('#5c554a').box('metal', -w, w, y, y + .125, -.34, .34, '');
  }
  b.tint(ivory).box('floodlit', -2.12, 2.12, 2.5, 4.49, -.26, .26, '');
  const arc = (j: number, z: number): Vec3 => [j * .53, 4.78 - .018 * j * j, z];
  for (let j = -4; j < 4; j++) {
    for (const s of [-1, 1]) {
      const z = .26 * s;
      b.face('floodlit', [[j * .53, 4.48, z], [(j + 1) * .53, 4.48, z], arc(j + 1, z), arc(j, z)], [0, 0, s]);
    }
    face(b, 'metal', [arc(j, -.26), arc(j + 1, -.26), arc(j + 1, .26), arc(j, .26)]);
  }
  b.print = siteBoard('yumotoInformation');
  b.tint(ivory).front('sign', -1.56, 1.56, 4.044, 4.54, -.28);
  b.tint('#201e22').front('metal', -1.81, 1.81, 2.71, 4, -.28);
  b.print = siteBoard('yumotoGuide');
  b.tint('#ffe0ae').front('sign', -.83, 1.58, 3.13, 3.82, -.31);
  b.print = siteBoard('yumotoLine');
  b.front('sign', -.87, 1.63, 2.8, 3.11, -.31);
  // Low resolution mountain motif, outlined like a dot-matrix graphic.
  b.colour.setRGB(1.4, .73, .19);
  for (let j = 0; j < 7; j++) {
    const w = (j < 4 ? j + 1 : 7 - j) * .095;
    b.front('lamp', -1.38 - w, -1.38 + w, 2.96 + .108 * j, 3.04 + .108 * j, -.31);
  }
}

/** Use the town's wet-pavement falloff either side of a pair of lamps. */
function spill(b: CityMeshBuilder, x: number, y: number, z: number, half: number, run: number) {
  if (!shopPools.value) return;
  const saved = b.print;
  b.print = [0, 0, 1, 1];
  b.colour.setRGB(.094, .34, run);
  for (const side of [-1, 1]) b.flat('pool', x - half, x + half, z, z + side * run, y);
  b.print = saved;
}

function landing(b: CityMeshBuilder) {
  // A continuous walk through the kerb opening to the bridge.
  b.tint('#b6aa98').box('stone', -3.1, 3.1, -.07, .072, 5.4, 28);
  for (let z = 6.9; z < 28; z += 1.6) b.tint('#7e7165').flat('ground', -3.1, 3.1, z, z + .035, .079);
  for (const s of [-1, 1]) {
    const x = 4.1 * s;
    for (const z of [16, 23]) {
      b.tint('#968875').box('stone', x - .78, x + .78, -.12, .56, z - 2.45, z + 2.45);
      b.tint('#49362d').flat('ground', x - .64, x + .64, z - 2.3, z + 2.3, .58);
      for (let i = -3; i <= 3; i++) b.plant(FLORA_KIND.bush, x, .54, z + i * .64, i, .88, .19, .36, .095, 28 + i);
    }
    b.plant(s > 0 ? FLORA_KIND.pine : FLORA_KIND.maple, x * 1.66, -.09, 20, .6, .79, .29, .42, .17, 78 + s);
    light(b, x, 0, 19.5, 3.15);
    light(b, x, 0, 12.3, 2.68);
    flowerBox(b, x, 0, 11.45, false, 24 + s);
    flowerBox(b, x, 0, 10.91, false, 6 + s);
    spill(b, x * .64, .089, 12.3, 2.95, 5.1);
    spill(b, x * .64, .089, 19.5, 2.95, 6.2);
    for (const u of [1.65, 2.56]) {
      b.tint(iron).cylinder('metal', s * u, .07, 7.25, .09, .82);
      b.tint('#fad185').cylinder('floodlit', s * u, .7, 7.25, .096, .09);
    }
  }
}

function footbridge(b: CityMeshBuilder) {
  b.tint('#918982').box('stone', -2.36, 2.36, -.45, .093, 27.94, 96, '');
  b.tint('#b6ac97').flat('floodlit', -2.07, 2.07, 28, 96, .102);
  for (const z of [28, 62, 96]) spill(b, 0, .124, z, 2.17, 8.8);
  for (const z of [46, 65, 84]) {
    b.tint('#8c8882').box('stone', -1.1, 1.1, -8.3, -1.4, z - .66, z + .66);
    b.box('stone', -2.06, 2.06, -1.57, -1.12, z - .71, z + .71);
  }
  for (const s of [-1, 1] as const) {
    const x = s * 2.18;
    b.tint('#5b6865').box('metal', x * .8 - .09, x * .8 + .09, -1.12, -.44, 28, 96);
    for (const y of [.23, .87, 1.16]) b.tint(red).box('floodlit', x - .073, x + .073, y, y + .088, 28, 96);
    for (let j = 0; j <= 34; j++) {
      const z = 28 + 2 * j, main = j % 17 === 0;
      const w = main ? .275 : .088, h = main ? 1.49 : 1.29;
      b.tint(red).box('floodlit', x - w, x + w, .09, h, z - w, z + w);
      b.tint(iron).box('metal', x - w * 1.09, x + w * 1.09, h, h + .095, z - w * 1.09, z + w * 1.09);
      if (j < 34) for (let i = 1; i <= 5; i++) {
        const at = z + i / 3;
        for (const side of [-1, 1] as const)
          b.tint('#b43721').side('floodlit', x + side * .025, at - .023, at + .023, .31, .87, side);
      }
      if (main) light(b, x, h + .09, z, .39);
    }
    b.tint('#9d8b75').box('stone', x - .42, x + .42, -.05, 1.06, 26.48, 27.86);
    b.print = siteBoard('ajisaiBashi');
    b.tint('#f7d493').front('sign', x - .39, x + .39, .59, .85, 26.46);
  }
}

/** A long 1970s hotel with a stepped podium, recessed room bays, projecting
 * stair cores, and the lower adjoining wing before its 1996 conversion. */
function fujiya(b: CityMeshBuilder, at: ReturnType<typeof poseAt>) {
  const rand = seeded(19730922), slab = '#e1d4bb', bronze = '#695143';
  // The bridge lands three metres behind the coping. Its path turns
  // towards the lobby, clear of the last pair of railings.
  const x = at.x + Math.cos(at.heading) * 96, z = at.z - Math.sin(at.heading) * 96;
  const dx = 144 - 40 * Math.cos(1.03) - 5 * Math.sin(1.03) - x;
  const dz = -18 + 40 * Math.sin(1.03) - 5 * Math.cos(1.03) - z;
  b.frame(x, at.y + .048, z, Math.atan2(dx, dz));
  const distance = Math.hypot(dx, dz);
  // Rise gently from deck level to the hotel terrace as the bank rises.
  const grade = (z: number) => .056 + .14 * z / distance;
  b.tint('#bdad95');
  face(b, 'ground', [[-2.66, grade(-1.24), -1.24], [2.66, grade(-1.24), -1.24],
    [2.66, grade(distance + 1), distance + 1], [-2.66, grade(distance + 1), distance + 1]]);
  for (const s of [-1, 1]) {
    b.tint(ivory).box('stone', s * 2.69 - .1, s * 2.69 + .1, -.13, .25, 1, 23);
    for (const z of [4, 13, 22]) {
      light(b, s * 2.7, .25, z, 2.55);
      spill(b, s * 1.98, grade(z) + .032, z, 2, 4.44);
    }
    for (let j = 0; j < 15; j++)
      b.plant(FLORA_KIND.bush, s * 3.61, -.1, 1.1 + j * 1.38, j, 1.4, .15, .35, .17, 23 + j);
  }
  b.frame(144, .17, -18, 1.03);
  b.tint('#978474').box('stone', -54, 53, -2.4, 2.9, -5, 22);
  b.tint(slab).box('wall', -53, 53, 2.89, 9.45, -4, 22);
  b.tint('#b99975').box('wall', -51, 51, 9.45, 30.75, 1.4, 20);
  for (let k = -12; k < 12; k++) {
    const x = k * 4.2;
    b.tint(bronze).box('metal', x - .09, x + .09, 9.4, 30.7, .05, 1.51);
    for (let j = -1; j < 6; j++) {
      const y = j < 0 ? 4.3 : 9.64 + 3.47 * j, z = j < 0 ? -4.05 : 1.365;
      b.window = [rand(), j < 0 ? WINDOW_KIND.hall : WINDOW_KIND.home];
      b.tint('#b6aa93').front('glass', x + .18, x + 4, y + .22, y + (j < 0 ? 3.7 : 2.8), z);
      b.tint(bronze).front('metal', x + 2.02, x + 2.12, y, y + 2.8, z - .072);
    }
  }
  for (let j = 0; j <= 6; j++) {
    const h = 9.45 + j * 3.47;
    b.tint(slab).box('floodlit', -51.6, 51.6, h, h + .61, -.28, 20.46, '');
    b.tint(bronze).box('metal', -51.6, 51.6, h + .97, h + 1.08, -.14, .06);
  }
  for (const x of [-51, -12.6, 37.8]) {
    b.tint(slab).box('wall', x - 1.64, x + 1.64, 9.26, 32.25, -.96, 21);
    for (let j = 0; j < 6; j++) {
      const h = 10.5 + j * 3.47;
      b.window = [rand(), WINDOW_KIND.hall];
      b.tint('#b8a397').front('glass', x - .6, x + .6, h, h + 1.45, -1);
    }
  }
  b.tint('#954c34').box('roof', -53, 53, 31.2, 31.72, -.62, 21);
  b.tint(slab).box('wall', -34, 1, 31.62, 35.95, 3.4, 16);
  b.print = siteBoard('yumotoHotel');
  b.tint('#ffe1a0').front('sign', -32.4, -.56, 31.83, 35.82, 3.33);
  b.tint('#b79063').box('wall', -51, -33, 3.5, 4.06, -11, -4, '');
  for (const x of [-50, -43, -34]) b.tint(slab).box('stone', x - .3, x + .3, 0, 3.7, -10.6, -10);
  b.colour.setRGB(1.1, .88, .58);
  b.soffit(-51, -33, -11, -4, 3.44);
  for (let j = -50; j < -34; j += 2) {
    b.window = [rand(), WINDOW_KIND.hall];
    b.tint('#f1d5ac').front('glass', j, j + 1.88, .19, 2.77, -5.05);
  }
  spill(b, -42, .084, -6, 8.84, 6);
  // Lower leisure building facing the landing.
  b.frame(114, .17, 56, 1.29);
  b.tint('#caaf89').box('wall', -19, 19, -.55, 10.7, 0, 22);
  b.tint('#994e38').gableRoof('roof', -19, 19, 0, 22, 10.7, 2.15, 1);
  for (let i = -5; i <= 5; i++) {
    const x = i * 3.37;
    b.window = [rand(), WINDOW_KIND.hall];
    b.tint('#c6baa5').front('glass', x - 1.51, x + 1.51, 3.4, 8.81, -.06);
  }
  b.tint(ivory).box('floodlit', -19.5, 19.5, 8.83, 9.5, -.5, 22);
}

/** Passenger island and bridge are separate sites so the bus is loaded
 * with the starting grid, even when it straddles the origin chunk. */
export function yumotoPlaza(b: CityMeshBuilder, course: PeriodCityCourse, l: PeriodLandmark) {
  const at = poseAt(course, l.p), window = b.window, print = b.print;
  const yaw = at.heading + Math.PI / 2;
  if (l.kind === 'yumoto-bus') {
    b.frame(at.x, at.y - .33, at.z, yaw);
    b.tint('#686568').box('ground', -11, 11, .03, .33, 6.4, 16);
    stationBus(b, 0, 13.95, 'hakone');
    b.tint('#b6ac99').box('stone', -9, 9, .28, .52, 9.6, 12.27);
    b.tint('#dad0b9').flat('floodlit', -9, 9, 9.62, 12.24, .526);
    for (const z of [9.71, 12.02]) b.tint(ivory).flat('floodlit', -8.94, 8.94, z, z + .12, .532);
    for (const x of [-6, 0, 6]) b.tint('#b9b3a7').cylinder('floodlit', x, .52, 10, .078, 3.05);
    b.tint('#748485').box('metal', -7, 7, 3.57, 3.75, 9.53, 12.43, '');
    b.tint('#9dc5d0').front('floodlit', -7, 7, 3.47, 3.78, 9.51);
    b.colour.setRGB(.93, 1.03, .89);
    b.soffit(-7, 7, 9.53, 12.43, 3.54);
    for (const x of [-4.5, -1.5, 1.5, 4.5]) {
      b.colour.setRGB(.72, .82, .67);
      b.box('lamp', x - .81, x + .81, 3.385, 3.464, 9.71, 9.85, '');
      spill(b, x, .545, 10.91, 2, 1.29);
    }
    // Paper timetable at the head of the queue, bench between the doors.
    b.tint(iron).box('metal', 5.36, 6.67, 1.2, 2.66, 9.81, 10.17, '');
    b.tint(ivory).front('floodlit', 5.44, 6.59, 1.29, 2.58, 9.79);
    for (let j = 0; j < 13; j++) {
      const y = 1.34 + j * .071;
      b.tint(j % 4 ? '#747369' : '#883731').front('metal', 5.53, 6.49, y, y + .025, 9.77);
    }
    b.print = siteBoard('yumotoBus');
    b.tint(ivory).front('sign', 5.49, 6.53, 2.28, 2.54, 9.76);
    b.print = siteBoard('aizuBus');
    b.front('sign', 5.08, 6.94, 2.96, 3.44, 9.46);
    for (const x of [1, 2.8]) b.tint(iron).box('metal', x, x + .11, .52, 1, 10.09, 10.51);
    b.tint('#427684').box('floodlit', .65, 3.25, .94, 1.02, 10, 10.55, '');
    b.box('floodlit', .65, 3.25, 1.01, 1.41, 10, 10.11, '');
    for (const x of [-8.18, 8.18]) {
      light(b, x, .52, 10.87, 2.42);
      flowerBox(b, x, .52, 10.28, false, 36 + x);
    }
  } else {
    b.frame(at.x, at.y, at.z, yaw);
    landing(b);
    footbridge(b);
    b.frame(at.x + Math.cos(at.heading) * 10.9 + Math.sin(at.heading) * 6.6, at.y,
      at.z - Math.sin(at.heading) * 10.9 + Math.cos(at.heading) * 6.6, yaw - .69);
    welcome(b);
    fujiya(b, at);
  }
  b.frame(0, 0, 0, 0);
  b.window = window;
  b.print = print;
}
