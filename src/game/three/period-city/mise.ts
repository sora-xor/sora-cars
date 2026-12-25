import * as THREE from 'three';
import { FrontageCards, FrontageInstances } from './frontage-mesh';
import { bakedEnamel, decodeModel } from './baked-model';
import { prepareShopDepth, prepareShopFaces, prepareStreetInstances, simplifierReady, streetTriangles, useStreetInstances } from './street-detail';
import { distantChochin } from './chochin';
import { CityMeshBuilder } from './geometry';
import { hamletLanding, type GroundSampler } from './forecourts';
import type { PeriodCityLayout, PeriodLot } from './layout';
import { buildingFinish, displayGlass, shopDoors, windowPanes } from './omote';
import { facadeShadows } from '../real/facade-shadows';
import { isRealPicture } from '../graphics';
import { photoCourse } from '../real/photo-course';
import { contactPaint, contacts, distantFitting, gardenFinish, pavement, streetside } from './kasumi';
import { merchantFinish } from './sakagura';

import { isStore, streetShop, storefronts } from './shoten';
import { cornerShops, cornerShop, shopCentres } from './machikado';

const rooms = [...storefronts, ...cornerShops, 'diner', 'kissa', 'tea', 'yaoya', 'sakaya', 'books', 'shashin', 'shutter'] as const;
export const closeCounters = [...storefronts, 'books', 'shashin', 'diner', 'kissa', 'tea', 'yaoya'] as const;
const detailed: ReadonlySet<string> = new Set(closeCounters);
const supper = ['sushi', 'yakitori', 'soba'] as const;
const stores = [...supper, 'ceramics', 'inn', 'kimono', 'electronics', 'barber', 'records', 'clocks', 'pharmacy'] as const;
const halls = ['lobby', 'counter', 'atelier', 'bunko', 'lounge'] as const;
const tall: ReadonlySet<string> = new Set(halls);
const pots = ['azalea', 'aspidistra', 'bonsai'] as const;
const buildings = [...stores, ...halls, 'kawara', 'tenant', 'genkan', 'jitensha', 'kanban', 'chochin', 'denwa', ...pots] as const;
const shopModels = [...rooms, 'koshi', 'sash', 'unit', 'light', 'blind', 'chaya', ...buildings, ...pavement] as const;
const alley: ReadonlySet<string> = new Set([...supper, 'chochin', 'kanban']);
const architecture: ReadonlySet<string> = new Set([...buildings, ...cornerShops]);
type Room = typeof rooms[number] | typeof stores[number] | typeof halls[number];
type Model = typeof shopModels[number];
type Shapes = ReadonlyMap<Model, THREE.BufferGeometry>;

// Match goods and fittings to the signs and trade assigned to each bay.
const trades = new Map<string, Room>([
  ['ramen', 'diner'], ['soba', 'soba'], ['chinese', 'diner'], ['oden', 'diner'],
  ['sushi', 'sushi'], ['yakitori', 'yakitori'], ['tonkatsu', 'diner'], ['okonomiyaki', 'diner'],
  ['kissaten', 'kissa'], ['snack', 'kissa'],
  ['bookshop', 'books'], ['stationery', 'books'], ['cameras', 'shashin'], ['photo', 'shashin'],
  ['greengrocer', 'yaoya'], ['liquor', 'sakaya'], ['sake', 'sakaya'], ['brewery', 'sakaya'],
  ['wagashi', 'tea'], ['tea', 'tea'], ['sweets', 'tea'], ['buns', 'tea'], ['crackers', 'tea'],
  ['shutter', 'shutter'],
  ['pottery', 'ceramics'], ['souvenirs', 'ceramics'], ['kimono', 'kimono'],
  ['inn', 'inn'], ['ryotei', 'inn'], ['ochaya', 'inn'], ['townhouse', 'inn'],
  ['barber', 'barber'], ['records', 'records'],
  ['clocks', 'clocks'], ['pharmacy', 'pharmacy'],
  ['books', 'bunko'], ['lounge', 'lounge'],
  ['electronics', 'electronics'], ['reception', 'lobby'], ['hotel', 'lobby'], ['lifts', 'lobby'],
  ['bank', 'counter'], ['securities', 'counter'], ['travel', 'counter'], ['post', 'counter'],
  ['mannequins', 'atelier'], ['showroom', 'atelier'],
]);
const indigo = ['#344972', '#763839', '#385a45', '#6e3446', '#305068', '#344c4c'];

export function shopModelPath(name: string) {
  const library = isStore(name) ? 'shoten' : Object.hasOwn(shopCentres, name) ? 'machikado' : streetside.has(name) ? 'kasumi' : architecture.has(name) ? 'omote' : 'mise';
  return `assets/models/${library}/${name === 'sakaya' ? 'sakagura' : name}.glb`;
}

async function load(name: Model, signal: AbortSignal) {
  const response = await fetch(import.meta.env.BASE_URL + shopModelPath(name), { signal });
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return decodeModel(await response.arrayBuffer());
}

async function loadCounter(name: Model, signal: AbortSignal) {
  const response = await fetch(import.meta.env.BASE_URL + `assets/models/close/${name}.glb`, { signal });
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  const bytes = await response.arrayBuffer();
  signal.throwIfAborted();
  return decodeModel(bytes);
}

export class ShoppingStreet {
  private readonly controller = new AbortController();
  private readonly material;
  private readonly finishes;
  private readonly glazing;
  private readonly dining;
  private readonly merchant;
  private readonly goods;
  private readonly jackets = { value: null as THREE.Texture | null };
  private readonly labels = { value: null as THREE.Texture | null };
  private readonly handbills = { value: null as THREE.Texture | null };
  private readonly market: THREE.Material;
  private readonly prints = { value: null as THREE.Texture | null };
  private readonly foot = contactPaint();
  private readonly kerb: THREE.Material;
  private readonly silhouettes = new Map<Model, THREE.BufferGeometry>();
  private distantLamp?: THREE.BufferGeometry;
  private readonly press = { value: null as THREE.Texture | null };
  private readonly sleeves = { value: null as THREE.Texture | null };
  private readonly shapes = new Map<Model, THREE.BufferGeometry>();
  private readonly counters = new Map<Model, THREE.BufferGeometry>();
  private readonly requested = new Set<Model>();
  readonly ready: Promise<void>;
  /** Hakone, handed to each of its chunks (ShopChunk.garden). */
  private readonly snowy: boolean;

  constructor(layout: PeriodCityLayout, night: { value: number }, read = load,
    readPaper: (() => Promise<THREE.Texture>) | undefined = typeof document === 'undefined' ? undefined :
      () => new THREE.TextureLoader().loadAsync(import.meta.env.BASE_URL + 'assets/models/omote/printshop.webp'),
    readSleeves: (() => Promise<THREE.Texture>) | undefined = typeof document === 'undefined' ? undefined :
      () => new THREE.TextureLoader().loadAsync(import.meta.env.BASE_URL + 'assets/models/omote/sleeves.webp'),
    readDining: (() => Promise<THREE.Texture>) | undefined = typeof document === 'undefined' ? undefined :
      () => new THREE.TextureLoader().loadAsync(import.meta.env.BASE_URL + 'assets/models/omote/yokocho.webp'),
    readLabels: (() => Promise<THREE.Texture>) | undefined = typeof document === 'undefined' ? undefined :
      () => new THREE.TextureLoader().loadAsync(import.meta.env.BASE_URL + 'assets/models/mise/sakagura.webp'),
    readMarket: (() => Promise<THREE.Texture>) | undefined = typeof document === 'undefined' ? undefined :
      () => new THREE.TextureLoader().loadAsync(import.meta.env.BASE_URL + 'assets/models/shoten/labels.webp'),
    readJackets: (() => Promise<THREE.Texture>) | undefined = typeof document === 'undefined' ? undefined :
      () => new THREE.TextureLoader().loadAsync(import.meta.env.BASE_URL + 'assets/models/mise/hinagata.webp'),
    private readonly readCounter = read === load ? loadCounter : undefined) {
    this.material = bakedEnamel(night);
    this.kerb = gardenFinish(night);
    this.finishes = buildingFinish(night, this.press, this.sleeves);
    this.glazing = displayGlass(night);
    this.market = buildingFinish(night, this.handbills);
    this.dining = buildingFinish(night, this.prints);
    this.goods = buildingFinish(night, this.jackets);
    for (const surface of [this.material, this.finishes, this.market, this.dining, this.goods]) facadeShadows(surface);
    this.merchant = merchantFinish(night, this.labels);
    this.material.name = 'Shōtengai / shop fittings';
    const { signal } = this.controller;
    const summit = layout.street.mountainWoods === 'irohazaka';
    this.snowy = layout.street.riverside === 'hakone';
    const types = new Set(layout.lots.filter(l => l.row === 1 && !l.roadFront).map(l => l.typology));
    const names: readonly Model[] = summit ? ['tea', 'chaya', 'koshi', 'unit', 'genkan', 'kawara', 'jitensha', 'chochin', 'kanban', 'nanten', ...pots] : shopModels.filter(n => {
      if (n === 'genkan') return types.has('house');
      if (n === 'tenant') return types.has('zakkyo');
      if (tall.has(n) || n === 'electronics') return types.has('office');
      return n !== 'chaya' && n !== 'kanban';
    });
    const models = names.map(async name => {
      try {
        const geometry = await read(name, signal);
        if (signal.aborted) geometry.dispose();
        else this.shapes.set(name, geometry);
      } catch (error) {
        if (!signal.aborted) console.warn('Shop fitting unavailable', name, error);
      }
    });
    // The summit uses the tea counter labels, lantern and milk stand sheet.
    for (const [read, slot, title] of [
      [summit ? undefined : readPaper, this.press, 'offset lithographs'],
      [summit ? undefined : readSleeves, this.sleeves, 'front sleeves'],
      [summit ? undefined : readMarket, this.handbills, 'shop cards and noren'],
      [readJackets, this.jackets, 'jacket art and retail labels'],
      [readDining, this.prints, 'lanterns and menu cards'],
      [summit ? undefined : readLabels, this.labels, 'sake labels and cask wraps'],
    ] as const) {
      if (read) models.push(read().then(map => {
        if (signal.aborted) { map.dispose(); return; }
        map.name = 'Omotedōri / ' + title;
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = 4;
        slot.value = map;
      }).catch(error => {
        if (!signal.aborted) console.warn('Shop prints unavailable', title, error);
      }));
    }
    this.ready = Promise.all(models).then(async () => {
      await simplifierReady;
      if (signal.aborted) return;
      // These fittings repeat along the arcade roads. The existing front
      // cards and distant silhouettes still take over at their usual range.
      for (const key of ['inn','sushi','yakitori','kawara','chochin','ajisai','satsuki','nanten','kago','denwa','sakaya'] as const) {
        const geometry = this.shapes.get(key);
        if (geometry) prepareStreetInstances(geometry, key !== 'denwa');
      }
      // These are the largest recurring opaque casters in the shopping streets.
      for (const key of ['inn','soba','sushi','yakitori','books','jitensha','satsuki','kawara'] as const) {
        const geometry = this.shapes.get(key);
        if (geometry) prepareShopDepth(geometry);
      }
      // Rigid, single-sided facades shared across long rows of shops.
      for (const key of ['inn','soba','kimono','books','koshi','kawara'] as const) {
        const geometry = this.shapes.get(key);
        if (geometry) prepareShopFaces(geometry);
      }
      // These page atlases are bound in onBeforeCompile, so the normal map
      // walk cannot see them. The first cube face can see a shop before
      // the chase camera does. Stage its actual bindings during preparation.
      this.finishes.userData.warmTextures = [this.press.value, this.sleeves.value];
      this.dining.userData.warmTextures = [this.prints.value];
      this.market.userData.warmTextures = [this.handbills.value];
      this.merchant.userData.warmTextures = [this.labels.value];
      this.goods.userData.warmTextures = [this.jackets.value];
      for (const key of pavement) if (!signal.aborted && this.shapes.has(key))
        this.silhouettes.set(key, distantFitting(key));
      if (!signal.aborted && this.shapes.has('chochin') && this.prints.value) this.distantLamp = distantChochin();
    });
  }
  // Stream each detailed bay at most once per course. Its regular model
  // remains in use during a slow download or a failed optional request.
  private counter = (name: Model) => {
    const { signal } = this.controller;
    if (this.readCounter && !this.requested.has(name) && !signal.aborted) {
      this.requested.add(name);
      this.readCounter(name, signal).then(geometry => {
        if (signal.aborted || !geometry.index || !geometry.hasAttribute('_surface')) { geometry.dispose(); return; }
        geometry.userData.close = true;
        this.counters.set(name, geometry);
      }).catch(error => {
        if (!signal.aborted) console.warn('Close shop fitting unavailable', name, error);
      });
    }
    return this.counters.get(name);
  };
  chunk(b: CityMeshBuilder) {
    if (!this.shapes.size) return;
    b.frontage = new ShopChunk(b, this.shapes, this.material, this.finishes, this.glazing, this.dining, this.distantLamp, this.merchant, this.kerb, this.silhouettes, this.foot, this.market, this.goods, this.readCounter && this.counter);
    b.frontage.snowy = this.snowy;
    return b.frontage;
  }
  dispose() {
    this.controller.abort();
    this.shapes.forEach(geometry => geometry.dispose());
    this.shapes.clear();
    this.counters.forEach(geometry => geometry.dispose());
    this.counters.clear();
    this.requested.clear();
    this.material.dispose();
    this.finishes.dispose();
    this.glazing.dispose();
    this.distantLamp?.dispose();
    this.dining.dispose();
    this.market.dispose();
    this.foot.dispose();
    this.kerb.dispose();
    this.silhouettes.forEach(g => g.dispose());
    this.silhouettes.clear();
    this.merchant.dispose();
    this.goods.dispose();
    for (const slot of [this.press, this.sleeves, this.prints, this.labels, this.handbills, this.jackets]) {
      slot.value?.dispose();
      slot.value = null;
    }
  }
}

interface Placement {
  readonly matrix: THREE.Matrix4;
  readonly paint: THREE.Color;
  readonly position: THREE.Vector3;
  readonly far: number;
  readonly reach: number;
  readonly stacked: boolean;
  active: boolean;
  close: boolean;
  bounds?: THREE.Box3;
  worldBounds?: THREE.Box3;
  front?: boolean;
}

/** A room's front is local -Z. The footprint extends into the lot so that a change
 * of detail never alters the pavement, the plinth or the surrounding fixtures. */
export class ShopChunk {
  private groups = new Map<Model, Placement[]>();
  /** The full-width koshi already occupies the upstairs window openings.
   * Each lot's balcony is built immediately after its upper storey. */
  private lastKoshi?: PeriodLot;
  hasKoshi(lot: PeriodLot) { return this.lastKoshi === lot; }
  private readonly keepClear: { centre: THREE.Vector3; radius: number }[] = [];
  private cards?: CityMeshBuilder;
  private faces = 0;
  get fittedRooms() { return this.faces; }
  /** Hakone: its photographed course has snow on the ground (garden). */
  snowy = false;
  constructor(private b: CityMeshBuilder, private shapes: Shapes, private material: THREE.Material,
    private finishes: THREE.Material = material, private glazing?: THREE.Material,
    private dining: THREE.Material = finishes, private distantLamp?: THREE.BufferGeometry,
    private merchant: THREE.Material = material, private kerb: THREE.Material = material,
    private silhouettes?: Shapes, private foot?: THREE.Material, private market: THREE.Material = finishes,
    private goods: THREE.Material = material,
    private counter?: (key: Model) => THREE.BufferGeometry | undefined) {}

  private add(model: Model, x: number, y: number, z: number, sx: number, sy: number, sz: number,
    paint: string | THREE.Color, reach: number, far = -1, angle = 0, pitch = 0) {
    const b = this.b;
    const position = b.world(new THREE.Vector3(x, y, z));
    const axis = b.world(new THREE.Vector3(0, 0, 1)).sub(b.world(new THREE.Vector3()));
    const matrix = new THREE.Matrix4().makeRotationY(Math.atan2(axis.x, axis.z) + angle);
    if (pitch) matrix.multiply(new THREE.Matrix4().makeRotationX(pitch));
    matrix.scale(new THREE.Vector3(sx, sy, sz)).setPosition(position.x - b.originX, position.y, position.z - b.originZ);
    const list = this.groups.get(model) ?? [];
    list.push({ matrix, position, paint: new THREE.Color(paint), reach, far, active: false, close: false, stacked: model === 'kago' && y > 0 });
    this.groups.set(model, list);
  }

  room(lot: PeriodLot, trade: string, x0: number, x1: number, height: number, z: number) {
    const w = x1 - x0, shop = streetShop(trade, lot.seed, x0, w);
    const corner = cornerShop(trade, lot.seed, x0);
    let model = shop && this.shapes.has(shop) ? shop : corner && this.shapes.has(corner) ? corner : trades.get(trade);
    if ((model === 'yakitori' || model === 'soba') && !this.shapes.has(model)) model = 'diner';
    if (this.b.mute || lot.row !== 1 || !model || !this.shapes.has(model) || lot.depth < 3.1 ||
        lot.style || lot.realSign || w < 3.45 || w > 7.65 || height < 2.14 || z < 0 || z > .5) return false;
    const hall = tall.has(model);
    if (height > (hall ? 4.6 : 3.34) || (hall && height < 2.95)) return false;
    const colour = model === corner || model === shop ? (lot.seed ^ Math.imul(Math.round(x0 * 100), 0x9e3779b1)) >>> 0 : lot.seed;
    const b = this.b, ink = indigo[(colour >>> 5) % indigo.length]!;
    // Keep the original shop tile beyond the range where the merchandise is legible.
    const cards = this.cards ??= new CityMeshBuilder(b.originX, b.originZ, false);
    const at = b.world(new THREE.Vector3()), forward = b.world(new THREE.Vector3(0, 0, 1)).sub(at);
    cards.frame(at.x, at.y, at.z, Math.atan2(forward.x, forward.z));
    cards.colour.copy(b.colour); cards.print = b.print;
    cards.front('shop', x0, x1, 0, height, z);
    this.add(model, (x0 + x1) * .5, .008, hall ? .15 : Math.min(z, .048), w / 5.4, (height - .008) / (hall ? 3.6 : 2.6), 1, ink, 57, this.faces++);
    const door = shopDoors[model];
    if (door) this.reserve((x0 + x1) * .5 + door[0] * w / 5.4, -.52, door[1] * w / 10.8 + .09);
    if (model === 'sushi' || model === 'yakitori' || model === 'soba') {
      // Hang from the outer post. Leave the sliding track, serving hatch
      // and the small window posters clear even in a narrow bay.
      const end = model === 'yakitori' ? x0 + .23 : x1 - .23;
      this.lantern(end, height - .482, -.403, model === 'sushi' ? 6 : model === 'soba' ? 8 : 0, .85, true);
    }
    if (model !== 'shutter') {
      b.wallLamp((x0 + x1) * .5, height - .23, -.09, .46, lot.p);
      // Stay against the outer jamb, outside the opening and the walking line.
      // Mix the bay centre into the seed so a row of shops has different pots.
      const code = (lot.seed ^ Math.imul(Math.round((x0 + x1) * 50), 0x9e3779b1)) >>> 0;
      if (w >= 4.15 && lot.clearance >= 2.1 && (code & 7) < (hall ? 3 : 6)) {
        const right = door && (model === shop || model === corner) ? door[0] < 0 : model === 'barber' || model === 'clocks' ||
          (!hall && model !== 'pharmacy' && (code & 8) !== 0);
        const x = right ? x1 - .37 : x0 + .37;
        this.plant(code, x, -.289, 1);
        if (w > 4.9 && (code & 48) === 16) this.plant(code >>> 5, x + (right ? -.452 : .452), -.335, .72);
      }
    }
    return true;
  }

  private plant(seed: number, x: number, z: number, size: number) {
    const key = pots[(seed >>> 9) % pots.length]!;
    if (!this.shapes.has(key)) return;
    const scale = size * (.86 + ((seed >>> 16) & 15) * .014);
    const rotation = ((seed >>> 20) & 31) * Math.PI / 16;
    this.add(key, x, .004, z, scale, scale, scale, '#ffffff', 29, -1, rotation);
    this.reserve(x, z, .22 * scale);
  }

  private reserve(x: number, z: number, radius: number) {
    this.keepClear.push({ centre: this.b.world(new THREE.Vector3(x, 0, z)), radius });
  }

  obstructed(x: number, z: number, radius: number) {
    if (!this.keepClear.length) return false;
    const centre = this.b.world(new THREE.Vector3(x, 0, z));
    return this.keepClear.some(p => p.centre.distanceToSquared(centre) < (radius + p.radius) ** 2);
  }

  phone(x: number, z: number) {
    if (this.b.mute || !this.shapes.has('denwa')) return false;
    // Origin on the street edge of the old pad, with the shelf to the rear.
    this.add('denwa', x, 0, z, 1, 1, 1, '#ffffff', Infinity);
    this.reserve(x, z + .45, .63);
    return true;
  }

  bicycle(x: number, z: number, tint: THREE.Color) {
    if (this.b.mute || !this.shapes.has('jitensha')) return false;
    // The two street clutter passes choose sites independently. Skip an
    // occupied spot in both pictures of the bicycle, including the flat fallback.
    if (this.obstructed(x, z, .91)) return true;
    this.reserve(x, z, .91);
    const reverse = (Math.round(x * 100) ^ Math.round(z * 100)) & 1;
    this.add('jitensha', x, .002, z, 1, 1, 1, '#' + tint.getHexString(), 42, -1, reverse ? Math.PI : 0);
    return true;
  }

  entry(lot: PeriodLot, x: number, terrain?: GroundSampler) {
    if (this.b.mute || !this.shapes.has('genkan') || lot.row !== 1 || lot.width < 5.35 || lot.clearance < 2) return;
    this.add('genkan', x, 0, -.009, 1, 1, 1, indigo[(lot.seed >>> 4) % indigo.length]!, 43);
    this.reserve(x, -.5, .85);
    this.plant(lot.seed, x + .954, -.366, .97);
    // Leave the sliding door and the projected lattice clear in deep mountain yards.
    if (lot.character !== 'hamlet' || lot.blockedForecourt || lot.width <= 8 || lot.clearance <= 4.3) return;
    hamletLanding(this.b, lot, x, terrain);
    if (lot.seed & 1) this.bicycle(x - 2.28, -1.21, new THREE.Color('#92b7c1'));
  }

  vestibule(lot: PeriodLot, x: number, height: number) {
    if (this.b.mute || !this.shapes.has('tenant') || lot.row !== 1 || lot.style || lot.realSign) return;
    this.add('tenant', x, 0, .015, 1, height / 2.6, 1, '#968964', 44);
  }

  eaves(lot: PeriodLot, width: number, y: number, depth: number, rise: number, run: number) {
    if (this.b.mute || !this.shapes.has('kawara') || lot.row !== 1 || lot.style || width < 2 || y > 12) return false;
    const n = Math.max(1, Math.round(width / 2.4)), pitch = -Math.atan2(rise, run);
    const glaze = ['#85878d', '#656a73', '#7a7873', '#8b908e'][(lot.seed >>> 3) % 4]!;
    for (let i = 0; i < n; i++) {
      this.add('kawara', width * ((i + .5) / n - .5), y + .014, -depth - .025, width / (2.4 * n), 1, 1, glaze, 36, -1, 0, pitch);
    }
    return true;
  }

  upper(lot: PeriodLot, model: 'koshi' | 'sash', y: number, height: number, width: number, x = 0) {
    if (this.b.mute || !this.shapes.has(model) || lot.row !== 1 || lot.style || lot.realSign || lot.clearance < 2.6) return;
    if (width < 3.95 || width > 8.4 || height < 1.85) return;
    this.add(model, x, y, -.074, width / 5.4, height / 2.45, .91, indigo[(lot.seed >>> 2) % indigo.length]!, 52);
    if (model === 'koshi') this.lastKoshi = lot;
  }

  condenser(x: number, y: number, z: number, side: number) {
    if (this.b.mute || !this.shapes.has('unit')) return;
    this.add('unit', x, y, z, 1, 1, 1, '#a29c86', 36, -1, -side * Math.PI / 2);
  }

  blind(x: number, sill: number, width: number, height: number) {
    if (this.b.mute || !this.shapes.has('blind') || width < 1.25 || width > 2.7 || height < 1.2 || height > 2.1) return;
    // Room panes sit 16 cm back. Seat the channel just outside the old mullion.
    this.add('blind', x, sill, .108, width / 1.8, height / 1.5, 1, '#cbc7ae', 39);
  }

  light(x: number, top: number, width: number, depth: number, drop: number) {
    if (this.b.mute || !this.shapes.has('light') || width < 2.9) return;
    // Mount perpendicular to the canvas. The lining is 3 cm below it and the
    // brackets extend 12.1 cm above the fluorescent fixture's local origin.
    const pitch = -Math.atan2(drop, depth);
    const y = top - drop * .52 - .03 - .115 * Math.cos(pitch);
    const z = -depth * .52 - .115 * Math.sin(pitch);
    const n = Math.min(4, Math.max(1, Math.round(width / 3.3)));
    for (let i = 0; i < n; i++) this.add('light', x + ((i + .5) / n - .5) * width, y, z, 1, 1, 1, '#dbd6b8', 46, -1, 0, pitch);
  }

  // Origin at the shade centre. The instance red channel is an integer
  // stencil index, independent of paint and the lamp's day/night level.
  lantern(x: number, y: number, z: number, stencil: number, scale: number, bracket = false) {
    if (this.b.mute || !this.distantLamp || !this.shapes.has('chochin')) return false;
    const b = this.b;
    this.add('chochin', x, y, z, scale, scale, scale, new THREE.Color(stencil, 1, 1), 29);
    if (bracket) {
      const top = y + .405 * scale, tint = b.colour.clone();
      b.tint('#3e3029').box('metal', x - .022, x + .022, top - .008, top + .024, z - .052, .02);
      b.box('metal', x - .042, x + .042, top - .13, top + .069, -.033, .029);
      b.colour.copy(tint);
    }
    return true;
  }

  // The tea house stands alone. Keep its silhouette on the entire approach.
  garden(x: number, y: number, z: number, spring: boolean, seed: number, width = 1, height = 1) {
    // On the photographed courses the season is one season: snow at Hakone, where shops stand nandina with its winter
    // berries at the door, and Nikkō's April, too early for hydrangeas.
    const photo = isRealPicture() && photoCourse.value > .5;
    if (photo && this.snowy && !this.b.mute && this.shapes.has('nanten')) {
      for (const side of [-1, 1]) this.add('nanten', x + side * .27 * width, y, z, .92, height * (side > 0 ? .94 : 1.06), .92,
        (seed >> 1) + side & 1 ? '#ddf5e8' : '#edd294', 27, -1, seed * 2.4 + side);
      return true;
    }
    const key = spring || photo ? 'satsuki' : 'ajisai';
    if (this.b.mute || !this.shapes.has(key)) return false;
    this.add(key, x, y, z, width, height, 1, seed & 2 ? '#d5e8f4' : '#ffeada', 32, -1, seed & 1 ? Math.PI : 0);
    return true;
  }

  shrub(x: number, y: number, z: number, size: number, seed: number) {
    if (this.b.mute || !this.shapes.has('nanten')) return false;
    const rad = Math.min(size, 1.05);
    this.add('nanten', x, y, z, rad, size, rad, seed & 1 ? '#ddf5e8' : '#edd294', 27, -1, seed * 2.4);
    return true;
  }

  pillar(x: number, y: number, z: number) {
    if (this.b.mute || !this.shapes.has('yubin')) return false;
    this.add('yubin', x, y, z, 1, 1, 1, '#ffffff', 47);
    return true;
  }

  cases(x: number, z: number, colour: THREE.Color, count: number) {
    if (this.b.mute || !this.shapes.has('kago')) return false;
    for (let k = 0; k < count; k++) {
      const angle = (k % 2) * Math.PI + Math.sin(23*x + k) * .019;
      this.add('kago', x, k * .29, z, 1, 1, 1, colour.clone().multiplyScalar(1 - k * .04), 26, -1, angle);
    }
    return true;
  }

  summit() {
    if (this.b.mute || !this.shapes.has('chaya') || !this.shapes.has('tea')) return false;
    this.add('chaya', 0, .12, 0, 1, 1, 1, '#38496a', Infinity);
    this.add('tea', 0, .126, -1.50, 4.49 / 5.4, 2.55 / 2.6, 1, '#385347', Infinity);
    if (this.lantern(2.331, 2.326, -1.87, 9, .84)) {
      const b = this.b, tint = b.colour.clone();
      b.tint('#423029').box('metal', 2.31, 2.354, 2.653, 2.69, -1.93, -1.52);
      if (this.shapes.has('kanban')) {
        // Extend the veranda under all four feet, clear of the tea counter.
        b.tint('#574238').box('wall', -2.57, -1.19, -.036, .119, -2.486, -1.79, 'bk');
        for (let i = 0; i < 5; i++) {
          const z = -2.49 + .14*i;
          b.tint(i % 2 ? '#9d6b45' : '#926545').box('wall', -2.58, -1.18, .114, .136, z, z + .136, 'b');
        }
        this.shrub(-2.36, .136, -2.15, .91, 4);
        this.add('kanban', -1.826, .136, -2.046, 1, 1, 1, '#ffffff', 48, -1, .197);
      }
      b.colour.copy(tint);
    }
    return true;
  }

  /** Request only counters fitted to this block. Each trade shares its
   * in-flight request and decoded geometry with every other block. A slow
   * or missing optional asset never gates the grid or the ordinary rooms. */
  prepareCounters() {
    if (!this.counter) return;
    for (const key of this.groups.keys()) if (detailed.has(key)) this.counter(key);
  }

  finish(group: THREE.Group, shop: THREE.Material) {
    if (!this.groups.size) return;
    if (this.foot) this.b.triangles += contacts(group, this.foot, this.groups);
    const cards = this.cards?.finish().get('shop');
    const original = cards?.index?.array.slice();
    if (cards) {
      const mesh = new FrontageCards(cards, shop);
      mesh.name = 'Shōtengai / distant fronts';
      mesh.receiveShadow = true;
      group.add(mesh);
      this.b.triangles += this.faces * 2;
    }
    // A chunk can have several instances of a shop. Reserve its full bounds once.
    // Rewrite a batch only when placements or the visible prefix change.
    const batches = [...this.groups].map(([key, entries]) => {
      const g = this.shapes.get(key)!;
      const finish = isStore(key) ? this.market : streetside.has(key) ? this.kerb : key === 'sakaya' ? this.merchant :
        alley.has(key) ? this.dining : architecture.has(key) ? this.finishes :
        g.hasAttribute('_surface') ? this.goods : this.material;
      const mesh = new FrontageInstances(g, finish, entries.length);
      mesh.name = 'Shōtengai / ' + key;
      // Even a 57 m storefront can switch to its printed card inside the
      // oblique sun volume. Keep these swaps out of the static map. The
      // permanent tea stand and phone boxes have infinite reach.
      if (entries.some(e => Number.isFinite(e.reach))) mesh.userData.realMoving = true;
      if (finish.userData.warmTextures) mesh.userData.soraWarm = true;
      mesh.userData.sharedGeometry = true;
      mesh.castShadow = mesh.receiveShadow = true;
      entries.forEach((s, i) => { mesh.setMatrixAt(i, s.matrix); mesh.setColorAt(i, s.paint); });
      mesh.computeBoundingSphere();
      if (entries.length > 1 && g.attributes.position && !finish.transparent) {
        // All these rigid instances sit in a translated block. Compute
        // their individual bounds once and preserve the full mesh sphere
        // for Three's other users, including the cached sun map.
        if (!g.boundingBox) g.computeBoundingBox();
        mesh.slotBounds = [];
        for (const item of entries) {
          item.bounds = g.boundingBox!.clone().applyMatrix4(item.matrix).expandByScalar(.015);
          item.worldBounds = item.bounds.clone().translate(group.position);
        }
      }
      useStreetInstances(mesh, undefined, mesh.slotBounds);
      let far: THREE.InstancedMesh | undefined;
      const silhouette = key === 'chochin' ? this.distantLamp : this.silhouettes?.get(key);
      if (silhouette) {
        far = new FrontageInstances(silhouette, finish, entries.length);
        far.name = key === 'chochin' ? 'Shōtengai / distant paper lanterns' : 'Kasumi / distant ' + key;
        far.userData.sharedGeometry = true;
        far.instanceMatrix.copy(mesh.instanceMatrix);
        far.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mesh.instanceColor!.array), 3);
        far.boundingSphere = mesh.boundingSphere!.clone();
        group.add(far);
      }
      mesh.count = 0;
      group.add(mesh);
      return { entries, mesh, far, key, triangles: streetTriangles(g),
        request: detailed.has(key) ? this.counter : undefined, near: undefined as THREE.InstancedMesh | undefined };
    });
    if (this.glazing?.userData.omoteAtlas && shop instanceof THREE.MeshStandardMaterial)
      this.glazing.userData.omoteAtlas.value = shop.map;
    const panes = this.glazing && windowPanes(group, this.groups, this.glazing);
    return (eye: THREE.Vector3, view?: THREE.Frustum) => {
      let added = 0, redraw = false, glassChanged = false;
      for (const batch of batches) {
        const { entries, mesh, far, key, triangles } = batch;
        let changed = false, reorder = false, frontCount = 0;
        for (const item of entries) {
          const limit = item.reach + (item.active ? 7 : 0);
          const distance2 = item.position.distanceToSquared(eye);
          const active = distance2 < limit * limit;
          // Also support chunks built without preparation. The close mesh
          // remains unattached until a placement actually enters its range.
          if (batch.request && distance2 < 24 * 24 && !batch.near) {
            const geometry = batch.request(key);
            if (geometry && distance2 < 11 * 11) {
              const near = batch.near = new FrontageInstances(geometry, mesh.material, entries.length);
              near.name = mesh.name;
              near.userData.sharedGeometry = true;
              if (mesh.userData.realMoving) near.userData.realMoving = true;
              near.castShadow = near.receiveShadow = true;
              near.count = 0;
              near.boundingSphere = mesh.boundingSphere!.clone();
              group.add(near);
              // RaceWorld freezes the chunk matrix after construction.
              // A late batch must pick up the same origin explicitly.
              near.updateMatrixWorld(true);
            }
          }
          const close = !!batch.near && distance2 < (item.close ? 14 * 14 : 11 * 11);
          if (item.close !== close) {
            item.close = close;
            changed = true;
          }
          if (active !== item.active) {
            changed = true;
            item.active = active;
            if (item.far >= 0) redraw = true;
          }
          if (active && !close && item.worldBounds) {
            item.front = !view || view.intersectsBox(item.worldBounds);
            // An item leaving the end of the visible prefix needs no
            // matrix or colour upload. Only move a slot out of order.
            if (item.front && mesh.slotBounds![frontCount++] !== item.bounds) reorder = true;
          }
          if (active) added += (close ? batch.near!.geometry.index!.count / 3 : triangles) - (item.far >= 0 ? 2 : 0);
        }
        if (changed || reorder) {
          if (changed && key === 'denwa') glassChanged = true;
          mesh.count = 0;
          if (changed && far) far.count = 0;
          if (changed && batch.near) batch.near.count = 0;
          // Place visible copies first without altering their relative
          // order. A camera turn alone never changes glass, cards or the
          // shared far silhouettes, nor the set of shadow casters.
          for (const item of entries) {
            const target = item.close ? batch.near : item.active ? mesh : far;
            if (!target || (target !== mesh && !changed)) continue;
            if (target === mesh && mesh.slotBounds) {
              if (!item.front) continue;
              mesh.slotBounds[mesh.count] = item.bounds!;
            }
            target.setMatrixAt(target.count, item.matrix);
            target.setColorAt(target.count++, item.paint);
          }
          if (mesh.slotBounds) for (const item of entries) {
            if (!item.active || item.close || item.front) continue;
            mesh.slotBounds[mesh.count] = item.bounds!;
            mesh.setMatrixAt(mesh.count, item.matrix);
            mesh.setColorAt(mesh.count++, item.paint);
          }
          mesh.instanceMatrix.needsUpdate = true;
          mesh.instanceColor!.needsUpdate = true;
          if (changed && batch.near?.count) {
            batch.near.instanceMatrix.needsUpdate = true;
            batch.near.instanceColor!.needsUpdate = true;
          }
          if (changed && far) {
            far.instanceMatrix.needsUpdate = true;
            far.instanceColor!.needsUpdate = true;
          }
        }
        if (far) added += far.count * (far.geometry.index?.count ?? far.geometry.getAttribute('position').count) / 3;
      }
      if (redraw && cards?.index && original) {
        let n = 0;
        for (const { entries } of batches) for (const item of entries) if (item.far >= 0 && !item.active) {
          const i = item.far * 6;
          cards.index.array.set(original.subarray(i, i + 6), n);
          n += 6;
        }
        cards.setDrawRange(0, n);
        cards.index.needsUpdate = true;
      }
      if (panes) added += redraw || glassChanged ? panes.update() : panes.triangles;
      return added;
    };
  }
}
