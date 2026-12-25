import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildColours, stockBuild, type CarBuild } from '../../car-builds';
import { addDissolve, carNight } from '../asset-car';
import type { CarModel } from '../car';
import { BODY_SPECS } from '../period-cars/bodies';
import { createPeriodCar } from '../period-cars/model';
import type { PeriodCityLayout } from '../period-city/layout';
import { LIGHT_EARLY_OUT_KEY } from '../spotlight-shading';
import { buildKeiTruck, buildScooter, buildVan, type BodyMaterials } from './parked-bodies';
import { isPlate, letterPlate, PLATE_VARIANTS, PlateAtlas, type PlateRegion } from './parked-plates';
import { loadTaxi, TaxiRank } from './parked-taxi';
import { glowFrom, KIND_BODY, PARKED_SLOTS, PARKED_VIEW_MARGIN, parkedCars, parkedSpots, wantedSpots, type ParkedKind, type ParkedSpot, type RoadsidePost } from './parked-spots';

/**
 * Round 27 (CARS): the real picture's parked cars. The period city's monthly car parks (buildings.ts `parking`: painted
 * bays behind a chain, set back from the kerb) hold period cars of invented marques in civilian paint: family saloons,
 * hatchbacks, small kei cars, now and then a coupe, kei trucks, delivery vans and taxis in their companies' two tones with
 * the roof sign; houses park in their yards, offices and hotels on their forecourts (taxis wait at hotels and stations),
 * shops stand a scooter or a delivery by the door (parked-spots.ts). Never on the road (the driven width and the
 * collisions are untouched); most reversed into the bays as Japan parks, lamps off, no driver, no club flag.
 *
 * They are pixel art like the race's cars: the car layer draws them as its scenery (car-layer.ts), so the same car stages
 * paint and outline them, the street lamps rim them, the rain beads their glass and the contact shadows ground them; the
 * reflections mirror their bodies. Their tail lamps carry no `TailightFrame` material, so the stages and the export see
 * no lamp: nothing glows and no streak is laid (the one owner of a lamp's reflection is a lit lamp's streak). The pixel
 * and clean pictures draw no parked cars (`update` with no layout hides them all).
 *
 * Each kind's car is built once (period-cars/model.ts) and merged into one mesh per material. Fifth pass: those parts
 * are drawn by batched meshes, one per material group for every shown car of every kind (a part's colour, roughness and
 * metalness ride on its vertices, a car's paint and lower tone on its instance), so the shown cars cost the same few draws
 * in each pass however many there are (the fourth pass drew each car's 11 to 20 meshes apiece in the car layer, the
 * reflection probe and the shadow map). Each slot keeps a stand-in per kind it has shown (no drawn mesh: the car's
 * boxes, frame and tyre contacts) for the car layer and the contact shadows. Only the cars in the last frame's view
 * (PARKED_VIEW_MARGIN beyond it) are drawn; with none in it, nothing is.
 */
export * from './parked-spots';

/** A kind's car merged into one mesh per material: the parts its batches are made of. */
interface KindPart { readonly geometry: THREE.BufferGeometry; readonly material: THREE.Material; readonly role: 'paint' | 'lower' | 'shared'; readonly shadow: boolean; readonly order: number }
interface KindTemplate {
  readonly parts: KindPart[];
  readonly tyres: number[][];
  readonly model: CarModel;
  /** The lower tone is the paint's own (the body's scheme paints it all one colour). */
  readonly lowerFollows: boolean;
  /** The stand-in's boxes (car-local, as 2-point geometries): its opaque parts' and its glass's. */
  readonly boxes: readonly [THREE.BufferGeometry, THREE.BufferGeometry];
  /** Its parts' bounding sphere (car-local), for the view cull. */
  readonly sphere: THREE.Sphere;
}

/**
 * A batched mesh drawing one material group of every shown car: `ids` each kind's geometry in it (none: the kind has no
 * part in the group; the number plates' group: one per registration); instance k is slot k's car. `tint`: the instance colour is the car's paint or lower tone (else
 * white, the parts' own colours on their vertices).
 */
interface Batch {
  readonly mesh: THREE.BatchedMesh;
  readonly ids: ReadonlyMap<ParkedKind, readonly number[]>;
  readonly tint: 'paint' | 'lower' | null;
  readonly texture: THREE.DataTexture | null;
  readonly release: () => void;
}

const LAMP_LENSES = new Set(['LampCovers', 'Indicator', 'Reverse']);
const HOOKS = { dissolve: addDissolve, night: () => () => {}, parked: true };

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

/** A box as a 2-point geometry (its bounding box is the box): what a stand-in's measured meshes carry. */
function boxGeometry(box: THREE.Box3): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z], 3));
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return geometry;
}

/** Build a kind's car once and merge it (lamps unlit and unnamed for the car stages, no flag, emblem or driver). */
function buildTemplate(kind: ParkedKind, plate: THREE.Texture | undefined): KindTemplate {
  const body = bodyOf(kind), build = kindBuild(kind), model = createPeriodCar(body ?? 'hibari', build, { plate }, HOOKS);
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
  const parts: KindPart[] = [];
  const opaque = new THREE.Box3(), glass = new THREE.Box3();
  for (const bucket of buckets.values()) {
    const geometry = mergeGeometries(bucket.geometries, false);
    for (const g of bucket.geometries) g.dispose();
    if (!geometry) continue;
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    (bucket.material.transparent ? glass : opaque).union(geometry.boundingBox!);
    const name = bucket.material.name;
    parts.push({ geometry, material: bucket.material, role: name === 'Primary' ? 'paint' : name === 'Secondary' ? 'lower' : 'shared', shadow: bucket.shadow, order: bucket.order });
  }
  const sphere = new THREE.Sphere();
  new THREE.Box3().copy(opaque).union(glass).getBoundingSphere(sphere);
  // A scooter's leg shield keeps its cream; a work vehicle is one colour.
  return { parts, tyres: (group.userData.tyreContacts as number[][]).map(t => t.slice()), model,
    lowerFollows: kind === 'scooter' ? false : !body || buildColours(build).lower === null,
    boxes: [boxGeometry(opaque), boxGeometry(glass.isEmpty() ? opaque : glass)], sphere };
}

/** A copy of a material that compiles to the same program (three's clone drops the compile hook). */
function paintCopy(material: THREE.Material): THREE.MeshStandardMaterial {
  const copy = material.clone() as THREE.MeshStandardMaterial;
  copy.onBeforeCompile = material.onBeforeCompile; copy.customProgramCacheKey = material.customProgramCacheKey;
  return copy;
}

/** A material's id (three's sort key for opaque draws). */
const idOf = (material: THREE.Material) => (material as unknown as { readonly id: number }).id;
/** The program's own key (the spotlight early-out's suffix, added once a material is drawn, left out). */
const programKey = (material: THREE.Material) => material.customProgramCacheKey().split(`:${LIGHT_EARLY_OUT_KEY}`).join('');
/** The textures a material samples (by id): parts that differ in one never share a batch. */
const MAPS = ['map', 'lightMap', 'aoMap', 'emissiveMap', 'bumpMap', 'normalMap', 'displacementMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'envMap',
  'clearcoatMap', 'clearcoatRoughnessMap', 'clearcoatNormalMap', 'iridescenceMap', 'iridescenceThicknessMap', 'sheenColorMap', 'sheenRoughnessMap',
  'specularIntensityMap', 'specularColorMap', 'transmissionMap', 'thicknessMap', 'anisotropyMap'] as const;
/** The settings two materials must share to draw in one batch: all but the colour, roughness and metalness (and an opaque part's side). */
const SETTINGS = ['type', 'transparent', 'opacity', 'depthWrite', 'depthTest', 'depthFunc', 'blending', 'alphaTest', 'alphaToCoverage', 'premultipliedAlpha',
  'colorWrite', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'dithering', 'flatShading', 'fog', 'toneMapped', 'vertexColors', 'wireframe',
  'envMapIntensity', 'normalScale', 'bumpScale', 'aoMapIntensity', 'lightMapIntensity', 'clearcoat', 'clearcoatRoughness', 'ior', 'reflectivity',
  'specularIntensity', 'specularColor', 'sheen', 'sheenColor', 'sheenRoughness', 'transmission', 'thickness', 'attenuationDistance', 'attenuationColor',
  'iridescence', 'iridescenceIOR', 'iridescenceThicknessRange', 'anisotropy', 'anisotropyRotation', 'dispersion'] as const;

/**
 * A part's material group. The paint's compile hook draws its stripes and bonnet from uniforms of each kind's own, so
 * those (none on a parked car) join the key: a batch shares one material's.
 */
function groupKey(part: KindPart): string {
  const material = part.material as THREE.MeshPhysicalMaterial & Record<string, unknown>;
  const value = (v: unknown) => v && typeof v === 'object' && 'toArray' in v ? (v as { toArray(): number[] }).toArray().join(',') : String(v);
  const settings = SETTINGS.map(name => value(material[name]));
  const maps = MAPS.map(name => (material[name] as THREE.Texture | null | undefined)?.id ?? '');
  const emitted = value(material.emissive.clone().multiplyScalar(material.emissiveIntensity));
  // A part with its own colours or roughness maps keeps its uniforms (a batch carries them on its vertices).
  const own = part.role !== 'shared' || material.vertexColors || material.roughnessMap || material.metalnessMap
    ? [material.roughness, material.metalness, part.role === 'shared' ? value(material.color) : ''] : [];
  const hooked = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '', fragmentShader: '' };
  (material.onBeforeCompile as (shader: unknown, renderer: unknown) => void)(hooked, null);
  const stripes = ['soraStripe', 'soraBonnetOn'].map(name => value(hooked.uniforms[name]?.value));
  return [part.role, programKey(material), material.transparent ? material.side : 'opaque', ...settings, ...maps, emitted, ...own, ...stripes,
    part.shadow, part.order].join('|');
}

/** The night glow of a tinted batch: its emissive (setParkedGlow: the share, white) in each car's own colour. */
function addGlow(material: THREE.Material): void {
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n#ifdef USE_COLOR_ALPHA\n\ttotalEmissiveRadiance *= vColor.rgb;\n#endif');
  };
  material.customProgramCacheKey = function () { return `${key.call(this)}|sora-parked-glow-v1`; };
}

/** A part's faces drawn both ways (a two-sided opaque part in a one-sided batch: the back faces wound and lit as front ones). */
function reversed(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const copy = geometry.clone();
  for (const attribute of Object.values(copy.attributes) as THREE.BufferAttribute[]) {
    const a = attribute.array, size = attribute.itemSize;
    for (let v = 0; v + 2 < attribute.count; v += 3) for (let c = 0; c < size; c++) {
      const i = (v + 1) * size + c, j = (v + 2) * size + c, t = a[i]!; a[i] = a[j]!; a[j] = t;
    }
  }
  const normal = copy.attributes.normal!.array;
  for (let i = 0; i < normal.length; i++) normal[i] = -normal[i]!;
  return copy;
}

const WHITE = new THREE.Color(1, 1, 1);
/** A stand-in's measured meshes: never drawn (no layer), their geometries the boxes. */
let standIns: readonly [THREE.Material, THREE.Material] | null = null;
/**
 * Made at the first stand-in, not at load: a three object made takes four of Math.random's numbers for its uuid, and the
 * old pictures (no parked car) must draw from the same numbers as before.
 */
const standInMaterials = () => standIns ??= [
  new THREE.MeshBasicMaterial({ name: 'SORA parked stand-in', visible: false }),
  new THREE.MeshBasicMaterial({ name: 'SORA parked stand-in glass', visible: false, transparent: true }),
];

type PartGroup = { tint: 'paint' | 'lower' | null; parts: { kind: ParkedKind; part: KindPart }[] };
/** Whether a group's parts differ in colour (a shared group's: a tinted one's is its car's) or in finish. */
function variety(group: PartGroup): { varyColour: boolean; varyFinish: boolean } {
  const all = group.parts.map(entry => entry.part.material as THREE.MeshStandardMaterial), first = all[0]!;
  return {
    varyColour: group.tint === null && all.some(m => !m.color.equals(first.color)),
    varyFinish: all.some(m => m.roughness !== first.roughness || m.metalness !== first.metalness),
  };
}
/** What a group's batch compiles to: its material's program, with the colours and finishes it carries on its vertices. */
function programOf(group: PartGroup): string {
  const material = group.parts[0]!.part.material as THREE.MeshStandardMaterial & Record<string, unknown>, { varyColour, varyFinish } = variety(group);
  return [programKey(material), group.tint ?? '', varyColour, varyFinish, ...MAPS.map(name => material[name] ? name : '')].join('|');
}

/**
 * The order the batches are made in, so their materials' ids (three's sort key for opaque draws) draw them in it: the
 * shared parts' batches first, then the paint's, then the lower tone's (as a car's own paint copies, made after its kind's
 * parts, drew). Fifth pass: among them the batches that compile to one program follow each other (in the order of its
 * first part), so the draws switch program as seldom as they can. Exported for tests.
 */
export function batchOrder<T extends PartGroup & { first: number }>(groups: readonly T[]): T[] {
  const programs = new Map<string, number>();
  for (const group of [...groups].sort((a, b) => a.first - b.first)) {
    const program = programOf(group);
    if (!programs.has(program)) programs.set(program, group.first);
  }
  const tint = (group: PartGroup) => group.tint === 'paint' ? 1 : group.tint === 'lower' ? 2 : 0;
  return [...groups].sort((a, b) => tint(a) - tint(b) || programs.get(programOf(a))! - programs.get(programOf(b))! || a.first - b.first);
}

/** One material group's batch: each kind's parts in it merged (in the order they drew), on a copy of the group's material. */
function buildBatch(group: PartGroup): Batch {
  const first = group.parts[0]!.part.material as THREE.MeshStandardMaterial;
  const shared = group.tint === null;
  const all = group.parts.map(entry => entry.part.material as THREE.MeshStandardMaterial);
  const { varyColour, varyFinish } = variety(group);
  // The roughness (green) and metalness (blue) of each finish, one texel apiece, read by the parts' second uv.
  const finishes: [number, number][] = [];
  const finishOf = (m: THREE.MeshStandardMaterial) => {
    let at = finishes.findIndex(([r, k]) => r === m.roughness && k === m.metalness);
    if (at < 0) { at = finishes.length; finishes.push([m.roughness, m.metalness]); }
    return at;
  };
  if (varyFinish) for (const m of all) finishOf(m);
  const byKind: [ParkedKind, THREE.BufferGeometry][] = [], lettered = all.some(isPlate);
  for (const kind of new Set(group.parts.map(entry => entry.kind))) for (let variant = 0; variant < (lettered ? PLATE_VARIANTS : 1); variant++) {
    const pieces: THREE.BufferGeometry[] = [];
    // Three drew a car's opaque parts in their materials' order: the merged triangles keep it.
    const parts = group.parts.filter(entry => entry.kind === kind).map(entry => entry.part).sort((a, b) => idOf(a.material) - idOf(b.material));
    for (const part of parts) {
      const material = part.material as THREE.MeshStandardMaterial, piece = part.geometry.clone(), count = piece.attributes.position!.count;
      if (isPlate(material)) letterPlate(piece, kind, variant);
      if (varyColour) {
        const colour = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) colour.set([material.color.r, material.color.g, material.color.b], i * 3);
        piece.setAttribute('color', new THREE.BufferAttribute(colour, 3));
      }
      if (varyFinish) {
        const u = (finishOf(material) + .5) / finishes.length, uv = new Float32Array(count * 2);
        for (let i = 0; i < count; i++) { uv[i * 2] = u; uv[i * 2 + 1] = .5; }
        piece.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
      }
      pieces.push(piece);
      if (!material.transparent && material.side === THREE.DoubleSide) pieces.push(reversed(piece));
    }
    const merged = mergeGeometries(pieces, false);
    for (const piece of pieces) piece.dispose();
    byKind.push([kind, merged]);
  }
  let vertices = 0;
  for (const [, geometry] of byKind) vertices += geometry.attributes.position!.count;
  const material = paintCopy(first);
  material.name = `SORA parked ${[...new Set(all.map(m => m.name))].join('+')}`;
  if (!first.transparent) material.side = THREE.FrontSide;
  let texture: THREE.DataTexture | null = null;
  if (varyColour || !shared) { material.color.setRGB(1, 1, 1); material.vertexColors = varyColour; }
  if (varyFinish) {
    const data = new Float32Array(finishes.length * 4);
    finishes.forEach(([roughness, metalness], i) => data.set([0, roughness, metalness, 1], i * 4));
    texture = new THREE.DataTexture(data, finishes.length, 1, THREE.RGBAFormat, THREE.FloatType);
    texture.name = 'SORA parked finishes';
    texture.magFilter = texture.minFilter = THREE.NearestFilter; texture.generateMipmaps = false; texture.channel = 1; texture.needsUpdate = true;
    material.roughness = 1; material.metalness = 1; material.roughnessMap = texture; material.metalnessMap = texture;
  }
  if (!shared) addGlow(material);
  const mesh = new THREE.BatchedMesh(PARKED_SLOTS, vertices, 0, material);
  mesh.name = material.name;
  const ids = new Map<ParkedKind, number[]>();
  for (const [kind, geometry] of byKind) { ids.set(kind, [...ids.get(kind) ?? [], mesh.addGeometry(geometry)]); geometry.dispose(); }
  const someId = ids.values().next().value![0]!;
  for (let k = 0; k < PARKED_SLOTS; k++) { mesh.addInstance(someId); mesh.setVisibleAt(k, false); if (!shared) mesh.setColorAt(k, WHITE); }
  const part = group.parts[0]!.part;
  mesh.castShadow = part.shadow; mesh.receiveShadow = true; mesh.renderOrder = part.order;
  // The bounds are the shown instances' (ParkedCars.bound); a hidden one never widens them.
  mesh.boundingBox = new THREE.Box3(); mesh.boundingSphere = new THREE.Sphere();
  mesh.visible = false; mesh.matrixAutoUpdate = false;
  // An opaque batch draws its shown cars (those in view: ParkedCars.cull) in every pass as they stand, so three skips its
  // walk of the instances, the sort and the upload of their order in each pass until a car comes or goes. The glass
  // still sorts its cars by distance, as three sorted their own meshes.
  if (!material.transparent) { mesh.perObjectFrustumCulled = false; mesh.sortObjects = false; }
  const release = shared ? () => {} : carNight([material], []);
  if (!shared) { parkedCars.paints.push(material); glowFrom(material, parkedCars.glow); }
  return { mesh, ids, tint: group.tint, texture, release };
}

export class ParkedCars {
  readonly posts: RoadsidePost[] = [];
  /** Holds the stand-ins and the batches (`drawn`; the group itself stays visible). */
  readonly group = new THREE.Group();
  /**
   * The batches: what draws the shown cars (parkedCars.drawn; hidden while none is shown). Made with the first batches,
   * so the old pictures (no parked car) make no three object more than before (standInMaterials).
   */
  private drawn: THREE.Group | null = null;
  private batches: Batch[] = [];
  private readonly templates = new Map<ParkedKind, KindTemplate>();
  /** Each slot's stand-in per kind it has shown. */
  private readonly instances: Map<ParkedKind, THREE.Group>[] = Array.from({ length: PARKED_SLOTS }, () => new Map());
  private readonly slotSpot: (ParkedSpot | null)[] = new Array(PARKED_SLOTS).fill(null);
  private readonly wanted: (ParkedSpot | null)[] = new Array(PARKED_SLOTS).fill(null);
  /** Each slot's car drawn this frame (shown, in the view). */
  private readonly drawnSlot: boolean[] = new Array(PARKED_SLOTS).fill(false);
  private readonly centres = Array.from({ length: PARKED_SLOTS }, () => new THREE.Vector3());
  private readonly radii = new Array<number>(PARKED_SLOTS).fill(0);
  private layout: PeriodCityLayout | null = null;
  private spots: ParkedSpot[] = [];
  /** Each spot's registration: its count among the course's vehicles of its kind. */
  private readonly registrations = new Map<ParkedSpot, number>();
  private plates: PlateAtlas | null = null;
  private readonly frustum = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere();
  private readonly box = new THREE.Box3();
  private readonly colour = new THREE.Color();

  private rank: TaxiRank | null = null;
  private request: AbortController | null = null;

  constructor(private readonly taxiLoader = loadTaxi) {
    this.group.name = 'SORA real parked cars';
  }

  /** Keep ordinary saloons while the optional, more detailed rank is on its way. */
  private prepareRank(wanted: boolean) {
    if (!wanted) {
      this.request?.abort();
      this.request = null;
      this.rank?.dispose();
      this.rank = null;
    } else if (!this.request && (this.taxiLoader !== loadTaxi || typeof window !== 'undefined')) {
      const { signal } = this.request = new AbortController();
      this.taxiLoader(signal).then(geometry => {
        if (signal.aborted) { geometry.dispose(); return; }
        try { this.rank = new TaxiRank(geometry); }
        catch (error) { geometry.dispose(); throw error; }
        // Parked taxis stay fixed to the street, so the world's temporal
        // resolve can integrate the fine chrome and grille between frames.
        this.group.add(this.rank.mesh);
      }).catch(error => {
        if (!signal.aborted) console.warn('Using saloon taxis', error);
      });
    }
  }

  private drawnGroup(): THREE.Group {
    if (!this.drawn) {
      const drawn = this.drawn = new THREE.Group();
      drawn.name = 'SORA real parked cars (drawn)'; drawn.visible = false; drawn.matrixAutoUpdate = false;
      this.group.add(drawn);
      parkedCars.drawn = drawn;
    }
    return this.drawn;
  }

  /** The course's parked cars near `progress` (the player's); `layout` null (another picture, no city) hides them all. */
  update(layout: PeriodCityLayout | null, progress: number, region: PlateRegion = 'tokyo'): void {
    let changed = false;
    if (layout !== this.layout) {
      for (let i = 0; i < PARKED_SLOTS; i++) if (this.slotSpot[i]) { this.show(i, null); changed = true; }
      this.layout = layout;
      this.spots = layout ? parkedSpots(layout, this.posts) : [];
      this.registrations.clear();
      const counts = new Map<ParkedKind, number>();
      for (const { kind } of this.spots) counts.set(kind, 0);
      for (const spot of this.spots) { const n = counts.get(spot.kind)!; this.registrations.set(spot, n); counts.set(spot.kind, n + 1); }
      if (this.spots.length) (this.plates ??= new PlateAtlas()).letter(region);
      // Each kind present is built at the course's start, not in a race frame, and its parts are in the batches (in the
      // scene, hidden): the course's shader warm-up compiles their programs (round 27 third pass: Kyoto's first saloon,
      // 13% into the lap, compiled four mid-race).
      const kinds = [...new Set(this.spots.map(spot => spot.kind))].sort();
      for (const kind of kinds) if (!this.templates.has(kind)) this.templates.set(kind, buildTemplate(kind, this.plates?.texture));
      this.rebuild(kinds);
      this.prepareRank(kinds.includes('taxi'));
    }
    const wanted = this.wanted;
    if (layout && this.spots.length) wantedSpots(this.spots, layout.course.length, layout.course.circuit, progress, wanted);
    else wanted.fill(null);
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
    changed ||= this.rank?.readyToSwap ?? false;
    this.cull(changed);
    if (changed) parkedCars.version++;
  }

  /** Draws the shown cars in the last frame's view (all of them before there is one); none at all while none is wanted. */
  private cull(changed: boolean): void {
    const known = parkedCars.viewKnown;
    if (known) this.frustum.setFromProjectionMatrix(this.matrix.fromArray(parkedCars.view));
    let moved = changed;
    for (let i = 0; i < PARKED_SLOTS; i++) {
      const spot = this.slotSpot[i];
      let show = spot !== null;
      if (show && known) { this.sphere.set(this.centres[i]!, this.radii[i]! + PARKED_VIEW_MARGIN); show = this.frustum.intersectsSphere(this.sphere); }
      if (show === this.drawnSlot[i] && !(spot?.kind === 'taxi' && this.rank?.readyToSwap)) continue;
      this.drawnSlot[i] = show; moved = true;
      const standIn = spot ? this.instances[i]!.get(spot.kind) : undefined;
      if (standIn) standIn.visible = show;
      const ordinary = show && spot !== null && !(spot.kind === 'taxi' && this.rank);
      for (const batch of this.batches) batch.mesh.setVisibleAt(i, ordinary && batch.ids.has(spot.kind));
    }
    if (moved) for (const batch of this.batches) this.bound(batch);
    this.rank?.update(this.slotSpot, this.drawnSlot, moved);
    let any = false;
    for (const batch of this.batches) any ||= batch.mesh.visible;
    if (this.drawn) this.drawn.visible = any && parkedCars.ladder && parkedCars.wanted;
  }

  /** A batch's bounds round its drawn instances (three culls the batch by them); hidden while it draws none. */
  private bound(batch: Batch): void {
    const mesh = batch.mesh, box = mesh.boundingBox!, sphere = mesh.boundingSphere!;
    box.makeEmpty(); sphere.makeEmpty();
    for (let i = 0; i < PARKED_SLOTS; i++) {
      if (!mesh.getVisibleAt(i)) continue;
      const id = mesh.getGeometryIdAt(i);
      mesh.getMatrixAt(i, this.matrix);
      box.union(mesh.getBoundingBoxAt(id, this.box)!.applyMatrix4(this.matrix));
      sphere.union(mesh.getBoundingSphereAt(id, this.sphere)!.applyMatrix4(this.matrix));
    }
    mesh.visible = !box.isEmpty();
  }

  private show(slot: number, spot: ParkedSpot | null): void {
    const old = this.slotSpot[slot];
    // Only the slots' stand-ins are in the scene (the frame's matrix walk visits nothing else of the parked cars).
    if (old) { const standIn = this.instances[slot]!.get(old.kind)!; standIn.visible = false; this.group.remove(standIn); }
    this.slotSpot[slot] = spot;
    this.drawnSlot[slot] = false;
    for (const batch of this.batches) batch.mesh.setVisibleAt(slot, false);
    parkedCars.objects[slot] = null; parkedCars.colours[slot] = null;
    if (!spot) return;
    const standIn = this.instance(slot, spot.kind), template = this.templates.get(spot.kind)!;
    this.group.add(standIn);
    standIn.position.set(spot.x, spot.y, spot.z); standIn.rotation.set(spot.pitch ?? 0, spot.yaw, 0, 'YXZ');
    standIn.updateMatrix(); standIn.updateMatrixWorld();
    this.centres[slot]!.copy(template.sphere.center).applyMatrix4(standIn.matrix); this.radii[slot] = template.sphere.radius;
    for (const batch of this.batches) {
      const ids = batch.ids.get(spot.kind);
      if (!ids) continue;
      batch.mesh.setGeometryIdAt(slot, ids[this.registrations.get(spot)! % ids.length]!);
      batch.mesh.setMatrixAt(slot, standIn.matrix);
      if (batch.tint === 'paint') batch.mesh.setColorAt(slot, this.colour.set(spot.paint));
      else if (batch.tint === 'lower') {
        const lower = template.parts.find(part => part.role === 'lower')!.material as THREE.MeshStandardMaterial;
        batch.mesh.setColorAt(slot, spot.lower ? this.colour.set(spot.lower) : template.lowerFollows ? this.colour.set(spot.paint) : lower.color);
      }
    }
    parkedCars.objects[slot] = standIn; parkedCars.colours[slot] = spot.paint;
  }

  /** Slot `slot`'s stand-in for `kind`: the car's frame, tyre contacts and boxes (its measured meshes are never drawn). */
  private instance(slot: number, kind: ParkedKind): THREE.Group {
    const known = this.instances[slot]!.get(kind);
    if (known) return known;
    const template = this.templates.get(kind)!;
    const group = new THREE.Group(); group.name = `SORA parked ${kind} ${slot}`;
    group.matrixAutoUpdate = false;
    const [opaque, glass] = standInMaterials();
    for (const [geometry, material] of [[template.boxes[0], opaque], [template.boxes[1], glass]] as const) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.layers.disableAll(); mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    group.userData.tyreContacts = template.tyres.map(t => t.slice());
    group.visible = false;
    this.instances[slot]!.set(kind, group);
    return group;
  }

  /** The batches for the course's kinds (each material group of their parts), in the order three drew the parts. */
  private rebuild(kinds: readonly ParkedKind[]): void {
    this.disposeBatches();
    const groups = new Map<string, { tint: 'paint' | 'lower' | null; parts: { kind: ParkedKind; part: KindPart }[]; first: number }>();
    for (const kind of kinds) for (const part of this.templates.get(kind)!.parts) {
      const key = groupKey(part);
      let group = groups.get(key);
      if (!group) groups.set(key, group = { tint: part.role === 'shared' ? null : part.role, parts: [], first: Infinity });
      group.parts.push({ kind, part });
      group.first = Math.min(group.first, idOf(part.material));
    }
    for (const group of batchOrder([...groups.values()])) {
      const batch = buildBatch(group);
      this.batches.push(batch);
      this.drawnGroup().add(batch.mesh);
    }
  }

  private disposeBatches(): void {
    for (const batch of this.batches) {
      batch.release();
      const material = batch.mesh.material as THREE.Material, at = parkedCars.paints.indexOf(material as THREE.MeshStandardMaterial);
      if (at >= 0) parkedCars.paints.splice(at, 1);
      this.drawn?.remove(batch.mesh);
      batch.mesh.dispose(); material.dispose(); batch.texture?.dispose();
    }
    this.batches = [];
    if (this.drawn) this.drawn.visible = false;
  }

  dispose(): void {
    this.prepareRank(false);
    this.disposeBatches();
    for (const template of this.templates.values()) {
      for (const part of template.parts) part.geometry.dispose();
      for (const box of template.boxes) box.dispose();
      template.model.dispose?.();
    }
    this.templates.clear();
    this.plates?.dispose(); this.plates = null;
    for (let i = 0; i < PARKED_SLOTS; i++) { parkedCars.objects[i] = null; parkedCars.colours[i] = null; }
    if (this.drawn && parkedCars.drawn === this.drawn) parkedCars.drawn = null;
    parkedCars.version++;
  }
}
