import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { hipGable, skirt } from './hip-gable';
import { placed } from './placed';
import { paperLamp } from './town-eaves';

/**
 * Kikusui-rō (菊水楼), the inn at the corner before Kasuga's first torii: the two-storey house of 1891, the three-storey one
 * of 1901 beside it, and the gate on Sanjō-dōri, brought from Enjō-ji in the Meiji era. The cultural register gives their
 * places, storeys and ground areas; photographs give the galleries, the wall and the gate; the GSI aerial survey of 1984-86
 * gives the roofs. The white annexe on the west is in that survey too, but its front is a photograph of 2019
 * (world/research/routes/nara-1986.md). x runs along the drive, its origin at 1,402 m.
 */
type Random = () => number;
const TILE = '#54575c', EDGE = '#3e4145', TIMBER = '#3b2c24', BEAM = '#4d3a2e', UNDER = '#2c211b', CREAM = '#cfc4a8', WHITE = '#ece9e0', STONE = '#8b857a';

/** A timber house of glazed galleries, centred on the frame: a lean-to roof and a railed walk round every upper floor. */
function galleries(b: CityMeshBuilder, random: Random, hx: number, hz: number, floors: number, storey: number, rise: number): void {
  const base = .55;
  b.tint(STONE).box('stone', -hx - .6, hx + .6, -1.2, base - .1, -hz - .6, hz + .6, 'b');
  for (let floor = 0; floor < floors; floor++) {
    const y = base + floor * storey, top = y + storey, in_ = floor * .12, wx = hx - in_, wz = hz - in_;
    b.tint(TIMBER).box('wall', -wx, wx, y - .3, top, -wz, wz, 'bt');
    for (const [half, at, along] of [[wx, wz, true], [wz, wx, false]] as const) for (const s of [-1, 1] as const) {
      const count = Math.round(2 * half / 1.95), w = 2 * half / count, out = s * at;
      // A cream band under the eaves, and the panes of the gallery between dark posts.
      b.tint(CREAM); if (along) b.front('wall', -half, half, top - .72, top - .34, out + s * .02, s); else b.side('wall', out + s * .02, -half, half, top - .72, top - .34, s);
      for (let i = 0; i < count; i++) {
        const a = -half + i * w + .09, c = a + w - .18, low = y + (floor ? .42 : .75);
        b.window = [random(), WINDOW_KIND.home]; b.tint('#6a6552');
        if (along) b.front('glass', a, c, low, top - .82, out + s * .03, s); else b.side('glass', out + s * .03, a, c, low, top - .82, s);
        b.tint(BEAM); for (const u of [a - .09, (a + c) / 2]) if (along) b.front('wall', u - .05, u + .05, y, top - .3, out + s * .06, s); else b.side('wall', out + s * .06, u - .05, u + .05, y, top - .3, s);
      }
    }
    if (floor) { // The walk with its rail, over the lean-to roof of the floor below.
      skirt(b, wx + 1.45, wz + 1.45, wx + .02, wz + .02, y - .62, y - .1, TILE, EDGE, UNDER);
      const rx = wx + .72, rz = wz + .72;
      b.tint(BEAM);
      for (const [low, high] of [[y - .06, y + .05], [y + .34, y + .4], [y + .74, y + .82]] as const) for (const s of [-1, 1]) {
        b.box('wall', -rx, rx, low, high, s * rz - .045, s * rz + .045, ''); b.box('wall', s * rx - .045, s * rx + .045, low, high, -rz, rz, '');
      }
      for (const s of [-1, 1]) {
        for (let i = 0; i <= Math.round(rx); i++) { const x = -rx + i * 2 * rx / Math.round(rx); b.box('wall', x - .045, x + .045, y - .06, y + .8, s * rz - .045, s * rz + .045, 'bt'); }
        for (let i = 1; i < Math.round(rz); i++) { const z = -rz + i * 2 * rz / Math.round(rz); b.box('wall', s * rx - .045, s * rx + .045, y - .06, y + .8, z - .045, z + .045, 'bt'); }
      }
    }
  }
  const eave = base + floors * storey - .1;
  hipGable(b, { hx, hz, over: 1.6, eave, foot: eave + rise * .44, ridge: eave + rise, gx: hx - 1.1, gz: hz - 1.6, roof: TILE, edge: EDGE, under: UNDER, gable: BEAM });
}

/** The gate: a tiled roof on four posts over dark plank doors, plastered bays either side, and two great lanterns. */
function gate(b: CityMeshBuilder): void {
  b.tint(TIMBER);
  for (const x of [-1.35, 1.35]) { b.box('wall', x - .17, x + .17, 0, 3.1, -.12, .16, 'bt'); b.box('wall', x - .11, x + .11, 0, 2.9, 1.35, 1.57, 'bt'); b.box('wall', x - .1, x + .1, 0, 2.75, -1.35, -1.15, 'bt'); }
  b.box('wall', -1.9, 1.9, 2.5, 2.82, -.16, .18, ''); b.box('wall', -2.3, 2.3, 2.95, 3.15, -.14, .14, '');
  for (const x of [-1.35, 1.35]) b.box('wall', x - .09, x + .09, 2.72, 2.9, -1.5, 1.7, '');
  b.tint('#2e231d').front('wall', -1.2, 1.2, .06, 2.5, .1); b.tint(BEAM); for (const x of [-.6, 0, .6]) b.front('wall', x - .035, x + .035, .06, 2.5, .07); b.front('wall', -1.2, 1.2, 1.2, 1.32, .06);
  // The heavy roof, its eaves and ridge tiles turned out.
  b.tint(TILE).gableRoof('roof', -2.75, 2.75, -1.35, 1.55, 3.12, 1.35, .55); b.tint(UNDER).flat('wall', -2.9, 2.9, -1.35, 1.55, 3, -1); b.face('wall', [[-2.9, 2.66, -1.88], [2.9, 2.66, -1.88], [2.9, 3, -1.35], [-2.9, 3, -1.35]], [0, -.84, -.54]);
  b.tint(EDGE).front('roof', -3.05, 3.05, 2.6, 2.86, -1.92); b.box('roof', -3.1, 3.1, 4.4, 4.78, -.1, .3, 'b');
  for (const s of [-1, 1]) b.box('roof', s * 3.05 - .16, s * 3.05 + .16, 4.42, 5.12, -.14, .34, 'b');
  b.tint(BEAM).gableEnds('wall', -2.7, 2.7, -1.35, 1.55, 3.05, 1.2);
  // Plaster between timbers.
  for (const [a, c] of [[-2.9, -1.52], [1.52, 2.9]] as const) {
    b.tint(WHITE).box('wall', a, c, .55, 2.45, 0, .14, 'bt'); b.tint(TIMBER).box('wall', a, c, 0, .55, -.02, .16, 'b'); b.box('wall', a, c, 2.35, 2.5, -.03, .17, '');
    b.box('wall', a - .06, a + .06, 0, 2.5, -.03, .17, 'bt'); b.box('wall', c - .06, c + .06, 0, 2.5, -.03, .17, 'bt');
  }
  for (const x of [-2, 2]) paperLamp(b, x, 2.42, -.62, false, 1.5);
}

/** A white plastered wall under a tiled coping, ruled in three, with a slatted guard along its foot. Runs along x. */
function plasterWall(b: CityMeshBuilder, x0: number, x1: number, z: number, high: number, guard: boolean): void {
  b.tint(STONE).box('stone', x0, x1, -1, .3, z - .22, z + .22, 'b'); b.tint(WHITE).box('wall', x0, x1, .3, high, z - .16, z + .16, 'bt');
  b.tint('#b3aea1'); for (const u of [.36, .68]) b.front('wall', x0, x1, .3 + (high - .3) * u, .33 + (high - .3) * u, z - .175);
  b.tint(TILE).gableRoof('roof', x0, x1, z - .3, z + .3, high + .06, .3, .16); b.tint(EDGE).box('roof', x0, x1, high + .34, high + .46, z - .08, z + .08, 'b');
  if (!guard) return;
  b.tint('#4a3d33').box('wall', x0, x1, .52, .6, z - .6, z - .52, '');
  for (let x = x0 + .15; x < x1; x += .34) b.face('wall', [[x, .04, z - .78], [x + .1, .04, z - .78], [x + .1, .66, z - .5], [x, .66, z - .5]], [0, .4, -.92]);
}

export function kikusuiro(b: CityMeshBuilder, random: Random): void {
  const plant = (kind: number, x: number, z: number, scale: number, r: number, g: number, l: number) => b.plant(kind, x, -.05, z, random() * 6.28, scale, r, g, l, Math.floor(random() * 1000));
  b.tint('#8f8979').flat('wall', -35, 35, 2.6, 46, .03); b.tint('#6f6b62').flat('wall', -35, 35, .1, 2.6, .045);
  // The wall on Sanjō-dōri, its gate, and the lower wall round to the torii's corner.
  plasterWall(b, -20.5, -7.6, 2.7, 2.5, true); plasterWall(b, -1.6, 34.6, 3.3, 1.75, false);
  placed(b, -4.7, 0, 2.9, 0, () => gate(b));
  b.tint('#6d685e'); for (const [y0, y1, r] of [[-.2, .9, .34], [.9, 1.5, .28], [1.5, 1.9, .16]] as const) b.box('stone', -8.2 - r, -8.2 + r, y0, y1, 1.75 - r * .7, 1.75 + r * .7, 'b');
  // The house of 1901 and its porch, then the older one toward the park.
  placed(b, 1.6, 0, 27, -.09, () => {
    galleries(b, random, 11.2, 6.2, 3, 3.35, 4.3);
    placed(b, -.8, 0, -8.8, Math.PI / 2, () => {
      hipGable(b, { hx: 2.2, hz: 2.3, over: .75, eave: 3.05, foot: 3.6, ridge: 4.75, gx: 1.9, gz: 1.6, roof: TILE, edge: EDGE, under: UNDER, gable: CREAM });
      b.tint(TIMBER); for (const z of [-2.1, 2.1]) b.box('wall', 1.95, 2.15, 0, 3.05, z - .1, z + .1, 'bt'); b.box('wall', 1.9, 2.2, 2.55, 2.85, -2.2, 2.2, '');
      b.tint('#ffe0b0').soffit(-2, 1.9, -1.9, 1.9, 2.95);
    });
  });
  placed(b, 23.6, 0, 27, -.09, () => galleries(b, random, 9.6, 6.4, 2, 3.3, 3.9));
  // The white annexe on the west: two storeys under a long tiled roof, a lower gabled bay toward the street.
  b.tint(WHITE).box('wall', -32, -13.6, -.8, 6.2, 16, 44, 'bt');
  placed(b, -22.8, 0, 30, Math.PI / 2, () => { b.tint(TILE).gableRoof('roof', -14, 14, -9.2, 9.2, 6.2, 3.5, .8); b.tint(WHITE).gableEnds('wall', -14, 14, -9.2, 9.2, 6.2, 3.4); });
  b.tint(TILE).face('roof', [[-32.6, 2.95, 13.9], [-13, 2.95, 13.9], [-13, 3.75, 16], [-32.6, 3.75, 16]], [0, .93, -.36]); b.tint(EDGE).front('roof', -32.6, -13, 2.78, 2.95, 13.9); b.tint(UNDER).flat('wall', -32.6, -13, 13.9, 16, 2.78, -1);
  b.window = [.8, WINDOW_KIND.hall]; b.tint('#6a5a40').front('glass', -30.6, -23, .5, 2.6, 15.95); b.tint(TIMBER); for (const x of [-30.6, -28.7, -26.8, -24.9, -23]) b.front('wall', x - .07, x + .07, .3, 2.7, 15.92);
  b.tint('#ffe2b6').soffit(-19.6, -15.4, 14.2, 15.8, 2.76); b.tint('#5a4636').front('wall', -18.8, -16.4, .05, 2.4, 15.94);
  b.tint(EDGE).front('wall', -24.9, -20.6, 4.3, 5.75, 15.95); b.window = [.6, WINDOW_KIND.home]; b.tint('#5a6066').front('glass', -24.7, -20.8, 4.45, 5.6, 15.92); b.tint(EDGE); for (const x of [-23.4, -22.1]) b.front('wall', x - .05, x + .05, 4.45, 5.6, 15.9);
  // A low bamboo fence before the annexe's forecourt.
  b.tint('#6b5a42'); for (const y of [.3, .78]) b.box('wall', -34.6, -21.2, y, y + .06, 2.66, 2.72, ''); for (let x = -34.6; x < -21.2; x += .24) b.front('wall', x, x + .1, 0, .98, 2.63);
  b.pattern = WALL_PATTERN.plain;
  // The court's trees: the great pine by the gate, more toward the corner, and maples between them and the house.
  for (const [x, z, s] of [[.8, 6.2, 1.35], [12.5, 7, 1.1], [27.5, 8, 1.2], [33, 15, 1.15]] as const) plant(FLORA_KIND.pine, x, z, s, .12, .25, .08);
  for (const [x, z, s] of [[6.6, 8.4, .75], [19.5, 9.4, .8], [-10.5, 7.2, .7]] as const) plant(FLORA_KIND.maple, x, z, s, .58 + random() * .2, .2 + random() * .18, .06);
  for (let x = 1; x < 34; x += 2.6) plant(FLORA_KIND.bush, x, 5 + random() * 1.4, .8 + random() * .35, .12, .24, .07);
  for (let x = -.8; x < 34; x += 1.9) plant(FLORA_KIND.grass, x, 2.1 + random() * .5, .7, .24, .3, .08);
}
