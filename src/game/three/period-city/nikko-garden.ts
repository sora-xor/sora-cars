import { FLORA_KIND } from './flora';
import { WINDOW_KIND, type CityMeshBuilder } from './geometry';
import { siteBoard } from './signs';

// The path turns behind the ticket office and disappears into the trees.
function pathCentre(z: number): number { return 6 - .022 * Math.max(z - 20, 0) ** 2; }

/** Hanaishi-chō. Seen from Route 120, the office is on the right as you
 * enter. The cherry collection by today's gate replaced the conifer stand
 * after the 2012 windstorm. See world/research/arcade/nikko-route-119-120.md. */
export function nikkoGarden(b: CityMeshBuilder, random: () => number): void {
  const iron = '#37493e', stone = '#979589', timber = '#554134';
  // The driveway is six metres east of the plot centre. Two low walls
  // step down with the street rather than cutting across the entrance.
  for (const [lo, hi] of [[-22, 2.7], [9.3, 22]] as const) {
    const count = Math.ceil((hi - lo) / 3), step = (hi - lo) / count;
    for (let i = 0; i < count; i++) {
      const x = lo + step * i, h = .56 - (x + step / 2) * .015;
      b.tint('#747368').box('stone', x, x + step, -.63, h, .3, .8);
      b.tint(stone).box('stone', x, x + step, h, h + .11, .25, .84);
      b.tint(iron).box('metal', x, x + step, h + .92, h + .97, .53, .58);
      for (let k = 0; k < 12; k++) {
        const px = x + step * (k + .5) / 12;
        b.box('metal', px - .017, px + .017, h + .1, h + 1, .54, .58);
      }
    }
  }
  for (const side of [-1, 1]) {
    const x = 6 + side * 3.28;
    b.tint('#87857b').box('granite', x - .4, x + .4, -.5, 2.32, .07, .94);
    b.tint('#c0bcaa').box('granite', x - .49, x + .49, 2.32, 2.5, 0, 1.02);
    b.tint(stone).box('granite', x - .36, x + .36, 2.5, 2.6, .13, .89);
    // Open iron leaves against the drive, clear of the pavement.
    for (const y of [.32, 1.61]) b.tint(iron).box('metal', x - .05, x + .05, y, y + .085, .9, 3.65);
    for (let i = 0; i < 13; i++) {
      const z = .95 + i * .22;
      b.box('metal', x - .026, x + .026, .21, 1.84, z, z + .042);
    }
  }
  b.tint('#c4b9a0').flat('stone', 3.18, 8.82, 0, 20, .12);
  for (let z = 20; z < 41; z += 3) {
    const x = pathCentre(z), next = pathCentre(z + 3);
    b.face('stone', [[x - 2.82, .12, z], [x + 2.82, .12, z],
      [next + 2.82, .12, z + 3], [next - 2.82, .12, z + 3]], [0, 1, 0]);
  }
  // An estimate of the old one-storey reception building. Keep the later
  // field station and present-day park wayfinding out of this scene.
  b.tint(stone).box('stone', -5, 2.7, -.6, .32, 7.3, 13.6);
  b.tint('#cbbfa2').box('wall', -4.9, 2.6, .32, 3.15, 7.4, 13.5);
  b.gableEnds('wall', -4.9, 2.6, 7.4, 13.5, 3.15, 1.24);
  b.tint('#44554e').gableRoof('roof', -4.9, 2.6, 7.4, 13.5, 3.15, 1.24, .74);
  b.tint(timber).box('wall', -5.35, 3.05, 2.84, 3.02, 6.65, 6.8);
  b.window = [random(), WINDOW_KIND.office];
  for (let i = 0; i < 5; i++) {
    const x = -4.42 + i * 1.34;
    b.tint(timber).front('wall', x, x + 1.34, 1, 2.58, 7.36);
    b.tint('#655545').front('glass', x + .055, x + 1.28, 1.09, 2.48, 7.33);
  }
  for (let i = 0; i < 4; i++) {
    const z = 8.05 + i * 1.2;
    b.tint(timber).side('wall', 2.64, z, z + 1.2, 1, 2.58, 1);
    b.tint('#655545').side('glass', 2.67, z + .055, z + 1.14, 1.09, 2.48, 1);
  }
  b.tint(timber).box('wall', -.96, 2.45, 1.42, 2.48, .12, .31);
  for (const x of [-.64, 2.13]) b.box('wall', x - .08, x + .08, -.18, 2.51, .31, .5);
  const old = b.print;
  b.print = siteBoard('nikkoGarden');
  b.colour.setRGB(0, 0, 1); // Painted lettering.
  b.front('sign', -.88, 2.37, 1.5, 2.4, .1);
  b.print = old;

  // Leave the paved drive and reception windows open. The cedar mesh
  // stands in for the two local evergreen cypresses, nezuko and asunaro.
  for (let z = 4; z < 40; z += 6) for (let x = -18; x < 20; x += 6) {
    const px = x + random() * 2 - 1, pz = z + random() * 2 - 1;
    if (Math.abs(px - pathCentre(pz)) < 4.5 || (z < 16 && x >= -6 && x <= 0)) continue;
    const shade = .8 + .35 * random();
    b.plant(FLORA_KIND.cedar, px, -.45, pz, random() * Math.PI * 2, .5 + random() * .65,
      .08 * shade, .22 * shade, .12 * shade, Math.floor(random() * 10000));
  }
  // A lower canopy behind the office and beside the conifers.
  for (let i = 0; i < 31; i++) {
    const x = random() * 38 - 19, z = 4 + random() * 35;
    if (Math.abs(x - pathCentre(z)) < 5 || (x > -8 && x < 4 && z < 17)) continue;
    b.plant(FLORA_KIND.maple, x, -.36, z, random() * Math.PI * 2, .55 + random() * .48,
      .12, .24 + .11 * random(), .08, Math.floor(random() * 10000));
  }
  for (let i = 0; i < 110; i++) {
    const x = random() * 42 - 21, z = 1.7 + random() * 28;
    if (Math.abs(x - pathCentre(z)) < 4.5 || (x > -6 && x < 3 && z > 6 && z < 15)) continue;
    b.plant(FLORA_KIND.bush, x, -.015 * x, z, random() * Math.PI * 2, .8 + random() * .7,
      .16, .31, .09, Math.floor(random() * 10000));
  }
}

/** The apron fans out to the walk, which climbs west with the road. */
export function gardenDrive(b: CityMeshBuilder, clearance: number): void {
  const kerb = 1.6 - clearance;
  b.tint('#c4b9a0').face('stone', [[2.85, .19, kerb], [9.15, .09, kerb], [8.82, .12, 0], [3.18, .12, 0]], [0, 1, 0]);
}
