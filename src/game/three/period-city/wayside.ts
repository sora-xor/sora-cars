import { JoineryLibrary } from './joinery-batch';
import { facadeShadows } from '../real/facade-shadows';
import { FrontageInstances } from './frontage-mesh';
import { keepLastCorner } from '../flat-corner';
import { prepareStreetInstances, simplifierReady, streetTriangles, useStreetInstances } from './street-detail';
import { placeWaysideInstances, waysideVisibility, type WaysideVisit } from './wayside-visibility';
import { fitJoineryLight, joineryFinish } from './joinery-light';
import * as THREE from 'three';
import { sobaCorner, sobaFinish, teaWindows } from './hotaru';
import { milkGlass, windowSeatFinish } from './engawa';
import { isRoofPart, roofEquipment, roofInventory } from './nokiba';
import { globeFinish, postEnamel } from './suzuran';
import { dispenserFinish, meterPlate } from './kyuyu';
import { bakedEnamel, decodeModel, separateGlass } from './baked-model';
import { guideFace } from './asagiri';
import { timberFinish } from './komorebi';
import type { CityFixture } from './buildings';
import { poolKerb, shopPool, shopPools, tradeHue } from './shop-light';
import { shopTileIndex, shopTilePrint } from './shop-tiles';
import { FLORA_KIND, FLORA_STRIDE } from './flora';
import type { CityMeshBuilder } from './geometry';
import { poseAt, type PeriodCityCourse, type PeriodCityLayout, type PeriodLot } from './layout';
import { weatherStone } from './roads-stone';
import { exposedEnd, gableFittings, isGableFitting } from './hashira';
import { mountainCourt, mountainHouse } from './house-court';
import { courtFittings, isCourtFitting } from './kumiko';
import { galleryFittings, isGalleryFitting } from './kairo';
import { isKogishi, kogishiFittings } from './kogishi';
import { isMukuri, mukuriFittings } from './mukuri';
import { isYoimachi, yoimachiFittings } from './yoimachi';
import { amadareFittings, isAmadare } from './amadare';
import { isKoharu, koharuFittings } from './koharu';
import { asahiFittings, isAsahi } from './asahi';
import { isSuzukaze, suzukazeFittings } from './suzukaze';
import { isTategu, stationGallery, tateguFittings } from './tategu';
import { isShopFitting, shopFittings } from './ajiro';
import { isRoofFitting, roofFittings } from './hibara';
import { cutStone } from './ishimon';
import { sannaiWood } from './sannai-wood';
import { paperFront } from './paper-front';
import { forestBed, Shida } from './shida';
import { banks, type Bank } from './roads-banks';
import { stationInn, stationShop, type Front, type RoadModel, type Route } from './roads-plan';

async function loadModel(name: RoadModel, signal: AbortSignal) {
  const folder = name === 'tsukimi' || name === 'tsubaki' ? 'engawa'
    : isRoofPart(name) ? 'nokiba'
    : name === 'suzuran' ? 'suzuran'
    : name === 'degoshi' || name === 'ranma' ? 'komorebi'
    : name === 'tsutsuji' ? 'tsutsuji'
    : isGableFitting(name) ? 'hashira'
    : isCourtFitting(name) ? 'kumiko'
    : isGalleryFitting(name) ? 'kairo'
    : isTategu(name) ? 'tategu'
    : isSuzukaze(name) ? 'suzukaze'
    : isKogishi(name) ? 'kogishi'
    : isMukuri(name) ? 'mukuri'
    : isYoimachi(name) ? 'yoimachi'
    : isAmadare(name) ? 'amadare'
    : isKoharu(name) ? 'koharu'
    : isAsahi(name) ? 'asahi'
    : isShopFitting(name) ? 'ajiro'
    : isRoofFitting(name) ? 'hibara'
    : name === 'gantry' || name === 'linepost' ? 'asagiri'
    : name === 'kyuyu' ? 'kyuyu'
    : name === 'hotaru' ? 'hotaru'
    : name === 'ramune' ? 'ramune'
    : name === 'yoru' || name === 'denwa' ? 'yakou'
    : name === 'onsen' || name === 'ryokan' ? 'senroku'
    : name === 'shop' || name === 'lantern' || name === 'pole' ? 'showa' : 'roads';
  const response = await fetch(`${import.meta.env.BASE_URL}assets/models/${folder}/${name}.glb`, { signal });
  if (!response.ok) throw new Error(`${name}.glb: ${response.status}`);
  return decodeModel(await response.arrayBuffer());
}

/** Leave stretches of pitched roofs between signs. Plan in course order
 * so streaming a chunk from either end gives the same skyline. */
function spaRoofs(lots: readonly PeriodLot[]) {
  const result = new Set<number>();
  const sites = lots.filter(l => l.row === 1 && l.district === 'onsen' && !l.roadFront &&
    (l.typology === 'machiya' || l.typology === 'ryokan') && l.depth >= 7 && l.width >= 5);
  let last = -Infinity;
  for (const l of sites.sort((a, b) => a.p - b.p)) {
    if (l.p - last < 82) continue;
    result.add(l.seed);
    last = l.p;
  }
  return result;
}

type Shapes = Map<RoadModel, THREE.BufferGeometry>;
const sannai: readonly RoadModel[] = ['jinjaodo','ishimon','tarosugi','daiya','daiya-bed','shinkyo','shida','root-bed'];

/** One set of baked meshes per drive. Publish the whole set at a frame
 * boundary, so a partly built chunk can never contain half a station. */
export class Wayside {
  readonly view = new THREE.Frustum();
  readonly projection = new THREE.Matrix4();
  readonly ready: Promise<void>;
  private readonly request = new AbortController();
  private readonly material: THREE.MeshStandardMaterial;
  private readonly finishes = new Map<RoadModel, THREE.MeshStandardMaterial>();
  private readonly panes = new Map<RoadModel, THREE.MeshStandardMaterial>();
  private readonly shapes: Shapes = new Map();
  private readonly places: Bank[];
  private readonly course: PeriodCityCourse;
  private readonly roofs: Set<number>;
  private loaded = false;
  private library?: JoineryLibrary;
  private warmup?: THREE.Group;

  constructor(layout: PeriodCityLayout, private readonly region: Route | 'stations', night: { value: number }, load = loadModel,
              readMeter: (() => Promise<THREE.Texture>) | undefined = typeof document === 'undefined' ? undefined : meterPlate,
              multiDraw = false) {
    const { signal } = this.request;
    this.course = layout.course;
    this.material = bakedEnamel(night);
    // Port courses have a separate architecture kit. Only the pump
    // and shopping lamps are shared with the other streets.
    this.places = region === 'stations' ? [] : banks(layout, region);
    this.roofs = region === 'hakone' ? spaRoofs(layout.lots) : new Set();
    const names = new Set<RoadModel>(this.places.map(l => l.model));
    for (const name of roofInventory(layout.lots)) names.add(name);
    if (region !== 'iroha' && layout.lots.some(l => l.district === 'kanda' || l.district === 'town'))
      names.add('suzuran');
    if (region === 'nikko' && layout.landmarks.some(l => l.kind === 'taro-sugi')) {
      for (const name of sannai) names.add(name);
    }
    let stone: THREE.MeshStandardMaterial | undefined;
    for (const name of ['outcrop', 'daiya', 'daiya-bed'] as const) {
      if (names.has(name)) this.finishes.set(name, stone ??= weatherStone(bakedEnamel(night)));
    }
    for (const lot of layout.lots) if (lot.roadFront) names.add(lot.roadFront);
    if (readMeter && layout.lots.some(l => l.row === 1 && l.typology === 'station')) names.add('kyuyu');
    if (region === 'nikko' && layout.lots.some(stationInn)) names.add('ekimae');
    if (region === 'nikko' && layout.lots.some(stationShop)) names.add('miyage');
    if (region !== 'stations' && region !== 'tokyo' && region !== 'nara') names.add('coach');
    if (region === 'nikko' || region === 'hakone') {
      if (layout.lots.some(l => l.row === 1 && !l.roadFront &&
          (l.typology === 'house' || l.typology === 'shophouse' || l.typology === 'machiya' || l.typology === 'ryokan')))
        names.add('kouran');
      if (names.has('kouran') || names.has('ekimae')) {
        for (const name of tateguFittings) names.add(name);
        for (const name of suzukazeFittings) names.add(name);
        for (const name of kogishiFittings) names.add(name);
        for (const name of mukuriFittings) names.add(name);
        for (const name of yoimachiFittings) names.add(name);
        for (const name of amadareFittings) names.add(name);
        for (const name of koharuFittings) names.add(name);
        for (const name of asahiFittings) names.add(name);
      }
      if (layout.lots.some(exposedEnd)) for (const name of gableFittings) names.add(name);
      if (layout.lots.some(mountainHouse)) {
        names.add('shoin');
        names.add('chatansu');
        if (layout.lots.some(l => mountainHouse(l) && l.width < 8.9)) names.add('marumado');
      }
      if (layout.lots.some(l => mountainCourt(l) && l.width >= 9)) {
        names.add('itabei');
        names.add('yakuimon');
      }
      if (layout.lots.some(l => l.row === 1 && l.typology === 'machiya' && !l.roadFront)) {
        names.add('degoshi');
        names.add('chidori');
        names.add('raintray');
      }
      if (layout.lots.some(l => l.row === 1 && l.typology === 'ryokan' && !l.roadFront)) {
        names.add('ranma');
        names.add('karahafu');
        names.add('hikido');
        names.add('tsutsuji');
        names.add('ishidoro');
        names.add('himaku');
      }
      if (names.has('degoshi') || names.has('ranma') || layout.lots.some(l => l.row === 1 && l.typology === 'shophouse' && !l.roadFront)) {
        names.add('nokigawara');
        names.add('marumado');
        names.add('sudare');
        names.add('chatansu');
      }
      names.add('linepost');
      names.add('lantern');
      names.add('chochin');
      names.add('ramune');
      if (layout.lots.some(l => l.row === 1 && (l.typology === 'ryokan' || l.character === 'yumoto'))) {
        names.add('tsukimi');
        names.add('tsubaki');
      }
    }
    if (region === 'hakone' && layout.lots.some(sobaCorner)) names.add('hotaru');
    if (region === 'hakone' && layout.street.hakone1986 && layout.landmarks.some(l => l.kind === 'yumoto-station')) {
      names.add('yoru');
      names.add('denwa');
    }
    if (this.roofs.size) names.add('onsen');
    if ((region === 'nikko' || region === 'hakone') && layout.lots.some(l => l.row === 1 && l.typology === 'ryokan'))
      names.add('ryokan');
    if (region !== 'stations' && region !== 'iroha') names.add('pole');
    if (layout.street.nikkoStations || layout.street.guides.length) names.add('gantry');
    let joinery: THREE.MeshStandardMaterial | undefined;
    this.ready = Promise.all([...names].map(async name => {
      try {
        const shape = await load(name, signal);
        if (signal.aborted) { shape.dispose(); return; }
        if (isGableFitting(name) || isCourtFitting(name) || isShopFitting(name) ||
            isRoofFitting(name) || isGalleryFitting(name) || isTategu(name) || isSuzukaze(name) || isAsahi(name) ||
            isKoharu(name) || isAmadare(name) || isYoimachi(name) || isMukuri(name) || isKogishi(name)) {
          fitJoineryLight(shape, name);
          this.finishes.set(name, joinery ??= facadeShadows(joineryFinish(night)));
        }
        if (name === 'shida') this.finishes.set(name, new Shida());
        if (name === 'root-bed') this.finishes.set(name, forestBed());
        if (name === 'ishimon') this.finishes.set(name, cutStone(bakedEnamel(night)));
        if (name === 'degoshi' || name === 'ranma') this.finishes.set(name, timberFinish(night));
        if (name === 'tsukimi' || name === 'tsubaki') this.finishes.set(name, windowSeatFinish(name, night));
        if (name === 'hotaru') this.finishes.set(name, sobaFinish(night));
        if (name === 'kura' || name === 'machiya' || name === 'yuba') this.finishes.set(name, paperFront(name, night));
        if (name === 'lantern') this.finishes.set(name, milkGlass(night));
        if (name === 'suzuran') this.finishes.set(name, globeFinish(night));
        if (name === 'kyuyu') {
          // A missing plate would leave blank wheels. Keep the original
          // island geometry until both the print and the cabinet are ready.
          let meter: THREE.Texture;
          try { meter = await readMeter!(); }
          catch (error) { shape.dispose(); throw error; }
          if (signal.aborted) { meter.dispose(); shape.dispose(); return; }
          this.finishes.set(name, dispenserFinish(night, meter));
        }
        if (name === 'jinjaodo' || name === 'tarosugi' || name === 'shinkyo') {
          this.finishes.set(name, sannaiWood(bakedEnamel(night), name));
        }
        if (name === 'yoru' || name === 'denwa') {
          try { separateGlass(shape); }
          catch (error) { shape.dispose(); throw error; }
          this.panes.set(name, new THREE.MeshStandardMaterial({
            name: 'Yumoto / ' + name + ' glass', vertexColors: true, roughness: .1, metalness: .21,
            transparent: true, depthWrite: false, opacity: name === 'yoru' ? .55 : .16,
          }));
        }
        this.shapes.set(name, shape);
      } catch (error) {
        if (!signal.aborted) console.warn('Could not load roadside model', name, error);
      }
    })).then(async () => {
      await simplifierReady;
      if (signal.aborted) return;
      if (multiDraw && joinery) {
        try { this.library = new JoineryLibrary(this.shapes, joinery); }
        catch (error) { console.warn('Using instanced roadside joinery', error); }
      }
      // Tall landmarks, split glazing and mountain meshes keep their
      // authored surfaces. The small repeated fittings share index levels.
      const common = ['tsukimi','tsubaki','tsutsuji','ranma','degoshi','chochin','lantern',
        'ramune','ryokan','machiya','kura','shop','onigawara'];
      for (const [name, shape] of this.shapes) {
        if (common.includes(name) || (!this.library && shape.hasAttribute('joineryLight')))
          prepareStreetInstances(shape);
        if (shape.hasAttribute('joineryLight')) keepLastCorner(shape.index);
      }
      this.loaded = !signal.aborted;
    });
  }

  /** The bridge and shrine first enter the streaming window on consecutive
   * blocks. Register their actual instanced shaders, texture maps and fern
   * shadow pass with the course compiler before the race starts. */
  prepare(group: THREE.Group): boolean {
    if (!this.loaded) return false;
    if (this.warmup) return true;
    const warmup = this.warmup = new THREE.Group();
    warmup.name = 'Wayside landmark materials';
    warmup.visible = false;
    warmup.userData.soraWarm = true;
    const add = (name: RoadModel, tinted = false) => {
      const shape = this.shapes.get(name), finish = this.finishes.get(name);
      if (!shape || !finish) return;
      const mesh = new THREE.InstancedMesh(shape, finish, 1);
      mesh.name = 'Wayside / ' + name + ' (warm-up)';
      mesh.visible = false;
      if (tinted) mesh.setColorAt(0, new THREE.Color());
      if (finish instanceof Shida) mesh.customDepthMaterial = finish.depth;
      mesh.castShadow = mesh.receiveShadow = mesh.userData.sharedGeometry = true;
      warmup.add(mesh);
    };
    for (const name of sannai) add(name);
    // The inn's soba counter and petrol meters can also be far from the grid.
    add('hotaru');
    add('kyuyu', true);
    add('yuba');
    add('suzuran', true);
    if (warmup.children.length) group.add(warmup);
    return true;
  }

  /** The material first comes into view as the race leaves town. Use
   * its instanced shader variant in the initial course compilation. */
  mountainSurface() {
    const geometry = this.shapes.get('outcrop'), material = this.finishes.get('outcrop');
    if (!geometry || !material) return;
    const rock = new THREE.InstancedMesh(geometry, material, 0);
    rock.receiveShadow = true;
    return rock;
  }

  chunk(b: CityMeshBuilder) {
    if (this.loaded) return new RoadsideChunk(b, this.region, this.shapes, this.material, this.places, this.roofs, this.panes, this.finishes, this.course, this.library);
  }

  dispose() {
    this.request.abort();
    this.warmup?.removeFromParent();
    for (const mesh of this.warmup?.children ?? []) (mesh as THREE.InstancedMesh).dispose();
    this.warmup = undefined;
    this.library?.dispose(); this.library = undefined;
    for (const shape of this.shapes.values()) shape.dispose();
    this.shapes.clear();
    for (const glass of this.panes.values()) glass.dispose();
    this.panes.clear();
    this.material.dispose();
    for (const finish of new Set(this.finishes.values())) finish.dispose();
    this.finishes.clear();
  }
}

interface Instance { matrix: THREE.Matrix4; paint?: string }
const livery: Record<string, string> = {
  kyoto: '#126a4b', hakone: '#214c84', nikko: '#aa3c24', aizu: '#aa2027', iroha: '#b93220',
};

const frontOffset: Record<Front, number> = {
  news: 2.48, shelter: 1.38, yatai: 1.38, recess: 1.22, coach: 2.5,
  belfry: 3.28, chozuya: 2.13, machiya: 0, kura: 0, sound: 0, shop: 0, yuba: 0,
};

// The tint mask stops at the stitching. Keep crests and edge bindings undyed.
const dyes: Partial<Record<Front, string[]>> = {
  machiya: ['#5672a2', '#a65943', '#4a775c', '#864052'],
  kura: ['#375c94', '#356965', '#654572', '#7f3b29'],
  yatai: ['#ffc468', '#bb4e2c', '#7c8b68', '#d9b58b'],
  shop: ['#a2292a', '#952333', '#7c1e2d', '#ac382a'],
};
const trades: Partial<Record<Front, string>> = {
  sound: 'electronics', news: 'books', recess: 'travel', machiya: 'ochaya', kura: 'lacquer', yatai: 'ramen', shop: 'kissaten',
  yuba: 'tofu',
};

class RoadsideChunk {
  private readonly groups = new Map<RoadModel, Instance[]>();

  constructor(private b: CityMeshBuilder, private region: Route | 'stations', private shapes: Shapes,
              private material: THREE.Material, private places: Bank[], roofs: Set<number>,
              private panes: ReadonlyMap<RoadModel, THREE.Material>, private finishes: ReadonlyMap<RoadModel, THREE.Material>,
              private course: PeriodCityCourse, private library?: JoineryLibrary) {
    if (this.shapes.has('degoshi') || this.shapes.has('ranma') || this.shapes.has('tsutsuji') ||
        gableFittings.some(name => this.shapes.has(name)) ||
        courtFittings.some(name => this.shapes.has(name)) ||
        galleryFittings.some(name => this.shapes.has(name)) || tateguFittings.some(name => this.shapes.has(name)) ||
        kogishiFittings.some(name => this.shapes.has(name)) ||
        mukuriFittings.some(name => this.shapes.has(name)) || yoimachiFittings.some(name => this.shapes.has(name)) ||
        amadareFittings.some(name => this.shapes.has(name)) || koharuFittings.some(name => this.shapes.has(name)) ||
        suzukazeFittings.some(name => this.shapes.has(name)) || asahiFittings.some(name => this.shapes.has(name)) ||
        roofFittings.some(name => this.shapes.has(name)) || shopFittings.some(name => this.shapes.has(name))) {
      b.joinery = (model, x, y, z, sx, sy, stain, side) => {
        if (b.mute || !this.shapes.has(model)) return false;
        this.add(model, x, y, z, sx, sy, 1, stain, side ? -side * Math.PI / 2 : 0);
        return true;
      };
    }
    if (this.shapes.has('tsukimi') || this.shapes.has('tsubaki')) {
      b.windowSeat = (room, x, sill, z, width, side) => {
        if (b.mute || !this.shapes.has(room) || width < 1.98 || width > 2.99) return false;
        this.add(room, x, sill, z, width / 2.45, 1, 1, undefined, -side * Math.PI / 2);
        return true;
      };
    }
    if (this.shapes.has('hotaru')) b.sobaCounter = lot => {
      if (b.mute || !sobaCorner(lot)) return;
      const x = lot.width / 2 + .023, z = 2.679;
      this.add('hotaru', x, 0, z, 1, 1, 1, undefined, -Math.PI / 2);
      b.wallLamp(x + .93, 1.88, z - 1.95, 1.17, lot.p);
      b.wallLamp(x + .93, 1.98, z + 1.95, .94, lot.p);
      b.beacon(x + .96, 1.88, z - 1.95, 2.35, .18, .039, .62);
      b.beacon(x + .96, 1.98, z + 1.95, 1.92, .78, .21, .57);
    };
    if (this.shapes.has('ramune')) b.drinkCabinet = (x, colour) => this.add('ramune', x, 0, 0, 1, 1, 1, colour);
    if (this.shapes.has('yoru')) b.eveningCab = (x, z, paint) => this.add('yoru', x, 0, z, 1, 1, 1, paint);
    // The exported entrance faces +Z. Turn both horizontal axes to face the road.
    if (this.shapes.has('denwa')) b.callBox = (x, y, z) => this.add('denwa', x, y, z, -1, 1, -1);
    if (this.shapes.has('onsen')) b.spaRoof = (seed, x, eaves) => {
      if (b.mute || !roofs.has(seed)) return false;
      // The forward feet are just behind the eaves. The rear legs bury
      // into the higher tiles, leaving the glass above the slope.
      this.add('onsen', x, eaves, 1.32);
      b.beacon(x, eaves + 2.28, 1.32, 2.45, .32, .58, .81);
      return true;
    };
    if (this.shapes.has('ryokan')) b.innSign = (x, y, projection, seed) => {
      if (b.mute) return;
      const paint = ['#2b5362', '#6a181d', '#234638', '#4b2342'][(seed >>> 7) % 4];
      this.add('ryokan', x, y, 0, 1, 1, projection / 3.15, paint);
      b.beacon(x, y + 1.45, -.78 * projection, 2.15, .89, .26, .49);
    };
    if (this.shapes.has('coach')) b.coachModel = (x, y, z, city) => this.coach(x, y, z, city);
    if (this.shapes.has('lantern')) b.lanternModel = x => this.add('lantern', x, 0, 0);
    const fittings = roofEquipment(this.region, (name, x, y, z, sx, sy, sz, paint, yaw) => {
      if (b.mute || !this.shapes.has(name)) return false;
      this.add(name, x, y, z, sx, sy, sz, paint, yaw);
      return true;
    });
    b.roofCraft = fittings.craft;
    b.roofEquipment = fittings.equipment;
    if (this.shapes.has('suzuran')) b.globeModel = (x, z) => {
      // The arms project toward the road. Turn the entire post 180°
      // across the street so both sets of front faces wind the same way.
      const side = x > 0 ? 1 : -1;
      if (!b.mute) this.add('suzuran', x, 0, z, side, 1, side, postEnamel[this.region]);
    };
    if (this.shapes.has('kyuyu')) b.dispenser = (x, z, brand) => {
      if (!b.mute) this.add('kyuyu', x, .2, z, 1, 1, 1, '#' + brand.getHexString());
      return true;
    };
    if (this.shapes.has('chochin')) b.paperFrame = (x, y, z, scale) => {
      if (!b.mute) this.add('chochin', x, y, z, scale, scale, scale);
    };
    if (this.shapes.has('jinjaodo')) b.hallModel = (x, z) => this.add('jinjaodo', x, 0, z);
    if (this.shapes.has('ishimon')) b.toriiModel = (x, z) => this.add('ishimon', x, 0, z);
    if (this.shapes.has('shinkyo')) b.sacredBridge = () => this.add('shinkyo', 0, 0, 0);
    if (this.shapes.has('root-bed')) b.rootBedModel = z => this.add('root-bed', 0, 0, z);
    if (this.shapes.has('shida')) b.fern = (x, y, z, scale, turn, height) => {
      if (!b.mute) this.add('shida', x, y, z, scale, scale * height, scale, undefined, turn);
    };
    if (this.shapes.has('tarosugi')) b.cedarBaseModel = z => this.add('tarosugi', 0, 0, z);
    const rock = (name: 'daiya' | 'daiya-bed'): CityMeshBuilder['daiyaBoulder'] => {
      if (this.shapes.has(name)) return ([x, y, z], radius, height, angle, aspect) =>
        this.add(name, x, y, z, radius, height, radius * aspect, undefined, angle);
    };
    b.daiyaBoulder = rock('daiya');
    b.riverStone = rock('daiya-bed');
    if (this.shapes.has('linepost')) b.junctionModel = x => this.add('linepost', x, 0, 0);
    if (this.shapes.has('gantry')) b.guideModel = (x, sign) => {
      this.add('gantry', x, 0, 0);
      guideFace(b, x, sign);
    };
    if (this.shapes.has('pole')) b.transformerModel = x => {
      // Turn both horizontal axes to put the can on the road side. A
      // single negative scale would turn all the instanced faces inside out.
      const turn = x > 0 ? -1 : 1;
      this.add('pole', x, 0, 0, turn, 1, turn);
    };
  }

  private add(name: RoadModel, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, paint?: string, turn = 0) {
    const b = this.b;
    const origin = b.world(new THREE.Vector3(x, y, z));
    const axis = b.world(new THREE.Vector3(x, y, z + 1)).sub(origin);
    origin.x -= b.originX; origin.z -= b.originZ;
    const matrix = new THREE.Matrix4().makeRotationY(Math.atan2(axis.x, axis.z) + turn)
      .scale(new THREE.Vector3(sx, sy, sz)).setPosition(origin);
    const list = this.groups.get(name) ?? [];
    list.push({ matrix, paint });
    this.groups.set(name, list);
  }

  private coach(x: number, y: number, z: number, city: string) {
    const b = this.b;
    this.add('coach', x, y, z, 1, 1, 1, livery[city] ?? '#ae2420');
    b.tint('#302d2d').flat('metal', x - 4.29, x + 4.3, z - .97, z + .97, y + .016);
    for (const side of [-1, 1]) {
      b.beacon(x + 4.8, y + .91, z + side * .95, 1.5, 1.27, .74, .26);
      b.beacon(x + 4.78, y + 1.24, z + side * .91, 1.3, .4, .07, .14);
    }
  }

  /** Front-centred shops, free-standing stalls and temple courts all use
   * the reserved footprint. Keep their paving flush with the highest corner. */
  front(lot: PeriodLot, road: PeriodCityCourse, fixtures: CityFixture[]): boolean {
    if (this.shapes.has('ekimae') && stationInn(lot)) {
      const { x, z, yaw, halfX, halfZ } = lot.footprint;
      const b = this.b;
      // The gable looks back down the approach. Turn the whole plinth
      // with it, keeping the porch and all four gutters within the lot.
      b.frame(x, lot.base + lot.rise + .04, z, yaw + Math.PI / 2);
      b.tint('#82796e').box('stone', -halfZ, halfZ, -lot.rise - .35, 0, -halfX, halfX);
      this.add('ekimae', 0, 0, 0);
      stationGallery(b, lot);
      for (const side of [-1, 1]) {
        b.beacon(side * 3.246, 1.99, -10.34, 2.2, .53, .12, .5);
        b.wallLamp(side * 3.246, 1.99, -10.34, .92, lot.p);
      }
      return true;
    }
    if (this.shapes.has('miyage') && stationShop(lot)) {
      const { x, z, yaw, halfX, halfZ } = lot.footprint;
      const b = this.b, print = b.print;
      b.frame(x, lot.base + lot.rise + .04, z, yaw);
      b.tint('#82796e').box('stone', -halfX, halfX, -lot.rise - .35, 0, -halfZ, halfZ);
      this.add('miyage', 0, 0, 0);
      // Reuse the painted rooms behind the open shop bays. The stock
      // turns the corner from Route 119 to the big display on the drive.
      b.colour.setRGB(.4, .89, .46);
      for (const side of [-1, 1]) {
        b.print = shopTilePrint(shopTileIndex(side > 0 ? 'sweets' : 'wagashi'), .75);
        b.front('shop', (side - 1) * 2.21, (side + 1) * 2.21, .14, 2.735, -1.89);
        b.beacon(4.95, 2.12, side * 2.43, 2.1, .89, .28, .36);
        b.wallLamp(4.95, 2.12, side * 2.43, .84, lot.p);
      }
      b.print = shopTilePrint(shopTileIndex('souvenirs'), .75);
      b.side('shop', 3.49, -1.89, 2.72, .14, 2.735, 1);
      b.print = print;
      return true;
    }
    const name = lot.roadFront;
    if (!name || !this.shapes.has(name)) return false;
    const b = this.b, w = lot.width / 2, depth = lot.depth;
    const shop = name === 'machiya' || name === 'kura' || name === 'sound' || name === 'shop' || name === 'yuba';
    const temple = name === 'belfry' || name === 'chozuya';
    const inset = frontOffset[name];
    const rise = lot.rise + .1;
    b.frame(lot.x, lot.base + rise, lot.z, lot.yaw);
    b.tint(temple ? '#9e9888' : '#797675').box('stone', -w, w, -rise - .35, 0, shop ? -.63 : 0, depth);
    // Broad stone sill, individual nosings and a gutter at the line of paving.
    const toe = shop ? -.63 : 0;
    const steps = Math.ceil(rise / .18);
    for (let i = 1; i < steps; i++) {
      const z = toe - .245 * i, y = -rise * i / steps;
      b.tint('#706d6b').box('stone', -w + .1, w - .1, -rise - .14, y, z, z + .245);
      b.tint('#a39f95').flat('stone', -w + .1, w - .1, z, z + .055, y + .005);
    }
    if (!shop) this.court(lot, temple, name === 'coach');
    const sx = shop ? Math.min(1.1, (2 * w - .08) / (name === 'sound' ? 7.46 : name === 'shop' ? 6.9 : 8)) : 1;
    const sz = shop ? Math.min(1, (depth - .05) / (name === 'sound' ? 10.1 : name === 'shop' ? 8 : 9.1)) : 1;
    if (name === 'coach') this.coach(0, 0, inset, this.region);
    else {
      const dye = dyes[name];
      this.add(name, 0, 0, inset, sx, 1, sz, dye?.[(lot.seed >>> 8) % dye.length]);
    }
    const trade = trades[name];
    if (trade) {
      const hue = tradeHue(trade);
      fixtures.push({
        position: b.world(new THREE.Vector3(0, name === 'sound' ? 3.45 : 2.08, shop ? -.6 : .34)),
        target: b.world(new THREE.Vector3(0, .14, -2.35)), hue,
      });
      if (shopPools.value > 0 && lot.rise <= .08) {
        const half = Math.min(w - .3, shop || name === 'news' ? 3.28 : 1.62);
        shopPool(b, -half, half, lot.clearance, -.02, name === 'sound' ? 1 : .64,
          shopPools.value > 1 ? poolKerb(road, lot) : undefined, hue);
      }
    }
    const lamp = (x: number, y: number, z: number, size = .45, cool = false) => {
      const u = x * sx, v = inset + z * sz;
      b.beacon(u, y, v, cool ? .74 : 2.1, cool ? 1.26 : .84, cool ? 1.6 : .22, size);
      b.wallLamp(u, y, v, cool ? -.78 : .98, lot.p);
    };
    switch (name) {
      case 'yuba': {
        // The kitchen and dining room sit behind the sliding doors, display
        // case and pendants. The centre post hides the join between rooms.
        const print = b.print;
        for (const side of [-1, 1]) {
          b.print = shopTilePrint(shopTileIndex(side > 0 ? 'tofu' : 'ryotei'), .75);
          b.colour.setRGB(.43, .88, .44);
          b.front('shop', (side - 1) * 1.82 * sx, (side + 1) * 1.82 * sx, .18, 2.78, 2.39 * sz);
          lamp(side * 3.25, 1.95, -.65, .39);
        }
        b.print = print;
        lamp(1.34, 1.95, -.67);
        lamp(3.38, 4.45, -1.41, .49);
        break;
      }
      case 'shop':
        for (const s of [-1, 1]) lamp(s * 3.17, 1.93, -.38, .37);
        lamp(2.96, 4.22, -.89, .36);
        break;
      case 'machiya':
        if (this.region === 'hakone' || this.region === 'nikko') teaWindows(b, lot, sx, sz);
        lamp(-3.536, 1.985, -.671); lamp(1.136, 1.985, -.671);
        for (const s of [-1, 1]) lamp(s * 3.458, 5.388, -.451, .34);
        break;
      case 'kura':
        for (const s of [-1, 1]) lamp(s * 3.187, 1.933, -.653);
        break;
      case 'sound':
        for (const s of [-1, 1]) {
          lamp(s * 3.21, 7.2, -1.46, .75, s < 0);
          lamp(s * 2.1, 3.65, -.52, .7, true);
        }
        break;
      case 'belfry':
        for (const s of [-1, 1]) for (const d of [-1, 1]) lamp(s * 2.12, 3.75, d * 1.86, .52);
        break;
      case 'chozuya':
        for (const s of [-1, 1]) lamp(s * 1.30, 2.05, -1.2);
        break;
      case 'yatai':
        for (const s of [-1, 1]) lamp(s * 1.385, 1.692, -.594, .43);
        break;
      case 'recess':
        lamp(1.667, 2.26, -.638, .34, true); lamp(-.36, 1.43, -.22, .52, true);
        break;
      case 'shelter':
        lamp(-.683, 2.04, -.061); lamp(1.287, 2.04, -.061);
        break;
      case 'news':
        for (const x of [-1.83, 0, 1.83]) lamp(x, 2.45, -1.54, .38);
        break;
    }
    return true;
  }

  private court(lot: PeriodLot, temple: boolean, parking: boolean) {
    const b = this.b, w = lot.width / 2, d = lot.depth;
    const height = temple ? 2.26 : 1.72;
    const back = temple || parking ? d - .31 : Math.min(d - .3, lot.roadFront === 'news' ? 5 : 3.85);
    b.tint(temple ? '#cbc1a1' : '#817a72').box('wall', -w, w, 0, height, back, back + .21);
    b.tint('#453f41').box('roof', -w, w, height, height + .12, back - .14, back + .3);
    for (let i = -w + .23; i < w - .1; i += 1.62)
      b.tint('#493629').box('metal', i - .065, i + .065, 0, height, back - .08, back);
    for (const s of [-1, 1]) {
      const x = s * (w - .49);
      if (parking) {
        b.tint('#d3cfc0').flat('metal', x - .06, x + .06, .25, d - 1, .013);
        continue;
      }
      const z = back - .74;
      b.tint('#71665e').box('stone', x - .4, x + .4, 0, .29, z - .52, z + .52);
      b.plant(temple ? FLORA_KIND.pine : FLORA_KIND.bush, x, .24, z, lot.seed % 5, temple ? .69 : .92,
        .76, .84, .63, lot.seed ^ (s * 531));
    }
  }

  private mountain(key: number, length: number) {
    const b = this.b;
    for (const site of this.places) {
      const { x, y, z, yaw, p, model, sx, sy, sz } = site;
      if (!this.shapes.has(model) || Math.abs((key + .5) * length - p) > length / 2 + 18) continue;
      // Vegetation can be owned by the adjoining chunk. Keep it among
      // the fissures but clear the steps and sightline to the stone figure.
      if (model === 'jizo') {
        const c = Math.cos(yaw), s = Math.sin(yaw);
        for (let i = b.flora.length - FLORA_STRIDE; i >= 0; i -= FLORA_STRIDE) {
          const dx = b.flora[i + 1] + b.originX - x, dz = b.flora[i + 3] + b.originZ - z;
          const v = dx * s + dz * c;
          if (v > -3.6 && v < 1.2 && Math.abs(dx * c - dz * s) < 1.85) b.flora.splice(i, FLORA_STRIDE);
        }
      }
      if (key !== Math.floor(p / length)) continue;
      b.frame(x, y, z, yaw);
      if (model === 'jizo') {
        b.tint('#635e55').box('stone', -1.17, 1.17, -1.35, -.06, -.77, .78);
        b.beacon(-.585, 1.162, -.259, 2.2, .91, .28, .36);
        b.wallLamp(-.585, 1.162, -.259, .7, p);
      }
      this.add(model, 0, 0, 0, sx, sy, sz);
    }
  }

  finish(group: THREE.Group, key: number, length: number) {
    this.mountain(key, length);
    const heading = poseAt(this.course, (key + .5) * length).heading;
    const visitors: WaysideVisit[] = [];
    const blocks: { name: RoadModel; placements: Instance[] }[] = [];
    for (const [name, placements] of this.groups) {
      const geometry = this.shapes.get(name)!;
      this.b.triangles += placements.length * streetTriangles(geometry);
      if (this.library?.pieces.has(name)) {
        blocks.push({ name, placements });
        continue;
      }
      const material = this.finishes.get(name) ?? this.material;
      const glass = this.panes.get(name);
      const mesh = new FrontageInstances(geometry, glass ? [material, glass] : material, placements.length);
      mesh.name = 'Wayside / ' + name;
      if (material instanceof Shida) mesh.customDepthMaterial = material.depth;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.sharedGeometry = true;
      placeWaysideInstances(name, mesh, placements, heading);
      group.add(mesh);
      useStreetInstances(mesh);
      const visit = waysideVisibility(name, mesh, group.position);
      if (visit) visitors.push(visit);
    }
    if (blocks.length) group.add(this.library!.build(blocks));
    if (!visitors.length) return;
    const place: WaysideVisit = (eye, view, zoom, player, cockpit) => {
      let omitted = 0;
      for (const visit of visitors) omitted += visit(eye, view, zoom, player, cockpit);
      return omitted;
    };
    return place;
  }
}
