import * as THREE from 'three';
import { isRealPicture } from '../graphics';
import { mitsutaya, shirokiya } from './aizu-shops';
import { koriyamaBank, takiyaOffice } from './aizu-banks';
import { fukushimaMuseum } from './fukushima-museum';
import { kawaramachiHankyu, takashimaya } from './kyoto-shops';
import { kyotoStation1952 } from './kyoto-station';
import { higashiGoeidoGate, higashiHallRoofs } from './higashi-honganji';
import { minamizaFront } from './minamiza-front';
import { nishiGate } from './nishi-gates';
import { kamoInn } from './kamo-inn';
import { kamoCafe } from './kamo-cafe';
import { kikusui } from './kikusui';
import { ichiriki } from './ichiriki';
import { naraBronzeHall, naraMuseumHall, naraNewHall, naraPrefecture } from './nara-civic';
import { dollMuseum } from './doll-museum';
import { jikkokudai, jikkokudaiYard, sanjunoto, unemeShrine } from './nara-roadside';
import { centralPostOffice, kumanoShrine } from './kyoto-civic';
import { starHotel } from './star-hotel';
import { kikusuiro } from './kikusuiro';
import { tenkai } from './nikko-bronzes';
import { financeMinistry, foreignMinistry, foreignMinistryCourt, parliamentaryMuseum } from './kasumigaseki';
import { kyotoKaikan, modernArtMuseum, prefecturalLibrary } from './okazaki-halls';
import { tokaSaikan } from './toka-saikan';
import { kansuiro, kansuiroAnnex } from './kansuiro';
import { fmCenter } from './fm-center';
import { kenminHall } from './kenmin-hall';
import { yokohamaTrade } from './yokohama-trade';
import { sakuragichoHall } from './sakuragicho';
import { otemachiWeather } from './otemachi-weather';
import { insuranceOffice, kokusaiShops, mitsuiEntrance } from './marunouchi';
import { plazaDirectory } from './tokyo-signs';
import { realCity } from '../real/city';
import { tokyoKaikan } from './tokyo-kaikan';
import { dietBuilding } from './diet-building';
import { nikkoGarden } from './nikko-garden';
import { eave, paperLamp } from './town-eaves';
import { stationKiosk } from './mountain-shops';
import { INN_TERRACE, innEntrance } from './nara-inn';
import { naraStation } from './nara-station';
import { kofukuji } from './kofukuji';
import { zeitakuMame } from './zeitaku-mame';
import { PAPER_LIGHT, type CityMeshBuilder, type CityMaterialKey, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { printSlice, signIndex, signPrint, verticalIndex, verticalWordSlice } from './signs';
import { hashInts } from './layout';
import { LOBBY_LEVEL, LOBBY_WARMTH, shopArt, shopBays, shopBaySlice, shopTileIndex, shopTilePrint } from './shop-tiles';

/**
 * Famous buildings standing in 1986 along the routes, simplified to the
 * massing, rhythm and colour that read at the art grid's resolution. Each
 * builds in its lot frame: the reserved footprint's front edge at z = 0
 * facing the road (-Z), x along the road. Dates are completion years.
 */
type Random = () => number;
export type PeriodLandmarkKind = 'diet' | 'budokan' | 'kudan-kaikan' | 'national-theatre' | 'justice' | 'police'
  | 'daiichi' | 'kaijo' | 'palace-side' | 'jack' | 'queen' | 'king' | 'pagoda' | 'fujiya' | 'new-grand' | 'zenrinmon' | 'nikko-station'
  | 'pagoda-toji' | 'pagoda-yasaka' | 'pagoda-kofukuji' | 'tsuruga-keep' | 'sazaedo' | 'kyoto-tower' | 'yasaka-gate'
  | 'nandaimon' | 'daibutsuden' | 'nara-museum' | 'nara-bronze-hall' | 'nara-new-hall' | 'nara-prefecture' | 'nara-station' | 'zeitaku-mame' | 'nanto-bank' | 'heijo-inn' | 'mikasa-inn'
  | 'nishi-goei-gate' | 'nishi-amida-gate'
  | 'honganji-goeido' | 'honganji-amidado' | 'higashi-goeido-gate' | 'nishi-goeido' | 'minamiza' | 'minamiza-summer' | 'keage-power' | 'kyoto-museum' | 'kyoto-station-1952'
  | 'kamo-inn' | 'kamo-inn-summer' | 'kamo-cafe' | 'ichiriki' | 'modern-art-museum' | 'prefectural-library' | 'kyoto-kaikan'
  | 'daimaru' | 'takashimaya' | 'kawaramachi-hankyu' | 'toka-saikan' | 'kikusui' | 'kikusui-summer' | 'miyako-hotel' | 'shirokiya' | 'mitsutaya'
  | 'koriyama-bank' | 'takiya-office' | 'fukushima-museum'
  | 'otenmon' | 'kasuga-torii' | 'pagoda-yakushiji' | 'pagoda-yakushiji-west' | 'dreamland-castle' | 'ikoma-towers'
  | 'yumoto-station' | 'red-brick' | 'symbol-tower' | 'tobu-nikko-station' | 'nikko-city-hall'
  | 'grand-palace' | 'kudan-lighthouse' | 'british-embassy' | 'supreme-court' | 'clock-tower' | 'kokusai' | 'meiji-seimei' | 'mitsui-bussan'
  | 'yusen' | 'taro-sugi' | 'palace-hotel' | 'fm-center' | 'otemachi-weather' | 'tokyo-kaikan'
  | 'nikko-garden'
  | 'fukuzumiro' | 'kansuiro' | 'kansuiro-annex' | 'ichinoyu' | 'silk-center' | 'osanbashi' | 'bund-hotel' | 'tamozawa-gate'
  | 'sakuragicho-station' | 'specie-bank' | 'silk-conditioning' | 'daiichi-yokohama' | 'kenmin-hall' | 'yokohama-trade' | 'doll-museum'
  | 'foreign-ministry' | 'foreign-ministry-court' | 'finance-ministry' | 'parliamentary-museum'
  | 'sanjunoto' | 'uneme-shrine' | 'jikkokudai' | 'jikkokudai-yard' | 'kyoto-post-office' | 'kumano-shrine' | 'star-hotel' | 'tenkai' | 'kikusuiro';

/** A quad wound to face `hint`, with its true normal. */
function quad(b: CityMeshBuilder, key: CityMaterialKey, points: readonly [Vec3, Vec3, Vec3, Vec3], hint: Vec3): void {
  const [a, c, , e] = points, ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = e[0] - a[0], vy = e[1] - a[1], vz = e[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const length = Math.hypot(nx, ny, nz) || 1;
  nx /= length; ny /= length; nz /= length;
  if (nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) { nx = -nx; ny = -ny; nz = -nz; }
  b.face(key, points, [nx, ny, nz]);
}
function block(b: CityMeshBuilder, key: CityMaterialKey, colour: string | THREE.Color, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, skip = 'b'): void {
  b.colour.set(colour); b.box(key, x0, x1, y0, y1, z0, z1, skip);
}
/** Surfaces of revolution about a vertical axis at (x, z): octagonal drums, roofs, domes. */
function revolve(b: CityMeshBuilder, key: CityMaterialKey, colour: string, profile: readonly (readonly [number, number])[],
  segments: number, x: number, z: number, phase = 0): void {
  b.colour.set(colour);
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0] = profile[i]!, [r1, y1] = profile[i + 1]!;
    for (let k = 0; k < segments; k++) {
      const a = phase + k / segments * Math.PI * 2, c = phase + (k + 1) / segments * Math.PI * 2, m = (a + c) / 2;
      const point = (r: number, y: number, t: number): Vec3 => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
      const slope = r0 - r1, rise = y1 - y0, n = Math.hypot(slope, rise) || 1;
      quad(b, key, [point(r0, y0, a), point(r0, y0, c), point(r1, y1, c), point(r1, y1, a)],
        [Math.cos(m) * rise / n, slope / n, Math.sin(m) * rise / n]);
    }
  }
}
/** A hipped roof over a rectangle: eaves at y0, a ridge along the longer side at y1. */
function hipRoof(b: CityMeshBuilder, colour: string, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number): void {
  b.colour.set(colour);
  const xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, inset = Math.min(x1 - x0, z1 - z0) / 2;
  const r0 = x1 - x0 > z1 - z0 ? x0 + inset : xm, r1 = x1 - x0 > z1 - z0 ? x1 - inset : xm;
  const s0 = x1 - x0 > z1 - z0 ? zm : z0 + inset, s1 = x1 - x0 > z1 - z0 ? zm : z1 - inset;
  quad(b, 'roof', [[x0, y0, z0], [x1, y0, z0], [r1, y1, s0], [r0, y1, s0]], [0, 1, -1]);
  quad(b, 'roof', [[x0, y0, z1], [x1, y0, z1], [r1, y1, s1], [r0, y1, s1]], [0, 1, 1]);
  b.face('roof', [[x0, y0, z0], [r0, y1, s0], [x0, y0, z1]], [-1, 1, 0]);
  b.face('roof', [[x1, y0, z0], [r1, y1, s1], [x1, y0, z1]], [1, 1, 0]);
  if (r0 !== r1 || s0 !== s1) quad(b, 'roof', [[r0, y1, s0], [r1, y1, s0], [r1, y1, s1], [r0, y1, s1]], [0, 1, 0]);
}
/** A four-sided eave skirt around a square or rectangular storey: from the eave
 * edge (half-extents ex, ez at `low`) up to the wall (wx, wz at `high`), with its soffit. */
function skirt(b: CityMeshBuilder, colour: string, x: number, z: number, ex: number, ez: number, wx: number, wz: number, low: number, high: number): void {
  b.colour.set(colour);
  const p = (hx: number, hz: number, y: number, k: number): Vec3 => [x + (k === 0 || k === 3 ? -hx : hx), y, z + (k < 2 ? -hz : hz)];
  quad(b, 'roof', [p(ex, ez, low, 0), p(ex, ez, low, 1), p(wx, wz, high, 1), p(wx, wz, high, 0)], [0, 1, -1]);
  quad(b, 'roof', [p(ex, ez, low, 3), p(ex, ez, low, 2), p(wx, wz, high, 2), p(wx, wz, high, 3)], [0, 1, 1]);
  quad(b, 'roof', [p(ex, ez, low, 0), p(ex, ez, low, 3), p(wx, wz, high, 3), p(wx, wz, high, 0)], [-1, 1, 0]);
  quad(b, 'roof', [p(ex, ez, low, 1), p(ex, ez, low, 2), p(wx, wz, high, 2), p(wx, wz, high, 1)], [1, 1, 0]);
  b.colour.set('#2a2224'); b.flat('roof', x - ex, x + ex, z - ez, z + ez, low - .02, -1);
}
/** The height of the hall a lobby tile paints (m): a lower pane shows that much of it from the floor up, at true scale. */
const LOBBY_HALL = 3.9;
/**
 * The landmarks whose street-level lobbies are office, bank and hotel halls, which the lobby tiles paint (round 22). A
 * theatre's foyer, a station's concourse, a museum's or a temple's doorway keep their lit glass: a bank counter or a car
 * showroom behind them would be wrong.
 */
const HALL_LANDMARKS: ReadonlySet<PeriodLandmarkKind> = new Set(['daiichi', 'grand-palace', 'meiji-seimei', 'mitsui-bussan', 'yusen', 'palace-hotel', 'bund-hotel',
  'new-grand', 'specie-bank', 'daiichi-yokohama', 'nanto-bank', 'kokusai', 'kaijo', 'palace-side', 'silk-center']);
/** Whether the landmark being built takes painted halls (buildLandmark sets it). */
let halls = false;
/**
 * Round 22: street-level lobby glazing shows a painted hall (shop-tiles.ts `lobby` tiles: a bank's counter, a reception,
 * a lift hall, a lounge) in place of one office room of the interiors atlas stretched across each pane, metres tall.
 * `cells` are the panes' x ranges on one face (z, toward the road) between y0 and y1: one row of tiles runs behind them
 * all, so a colonnade's bays show one hall continuing behind its piers. A pane lower than the hall shows its lower part
 * at true scale. Returns the height the tiles reach (y0 when the panes keep their glass: a slot under 2.4 m wide or
 * tall, a pane whose sill is more than 1.6 m above the street, a landmark that is no office, bank or hotel, or round
 * 22's painting off). Chosen by the panes' place: no draw from the building's stream.
 */
function lobbyRun(b: CityMeshBuilder, cells: readonly (readonly [number, number])[], y0: number, y1: number, z: number): number {
  const height = y1 - y0;
  if (shopArt.value < 2 || !halls || y0 > 1.6 || height < 2.4 || cells.some(([a, c]) => c - a < 2.4)) return y0;
  const lo = Math.min(...cells.map(c => c[0])), hi = Math.max(...cells.map(c => c[1])), key = hashInts(Math.round(lo * 16), Math.round(z * 16), Math.round(y0 * 16), 2022);
  const { bays, tall } = shopBays('', 'lobby', key, hi - lo, Math.max(height, LOBBY_HALL), 1, -1, { least: .3, spread: true }), shown = Math.min(height, tall);
  for (const [a, c] of cells) bays.forEach((bay, i) => {
    // For a viewer in the street the run's left is its +X end.
    const from = Math.max(bay.from, hi - c), to = Math.min(bay.to, hi - a);
    if (to - from < .05) return;
    const [u0, v0, u1, v1] = shopBaySlice(bay, from, to);
    b.print = [u0, v0, u1, v0 + (v1 - v0) * shown / tall];
    b.colour.setRGB(.05, LOBBY_LEVEL * (.92 + (hashInts(key, i, 5) % 100) / 100 * .16), LOBBY_WARMTH);
    b.front('shop', hi - to, hi - from, y0, y0 + shown, z);
  });
  return y0 + shown;
}
/** One lobby pane on a face toward the road: a painted hall (lobbyRun) with any glass left above it, or the lit glass as before. */
function lobbyPane(b: CityMeshBuilder, seed: number, glass: string, x0: number, x1: number, y0: number, y1: number, z: number): void {
  const top = lobbyRun(b, [[x0, x1]], y0, y1, z);
  b.window = [seed, WINDOW_KIND.lobby]; b.colour.set(glass);
  if (top < y1 - .05) b.front('glass', x0, x1, top, y1, z);
}
/** A grid of flush, lit panes on a face toward the road (z, facing -Z); a street-level row of lobby panes shows a painted hall (lobbyRun). */
function panes(b: CityMeshBuilder, random: Random, x0: number, x1: number, y0: number, y1: number, z: number,
  columns: number, rows: number, w: number, h: number, kind: number = WINDOW_KIND.office, glass = '#323a4a'): void {
  for (let r = 0; r < rows; r++) {
    const floor = random(), cy = y0 + (y1 - y0) * (r + .5) / rows;
    const centre = (c: number) => x0 + (x1 - x0) * (c + .5) / columns;
    const top = kind === WINDOW_KIND.lobby && r === 0
      ? lobbyRun(b, Array.from({ length: columns }, (_, c) => [centre(c) - w / 2, centre(c) + w / 2] as const), cy - h / 2, cy + h / 2, z - .03) : cy - h / 2;
    for (let c = 0; c < columns; c++) {
      const cx = centre(c);
      b.window = [kind === WINDOW_KIND.office ? floor * .75 + random() * .25 : random(), kind]; b.colour.set(glass);
      if (top < cy + h / 2 - .05) b.front('glass', cx - w / 2, cx + w / 2, top, cy + h / 2, z - .03);
    }
  }
}
function sidePanes(b: CityMeshBuilder, random: Random, x: number, facing: -1 | 1, z0: number, z1: number, y0: number, y1: number,
  columns: number, rows: number, w: number, h: number): void {
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const cz = z0 + (z1 - z0) * (c + .5) / columns, cy = y0 + (y1 - y0) * (r + .5) / rows;
    b.window = [random(), WINDOW_KIND.office]; b.colour.set('#323a4a');
    b.side('glass', x + facing * .03, cz - w / 2, cz + w / 2, cy - h / 2, cy + h / 2, facing);
  }
}

/** The National Diet Building (1936): granite wings, a portico and the stepped-pyramid tower. Its nightly
 * floodlighting only began on 28 November 1990, so in 1986 it stands dark but for its windows and its tower light. */
function diet(b: CityMeshBuilder, random: Random): void {
  if (isRealPicture()) return dietBuilding(b, random);
  const granite = '#cfc8b8', shadow = '#bdb6a6';
  // The forecourt: a low wall with gate posts, lawns either side of the approach.
  block(b, 'stone', '#8e8a80', -110, -8, -.3, 1.1, 0, .6); block(b, 'stone', '#8e8a80', 8, 110, -.3, 1.1, 0, .6);
  for (const x of [-9, 8]) block(b, 'stone', '#9a958a', x - .1, x + 1.1, -.3, 2.8, -.1, .7);
  b.colour.set('#4f6a3e'); b.flat('ground', -105, -5, 1, 48, -.04); b.flat('ground', 5, 105, 1, 48, -.04);
  b.colour.set('#b8b2a4'); b.flat('stone', -5, 5, .6, 50, -.03);
  block(b, 'stone', granite, -32, 32, -.5, 21, 52, 92);
  panes(b, random, -30, 30, 3, 20, 52, 12, 4, 1.6, 2.4);
  for (const s of [-1, 1]) {
    block(b, 'stone', granite, s < 0 ? -103 : 32, s < 0 ? -32 : 103, -.5, 17, 54, 82);
    panes(b, random, s < 0 ? -100 : 35, s < 0 ? -35 : 100, 3, 16, 54, 14, 4, 1.5, 2.2);
    block(b, 'stone', shadow, s < 0 ? -104 : 88, s < 0 ? -88 : 104, -.5, 20, 49, 85);
    panes(b, random, s < 0 ? -102 : 90, s < 0 ? -90 : 102, 3, 19, 49, 3, 5, 1.6, 2.2);
  }
  // The portico of six columns under its entablature.
  for (let i = 0; i < 6; i++) { const x = -12 + i * 4.8; block(b, 'stone', shadow, x - .9, x + .9, 0, 14, 46.2, 47.8); }
  block(b, 'stone', granite, -14, 14, 14, 16.5, 45, 52);
  // The tower: a colonnaded shaft and the stepped pyramid (65 m).
  block(b, 'stone', granite, -11, 11, 21, 38, 61, 83);
  for (let i = 0; i < 4; i++) { const x = -8.25 + i * 5.5; b.window = [random(), WINDOW_KIND.dark]; b.colour.set('#2a2c34'); b.front('glass', x - 1.3, x + 1.3, 23, 36, 60.95); }
  for (let i = 0; i < 7; i++) { const hw = 11 - i * 1.25, y = 38 + i * 3.2; block(b, 'stone', i % 2 ? granite : shadow, -hw, hw, y, y + 3.2, 72 - hw, 72 + hw); }
  block(b, 'stone', granite, -2.4, 2.4, 60.4, 65.4, 69.6, 74.4);
  b.colour.setRGB(3.5, .3, .2); b.box('lamp', -.4, .4, 65.4, 66.2, 71.6, 72.4);
}

/** The Nippon Budokan (1964): an octagonal hall under a sweeping roof and its gold giboshi. */
function budokan(b: CityMeshBuilder, random: Random): void {
  const x = 0, z = 70, phase = Math.PI / 8;
  b.colour.set('#a8a294'); b.flat('stone', -58, 58, -4, 126, -.04);
  revolve(b, 'floodlit', '#d8cfbf', [[40, -.5], [40, 11]], 8, x, z, phase);
  // The glazed band around the drum, dimly lit.
  for (let k = 0; k < 8; k++) {
    const a = phase + k / 8 * Math.PI * 2, c = phase + (k + 1) / 8 * Math.PI * 2, m = (a + c) / 2;
    const p = (t: number, y: number): Vec3 => [x + Math.cos(t) * 40.08, y, z + Math.sin(t) * 40.08];
    b.window = [random(), WINDOW_KIND.lobby]; b.colour.set('#3a3a44');
    const inset = (c - a) * .12;
    quad(b, 'glass', [p(a + inset, 4.5), p(c - inset, 4.5), p(c - inset, 8), p(a + inset, 8)], [Math.cos(m), 0, Math.sin(m)]);
  }
  revolve(b, 'roof', '#8f8c84', [[47, 10.4], [40, 13]], 8, x, z, phase);
  const profile: [number, number][] = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; profile.push([6 + 34 * (1 - t) ** 1.7, 13 + 24 * t]); }
  revolve(b, 'roof', '#9a978e', profile, 8, x, z, phase);
  revolve(b, 'floodlit', '#d8cfbf', [[6, 37], [6, 39.5]], 8, x, z, phase);
  revolve(b, 'roof', '#8f8c84', [[7.4, 39.4], [1.5, 41.6]], 8, x, z, phase);
  revolve(b, 'metal', '#d6a646', [[.5, 41.5], [2.2, 42.6], [2.5, 43.7], [1.5, 45.2], [.2, 46.8]], 12, x, z);
}

/** Kudan Kaikan (1934): brown tile with a tiled "imperial crown" roof over the centre and turrets. */
function kudanKaikan(b: CityMeshBuilder, random: Random): void {
  const tile = '#8a6a52', roof = '#3e4248';
  block(b, 'floodlit', tile, -35, 35, -.5, 16, 0, 28);
  block(b, 'stone', '#b8ad98', -35.2, 35.2, -.5, 1.4, -.2, 28.2);
  panes(b, random, -33, 33, 2, 15, 0, 18, 4, 1.3, 2);
  block(b, 'floodlit', tile, -10, 10, -.5, 21, -1.5, 26);
  panes(b, random, -9, 9, 2, 20, -1.5, 5, 5, 1.4, 2);
  hipRoof(b, roof, -12.5, 12.5, -3, 28, 21, 27.5);
  hipRoof(b, roof, -36, -10, -1, 29, 16, 19); hipRoof(b, roof, 10, 36, -1, 29, 16, 19);
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -35 : 28, x1 = s < 0 ? -28 : 35;
    block(b, 'wall', tile, x0, x1, 16, 19, 0, 7);
    hipRoof(b, roof, x0 - .8, x1 + .8, -.8, 7.8, 19, 23);
  }
}

/** The National Theatre (1966): a long dark storehouse (校倉) of horizontal battens under a broad roof. */
function nationalTheatre(b: CityMeshBuilder, random: Random): void {
  block(b, 'stone', '#8a8478', -60, 60, -.5, 1.2, 0, 50);
  block(b, 'wall', '#4b3a2f', -55, 55, 1.2, 15, 4, 46);
  b.colour.set('#5c4838');
  for (let y = 1.6; y < 14.8; y += .75) b.box('wall', -55, 55, y, y + .42, 3.72, 4, 'bk');
  block(b, 'metal', '#3a3a3c', -58, 58, 15, 16.2, 1, 49);
  lobbyPane(b, random() * .4, '#4a4a50', -16, 16, 1.2, 4.2, 3.68);
}

/** The Metropolitan Police headquarters (1980) at Sakuradamon: its slab, crown and antenna mast. */
function police(b: CityMeshBuilder, random: Random): void {
  block(b, 'stone', '#bdb5a5', -25, 25, -.5, 14, 0, 40);
  panes(b, random, -24, 24, 2, 13, 0, 14, 3, 1.6, 2.2);
  block(b, 'wall', '#cbc4b6', -20, 20, 14, 64, 6, 30);
  panes(b, random, -19, 19, 15, 63, 6, 14, 14, .9, 2.6);
  sidePanes(b, random, -20, -1, 7, 29, 15, 63, 8, 14, .9, 2.6);
  sidePanes(b, random, 20, 1, 7, 29, 15, 63, 8, 14, .9, 2.6);
  block(b, 'wall', '#b5ad9e', -16, 16, 64, 70, 9, 27);
  block(b, 'wall', '#aea697', -11, 11, 70, 73.5, 12, 24);
  block(b, 'metal', '#c8ccd0', -.6, .6, 73.5, 108, 17.4, 18.6);
  for (const y of [80, 90, 100]) block(b, 'metal', '#c8ccd0', -3, 3, y, y + .3, 17.7, 18.3);
  b.colour.setRGB(3.5, .3, .2); for (const y of [90, 108]) b.box('lamp', -.8, .8, y, y + 1, 17.2, 18.8);
}

/** The Ministry of Justice (1895) as it stood in 1986: Meiji red brick and stone bands under the plain tiled roofs of its post-war repair. */
function justice(b: CityMeshBuilder, random: Random): void {
  const brick = '#8a4638', stone = '#d8cdb5', tile = '#5c5a58';
  block(b, 'floodlit', brick, -48, 48, -.5, 15, 6, 36);
  for (const y of [1.2, 5.4, 10.2]) block(b, 'stone', stone, -48.2, 48.2, y - .25, y, 5.8, 36.2);
  panes(b, random, -46, 46, 1.8, 14.4, 6, 24, 3, 1.2, 2.5);
  block(b, 'floodlit', brick, -11, 11, -.5, 17.5, 3, 34);
  for (const y of [5.4, 10.2, 15]) block(b, 'stone', stone, -11.2, 11.2, y - .3, y, 2.8, 34.2);
  panes(b, random, -10, 10, 1.8, 16.6, 3, 5, 4, 1.3, 2.5);
  // The roof burned in 1945. The 1948–50 repair gave it plain, low tiled roofs; the steep slate roofs, dormers and
  // spires seen today are the 1991–94 restoration.
  hipRoof(b, tile, -49, 49, 5, 37, 15, 17.6);
  hipRoof(b, tile, -12, 12, 2, 35, 17.5, 20.4);
}

/** The Dai-ichi Seimei Building (1938): a granite colonnade facing the Hibiya moat. */
function daiichi(b: CityMeshBuilder, random: Random): void {
  const granite = '#bdb6a8', column = '#cac3b5';
  if (isRealPicture()) {
    insuranceOffice(b, random, 'daiichi', lobbyPane);
    block(b, 'wall', granite, -30, 30, 31, 36, 8, 34);
    panes(b, random, -28, 28, 31.6, 35.4, 8, 14, 1, 1.4, 2);
    return;
  }
  block(b, 'floodlit', granite, -37, 37, -.5, 31, 2, 40);
  panes(b, random, -35, 35, 5, 27, 2, 10, 6, 1.6, 2.3);
  for (let i = 0; i <= 10; i++) { const x = -35 + i * 7; block(b, 'floodlit', column, x - 1, x + 1, 4.5, 28, 0, 2, 'bk'); }
  block(b, 'floodlit', column, -37, 37, 28, 31, 0, 2, 'k');
  block(b, 'stone', column, -37, 37, -.5, 4.5, 0, 2, 'k');
  lobbyPane(b, random() * .3, '#3a3a40', -4, 4, .2, 3.8, -.03);
  block(b, 'stone', granite, -30, 30, 31, 36, 8, 34);
  panes(b, random, -28, 28, 31.6, 35.4, 8, 14, 1, 1.4, 2);
}

/** The Tokyo Kaijo Building (1974): the dark red-brown tower that broke Marunouchi's 31 m line. */
function kaijo(b: CityMeshBuilder, random: Random): void {
  const tile = '#6a3a2f', fin = '#55302a';
  block(b, 'wall', tile, -25, 25, -.5, 13, 0, 40);
  panes(b, random, -23, 23, 1.5, 12, 0, 10, 3, 2, 2.4);
  block(b, 'wall', tile, -17, 17, 13, 100, 6, 32);
  b.colour.set(fin);
  for (let x = -16.8; x <= 16.9; x += 2.4) b.box('wall', x - .25, x + .25, 13, 100, 5.4, 6, 'bk');
  panes(b, random, -16.8, 16.8, 14, 99, 6, 14, 24, 1.3, 2.5);
  sidePanes(b, random, -17, -1, 7, 31, 14, 99, 10, 24, 1.3, 2.5);
  sidePanes(b, random, 17, 1, 7, 31, 14, 99, 10, 24, 1.3, 2.5);
  block(b, 'wall', fin, -15, 15, 100, 103, 8, 30);
  b.colour.setRGB(3.5, .3, .2); for (const x of [-14, 14]) b.box('lamp', x - .5, x + .5, 103, 104, 8.5, 9.5);
}

/** The Palace Side Building (1966): a long slab of aluminium louvres between two white cylinders. */
function palaceSide(b: CityMeshBuilder, random: Random): void {
  // Shortened along the route's bend at Takebashi; the real slab runs about 200 m.
  block(b, 'wall', '#d4d2cc', -50, 50, -.5, 33, 4, 26);
  for (let floor = 0; floor < 9; floor++) {
    const y = .4 + floor * 3.6;
    panes(b, random, -48, 48, y + .6, y + 2.9, 4, 34, 1, 2.4, 2.1);
    b.colour.set('#c9cdd1');
    for (const lift of [2.75, 3.25]) b.box('metal', -50, 50, y + lift, y + lift + .12, 2.4, 4, 'bk');
  }
  b.colour.set('#f0eee8');
  for (const x of [-42, 42]) b.cylinder('wall', x, -.5, 4, 6.5, 40, 20);
  block(b, 'wall', '#c8c6c0', -36, 36, 33, 36, 8, 22);
}

/** Yokohama's "Jack" (1917): the red-brick Port Opening Memorial Hall and its clock tower. */
function jack(b: CityMeshBuilder, random: Random): void {
  const brick = '#8a4638', stone = '#e0d6c0';
  block(b, 'floodlit', brick, -17, 17, -.5, 12, 0, 30);
  for (const y of [4.2, 11.4]) block(b, 'stone', stone, -17.2, 17.2, y - .3, y, -.2, 30.2);
  panes(b, random, -15, 9, 1, 11, 0, 7, 2, 1.4, 2.6);
  block(b, 'floodlit', brick, 10.5, 17, 12, 30, 0, 6.5);
  for (const y of [18, 24, 30]) block(b, 'stone', stone, 10.3, 17.2, y - .3, y, -.2, 6.7);
  b.colour.setRGB(2.2, 2, 1.6);
  b.front('lamp', 12.4, 15.1, 25, 27.6, -.06); b.side('lamp', 10.44, 1.9, 4.6, 25, 27.6, -1);
  revolve(b, 'metal', '#5e8f7d', [[3.9, 30], [3.4, 31.8], [2.2, 33.8], [.7, 35.6], [.1, 37]], 8, 13.75, 3.25, Math.PI / 8);
}

/** Yokohama's "Queen" (1934): the white Customs building and its green copper dome. */
function queen(b: CityMeshBuilder, random: Random): void {
  const white = '#e6e2d8';
  block(b, 'floodlit', white, -28, 28, -.5, 19, 0, 40);
  panes(b, random, -26, 26, 2, 18, 0, 16, 4, 1.3, 2.4);
  block(b, 'floodlit', white, -5, 5, 19, 40, 6, 16);
  panes(b, random, -4, 4, 21, 38, 6, 2, 5, .8, 2);
  revolve(b, 'wall', white, [[4.6, 40], [4.6, 42.5]], 16, 0, 11);
  revolve(b, 'metal', '#4f8a76', [[5.2, 42.5], [4.8, 44.6], [3.6, 46.6], [1.8, 48.2], [.3, 49.2]], 16, 0, 11);
  b.colour.set('#4f8a76'); b.cylinder('metal', 0, 49.2, 11, .15, 2.5, 6);
}

/** Yokohama's "King" (1928): the Kanagawa Prefectural Office tower under its Japanese pyramid roof. */
function king(b: CityMeshBuilder, random: Random): void {
  const tile = '#9a7a5e';
  block(b, 'floodlit', tile, -32, 32, -.5, 22, 0, 40);
  panes(b, random, -30, 30, 2, 21, 0, 18, 5, 1.2, 2.3);
  block(b, 'floodlit', tile, -7, 7, 22, 40, 4, 18);
  panes(b, random, -6, 6, 24, 39, 4, 3, 4, 1, 2.2);
  block(b, 'wall', '#8a6c52', -5.5, 5.5, 40, 43, 5.5, 16.5);
  hipRoof(b, '#3e4248', -6.6, 6.6, 4.4, 17.6, 43, 49.5);
}

/** A five-storey pagoda (五重塔) among Nikko's cedars: vermilion storeys under copper roofs. */
function pagoda(b: CityMeshBuilder, random: Random): void {
  const z = 8, vermilion = '#b8402e', roof = '#3e5048';
  block(b, 'stone', '#8a8478', -6, 6, -.3, 1.2, 2, 14);
  for (let i = 0; i < 5; i++) {
    const w = 3.4 - i * .32, y0 = 1.2 + i * 5.2, eave = w + 2.6;
    block(b, 'floodlit', vermilion, -w, w, y0, y0 + 3.4, z - w, z + w);
    b.window = [random() * .6, WINDOW_KIND.home]; b.colour.set('#4a3a2a'); b.front('glass', -.7, .7, y0 + .4, y0 + 2.6, z - w - .02);
    const top = y0 + 4.6, low = y0 + 3.5, p = (r: number, y: number, k: number): Vec3 => [(k === 0 || k === 3 ? -r : r), y, z + (k < 2 ? -r : r)];
    b.colour.set(roof);
    quad(b, 'roof', [p(eave, low, 0), p(eave, low, 1), p(w + .2, top, 1), p(w + .2, top, 0)], [0, 1, -1]);
    quad(b, 'roof', [p(eave, low, 3), p(eave, low, 2), p(w + .2, top, 2), p(w + .2, top, 3)], [0, 1, 1]);
    quad(b, 'roof', [p(eave, low, 0), p(eave, low, 3), p(w + .2, top, 3), p(w + .2, top, 0)], [-1, 1, 0]);
    quad(b, 'roof', [p(eave, low, 1), p(eave, low, 2), p(w + .2, top, 2), p(w + .2, top, 1)], [1, 1, 0]);
    b.colour.set('#2a2224'); b.flat('roof', -eave, eave, z - eave, z + eave, low - .02, -1);
  }
  block(b, 'metal', '#7a6a42', -.15, .15, 27, 36, z - .15, z + .15);
  for (let y = 28.5; y < 34; y += 1.1) block(b, 'metal', '#7a6a42', -.55, .55, y, y + .18, z - .55, z + .55);
}

/** The Fujiya Hotel (1891) on the Hakone road: a Western hotel under Japanese roofs, and its 1936 wing. */
function fujiya(b: CityMeshBuilder, random: Random): void {
  const plaster = '#ece4d4', timber = '#6a3a28', roof = '#3e4a44';
  block(b, 'floodlit', plaster, -26, 26, -.3, 8, 4, 20);
  b.colour.set(timber);
  for (let x = -26; x <= 26; x += 3.25) b.box('wall', x - .12, x + .12, -.3, 8, 3.9, 4, 'bk');
  b.box('wall', -26, 26, 3.9, 4.3, 3.85, 4, 'bk');
  panes(b, random, -25, 25, .9, 7.4, 4, 15, 2, 1.3, 2.2, WINDOW_KIND.home, '#4a3a2a');
  hipRoof(b, roof, -27.5, 27.5, 2.6, 21.4, 8, 13);
  // The cusped porch (唐破風) at the door.
  for (const x of [-3.8, 3.8]) block(b, 'wall', timber, x - .2, x + .2, -.3, 4.2, .1, .5);
  hipRoof(b, roof, -5, 5, -.8, 4.6, 4.2, 6.2);
  b.colour.set('#ffd9a0'); b.box('lamp', -.3, .3, 3.4, 3.9, .3, .9);
  // The Flower Palace wing (1936), taller under its own high roof.
  block(b, 'floodlit', plaster, 21, 35, -.3, 11, 7, 21);
  panes(b, random, 22, 34, 1, 10.4, 7, 4, 3, 1.3, 2.2, WINDOW_KIND.home, '#4a3a2a');
  hipRoof(b, roof, 20, 36, 5.6, 22.4, 11, 17.5);
}

/** The Hotel New Grand (1927) facing Yamashita Park: cream tile, an arched ground floor, a cornice. */
function newGrand(b: CityMeshBuilder, random: Random): void {
  const tile = '#d8c8a8';
  block(b, 'floodlit', tile, -30, 30, -.3, 20, 0, 22);
  block(b, 'floodlit', '#bba98a', -30.2, 30.2, -.3, 4.6, -.2, 22.2);
  panes(b, random, -29, 29, 5.6, 19, 0, 20, 4, 1.2, 2.2, WINDOW_KIND.home);
  for (let i = 0; i < 10; i++) {
    const x = -27 + i * 6;
    lobbyPane(b, random() * .4, '#4a4038', x - .95, x + .95, .6, 3.9, -.23);
  }
  block(b, 'stone', '#c8b898', -31, 31, 20, 21, -.6, 22.6);
  block(b, 'wall', tile, -12, 12, 21, 24, 4, 18);
  block(b, 'metal', '#3a3a3c', -4, 4, 3.4, 3.7, -2.4, 0, 'k');
  b.colour.set('#ffe2b6'); b.soffit(-3.6, 3.6, -2.2, -.2, 3.39);
}

/** Chinatown's Zenrinmon (善隣門): red pillars, painted beams, three green-tiled roofs. */
function zenrinmon(b: CityMeshBuilder): void {
  const red = '#c22e26', green = '#2f7a5a', gold = '#d6a646', tile = '#3f7a5e', z = 2;
  for (const x of [-4.2, 4.2]) { block(b, 'stone', '#8a8478', x - .6, x + .6, -.3, .6, z - .6, z + .6); block(b, 'floodlit', red, x - .35, x + .35, .6, 8.4, z - .35, z + .35); }
  for (const x of [-7.6, 7.6]) { block(b, 'stone', '#8a8478', x - .5, x + .5, -.3, .5, z - .5, z + .5); block(b, 'floodlit', red, x - .28, x + .28, .5, 6.2, z - .28, z + .28); }
  block(b, 'wall', green, -8, 8, 5.6, 6.2, z - .4, z + .4);
  block(b, 'wall', gold, -4.7, 4.7, 7.5, 8.3, z - .45, z + .45);
  block(b, 'wall', red, -1.1, 1.1, 6.2, 7.5, z - .5, z - .3);
  b.print = printSlice(signPrint('vertical', signIndex('vertical', '中華')), .2, .8); b.colour.set('#ffffff');
  b.front('sign', -.9, .9, 6.3, 7.4, z - .52);
  hipRoof(b, tile, -5.6, 5.6, z - 1.3, z + 1.3, 8.4, 9.8);
  hipRoof(b, tile, -8.8, -3.4, z - 1.1, z + 1.1, 6.2, 7.2); hipRoof(b, tile, 3.4, 8.8, z - 1.1, z + 1.1, 6.2, 7.2);
  b.colour.set(gold); b.cylinder('metal', 0, 9.8, z, .25, .8, 8);
}

/** The clock hall and the long green galleries above Nikko's platform.
 * The clock has a recessed milk-glass dial behind the hour marks and hands. */
function nikkoClockHall(b: CityMeshBuilder): void {
  const green = '#275347', rim = '#182f32', cream = '#e8d4ab';
  for (const x of [-16, -13.5, -11, -8.5, -6, -3.85, -1.95, 0, 1.95, 3.85, 6, 8.5, 11, 13.5, 16]) {
    const hall = Math.abs(x) < 5;
    const z = hall ? 3.93 : 5.91, w = hall ? .77 : .85;
    b.colour.setRGB(.83, .42, .196);
    b.paperLight(PAPER_LIGHT.shoji, () => b.front('lamp', x - w, x + w, 4.42, 6.75, z));
    for (const a of [x - w, x, x + w]) block(b, 'metal', green, a - .058, a + .058, 4.36, 6.82, z - .11, z + .02, 'bkt');
    for (const y of [4.28, 6.05, 6.71]) block(b, 'metal', green, x - w - .09, x + w + .09, y, y + .144, z - .16, z + .04, 'bk');
  }
  for (const h of [4, 7.08, 9.92]) {
    block(b, 'metal', rim, -5.15, 5.15, h - .16, h, 3.54, 4.44, 'k');
    block(b, 'wall', cream, -5.15, 5.15, h, h + .08, 3.48, 4.4, 'k');
  }
  for (const s of [-1, 1] as const) {
    block(b, 'metal', green, s * 4.87 - .14, s * 4.87 + .14, 4.04, 9.82, 3.8, 4.04, 'bkt');
    for (const i of [1, 2, 3, 4]) {
      const x = s * (1.22 + i * .69);
      block(b, 'metal', green, x - .19, x + .19, 7.82, 9.22, 3.9, 4.01, 'bk');
      for (let j = 0; j < 5; j++) {
        b.colour.setRGB(.49, .218, .068);
        b.front('lamp', x - .144, x + .144, 7.94 + .24 * j, 8.11 + .24 * j, 3.88);
      }
    }
  }
  stationDial(b, 8.5, 3.69, green, rim);
}

/** Clock with a milk-glass dial, a metal bezel and raised hour marks. */
function stationDial(b: CityMeshBuilder, height: number, face: number, green: string, rim: string): void {
  const point = (a: number, r: number, z: number, w = 0): Vec3 =>
    [r * Math.sin(a) + w * Math.cos(a), height + r * Math.cos(a) - w * Math.sin(a), face + z];
  for (let i = 0; i < 24; i++) {
    const a = Math.PI * i / 12, end = a + Math.PI / 12;
    b.colour.set(green);
    b.face('metal', [point(a, 1.18, -.02), point(end, 1.18, -.02), point(end, .99, 0), point(a, .99, 0)], [0, 0, -1]);
    b.colour.setRGB(1.68, 1.11, .47);
    b.face('lamp', [point(0, 0, 0), point(a, .99, 0), point(end, .99, 0)], [0, 0, -1]);
    if (i % 2 === 0) {
      b.colour.set(rim);
      b.face('metal', [point(a, .75, -.02, -.051), point(a, .95, -.02, -.051), point(a, .95, -.02, .051), point(a, .75, -.02, .051)], [0, 0, -1]);
    }
  }
  b.colour.set(rim);
  for (const [a, r] of [[-2.9, .62], [1.09, .83]] as const)
    b.face('metal', [point(a, -.1, -.05, -.06), point(a, r, -.05, -.045), point(a, r, -.05, .045), point(a, -.1, -.05, .06)], [0, 0, -1]);
}

/** Nikkō Station (1912), the Japanese National Railways' until JR began in April 1987: white Western-style clapboard,
 * green trim, a central gable and its clock. */
function nikkoStation(b: CityMeshBuilder, random: Random): void {
  const white = '#ece8de', trim = '#4a6a5a', roof = '#4a5550';
  block(b, 'floodlit', white, -18, 18, -.3, 7.5, 6, 18);
  panes(b, random, -17, 17, 1, 7, 6, 14, 2, 1.1, 2.2, WINDOW_KIND.home, '#3a4040');
  for (const y of [3.85, 7.5]) block(b, 'wall', trim, -18.1, 18.1, y - .25, y, 5.9, 18.1);
  hipRoof(b, roof, -19, 19, 5, 19, 7.5, 11);
  block(b, 'floodlit', white, -5, 5, -.3, 10, 4, 18);
  hipRoof(b, roof, -5.6, 5.6, 3.4, 18.6, 10, 13.5);
  if (isRealPicture()) nikkoClockHall(b);
  else { b.colour.setRGB(2, 1.9, 1.6); b.front('lamp', -.7, .7, 8.2, 9.4, 3.97); }
  block(b, 'metal', '#3a4a44', -6, 6, 3.4, 3.7, -1.2, 4, 'k');
  b.colour.set('#ffe2b6'); b.soffit(-5.4, 5.4, -1, 3.8, 3.39);
  lobbyPane(b, random() * .3, '#4a4038', -3, 3, .2, 3.2, 3.95);
  if (isRealPicture()) stationArcade(b, false);
}

/**
 * A pagoda roof with its corners turned up (反り): each side falls from the top ring to an eave that runs level at the
 * middle and lifts `lift` at the corners, with a thick tile edge and a dark soffit. Flat eaves read as thin slabs.
 */
function pagodaRoof(b: CityMeshBuilder, tile: string, z: number, eave: number, top: number, low: number, high: number, lift: number, edge: number, x = 0): void {
  const corner = (sx: number, sz: number, r: number, y: number): Vec3 => [x + sx * r, y, z + sz * r];
  const sides: readonly (readonly [number, number, number, number, Vec3])[] = [[-1, -1, 1, -1, [0, 1, -1]], [1, -1, 1, 1, [1, 1, 0]], [1, 1, -1, 1, [0, 1, 1]], [-1, 1, -1, -1, [-1, 1, 0]]];
  for (const [ax, az, bx, bz, hint] of sides) {
    const a = corner(ax, az, eave, low + lift), c = corner(bx, bz, eave, low + lift), m: Vec3 = [(a[0] + c[0]) / 2, low, (a[2] + c[2]) / 2];
    const ta = corner(ax, az, top, high), tc = corner(bx, bz, top, high);
    b.colour.set(tile);
    b.face('roof', [a, m, ta], hint); b.face('roof', [m, tc, ta], hint); b.face('roof', [m, c, tc], hint);
    // The tile edge, as deep as the tiles' thickness, along both halves of the eave.
    const out: Vec3 = [hint[0], 0, hint[2]];
    b.colour.set(tile).multiplyScalar(.72);
    for (const [p, q] of [[a, m], [m, c]] as const) b.face('roof', [p, q, [q[0], q[1] - edge, q[2]], [p[0], p[1] - edge, p[2]]], out);
  }
  b.colour.set('#2a2224'); b.flat('roof', x - eave, x + eave, z - eave, z + eave, low - edge - .02, -1);
}
/**
 * The unpainted five-storey pagodas of Kyoto and Nara, as the Nara cutscene and its repaints paint Kōfuku-ji over
 * Sarusawa-ike: dark timber on every face (posts, a plank door, latticed side bays, plaster only in a band under the
 * beams), a railed veranda round each storey, a ring of bracket sets under deep grey-tiled eaves whose corners turn up,
 * and a bronze sōrin. Plaster walls with posts on one face read as a white tower. Tōji's (1644) is 55 m, Kōfuku-ji's
 * (1426) 50 m, Yasaka's (Hōkan-ji, 1440) 46 m. Yakushi-ji's pair, 34 m, are drawn the same way at their distance, the
 * west one (rebuilt 1981) in fresh vermilion.
 */
function timberPagoda(b: CityMeshBuilder, height: number, wood = '#4a3428'): void {
  const s = height / 50, z = 10 * s, plaster = '#e6dfcf', tile = '#4b4f55', bronze = '#6b5a3a';
  const post = new THREE.Color(wood).multiplyScalar(.72), door = new THREE.Color(wood).multiplyScalar(.82);
  block(b, 'stone', '#8a8478', -7.4 * s, 7.4 * s, -.3, 1.4 * s, z - 7.4 * s, z + 7.4 * s);
  let y = 1.4 * s;
  for (let i = 0; i < 5; i++) {
    const w = (4.6 - i * .45) * s, h = 3.4 * s, eave = w + 3.4 * s, deck = w + .7 * s;
    block(b, 'floodlit', wood, -w, w, y, y + h, z - w, z + w);
    // Every face: the plaster band under the beams, four posts, the plank door in the middle bay and latticed side bays.
    const faces: readonly (readonly [number, number])[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (const [fx, fz] of faces) {
      const at = (u: number, out: number, y0: number, y1: number, half: number, depth: number, colour: string | THREE.Color) => {
        const cx = fx ? fx * (w + out) : u, cz = z + (fz ? fz * (w + out) : u);
        const hx = fx ? depth / 2 : half, hz = fz ? depth / 2 : half;
        block(b, 'wall', colour, cx - hx, cx + hx, y0, y1, cz - hz, cz + hz, 'b');
      };
      at(0, .02, y + h - 1.05 * s, y + h - .6 * s, w, .06, plaster);
      for (const u of [-w, -w / 3, w / 3, w]) at(u, .1 * s, y, y + h, .26 * s, .24 * s, post);
      at(0, .03, y + .25 * s, y + h - 1.15 * s, w / 3 - .3 * s, .06, door);
      for (const side of [-1, 1]) for (let k = 0; k < 4; k++) at(side * (w * 2 / 3) + (k - 1.5) * .34 * s, .06, y + 1 * s, y + h - 1.25 * s, .05 * s, .1, post);
    }
    // The veranda: a deck round the storey on its beams, and a rail on short posts.
    block(b, 'wall', post, -deck, deck, y - .05 * s, y + .15 * s, z - deck, z + deck);
    for (const [x0, x1, z0, z1] of [[-deck, deck, -deck, -deck + .1 * s], [-deck, deck, deck - .1 * s, deck], [-deck, -deck + .1 * s, -deck, deck], [deck - .1 * s, deck, -deck, deck]] as const)
      block(b, 'wall', wood, x0, x1, y + .75 * s, y + .85 * s, z + z0, z + z1, 'b');
    // The bracket sets (組物) under the eaves: a stepped ring of dark timber.
    block(b, 'wall', post, -w - .7 * s, w + .7 * s, y + h - .15 * s, y + h + .3 * s, z - w - .7 * s, z + w + .7 * s);
    block(b, 'wall', post, -w - 1.5 * s, w + 1.5 * s, y + h + .3 * s, y + h + .65 * s, z - w - 1.5 * s, z + w + 1.5 * s);
    pagodaRoof(b, tile, z, eave, w + .3 * s, y + h + .55 * s, y + h + 2.1 * s, .75 * s, .32 * s);
    y += h + 2.9 * s;
  }
  // The sōrin: a bronze mast with nine rings above the top roof.
  block(b, 'metal', bronze, -.9 * s, .9 * s, y - 1, y + .8 * s, z - .9 * s, z + .9 * s);
  block(b, 'metal', bronze, -.2 * s, .2 * s, y, height, z - .2 * s, z + .2 * s);
  for (let k = 0; k < 9; k++) { const ry = y + 2 * s + k * (height - y - 5 * s) / 9; block(b, 'metal', bronze, -.6 * s, .6 * s, ry, ry + .25 * s, z - .6 * s, z + .6 * s); }
}
/** Tsuruga-jō's keep (rebuilt in concrete, 1965): five white tiers on a battered stone
 * base. Its tiles were dark until the 2011 restoration brought back the red glaze. */
function tsurugaKeep(b: CityMeshBuilder, random: Random): void {
  const z = 16, stone = '#8d877b', plaster = '#efece4', tile = '#3a3d42', gold = '#d6a646';
  for (let i = 0; i < 6; i++) { const inset = i * .55, y0 = i * 1.8; block(b, 'stone', i % 2 ? stone : '#857f74', -15 + inset, 15 - inset, y0 - .3, y0 + 1.8, z - 12 + inset, z + 12 - inset); }
  const tiers: readonly (readonly [number, number, number])[] = [[12.2, 9.8, 4.6], [10.6, 8.4, 4.2], [9, 7.2, 4], [7.4, 5.8, 3.9], [5.8, 4.6, 4.4]];
  let y = 10.8;
  tiers.forEach(([hx, hz, h], i) => {
    block(b, 'floodlit', plaster, -hx, hx, y, y + h, z - hz, z + hz);
    for (let k = 0; k < 4 - Math.min(2, i); k++) {
      const x = -hx + (k + .5) * 2 * hx / (4 - Math.min(2, i));
      b.window = [random() * .4, WINDOW_KIND.dark]; b.colour.set('#2e2a28'); b.front('glass', x - .55, x + .55, y + 1.3, y + h - 1.2, z - hz - .03);
    }
    if (i < 4) {
      skirt(b, tile, 0, z, hx + 2, hz + 2, hx - .4, hz - .4, y + h + .1, y + h + 1.7);
      // A chidori gable on the front slope of the lower tiers.
      if (i % 2 === 0) { b.colour.set(plaster); b.face('wall', [[-2.4, y + h + .5, z - hz - 1.4], [2.4, y + h + .5, z - hz - 1.4], [0, y + h + 2.6, z - hz - .6]], [0, 0, -1]); }
      y += h + 1.6;
    } else {
      hipRoof(b, tile, -hx - 2, hx + 2, z - hz - 2, z + hz + 2, y + h, y + h + 3.6);
      for (const x of [-hx + 1.4, hx - 1.4]) { b.colour.set(gold); b.box('metal', x - .35, x + .35, y + h + 3.4, y + h + 4.6, z - .3, z + .3, 'b'); }
    }
  });
}
/** Sazaedō on Iimoriyama (1796): a hexagonal, three-storey timber hall whose double
 * spiral ramp never crosses itself, under a shingled cap. */
function sazaedo(b: CityMeshBuilder): void {
  const z = 6, wood = '#5a4636', dark = '#3a2e26';
  block(b, 'stone', '#7f7a70', -6, 6, -.3, .6, z - 6, z + 6);
  revolve(b, 'wall', wood, [[5.2, .6], [4.7, 5.4], [4.2, 5.4], [3.7, 10.2], [3.2, 10.2], [2.6, 14]], 6, 0, z, Math.PI / 6);
  revolve(b, 'roof', dark, [[5.4, 5.2], [4.4, 6]], 6, 0, z, Math.PI / 6);
  revolve(b, 'roof', dark, [[4.6, 10], [3.6, 10.8]], 6, 0, z, Math.PI / 6);
  revolve(b, 'roof', dark, [[3.9, 13.8], [.4, 16.2]], 6, 0, z, Math.PI / 6);
  block(b, 'metal', '#6b5a3a', -.15, .15, 16, 16.9, z - .15, z + .15);
}
/** Kyoto Tower (1964), 131 m: a white shaft on the Kyoto Tower Building with a ringed
 * observation drum and a red-tipped mast. */
function kyotoTower(b: CityMeshBuilder, random: Random): void {
  const z = 20, white = '#eceae4', grey = '#bdb9b0';
  block(b, 'floodlit', grey, -30, 30, -.3, 31, 0, 40);
  panes(b, random, -29, 29, 2, 30, 0, 20, 9, 1.4, 2);
  revolve(b, 'floodlit', white, [[5.6, 31], [4.6, 70], [3.8, 98]], 16, 0, z);
  // The observation pod: its flared underside and sill band are vermilion, the candle's "flame" holder.
  revolve(b, 'floodlit', '#d2452d', [[3.8, 98], [8.6, 100], [8.6, 101.4]], 16, 0, z);
  revolve(b, 'floodlit', white, [[8.6, 101.4], [8.6, 108], [5, 110]], 16, 0, z);
  b.window = [random() * .3, WINDOW_KIND.lobby]; b.colour.set('#3a4050');
  for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; b.face('glass', [[Math.cos(a) * 8.65, 102, z + Math.sin(a) * 8.65], [Math.cos(a + Math.PI / 8) * 8.65, 102, z + Math.sin(a + Math.PI / 8) * 8.65], [Math.cos(a + Math.PI / 8) * 8.65, 106, z + Math.sin(a + Math.PI / 8) * 8.65], [Math.cos(a) * 8.65, 106, z + Math.sin(a) * 8.65]], [Math.cos(a + Math.PI / 16), 0, Math.sin(a + Math.PI / 16)]); }
  revolve(b, 'floodlit', white, [[5, 110], [2.4, 122], [.8, 126]], 12, 0, z);
  b.colour.set('#c8402e'); b.cylinder('metal', 0, 126, z, .5, 4.5, 8);
  b.colour.setRGB(3.5, .3, .2); b.box('lamp', -.4, .4, 130.5, 131.3, z - .4, z + .4);
}
/** The Kyoto painting has one broad blue roof. Its slope gathers toward the ridge,
 * with a second curve lifting the corners of each course of tiles. The two faces share
 * the ridge and the returns close the ends right down to the dark soffit. */
function yasakaRoof(b: CityMeshBuilder): void {
  const z = 10, courses = 5, rows = 42;
  // u runs along the ridge, t uphill from the eave. Keep a little of the upturn at the ridge ends.
  const tile = (u: number, t: number, s: number, rise = 0): Vec3 => [
    u * (10.72 - 2.88 * t),
    13.6 + 4.42 * t ** 1.78 + (1.16 - .66 * t) * u ** 8 + rise,
    z + s * (1 - t) * 6.94,
  ];
  const down = (a: Vec3, h: number): Vec3 => [a[0], a[1] - h, a[2]];
  for (const s of [-1, 1]) {
    for (let j = 0; j < courses; j++) {
      const lo = j / courses, hi = (j + 1) / courses;
      for (let i = 0; i < rows; i++) {
        const u = 2 * i / rows - 1, v = 2 * (i + 1) / rows - 1;
        const a = tile(u, lo, s), c = tile(v, lo, s), d = tile(v, hi, s), e = tile(u, hi, s);
        b.colour.set(i % 3 === 1 ? '#434572' : '#353761');
        quad(b, 'roof', [a, c, d, e], [0, 1, s]);
        // Cool reflected light along one side of each raised roll, visible from below at dusk.
        b.colour.setRGB(.052, .045, .14);
        quad(b, 'lamp', [a, tile(u + .013, lo, s, .105), tile(u + .013, hi, s, .105), e], [0, 1, s]);
        b.colour.set('#272643');
        quad(b, 'roof', [tile(u + .013, lo, s, .105), tile(u + .024, lo, s), tile(u + .024, hi, s), tile(u + .013, hi, s, .105)], [0, 1, s]);
        if (j !== 0) continue;
        quad(b, 'roof', [a, c, down(c, .33), down(a, .33)], [0, 0, s]);
        quad(b, 'roof', [down(a, .33), down(c, .33), [c[0] * .7, 13.2, z], [a[0] * .7, 13.2, z]], [0, -1, 0]);
        b.colour.setRGB(.55, .18, .026);
        quad(b, 'lamp', [down(a, .33), down(c, .33), down(c, .41), down(a, .41)], [0, 0, s]);
        const [x, y, edge] = tile((u + v) / 2, 0, s);
        block(b, 'floodlit', '#ac301f', x - .13, x + .13, y - .62, y - .39, Math.min(edge, edge - s * 1.65), Math.max(edge, edge - s * 1.65), 't');
        b.colour.setRGB(1.06, .5, .13);
        b.front('lamp', x - .085, x + .085, y - .59, y - .44, edge + s * .015, s < 0 ? -1 : 1);
      }
      for (const end of [-1, 1]) {
        const a = tile(end, lo, s), c = tile(end, hi, s);
        b.colour.set('#353455');
        quad(b, 'roof', [a, c, [end * 7.65, 13.15, c[2]], [end * 7.65, 13.15, a[2]]], [end, 0, 0]);
        b.colour.set('#6e6890');
        quad(b, 'roof', [a, c, down(c, -.19), down(a, -.19)], [end, 0, s]);
      }
    }
    for (let i = 0; i < 12; i++) {
      const a = tile(i / 12 - 1, 1, s), c = tile((i + 1) / 12 - 1, 1, s);
      const x0 = Math.min(s * a[0], s * c[0]), x1 = Math.max(s * a[0], s * c[0]);
      block(b, 'roof', '#3b384f', x0, x1, a[1] - .36, a[1] + .28, z - .25, z + .25);
    }
    const x = 7.98 * s;
    block(b, 'roof', '#35314c', x - .23, x + .23, 18.03, 18.97, z - .39, z + .39);
    b.colour.setRGB(.94, .45, .105); b.front('lamp', x - .108, x + .108, 18.43, 18.69, z - .405);
  }
}

/** The gate seen straight up Shijō-dōri. The stair and lanterns share the reserved 22 m
 * frontage. Low red and amber lamp values supply the reflected colour of the lit timber. */
function litYasakaGate(b: CityMeshBuilder): void {
  const red = '#de3e1a', dark = '#491f26', gold = '#db934d';
  const trim = (x0: number, x1: number, y0: number, y1: number, z: number, brass = false) => {
    if (brass) b.colour.setRGB(.93, .385, .071);
    else b.colour.setRGB(.55, .04, .009);
    b.front('lamp', x0, x1, y0, y1, z);
  };
  for (let i = 0; i < 8; i++) {
    const h = (i + 1) * .295;
    block(b, 'stone', i % 2 ? '#90899a' : '#7d7888', -10.84, 10.84, -.3, h, i * .67 + .05, 17.7);
    block(b, 'stone', '#b2a4a1', -10.84, 10.84, h - .09, h, i * .67 + .01, i * .67 + .11, 'kt');
    // The stair noses catch the light falling through the gate.
    b.colour.setRGB(.115, .072, .085);
    b.front('lamp', -8.23, 8.23, h - .095, h, i * .67);
  }
  // The two stone lanterns at the foot of the steps, with pierced fireboxes.
  for (const x of [-9.22, 9.22]) {
    const z = 3.2;
    block(b, 'stone', '#897e78', x - 1.04, x + 1.04, .54, 2.58, z - .96, z + .96);
    block(b, 'stone', '#c7b8a6', x - .54, x + .54, 2.58, 3.53, z - .54, z + .54);
    block(b, 'stone', '#958e88', x - .9, x + .9, 3.53, 3.84, z - .9, z + .9);
    b.colour.setRGB(1.3, .65, .17); b.box('lamp', x - .54, x + .54, 3.84, 4.96, z - .54, z + .54, 'bt');
    for (const dx of [-.54, 0, .54]) block(b, 'metal', dark, x + dx - .075, x + dx + .075, 3.83, 4.94, z - .63, z - .53, 'bkt');
    block(b, 'metal', dark, x - .6, x + .6, 4.31, 4.45, z - .66, z + .6, 'bt');
    pagodaRoof(b, '#56516a', z, 1.18, .23, 5.05, 5.72, .24, .18, x);
    revolve(b, 'stone', '#8d8479', [[.28, 5.7], [.32, 5.94], [.04, 6.33]], 8, x, z);
  }
  // Keep an open passage down the middle. The outside bays are deep shadow behind a gold lattice.
  for (const x of [-5.08, 5.08]) {
    block(b, 'wall', '#322333', x - 2.15, x + 2.15, 2.36, 7.52, 7.05, 12.58);
    b.colour.setRGB(.26, .1, .024); b.front('lamp', x - 1.8, x + 1.8, 2.7, 4.46, 6.93);
    for (let j = -5; j <= 5; j++) {
      const a = x + j * .35;
      block(b, 'floodlit', gold, a - .062, a + .062, 2.59, 6.85, 6.42, 6.55, 'bt');
    }
    for (const y of [2.52, 4.28, 6.68]) {
      block(b, 'floodlit', red, x - 2, x + 2, y, y + .32, 6.22, 6.68, 'bk');
      trim(x - 2, x + 2, y + .12, y + .28, 6.2);
    }
    b.colour.setRGB(.91, .43, .16); b.front('lamp', x - 2.05, x + 2.05, 7, 8.7, 6.31);
  }
  for (const x of [-7.22, -2.94, 2.94, 7.22]) {
    for (const z of [6.35, 13.25]) {
      b.colour.set(red); b.cylinder('floodlit', x, 2.39, z, .43, 6.79, 12);
      b.colour.set('#857875'); b.cylinder('stone', x, 2.31, z, .62, .42, 8);
    }
    trim(x - .25, x + .25, 2.74, 8.4, 5.91);
    trim(x - .27, x - .16, 2.82, 8.4, 5.9, true);
    for (let j = 0; j < 3; j++) {
      const w = .62 + .24 * j, y = 7.68 + .39 * j, z = 5.56 - .36 * j;
      block(b, 'floodlit', red, x - w, x + w, y, y + .37, z, 6.77, 'k');
      trim(x - w, x + w, y + .22, y + .35, z - .02);
      trim(x - .18, x + .18, y + .06, y + .27, z - .03, true);
    }
  }
  for (const y of [6.98, 7.72, 8.51]) {
    block(b, 'floodlit', red, -7.71, 7.71, y, y + .32, 5.99, 13.65, 'k');
    trim(-7.71, 7.71, y + .11, y + .27, 5.97);
  }
  // The two hanging lamps under the lintel, visible against the dark opening.
  for (const x of [-1.94, 1.94]) {
    block(b, 'metal', dark, x - .07, x + .07, 6.34, 7.06, 6.22, 6.36);
    revolve(b, 'lamp', '#ffaf4d', [[.28, 5.09], [.54, 5.29], [.61, 5.8], [.54, 6.16], [.3, 6.39]], 10, x, 6.3);
    b.colour.set('#54231d');
    for (const y of [4.99, 6.37]) b.cylinder('metal', x, y, 6.3, .31, .14, 8);
    for (const y of [5.35, 6]) b.cylinder('metal', x, y, 6.3, .585, .048, 10, false);
  }
  block(b, 'metal', dark, -.86, .86, 6.28, 7.58, 5.79, 6.4);
  trim(-.75, .75, 6.52, 6.64, 5.77, true);
  trim(-.75, .75, 7.28, 7.4, 5.77, true);
  // Projecting gallery and six glowing upper bays.
  block(b, 'floodlit', red, -8.74, 8.74, 8.83, 9.58, 4.14, 15.86, 'k');
  trim(-8.75, 8.75, 8.99, 9.42, 4.12);
  trim(-8.75, 8.75, 9.4, 9.51, 4.1, true);
  block(b, 'floodlit', red, -6.54, 6.54, 9.52, 13.31, 6.15, 13.85);
  // The road bends past the end of the gallery. Carry its rhythm around the corner.
  for (const side of [-1, 1] as const) {
    const x = 6.58 * side;
    b.colour.setRGB(.61, .245, .07);
    b.side('lamp', x, 6.35, 13.65, 10, 12.37, side);
    for (let i = 0; i <= 12; i++) {
      const z = 6.35 + i * 7.3 / 12;
      const w = i % 3 === 0 ? .13 : .056;
      block(b, 'floodlit', i % 3 === 0 ? red : dark, x - .16, x + .16, 9.58, 12.88, z - w, z + w, 'bt');
    }
    for (const y of [9.8, 11.42, 12.39]) {
      b.colour.setRGB(.32, .028, .01);
      b.side('lamp', x + side * .17, 6.1, 13.9, y, y + .21, side);
    }
    for (let i = 0; i < 8; i++) {
      const z = 4.47 + 1.56 * i;
      block(b, 'floodlit', red, 8.51 * side - .11, 8.51 * side + .11, 9.56, 11.02, z - .1, z + .1);
      b.colour.setRGB(.56, .208, .042); b.side('lamp', 8.64 * side, z - .12, z + .12, 10.94, 11.16, side);
    }
  }
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 2.1;
    b.colour.setRGB(1.03, .47, .17);
    b.front('lamp', x - .98, x + .98, 9.79, 12.51, 6.1);
    if (i === 2 || i === 3) {
      block(b, 'floodlit', '#9b2718', x - .85, x + .85, 9.83, 11.63, 5.99, 6.07, 'bk');
      trim(x - .68, x + .68, 10.03, 11.44, 5.97);
    } else {
      for (let j = -2; j <= 2; j++) {
        const u = x + j * .31;
        block(b, 'metal', dark, u - .047, u + .047, 9.85, 11.47, 5.94, 6.08, 'bkt');
      }
    }
  }
  for (const y of [11.41, 12.35, 12.84]) {
    block(b, 'floodlit', red, -6.83, 6.83, y, y + .29, 5.79, 6.22, 'bk');
    trim(-6.82, 6.82, y + .04, y + .22, 5.78);
  }
  for (let i = -3; i <= 3; i++) {
    const x = i * 2.1;
    block(b, 'floodlit', red, x - .14, x + .14, 9.59, 13, 5.58, 5.89, 'bk');
    trim(x - .12, x + .12, 9.61, 12.55, 5.57);
    block(b, 'floodlit', red, x - .46, x + .46, 12.36, 12.78, 4.95, 6.03, 'k');
    block(b, 'floodlit', red, x - .75, x + .75, 12.77, 13.26, 4.18, 6.03, 'k');
    trim(x - .4, x + .4, 12.44, 12.65, 4.92, true);
    trim(x - .72, x + .72, 12.97, 13.21, 4.16);
  }
  for (const y of [9.72, 10.29, 10.75]) {
    block(b, 'floodlit', red, -8.67, 8.67, y, y + .16, 4.28, 4.5, 'bk');
    trim(-8.67, 8.67, y + .03, y + .15, 4.26, y === 10.75);
    for (const x of [-8.51, 8.51]) block(b, 'floodlit', red, x - .12, x + .12, y, y + .16, 4.45, 15.48);
  }
  for (let i = -10; i <= 10; i++) {
    const x = i * .85;
    block(b, 'floodlit', red, x - .09, x + .09, 9.56, 11.04, 4.1, 4.3);
    trim(x - .07, x + .07, 9.63, 10.97, 4.08);
    if (i % 2 === 0) trim(x - .13, x + .13, 10.98, 11.21, 4.07, true);
  }
  yasakaRoof(b);
}

/** Yasaka Shrine's west gate (西楼門, 1497) at the head of Shijō-dōri: a vermilion
 * two-storey gate under cypress-bark roofs, up its stone steps. */
function yasakaGate(b: CityMeshBuilder, random: Random): void {
  if (isRealPicture()) {
    random(); // Keep the original upper window's draw in the landmark stream.
    litYasakaGate(b);
    return;
  }
  const z = 9, vermilion = '#c8402e', white = '#f0ebe0', bark = '#4a3a30';
  for (let i = 0; i < 6; i++) block(b, 'stone', i % 2 ? '#9a958a' : '#8e897e', -10, 10, -.3, (i + 1) * .42, i * 1.05, z + 6);
  const y = 2.5;
  for (const x of [-5.2, -1.75, 1.75, 5.2]) for (const zz of [z - 2.3, z + 2.3]) block(b, 'floodlit', vermilion, x - .32, x + .32, y, y + 5.2, zz - .32, zz + .32);
  for (const x of [-1, 1]) block(b, 'floodlit', white, x * 5.2 - .25, x * 5.2 + .25, y + .6, y + 4.6, z - 2.2, z + 2.2);
  block(b, 'floodlit', vermilion, -5.6, 5.6, y + 4.8, y + 5.6, z - 2.7, z + 2.7);
  skirt(b, bark, 0, z, 8, 4.8, 5.4, 2.6, y + 5.4, y + 6.8);
  block(b, 'floodlit', vermilion, -4.4, 4.4, y + 6.8, y + 9.6, z - 2, z + 2);
  b.window = [random() * .4, WINDOW_KIND.home]; b.colour.set('#3a2a22'); b.front('glass', -3.4, 3.4, y + 7.4, y + 9.1, z - 2.03);
  block(b, 'floodlit', vermilion, -4.8, 4.8, y + 6.8, y + 7.2, z - 2.5, z + 2.5);
  hipRoof(b, bark, -7.4, 7.4, z - 4.4, z + 4.4, y + 9.4, y + 12.4);
}
/** Tōdai-ji's Nandaimon (1199): a 29 m wide, 25 m high gate of unpainted timber under two tiled roofs. */
function nandaimon(b: CityMeshBuilder, random: Random): void {
  const z = 6, wood = '#5a4232', tile = '#4a4e54', plaster = '#e8e2d2';
  block(b, 'stone', '#8a857a', -16, 16, -.3, 1, z - 7, z + 7);
  for (let i = 0; i < 6; i++) for (const zz of [z - 5.4, z, z + 5.4]) { const x = -13 + i * 5.2; block(b, 'wall', wood, x - .55, x + .55, 1, 12.5, zz - .55, zz + .55); }
  skirt(b, tile, 0, z, 17.5, 9.4, 13.8, 6, 12.6, 15.2);
  block(b, 'wall', wood, -12.6, 12.6, 15, 19.2, z - 5, z + 5);
  b.window = [random() * .2, WINDOW_KIND.dark]; b.colour.set(plaster); b.front('wall', -11, 11, 15.6, 18.6, z - 5.03);
  hipRoof(b, tile, -17, 17, z - 9, z + 9, 19, 25.5);
}
/** The Great Buddha Hall (大仏殿, 1709), 57 m wide and 49 m high: a mokoshi skirt,
 * the main hipped-gable roof, the karahafu over its central window and gold shibi. */
function daibutsuden(b: CityMeshBuilder, random: Random): void {
  const z = 4, wood = '#4e3a2c', plaster = '#ebe4d4', tile = '#454a50', gold = '#d8a83c';
  block(b, 'stone', '#8e897e', -31, 31, -.3, 1.6, z, z + 52);
  block(b, 'floodlit', plaster, -26, 26, 1.6, 15, z + 3, z + 49);
  for (let i = 0; i <= 10; i++) { const x = -26 + i * 5.2; block(b, 'wall', wood, x - .5, x + .5, 1.6, 15, z + 2.9, z + 3.6, 'bk'); }
  skirt(b, tile, 0, z + 26, 29.5, 26.5, 25.6, 22.6, 14.4, 18.6);
  block(b, 'floodlit', plaster, -23, 23, 18.2, 32, z + 6, z + 46);
  for (let i = 0; i <= 8; i++) { const x = -23 + i * 5.75; block(b, 'wall', wood, x - .45, x + .45, 18.2, 32, z + 5.9, z + 6.5, 'bk'); }
  lobbyPane(b, random() * .3, '#3a2c22', -3.2, 3.2, 19.5, 24.5, z + 5.8);
  b.colour.set(tile); b.face('roof', [[-6, 25, z + 5], [6, 25, z + 5], [0, 28.6, z + 6]], [0, .4, -1]);
  hipRoof(b, tile, -27.5, 27.5, z + 2, z + 50, 31.6, 46.6);
  for (const x of [-19.5, 19.5]) { b.colour.set(gold); b.box('metal', x - .9, x + .9, 46.4, 49.2, z + 25.2, z + 26.8, 'b'); }
}
/** The great halls of the Hongan-ji, Kyoto's largest timber buildings: Higashi Honganji's
 * Goei-dō (1895), 76 m across and 38 m high, its Amida-dō (1895), and Nishi Honganji's
 * Goei-dō (1636). A veranda of columns before a wall of doors, a skirt roof, and a vast
 * tiled hipped-gable roof, on a stone podium. */
function honganjiHall(b: CityMeshBuilder, random: Random, width: number, depth: number, height: number, higashi = false): void {
  const s = height / 38, hw = width / 2, z0 = 2, z1 = z0 + depth, zm = (z0 + z1) / 2, wood = '#5a4434', tile = '#464b52';
  block(b, 'stone', '#8e897e', -hw - 2, hw + 2, -.3, 1.5 * s, 0, z1 + 2);
  block(b, 'floodlit', '#e6dece', -hw + 4 * s, hw - 4 * s, 1.5 * s, 13 * s, z0 + 4 * s, z1 - 4 * s);
  const bays = Math.round(width / 6);
  for (let i = 0; i <= bays; i++) { const x = -hw + 2 * s + i * (width - 4 * s) / bays; block(b, 'wall', wood, x - .45 * s, x + .45 * s, 1.5 * s, 13 * s, z0 + 1.2 * s, z0 + 2.1 * s, 'bk'); }
  for (let i = 0; i < bays; i++) {
    const x = -hw + 4 * s + (i + .5) * (width - 8 * s) / bays;
    lobbyPane(b, random() * .4, '#3a2c22', x - 1.6 * s, x + 1.6 * s, 2.4 * s, 9.5 * s, z0 + 3.95 * s);
  }
  if (higashi) return higashiHallRoofs(b, width, depth, height);
  skirt(b, tile, 0, zm, hw + 3 * s, depth / 2 + 3 * s, hw - 5 * s, depth / 2 - 5 * s, 12.6 * s, 17 * s);
  block(b, 'wall', wood, -hw + 6 * s, hw - 6 * s, 16.6 * s, 21 * s, z0 + 6 * s, z1 - 6 * s);
  hipRoof(b, tile, -hw - s, hw + s, z0 - s, z1 + s, 20.6 * s, height);
}
/** Minami-za (1929), the kabuki theatre at the east end of Shijō Ōhashi: a white four-storey
 * front under tiled eaves and karahafu gables, the yagura licence turret on the roof, and in
 * late November the maneki boards of the kaomise across its face. Its lot runs on along Shijō to the
 * river (local -X) across Kawabata-dōri, kept open so the theatre shows from the bridge. */
function minamiza(b: CityMeshBuilder, random: Random, maneki = true): void {
  const white = '#ece6da', tile = '#3e4246', c = 15;
  b.colour.set('#3e3e44'); b.flat('stone', -38, c - 22, 0, 42, -.03);
  block(b, 'floodlit', white, c - 22, c + 22, -.3, 18, 0, 40);
  panes(b, random, c - 20, c + 20, 1.6, 8.6, 0, 8, 2, 3.2, 2.6, WINDOW_KIND.lobby, '#3a3430');
  for (const y of [9.2, 14.2]) skirt(b, tile, c, 20, 23.4, 21.4, 22, 20, y, y + 1.2);
  if (maneki) {
    for (let i = 0; i < 12; i++) {
      const x = c - 19.25 + i * 3.5;
      block(b, 'wall', '#e6d8b8', x - 1.4, x + 1.4, 10.6, 13.8, -.4, -.05);
    }
  }
  b.colour.set(tile); for (const x of [c - 9, c + 9]) b.face('roof', [[x - 6, 18.4, -1.2], [x + 6, 18.4, -1.2], [x, 21.8, .4]], [0, .4, -1]);
  hipRoof(b, tile, c - 23, c + 23, -1, 41, 18, 23);
  // The turret stands on the front pitch, well below the 23 m ridge.
  block(b, 'wall', '#4a3a2e', c - 4, c + 4, 18, 27, 6, 12);
  block(b, 'wall', '#f0ebe0', c - 3.6, c + 3.6, 23.5, 26.5, 5.9, 6);
  hipRoof(b, tile, c - 5.2, c + 5.2, 4.8, 13.2, 27, 29.6);
  if (isRealPicture()) minamizaFront(b, maneki);
}
/** Vertical department-store name on a green blade, seen on the eastbound approach.
 * Plain strokes in sign-local coordinates, with +Z to the viewer's left. */
function daimaruBlade(b: CityMeshBuilder): void {
  block(b, 'metal', '#16584e', 49.2, 49.68, 5.32, 25.42, .18, 3.42, '');
  const letters: Record<string, number[][]> = {
    D: [[0, 0, 0, 1, .7, 1, 1, .75, 1, .25, .7, 0, 0, 0]],
    A: [[0, 0, .5, 1, 1, 0], [.2, .39, .8, .39]],
    I: [[.5, 0, .5, 1], [.19, 0, .81, 0], [.19, 1, .81, 1]],
    M: [[0, 0, 0, 1, .5, .4, 1, 1, 1, 0]],
    R: [[0, 0, 0, 1, .83, 1, 1, .86, 1, .64, .83, .5, 0, .5], [.52, .5, 1, 0]],
    U: [[0, 1, 0, .2, .23, 0, .77, 0, 1, .2, 1, 1]],
  };
  b.colour.set('#fff4d6');
  Array.from('DAIMARU').forEach((letter, row) => {
    for (const path of letters[letter]!) for (let i = 2; i < path.length; i += 2) {
      const dy = (path[i + 1]! - path[i - 1]!) * 2, dz = (path[i - 2]! - path[i]!) * 1.7;
      const r = .115 / Math.hypot(dy, dz);
      const pt = (k: number, side: number): Vec3 =>
        [49.71, 22.73 - row * 2.78 + path[k + 1]! * 2 + side * dz * r, 2.65 - path[k]! * 1.7 - side * dy * r];
      b.face('lamp', [pt(i - 2, -1), pt(i, -1), pt(i, 1), pt(i - 2, 1)], [1, 0, 0]);
    }
  });
}

/** Daimaru on Shijō. The spare 1960s cladding, the 1965 bronze peacock and the
 * eighth-floor restaurant over the roof terrace all predate the 2014 recladding. */
function daimaru(b: CityMeshBuilder, random: Random): void {
  const enamel = '#ddd7c7', joint = '#a59e90', bronze = '#64523b', green = '#20584d';
  b.pattern = WALL_PATTERN.panels;
  block(b, 'wall', enamel, -51, 51, -.6, 27.8, 3.35, 87);
  block(b, 'wall', '#bdb5a5', -44, 40, 27.8, 31.5, 15, 85);
  block(b, 'metal', joint, -44.3, 40.3, 31.5, 31.8, 14.7, 85.3);
  panes(b, random, -43, 39, 28, 31.4, 15, 30, 1, 2.42, 2.2, WINDOW_KIND.shop);
  // The old east wall faces Takakura. Recessed bays survive on this side.
  sidePanes(b, random, -51, -1, 6, 84, 5, 27, 22, 6, 1.85, 2.55);
  sidePanes(b, random, 51, 1, 5, 85, 5, 27, 16, 6, 2.55, 2.15);
  for (let i = 0; i <= 11; i++) {
    const z = 6 + i * 78 / 11;
    block(b, 'stone', '#c6b9a6', -51.3, -51, .2, 27.5, z - .33, z + .33);
  }
  b.pattern = WALL_PATTERN.plain;
  for (const s of [-1, 1] as const) {
    const x = s * 27.5;
    // Deep vertical fins over each run of dark bronze window frames.
    for (let i = -5; i <= 5; i++) {
      const u = x + i * 3.8;
      block(b, 'metal', joint, u - 1.5, u + 1.5, 5, 26.9, 3.23, 3.36);
      panes(b, random, u - 1.45, u + 1.45, 5.1, 26.8, 3.22, 2, 6, 1.28, 2.22);
      block(b, 'stone', enamel, u - 1.82, u - 1.47, 4.9, 27.1, 2.82, 3.35);
    }
    block(b, 'stone', '#e6dfcf', x - 21.5, x + 21.5, 26.9, 27.4, 2.78, 3.36);
  }
  // Broad display windows, doors on the centre line and a canopy of fluorescent tubes.
  panes(b, random, -50, 50, .08, 4.06, 3.35, 20, 1, 4.76, 3.75, WINDOW_KIND.shop, '#413a37');
  for (let x = -50; x <= 50; x += 5) {
    block(b, 'metal', bronze, x - .16, x + .16, -.12, 4.16, 3.02, 3.35);
    if (Math.abs(x) < 10) block(b, 'metal', bronze, x - .06, x + .06, 0, 3.9, 2.94, 3.02);
  }
  block(b, 'metal', green, -51.4, 51.4, 4.07, 4.71, .12, 3.38);
  block(b, 'metal', '#b99864', -51.4, 51.4, 4.14, 4.24, .07, .12);
  b.colour.set('#ffedc4'); b.soffit(-51, 51, .25, 3.31, 4.06);
  daimaruBlade(b);
  // A 5 × 7 m relief, abstracted into a fan of overlapping bronze feathers.
  block(b, 'stone', '#eee4cd', -4.8, 4.8, 4.72, 19.5, 3.12, 3.36);
  for (let i = -8; i <= 8; i++) {
    const a = i * .17;
    const point = (t: number, r: number): Vec3 => [2.5 * r * Math.sin(t), 9 + 4.75 * r * Math.cos(t), 2.97 - r * .19];
    b.colour.set(i % 2 ? '#836b46' : '#695839');
    b.face('metal', [point(a, .04), point(a - .087, .9), point(a, 1), point(a + .087, .9)], [0, 0, -1]);
    const [x, y] = point(a, .84);
    b.colour.set('#32635a');
    b.face('metal', [[x - .13, y, 2.77], [x, y + .23, 2.77], [x + .13, y, 2.77], [x, y - .23, 2.77]], [0, 0, -1]);
  }
  revolve(b, 'metal', bronze, [[.09, 6.75], [.55, 8.64], [.16, 9.7], [.15, 10.3], [.3, 10.58], [0, 10.93]], 10, 0, 2.55);
}

/** Miyako Hotel at Keage. Two staggered guest wings on the wooded slope. The main
 * wing has eight floors, with a low tiled garden pavilion farther up the hill. */
function miyakoHotel(b: CityMeshBuilder, random: Random): void {
  const cream = '#ded1b3', tile = '#ac8666', bronze = '#59483e';
  // The forest bank rises under the terrace. Bury its foot through the uphill road's grade.
  block(b, 'stone', '#74695b', -55, 55, -3, 7.8, 19, 64);
  block(b, 'stone', '#b0a590', -55.4, 55.4, 7.8, 8.12, 18.6, 64.4);
  // A rising entrance drive beside the terrace, with a low parapet on the valley side.
  for (const [x0, x1, y0, y1] of [[-50, 29, -1.2, 8.12], [29, 44, 8.12, 8.12]]) {
    b.colour.set('#827664');
    quad(b, 'stone', [[x0, -2, 3], [x1, -2, 3], [x1, y1, 3], [x0, y0, 3]], [0, 0, -1]);
    b.colour.set('#675e58');
    quad(b, 'ground', [[x0, y0, 3], [x1, y1, 3], [x1, y1, 18.6], [x0, y0, 18.6]], [0, 1, 0]);
    b.colour.set('#bcae9a');
    quad(b, 'stone', [[x0, y0, 3], [x1, y1, 3], [x1, y1 + .68, 3], [x0, y0 + .68, 3]], [0, 0, -1]);
  }
  b.colour.set('#827664'); b.side('stone', 44, 3, 18.6, -2, 8.12, 1);
  for (const x of [-43, -31, -20, -10, 4, 15]) {
    const y = -1.2 + (x + 54) * 9.32 / 79;
    block(b, 'stone', '#aa9782', x - 4, x + 4, -2, y, 1.2, 3);
    block(b, 'wall', '#495737', x - 3.84, x + 3.84, y, y + .7, 1.36, 2.98);
  }
  b.pattern = WALL_PATTERN.tile;
  for (const [left, right, front, floors, bays] of [[-53, 15, 30, 8, 17], [15, 54, 38, 6, 10]] as const) {
    const roof = 13.4 + (floors - 1) * 3.25;
    block(b, 'wall', tile, left, right, 8.12, roof, front, front + 22);
    block(b, 'wall', cream, left - .45, right + .45, roof, roof + .67, front - 1.65, front + 22.4);
    panes(b, random, left + 1, right - 1, 8.2, 13.22, front, bays, 1, 3.55, 4, WINDOW_KIND.lobby);
    panes(b, random, left + .6, right - .6, 13.4, roof, front, bays, floors - 1, 3.37, 2.54, WINDOW_KIND.home);
    for (let floor = 1; floor < floors; floor++) {
      const y = 13.4 + (floor - 1) * 3.25;
      block(b, 'wall', cream, left, right, y - .28, y + .1, front - 1.6, front + .05, '');
      block(b, 'metal', bronze, left, right, y + .95, y + 1.05, front - 1.55, front - 1.44);
      for (let j = 0; j <= bays; j++) {
        const x = left + .6 + j * (right - left - 1.2) / bays;
        block(b, 'metal', bronze, x - .056, x + .056, y, y + .99, front - 1.54, front - 1.45);
      }
    }
    for (const s of [-1, 1] as const) {
      const x = s < 0 ? left : right;
      sidePanes(b, random, x, s, front + 2, front + 20, 13.4, roof, 5, floors - 1, 2.18, 1.95);
    }
  }
  b.pattern = WALL_PATTERN.plain;
  block(b, 'metal', bronze, -21, 5, 12.45, 12.91, 20.1, 30.1);
  for (const x of [-19, 3]) revolve(b, 'stone', cream, [[.37, 8.12], [.32, 12], [.55, 12.45]], 10, x, 21.5);
  b.colour.set('#ffdeb1'); b.soffit(-20.6, 4.6, 20.5, 29.8, 12.44);
  block(b, 'stone', '#786957', 19, 49, 4, 26.4, 62, 75);
  block(b, 'wall', '#8c7a64', 19, 49, 26.4, 30.4, 62, 75);
  panes(b, random, 19.3, 48.7, 26.8, 30, 62, 14, 1, 1.88, 2.4, WINDOW_KIND.home);
  hipRoof(b, '#45514d', 17.5, 50.5, 60.7, 76.3, 30.4, 33.4);
}

/** Keage power station (1912) on the Lake Biwa canal: a long two-storey hall of red brick with
 * stone string courses and tall paired windows, under a slate hipped roof. */
function keagePower(b: CityMeshBuilder, random: Random): void {
  const brick = '#8c3f2c', stone = '#cfc6b4', dark = '#2a2422';
  // The canal (琵琶湖疏水) along its front: stone embankments down to the water, a rail on the road side, stairs at one end.
  b.colour.set('#8e8678'); b.flat('stone', -34, 34, -9.2, -1.4, -.04);
  b.colour.set('#7e7668'); b.front('stone', -34, 34, -2.8, -.04, -8.4, 1); b.front('stone', -34, 34, -2.8, -.04, -2.6, -1);
  b.colour.set('#ffffff'); b.flat('water', -34, 34, -8.4, -2.6, -2.4);
  b.colour.set('#3a3a3e');
  for (let x = -34; x <= 34; x += 2.4) b.box('metal', x - .04, x + .04, -.04, 1.05, -8.6, -8.5, 'b');
  b.box('metal', -34, 34, .98, 1.06, -8.62, -8.48, 'b');
  for (let k = 0; k < 9; k++) block(b, 'stone', '#9a9284', 22 + k * .45, 22.45 + k * .45, -2.4 + k * .27, -2.1 + k * .27, -8.4, -6.8, 'b');
  // The stone plinth, the brick walls between pilasters, stone string courses and a cornice with its parapet.
  block(b, 'floodlit', stone, -30.2, 30.2, -.3, 1.4, -.1, 20.1);
  block(b, 'floodlit', brick, -30, 30, 1.4, 12.6, 0, 20, 'b');
  for (let i = 0; i <= 12; i++) { const x = -30 + i * 5; block(b, 'floodlit', i % 6 === 0 ? stone : brick, x - .35, x + .35, 1.4, 12.6, -.25, 0, 'bk'); }
  for (const y of [6.2, 12.6]) block(b, 'floodlit', stone, -30.4, 30.4, y, y + .45, -.35, 20.2, 'b');
  block(b, 'floodlit', brick, -30.2, 30.2, 13.05, 14.1, -.2, 20.1, 'b');
  block(b, 'floodlit', stone, -30.4, 30.4, 14.1, 14.35, -.3, 20.2, 'b');
  // Tall arched windows, lit by the machine hall within: a pane with a round head (a polygon) in a stone surround.
  for (let i = 0; i < 12; i++) {
    const x = -27.5 + i * 5;
    for (const [y0, y1] of [[2.1, 5.5], [7.2, 11.6]] as const) {
      const w = 1.25, spring = y1 - w;
      b.window = [random() * .3, WINDOW_KIND.lobby]; b.colour.set('#4a3a2e');
      b.front('glass', x - w, x + w, y0, spring, -.03);
      for (let s = 0; s < 6; s++) {
        const a0 = Math.PI * s / 6, a1 = Math.PI * (s + 1) / 6;
        b.face('glass', [[x, spring, -.03], [x + Math.cos(a0) * w, spring + Math.sin(a0) * w, -.03], [x + Math.cos(a1) * w, spring + Math.sin(a1) * w, -.03]], [0, 0, -1]);
      }
      // The arch's stone voussoirs and keystone, and the sill.
      b.colour.set(stone);
      for (let s = 0; s < 6; s++) {
        const a0 = Math.PI * s / 6, a1 = Math.PI * (s + 1) / 6, r0 = w, r1 = w + .32;
        b.face('floodlit', [[x + Math.cos(a0) * r0, spring + Math.sin(a0) * r0, -.08], [x + Math.cos(a0) * r1, spring + Math.sin(a0) * r1, -.08],
          [x + Math.cos(a1) * r1, spring + Math.sin(a1) * r1, -.08], [x + Math.cos(a1) * r0, spring + Math.sin(a1) * r0, -.08]], [0, 0, -1]);
      }
      block(b, 'floodlit', stone, x - .22, x + .22, y1 - .05, y1 + .45, -.14, 0, 'bk');
      block(b, 'floodlit', stone, x - w - .15, x + w + .15, y0 - .22, y0, -.18, 0, 'bk');
      b.colour.set(dark);
      b.box('metal', x - .03, x + .03, y0, spring + w * .9, -.06, -.02, 'bkt');
      b.box('metal', x - w, x + w, (y0 + spring) / 2 - .03, (y0 + spring) / 2 + .03, -.06, -.02, 'bkt');
    }
  }
  // A low hipped roof behind the parapet, and period lamps along the canal rail.
  hipRoof(b, '#3e4044', -30.6, 30.6, -.6, 20.6, 14.1, 17.6);
  for (let x = -30; x <= 30; x += 12) {
    block(b, 'metal', '#2e3032', x - .08, x + .08, -.04, 3.6, -8.9, -8.75, 'b');
    b.colour.set('#ffd08a'); b.box('lamp', x - .22, x + .22, 3.6, 4.1, -9.05, -8.6, 'b');
    b.beacon(x, 3.85, -8.8, 2.6, 1.7, .9, .5);
  }
}
/** The broad sides of the museum face the canal and the turn behind the
 * torii. Recessed hall windows in two rows, with a sandstone belt between
 * them. The entrance hall faces the avenue, so these wings stay dimmer. */
function museumWing(b: CityMeshBuilder, s: -1 | 1, rear: boolean): void {
  const x = 55 * s, start = rear ? s * 33.5 - 21.5 : 4, length = rear ? 43 : 66;
  const relief = (colour: string, a: number, c: number, y: number, h: number, d: number) => {
    if (rear) block(b, 'stone', colour, a, c, y, y + h, 70 - d, 70 + d, 'f');
    else block(b, 'stone', colour, x - d, x + d, y, y + h, a, c, s > 0 ? 'l' : 'r');
  };
  const panel = (key: 'metal' | 'lamp' | 'stone', a: number, c: number, y: number, h: number, d: number) => {
    if (rear) b.front(key, a, c, y, y + h, 70 + d, 1);
    else b.side(key, x + d * s, a, c, y, y + h, s);
  };
  for (const [y, h] of [[1.6, .44], [7.1, .29], [13.17, .33]] as const)
    relief('#b7a387', start, start + length, y, h, .28);
  const bays = rear ? 8 : 13, pitch = (length - 1) / bays;
  for (let bay = 0; bay < bays; bay++) {
    const z = start + .5 + (bay + .5) * pitch;
    relief('#e7c392', z - 2.7, z - 2.31, 2.05, 11.1, .22);
    for (let floor = 0; floor < 2; floor++) {
      const y = 2.74 + floor * 5.32;
      b.tint('#553e37');
      panel('metal', z - 1.44, z + 1.44, y, 3.51, .04);
      const lit = (bay + floor * 3) % 5;
      if (lit < 2) b.tint('#292537');
      else b.colour.setRGB(.09 * lit, .037 * lit, .013 * lit);
      for (const a of [z - 1.2, z + .08])
        panel(lit < 2 ? 'metal' : 'lamp', a, a + 1.12, y + .18, 3.11, .08);
      b.tint('#543d32');
      panel('metal', z - 1.34, z + 1.34, y + 2.56, .14, .117);
      b.tint('#ffe0a7');
      panel('stone', z - 1.63, z + 1.63, y - .17, .17, .18);
    }
    if (bay % 2 === 0) {
      b.colour.setRGB(2.23, .86, .14);
      panel('lamp', z - 2.73, z - 2.28, 3.6, .84, .33);
    }
  }
}

/** The Kyoto City Museum of Art (1933) at Okazaki, in the Imperial Crown style: long tan wings
 * either side of a central block crowned by a tiled Japanese roof. */
function kyotoMuseum(b: CityMeshBuilder, random: Random): void {
  const tan = '#c9b48e', tile = '#4a4e52';
  const real = isRealPicture();
  for (const s of [-1, 1] as const) {
    const x0 = s < 0 ? -55 : 12, x1 = s < 0 ? -12 : 55;
    block(b, 'floodlit', tan, x0, x1, -.3, 14, 4, 70);
    panes(b, random, x0 + 2, x1 - 2, 3, 12, 4, 9, 2, 1.6, 3, WINDOW_KIND.dark, '#2e3036');
    if (real) {
      museumWing(b, s, false);
      museumWing(b, s, true);
      const mid = (x0 + x1) / 2;
      // Continuous long slopes and a ridge cap along the depth of the hall.
      skirt(b, tile, mid, 37, 22.5, 34, .26, 12, 14, 17.5);
      block(b, 'roof', '#564753', mid - 22.5, mid + 22.5, 13.75, 14.03, 3, 71, 'bt');
      block(b, 'roof', '#353348', mid - .34, mid + .34, 17.43, 17.81, 24.9, 49.1);
    } else hipRoof(b, tile, x0 - 1, x1 + 1, 3, 71, 14, 17.5);
  }
  block(b, 'floodlit', tan, -12, 12, -.3, 20, 0, 34);
  lobbyPane(b, random() * .3, '#3a3430', -4, 4, .3, 8, -.03);
  if (real) {
    skirt(b, tile, 0, 17, 15.5, 20, .31, 4.5, 20, 30);
    block(b, 'roof', '#564753', -15.5, 15.5, 19.6, 20.05, -3, 37, 'bt');
    block(b, 'roof', '#353348', -.42, .42, 29.83, 30.44, 12, 22);
  } else hipRoof(b, tile, -15.5, 15.5, -3, 37, 20, 30);
}
/** Heian Jingū's Ōtenmon (1895): a vermilion two-storey gate under green-glazed tiles. */
function otenmon(b: CityMeshBuilder, random: Random): void {
  const z = 6, vermilion = '#c8402e', white = '#f0ebe0', green = '#4f8a6a';
  block(b, 'stone', '#9a958a', -16, 16, -.3, 1, z - 6, z + 6);
  for (let i = 0; i < 6; i++) for (const zz of [z - 3.6, z + 3.6]) { const x = -12.5 + i * 5; block(b, 'floodlit', vermilion, x - .45, x + .45, 1, 8, zz - .45, zz + .45); }
  skirt(b, green, 0, z, 15.5, 6.6, 13, 4.2, 7.8, 9.6);
  block(b, 'floodlit', vermilion, -11.5, 11.5, 9.6, 13.4, z - 3.4, z + 3.4);
  b.window = [random() * .3, WINDOW_KIND.home]; b.colour.set(white); b.front('wall', -10, 10, 10.2, 12.8, z - 3.43);
  hipRoof(b, green, -15, 15, z - 6.4, z + 6.4, 13.2, 18);
}
/** Kasuga Taisha's first torii (一之鳥居, 1634) where Sanjō-dōri enters Nara Park: vermilion,
 * 6.75 m high, with the straight kasagi of the Kasuga style. */
function kasugaTorii(b: CityMeshBuilder): void {
  const z = 1.5, vermilion = '#c8402e';
  for (const x of [-3, 3]) { b.colour.set(vermilion); b.cylinder('floodlit', x, -.3, z, .32, 6.05, 12); }
  block(b, 'floodlit', vermilion, -3.9, 3.9, 4.6, 5.1, z - .22, z + .22);
  block(b, 'floodlit', vermilion, -.25, .25, 5.1, 5.75, z - .2, z + .2);
  block(b, 'floodlit', vermilion, -4.6, 4.6, 5.75, 6.3, z - .4, z + .4);
  block(b, 'roof', '#2a2626', -4.8, 4.8, 6.3, 6.75, z - .5, z + .5);
}
/** Nara Dreamland's castle (1961), after Disneyland's Sleeping Beauty Castle: pale walls and towers
 * under blue spires with gilded tips. The park's lamps around it light up at night. */
function dreamlandCastle(b: CityMeshBuilder, random: Random): void {
  const z = 24, wall = '#ede0e4', spire = '#4c6aa8', gold = '#d6a646';
  block(b, 'floodlit', wall, -16, 16, -.3, 10, z - 8, z + 8);
  block(b, 'floodlit', wall, -6, 6, 10, 17, z - 5, z + 5);
  const towers: readonly (readonly [number, number, number, number])[] = [[-14, z - 6, 2.6, 14], [14, z - 6, 2.6, 14], [-7, z + 5, 2.2, 18], [7, z + 5, 2.2, 18], [0, z, 3, 21]];
  for (const [x, tz, r, h] of towers) {
    revolve(b, 'floodlit', wall, [[r, 0], [r, h]], 8, x, tz);
    revolve(b, 'roof', spire, [[r + .6, h], [.2, h + r * 2.6]], 8, x, tz);
    b.colour.set(gold); b.box('metal', x - .15, x + .15, h + r * 2.6, h + r * 2.6 + 1.2, tz - .15, tz + .15, 'b');
  }
  // The park's lamps along Main Street and the paths.
  for (let i = 0; i < 40; i++) {
    const a = random() * Math.PI * 2, d = 30 + random() * 110, x = Math.cos(a) * d, lz = z + Math.sin(a) * d * .7;
    b.colour.setRGB(2.6, 1.9, 1.1); b.box('lamp', x - .9, x + .9, 4, 5.8, lz - .9, lz + .9);
  }
}
/** The broadcast towers on Ikoma's summit, which carried Osaka's television to the whole Kinki
 * region: red-and-white lattice masts with red aviation lights. The exact 1986 set is unconfirmed. */
function ikomaTowers(b: CityMeshBuilder): void {
  const sites: readonly (readonly [number, number, number])[] = [[-260, 40, 110], [-120, -60, 130], [0, 30, 120], [140, -40, 100], [270, 60, 90]];
  for (const [x, z, h] of sites) {
    for (let k = 0; k < 7; k++) {
      const y0 = k * h / 7, y1 = (k + 1) * h / 7, w = 6 * (1 - k / 8);
      block(b, 'floodlit', k % 2 ? '#e8e4dc' : '#c8402e', x - w / 2, x + w / 2, y0, y1, z - w / 2, z + w / 2);
    }
    b.colour.setRGB(4, .3, .2);
    for (const y of [h, h * .62]) b.box('lamp', x - 1.4, x + 1.4, y, y + 2.4, z - 1.4, z + 1.4);
  }
}

/** The mountain stations at street level. Ticket counters in the centre, a row of small
 * concession stands facing the road. The shop material puts shelves and customers behind the
 * windows, with a projecting transom and an illuminated timetable rail framing each bay. */
function stationArcade(b: CityMeshBuilder, yumoto: boolean): void {
  const trades = yumoto
    ? ['wagashi', 'souvenirs', 'tea', 'travel', 'reception', 'lounge', 'soba', 'sweets', 'bakery']
    : ['buns', 'tea', 'travel', 'reception', 'lounge', 'souvenirs', 'soba'];
  const n = trades.length, pitch = yumoto ? 5.5 : 4.9;
  const z = yumoto ? 1.87 : 5.87, edge = yumoto ? -1.4 : 3.52;
  const trim = yumoto ? '#25395a' : '#305049', rail = '#512d21';
  const half = n * pitch / 2;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * pitch, x0 = x - pitch / 2 + .16, x1 = x + pitch / 2 - .16;
    // Nikko's central doors project in front of this wall.
    const front = !yumoto && Math.abs(x) < 5 ? 3.86 : z;
    b.print = shopTilePrint(shopTileIndex(trades[i]!));
    b.colour.setRGB(.03 + .012 * i, 1.33, 0);
    b.front('shop', x0, x1, .16, 2.92, front);
    b.colour.setRGB(.94, .4, .11);
    b.paperLight(PAPER_LIGHT.fanlight, () => b.front('lamp', x0, x1, 2.91, 3.55, front - .015));
    for (let j = 1; j < 6; j++) {
      const a = x0 + (x1 - x0) * j / 6;
      block(b, 'metal', rail, a - .042, a + .042, 2.89, 3.65, front - .095, front, 'bkt');
    }
    for (const y of [.07, 2.85, 3.52]) block(b, 'metal', trim, x0 - .05, x1 + .05, y, y + .14, front - .14, front, 'bk');
    for (const a of [x0, x1]) block(b, 'metal', rail, a - .105, a + .105, .1, 3.69, front - .12, front + .04, 'bkt');
    // The standing timber posts, footings, and lamps at the outer edge of the platform roof.
    const post = x - pitch / 2;
    block(b, 'metal', trim, post - .11, post + .11, 0, 3.83, edge, edge + .23, 'bt');
    block(b, 'stone', '#9b867c', post - .26, post + .26, -.12, .43, edge - .14, edge + .38);
    block(b, 'metal', rail, post - .43, post + .43, 3.41, 3.68, edge - .05, edge + .32);
    paperLamp(b, x + (i % 2 ? 1.42 : -1.46), 3.67, edge + .18, i % 3 !== 1);
    stationKiosk(b, i, x, pitch, edge, trades[i]!, yumoto);
    if (i % 2 === 0) {
      const word = verticalIndex((yumoto ? ['箱根', 'みやげ', '温泉', 'そば', '喫茶'] : ['日光', '茶屋', 'みやげ', 'そば'])[i / 2]!);
      const [lo, hi] = verticalWordSlice(word, 22);
      const out = edge - 1.22, high = yumoto ? 4.69 : 3.62, low = yumoto ? 2.37 : 1.82;
      block(b, 'metal', trim, post - .075, post + .075, low, high, out - .07, edge + .02, '');
      b.print = printSlice(signPrint('vertical', word), lo, hi);
      b.colour.set('#ffffff');
      for (const side of [-1, 1] as const) b.side('sign', post + side * .085, out, edge - .08, low + .09, high - .09, side);
      b.colour.setRGB(.95, .39, .105);
      b.front('lamp', post - .038, post + .038, low + .05, high - .05, out - .085);
    }
  }
  block(b, 'metal', trim, half - .11, half + .11, 0, 3.84, edge, edge + .23);
  block(b, 'metal', trim, -half - .24, half + .24, 3.63, 3.92, edge - .16, z + .08, 'k');
  b.colour.setRGB(.66, .25, .065);
  b.front('lamp', -half, half, 3.69, 3.77, edge - .18);
  // Seen at a slant from the grid, the station end is the first occupied room.
  const end = yumoto ? 26.06 : 18.06;
  for (const side of [-1, 1] as const) {
    const a = end * side;
    for (let i = 0; i < 2; i++) {
      const z0 = z + .6 + i * 4.95;
      b.colour.setRGB(.06, 1.3, 0);
      b.print = shopTilePrint(shopTileIndex(i ? 'lounge' : 'kissaten'));
      b.side('shop', a, z0, z0 + 4.58, .32, 3.37, side);
      for (const v of [z0, z0 + 2.29, z0 + 4.58])
        block(b, 'metal', trim, a - .12, a + .12, .25, 3.46, v - .082, v + .082, 'bt');
    }
    block(b, 'metal', trim, a - .36, a + .36, 3.44, 3.7, z + .12, z + 10.36);
    // Returns are the first facade seen from each starting grid. Carry the gallery
    // around the corner and give the long hall a lit cobalt side frieze.
    const face = a + side * (yumoto ? .29 : .02);
    const y0 = yumoto ? 4.35 : 4.43, y1 = yumoto ? 5.16 : 6.78;
    for (let i = 0; i < 4; i++) {
      const from = z + .47 + i * 2.71;
      b.colour.setRGB(.87, .406, .135);
      b.paperLight(yumoto ? PAPER_LIGHT.fanlight : PAPER_LIGHT.shoji,
        () => b.side('lamp', face, from, from + 2.07, y0, y1, side));
      for (const k of [0, .5, 1]) {
        const v = from + k * 2.07;
        block(b, 'metal', trim, face - .097, face + .097, y0 - .11, y1 + .12, v - .068, v + .068, 'bt');
      }
      for (const h of [y0 - .12, y1]) block(b, 'metal', trim, face - .135, face + .135, h, h + .13, from - .16, from + 2.23);
    }
    for (const v of [z + .24, z + 5.33, z + 10.31]) {
      block(b, 'metal', rail, a - .14, a + .14, .19, 3.46, v - .12, v + .12, 'bt');
      block(b, 'metal', rail, a - .47, a + .47, 3.31, 3.45, v - .09, v + .09, 't');
      paperLamp(b, a + side * .48, 3.39, v, v < z + 4);
    }
  }
  // Projecting outer beams, scalloped tile ends and warm ceiling lights over the platform.
  eave(b, half * 2 + .36, yumoto ? 4.08 : 3.92, edge - .48, true, edge + .72);
  for (let i = 0; i < n; i++) {
    const a = i * pitch - half;
    block(b, 'metal', rail, a - .28, a + .28, 3.28, 3.44, edge - .105, edge + .45, 'kt');
    b.colour.setRGB(.68, .266, .053);
    b.front('lamp', a - .21, a + .21, 3.31, 3.39, edge - .12);
    b.soffit(a + .56, a + pitch - .56, edge + .32, edge + .52, 3.615);
    if (yumoto) {
      // Blue-and-white concrete fascia of the 1974 hall, with an illuminated slatted frieze.
      b.colour.setRGB(.56 + .06 * (i % 3), .204, .048);
      b.paperLight(PAPER_LIGHT.fanlight, () => b.front('lamp', a + .14, a + pitch - .14, 4.6, 5.21, 1.65));
      for (const h of [4.53, 5.18]) block(b, 'metal', trim, a, a + pitch, h, h + .095, 1.53, 1.72, 'bk');
    }
  }
  if (!yumoto) {
    for (const x of [-5.57, -3.15, 3.15, 5.57]) {
      block(b, 'metal', trim, x - .097, x + .097, .12, 3.42, -.86, -.64, 'bt');
      block(b, 'stone', '#887c6c', x - .18, x + .18, -.06, .52, -.91, -.61, 'b');
      block(b, 'metal', trim, x - .42, x + .42, 3.15, 3.39, -.97, -.54, 't');
      paperLamp(b, x - .56 * Math.sign(x), 3.36, -.74, Math.abs(x) < 5);
    }
    eave(b, 12.2, 3.76, -1.46, true);
    return;
  }
  // The hillside platform windows above the hall, seen by the whole starting field.
  for (let x = -27; x <= 27; x += 6) {
    b.colour.setRGB(.76, .355, .116); b.paperLight(PAPER_LIGHT.shoji, () => b.front('lamp', x - 2.28, x + 2.28, 6.04, 8.18, 8.91));
    for (let j = -3; j <= 3; j++) {
      const a = x + j * .76;
      block(b, 'metal', trim, a - .057, a + .057, 5.96, 8.29, 8.78, 8.92, 'bkt');
    }
    for (const y of [5.95, 7.51, 8.17]) block(b, 'metal', trim, x - 2.34, x + 2.34, y, y + .11, 8.71, 8.92, 'bk');
  }
  block(b, 'metal', '#2f3347', -30, 30, 8.3, 8.53, 7.44, 9.05, 'k');
  b.colour.setRGB(.55, .24, .058); b.front('lamp', -30, 30, 8.36, 8.42, 7.43);
}

/** Hakone-Yumoto Station as it stood from 1974 to 2009: a long single-storey concrete building in blue and white,
 * its concourse glazed to the road, the Tozan Railway's platform roof behind and above it. */
function yumotoStation(b: CityMeshBuilder, random: Random): void {
  const white = '#e9e6dc', blue = '#3f6f9e';
  block(b, 'floodlit', white, -26, 26, -.3, 5.2, 2, 14);
  block(b, 'wall', blue, -26.3, 26.3, 4.1, 5.5, 1.7, 14.3);
  // The glazed concourse and ticket hall, lit through the night.
  for (let i = 0; i < 9; i++) {
    const x = -22 + i * 5.5;
    b.window = [.55 + random() * .45, WINDOW_KIND.hall]; b.colour.set('#4a4a44'); b.front('glass', x - 2.3, x + 2.3, .5, 3.7, 1.97);
  }
  // A flat canopy over the pavement on thin posts, lit from beneath.
  block(b, 'metal', '#c9c6bd', -24, 24, 3.9, 4.15, -1.4, 2, 'k');
  b.colour.set('#ffe2b6'); b.soffit(-23.4, 23.4, -1.2, 1.8, 3.89);
  b.colour.set('#8d8a84'); for (let x = -22; x <= 22; x += 11) b.box('metal', x - .09, x + .09, -.3, 3.9, -1.2, -1.02, 'b');
  // The platforms stand a storey up the hillside, under their own long roof.
  block(b, 'wall', '#b9b5aa', -30, 30, 5.2, 8.6, 9, 18);
  b.colour.set('#56605e'); b.gableRoof('roof', -31, 31, 8, 19, 8.6, 1.6);
  for (let x = -27; x <= 27; x += 6) { b.window = [.4 + random() * .5, WINDOW_KIND.hall]; b.colour.set('#4a4a44'); b.front('glass', x - 2.2, x + 2.2, 6.1, 8.1, 8.97); }
  if (isRealPicture()) stationArcade(b, true);
}

/** Shinkō Pier's No. 2 red-brick warehouse (1911), a bonded warehouse until 1989: 149 m of soot-dark brick, three
 * storeys of iron-shuttered doors along a loading veranda, stair towers, a slate roof with lightning rods. */
function redBrick(b: CityMeshBuilder, random: Random): void {
  const brick = '#7a4034', stone = '#b9ad98', slate = '#3a3e42', iron = '#2e3a36';
  b.pattern = WALL_PATTERN.brick;
  block(b, 'wall', brick, -74, 74, -.3, 15.5, 0, 22.6);
  // Stair and hoist towers break the long front.
  for (const x of [-49.5, 0, 49.5]) block(b, 'wall', brick, x - 4.2, x + 4.2, -.3, 18.4, -1.6, 4);
  b.pattern = WALL_PATTERN.plain;
  for (const y of [.9, 5.6, 10.6, 15.5]) block(b, 'stone', stone, -74.2, 74.2, y - .28, y, -.2, 22.8);
  // Iron doors on each floor, a few standing open onto lit floors.
  for (let floor = 0; floor < 3; floor++) for (let x = -70; x <= 70; x += 5) {
    if ([-49.5, 0, 49.5].some(tower => Math.abs(x - tower) < 5.5)) continue;
    const y0 = 1.2 + floor * 4.9;
    if (random() < .12) { b.window = [.6 + random() * .4, WINDOW_KIND.hall]; b.colour.set('#4a4038'); b.front('glass', x - 1, x + 1, y0, y0 + 2.9, -.04); }
    else { b.colour.set(iron); b.front('metal', x - 1, x + 1, y0, y0 + 2.9, -.04); }
  }
  // The loading veranda's iron roof along the first floor.
  block(b, 'metal', '#4a4e50', -74, 74, 5.2, 5.4, -3, 0, 'k');
  b.colour.set('#3a3e42'); for (let x = -72; x <= 72; x += 8) b.box('metal', x - .08, x + .08, -.3, 5.2, -2.9, -2.74, 'b');
  b.colour.set(slate); b.gableRoof('roof', -74.5, 74.5, -.4, 23, 15.5, 5.2);
  b.colour.set(brick); b.gableEnds('wall', -74, 74, 0, 22.6, 15.5, 5.2);
  b.colour.set('#3a3a3e'); for (let x = -66; x <= 66; x += 22) b.box('metal', x - .06, x + .06, 20.7, 23.6, 11.2, 11.32, 'b');
  // Bulkhead lamps over the tower doors.
  b.colour.setRGB(2.2, 1.5, .8); for (const x of [-49.5, 0, 49.5]) b.box('lamp', x - .25, x + .25, 4.3, 4.7, -1.75, -1.6);
}

/** The west end of No. 2 in the 1982 photograph: paired windows in brick bays and two hooded iron doors below. */
function redBrickWestEnd(b: CityMeshBuilder): void {
  b.pattern = WALL_PATTERN.brick;
  for (let k = 0; k <= 4; k++) {
    const z = .18 + k * 5.55, cornice = 15.5 + (2 - Math.abs(2 - k)) * 2.1;
    block(b, 'wall', '#905141', 74, 74.37, -.15, cornice, z - .2, z + .2);
    block(b, 'stone', '#9b8373', 74, 74.43, cornice, cornice + .14, z - .29, z + .29);
  }
  b.pattern = WALL_PATTERN.plain;
  for (let bay = 0; bay < 4; bay++) {
    const z = 2.95 + bay * 5.55;
    for (let row = 0; row < 3; row++) {
      const sill = 1.25 + row * 4.8;
      if (row === 0 && (bay === 1 || bay === 2)) {
        b.colour.set('#4c4540'); b.side('metal', 74.23, z - 1.65, z + 1.65, .15, 3.65, 1);
        b.colour.set('#363631'); b.side('metal', 74.25, z - .04, z + .04, .15, 3.65, 1);
        block(b, 'metal', '#8a8580', 74.02, 74.88, 3.7, 3.85, z - 1.87, z + 1.87, 'b');
      } else {
        for (const centre of [z - .8, z + .8]) {
          b.colour.set('#49372e'); b.side('wall', 74.23, centre - .59, centre + .59, sill, sill + 2.04, 1);
          b.colour.set('#33332e'); b.side('metal', 74.25, centre - .46, centre + .46, sill + .07, sill + 1.81, 1);
          b.colour.set('#856957'); b.side('stone', 74.25, centre - .61, centre + .61, sill - .06, sill + .02, 1);
        }
      }
    }
  }
}

/** The Yokohama Port Symbol Tower on Honmoku's D pier, completed 18 July 1986: a white signal station 48 m high,
 * whose lit boards show ships the letter for the fairway's state. */
function symbolTower(b: CityMeshBuilder): void {
  const white = '#ecebe6', x = 0, z = 14;
  b.colour.set('#a39e92'); b.cylinder('stone', x, -.3, z, 13, .9, 20);
  revolve(b, 'floodlit', white, [[4.4, .6], [3.4, 8], [2.9, 34]], 16, x, z);
  // The observation deck and the signal room above it.
  revolve(b, 'floodlit', white, [[2.9, 34], [6.2, 36.2], [6.2, 39.4], [3.6, 40.2]], 16, x, z);
  b.colour.setRGB(1.7, 1.5, 1.2); b.cylinder('lamp', x, 37, z, 6.26, 1.5, 16, false);
  revolve(b, 'floodlit', white, [[3.6, 40.2], [3.6, 45.4], [1.2, 46.6]], 8, x, z, Math.PI / 8);
  // The signal boards, one to each quarter: white letters in lamps.
  b.colour.setRGB(2.6, 2.3, 1.7);
  b.front('lamp', x - 1.5, x + 1.5, 41.4, 44.6, z - 3.5); b.front('lamp', x - 1.5, x + 1.5, 41.4, 44.6, z + 3.5, 1);
  b.side('lamp', x - 3.5, z - 1.5, z + 1.5, 41.4, 44.6, -1); b.side('lamp', x + 3.5, z - 1.5, z + 1.5, 41.4, 44.6, 1);
  b.colour.set('#3a3a3e'); b.cylinder('metal', x, 46.6, z, .12, 3.6, 6);
  b.colour.setRGB(3, .5, .4); b.cylinder('lamp', x, 50.2, z, .3, .5, 8);
}

/** Tōbu Nikkō Station's 1979 building: a mountain lodge under one great triangular roof, its gable glazed to the forecourt. */
function tobuNikkoStation(b: CityMeshBuilder, random: Random): void {
  const plaster = '#e8e2d2', timber = '#5e3d2a', roof = '#7a3e30';
  block(b, 'floodlit', plaster, -20, 20, -.3, 4.4, 6, 20);
  panes(b, random, -19, 19, .8, 3.8, 6, 10, 1, 2.6, 2.6, WINDOW_KIND.hall, '#4a4038');
  // The gable front: timber boards and a tall lit window under the ridge.
  b.colour.set(timber); b.face('wall', [[-13, 4.4, 5.6], [13, 4.4, 5.6], [0, 15, 5.6]], [0, 0, -1]);
  b.window = [.7 + random() * .3, WINDOW_KIND.hall]; b.colour.set('#4a4038');
  b.face('glass', [[-5, 4.9, 5.55], [5, 4.9, 5.55], [0, 9.4, 5.55]], [0, 0, -1]);
  // The roof's two great slopes run down nearly to the ground either side of the gable.
  b.colour.set(roof);
  b.face('roof', [[-15, 3, 5], [0, 15.4, 5], [0, 15.4, 21], [-15, 3, 21]], [-.75, .66, 0]);
  b.face('roof', [[15, 3, 5], [0, 15.4, 5], [0, 15.4, 21], [15, 3, 21]], [.75, .66, 0]);
  b.colour.set(timber); b.face('wall', [[-13, 4.4, 20.4], [13, 4.4, 20.4], [0, 15, 20.4]], [0, 0, 1]);
  block(b, 'metal', '#3a4a44', -9, 9, 3.5, 3.8, 1, 6, 'k');
  b.colour.set('#ffe2b6'); b.soffit(-8.4, 8.4, 1.2, 5.8, 3.49);
}

/** Nikkō City Hall, the former Daimyō Hotel (finished about 1919; the city's hall 1954–2006): a castle-like wooden
 * hall with white walls and great gables, above an 8 m stone wall on the south side of the street. */
function nikkoCityHall(b: CityMeshBuilder, random: Random): void {
  const stone = '#8a857a', white = '#ece8de', timber = '#4a3a30', roof = '#4a4e52';
  block(b, 'stone', stone, -34, 34, -.3, 8, 0, 6);
  block(b, 'ground', '#56653f', -34, 34, 7.9, 8, 6, 44, 'k');
  block(b, 'floodlit', white, -22, 22, 8, 15.5, 14, 30);
  b.colour.set(timber); for (let x = -22; x <= 22; x += 4.4) b.box('wall', x - .14, x + .14, 8, 15.5, 13.9, 14, 'bk');
  b.box('wall', -22, 22, 11.6, 11.95, 13.88, 14, 'bk');
  panes(b, random, -21, 21, 8.8, 15, 14, 10, 2, 1.5, 2, WINDOW_KIND.home, '#4a3a2a');
  hipRoof(b, roof, -24, 24, 12.4, 31.6, 15.5, 20.5);
  // The great gabled front (千鳥破風) over the entrance, and the smaller end gables.
  block(b, 'floodlit', white, -7, 7, 8, 17.5, 11, 16);
  b.colour.set(roof); b.face('roof', [[-8.6, 16.8, 10], [0, 23, 10], [0, 23, 22], [-8.6, 16.8, 22]], [-.6, .8, 0]);
  b.face('roof', [[8.6, 16.8, 10], [0, 23, 10], [0, 23, 22], [8.6, 16.8, 22]], [.6, .8, 0]);
  b.colour.set(white); b.face('floodlit', [[-7, 17.5, 10.9], [7, 17.5, 10.9], [0, 22.4, 10.9]], [0, 0, -1]);
  for (const x of [-17, 17]) {
    b.colour.set(roof); b.face('roof', [[x - 4.4, 19, 12.2], [x, 22, 12.2], [x, 22, 20], [x - 4.4, 19, 20]], [-.6, .8, 0]);
    b.face('roof', [[x + 4.4, 19, 12.2], [x, 22, 12.2], [x, 22, 20], [x + 4.4, 19, 20]], [.6, .8, 0]);
    b.colour.set(white); b.face('floodlit', [[x - 3.6, 19.4, 12.1], [x + 3.6, 19.4, 12.1], [x, 21.6, 12.1]], [0, 0, -1]);
  }
  b.colour.set('#ffd9a0'); b.box('lamp', -.3, .3, 11.4, 11.9, 10.4, 10.9);
}

/** Hotel Grand Palace (February 1972), north of the Kudanshita crossing: a pale 24-floor slab over a low podium. */
function grandPalace(b: CityMeshBuilder, random: Random): void {
  const tile = '#d9d2c2';
  block(b, 'wall', '#bdb5a4', -24, 24, -.5, 9, 0, 34);
  panes(b, random, -22, 22, 1, 8, 0, 9, 2, 3, 2.6, WINDOW_KIND.lobby);
  block(b, 'wall', tile, -19, 19, 9, 84, 8, 26);
  panes(b, random, -18, 18, 10, 83, 8, 14, 23, 1.5, 1.9, WINDOW_KIND.home);
  sidePanes(b, random, -19, -1, 9, 25, 10, 83, 5, 23, 1.5, 1.9);
  sidePanes(b, random, 19, 1, 9, 25, 10, 83, 5, 23, 1.5, 1.9);
  block(b, 'wall', '#c8c0ae', -12, 12, 84, 88, 11, 23);
  b.colour.setRGB(3.5, .3, .2); for (const x of [-18, 18]) b.box('lamp', x - .4, x + .4, 84, 84.8, 8.5, 9.3);
}

/** The Kudanzaka stone lighthouse (高燈籠, 1871; moved in 1930 to the palace side of Yasukuni-dōri, opposite the
 * shrine): a battered stone base, a Western lantern room and a weathervane, 16.8 m in all. */
function kudanLighthouse(b: CityMeshBuilder): void {
  const z = 4;
  revolve(b, 'stone', '#8a857a', [[3.6, -.3], [3.3, 1.2], [2.3, 9.4], [2.7, 9.9]], 4, 0, z, Math.PI / 4);
  revolve(b, 'wall', '#3c3a38', [[2.2, 9.9], [2.2, 10.3]], 8, 0, z);
  b.colour.setRGB(2.4, 1.9, 1.2); b.cylinder('lamp', 0, 10.3, z, 1.25, 2.1, 8, false);
  revolve(b, 'metal', '#4c6a5c', [[2.1, 12.4], [1.5, 13.3], [.5, 14.3], [.1, 14.9]], 8, 0, z);
  b.colour.set('#3a3a3e'); b.cylinder('metal', 0, 14.9, z, .06, 1.7, 6);
  b.box('metal', -.7, .7, 16.1, 16.2, z - .03, z + .03, ''); b.box('metal', -.03, .03, 16.1, 16.2, z - .7, z + .7, '');
}

/** The British Embassy at Ichibanchō (main building 1929): a long brick wall with stone copings and iron gates, a
 * row of cherries behind it, and the cream Georgian chancery under its hipped roofs across the forecourt. */
function britishEmbassy(b: CityMeshBuilder, random: Random): void {
  const brick = '#7c4a3c', stone = '#cfc6b2', cream = '#ded5c0', slate = '#4a4e52';
  b.pattern = WALL_PATTERN.brick;
  for (const [x0, x1] of [[-90, -6], [6, 90]] as const) block(b, 'wall', brick, x0, x1, -.3, 2.6, 0, .6);
  b.pattern = WALL_PATTERN.plain;
  for (const [x0, x1] of [[-90, -6], [6, 90]] as const) block(b, 'stone', stone, x0 - .1, x1 + .1, 2.6, 2.9, -.1, .7);
  for (const x of [-6.6, 6]) { block(b, 'stone', stone, x, x + .9, -.3, 4.1, -.2, .8); b.colour.setRGB(2.2, 1.8, 1.2); b.box('lamp', x + .15, x + .75, 4.1, 4.7, .05, .65); }
  // Two leaves of the wrought-iron gate, hung from the stone piers.
  b.tint('#282c2c');
  for (const [left, right] of [[-5.72, -.04], [.04, 6.02]]) {
    for (const y of [.42, .92, 2.76, 3.02]) b.box('metal', left, right, y, y + .09, .22, .38, '');
    for (let i = 0; i <= 21; i++) {
      const x = left + .05 + i * (right - left - .1) / 21;
      const half = i === 0 || i === 21 ? .055 : .026;
      b.box('metal', x - half, x + half, .4, 3.24, .3 - half, .3 + half);
    }
  }
  b.colour.set('#4f6a3e'); b.flat('ground', -88, 88, .8, 54, -.04);
  block(b, 'wall', cream, -34, 34, -.3, 11, 30, 50);
  panes(b, random, -32, 32, 1.2, 10.2, 30, 13, 2, 1.5, 2.6, WINDOW_KIND.home, '#3a3a40');
  hipRoof(b, slate, -35.5, 35.5, 28.6, 51.4, 11, 15.5);
  block(b, 'wall', cream, -8, 8, -.3, 12.6, 26, 32);
  block(b, 'stone', stone, -6.24, 6.24, -.1, .27, 24.21, 26.2);
  block(b, 'wall', '#3c3730', -1.27, 1.27, .27, 3.63, 25.76, 26.1);
  for (const x of [-.61, .61]) {
    b.window = [.31, WINDOW_KIND.lobby];
    b.tint('#574c3a').front('glass', x - .47, x + .47, 1.28, 3.26, 25.73);
  }
  for (const x of [-5.4, -1.8, 1.8, 5.4]) block(b, 'stone', stone, x - .5, x + .5, -.3, 9.4, 24.6, 25.6);
  block(b, 'stone', stone, -7, 7, 9.4, 10.6, 24.4, 26.2);
  for (const x of [-27, 27]) for (const z of [40]) block(b, 'wall', '#8a6e60', x - .9, x + .9, 14, 18.4, z - .9, z + .9);
}

/** The Supreme Court (1974) at Hayabusachō: windowless masses of pale granite stepping up behind one another, with
 * deep slots of glass between them. */
function supremeCourt(b: CityMeshBuilder, random: Random): void {
  const granite = '#cdc7b9', deep = '#bab4a6';
  block(b, 'stone', deep, -52, 52, -.3, 2.4, 0, 6);
  for (const [x0, x1, top, z0, z1] of [[-50, -22, 17, 8, 44], [-18, 4, 24, 12, 46], [8, 30, 30, 18, 48], [34, 50, 20, 10, 42]] as const) {
    block(b, 'stone', granite, x0, x1, -.3, top, z0, z1);
    b.window = [random() * .5, WINDOW_KIND.office]; b.colour.set('#2e3440'); b.front('glass', x0 + 2, x0 + 3.4, 3, top - 2.5, z0 - .03);
  }
  // The slots between the masses, glazed their whole height.
  for (const [x0, x1, top, z] of [[-22, -18, 15, 14], [4, 8, 22, 20], [30, 34, 18, 16]] as const) {
    block(b, 'wall', '#2a2e36', x0, x1, -.3, top, z, z + 20);
    b.window = [.3 + random() * .5, WINDOW_KIND.office]; b.colour.set('#3a4250'); b.front('glass', x0 + .3, x1 - .3, 1, top - .6, z - .03);
  }
}

/** The Diet front garden's clock tower (July 1960): three slender concrete fins about one axis, 31.5 m high, for the
 * three powers of the constitution, a clock high on each. */
function clockTower(b: CityMeshBuilder): void {
  const concrete = '#d6d2c8', z = 8;
  b.colour.set('#8e8a80'); b.cylinder('stone', 0, -.3, z, 7, .5, 18);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + Math.PI / 2, c = Math.cos(a), s = Math.sin(a), nx = -s, nz = c;
    const p = (r: number, y: number, t: number): Vec3 => [c * r + nx * t, y, z + s * r + nz * t];
    b.colour.set(concrete);
    quad(b, 'wall', [p(.3, .2, .34), p(4.2, .2, .34), p(1.5, 31.5, .34), p(.3, 31.5, .34)], [nx, 0, nz]);
    quad(b, 'wall', [p(.3, .2, -.34), p(4.2, .2, -.34), p(1.5, 31.5, -.34), p(.3, 31.5, -.34)], [-nx, 0, -nz]);
    quad(b, 'wall', [p(4.2, .2, -.34), p(4.2, .2, .34), p(1.5, 31.5, .34), p(1.5, 31.5, -.34)], [c, .1, s]);
    b.colour.setRGB(2.3, 2.1, 1.7);
    quad(b, 'lamp', [p(.7, 24.6, .37), p(2, 24.6, .37), p(2, 25.9, .37), p(.7, 25.9, .37)], [nx, 0, nz]);
  }
}

/** The Kokusai Building and Imperial Theatre (September 1966) on Hibiya-dōri: nine floors at the 31 m line, red-brown
 * tile banded with black and silver, the theatre's canopy at the corner. */
function kokusai(b: CityMeshBuilder, random: Random): void {
  const tile = '#7a4a3a';
  block(b, 'wall', tile, -42, 42, -.5, 31, 0, 40);
  for (let floor = 1; floor < 9; floor++) {
    const y = floor * 3.4;
    b.colour.set('#b9bcc0'); b.box('metal', -42.1, 42.1, y - .12, y + .12, -.12, 0, 'bk');
    panes(b, random, -40, 40, y + .5, y + 2.7, 0, 28, 1, 2.3, 2);
  }
  block(b, 'wall', '#2a2c30', -42, 42, -.5, 3.4, -.1, 0, 'bk');
  b.window = [.5 + random() * .5, WINDOW_KIND.hall]; b.colour.set('#4a4038'); b.front('glass', 20, 40, .3, 3.1, -.14);
  block(b, 'metal', '#3a3a3e', 18, 42, 3.5, 3.9, -3.2, 0, 'k');
  b.colour.set('#ffe2b6'); b.soffit(19, 41, -3, -.2, 3.49);
  if (isRealPicture()) kokusaiShops(b);
  block(b, 'wall', '#6c4033', -30, 30, 31, 35, 8, 32);
}

/** Meiji Seimei Kan (1934) at Babasaki-mon: eight floors of pale granite, five of them behind a giant Corinthian colonnade. */
function meijiSeimei(b: CityMeshBuilder, random: Random): void {
  const granite = '#c9c1b0', column = '#d6cfbf';
  if (isRealPicture()) {
    insuranceOffice(b, random, 'meiji-seimei', lobbyPane);
    panes(b, random, -33, 33, 27.5, 30.4, 2.04, 16, 1, 1.5, 2);
    block(b, 'wall', granite, -35.6, 35.6, 31, 31.9, -.2, 40.2, '');
    return;
  }
  block(b, 'floodlit', granite, -35, 35, -.5, 31, 2.4, 40);
  block(b, 'stone', granite, -35.4, 35.4, -.5, 6.2, 0, 2.4, 'k');
  for (let i = 0; i < 5; i++) { const x = -28 + i * 14; lobbyPane(b, random() * .4, '#3a3a40', x - 2.2, x + 2.2, .6, 5.2, -.03); }
  panes(b, random, -33, 33, 7.4, 23.6, 2.4, 11, 5, 1.7, 2.4);
  for (let i = 0; i <= 11; i++) { const x = -33 + i * 6; b.colour.set(column); b.cylinder('floodlit', x, 6.2, 1.2, .95, 17.6, 12); block(b, 'stone', column, x - 1.2, x + 1.2, 23.8, 24.6, .1, 2.3, 'k'); }
  block(b, 'floodlit', column, -35.4, 35.4, 24.6, 27, 0, 2.4, 'k');
  panes(b, random, -33, 33, 27.5, 30.4, 2.4, 16, 1, 1.5, 2);
  block(b, 'stone', granite, -35.6, 35.6, 31, 31.9, -.2, 40.2);
}

/** Mitsui & Co.'s head office (October 1976) at Ōtemachi: a dark 24-floor tower, a hundred metres high and square. */
function mitsuiBussan(b: CityMeshBuilder, random: Random): void {
  const dark = '#4a4640';
  block(b, 'wall', '#6a655c', -34, 34, -.5, 7, 0, 46);
  panes(b, random, -32, 32, 1, 6.2, 0, 12, 1, 3.6, 4.6, WINDOW_KIND.lobby);
  if (isRealPicture()) {
    mitsuiEntrance(b);
    if (realCity.signage > 0) plazaDirectory(b);
  }
  block(b, 'wall', dark, -27, 27, 7, 100, 4, 44);
  for (let x = -26.6; x <= 26.7; x += 3.8) { b.colour.set('#39362f'); b.box('wall', x - .3, x + .3, 7, 100, 3.5, 4, 'bk'); }
  panes(b, random, -26.4, 26.4, 8, 99, 4, 14, 23, 2.3, 2.6);
  sidePanes(b, random, -27, -1, 5, 43, 8, 99, 10, 23, 2.3, 2.6);
  sidePanes(b, random, 27, 1, 5, 43, 8, 99, 10, 23, 2.3, 2.6);
  block(b, 'wall', '#39362f', -22, 22, 100, 104, 9, 39);
  b.colour.setRGB(3.5, .3, .2); for (const x of [-26, 26]) b.box('lamp', x - .5, x + .5, 100, 101, 4.5, 5.5);
}

/** The Yūsen Building (February 1978) on Hibiya-dōri: fifteen floors and 70 m of pale stone piers, one of the two
 * buildings that stood above Marunouchi's 31 m line in 1986. */
function yusen(b: CityMeshBuilder, random: Random): void {
  const stone = '#cbc4b4', pier = '#d8d2c3';
  block(b, 'wall', stone, -22, 22, -.5, 70, 2, 40);
  b.colour.set(pier); for (let x = -22; x <= 22.1; x += 4.4) b.box('wall', x - .55, x + .55, -.5, 70, 1.2, 2, 'bk');
  panes(b, random, -19.8, 19.8, 5.2, 69, 2, 10, 15, 2.4, 2.7);
  for (let i = 0; i < 5; i++) { const x = -17.6 + i * 8.8; lobbyPane(b, random() * .5, '#3a3a40', x - 3, x + 3, .4, 4.4, 1.97); }
  sidePanes(b, random, -22, -1, 3, 39, 5.2, 69, 9, 15, 2.4, 2.7);
  sidePanes(b, random, 22, 1, 3, 39, 5.2, 69, 9, 15, 2.4, 2.7);
  block(b, 'wall', '#bdb6a6', -16, 16, 70, 74, 8, 34);
  b.colour.setRGB(3.5, .3, .2); for (const x of [-21, 21]) b.box('lamp', x - .4, x + .4, 70, 70.8, 2.5, 3.3);
}

/** The Tarō-sugi at Shinkyō: a cedar some 550 years old and 43 m tall, leaning out over Route 120, which was never
 * widened past it (a 1973 court ruling barred its felling). */
function taroSugi(b: CityMeshBuilder): void {
  const z = 3, bark = '#4a3528', needle = '#1c3528';
  revolve(b, 'wall', bark, [[1.5, -.3], [1.15, 4], [.95, 20], [.5, 38]], 10, 0, z);
  // Tiers of drooping boughs, bare for the first third of the trunk.
  for (let i = 0; i < 9; i++) {
    const y = 14 + i * 3.1, reach = 6.2 - i * .52;
    revolve(b, 'wall', i % 2 ? needle : '#213d2e', [[reach, y], [reach * .55, y + 2.2], [.8, y + 4.6]], 9, (i % 3 - 1) * .35, z + (i % 2 ? .3 : -.3), i * .7);
  }
  revolve(b, 'wall', needle, [[1.6, 40], [.1, 43.4]], 8, 0, z);
  // The sacred rope round its foot.
  b.colour.set('#d8ceb4'); b.cylinder('wall', 0, 1.5, z, 1.42, .22, 10, false);
}

/** The Palace Hotel (October 1961) between the Wadakura moat and Ōtemon: ten floors at the 31 m line, clad in brown
 * Shigaraki tile, its long front of balconied bands facing the palace across Uchibori-dōri; rebuilt in 2012. */
function palaceHotel(b: CityMeshBuilder, random: Random): void {
  const tile = '#7e5f49', band = '#cfc5b3';
  block(b, 'wall', tile, -50, 50, -.5, 31, 2, 40);
  for (let floor = 1; floor < 10; floor++) {
    const y = 3.4 + (floor - 1) * 3.05;
    b.colour.set(band); b.box('wall', -50, 50, y - .2, y + .1, .6, 2, 'bk');
    panes(b, random, -48, 48, y + .35, y + 2.5, 2, 24, 1, 3.2, 1.9, WINDOW_KIND.home, '#3a3430');
  }
  // The lobby floor behind its glass, the porte-cochère and a penthouse on the roof.
  lobbyPane(b, .6 + random() * .4, '#4a4038', -30, 30, .3, 3, 1.97);
  block(b, 'metal', '#3a3a3e', -12, 12, 3.2, 3.6, -5, 2, 'k');
  b.colour.set('#ffe2b6'); b.soffit(-11.4, 11.4, -4.8, 1.8, 3.19);
  block(b, 'wall', '#6e5240', -14, 14, 31, 35, 12, 30);
  b.colour.setRGB(3.5, .3, .2); for (const x of [-49, 49]) b.box('lamp', x - .4, x + .4, 31, 31.8, 2.5, 3.3);
}

/**
 * A tall wooden ryokan of the Haya-kawa gorge, as Tōnosawa's stand on the road: storey on storey of dark timber,
 * every floor a railed veranda (縁側) behind shoji lit from within, under shallow eaves of tile or sheet metal, a
 * karahafu porch at the street door. Fukuzumirō (1887, three storeys) and Ichinoyu's
 * main building (Meiji, with 1917 and 1922 additions, four).
 */
function woodenRyokan(b: CityMeshBuilder, random: Random, storeys: number, width: number, roof: string, porch: boolean): void {
  const timber = '#3e2a20', rail = '#5a3c2a', paper = '#f0e2c4', h = 3.1, x = width / 2;
  block(b, 'stone', '#7f7a70', -x - .3, x + .3, -.4, .5, 0, 16);
  for (let floor = 0; floor < storeys; floor++) {
    const y = .5 + floor * h, inset = floor === 0 ? 0 : .6;
    block(b, 'wall', timber, -x + inset, x - inset, y, y + h, inset + .8, 15.4 - inset);
    // Shoji behind the veranda, lit warm, between posts every 1.8 m.
    for (let px = -x + inset + 1; px < x - inset - .8; px += 1.8) {
      b.window = [.55 + random() * .45, WINDOW_KIND.home]; b.colour.set(paper);
      b.front('glass', px + .08, px + 1.72, y + .5, y + h - .45, inset + .77);
      b.colour.set(timber); b.box('wall', px - .07, px + .07, y, y + h, inset + .1, inset + .2, 'b');
    }
    if (floor > 0) {
      // The veranda's floor and its rail.
      block(b, 'wall', rail, -x + inset, x - inset, y - .05, y + .12, inset - .2, inset + .8, 'k');
      b.colour.set(rail); b.box('wall', -x + inset, x - inset, y + .85, y + .97, inset - .2, inset - .1, '');
      for (let px = -x + inset; px <= x - inset; px += .45) b.box('wall', px - .025, px + .025, y + .12, y + .85, inset - .17, inset - .13, 'b');
    }
    // A shallow eave over every storey.
    b.colour.set(roof); b.face('roof', [[-x - .6, y + h - .05, inset - 1], [x + .6, y + h - .05, inset - 1], [x + .6, y + h + .5, inset + 1], [-x - .6, y + h + .5, inset + 1]], [0, .9, -.4]);
  }
  const top = .5 + storeys * h;
  hipRoof(b, roof, -x - .9, x + .9, -.4, 17, top, top + 2.6);
  if (porch) {
    for (const px of [-1.8, 1.8]) block(b, 'wall', timber, px - .15, px + .15, .5, 3.4, -1.6, -1.3);
    hipRoof(b, roof, -2.6, 2.6, -2.2, .9, 3.4, 4.6);
    b.colour.setRGB(2.2, 1.5, .8); b.box('lamp', -.25, .25, 2.7, 3.2, -1.5, -1.1);
  }
}

/** The Silk Center (1959) at the Ōsanbashi entrance, on the site of the old British trading house Jardine Matheson's
 * "No. 1": a long eight-storey block of pale tile and ribbon windows, shops and the silk museum at its foot. */
function silkCenter(b: CityMeshBuilder, random: Random): void {
  const tile = '#d4cdbd';
  block(b, 'wall', tile, -35, 35, -.5, 27, 2, 48);
  for (let floor = 1; floor < 8; floor++) {
    const y = 3.6 + (floor - 1) * 3.25;
    b.colour.set('#bdb5a4'); b.box('wall', -35, 35, y - .25, y + .1, 1.6, 2, 'bk');
    panes(b, random, -34, 34, y + .4, y + 2.6, 2, 26, 1, 2.3, 2);
  }
  b.window = [.5 + random() * .5, WINDOW_KIND.shop]; b.colour.set('#4a4038'); b.front('glass', -33, 33, .4, 3.2, 1.97);
  block(b, 'metal', '#3a3a3e', -35, 35, 3.2, 3.5, -1, 2, 'k');
  b.colour.set('#ffe2b6'); b.soffit(-34, 34, -.8, 1.8, 3.19);
  block(b, 'wall', '#c4bcab', -12, 12, 27, 30.5, 14, 34);
}

/** Ōsanbashi (大さん橋): the pier running 450 m out into the harbour, with the two-storey international passenger
 * terminal of October 1964 along it (rebuilt 1989-2002), lamp posts down its length and a liner's berth beside it. */
function osanbashi(b: CityMeshBuilder, random: Random): void {
  const deck = '#8e8a82', length = 440, half = 16;
  block(b, 'stone', deck, -half, half, -3.4, -.05, 0, length, '');
  b.colour.set('#6e6a63'); for (let z = 20; z < length; z += 24) b.box('wall', -half + 1, half - 1, -6, -3.4, z - .8, z + .8, 'b');
  // The terminal: a long, low two-storey hall with a band of lit windows on each floor.
  block(b, 'wall', '#cfcac0', -10, 10, -.05, 9.5, 60, 360);
  for (const side of [-1, 1] as const) for (const y of [1.2, 5.4]) for (let z = 66; z < 356; z += 6) {
    b.window = [random(), WINDOW_KIND.lobby]; b.colour.set('#3a4050');
    b.side('glass', side * 10.03, z, z + 4.6, y, y + 2.6, side);
  }
  b.colour.set('#9a958c'); b.flat('roof', -10.4, 10.4, 59.6, 360.4, 9.52);
  lobbyPane(b, .6, '#3a4050', -8, 8, 1, 8, 59.97);
  // Lamp posts and a rail along both edges.
  for (const side of [-1, 1]) {
    b.colour.set('#2e3032'); b.box('metal', side * (half - .3) - .04, side * (half - .3) + .04, .9, 1, 2, length, 'b');
    for (let z = 12; z < length; z += 36) {
      b.box('metal', side * (half - 1.2) - .08, side * (half - 1.2) + .08, 0, 6.4, z - .08, z + .08, 'b');
      b.colour.setRGB(2.6, 1.8, 1); b.box('lamp', side * (half - 1.2) - .3, side * (half - 1.2) + .3, 6.4, 6.9, z - .3, z + .3);
      b.beacon(side * (half - 1.2), 6.7, z, 2.6, 1.8, 1, 1.1); b.colour.set('#2e3032');
    }
  }
}

/** The Bund Hotel (1929-1999) on the Hori-kawa past Yamashita-bashi: a five-storey hotel of pale stucco with a
 * seven-storey annex of 1959, and on the roof the blue neon of its Shell Room, a dance hall of the 1950s-70s. */
function bundHotel(b: CityMeshBuilder, random: Random): void {
  const stucco = '#d8cfbc';
  block(b, 'wall', stucco, -20, 6, -.5, 17, 0, 22);
  panes(b, random, -18.6, 4.6, 3.6, 16, 0, 9, 4, 1.5, 2.2, WINDOW_KIND.home);
  lobbyPane(b, .5 + random() * .5, '#4a4038', -14, -2, .3, 3, -.03);
  block(b, 'stone', '#c2b8a3', -20.3, 6.3, 17, 17.8, -.3, 22.3);
  // The 1959 annex, taller and plainer.
  block(b, 'wall', '#cfcac0', 6, 22, -.5, 22, 2, 22);
  panes(b, random, 7, 21, 3.4, 21, 2, 5, 6, 1.6, 2.1, WINDOW_KIND.home);
  // The Shell Room's blue neon along the roof, a frame of tubes above the cornice.
  b.colour.setRGB(.5, 1.4, 3.6);
  b.box('lamp', -18, 4, 18.3, 18.55, -.15, .1); b.box('lamp', -18, 4, 20.6, 20.85, -.15, .1);
  for (const x of [-18, 4]) b.box('lamp', x - .12, x + .12, 18.3, 20.85, -.15, .1);
  b.colour.set('#1c2030'); b.box('wall', -17.6, 3.6, 18.55, 20.6, .1, .3, 'b');
  b.colour.setRGB(.6, 1.6, 4); for (let x = -16; x < 2; x += 1.6) b.box('lamp', x, x + .9, 19.2, 19.9, -.05, .1);
  b.beacon(-7, 19.6, 0, .5, 1.4, 3.6, 3);
}

/** The Tamozawa Imperial Villa's frontage on Route 120 (in 1986 a museum and inn, much in need of repair): a long
 * dressed-stone wall with a white-plastered, tile-capped wall on it, the roofed gate, and the villa's copper roofs,
 * green with age, among the trees behind. */
function tamozawaGate(b: CityMeshBuilder, random: Random): void {
  const stone = '#8a857a', plaster = '#e6e0d2', tile = '#3e4246', copper = '#5f8a74';
  for (const [x0, x1] of [[-60, -4], [4, 60]] as const) {
    block(b, 'stone', stone, x0, x1, -.3, 1.2, 0, 1.2);
    block(b, 'wall', plaster, x0, x1, 1.2, 2.6, .2, 1);
    b.colour.set(tile); b.gableRoof('roof', x0, x1, .1, 1.1, 2.6, .4, .25);
  }
  // The gate (薬医門): two posts, a beam and a tiled roof over the opening.
  for (const x of [-3.2, 3.2]) block(b, 'wall', '#4a3428', x - .3, x + .3, -.3, 3.6, .1, .7);
  b.colour.set('#3a2a22'); b.box('wall', -3.8, 3.8, 3.2, 3.7, 0, .8, '');
  b.colour.set(tile); b.gableRoof('roof', -4.6, 4.6, -1, 2, 3.7, 1.4, .5);
  b.colour.set('#2a2224'); b.front('wall', -2.8, 2.8, -.3, 3.1, .45);
  // The villa: long wings under copper roofs, a few rooms lit.
  for (const [x0, x1, z0, z1, h] of [[-40, -6, 24, 40, 5.2], [-4, 30, 18, 34, 6], [20, 46, 36, 52, 5.2]] as const) {
    block(b, 'wall', '#cbbf9f', x0, x1, -.3, h, z0, z1);
    panes(b, random, x0 + 1, x1 - 1, .8, h - 1, z0, Math.max(2, Math.round((x1 - x0) / 3)), 1, 1.8, 2, WINDOW_KIND.home, '#3a3026');
    hipRoof(b, copper, x0 - 1.4, x1 + 1.4, z0 - 1.4, z1 + 1.4, h, h + 3.4);
  }
}

/** JNR Sakuragichō station's second building (1927; work on its successor began in July 1986 and it went in March
 * 1989), facing its plaza and Benten-bashi: a tall gabled hall in beige render with a round clock in the gable over
 * three tall many-paned windows, a flat concrete canopy, a low wing to one side, and the Negishi Line's viaduct with
 * its catenary portals behind. */
function sakuragichoStation(b: CityMeshBuilder, random: Random): void {
  const render = '#d6c8a8', roof = '#57534d', concrete = '#8e8a80';
  block(b, 'floodlit', render, -10, 10, -.3, 10.5, 2, 18);
  // The gable faces the plaza: the ridge runs back from the front.
  b.colour.set(render); b.face('floodlit', [[-10, 10.5, 2], [10, 10.5, 2], [0, 15, 2]], [0, 0, -1]);
  b.colour.set(roof);
  quad(b, 'roof', [[-10.7, 10.2, 1.4], [0, 15.3, 1.4], [0, 15.3, 18.6], [-10.7, 10.2, 18.6]], [-1, 2, 0]);
  quad(b, 'roof', [[10.7, 10.2, 1.4], [0, 15.3, 1.4], [0, 15.3, 18.6], [10.7, 10.2, 18.6]], [1, 2, 0]);
  // The clock in the gable, lit at night, over three tall windows of many panes.
  if (isRealPicture()) stationDial(b, 12.4, 1.83, '#594741', '#21192a');
  else { b.colour.setRGB(2.1, 2, 1.7); b.front('lamp', -1.1, 1.1, 11.3, 13.5, 1.96); }
  for (const x of [-5.2, 0, 5.2]) { b.window = [.5 + random() * .4, WINDOW_KIND.hall]; b.colour.set('#4a4a44'); b.front('glass', x - 1.7, x + 1.7, 4.8, 9.8, 1.97); }
  // The canopy over the entrance, lit from beneath, and the lit concourse under it.
  block(b, 'wall', '#bdb4a2', -11, 11, 3.7, 4.2, -2.8, 2, 'k');
  b.colour.set('#ffe2b6'); b.soffit(-10.4, 10.4, -2.6, 1.8, 3.69);
  b.window = [.7 + random() * .3, WINDOW_KIND.hall]; b.colour.set('#4a4038'); b.front('glass', -8.4, 8.4, .3, 3.5, 1.97);
  // The low wing.
  block(b, 'floodlit', render, -26, -10, -.3, 5.6, 4, 18);
  panes(b, random, -25, -11, 1.2, 5, 4, 5, 1, 1.5, 2.2, WINDOW_KIND.hall, '#4a4a44');
  b.colour.set(roof); b.gableRoof('roof', -26.3, -9.8, 3.6, 18.4, 5.6, 1.6);
  // The Negishi Line's viaduct behind, its portals carrying the catenary.
  block(b, 'stone', concrete, -32, 32, 6.4, 7.4, 22, 34);
  for (let x = -28; x <= 28; x += 14) block(b, 'stone', concrete, x - .7, x + .7, -.3, 6.4, 26, 30);
  b.colour.set('#3a3a3e');
  for (let x = -24; x <= 24; x += 16) {
    b.box('metal', x - .1, x + .1, 7.4, 12.6, 22.8, 23, 'b'); b.box('metal', x - .1, x + .1, 7.4, 12.6, 33, 33.2, 'b');
    b.box('metal', x - .1, x + .1, 12.4, 12.6, 22.8, 33.2, 'b');
  }
  if (isRealPicture()) sakuragichoHall(b);
}

/** The Yokohama Specie Bank's head office (1904), from 1967 the Kanagawa Prefectural Museum with the dome lost in 1923
 * restored: three storeys of grey rusticated stone, and a green bronze dome on an octagonal drum at its corner. */
function specieBank(b: CityMeshBuilder, random: Random): void {
  const stone = '#a29c8e', light = '#c4beb0', bronze = '#5e8f7d';
  block(b, 'floodlit', stone, -24, 16, -.4, 17, 0, 30);
  for (const y of [4.8, 10.6, 16.4]) block(b, 'stone', light, -24.2, 16.2, y - .4, y, -.2, 30.2);
  panes(b, random, -22, 14, 5.4, 15.8, 0, 9, 2, 1.3, 3, WINDOW_KIND.lobby, '#3a3a40');
  block(b, 'stone', light, -24.5, 16.5, 17, 18.6, -.5, 30.5);
  // The corner drum and its dome, over the street corner.
  revolve(b, 'floodlit', stone, [[6, -.4], [6, 22.5]], 8, 21, 6, Math.PI / 8);
  revolve(b, 'stone', light, [[6.4, 22.5], [6.4, 23.4], [5.6, 23.4]], 8, 21, 6, Math.PI / 8);
  revolve(b, 'metal', bronze, [[5.6, 23.4], [5.4, 26], [4.4, 29.2], [2.6, 31.6], [.8, 32.8], [.2, 33.4]], 16, 21, 6);
  b.colour.set(bronze); b.cylinder('metal', 21, 33.4, 6, .5, 1.6, 8);
  for (let k = 0; k < 4; k++) { const a = Math.PI / 8 + k * Math.PI / 2, x = 21 + Math.cos(a) * 6.05, z = 6 + Math.sin(a) * 6.05;
    lobbyPane(b, random() * .6, '#3a3a40', x - .9, x + .9, 8, 14, z - .05); }
}

/** The Silk Conditioning House (横浜生糸検査所, 1926; demolished 1990), "Kiiken": four storeys lining the road for
 * 120 m, cream window bays between dark brick-faced piers, and a taller crested pavilion at its middle. */
function silkConditioning(b: CityMeshBuilder, random: Random): void {
  const cream = '#d7cdb2', brick = '#5c3a2c';
  block(b, 'floodlit', cream, -60, 60, -.4, 18, 0, 28);
  panes(b, random, -59, 59, 1.4, 17, 0, 20, 4, 2.2, 2.5);
  b.pattern = WALL_PATTERN.brick;
  for (let x = -60; x <= 60; x += 6) block(b, 'wall', brick, x - .8, x + .8, -.4, 18.6, -.5, .3);
  block(b, 'wall', brick, -60.3, 60.3, 18, 19.4, -.6, 28.3);
  // The central pavilion rises a storey higher under its crest.
  block(b, 'floodlit', cream, -9, 9, 19.4, 24.6, -.5, 12);
  panes(b, random, -8, 8, 20.2, 24, -.5, 5, 1, 2, 2.6);
  block(b, 'wall', brick, -9.6, 9.6, 24.6, 26.2, -1, 12.4);
  block(b, 'wall', brick, -3.2, 3.2, 26.2, 28.4, -1, 1.4);
  b.pattern = WALL_PATTERN.plain;
}

/** The Dai-Ichi Bank's Yokohama branch (1929), the Bank of Yokohama's annex from 1980: three storeys of pale stone,
 * rounded at its east end by a semicircle of Tuscan columns. */
function daiichiYokohama(b: CityMeshBuilder, random: Random): void {
  const stone = '#cfc7b4', column = '#ddd5c2';
  block(b, 'floodlit', stone, -22, 8, -.4, 13.5, 0, 22);
  panes(b, random, -21, 7, 1.4, 12.6, 0, 8, 3, 1.4, 2.6, WINDOW_KIND.lobby, '#3a3a40');
  block(b, 'stone', stone, -22.3, 8.3, 13.5, 14.6, -.3, 22.3);
  revolve(b, 'floodlit', stone, [[7.5, -.4], [7.5, 13.5]], 16, 8, 11);
  revolve(b, 'stone', stone, [[8.9, 13.5], [8.9, 14.6], [0, 14.6]], 16, 8, 11);
  for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + k * Math.PI / 8; b.colour.set(column); b.cylinder('floodlit', 8 + Math.cos(a) * 8.3, -.4, 11 + Math.sin(a) * 8.3, .45, 13.9, 10); }
}

/** Nanto Bank on Sanjō (1926). The street face survived the 1953 extension.
 * Four round columns stand in front of three recessed bays. The five windows
 * above them have their own projecting stone hoods. See the Nara library plate. */
function nantoBank(b: CityMeshBuilder, random: Random): void {
  const granite = '#c5b9a5', pale = '#e0d5bd', shade = '#8f8271', bronze = '#57483e';
  const brick = '#a36042', glass = '#313b41';
  b.pattern = WALL_PATTERN.brick;
  block(b, 'wall', brick, -11.8, 11.8, -.35, 13.4, 2.6, 21.3);
  block(b, 'wall', '#87533e', -8.7, 8.7, 13.4, 16.5, 12.6, 21.3);
  b.pattern = WALL_PATTERN.plain;
  block(b, 'stone', shade, -11.9, 11.9, -.38, .84, 2.42, 21.4);
  block(b, 'stone', granite, -6.8, 6.8, .84, 8.9, 2.4, 2.65);
  for (const side of [-1, 1] as const) {
    sidePanes(b, random, side * 11.8, side, 3, 21, 1, 13, 6, 3, 1.55, 2.55);
    const x = 8.85 * side;
    block(b, 'stone', granite, x - 1.32, x + 1.32, 1.14, 8.2, 2.39, 2.65);
    panes(b, random, x - 1.2, x + 1.2, 1.18, 8.09, 2.38, 1, 2, 2.14, 2.9, WINDOW_KIND.office, glass);
    for (const dx of [-1, 1]) block(b, 'stone', pale, x + dx - .06, x + dx + .06, 4.3, 5.12, 2.25, 2.4);
  }
  // Recessed bronze doors and fanlights, flanked by the banking hall.
  for (let i = 0; i < 3; i++) block(b, 'stone', granite, -6.5, 6.5, 0, .2 * (i + 1), .11 + .28 * i, 2.7);
  for (const x of [-3.8, 0, 3.8]) {
    lobbyPane(b, random(), glass, x - 1.43, x + 1.43, .63, 7.94, 2.34);
    block(b, 'metal', bronze, x - .065, x + .065, .64, 7.95, 2.22, 2.36);
    for (const y of [3.62, 5.14, 6.53]) block(b, 'metal', bronze, x - 1.43, x + 1.43, y, y + .1, 2.22, 2.36);
  }
  block(b, 'stone', pale, -1.68, 1.68, 3.72, 4.04, 1.8, 2.5);
  for (const x of [-5.7, -1.9, 1.9, 5.7]) {
    block(b, 'stone', granite, x - .78, x + .78, .6, 1.55, .56, 2.16);
    revolve(b, 'stone', pale, [[.72, 1.55], [.72, 1.71], [.54, 1.87], [.46, 7.78], [.62, 8.02]], 16, x, 1.35);
    block(b, 'stone', granite, x - .74, x + .74, 7.96, 8.41, .76, 1.96);
    // Paired Ionic scrolls read as concentric curls in silhouette at road speed.
    for (const side of [-1, 1]) {
      const cx = x + side * .57;
      for (let j = 0; j < 12; j++) {
        const point = (angle: number, r: number): Vec3 => [cx + Math.cos(angle) * r, 8.08 + Math.sin(angle) * r, .72];
        const a = j * Math.PI / 6, c = (j + 1) * Math.PI / 6;
        b.colour.set(pale);
        quad(b, 'stone', [point(a, .26), point(c, .26), point(c, .12), point(a, .12)], [0, 0, -1]);
      }
    }
  }
  block(b, 'stone', granite, -12, 12, 8.4, 9.05, 2.12, 21.4);
  block(b, 'stone', pale, -6.96, 6.96, 8.4, 9.3, .38, 2.66);
  block(b, 'stone', pale, -12.2, 12.2, 9.04, 9.31, 1.93, 21.55);
  for (const x of [-8.85, -4.05, 0, 4.05, 8.85]) {
    block(b, 'stone', granite, x - 1.35, x + 1.35, 9.31, 12.58, 2.35, 2.6);
    panes(b, random, x - 1.14, x + 1.14, 9.31, 12.4, 2.34, 1, 1, 2.21, 3, WINDOW_KIND.office, glass);
    block(b, 'metal', bronze, x - .055, x + .055, 9.32, 12.4, 2.21, 2.33);
    block(b, 'stone', pale, x - 1.56, x + 1.56, 12.42, 12.65, 2.03, 2.68);
  }
  block(b, 'stone', granite, -12, 12, 13.15, 14.06, 2.29, 21.5);
  block(b, 'stone', pale, -12.28, 12.28, 14.06, 14.43, 1.82, 21.65);
  block(b, 'metal', shade, -8.82, 8.82, 16.5, 16.72, 12.42, 21.48);
}

const BUILDERS: Readonly<Record<PeriodLandmarkKind, (b: CityMeshBuilder, random: Random) => void>> = {
  diet, budokan, 'kudan-kaikan': kudanKaikan, 'national-theatre': nationalTheatre, justice, police,
  daiichi, kaijo, 'palace-side': palaceSide, jack, queen, king, pagoda, fujiya, 'new-grand': newGrand,
  zenrinmon, 'nikko-station': nikkoStation,
  'pagoda-toji': b => timberPagoda(b, 55), 'pagoda-yasaka': b => timberPagoda(b, 46),
  'pagoda-kofukuji': b => isRealPicture() ? kofukuji(b) : timberPagoda(b, 50), 'tsuruga-keep': tsurugaKeep, sazaedo,
  'kyoto-tower': kyotoTower, 'yasaka-gate': yasakaGate, nandaimon, daibutsuden, 'nara-station': naraStation, 'nanto-bank': nantoBank,
  'zeitaku-mame': zeitakuMame,
  'heijo-inn': (b, random) => hillsideInn(b, random, false), 'mikasa-inn': (b, random) => hillsideInn(b, random, true),
  'honganji-goeido': (b, random) => honganjiHall(b, random, 76, 58, 38, true), 'honganji-amidado': (b, random) => honganjiHall(b, random, 52, 47, 29, true),
  'higashi-goeido-gate': higashiGoeidoGate,
  'nishi-goei-gate': b => nishiGate(b), 'nishi-amida-gate': b => nishiGate(b, true),
  'nishi-goeido': (b, random) => honganjiHall(b, random, 62, 48, 29), minamiza, 'minamiza-summer': (b, random) => minamiza(b, random, false),
  'keage-power': keagePower, 'kyoto-museum': kyotoMuseum,
  daimaru, takashimaya, 'kawaramachi-hankyu': kawaramachiHankyu, 'toka-saikan': tokaSaikan,
  'kamo-inn': b => kamoInn(b, false), 'kamo-inn-summer': b => kamoInn(b, true), 'kamo-cafe': b => kamoCafe(b),
  kikusui: b => kikusui(b), 'kikusui-summer': b => kikusui(b, true),
  ichiriki: b => ichiriki(b), 'modern-art-museum': modernArtMuseum, 'prefectural-library': prefecturalLibrary, 'kyoto-kaikan': kyotoKaikan,
  'miyako-hotel': miyakoHotel, shirokiya, mitsutaya,
  'koriyama-bank': koriyamaBank, 'takiya-office': takiyaOffice,
  'fukushima-museum': fukushimaMuseum,
  'nara-museum': naraMuseumHall, 'nara-bronze-hall': naraBronzeHall, 'nara-new-hall': naraNewHall, 'nara-prefecture': naraPrefecture,
  'kyoto-station-1952': kyotoStation1952, otenmon, 'kasuga-torii': kasugaTorii,
  'pagoda-yakushiji': b => timberPagoda(b, 34), 'pagoda-yakushiji-west': b => timberPagoda(b, 34, '#b8402e'),
  'dreamland-castle': dreamlandCastle, 'ikoma-towers': ikomaTowers,
  'yumoto-station': yumotoStation, 'red-brick': redBrick, 'symbol-tower': symbolTower,
  'tobu-nikko-station': tobuNikkoStation, 'nikko-city-hall': nikkoCityHall,
  'grand-palace': grandPalace, 'kudan-lighthouse': kudanLighthouse, 'british-embassy': britishEmbassy, 'supreme-court': supremeCourt,
  'clock-tower': clockTower, kokusai, 'meiji-seimei': meijiSeimei, 'mitsui-bussan': mitsuiBussan, yusen, 'taro-sugi': taroSugi,
  'palace-hotel': palaceHotel, 'fm-center': fmCenter, 'otemachi-weather': otemachiWeather,
  'tokyo-kaikan': tokyoKaikan,
  fukuzumiro: (b, random) => woodenRyokan(b, random, 3, 22, '#4a4e52', true), kansuiro, 'kansuiro-annex': kansuiroAnnex,
  ichinoyu: (b, random) => woodenRyokan(b, random, 4, 20, '#5a4a40', false), 'silk-center': silkCenter, osanbashi, 'bund-hotel': bundHotel,
  'tamozawa-gate': tamozawaGate, 'nikko-garden': nikkoGarden, 'sakuragicho-station': sakuragichoStation, 'specie-bank': specieBank,
  'silk-conditioning': silkConditioning, 'daiichi-yokohama': daiichiYokohama,
  'kenmin-hall': kenminHall,
  'yokohama-trade': yokohamaTrade, 'doll-museum': dollMuseum,
  'foreign-ministry': foreignMinistry, 'foreign-ministry-court': foreignMinistryCourt, 'finance-ministry': financeMinistry,
  'parliamentary-museum': parliamentaryMuseum,
  sanjunoto, 'uneme-shrine': unemeShrine, jikkokudai, 'jikkokudai-yard': jikkokudaiYard,
  'kyoto-post-office': centralPostOffice, 'kumano-shrine': kumanoShrine, 'star-hotel': starHotel, tenkai, kikusuiro,
};
export function isBuildingLandmark(kind: string): kind is PeriodLandmarkKind { return kind in BUILDERS; }
/** Build a landmark in the current frame (the reserved footprint's front-centre, facing the road). */
export function buildLandmark(b: CityMeshBuilder, kind: PeriodLandmarkKind, random: Random, gableToRoad = false): void {
  halls = HALL_LANDMARKS.has(kind);
  BUILDERS[kind](b, random);
  if (gableToRoad && kind === 'red-brick') redBrickWestEnd(b);
  halls = false;
}

/** The two inns above Nara, before their later remodelling. Approximate the
 * roof groups on the GSI aerial with concrete wings, inset guest rooms and
 * a low entrance hall. A retaining plinth meets the sloping ground. */
function hillsideInn(b: CityMeshBuilder, random: Random, mikasa: boolean): void {
  const half = mikasa ? 23 : 19, depth = mikasa ? 24 : 18, floors = mikasa ? 3 : 4;
  const plaster = mikasa ? '#e0d6b9' : '#d1cbc2', tile = mikasa ? '#464f59' : '#545859';
  const terrace = INN_TERRACE, top = terrace + floors * 3.1;
  block(b, 'stone', '#716f65', -half, half, -4.5, terrace, 0, depth);
  const left = 1 - half, right = half - 1, front = mikasa ? 10 : 7;
  block(b, 'wall', plaster, left, right, terrace, top, front, depth - 1);
  panes(b, random, left, right, terrace, top, front, mikasa ? 12 : 10, floors, 2.78, 1.92, WINDOW_KIND.home);
  for (const sign of [-1, 1] as const) {
    sidePanes(b, random, sign * right, sign, front, depth - 1, terrace, top, 3, floors, 1.5, 1.6);
  }
  for (let i = 1; i <= floors; i++) {
    const y = terrace + i * 3.1;
    block(b, 'stone', '#b8aea0', left, right, y - .27, y, front - .9, front);
  }
  if (mikasa) hipRoof(b, tile, -half, half, front - 1, depth, top, top + 1.9);
  else {
    block(b, 'roof', tile, -half, half, top, top + .45, front - 1, depth);
    block(b, 'wall', plaster, left + 1, left + 7, top + .45, top + 3, front + 2, depth - 2);
  }
  // The inn's lower wing projects toward the entrance and turns the corner.
  const x0 = mikasa ? left + 1 : -2, x1 = mikasa ? 4 : right - 1;
  block(b, 'wall', plaster, x0, x1, terrace, terrace + 3.8, 2, front);
  innEntrance(b, mikasa, random(), x0, x1);
  hipRoof(b, tile, x0 - 1, x1 + 1, .5, front, terrace + 3.8, terrace + 5);
}
