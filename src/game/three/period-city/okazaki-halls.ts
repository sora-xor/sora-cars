import { type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';

/**
 * Okazaki Park's other public buildings as they stood in November 1986, read from photographs. Positions, dates and
 * storeys are sourced in world/research/routes/kyoto-1986.md; heights and bay counts are estimates by eye.
 * Each starts at its lot's front (z = 0, facing the road) and runs back into the park. Panels and cast concrete take the
 * plain wall finish: the stone material draws rough masonry.
 */
type Random = () => number;

function pane(b: CityMeshBuilder, seed: number, kind: number, x0: number, x1: number, y0: number, y1: number, z: number, tint = '#3a4650'): void {
  b.window = [seed, kind]; b.tint(tint).front('glass', x0, x1, y0, y1, z);
}
function sidePane(b: CityMeshBuilder, seed: number, kind: number, x: number, z0: number, z1: number, y0: number, y1: number, side: -1 | 1, tint = '#3a4650'): void {
  b.window = [seed, kind]; b.tint(tint).side('glass', x, z0, z1, y0, y1, side);
}

/**
 * The National Museum of Modern Art (Maki Fumihiko; completed 15 September 1986, opened 25 October): a block of grey
 * stone panels on a square grid, after the city's own streets, a glass stair tower at each corner and a low curved
 * gable over the middle. The canal runs along its left flank (+x). Kept below the great torii.
 */
export function modernArtMuseum(b: CityMeshBuilder, random: Random): void {
  const half = 17.6, back = 71, eaves = 15.6, tower = 5.2, front = 2.2;
  const panel = '#c3c0ba', joint = '#8f8c87', mullion = '#8fa8a2', white = '#dcdad3';
  b.tint('#8c8a85').box('stone', -half, half, -1.5, .5, front - .3, back + .2, 'b');
  b.tint(panel).box('wall', -half + .5, half - .5, .5, eaves, front, back, 'bt');
  // The panel joints, one grid round the three faces the road and the canal bridge see.
  b.tint(joint);
  for (let y = 2.7; y < eaves; y += 2.2) {
    b.front('wall', -half + tower, half - tower, y - .045, y + .045, front - .02);
    for (const s of [-1, 1] as const) b.side('wall', s * (half - .48), front + tower, back - tower, y - .045, y + .045, s);
  }
  for (let x = -11; x <= 11; x += 2.2) b.front('wall', x - .045, x + .045, .5, eaves, front - .02);
  for (let z = front + tower + 2.2; z < back - tower; z += 2.2)
    for (const s of [-1, 1] as const) b.side('wall', s * (half - .48), z - .045, z + .045, .5, eaves, s);
  // The curved roof, its glazed end lighting the stair hall.
  const arch: readonly (readonly [number, number])[] = [[-12.4, eaves], [-8.4, eaves + 1.7], [-4.2, eaves + 2.75], [0, eaves + 3.1],
    [4.2, eaves + 2.75], [8.4, eaves + 1.7], [12.4, eaves]];
  for (let i = 0; i + 1 < arch.length; i++) {
    const [x0, y0] = arch[i]!, [x1, y1] = arch[i + 1]!, run = Math.hypot(x1 - x0, y1 - y0);
    b.tint('#78807f').face('roof', [[x0, y0, front], [x1, y1, front], [x1, y1, back], [x0, y0, back]], [(y0 - y1) / run, (x1 - x0) / run, 0]);
    b.tint(panel).face('wall', [[x0, eaves, front], [x1, eaves, front], [x1, y1, front], [x0, y0, front]], [0, 0, -1]);
    b.face('wall', [[x0, eaves, back], [x1, eaves, back], [x1, y1, back], [x0, y0, back]], [0, 0, 1]);
    b.tint(white).face('wall', [[x0, y0, front - .06], [x1, y1, front - .06], [x1, y1 + .34, front - .06], [x0, y0 + .34, front - .06]], [0, 0, -1]);
  }
  for (const s of [-1, 1]) b.tint('#85827d').flat('roof', s < 0 ? -half : 12.4, s < 0 ? -12.4 : half, front, back, eaves + .01);
  pane(b, .82, WINDOW_KIND.hall, -4.3, 4.3, 12.9, eaves + 2.1, front - .05, '#6f8287');
  b.tint(white);
  for (const x of [-4.3, -2.15, 0, 2.15, 4.3]) b.front('metal', x - .07, x + .07, 12.9, eaves + 2.1, front - .1);
  for (const y of [12.9, 15.2, eaves + 2.1]) b.front('metal', -4.37, 4.37, y - .07, y + .07, front - .1);
  // Few openings in the gallery walls: the square window upper left, a pair low on the right.
  pane(b, .35, WINDOW_KIND.dark, 6.1, 9.2, 8.3, 11.3, front - .05);
  for (const x of [-4.4, -8.1]) pane(b, .6, WINDOW_KIND.hall, x - .8, x + .8, 6.1, 7.6, front - .05);
  // Glass towers with a stair turning inside, their frames painted pale green.
  for (const s of [-1, 1] as const) for (const rear of [false, true]) {
    const x0 = s < 0 ? -half : half - tower, x1 = x0 + tower, z0 = rear ? back - tower : front - .7, z1 = z0 + tower;
    const seed = .55 + random() * .4;
    b.tint('#b9bdb6').box('metal', x0, x1, eaves - .1, eaves + .5, z0, z1);
    b.tint('#75807d').box('metal', x0, x1, .5, .9, z0, z1, 'bt');
    if (!rear) pane(b, seed, WINDOW_KIND.hall, x0, x1, .9, eaves - .1, z0, '#6d8a8b');
    sidePane(b, seed, WINDOW_KIND.hall, s < 0 ? x0 : x1, z0, z1, .9, eaves - .1, s, '#6d8a8b');
    b.tint(mullion);
    for (let i = 0; i <= 3; i++) {
      const u = i * tower / 3;
      if (!rear) b.front('metal', x0 + u - .07, x0 + u + .07, .9, eaves, z0 - .04);
      b.side('metal', (s < 0 ? x0 : x1) + s * .04, z0 + u - .07, z0 + u + .07, .9, eaves, s);
    }
    for (let y = 2.9; y < eaves - 1; y += 2.2) {
      if (!rear) b.front('metal', x0, x1, y - .06, y + .06, z0 - .04);
      b.side('metal', (s < 0 ? x0 : x1) + s * .04, z0, z1, y - .06, y + .06, s);
    }
  }
  // The lobby's long window on the canal, and the entrance under its flat curved canopy on one stout column.
  for (let z = 14; z < 50; z += 6) {
    sidePane(b, .5 + random() * .4, WINDOW_KIND.lobby, half - .44, z, z + 5.6, .9, 4.3, 1);
    b.tint(mullion).side('metal', half - .4, z + 5.6, z + 6, .9, 4.3, 1);
  }
  pane(b, .9, WINDOW_KIND.lobby, -5, 5, .5, 4, front - .06);
  b.tint('#4e5553');
  for (const x of [-5, -2.5, 0, 2.5, 5]) b.front('metal', x - .06, x + .06, .5, 4, front - .1);
  const lip: readonly (readonly [number, number])[] = [[-8.6, 1.7], [-5.6, .65], [-1.9, .1], [1.9, .1], [5.6, .65], [8.6, 1.7]];
  for (let i = 0; i + 1 < lip.length; i++) {
    const [x0, z0] = lip[i]!, [x1, z1] = lip[i + 1]!, run = Math.hypot(x1 - x0, z1 - z0);
    b.tint(white).face('wall', [[x0, 4.35, z0], [x1, 4.35, z1], [x1, 4.95, z1], [x0, 4.95, z0]], [(z1 - z0) / run, 0, -(x1 - x0) / run]);
    b.face('wall', [[x0, 4.95, z0], [x1, 4.95, z1], [x1, 4.95, front], [x0, 4.95, front]], [0, 1, 0]);
    b.tint('#bdbab2').face('wall', [[x0, 4.35, z0], [x1, 4.35, z1], [x1, 4.35, front], [x0, 4.35, front]], [0, -1, 0]);
  }
  b.tint('#ffe6c2').soffit(-4.6, 4.6, 1, front - .1, 4.33);
  b.tint('#b1aea8').cylinder('wall', 0, -.2, 1, .42, 4.6, 12);
}

/** A tall sash window under a round arch, in a pale surround with a terracotta keystone. */
function archedWindow(b: CityMeshBuilder, x: number, half: number, sill: number, spring: number, z: number, seed: number): void {
  b.tint('#e4dfd2').front('wall', x - half - .28, x + half + .28, sill - .3, spring, z - .03);
  const arc = (r: number, d: number) => Array.from({ length: 9 }, (_, i): Vec3 => [x + r * Math.cos(i * Math.PI / 8), spring + r * Math.sin(i * Math.PI / 8), z - d]);
  const outer = arc(half + .28, .03), inner = arc(half, .05);
  for (let i = 0; i < 8; i++) {
    b.tint('#e4dfd2').face('wall', [[x, spring, z - .03], outer[i]!, outer[i + 1]!], [0, 0, -1]);
    b.window = [seed, WINDOW_KIND.hall];
    b.tint('#4b4a46').face('glass', [[x, spring, z - .05], inner[i]!, inner[i + 1]!], [0, 0, -1]);
  }
  pane(b, seed, WINDOW_KIND.hall, x - half, x + half, sill, spring, z - .05, '#4b4a46');
  b.tint('#ece8dc');
  for (const u of [-.34, .34]) b.front('metal', x + half * u - .05, x + half * u + .05, sill, spring + half * .8, z - .09);
  for (const y of [sill + (spring - sill) / 3, sill + (spring - sill) * 2 / 3, spring]) b.front('metal', x - half, x + half, y - .05, y + .05, z - .09);
  b.tint('#b0693b').box('wall', x - .3, x + .3, spring + half + .1, spring + half + .85, z - .16, z, 'bk');
}

/**
 * The Prefectural Library (Takeda Goichi, 1909; three storeys of brick and granite), whole in 1986: only its front was
 * kept when the glass-backed building replaced the rest in 2001. Pale walls with terracotta ornament, five tall arched
 * windows, round dormers in a dark mansard, and its name over the segmental gable of the middle bay.
 */
export function prefecturalLibrary(b: CityMeshBuilder, random: Random): void {
  const wall = '#d8d2c3', trim = '#e2dccd', clay = '#b0693b', slate = '#3c3536', front = 1.6, back = 24, cornice = 11;
  // Lower wings set back either side, behind the seven-bay front.
  for (const s of [-1, 1] as const) {
    const x0 = s < 0 ? -22.6 : 17.5, x1 = x0 + 5.1;
    b.tint(wall).box('wall', x0, x1, -1.2, 7.2, 6, back, 'bt');
    b.tint(trim).box('wall', x0 - .15, x1 + .15, 7.2, 7.6, 5.8, back + .1, '');
    for (const y of [1.6, 4.6]) {
      pane(b, random(), WINDOW_KIND.office, (x0 + x1) / 2 - .75, (x0 + x1) / 2 + .75, y, y + 1.7, 5.95);
      for (const z of [10, 15, 20]) sidePane(b, random(), WINDOW_KIND.office, s < 0 ? x0 - .04 : x1 + .04, z - .75, z + .75, y, y + 1.7, s);
    }
  }
  b.tint('#9d978a').box('stone', -17.7, 17.7, -1.2, 1.5, front - .16, back, 'bt');
  b.tint(wall).box('wall', -17.5, 17.5, 1.5, cornice, front, back, 'bt');
  for (const [y, h, d, colour] of [[1.5, .22, .22, trim], [9.95, .2, .14, clay], [cornice, .5, .42, trim]] as const)
    b.tint(colour).box('wall', -17.5 - d, 17.5 + d, y, y + h, front - d, back + d, '');
  // Half-basement lights, the reading room's great windows, and pilasters between them.
  for (let i = -2; i <= 2; i++) {
    const x = i * 5.7;
    if (i) pane(b, random(), WINDOW_KIND.office, x - .9, x + .9, .3, 1.15, front - .2);
    archedWindow(b, x, 1.42, 2.6, 7.1, front, .62 + random() * .3);
  }
  b.tint(trim);
  for (const x of [-14.6, -8.55, -2.85, 2.85, 8.55, 14.6]) b.box('wall', x - .42, x + .42, 1.72, 9.95, front - .2, front, 'bk');
  // End bays rise past the cornice to a rounded head with a terracotta roundel.
  for (const s of [-1, 1] as const) {
    const x = s * 16.2, disc = (r: number, d: number, y: number, colour: string) => {
      b.tint(colour);
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6, c = a + Math.PI / 6;
        b.face('wall', [[x, y, front - d], [x + r * Math.cos(a), y + r * Math.sin(a), front - d], [x + r * Math.cos(c), y + r * Math.sin(c), front - d]], [0, 0, -1]);
      }
    };
    b.tint(wall).box('wall', x - 1.35, x + 1.35, cornice + .5, 12.2, front - .3, front + 1.1, 'b');
    disc(1.35, .31, 12.2, wall); disc(.72, .34, 12.1, clay); disc(.44, .37, 12.1, trim);
  }
  // The entrance: steps, dark doors and a plaque under the middle window.
  for (let i = 0; i < 4; i++) b.tint('#aaa497').box('stone', -2.6 - i * .16, 2.6 + i * .16, -1.2, 1.05 - i * .27, front - .5 - i * .34, front, 'bk');
  pane(b, .85, WINDOW_KIND.lobby, -1.3, 1.3, .8, 2.42, front - .24);
  // Segmental gable with the library's name, a dark board with raised bars.
  const gable = (x: number) => cornice + .5 + 2.05 * (1 - (x / 3.6) ** 2);
  for (let i = 0; i < 8; i++) {
    const x0 = -3.6 + i * .9, x1 = x0 + .9, y0 = gable(x0), y1 = gable(x1), run = Math.hypot(.9, y1 - y0);
    b.tint(wall).face('wall', [[x0, cornice + .5, front - .3], [x1, cornice + .5, front - .3], [x1, y1, front - .3], [x0, y0, front - .3]], [0, 0, -1]);
    b.tint(clay).face('wall', [[x0, y0, front - .36], [x1, y1, front - .36], [x1, y1 + .3, front - .36], [x0, y0 + .3, front - .36]], [0, 0, -1]);
    b.tint(slate).face('roof', [[x0, y0 + .3, front - .36], [x1, y1 + .3, front - .36], [x1, y1 + .3, front + 2.6], [x0, y0 + .3, front + 2.6]], [(y0 - y1) / run, .9 / run, 0]);
  }
  b.tint('#7d7567').front('wall', -1.75, 1.75, cornice + .8, cornice + 1.55, front - .33);
  b.tint('#ece6d6');
  for (let i = 0; i < 5; i++) for (const y of [0, .2, .4]) b.front('wall', -1.44 + i * .6, -1.02 + i * .6, cornice + .9 + y, cornice + .98 + y, front - .35);
  // The mansard: steep lower slopes and a nearly flat top, round dormers along the front.
  const lo = cornice + .5, hi = 14.1, ex = 17.3, ix = 15.6, z0 = front + .1, z1 = back - .1, inset = 1.7;
  b.tint(slate);
  const slope: readonly (readonly [readonly Vec3[], Vec3])[] = [
    [[[-ex, lo, z0], [ex, lo, z0], [ix, hi, z0 + inset], [-ix, hi, z0 + inset]], [0, .55, -.835]],
    [[[-ex, lo, z1], [ex, lo, z1], [ix, hi, z1 - inset], [-ix, hi, z1 - inset]], [0, .55, .835]],
    [[[-ex, lo, z0], [-ex, lo, z1], [-ix, hi, z1 - inset], [-ix, hi, z0 + inset]], [-.835, .55, 0]],
    [[[ex, lo, z0], [ex, lo, z1], [ix, hi, z1 - inset], [ix, hi, z0 + inset]], [.835, .55, 0]],
    [[[-ix, hi, z0 + inset], [ix, hi, z0 + inset], [ix, hi, z1 - inset], [-ix, hi, z1 - inset]], [0, 1, 0]],
  ];
  for (const [points, normal] of slope) b.face('roof', points, normal);
  for (const x of [-11.4, -5.7, 5.7, 11.4]) {
    const y = 12.7, z = z0 + .35;
    b.tint(slate).box('roof', x - .72, x + .72, y - .8, y + .72, z, z + 1.5, 'bk');
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, c = a + Math.PI / 6;
      const at = (r: number, angle: number, d: number): Vec3 => [x + r * Math.cos(angle), y + r * Math.sin(angle), z - d];
      b.tint(trim).face('wall', [at(0, 0, .03), at(.62, a, .03), at(.62, c, .03)], [0, 0, -1]);
      b.tint('#2b3036').face('metal', [at(0, 0, .06), at(.42, a, .06), at(.42, c, .06)], [0, 0, -1]);
    }
  }
}

/**
 * Kyoto Kaikan (Maekawa Kunio, 1960), before its rebuilding as ROHM Theatre: brown tile between concrete columns, a
 * long terrace over open pilotis, and the deep upturned concrete eave that runs level round the halls, with the two
 * auditoria rising above it as blind blocks of the same dark tile.
 */
export function kyotoKaikan(b: CityMeshBuilder, random: Random): void {
  const half = 45, front = 7, back = 71, concrete = '#b4b1a8', shade = '#8d8a83', tile = '#5b4139';
  const terrace = 4.7, soffit = 11.1, bay = 7.5;
  // The recessed ground floor. The middle bays stay open through to the court.
  b.tint('#5d5751').box('wall', -half + 2, -11, -1.8, terrace, front + 5, back, 'bt');
  b.box('wall', 11, half - 2, -1.8, terrace, front + 5, back, 'bt');
  b.tint('#6e6a62').flat('stone', -11, 11, front - 1, back, .1);
  for (let i = 0; i < 12; i++) {
    const x = -half + bay * i, open = x > -12 && x < 11;
    if (open) continue;
    pane(b, .3 + random() * .5, WINDOW_KIND.lobby, x + .7, x + bay - .7, .3, 3.9, front + 4.95);
  }
  b.pattern = WALL_PATTERN.tile;
  b.tint(tile).box('wall', -half, half, terrace, soffit, front + 1.4, back, 'b');
  b.pattern = WALL_PATTERN.plain;
  b.tint(shade).flat('wall', -half, half, front - 2, back, terrace - .5, -1);
  b.tint(concrete).box('wall', -half - .2, half + .2, terrace - .5, terrace, front - 2, back, 'b');
  // The terrace's railing: a solid concrete band with a slot under the handrail.
  b.box('wall', -half - .2, half + .2, terrace + .25, terrace + .8, front - 2, front - 1.75, '');
  b.box('wall', -half - .2, half + .2, terrace + 1, terrace + 1.14, front - 2.05, front - 1.75, '');
  for (let i = 0; i <= 12; i++) {
    const x = -half + bay * i;
    b.tint(concrete).box('wall', x - .42, x + .42, -1.8, soffit, front - .3, front + .55, 'bt');
    b.box('wall', x - .14, x + .14, terrace, terrace + 1, front - 1.98, front - 1.78, 'bt');
    if (i === 12) break;
    // Glazed foyers in the middle, tile panels with a clerestory toward the ends.
    const foyer = i > 2 && i < 9;
    pane(b, foyer ? .55 + random() * .4 : random(), WINDOW_KIND.hall, x + .6, x + bay - .6, foyer ? terrace + .1 : 9.1, 10.7, front + 1.35);
    b.tint(concrete).front('wall', x + .42, x + bay - .42, foyer ? 7.8 : 8.75, foyer ? 8.1 : 9.05, front + 1.3);
    if (foyer) for (const u of [bay / 3, bay * 2 / 3]) b.front('metal', x + u - .06, x + u + .06, terrace, 10.8, front + 1.28);
  }
  // Glazing and columns turn the corner that faces the approach along Nijō-dōri.
  for (const s of [-1, 1] as const) for (let i = 0; i < 8; i++) {
    const z = front + 1.6 + i * 8;
    b.tint(concrete).box('wall', s * half - .42, s * half + .42, -1.8, soffit, z - .4, z + .4, 'bt');
    if (i < 7) sidePane(b, random(), WINDOW_KIND.hall, s * (half + .04), z + .9, z + 7.1, 8.8, 10.6, s);
  }
  // The eave: a flat soffit out to a face that leans outward as it rises.
  const reach = 3.4, lean = 1.25, top = 13.6;
  const ring = (d: number, y: number): readonly Vec3[] => [[-half - d, y, front - d], [half + d, y, front - d], [half + d, y, back + d], [-half - d, y, back + d]];
  const inner = ring(0, soffit + .35), low = ring(reach, soffit), high = ring(reach + lean, top), kerb = ring(reach + lean - .9, top);
  const outward: readonly Vec3[] = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, [nx, , nz] = outward[i]!, slope = Math.hypot(lean, top - soffit);
    b.tint(shade).face('wall', [inner[i]!, inner[j]!, low[j]!, low[i]!], [0, -1, 0]);
    b.tint(concrete).face('wall', [low[i]!, low[j]!, high[j]!, high[i]!], [nx * (top - soffit) / slope, -lean / slope, nz * (top - soffit) / slope]);
    b.tint('#aeaba3').face('wall', [high[i]!, high[j]!, kerb[j]!, kerb[i]!], [0, 1, 0]);
  }
  b.tint('#6d6b66').flat('roof', -half - reach, half + reach, front - reach, back + reach, 12.9);
  b.pattern = WALL_PATTERN.tile;
  // The great hall's raked roof to the west and the smaller hall beside the court.
  b.tint(tile).box('wall', 2, 41, 12.9, 17.4, 24, 62, 'bt');
  b.box('wall', 8, 35, 17.4, 21.6, 40, 62, 'bt');
  b.box('wall', -40, -14, 12.9, 17.2, 18, 50, 'bt');
  b.pattern = WALL_PATTERN.plain;
  b.tint('#5c5a57').flat('roof', 2, 41, 24, 62, 17.4);
  b.flat('roof', 8, 35, 40, 62, 21.6);
  b.flat('roof', -40, -14, 18, 50, 17.2);
  b.tint('#ffd9a6');
  for (let x = -7.5; x <= 7.5; x += 7.5) b.soffit(x - 1.2, x + 1.2, front + 1, front + 1.5, terrace - .55);
}
