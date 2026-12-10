import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildColours, stockBuild, type CarBuild } from '../../car-builds';
import { addDissolve, carNight } from '../asset-car';
import { plateTexture } from '../car-plates';
import type { CarModel } from '../car';
import { BODY_SPECS } from '../period-cars/bodies';
import { createPeriodCar } from '../period-cars/model';
import type { PeriodCityLayout } from '../period-city/layout';
import { buildKeiTruck, buildScooter, buildVan, type BodyMaterials } from './parked-bodies';
import { glowFrom, KIND_BODY, PARKED_SLOTS, parkedCars, parkedSpots, wantedSpots, type ParkedKind, type ParkedSpot } from './parked-spots';

/**
 * Round 27 (CARS): the real picture's parked cars. The period city's monthly car parks (buildings.ts `parking`: painted
 * bays behind a chain, set back from the kerb) hold period cars of invented marques in civilian paint: family saloons,
 * hatchbacks, small kei cars, now and then a coupe, kei trucks, delivery vans and taxis in their companies' two tones with
 * the roof sign; houses park in their yards, offices and hotels on their forecourts (taxis wait at hotels and stations),
 * shops stand a scooter or a delivery by the door (parked-spots.ts). Never on the road (the driven width and the
 * collisions are untouched); most reversed into the bays as Japan parks, lamps off, no driver, no club flag.
 *
 * They are pixel art like the race's cars: the car layer draws them in its second pass, in slots of their own
 * (car-layer.ts), so the
 * same car stages paint, outline and letter them, the street lamps rim them, the rain beads their glass and the contact
 * shadows ground them; the reflections mirror their bodies. Their tail lamps carry no `TailightFrame` material, so the
 * stages and the export see no lamp: nothing glows and no streak is laid (the one owner of a lamp's reflection is
 * a lit lamp's streak). The pixel and clean pictures draw no parked cars (`update` with no layout hides them all).
 *
 * Each kind's car is built once (period-cars/model.ts) and merged into one mesh per material; each of the parked slots
 * keeps one instance per kind it has shown (its own paint), so the frame loop only moves, shows and hides them.
 */
export * from './parked-spots';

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

/** The kinds a race body builds; the rest (parked-bodies.ts) wear the kei car's materials (its programs). */
const bodyOf = (kind: ParkedKind) => kind in KIND_BODY ? KIND_BODY[kind as keyof typeof KIND_BODY] : null;
/** The cream of a scooter's leg shield. */
const SHIELD = '#e6dfc8';

function kindBuild(kind: ParkedKind): CarBuild {
  const body = bodyOf(kind) ?? 'hibari', build = stockBuild(0, body);
  // Taxis, the family saloon and the work vehicles ride on steel wheels; a taxi's second tone is set per car (the white is a stand-in).
  const steel = kind === 'taxi' || kind === 'saloon' || !bodyOf(kind);
  return steel ? { ...build, wheels: 'steel', wheelColour: 'silver', lower: kind === 'taxi' ? 'white' : build.lower } : build;
}

/** A built car's materials by piece (its meshes are named after them: model.ts `${body} ${piece}`, `Wheel ${piece}`). */
function materialsOf(group: THREE.Object3D): BodyMaterials {
  const found: BodyMaterials = {};
  group.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const piece = mesh.name.split(' ').at(-1) as keyof BodyMaterials, material = mesh.material as THREE.MeshStandardMaterial;
    if (piece === 'head') found.headLens ??= material;
    else if (piece === 'tail') found.tailLens ??= material;
    else found[piece] ??= material;
  });
  return found;
}

/** Build a kind's car once and merge it (lamps unlit and unnamed for the car stages, no flag, emblem or driver). */
function buildTemplate(kind: ParkedKind): KindTemplate {
  const body = bodyOf(kind), build = kindBuild(kind), model = createPeriodCar(body ?? 'hibari', build, { plate: plateTexture() }, HOOKS);
  let group = model.group;
  if (!body) {
    // Third pass: a kei truck, a van or a scooter in the kei car's materials (the donor itself is never shown).
    const materials = materialsOf(model.group);
    if (kind === 'scooter') (materials.lower as THREE.MeshStandardMaterial | undefined)?.color.set(SHIELD);
    group = kind === 'keitruck' ? buildKeiTruck(materials) : kind === 'van' ? buildVan(materials) : buildScooter(materials);
  }
  if (kind === 'taxi') {
    // The roof sign (andon): a cream box with the company's band, unlit while parked.
    group.updateMatrixWorld(true);
    const top = new THREE.Box3().setFromObject(group).max.y, cabin = BODY_SPECS[KIND_BODY.taxi].cabin, z = (cabin.roofFront + cabin.roofRear) / 2;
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
  // A scooter's leg shield keeps its cream; a work vehicle is one colour.
  return { parts, tyres: (group.userData.tyreContacts as number[][]).map(t => t.slice()), model,
    lowerFollows: kind === 'scooter' ? false : !body || buildColours(build).lower === null };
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
      // Each kind present is built at the course's start, not in a race frame, with one car of it (hidden) in the scene:
      // the course's shader warm-up compiles its programs (round 27 third pass: Kyoto's first saloon, 13% into the
      // lap, compiled four mid-race).
      for (const spot of this.spots) if (!this.templates.has(spot.kind)) { this.templates.set(spot.kind, buildTemplate(spot.kind)); this.instance(0, spot.kind); }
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
    instance.group.position.set(spot.x, spot.y, spot.z); instance.group.rotation.set(spot.pitch ?? 0, spot.yaw, 0, 'YXZ');
    instance.paint.color.set(spot.paint);
    if (spot.lower) instance.lower.color.set(spot.lower);
    else if (this.templates.get(spot.kind)!.lowerFollows) instance.lower.color.set(spot.paint);
    glowFrom(instance.paint, parkedCars.glow); glowFrom(instance.lower, parkedCars.glow);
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
    parkedCars.paints.push(paint); if (lower !== paint) parkedCars.paints.push(lower);
    const instance = { group, paint, lower, release };
    this.instances[slot]!.set(kind, instance);
    return instance;
  }

  dispose(): void {
    for (const slot of this.instances) for (const instance of slot.values()) {
      instance.release(); instance.paint.dispose(); if (instance.lower !== instance.paint) instance.lower.dispose();
    }
    for (const slot of this.instances) for (const instance of slot.values()) {
      for (const paint of [instance.paint, instance.lower]) { const at = parkedCars.paints.indexOf(paint); if (at >= 0) parkedCars.paints.splice(at, 1); }
    }
    for (const template of this.templates.values()) { for (const part of template.parts) part.geometry.dispose(); template.model.dispose?.(); }
    this.templates.clear();
    for (let i = 0; i < PARKED_SLOTS; i++) { parkedCars.objects[i] = null; parkedCars.colours[i] = null; }
    parkedCars.version++;
  }
}
