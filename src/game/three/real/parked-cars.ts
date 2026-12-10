import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildColours, stockBuild, type CarBuild } from '../../car-builds';
import { addDissolve, carNight } from '../asset-car';
import { plateTexture } from '../car-plates';
import type { CarModel } from '../car';
import { BODY_SPECS } from '../period-cars/bodies';
import { createPeriodCar } from '../period-cars/model';
import type { PeriodCityLayout } from '../period-city/layout';
import { MAX_MOVERS } from '../pixel-art/surfaces';

/**
 * Round 27 (CARS): the real picture's parked cars. The period city's monthly car parks (buildings.ts `parking`: painted
 * bays behind a chain, set back from the kerb) hold period cars of invented marques in civilian paint: family saloons,
 * hatchbacks, small kei cars, now and then a coupe, and taxis in their companies' two tones with the roof sign. They
 * stand in the bays (never on the road: the driven width and the collisions are untouched), most reversed in as Japan
 * parks, lamps off, no driver, no club flag.
 *
 * They are pixel art like the race's cars: the car layer draws them in mover slots 8-15 (car-layer.ts joinParked), so the
 * same car stages paint, outline and letter them, the street lamps rim them, the rain beads their glass and the contact
 * shadows ground them; the reflections mirror their bodies. Their tail lamps carry no `TailightFrame` material, so the
 * stages and the export see no lamp: nothing glows and no streak is laid (the one owner of a lamp's reflection is
 * a lit lamp's streak). The pixel and clean pictures draw no parked cars (`update` with no layout hides them all).
 *
 * Each kind's car is built once (period-cars/model.ts) and merged into one mesh per material; each of the eight slots
 * keeps one instance per kind it has shown (its own paint), so the frame loop only moves, shows and hides them.
 */
export const RACE_SLOTS = 8;
export const PARKED_SLOTS = MAX_MOVERS - RACE_SLOTS;

export type ParkedKind = 'saloon' | 'taxi' | 'hatch' | 'kei' | 'coupe';
export interface ParkedSpot {
  /** The lot's progress along the course (m). */
  readonly p: number;
  /** The car's centre on the ground (world) and its heading (rotation.y; its nose looks down (sin, cos)). */
  readonly x: number; readonly y: number; readonly z: number; readonly yaw: number;
  readonly kind: ParkedKind;
  /** Body colour, and the taxi's second tone below the waist (null: the body's own scheme). */
  readonly paint: string; readonly lower: string | null;
}

/** The registry the car layer reads: the object in each parked slot (null: empty) and its paint; `version` moves on a change. */
export const parkedCars = {
  objects: new Array<THREE.Object3D | null>(PARKED_SLOTS).fill(null),
  colours: new Array<string | null>(PARKED_SLOTS).fill(null),
  version: 0,
};

const KIND_BODY = { saloon: 'raimei', taxi: 'raimei', hatch: 'hokuto', kei: 'hibari', coupe: 'mikazuki' } as const;
/** How often each kind is parked (cumulative draw). */
const KIND_WEIGHTS: readonly (readonly [ParkedKind, number])[] = [['saloon', 3], ['hatch', 2.6], ['kei', 2.2], ['taxi', 1.4], ['coupe', .8]];
/** 1980s family paint: white, silver, champagne, navy, maroon, black, cream, pale blue, brown, sage. */
export const PARKED_PAINTS = ['#e8e4da', '#b9b7b0', '#c8b07a', '#34435f', '#6e2a2c', '#26272b', '#ddd3b8', '#7d93a6', '#5a4636', '#8c9284'] as const;
/** Invented taxi companies' two tones (body, below the waist). */
export const TAXI_LIVERIES = [['#e9dfc2', '#2f5d3a'], ['#efe6d2', '#d9692a'], ['#f2c623', '#26272b'], ['#d8d2c2', '#2c3e6b']] as const;

/** A small integer hash (deterministic per lot seed and bay). */
function hash(a: number, b: number, c: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 0x27d4eb2f, 0x165667b1);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** The share of bays holding a car, and how many of those are reversed in (nose to the road). */
export const PARKED_FILL = .6, PARKED_REVERSED = .65;

/**
 * Every parked car of a period city's course, sorted by progress: the street-front car parks' bays (as buildings.ts lays
 * them: floor(width / 2.5) bays, the car's rear end 0.35 of the depth in) on level lots, each bay filled by its own draw.
 */
export function parkedSpots(layout: PeriodCityLayout): ParkedSpot[] {
  const spots: ParkedSpot[] = [];
  for (const lot of layout.lots) {
    if (lot.typology !== 'parking' || lot.row !== 1 || lot.rise >= .25 || lot.depth < 8) continue;
    const bays = Math.max(2, Math.floor(lot.width / 2.5)), c = Math.cos(lot.yaw), s = Math.sin(lot.yaw);
    for (let i = 0; i < bays; i++) {
      if (hash(lot.seed, i, 0) >= PARKED_FILL) continue;
      const draw = hash(lot.seed, i, 1) * KIND_WEIGHTS.reduce((sum, [, w]) => sum + w, 0);
      let kind: ParkedKind = 'saloon';
      for (let k = 0, sum = 0; k < KIND_WEIGHTS.length; k++) { sum += KIND_WEIGHTS[k]![1]; if (draw < sum) { kind = KIND_WEIGHTS[k]![0]; break; } }
      const tone = hash(lot.seed, i, 2);
      const livery = kind === 'taxi' ? TAXI_LIVERIES[Math.floor(tone * TAXI_LIVERIES.length)]! : null;
      const reversed = hash(lot.seed, i, 3) < PARKED_REVERSED;
      // Lot frame: +x across the frontage, +z into the lot (away from the road); the car's centre 2.2 m past its rear end.
      const cx = -lot.width / 2 + lot.width * (i + .5) / bays + (hash(lot.seed, i, 4) - .5) * .2, cz = lot.depth * .35 + 2.2;
      spots.push({ p: lot.p, x: lot.x + cx * c + cz * s, y: lot.base + lot.rise, z: lot.z - cx * s + cz * c,
        yaw: lot.yaw + (reversed ? Math.PI : 0) + (hash(lot.seed, i, 5) - .5) * .06, kind,
        paint: livery ? livery[0] : PARKED_PAINTS[Math.floor(tone * PARKED_PAINTS.length)]!, lower: livery ? livery[1] : null });
    }
  }
  return spots.sort((a, b) => a.p - b.p);
}

/** How far behind and ahead of the car (m along the course) a parked car is shown. */
export const PARKED_RANGE = { behind: 30, ahead: 170 } as const;

/**
 * The spots to show at `progress`: those within PARKED_RANGE (wrapping on a circuit), nearest first (behind counts double),
 * at most `out.length`; fills `out` (null past the last) and returns the count. Allocation-free.
 */
export function wantedSpots(spots: readonly ParkedSpot[], length: number, circuit: boolean, progress: number, out: (ParkedSpot | null)[]): number {
  let n = 0;
  out.fill(null);
  for (const spot of spots) {
    let ahead = spot.p - progress;
    if (circuit && length > 0) ahead = ((ahead % length) + length * 1.5) % length - length / 2;
    if (ahead < -PARKED_RANGE.behind || ahead > PARKED_RANGE.ahead) continue;
    const score = ahead < 0 ? -2 * ahead : ahead;
    // Insertion by score into the first `out.length`.
    let at = n < out.length ? n++ : out.length;
    while (at > 0 && score < spotScore(out[at - 1]!, length, circuit, progress)) { if (at < out.length) out[at] = out[at - 1]!; at--; }
    if (at < out.length) out[at] = spot;
  }
  return n;
}
function spotScore(spot: ParkedSpot, length: number, circuit: boolean, progress: number): number {
  let ahead = spot.p - progress;
  if (circuit && length > 0) ahead = ((ahead % length) + length * 1.5) % length - length / 2;
  return ahead < 0 ? -2 * ahead : ahead;
}

/** A kind's car merged into one mesh per material: the paint and the lower tone are each instance's own. */
interface KindTemplate {
  readonly parts: { geometry: THREE.BufferGeometry; material: THREE.Material; role: 'paint' | 'lower' | 'shared'; shadow: boolean; order: number }[];
  readonly tyres: number[][];
  readonly model: CarModel;
  /** The lower tone is the paint's own (the body's scheme paints it all one colour). */
  readonly lowerFollows: boolean;
}
interface Instance { readonly group: THREE.Group; readonly paint: THREE.MeshStandardMaterial; readonly lower: THREE.MeshStandardMaterial; readonly release: () => void }

const LAMP_LENSES = new Set(['LampCovers', 'Indicator', 'Reverse']);
const HOOKS = { dissolve: addDissolve, night: () => () => {} };

function kindBuild(kind: ParkedKind): CarBuild {
  const body = KIND_BODY[kind], build = stockBuild(0, body);
  // Taxis and the family saloon ride on steel wheels; a taxi's second tone is set per car (the white is a stand-in).
  return kind === 'taxi' || kind === 'saloon' ? { ...build, wheels: 'steel', wheelColour: 'silver', lower: kind === 'taxi' ? 'white' : build.lower } : build;
}

/** Build a kind's car once and merge it (lamps unlit and unnamed for the car stages, no flag, emblem or driver). */
function buildTemplate(kind: ParkedKind): KindTemplate {
  const build = kindBuild(kind), model = createPeriodCar(KIND_BODY[kind], build, { plate: plateTexture(RACE_SLOTS) }, HOOKS);
  const group = model.group;
  if (kind === 'taxi') {
    // The roof sign (andon): a cream box with the company's band, unlit while parked.
    group.updateMatrixWorld(true);
    const top = new THREE.Box3().setFromObject(group).max.y, cabin = BODY_SPECS[KIND_BODY[kind]].cabin, z = (cabin.roofFront + cabin.roofRear) / 2;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(.46, .17, .2), new THREE.MeshStandardMaterial({ name: 'TaxiSign', color: '#efe7cf', roughness: .5 }));
    sign.position.set(0, top + .08, z); group.add(sign);
    const band = new THREE.Mesh(new THREE.BoxGeometry(.47, .05, .21), new THREE.MeshStandardMaterial({ name: 'TaxiSignBand', color: '#b5262a', roughness: .5 }));
    band.position.set(0, top + .045, z); group.add(band);
  }
  group.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(group.matrixWorld).invert(), relative = new THREE.Matrix4();
  const buckets = new Map<string, { geometries: THREE.BufferGeometry[]; material: THREE.Material; shadow: boolean; order: number }>();
  group.traverseVisible(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const material = mesh.material as THREE.MeshStandardMaterial;
    if (material.name === 'Neon') return;
    if (LAMP_LENSES.has(material.name)) { material.emissiveIntensity = 0; material.name = 'ParkedLens'; }
    if (material.name === 'TailightFrame') material.name = 'ParkedLampFrame';
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    geometry.applyMatrix4(relative.multiplyMatrices(inverse, mesh.matrixWorld));
    for (const name of Object.keys(geometry.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') geometry.deleteAttribute(name);
    if (!geometry.attributes.uv) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position!.count * 2), 2));
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    const key = material.uuid;
    const bucket = buckets.get(key) ?? { geometries: [], material, shadow: mesh.castShadow, order: mesh.renderOrder };
    bucket.geometries.push(geometry); buckets.set(key, bucket);
  });
  const parts: KindTemplate['parts'] = [];
  for (const bucket of buckets.values()) {
    const geometry = mergeGeometries(bucket.geometries, false);
    for (const g of bucket.geometries) g.dispose();
    if (!geometry) continue;
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    const name = bucket.material.name;
    parts.push({ geometry, material: bucket.material, role: name === 'Primary' ? 'paint' : name === 'Secondary' ? 'lower' : 'shared', shadow: bucket.shadow, order: bucket.order });
  }
  return { parts, tyres: (group.userData.tyreContacts as number[][]).map(t => t.slice()), model, lowerFollows: buildColours(build).lower === null };
}

/** A copy of a paint material that compiles to the same program (three's clone drops the compile hook). */
function paintCopy(material: THREE.Material): THREE.MeshStandardMaterial {
  const copy = material.clone() as THREE.MeshStandardMaterial;
  copy.onBeforeCompile = material.onBeforeCompile; copy.customProgramCacheKey = material.customProgramCacheKey;
  return copy;
}

export class ParkedCars {
  /** Holds every instance (each shown or hidden on its own; the group itself stays visible). */
  readonly group = new THREE.Group();
  private readonly templates = new Map<ParkedKind, KindTemplate>();
  private readonly instances: Map<ParkedKind, Instance>[] = Array.from({ length: PARKED_SLOTS }, () => new Map());
  private readonly slotSpot: (ParkedSpot | null)[] = new Array(PARKED_SLOTS).fill(null);
  private readonly wanted: (ParkedSpot | null)[] = new Array(PARKED_SLOTS).fill(null);
  private layout: PeriodCityLayout | null = null;
  private spots: ParkedSpot[] = [];

  constructor() { this.group.name = 'SORA real parked cars'; }

  /** The course's parked cars near `progress` (the player's); `layout` null (another picture, no city) hides them all. */
  update(layout: PeriodCityLayout | null, progress: number): void {
    if (layout !== this.layout) {
      this.layout = layout;
      this.spots = layout ? parkedSpots(layout) : [];
      // Each kind present is built at the course's start, not in a race frame.
      for (const spot of this.spots) if (!this.templates.has(spot.kind)) this.templates.set(spot.kind, buildTemplate(spot.kind));
    }
    const wanted = this.wanted;
    if (layout && this.spots.length) wantedSpots(this.spots, layout.course.length, layout.course.circuit, progress, wanted);
    else wanted.fill(null);
    let changed = false;
    // Slots keep their spots while wanted; the rest are freed, then filled with the new arrivals.
    for (let i = 0; i < PARKED_SLOTS; i++) {
      const spot = this.slotSpot[i];
      if (spot && !wanted.includes(spot)) { this.show(i, null); changed = true; }
    }
    for (const spot of wanted) {
      if (!spot || this.slotSpot.includes(spot)) continue;
      const free = this.slotSpot.indexOf(null);
      if (free < 0) break;
      this.show(free, spot); changed = true;
    }
    if (changed) parkedCars.version++;
  }

  private show(slot: number, spot: ParkedSpot | null): void {
    const old = this.slotSpot[slot];
    if (old) this.instances[slot]!.get(old.kind)!.group.visible = false;
    this.slotSpot[slot] = spot;
    parkedCars.objects[slot] = null; parkedCars.colours[slot] = null;
    if (!spot) return;
    const instance = this.instance(slot, spot.kind);
    instance.group.position.set(spot.x, spot.y, spot.z); instance.group.rotation.set(0, spot.yaw, 0);
    instance.paint.color.set(spot.paint);
    if (spot.lower) instance.lower.color.set(spot.lower);
    else if (this.templates.get(spot.kind)!.lowerFollows) instance.lower.color.set(spot.paint);
    instance.group.visible = true;
    parkedCars.objects[slot] = instance.group; parkedCars.colours[slot] = spot.paint;
  }

  private instance(slot: number, kind: ParkedKind): Instance {
    const known = this.instances[slot]!.get(kind);
    if (known) return known;
    let template = this.templates.get(kind);
    if (!template) this.templates.set(kind, template = buildTemplate(kind));
    const group = new THREE.Group(); group.name = `SORA parked ${kind} ${slot}`;
    const paintPart = template.parts.find(part => part.role === 'paint'), lowerPart = template.parts.find(part => part.role === 'lower');
    const paint = paintPart ? paintCopy(paintPart.material) : new THREE.MeshStandardMaterial();
    const lower = lowerPart ? paintCopy(lowerPart.material) : paint;
    for (const part of template.parts) {
      const mesh = new THREE.Mesh(part.geometry, part.role === 'paint' ? paint : part.role === 'lower' ? lower : part.material);
      mesh.castShadow = part.shadow; mesh.receiveShadow = true; mesh.renderOrder = part.order;
      group.add(mesh);
    }
    group.userData.tyreContacts = template.tyres.map(t => t.slice());
    group.visible = false;
    this.group.add(group);
    const release = carNight(lower === paint ? [paint] : [paint, lower], []);
    const instance = { group, paint, lower, release };
    this.instances[slot]!.set(kind, instance);
    return instance;
  }

  dispose(): void {
    for (const slot of this.instances) for (const instance of slot.values()) {
      instance.release(); instance.paint.dispose(); if (instance.lower !== instance.paint) instance.lower.dispose();
    }
    for (const template of this.templates.values()) { for (const part of template.parts) part.geometry.dispose(); template.model.dispose?.(); }
    this.templates.clear();
    for (let i = 0; i < PARKED_SLOTS; i++) { parkedCars.objects[i] = null; parkedCars.colours[i] = null; }
    parkedCars.version++;
  }
}
