import { PAPER_LIGHT, type CityMeshBuilder } from './geometry';
import { FLORA_KIND } from './flora';
import { CANAL_COPING, CANAL_DECK, canalDistance, hashInts, periodCityPlantingClear, periodCityReach, poseAt, seeded, type PeriodCanal, type PeriodCityLayout, type PeriodOpenRun } from './layout';
import { paintedFront, paintedSide } from './painted-shops';

// From the bridge centre to the first pair of lamps. Leave the deck and its shoulders dark.
const FIRST_LAMP = 10.8, LAMP_SPACING = 4.2;

/** Across the garden, a low run of tiled shops in front of the apartments.
 * We see down the sides of the buildings as the road rounds the bend. */
function westernTown(b: CityMeshBuilder, layout: PeriodCityLayout, crossing: number): void {
  const pose = poseAt(layout.course, crossing);
  // The near bank is open park. Stagger the buildings behind it and
  // keep slivers of the upper floors visible through the gaps.
  const bays = ['shoji', 'curtain', 'slats', 'tea', 'blind', 'counter'] as const;
  for (let i = 0; i < 4; i++) {
    const x = pose.x + 24 + i * 12, z = pose.z + [37, 46, 41, 53][i]!;
    if (!periodCityPlantingClear(layout, x, z + 2, 6)) continue;
    const rng = seeded(hashInts(6038, i, 1950));
    b.frame(x, pose.y, z, 0);
    const h = 3 + rng() * .46;
    b.tint('#6a4745').box('wall', -4.27, 4.27, -.85, h, 0, 4, 'b');
    b.tint('#343349').gableRoof('roof', -4.27, 4.27, 0, 4, h, .94, .62);
    b.tint('#b69478').gableEnds('wall', -4.27, 4.27, 0, 4, h, .94);
    b.tint('#885544').box('metal', -4.67, 4.67, h - .48, h - .21, -.64, .02, 'tk');
    for (let j = 0; j < 5; j++) {
      const u = (j - 2) * 1.64, art = bays[(i + j) % bays.length]!;
      paintedFront(b, art, u - .74, u + .74, .61, 2.45, -.055, .33 + .26 * rng());
      b.tint('#472331').front('metal', u - .84, u - .71, .02, h - .27, -.09);
      if (j === 0 || j === 3) {
        b.colour.setRGB(1.86, .79, .16);
        b.front('lamp', u + .44, u + .72, 1.92, 2.46, -.47);
      }
    }
    paintedSide(b, 'shoji', -4.3, .33, 2.22, .94, 2.32, -1, .44);
    paintedSide(b, 'boards', -4.3, 2.25, 3.68, .1, 2.6, -1);
  }
  const storeys = [2, 4, 3, 5, 2, 4, 3, 4];
  for (const [i, floors] of storeys.entries()) {
    const rng = seeded(hashInts(6038, i, 1929));
    const x = pose.x + 32 + i * 13.4, z = pose.z + 71 + rng() * 14;
    const h = 2.85 * floors, half = 5.24 + .85 * rng();
    if (!periodCityPlantingClear(layout, x, z + 4, 8)) continue;
    b.frame(x, pose.y, z, 0);
    b.tint(['#aa8b7e', '#8f8499', '#a59ca6'][i % 3]!).box('wall', -half, half, -1.5, h, 0, 8, 'b');
    b.tint('#544d63').box('roof', -half - .21, half + .21, h, h + .27, -.47, 8.15);
    if (i % 3) {
      b.tint('#807489').box('wall', -2.1, 1.6, h + .27, h + 2.13, 2, 5.4, 'b');
      b.tint('#302c47').cylinder('metal', -.52, h + 2.13, 3.6, .067, 1.96, 5);
      b.box('metal', -1.43, .41, h + 3.74, h + 3.84, 3.5, 3.7);
    } else {
      b.tint('#716780').cylinder('metal', 2.81, h + .27, 3.5, 1.08, 1.76, 10);
      b.tint('#443748').cylinder('metal', 2.81, h + 2.03, 3.5, 1.16, .21, 10);
    }
    for (let floor = 0; floor < floors; floor++) {
      const y = floor * 2.85 + .77;
      // Projecting slabs wrap around the near corner. The open balconies
      // catch the room lights along their rails.
      b.tint('#b7a595').box('metal', -half - .5, half, y - .49, y - .26, -.75, 0, 'k');
      b.box('metal', -half - .5, -half, y - .49, y - .26, 0, 8, 'fr');
      for (let k = 0; k < 10; k++) {
        const gain = rng(), lit = gain > .35;
        const glow = .14 + .88 * gain ** 2;
        if (lit) b.colour.setRGB(glow, (.4 + .29 * rng()) * glow, (.12 + .18 * rng()) * glow);
        else b.tint('#322e48');
        if (k >= 6) {
          const v = (k - 6) * 1.88 + 1.17;
          b.side(lit ? 'lamp' : 'metal', -half - .052, v - .56, v + .56, y, y + 1.38, -1);
        } else {
          const u = (k - 2.5) * 1.64;
          b.front(lit ? 'lamp' : 'metal', u - .62, u + .62, y, y + 1.38, -.052);
          b.tint('#564052').front('metal', u - .045, u + .045, y, y + 1.38, -.1);
        }
      }
      b.tint('#564052').front('metal', -half - .5, half, y + .28, y + .4, -.74);
      b.side('metal', -half - .49, 0, 8, y + .28, y + .4, -1);
      for (const u of [-half - .46, 0, half - .08])
        b.front('metal', u - .064, u + .064, y - .26, y + .3, -.74);
    }
  }
}

/** Pack the lamp stations into the water strip for nature-water.ts. Its pond
 * reflections repeat every twelve units, measured separately from either side
 * of the bridge. A positive multiple of the repeat keeps both endpoints valid.
 * The blue channel marks the narrow canal, distinct from the Nara pond. */
export function okazakiWater(b: CityMeshBuilder, start: number, end: number): void {
  const station = (x: number) => (16 + (Math.abs(x) - FIRST_LAMP) / LAMP_SPACING) * 12 / 8192;
  b.colour.setRGB(station(start), station(end), .375);
}

/** An andon on a lacquered post. The taller lanterns face the bend and the
 * lower ones trace the opposite shore. */
export function okazakiLantern(b: CityMeshBuilder, tall: boolean): void {
  const sill = tall ? 3.74 : 1.58, cap = sill + .84;
  b.tint('#9d8e7e').box('stone', -.33, .33, -.42, .35, -.33, .33, 'b');
  b.tint('#ad5939').box('metal', -.12, .12, .35, sill - .09, -.12, .12, 'bt');
  b.tint('#ffb74a').box('metal', -.16, .16, sill - .22, sill - .16, -.16, .16, 'bt');
  b.tint('#522627').box('metal', -.38, .38, sill - .11, sill, -.38, .38);
  b.tint('#323048').gableRoof('roof', -.34, .34, -.34, .34, cap, .23, .13);
  b.gableEnds('wall', -.34, .34, -.34, .34, cap, .23);
  b.tint('#884025').box('metal', -.37, .37, cap - .06, cap, -.37, .37);
  for (const x of [-.29, .29]) for (const z of [-.29, .29])
    b.box('metal', x - .04, x + .04, sill, cap, z - .04, z + .04, 'bt');
  b.colour.setRGB(2.55, .99, .19);
  b.paperLight(PAPER_LIGHT.andon, () => b.box('lamp', -.28, .28, sill, cap, -.28, .28, 'bt'));
  b.beacon(0, sill + .42, 0, 2.55, .99, .19, .61);
}

/** Keiryū-bashi. The dressed base continues into the bank. Through the open
 * bronze rails the reflections remain visible from the road. */
export function okazakiParapet(b: CityMeshBuilder, width: number, half: number, side: number): void {
  const x = side * (width + CANAL_DECK + .11);
  b.tint('#958880').box('stone', x - .19, x + .19, -.55, .21, -half, half, 'b');
  b.tint('#d7c3a6').box('stone', x - .215, x + .215, .21, .285, -half, half, 'b');
  b.tint('#825032').box('metal', x - .077, x + .077, .905, .997, -half, half);
  b.colour.setRGB(2.15, 1.36, .59);
  b.box('metal', x - .086, x + .086, .997, 1.024, -half, half, 'b');
  b.tint('#71503e').box('metal', x - .042, x + .042, .398, .435, -half, half);
  for (let j = 0; j <= 48; j++) {
    const z = half * (j / 24 - 1);
    if (j % 8) {
      b.tint('#84604c').box('metal', x - .023, x + .023, .285, .91, z - .023, z + .023, 'bt');
    } else {
      const end = j === 0 || j === 48;
      b.tint('#b2a194').box('stone', x - .18, x + .18, end ? -.55 : .28, .42, z - .18, z + .18, 'b');
      b.tint('#ccbeaa').box('stone', x - .14, x + .14, .42, 1.07, z - .14, z + .14, 'bt');
      b.tint('#754330').box('metal', x - .175, x + .175, 1.07, 1.166, z - .175, z + .175);
      b.colour.setRGB(2.45, 1.14, .34);
      b.box('metal', x - .18, x + .18, 1.092, 1.123, z - .18, z + .18, 'bt');
      b.cylinder('metal', x, 1.165, z, .117, .043, 8);
      if (end) {
        // Name plate with raised brass trim on the inner face of the end piers.
        const u = x - side * .148;
        b.box('metal', u - .013, u + .013, .505, .964, z - .094, z + .094, 'b');
        b.tint('#393445').side('metal', u - side * .019, z - .071, z + .071, .524, .945, -side as -1 | 1);
      }
    }
  }
}

/** Low granite path lights for the lawn beyond the bend. The short posts
 * rise just above the clipped hedge, below the avenue's street lamps. */
function pathLight(b: CityMeshBuilder): void {
  b.tint('#a48b78').box('stone', -.112, .112, .03, 1.63, -.112, .112, 'bt');
  b.tint('#766972').box('stone', -.316, .316, 1.59, 1.72, -.316, .316, 'bt');
  b.colour.setRGB(2.24, .74, .16);
  b.paperLight(PAPER_LIGHT.andon, () => b.box('lamp', -.228, .228, 1.72, 2.23, -.228, .228, 'bt'));
  for (const x of [-.228, .228]) for (const z of [-.228, .228])
    b.tint('#763b2a').box('stone', x - .035, x + .035, 1.72, 2.23, z - .035, z + .035, 'bt');
  b.tint('#665969').box('stone', -.368, .368, 2.23, 2.36, -.368, .368);
  b.tint('#97816c').box('stone', -.212, .212, 2.36, 2.47, -.212, .212, 'b');
}

/** The north bank looks straight across the canal towards Niōmon-dōri. The 1979-83 aerial shows only trees along it.
 * Keep the planting parallel to the water even where the road turns. */
export function okazakiBank(b: CityMeshBuilder, layout: PeriodCityLayout, canal: PeriodCanal, crossing: number): void {
  const pose = poseAt(layout.course, crossing), summer = layout.course.storySummer;
  // The town was a stand-in for the park's west side: the museum and the library stand there in fact.
  if (!layout.landmarks.some(l => l.kind === 'modern-art-museum')) westernTown(b, layout, crossing);
  for (const side of [-1, 1]) {
    const west = side > 0;
    // Okazaki's survey runs east to west (+X). Find the bank tangent at each station.
    const place = (distance: number, setback: number) => {
      const x = pose.x + side * distance;
      for (let i = 1; i < canal.points.length; i++) {
        const [ax, az] = canal.points[i - 1]!, [bx, bz] = canal.points[i]!;
        if (x < ax || x >= bx) continue;
        const z = az + (bz - az) * (x - ax) / (bx - ax);
        b.frame(x, pose.y - .06, z + canal.width / 2 + setback, Math.atan2(az - bz, bx - ax));
        return true;
      }
      return false;
    };
    for (let i = 0; i < 17; i++) {
      if (!place(FIRST_LAMP + i * LAMP_SPACING, 1.21)) continue;
      const rng = seeded(hashInts(i, side, 6038));
      if (i % 3 === 0) {
        const gold = (i + side) % 2 === 0;
        const scale = west ? .69 + rng() * .24 : i === 0 ? 1.3 : 1.09 + rng() * .44;
        b.plant(FLORA_KIND.maple, side * 1.61, 0, west ? 3.25 + rng() * 7.2 : 1.48, rng() * 6.28, scale,
          summer ? .1 : gold ? 1.93 : 1.55, summer ? .3 : gold ? .61 : .074, .026, west ? (gold ? 2 : 0) : Math.floor(rng() * 1000));
      }
      for (let j = 0; j < 3; j++)
        b.plant(FLORA_KIND.bush, side * (.88 + j * 1.05), .05, rng() + .32, rng() * 6.28, .71 + rng() * .7,
          summer ? .1 : .75 + rng(), .18 + .33 * rng(), .04, Math.floor(rng() * 1000));
      okazakiLantern(b, i % 3 === 1);
    }
  }
  b.frame(0, 0, 0, 0);
}

/** Follow the approach to the torii with bank planting. Anchor all positions
 * to the gate, independent of chunk cuts. */
export function okazakiGarden(b: CityMeshBuilder, layout: PeriodCityLayout, run: PeriodOpenRun, gate: number, from: number, to: number): void {
  const canals = layout.street.canals ?? [], side = run.side;
  for (let p = gate - 110; p < gate + 488; p += 2) {
    if (p < from || p >= to || Math.abs(p - gate) < 4) continue;
    const lawn = p >= gate + 116;
    if (lawn && (p - gate) % 8 !== 0) continue;
    const pose = poseAt(layout.course, p), reach = periodCityReach(layout, p, side, 26);
    const rng = seeded(hashInts(p, side, 6038));
    const place = (setback: number, margin: number) => {
      if (setback + margin >= reach) return false;
      const offset = (pose.width + setback) * side;
      const x = pose.x + Math.cos(pose.heading) * offset, z = pose.z - Math.sin(pose.heading) * offset;
      if (canalDistance(canals, x, z) < CANAL_COPING + margin) return false;
      b.frame(x, pose.y - .05, z, pose.heading + side * Math.PI / 2);
      return true;
    };
    if (lawn) {
      // Beyond the torii the path turns by the park. Keep gaps
      // between the trees for the view back over the roofs at sunset.
      const station = (p - gate) / 8, summer = layout.course.storySummer;
      if (station % 3 === 0 && place(3.02, .5)) pathLight(b);
      if (place(5.77, 2.36)) {
        for (let i = 0; i < 3; i++)
          b.plant(FLORA_KIND.bush, i - 1 + rng() * .62, .1, rng() * .85, rng() * 6.28, 1.5 + 1.28 * rng(),
            summer ? .09 : .71 + .65 * rng(), .19 + .24 * rng(), .05, Math.floor(rng() * 1000));
      }
      if ((station + side) % 7 === 0 && place(9 + rng() * 5.8, 3)) {
        b.plant(FLORA_KIND.maple, 0, 0, 0, rng() * 6.28, .87 + .55 * rng(),
          summer ? .09 : 1.64, summer ? .3 : .125, .044, Math.floor(rng() * 1000));
      }
      b.frame(0, 0, 0, 0);
      continue;
    }
    if (place(5.4, 1.6)) {
      for (let i = 0; i < 4; i++) {
        const warm = layout.course.storySummer ? .08 : .45 + .55 * rng();
        b.plant(FLORA_KIND.bush, rng() * 2 - 1, .09, rng() * 1.6 - .84, rng() * 6.28,
          1.25 + 1.28 * rng(), warm, .16 + .18 * rng(), .035, Math.floor(rng() * 1000));
      }
      if (side > 0 && p === gate - 72) {
        // The spreading crown frames the turn above the canal. Leave the
        // lower view through to the skyline and the lights on the water.
        const green = layout.course.storySummer;
        b.plant(FLORA_KIND.maple, -1.03, 0, -1.08, 2.18, 1.26, green ? .09 : 1.5, green ? .28 : .104, .042, 325);
      } else if ((p - gate) % 8 === 0) {
        const high = !layout.course.storySummer && rng() < .57;
        const gold = !layout.course.storySummer && (!high || (p - gate) % 24 === 0);
        b.plant(FLORA_KIND.maple, .08, 0, 1.2, rng() * 6.28, .86 + .31 * rng(),
          layout.course.storySummer ? .09 : gold ? 1.92 : 1.5, layout.course.storySummer ? .28 : gold ? .55 : .104, .042, Math.floor(rng() * 1000));
      }
    }
    b.frame(0, 0, 0, 0);
  }
}
