import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import type { PeriodSide } from './layout';

/** Flower baskets fastened outside the railing. Each head faces up and out
 * from its own stem so that the sprays read in both directions on the bend. */
export function riverFlowers(b: CityMeshBuilder, side: PeriodSide, spring: boolean, rand: () => number) {
  const at = side * .38, rise = .17 * rand();
  b.tint('#56333c').box('metal', at - .24, at + .24, .38, .64, .18, 1.89);
  for (const z of [.31, 1.71]) {
    b.tint('#392f35').box('metal', at - .25, at + .25, .34, .40, z, z + .065);
    b.box('metal', side > 0 ? .07 : -.18, side > 0 ? .18 : -.07, .34, .84, z, z + .065);
  }
  for (let j = 0; j < 4; j++) {
    const x = at + rand() * .14 - .07, z = .37 + j * .42;
    const y = .75 + rise + rand() * .27;
    b.plant(FLORA_KIND.bush, x, .51, z, 6 * rand(), .73 + rand() * .27, .09, .24, .12, j);
    // Curving spear leaves, with cool dark undersides between the flowers.
    for (let i = 0; i < 12; i++) {
      const t = 2.4 * i + .35 * rand(), c = Math.cos(t), s = Math.sin(t);
      const r = .25 + rand() * .28, h = y - .09 + rand() * .24;
      const leaf: Vec3 = [x + r * c, h - .11 - .29 * rand(), z + r * s];
      const base: Vec3 = [x, .57, z], mid: Vec3 = [x + r * c * .6, h, z + r * s * .6];
      for (const k of [-1, 1]) {
        b.colour.setRGB(.067 + .055 * k * c, .13 + .17 * rand(), .097 + .17 * rand());
        b.face('floodlit', [base, [mid[0] + k * s * .094, h - .062, mid[2] - k * c * .094], leaf, mid],
          [.8 * c, .6, .8 * s]);
      }
    }
    for (let i = 0; i < 9; i++) {
      const t = i * 2.4 + rand() * .57, c = Math.cos(t), s = Math.sin(t);
      const r = .079 + rand() * .048, distance = .085 + .27 * Math.sqrt(i / 8);
      const h = y + .23 - distance * .74 + rand() * .11;
      const cx = x + distance * c, cz = z + distance * s;
      const normal: Vec3 = [.8 * c, .6, .8 * s];
      const point = (angle: number, radius: number, rise: number): Vec3 => {
        const a = r * Math.cos(angle) * radius, v = r * Math.sin(angle) * radius;
        return [cx + s * a - .6 * c * v, h + .8 * v + rise, cz - c * a - .6 * s * v];
      };
      const hue = rand();
      const centre: Vec3 = [cx, h, cz];
      const count = spring ? 5 : 4;
      for (let lobe = 0; lobe < count; lobe++) {
        const a = t + 2 * Math.PI * lobe / count;
        if (spring) b.colour.setRGB(1.36, .12 + .58 * hue, .35 + .45 * hue);
        else b.colour.setRGB(.28 + .29 * hue, .19 + .22 * hue, .84 + .54 * hue);
        b.colour.multiplyScalar(.7 + .42 * rand());
        b.face('floodlit', [centre, point(a - .66, .67, .008), point(a, 1, .023), point(a + .66, .67, .008)], normal);
      }
      b.tint(spring ? '#ffbc45' : '#dce9ff').face('floodlit',
        [point(0, .26, .012), point(2.09, .26, .012), point(4.19, .26, .012)], normal);
    }
    // A looser skirt of fine five-petal flowers in the same breeze as the
    // overhead boughs. A tilted ring hangs down over the edge of the stone.
    if (spring) for (let i = 0; i < 35; i++) {
      const t = i * 2.4 + .33 * rand(), c = Math.cos(t), s = Math.sin(t);
      const r = .067 + .067 * rand(), distance = .068 + .39 * Math.sqrt(i / 35);
      const h = y + .34 - .97 * distance ** 1.5 + rand() * .13;
      const cx = x + distance * c, cz = z + distance * s;
      const corner = (u: number, v: number): Vec3 =>
        [cx + r * (s * u - .6 * c * v), h + .8 * r * v, cz - r * (c * u + .6 * s * v)];
      b.colour.setRGB(.60 + .51 * rand(), .13 + .72 * rand(), 1);
      b.face('flower', [corner(-1,-1), corner(1,-1), corner(1,1), corner(-1,1)], [.8 * c, .6, .8 * s]);
    }
  }
}

/** Bronze-capped andon with translucent paper panes and a waist rail. */
export function riverLight(b: CityMeshBuilder, side: PeriodSide): void {
  const x = .28 * side;
  b.tint('#918286').box('granite', x - .18, x + .18, -1.2, 1.02, -.18, .18);
  b.tint('#462b28').box('metal', x - .25, x + .25, 1.02, 1.1, -.25, .25);
  b.colour.setRGB(1.68, .67, .132);
  b.box('lamp', x - .19, x + .19, 1.1, 1.63, -.19, .19, 'bt');
  b.tint('#321e27').box('metal', x - .21, x + .21, 1.29, 1.32, -.21, .21, 'bt');
  for (const i of [-.19, .19]) for (const j of [-.19, .19]) {
    b.box('metal', x + i - .026, x + i + .026, 1.08, 1.67, j - .026, j + .026, 'bt');
  }
  b.box('metal', x - .27, x + .27, 1.63, 1.68, -.27, .27, '');
  b.tint('#605672').gableRoof('roof', x - .25, x + .25, -.25, .25, 1.69, .13, .05);
  b.beacon(x, 1.39, 0, 1, .45, .071, .48);
}
