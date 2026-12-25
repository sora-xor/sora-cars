import * as THREE from 'three';
import { drawPlate, PLATE_INKS } from '../car-plates';
import type { ParkedKind } from './parked-spots';

/**
 * The parked vehicles' registrations in 1986, by where the course runs and what the vehicle is.
 *
 * Offices: several prefectures still wrote a single character (京 Kyoto, 奈 Nara, 栃 Tochigi); the full names became
 * compulsory on 1 January 1988. Fukushima, Yokohama, Sagami and Shinagawa were already written in full. Aizu cars were
 * registered at Fukushima (the 会津 plate dates from 2006), Hakone's at Sagami (湘南 was first issued on
 * 31 October 1994).
 * Classes have two digits (three came in 1998): 5x small passenger, 4x small goods, 50 and 40 the kei car and kei truck.
 * Colours: private white, hire green, private kei yellow (from 1975). A moped has its municipality's own small plate; its
 * blue on white is today's usual issue, unchecked for 1986.
 * Kana: あいうえかきくけこを for hire; the private list leaves out お, し, へ and ん, and わ and れ, which mark rental cars.
 * Sources: world/research/streetscape-1986.md.
 */
export type PlateRegion = 'tokyo' | 'yokohama' | 'hakone' | 'nikko' | 'kyoto' | 'nara' | 'aizu';
const REGIONS: Readonly<Record<PlateRegion, { readonly office: string; readonly town: string }>> = {
  tokyo: { office: '品川', town: '千代田区' }, yokohama: { office: '横浜', town: '横浜市' }, hakone: { office: '相模', town: '箱根町' },
  nikko: { office: '栃', town: '日光市' }, kyoto: { office: '京', town: '京都市' }, nara: { office: '奈', town: '奈良市' },
  aizu: { office: '福島', town: '会津若松市' },
};
/** The region of a course: a street route's id, or an Arcade road's number. */
export function plateRegion(course: string | number): PlateRegion {
  if (typeof course === 'number') return (['hakone', 'yokohama', 'nikko'] as const)[course] ?? 'tokyo';
  if (course.startsWith('kyoto')) return 'kyoto';
  if (course.startsWith('nara')) return 'nara';
  if (course.startsWith('aizu')) return 'aizu';
  if (course.startsWith('irohazaka')) return 'nikko';
  if (course.startsWith('yokohama')) return 'yokohama';
  return 'tokyo';
}

type Row = 'private' | 'goods' | 'hire' | 'kei' | 'keiGoods' | 'moped';
const ROWS: readonly Row[] = ['private', 'goods', 'hire', 'kei', 'keiGoods', 'moped'];
const KIND_ROW: Readonly<Record<ParkedKind, Row>> = {
  saloon: 'private', hatch: 'private', coupe: 'private', van: 'goods', taxi: 'hire', kei: 'kei', keitruck: 'keiGoods', scooter: 'moped',
};
/** Different registrations per kind, dealt in turn along the course: neighbours of one kind never share one. */
export const PLATE_VARIANTS = 6;
const CLASSES: Readonly<Record<Exclude<Row, 'moped'>, readonly string[]>> = {
  private: ['56', '57', '55', '58', '52', '59'], goods: ['45', '44', '46', '45', '44', '47'], hire: ['55', '56', '55', '56', '55', '55'],
  kei: ['50', '50', '50', '50', '50', '50'], keiGoods: ['40', '40', '40', '40', '40', '40'],
};
const KANA: Readonly<Record<Row, readonly string[]>> = {
  private: ['さ', 'ね', 'ふ', 'ち', 'ま', 'り'], goods: ['す', 'と', 'な', 'ほ', 'ゆ', 'つ'], hire: ['あ', 'か', 'い', 'く', 'う', 'え'],
  kei: ['せ', 'ぬ', 'た', 'む', 'は', 'も'], keiGoods: ['そ', 'に', 'や', 'ひ', 'て', 'る'], moped: ['あ', 'い', 'う', 'え', 'か', 'き'],
};
// Figures below 1000 are padded with dots.
const SERIALS: Readonly<Record<Row, readonly string[]>> = {
  private: ['28-61', '70-35', '・4-17', '53-90', '16-08', '91-72'], goods: ['37-54', '・8-26', '60-13', '12-79', '85-30', '49-05'],
  hire: ['24-18', '63-07', '31-95', '・7-46', '58-20', '10-83'], kei: ['41-29', '92-06', '・5-73', '67-81', '20-54', '76-38'],
  keiGoods: ['15-62', '・9-30', '84-17', '33-08', '72-95', '56-41'], moped: ['30-62', '・6-19', '81-04', '47-53', '19-70', '65-28'],
};

export interface PlateText { readonly office: string; readonly kana: string; readonly serial: string; readonly inks: readonly [string, string] }
/** What a kind's plate reads in a region; `variant` counts the vehicles of the kind along the course. */
export function parkedPlate(region: PlateRegion, kind: ParkedKind, variant: number): PlateText {
  const row = KIND_ROW[kind], k = variant % PLATE_VARIANTS, { office, town } = REGIONS[region];
  const inks = row === 'hire' ? PLATE_INKS.hire : row === 'kei' || row === 'keiGoods' ? PLATE_INKS.kei : row === 'moped' ? PLATE_INKS.moped : PLATE_INKS.private;
  return { office: row === 'moped' ? town : `${office} ${CLASSES[row][k]!}`, kana: KANA[row][k]!, serial: SERIALS[row][k]!, inks };
}

/** Whether a merged part is the number plates (period-cars/model.ts names the material). */
export const isPlate = (material: THREE.Material) => material.name === 'LicensePlate';
/** Point a plate part's uv (0 to 1 over one plate) at its kind's cell of the atlas. */
export function letterPlate(geometry: THREE.BufferGeometry, kind: ParkedKind, variant: number): void {
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute, row = ROWS.indexOf(KIND_ROW[kind]);
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, (variant % PLATE_VARIANTS + uv.getX(i)) / PLATE_VARIANTS, 1 - (row + 1 - uv.getY(i)) / ROWS.length);
}

const CELL = 256;
/** One texture for every parked plate. A new course redraws it, so the cars' geometry and materials stay as built. */
export class PlateAtlas {
  readonly texture: THREE.CanvasTexture | undefined;
  private region: PlateRegion | null = null;

  constructor() {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = CELL * PLATE_VARIANTS; canvas.height = CELL / 2 * ROWS.length;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.name = 'SORA parked plates'; this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 4;
  }

  letter(region: PlateRegion): void {
    if (region === this.region || !this.texture) return;
    const ctx = (this.texture.image as HTMLCanvasElement).getContext('2d');
    if (!ctx) return;
    this.region = region;
    for (const [row, name] of ROWS.entries()) {
      const kind = (Object.keys(KIND_ROW) as ParkedKind[]).find(k => KIND_ROW[k] === name)!;
      for (let k = 0; k < PLATE_VARIANTS; k++) {
        const { office, kana, serial, inks } = parkedPlate(region, kind, k);
        // drawPlate works in a 512 by 256 frame.
        ctx.setTransform(CELL / 512, 0, 0, CELL / 512, k * CELL, row * CELL / 2);
        drawPlate(ctx, office, kana, serial, inks);
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.texture.needsUpdate = true;
  }

  dispose(): void { this.texture?.dispose(); }
}
