import { streetAtlas, StreetTransport } from '../real/street-light';
import * as THREE from 'three';
import { Komichi } from './komichi';
import { BlockSurfaces, blockSurface } from './block-surfaces';
import { prepareStreetMetal } from './street-metal';
import { CityBlock } from './city-block';
import { TreeLens } from './tree-prefix';
import { CityBuffers } from './city-buffers';
import { StreetInstances, streetInstanceSources } from './street-instances';
import { warmBlockVertices } from '../shader-warmup';
import { paSites } from './pa-sites';
import { prepareBannerCloth } from '../real/banner-cloth';
import { neonAtlasTexture, signAtlas, type SignPools } from './signs';
import { CityMeshBuilder, WALL_LAMP_STRIDE, type CityMaterialKey } from './geometry';
import { buildLot, wallSpillReach, type CityFixture } from './buildings';
import { farLights } from './far-lights';
import { cityWires } from './wires';
import { buildRopeway } from './akechidaira-ropeway';
import { irohaKiosk } from './iroha-kiosk';
import { buildDeyama } from './deyama';
import { TOKIWA } from './tokiwa-plan';
import { irohaSpray } from './iroha-falls';
import { CASCADE } from './iroha-sites';
import { kawazuSpray } from './kawazu';
import { HIBIYA, fountainSpray } from './hibiya';
import { terrainGroundMaterial } from '../terrain';
import { realCanopyTile } from '../real/nature-terrain';
import { TOKYO_1986_STREET, createPeriodCityLayout, periodCityChunksNear, periodCityOpenAt, periodCityPlantingClear,
  type PeriodCityCourse, type PeriodCityLayout, type PeriodCityOptions, type PeriodOpenRun, type PeriodSide } from './layout';
import { cityNight, enamelSignGlow, periodCityClock, periodCityMaterials, setPeriodCityTime, shopHallDay, shopTileDay, shopTileLight, shopTilesFailed, shopWallLight, wallGi, windowLook } from './materials';
import { shedSignAbove, shopArt } from './shop-tiles';
import { shopRoom, shopRoomDay, shopRoomFit } from './shop-rooms';
import { kerbSigns, tenantWords } from './kerb-signs';
import { poolBays, shopPoolLight, shopPools } from './shop-light';
import { windowSuites } from './window-suites';
import { SikaHerd } from './shika';
import { KASUGA_BEND } from './kasuga-hollow';
import { PeriodPeople, type PeopleLook } from './people';
import type { PassingCar } from './pedestrian-wind';
import type { KerbBed } from '../real/nature-trees';
import { buildOpenGroundSlices } from './open-ground';
import { PeriodSky } from './sky';
import { PeriodSkyline, realCityTowers, snowLineCut, type PeriodDistant } from './skyline';
import { buildStreet, streetCrossings } from './street';
import { avenueTrees } from './cherry-walk';
import { riversideSlices } from './riverside';
import { portFronts } from './port-fronts';
import { PortStores } from './port-stores';
import { Ibuki } from './ibuki';
import { Akatsuki, hasBridgeGuides } from './akatsuki';
import { Mikage, shippingHall } from './mikage';
import { hallTreeGaps } from '../period-planting';
import { pachinkoEntrance } from './hall-front';
import { Kogarashi } from './kogarashi';
import { sumireLot, Sumire } from './sumire';
import { cinemaLot, Suisen } from './suisen';
import { kannaiDirectory } from './kannai-directory';
import { Harbour } from './harbour';
import { NeonSigns } from './neon-signs';
import { ShoppingStreet } from './mise';
import type { WaysideVisit } from './wayside-visibility';
import { Wayside } from './wayside';
import { roadRegion } from './roads-plan';
import { setAutumnFoliage } from '../autumn-foliage';
import { placeFloraTrees } from '../real/nature-trees';
import { floraMeshes, floraTreeMeshes } from './flora';
import { clearRoadFlora, roadPlantingClear } from './planting';
import { isRealPicture } from '../graphics';
import { paintedRidges } from '../real/painted-ridges';
import { streetGardens } from './gardens';
import { hakoneForest } from './hakone-forest';
import { realCity, realWallLamps } from '../real/city';
import { countAttachments } from './attachments';
export { periodCityAttachments } from './attachments';

export { setPeriodCityLampHeads, setPeriodCityLighting } from './materials';
export { MovingFarLights } from './far-lights';
export { ARCADE_1986_CROSSINGS, ARCADE_1986_LANDMARKS, ARCADE_1986_STREET, MOAT, TOKYO_1986_CROSSINGS, TOKYO_1986_DISTRICTS, TOKYO_1986_LANDMARKS,
  TOKYO_1986_STREET, arcadeBankAt, arcadeDistrictAt, arcadePlaceAt,
  moatWidth, periodCityGroundCut, periodCityOpenRuns, periodCityRouteFrame, type PeriodDistrict, type PeriodOpenRun, type PeriodSide } from './layout';
export { QUAY, periodFarLandmarks } from './open-ground';
export { ARCADE_DISTANT } from './skyline';
export type { CityFixture } from './buildings';

interface Chunk {
  readonly trees: readonly THREE.InstancedMesh[];
  readonly shared?: readonly THREE.InstancedMesh[];
  readonly placeWayside?: WaysideVisit;
  readonly placeShops?: (camera: THREE.Vector3, view?: THREE.Frustum) => number;
  readonly placeGlass?: (camera: THREE.Vector3) => number;
  readonly moveScenery?: (seconds: number, progress: number) => void;
  readonly group: THREE.Group; readonly fixtures: readonly CityFixture[]; readonly triangles: number; used: number;
  /** Round 26, the real picture: the chunk's small wall lamps (geometry.ts wallLamp, WALL_LAMP_STRIDE floats each). */
  readonly wallLamps?: readonly number[];
  /** Round 26, the real picture: the chunk's objects still hidden, shown a few per frame (their geometry uploads as it shows). */
  hidden?: THREE.Object3D[];
}
/** Chunks kept (hidden) after leaving the window, so a short reverse or a lap seam rebuilds nothing. */
const RETAINED_CHUNKS = 14;
type ChunkResource = THREE.BufferGeometry | THREE.InstancedMesh | THREE.BatchedMesh;
/**
 * Round 26 (the real picture's streaming): a missing chunk nearer than this (its centre, metres ahead; behind counts
 * double) is built and shown whole in one frame, as before, however long it takes; farther ones stream in by slices.
 */
const STREAM_URGENT = 240;

/** Bytes of an object's geometry the GPU receives when three.js first draws it (its attributes and index). */
function geometryBytes(object: THREE.Object3D): number {
  // The shared joinery library was warmed at course start. Each subsequent
  // chunk only uploads matrices, tints and one indirect ID per fitting.
  if (object.userData.sharedGeometry && object instanceof THREE.BatchedMesh) return object.maxInstanceCount * 84;
  const geometry = (object as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
  if (!geometry?.attributes) return 0;
  let bytes = geometry.index?.array.byteLength ?? 0;
  for (const attribute of Object.values(geometry.attributes)) bytes += (attribute as THREE.BufferAttribute).array?.byteLength ?? 0;
  return bytes;
}
const SHADOWLESS: ReadonlySet<CityMaterialKey> = new Set(['glass', 'lamp', 'sign', 'water', 'neon', 'flag', 'leaf', 'flower', 'ajisai', 'steam']);
/**
 * The painted shop fronts' level (shopArt) a failed download of their atlas set aside, null if none (review 3 #14). The
 * atlas is the pixel and clean pictures' alone: a real-picture city gets the level back, theirs set it aside again.
 */
let shopArtSetAside: number | null = null;

/**
 * The 1986 city along a street course (docs/period-city.md). The layout is
 * computed once per course; geometry is built per 80 m chunk around the
 * player, one merged mesh per material, nearest chunk first.
 */
export class PeriodCity {
  /** WebGL multi-draw support of the renderer that owns this course. */
  multiDraw = false;
  readonly surfaces = new BlockSurfaces();
  readonly group = new THREE.Group();
  private distantFinishes?: THREE.Group;
  private downstreamSpray?: ReturnType<typeof kawazuSpray>;
  private materials: Record<CityMaterialKey, THREE.Material>;
  /** What the city's material sets are made from (periodCityMaterials' arguments). */
  private readonly materialUrls: Parameters<typeof periodCityMaterials>;
  private layout: PeriodCityLayout | null = null;
  private readonly chunks = new Map<number, Chunk>();
  private readonly fixtureDistances: number[] = [];
  private readonly wallLampScores: number[] = [];
  private readonly people: PeriodPeople;
  private skyline: PeriodSkyline | null = null;
  private harbour: Harbour | null = null;
  private stores: PortStores | null = null;
  private station: Ibuki | null = null;
  private bridgeGuides: Akatsuki | null = null;
  private hall: Mikage | null = null;
  private pachinko: Kogarashi | null = null;
  private alley: Sumire | null = null;
  private cinema: Suisen | null = null;
  green: Komichi | null = null;
  private shoppingStreet: ShoppingStreet | null = null;
  private neonSigns: NeonSigns | null = null;
  private loadingFronts = false;
  private wayside: Wayside | null = null;
  private instances?: StreetInstances;
  private readonly treeLens = new TreeLens();
  beginTrees(camera: THREE.Camera) {
    if (!this.instances || !this.group.visible) return;
    for (const chunk of this.chunks.values()) if (chunk.group.visible)
      for (const mesh of chunk.trees) this.treeLens.select(mesh, camera);
    this.instances.selectTrees(this.treeLens, camera);
  }
  endTrees() { this.treeLens.end(); }
  shadowView(active: boolean) { this.instances?.shadowView(active); }
  private hills: ReturnType<typeof paintedRidges> | null = null;
  private skylineFrom: { readonly origin: { readonly lat: number; readonly lon: number } | null; readonly distant?: readonly PeriodDistant[];
    readonly late: readonly [number, number] | null } | null = null;
  private sky: PeriodSky | null = null;
  private progress = 0;
  private time = 0;
  private snow = 0;
  private signs: SignPools | null = null;
  private frame = 0;
  /** Round 26, the real picture: the chunk being built by slices, if any (dropped whenever the chunks are). */
  private pending: { readonly key: number; readonly layout: PeriodCityLayout; readonly steps: Generator<void, Chunk> } | null = null;
  /** Round 26: a streamed chunk finished last frame, its warm-up (`chunkBuilt`) due this frame, on its own. */
  private warmNext: THREE.Group | null = null;
  /** A change in the visible window and a new block finishing can retire
   * two blocks only a few frames apart. Never queue shared templates. */
  private retiring?: ChunkResource[];
  private retiringBlocks = 0;
  private readonly buffers = new CityBuffers();
  private buildWithWorldGi = true;
  /** Told of each chunk as it is built, so its shader programs can compile before it comes near. */
  chunkBuilt: ((chunk: THREE.Group) => void) | null = null;

  /**
   * `emblemUrl`: the exact SORA emblem image for the city's billboards; `spritesUrl`: the street-people sprite atlas;
   * `interiorsUrl`: the rooms seen through lit windows; `shopfrontsUrl`: the painted shop fronts (shop-tiles.ts), without
   * which the ground floors are built as before round 21; `spriteLadderUrl`: the street people's size ladder (round 21);
   * `shopfrontsDayUrl`: the shop fronts painted in daylight (round 22), without which the night painting serves at every hour;
   * `spriteLadder2Urls`: round 22's people ladder, two images within 4096 texels a side; `shopPeopleUrl`: the customers
   * standing inside the shops (round 25, shop-rooms.ts).
   */
  constructor(private readonly emblemUrl: string, spritesUrl?: string, interiorsUrl?: string, shopfrontsUrl?: string,
    spriteLadderUrl?: string, shopfrontsDayUrl?: string, spriteLadder2Urls?: readonly string[], shopPeopleUrl?: string, supporterFlag?: THREE.Texture) {
    this.group.name = 'SORA period city (Tokyo 1986)';
    // Round 26: every chunk attached or detached counts (attachments.ts; the car layer's hide plan compares it).
    countAttachments(this.group);
    this.materialUrls = [emblemUrl, interiorsUrl, shopfrontsUrl, shopfrontsDayUrl, shopPeopleUrl];
    this.materials = periodCityMaterials(...this.materialUrls);
    this.people = new PeriodPeople(spritesUrl, spriteLadderUrl, spriteLadder2Urls, supporterFlag);
    if (!shopfrontsUrl) shopArt.value = 0;
  }

  /**
   * The painted shop fronts: 0 the ground floors exactly as before round 21, 1 round 21's fronts, 2 (the default) round
   * 22's as well (landmark lobbies, flanks, car parks, warehouse doors). Setting it rebuilds the chunks.
   */
  get shopArt(): number { return shopArt.value; }
  set shopArt(value: number) {
    const next = shopTilesFailed.value && !isRealPicture() ? 0 : Math.max(0, Math.min(2, Math.round(value)));
    if (next === shopArt.value) return;
    shopArt.value = next;
    this.rebuild();
  }

  /** A world-GI toggle changes the topology of both visible and retained chunks. */
  set worldGiEnabled(enabled: boolean) {
    if (enabled === this.buildWithWorldGi) return;
    this.buildWithWorldGi = enabled;
    if (this.chunks.size > 0) this.rebuild();
  }

  /** A corrugated shed's name board over painted doors (shop-tiles.ts shedSignAbove): 1 above the canopy, 0 across the doors as round 22
   * first built it. Setting it rebuilds the chunks. */
  get shedSign(): number { return shedSignAbove.value; }
  set shedSign(value: number) {
    const next = value > 0 ? 1 : 0;
    if (next === shedSignAbove.value) return;
    shedSignAbove.value = next;
    this.rebuild();
  }

  /** Round 25 (kerb-signs.ts): 1 hangs each open painted shop's word on a bracket at head height and stands it on an A-board before
   * the shop, both facing up and down the street; 0 builds the kerb as round 24 did. Setting it rebuilds the chunks. */
  get kerbSigns(): number { return kerbSigns.value; }
  set kerbSigns(value: number) {
    const next = value > 0 ? 1 : 0;
    if (next === kerbSigns.value) return;
    kerbSigns.value = next;
    this.rebuild();
  }
  /** Round 25 (shop-light.ts): 1 lays a warm pool of light on the pavement before every lit front after dark; 0 builds the street as
   * before; 2 (GFX-CITY-2, the default) lays each pool on the drawn kerb where the road bends. Setting it rebuilds the chunks. */
  get shopPools(): number { return shopPools.value; }
  set shopPools(value: number) {
    const next = Number.isFinite(value) ? Math.max(0, Math.min(2, Math.round(value))) : 0;
    if (next === shopPools.value) return;
    shopPools.value = next;
    this.rebuild();
  }
  /** GFX-CITY-2 (shop-light.ts poolBays): 1 lays a painted front's pools bay by bay, none before a shutter tile; 0 decides once for the
   * whole front by its first tile, as before. Setting it rebuilds the chunks. */
  get poolBays(): number { return poolBays.value; }
  set poolBays(value: number) {
    const next = value > 0 ? 1 : 0;
    if (next === poolBays.value) return;
    poolBays.value = next;
    this.rebuild();
  }
  /** GFX-CITY-2 (window-suites.ts): 1 lights the upper floors suite by suite (runs of two to four windows sharing a seed); 0 seeds every
   * window as before. Setting it rebuilds the chunks. */
  get windowSuites(): number { return windowSuites.value; }
  set windowSuites(value: number) {
    const next = value > 0 ? 1 : 0;
    if (next === windowSuites.value) return;
    windowSuites.value = next;
    this.rebuild();
  }
  /** GFX-CITY-2 (materials.ts windowLook), live: x the rooms' brightness and colour ladder, y the room drawn at medium size, the sash and
   * warm atlas rooms, z the dusk lift. 0 in each as before. */
  get windowLook(): THREE.Vector3 { return windowLook.value; }
  /** GFX-CITY-2 (skyline.ts snowLineCut): 1 cuts the far mountains' faces along one snow line; 0 colours whole faces as before.
   * Setting it rebuilds the skyline. */
  get snowLineCut(): number { return snowLineCut.value; }
  set snowLineCut(value: number) {
    const next = value > 0 ? 1 : 0;
    if (next === snowLineCut.value) return;
    snowLineCut.value = next;
    if (!this.skyline || !this.skylineFrom) return;
    this.group.remove(this.skyline.group); this.skyline.dispose();
    this.skyline = new PeriodSkyline(this.skylineFrom.origin, this.skylineFrom.distant, this.skylineFrom.late); this.group.add(this.skyline.group);
  }
  /** The pools' light, live (shop-light.ts shopPoolLight): x at the facade, y its fall to the kerb, z the ends' fade, w the kerb face's share. */
  get shopPoolLight(): THREE.Vector4 { return shopPoolLight.value; }
  /** Round 25 (kerb-signs.ts): 1 gives each panel of a stacked tenant sign a whole name; 0 the slices of round 24. Setting it rebuilds the chunks. */
  get tenantWords(): number { return tenantWords.value; }
  set tenantWords(value: number) {
    const next = value > 0 ? 1 : 0;
    if (next === tenantWords.value) return;
    tenantWords.value = next;
    this.rebuild();
  }

  /**
   * Round 23: how far a lit window's light spills over the wall round it, in metres (buildings.ts wallSpillReach). 0
   * builds every facade exactly as before the round. Setting it rebuilds the chunks.
   */
  get windowSpill(): number { return wallSpillReach.value; }
  set windowSpill(value: number) {
    const next = Number.isFinite(value) ? Math.max(0, Math.min(2, value)) : 0;
    if (next === wallSpillReach.value) return;
    wallSpillReach.value = next;
    this.rebuild();
  }
  /** The facades' share of the world's bounce light, live (materials.ts wallGi): x the floor under dark pigments in the
   * night fill, y a lit window's spill, z the shops' spill on the walls, w the share of its warm pigment a lit wall shows. */
  get wallGi(): THREE.Vector4 { return wallGi.value; }

  /** The share of a lit sign's light that enamel and painted wall signs keep (materials.ts enamelSignGlow): 1 as before round 21. */
  get enamelGlow(): number { return enamelSignGlow.value; }
  set enamelGlow(value: number) { enamelSignGlow.value = Math.max(0, value); }

  /** The painted shop fronts' light, live (materials.ts shopTileLight): own light, core boost, direct-light cut, mip bias. */
  get shopLight(): THREE.Vector4 { return shopTileLight.value; }
  /** The painted shop fronts by day, live (materials.ts shopTileDay): daylight painting (0: round 21's night painting at
   * every hour), own light kept in daylight, albedo gain, golden-hours cut. */
  get shopDay(): THREE.Vector4 { return shopTileDay.value; }
  /** A painted side wall's light, live (materials.ts shopWallLight): x the fade of its lit plaster toward the tile's edges, y its level,
   * z its cores' share of the lamp boost. */
  get shopWall(): THREE.Vector3 { return shopWallLight.value; }
  /** The rooms behind the painted fronts, live (shop-rooms.ts shopRoom): x a shop's depth (m), y a hall's, z the people inside, w the
   * side walls' shelving. x and y 0 hang the flat paintings of round 22. */
  get shopRoom(): THREE.Vector4 { return shopRoom.value; }
  /** By day, the share of the daylight painting's light a room's surfaces keep (shop-rooms.ts shopRoomDay). */
  get shopRoomDay(): number { return shopRoomDay.value; }
  set shopRoomDay(value: number) { shopRoomDay.value = Math.max(0, Math.min(1, value)); }
  /** The share of the window a room's far side wall (x a shop's, y a hall's) or its ceiling and floor (z) may take at a slant, live
   * (shop-rooms.ts shopRoomFit): the room is no deeper than that allows. */
  get shopRoomFit(): THREE.Vector3 { return shopRoomFit.value; }
  /** The share of the daylight painting an office hall takes, live (materials.ts shopHallDay): 0 keeps its night painting by day. */
  get shopHall(): number { return shopHallDay.value; }
  set shopHall(value: number) { shopHallDay.value = Math.max(0, Math.min(1, value)); }
  /** The city's night factor (0 by day, 1 and over at night), which fades the daylight shop fronts out. */
  get night(): number { return cityNight.value; }

  /** Drop every built chunk and build the window around the player again at once (a build-time switch changed). */
  rebuild(): void {
    this.releaseRetired();
    this.instances?.dispose();
    for (const chunk of this.chunks.values()) this.dispose(chunk);
    this.chunks.clear(); this.pending = null; this.warmNext = null;
    this.pictureMaterials();
    this.update(this.progress, true);
  }

  get active(): boolean { return this.layout !== null; }
  speakerSites() { return this.layout ? paSites(this.layout) : new Set<number>(); }
  /** A cinema, office or pachinko hall can first appear beyond the starting
   * grid. Warm its shared geometry and print before the course opens. */
  preparePrintedFronts(): boolean {
    // The stock shopfronts are replaced when the course art arrives.
    // Compiling before that swap uploads textures for the wrong buildings
    // and leaves the first reflection capture to finish loading the street.
    if (this.loadingFronts) return false;
    if (this.layout && !this.distantFinishes) {
      // The first granite, water and service-station blocks can be kilometres
      // away. Let the course compiler see their plain RGB vertex layout and
      // upload both office prints before GO. No distant block is built here.
      const group = this.distantFinishes = new THREE.Group();
      group.name = 'Course surface warm-up';
      group.visible = false;
      group.userData.soraWarm = true;
      const keys: CityMaterialKey[] = [];
      const { street, lots } = this.layout;
      // The spray's first program query can otherwise block the browser
      // while the Tokiwa chunk streams in. Prepare the actual point cloud
      // in its chunk coordinates and transfer it when the block arrives.
      if (street.hakone1986 && isRealPicture()) {
        const key = Math.floor(TOKIWA / this.layout.chunkLength);
        if (!this.chunks.has(key)) {
          const origin = this.layout.chunks.get(key)?.[0] ?? { x: 0, z: 0 };
          this.downstreamSpray = kawazuSpray(this.layout.course, origin, periodCityClock, cityNight);
          group.add(this.downstreamSpray);
        }
      }
      if (street.riverside || street.nikkoStations) keys.push('water','granite');
      if (street.riverside === 'hakone') keys.push('ajisai');
      if (lots.some(l => l.typology === 'station' && l.row === 1)) keys.push('forecourt');
      if (keys.length) {
        const geometry = new THREE.BufferGeometry();
        for (const attr of ['position','normal','color','uv'])
          geometry.setAttribute(attr, new THREE.Float32BufferAttribute(0,attr === 'uv' ? 2 : 3));
        geometry.boundingSphere = new THREE.Sphere();
        for (const key of keys) group.add(new THREE.Mesh(geometry,this.materials[key]));
      }
      if (group.children.length) this.group.add(group);
    }
    return (this.wayside?.prepare(this.group) ?? true) && (this.pachinko?.prepare(this.group) ?? true)
      && (this.alley?.prepare(this.group) ?? true) && (this.cinema?.prepare(this.group) ?? true);
  }
  /** Use the unused part of the existing street cache before the first
   * course compile. Build at most one block per loading frame and leave
   * the normal visibility window alone. Once racing, regular eviction
   * reclaims this space for the road behind the car. */
  prepareOpening(renderer?: THREE.WebGLRenderer): boolean {
    const layout = this.layout;
    if (!layout || this.pending || this.warmNext || realCity.streamMs <= 0) return true;
    const active = periodCityChunksNear(layout, this.progress);
    if (this.chunks.size >= active.length + RETAINED_CHUNKS) return true;
    const keys = periodCityChunksNear(layout, this.progress, 110, 560 + layout.chunkLength * 12);
    for (const key of keys) {
      if (this.chunks.has(key) || active.includes(key)) continue;
      const chunk = this.build(key, layout);
      chunk.group.visible = false;
      this.chunks.set(key, chunk);
      // The initial compiler below sees all their shaders. Keep packing
      // the geometry of completed rows off the driving frames as well.
      const rows: THREE.BufferGeometry[] = [];
      if (this.multiDraw) this.surfaces.prepare(true, rows);
      if (renderer) warmBlockVertices(renderer, chunk.group, rows);
      return false;
    }
    return true;
  }

  mountainSurface() { return this.wayside?.mountainSurface(); }
  private transport?: StreetTransport;
  get courseArtReady() {
    const scene = this.harbour?.ready ?? this.hills?.artReady;
    const prints = this.layout?.lots.some(l => l.typology === 'station' && l.row === 1)
      ? this.materials.forecourt.userData.ready : undefined;
    if (!this.neonSigns && !this.wayside && !this.sky?.ready && !prints) return scene;
    const verge = this.layout?.street.riverside === 'hakone' ? this.materials.ajisai.userData.ready : undefined;
    return Promise.all([this.neonSigns?.ready, this.people.herd?.ready, this.green?.ready, this.shoppingStreet?.ready, this.wayside?.ready, this.stores?.ready, this.station?.ready,
      this.hall?.ready, this.cinema?.ready, this.alley?.ready, this.pachinko?.ready, this.bridgeGuides?.ready, this.sky?.ready, scene, verge, prints, this.transport?.ready]);
  }
  /** The street people's look (people.ts PeopleLook): read it, or change it live (resolves when its image has loaded). */
  peopleLook(): PeopleLook { return this.people.options(); }
  setKerbBeds(beds: readonly KerbBed[]): void { this.people.setKerbBeds(beds); }
  configurePeople(look: Partial<PeopleLook>): Promise<void> { return this.people.configure(look); }
  /** The sign atlases initially have blank emblems. Let their font and
   * image callbacks finish before the first detailed race frame. */
  artReady(): Promise<void> {
    const art = [this.materials.shop.userData.ready as Promise<void> | undefined, this.people.ready()];
    if (isRealPicture()) {
      if (this.layout?.lots.some(l => l.typology === 'station' && l.row === 1)) art.push(this.materials.forecourt.userData.ready);
      art.push(signAtlas(this.emblemUrl).ready, neonAtlasTexture(this.emblemUrl).ready, this.materials.painted.userData.ready,
        this.materials.lamp.userData.ready);
    }
    return Promise.all(art).then(() => undefined);
  }
  /** The renderer's MAX_TEXTURE_SIZE: a street-people ladder taller than it is not drawn (people.ts). */
  set maxTextureSize(texels: number) { this.people.maxTextureSize = texels; }
  /** Scene pixels to an art cell while the pixel-art pass draws (0 otherwise), for the sprites' cell-by-cell sampling. */
  setArtCell(pixels: number): void { this.people.setArtCell(pixels); }
  /** Reuse the street plan and spring plantings for the road's shadow field. */
  get avenueFronts() { return this.layout?.lots; }
  avenueTrees() {
    return this.layout && !this.layout.course.storySummer && (this.layout.street.nikkoStations || this.layout.street.riverside === 'nikko')
      ? avenueTrees(this.layout, 0, this.layout.course.length + 16) : undefined;
  }
  /** The zebra crossings' progress (m), for the real picture's road paint (real/road.ts). */
  zebraCrossings(): readonly number[] { return this.layout ? streetCrossings(this.layout) : []; }

  hallTreeGaps() {
    const layout = this.layout;
    return hallTreeGaps(layout?.lots ?? [], layout?.course.circuit ? layout.course.length : 0);
  }
  /** Use the active scenery for kerbs, rails and road lights on both street and Arcade courses. */
  get nikko1986() { return !!this.layout?.street.nikkoStations; }
  get hakone1986() { return !!this.layout?.street.hakone1986; }
  bridges() { return this.layout?.crossings ?? []; }
  approaches() { return this.layout ? [...this.layout.landmarks.filter(l => l.approach), ...this.layout.railApproaches, ...(this.layout.street.approaches ?? [])] : []; }
  /** The moat water, so the race can give it the road's specular ceilings. */
  get water(): THREE.MeshStandardMaterial { this.pictureMaterials(); return this.materials.water as THREE.MeshStandardMaterial; }

  /** `origin` (the course's real latitude and longitude) adds the distant 1986 skyline; `distant` adds far mountains. */
  setCourse(course: PeriodCityCourse, options: PeriodCityOptions & { readonly origin?: { readonly lat: number; readonly lon: number };
    readonly valley?: boolean; readonly distant?: readonly PeriodDistant[]; readonly snow?: number; readonly signs?: SignPools | null }): void {
    this.clear();
    this.pictureMaterials();
    this.layout = createPeriodCityLayout(course, isRealPicture() ? { ...options, real: true } : options);
    const atlas = isRealPicture() && typeof window !== 'undefined' ? streetAtlas(this.layout) : null;
    if (atlas) this.transport = new StreetTransport(this.layout,atlas);
    if (isRealPicture() && this.layout.street.namedWarehouse && typeof window !== 'undefined') {
      const freight = this.harbour = new Harbour(this.layout);
      this.group.add(freight.group);
      // If decoding outlasts the first compile, warm both paint variants as
      // soon as the meshes arrive, before the first loading gate is in sight.
      void freight.ready.then(() => {
        if (this.harbour === freight) this.chunkBuilt?.(freight.group);
      });
    }
    if (isRealPicture() && typeof window !== 'undefined') {
      const region = roadRegion(this.layout) ?? (this.layout.lots.some(l => l.typology === 'station' && l.row === 1) ? 'stations' : undefined);
      if (region) {
        this.wayside = new Wayside(this.layout, region, cityNight, undefined, undefined, this.multiDraw);
        this.instances = new StreetInstances();
        this.group.add(this.instances.group);
      }
      if (this.layout.street.seaPark && this.layout.districtAt(0, -1) === 'quay') this.stores = new PortStores();
      if (this.layout.landmarks.some(site => site.kind === 'sakuragicho-station')) this.station = new Ibuki(cityNight);
      if (hasBridgeGuides(this.layout)) this.bridgeGuides = new Akatsuki(cityNight);
      if (this.layout.lots.some(shippingHall)) this.hall = new Mikage(cityNight);
      if (this.layout.lots.some(pachinkoEntrance)) this.pachinko = new Kogarashi(cityNight, periodCityClock);
      if (this.layout.lots.some(sumireLot)) this.alley = new Sumire(cityNight);
      if (this.layout.lots.some(cinemaLot)) this.cinema = new Suisen(cityNight);
      if (this.people.walkers && this.layout.localsAt(KASUGA_BEND)?.kind === 'deer') {
        this.people.herd = new SikaHerd();
        this.group.add(this.people.herd.group);
      }
      this.green = new Komichi();
      this.group.add(this.green.group);
      this.shoppingStreet = new ShoppingStreet(this.layout, cityNight);
      const neon = this.neonSigns = new NeonSigns(this.layout, periodCityClock, cityNight);
      this.loadingFronts = true;
      void Promise.all([neon.ready, this.shoppingStreet.ready, this.wayside?.ready, this.stores?.ready, this.station?.ready,
        this.hall?.ready, this.cinema?.ready, this.alley?.ready, this.pachinko?.ready, this.bridgeGuides?.ready]).then(() => {
        if (this.neonSigns !== neon) return;
        this.loadingFronts = false;
        if (this.chunks.size || this.pending) this.rebuild();
      }, () => {
        // Let courseArtReady report a failed request to the normal error handler.
        if (this.neonSigns === neon) this.loadingFronts = false;
      });
    }
    setAutumnFoliage(this.layout.street.autumn ? 1 : 0);
    // The observation ridge is the first use of a canopy map on this route.
    // Request it now so the last bend never reveals an untextured hillside.
    if (isRealPicture() && this.layout.street.akechidairaSummit) realCanopyTile(!!this.layout.street.autumn);
    this.snow = options.snow ?? 0; this.signs = options.signs ?? null;
    this.group.add(this.people.mesh, this.people.shadows);
    if (this.people.walkers) this.group.add(this.people.walkers.mesh);
    if (this.people.spectators) this.group.add(this.people.spectators.mesh);
    this.sky = new PeriodSky(this.layout, this.emblemUrl); this.group.add(this.sky.group);
    if (isRealPicture() && (options.valley || this.layout.street.arches?.some(arch => arch.kind === 'heian-torii'))) {
      this.hills = paintedRidges(!!this.layout.street.autumn, options.valley ? course.poses : undefined, this.layout.street.nikkoStations ? 'nikko' : this.layout.street.riverside ?? 'hakone');
      this.group.add(this.hills);
    }
    if (options.origin || options.distant?.length) {
      // Round 27 (CITY): the real picture's far office towers round the circuit (the street plan's realTowers).
      const towers = isRealPicture() && this.layout.street.realTowers ? realCityTowers(course, this.layout.street.realTowers) : [];
      const distant = towers.length ? [...options.distant ?? [], ...towers] : options.distant;
      this.skylineFrom = { origin: options.origin ?? null, distant, late: isRealPicture() ? this.layout.street.lateRooms ?? null : null };
      this.skyline = new PeriodSkyline(options.origin ?? null, distant, this.skylineFrom.late); this.group.add(this.skyline.group);
    }
    this.group.userData.periodCityStats = { lots: this.layout.lots.length, ...this.layout.stats };
  }

  clear(): void {
    // A course change needs no spare pages, including those still in
    // the GPU retirement queue or belonging to the current window.
    this.buffers?.clear();
    this.releaseRetired();
    setAutumnFoliage(0);
    this.transport?.dispose(); this.transport = undefined;
    this.harbour?.dispose(); this.harbour = null;
    this.stores?.dispose(); this.stores = null;
    this.station?.dispose(); this.station = null;
    this.bridgeGuides?.dispose(); this.bridgeGuides = null;
    this.hall?.dispose(); this.hall = null;
    this.pachinko?.dispose(); this.pachinko = null;
    this.alley?.dispose(); this.alley = null;
    this.cinema?.dispose(); this.cinema = null;
    this.people.herd?.dispose(); this.people.herd = undefined;
    this.green?.dispose(); this.green = null;
    this.shoppingStreet?.dispose(); this.shoppingStreet = null;
    this.neonSigns?.dispose(); this.neonSigns = null; this.loadingFronts = false;
    this.wayside?.dispose(); this.wayside = null;
    this.downstreamSpray?.geometry.dispose();
    this.downstreamSpray = undefined;
    this.distantFinishes = undefined;
    this.instances?.dispose(); this.instances = undefined;
    this.hills?.geometry.dispose(); this.hills?.material.dispose(); this.hills = null;
    this.skyline?.dispose(); this.skyline = null; this.skylineFrom = null;
    this.sky?.dispose(); this.sky = null;
    for (const chunk of this.chunks.values()) this.dispose(chunk);
    this.chunks.clear(); this.pending = null; this.warmNext = null; this.layout = null; this.people.clear(); this.group.clear();
  }

  /**
   * Walk the crowds near `progress` and run the neon, chasing bulbs, banners and the sky at render time `time` (seconds);
   * `wetness` (0-1, the road's) opens umbrellas.
   */
  animate(progress: number, time: number, wetness = 0, eye?: THREE.Vector3, traffic?: readonly PassingCar[]): void {
    this.progress = progress; this.time = time;
    setPeriodCityTime(time);
    this.harbour?.animate(time);
    this.people.update(this.layout, progress, time, wetness, eye, traffic);
    if (this.layout?.street.akechidairaSummit || this.layout?.street.riverside === 'hakone') {
      for (const chunk of this.chunks.values()) chunk.moveScenery?.(time, progress);
    }
  }

  /**
   * Stream the window around `progress`: build missing chunks nearest first,
   * at most `budget` per call unless `immediate` (a course start or seek).
   */
  update(progress: number, immediate = false, budget = 1): void {
    const layout = this.layout; if (!layout) return;
    this.harbour?.update(progress);
    // The painted shop-front atlas (the pixel and clean pictures') could not be loaded: build without it from here on,
    // and again what was built with it. Review 3 #14: the real picture's photographed fronts do not use it, so its city
    // builds at the level the failure set aside.
    const real = isRealPicture(), paintedFailed = shopTilesFailed.value && !real;
    if (paintedFailed && shopArt.value > 0) { shopArtSetAside = shopArt.value; shopArt.value = 0; for (const chunk of this.chunks.values()) this.dispose(chunk); this.chunks.clear(); this.warmNext = null; immediate = true; }
    else if (!paintedFailed && shopArtSetAside !== null) { shopArt.value = shopArtSetAside; shopArtSetAside = null; for (const chunk of this.chunks.values()) this.dispose(chunk); this.chunks.clear(); this.warmNext = null; immediate = true; }
    this.frame++;
    const wanted = periodCityChunksNear(layout, progress);
    const { course } = layout;
    const distance = (key: number) => {
      let delta = (key + .5) * layout.chunkLength - progress;
      if (course.circuit) delta = ((delta + course.length / 2) % course.length + course.length) % course.length - course.length / 2;
      return delta < 0 ? -delta * 2 : delta;
    };
    if (wanted.some(key => !this.chunks.has(key))) wanted.sort((a, b) => distance(a) - distance(b));
    // Round 26, the real picture: a chunk still far ahead streams in, `realCity.streamMs` of building per frame (a lot
    // or one material's geometry at a time), its warm-up the next frame, then its objects shown `streamMB` a frame. A
    // course start, a seek and a chunk near the car are built whole at once, as in the other pictures.
    const stream = !immediate && real && realCity.streamMs > 0;
    if (!stream) this.releaseRetired();
    if (!stream || this.pending?.layout !== layout) this.pending = null;
    const warm = this.warmNext;
    this.warmNext = null;
    if (warm) this.chunkBuilt?.(warm);
    // Only the real picture streams, so only its chunks have objects still hidden (review 3 #13: no walk in the others).
    if (real && (!warm || immediate)) this.reveal(distance, immediate);
    let built = 0, sliced = warm !== null; // A warm-up's frame builds nothing more far ahead.
    for (const key of wanted) {
      let chunk = this.chunks.get(key);
      if (!chunk) {
        if (!immediate && built >= budget) continue;
        if (stream && distance(key) >= STREAM_URGENT) {
          if (sliced) continue; // One chunk's slice a frame, the nearest missing first.
          sliced = true;
          const done = this.slice(key, layout, performance.now() + realCity.streamMs);
          if (!done) continue;
          chunk = done; this.chunks.set(key, chunk); built++;
          this.group.add(chunk.group);
          if (realCity.streamMB > 0) for (const object of chunk.hidden = [...chunk.group.children]) object.visible = false;
          this.warmNext = chunk.group;
        } else {
          chunk = this.build(key, layout); this.chunks.set(key, chunk); built++;
          this.chunkBuilt?.(chunk.group);
        }
      }
      chunk.used = this.frame; chunk.group.visible = true;
    }
    const limit = wanted.length + RETAINED_CHUNKS;
    const evict: [number, Chunk][] | null = this.chunks.size > limit ? [] : null;
    for (const [key, chunk] of this.chunks) if (!wanted.includes(key)) {
      chunk.group.visible = false;
      evict?.push([key, chunk]);
    }
    if (evict) {
      // Keep the first block on the time budget when a second one leaves
      // during construction. Bound retention even under rapid seeks.
      const leaving = this.chunks.size - limit;
      const queued = this.retiring?.length ? this.retiringBlocks : 0;
      if (queued + leaving > 2) this.releaseRetired();
      const queue = stream && leaving <= 2 ? (this.retiring ??= []) : undefined;
      this.retiringBlocks = queue ? (queue.length ? queued : 0) + leaving : 0;
      evict.sort((a, b) => a[1].used - b[1].used);
      for (const [key, chunk] of evict) {
        if (this.chunks.size <= limit) break;
        this.dispose(chunk, queue);
        this.chunks.delete(key);
      }
    } else if (!sliced && !built && this.retiring?.length) {
      this.releaseRetired(performance.now() + Math.min(.3, realCity.streamMs));
    }
    let triangles = 0, visible = 0;
    for (const chunk of this.chunks.values()) if (chunk.group.visible) { triangles += chunk.triangles; visible++; }
    if (this.multiDraw) this.surfaces.prepare(immediate);
    this.group.userData.periodCityFrame = { visibleChunks: visible, builtThisFrame: built, triangles };
  }

  /** Keep the distant landmarks in their true directions around the camera; fly the airship, balloons and searchlights. */
  placeSkyline(camera: THREE.Vector3, daylight: number, openRoad = 0, lens?: THREE.Camera, player?: THREE.Vector3, cockpit = false): void {
    if (this.hills) {
      this.hills.material.uniforms.daylight!.value = daylight;
      this.hills.material.uniforms.openRoad!.value = openRoad;
    }
    this.skyline?.update(camera, daylight);
    this.sky?.update(camera, this.progress, this.time, cityNight.value, isRealPicture() ? openRoad : 0);
    // The slots light the real picture's walls alone (review 3 #13: the others leave them as they are).
    if (this.neonSigns) {
      let view: THREE.Frustum | undefined, zoom = 1;
      if (lens && this.wayside) {
        lens.updateMatrixWorld();
        view = this.wayside.view.setFromProjectionMatrix(this.wayside.projection.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse));
        zoom = Math.max(1, lens.projectionMatrix.elements[5]! * .52);
      }
      this.instances?.reset();
      this.green?.begin(view);
      this.neonSigns.beginFrame();
      let triangles = 0;
      for (const chunk of this.chunks.values()) if (chunk.group.visible) {
        placeFloraTrees(chunk.trees, chunk.group.position, camera);
        this.green?.visit(chunk.group, camera);
        const omitted = chunk.placeWayside?.(camera, view, zoom, player, cockpit) ?? 0;
        triangles += chunk.triangles - omitted + (chunk.placeGlass?.(camera) ?? 0) + (chunk.placeShops?.(camera, view) ?? 0);
        if (view && chunk.shared) this.instances?.add(chunk.shared, view, camera);
      }
      this.instances?.finish();
      const stats = this.group.userData.periodCityFrame;
      if (stats) stats.triangles = triangles;
    }
    if (isRealPicture()) this.placeWallLamps(camera);
  }

  /**
   * Round 26, the real picture: the few small wall lamps the wall shader lights its walls from (real/city.ts
   * realWallLamps, eight): of the visible chunks', those nearest a point 12 m along the course ahead of the car, within
   * 60 m of the camera; the rest of the slots dark.
   */
  private placeWallLamps(camera: THREE.Vector3): void {
    const slots = realWallLamps.value, best = this.wallLampScores;
    let used = 0;
    if (realCity.wallLamps > 0) {
      const ahead = this.progress + 12, length = this.layout?.course.length ?? 0, circuit = !!this.layout?.course.circuit;
      for (const chunk of this.chunks.values()) {
        const lamps = chunk.wallLamps; if (!lamps || !chunk.group.visible) continue;
        for (let o = 0; o < lamps.length; o += WALL_LAMP_STRIDE) {
          const dx = lamps[o]! - camera.x, dy = lamps[o + 1]! - camera.y, dz = lamps[o + 2]! - camera.z;
          if (dx * dx + dy * dy + dz * dz > 60 * 60) continue;
          let along = lamps[o + 4]! - ahead;
          if (circuit && length > 0) along = ((along + length / 2) % length + length) % length - length / 2;
          const score = Math.abs(along);
          // Insert into the best prefix (equal scores keep chunk and lamp order).
          let i = Math.min(used, slots.length);
          if (i === slots.length) { if (score >= best[i - 1]!) continue; i--; } else used++;
          while (i > 0 && best[i - 1]! > score) { best[i] = best[i - 1]!; slots[i]!.copy(slots[i - 1]!); i--; }
          best[i] = score; slots[i]!.set(lamps[o]!, lamps[o + 1]!, lamps[o + 2]!, lamps[o + 3]!);
        }
      }
    }
    for (let i = used; i < slots.length; i++) slots[i]!.w = 0;
  }

  /** Shop lights of the visible chunks, nearest first. */
  nearestFixtures(position: THREE.Vector3, count: number, out: CityFixture[] = []): CityFixture[] {
    out.length = 0;
    if (count === 0) return out;
    const distances = this.fixtureDistances;
    for (const chunk of this.chunks.values()) if (chunk.group.visible) for (const fixture of chunk.fixtures) {
      const distance = fixture.position.distanceToSquared(position);
      if (!(distance < 70 ** 2)) continue;
      // Insert into the nearest prefix. Equal distances retain chunk and fixture order.
      let i = out.length;
      if (i === count) {
        if (distance >= distances[i - 1]!) continue;
        i--;
      }
      while (i > 0 && distances[i - 1]! > distance) {
        distances[i] = distances[i - 1]!;
        out[i] = out[i - 1]!;
        i--;
      }
      distances[i] = distance;
      out[i] = fixture;
    }
    out.length = Math.min(out.length, count);
    return out;
  }

  /** Every shop light of the visible chunks within `range` of a point, in chunk order (round 23: the bounce light's candidates). */
  fixturesNear(position: THREE.Vector3, range: number, out: CityFixture[] = []): CityFixture[] {
    let count = 0;
    const limit = range * range;
    for (const chunk of this.chunks.values()) if (chunk.group.visible) for (const fixture of chunk.fixtures)
      if (fixture.position.distanceToSquared(position) < limit) out[count++] = fixture;
    out.length = count;
    return out;
  }

  plantingClear(x: number, z: number, radius: number): boolean {
    return !this.layout || (roadPlantingClear(this.layout.course, x, z, radius) && periodCityPlantingClear(this.layout, x, z, radius));
  }

  /** The moat, park or shrine precinct at a progress and side, if any. */
  openAt(p: number, side: PeriodSide): PeriodOpenRun | null {
    return this.layout ? periodCityOpenAt(this.layout, p, side) : null;
  }

  /** A chunk built whole, at once (a course start, a seek, a chunk near the car, and every chunk outside the real picture). */
  private build(key: number, layout: PeriodCityLayout): Chunk {
    // The pending slices of this chunk, if any, are finished rather than thrown away.
    const pending = this.pending?.key === key && this.pending.layout === layout ? this.pending : null;
    if (pending) this.pending = null;
    const steps = pending?.steps ?? this.buildSteps(key, layout);
    let step = steps.next();
    while (!step.done) step = steps.next();
    this.group.add(step.value.group);
    return step.value;
  }

  /**
   * Round 26, the real picture: build `key` by slices until `until` (performance.now(), at least one slice), returning the
   * chunk once its last slice is done (not yet in the city's group), else null.
   */
  private slice(key: number, layout: PeriodCityLayout, until: number): Chunk | null {
    if (this.pending?.key !== key) this.pending = { key, layout, steps: this.buildSteps(key, layout) };
    const steps = this.pending.steps;
    for (;;) {
      const step = steps.next();
      if (step.done) { this.pending = null; return step.value; }
      if (performance.now() >= until) return null;
    }
  }

  /**
   * Round 26, the real picture: show a streamed chunk's hidden objects, nearest chunk first, up to `realCity.streamMB` of
   * their geometry this frame (at least one object; three.js uploads a geometry the first frame it draws it). A chunk
   * the car has come near, and every chunk with `all`, shows whole.
   */
  private reveal(distance: (key: number) => number, all: boolean): void {
    let bytes = 0;
    const budget = realCity.streamMB * 1e6;
    for (const [key, chunk] of this.chunks) {
      const hidden = chunk.hidden;
      if (!hidden?.length) continue;
      const whole = all || budget <= 0 || distance(key) < STREAM_URGENT;
      while (hidden.length && (whole || bytes === 0 || bytes < budget)) {
        const object = hidden.shift()!;
        object.visible = true;
        bytes += geometryBytes(object) || 1;
      }
      if (!hidden.length) chunk.hidden = undefined;
    }
  }

  /** The steps of one chunk's build: a lot, the open ground, the street, then each material's geometry; returns the chunk. */
  private *buildSteps(key: number, layout: PeriodCityLayout): Generator<void, Chunk> {
    const lots = layout.chunks.get(key) ?? [];
    const origin = lots[0] ?? { x: 0, z: 0 };
    const builder = new CityMeshBuilder(origin.x, origin.z, this.buildWithWorldGi), fixtures: CityFixture[] = [];
    builder.measureTimber = isRealPicture();
    builder.snow = this.snow; builder.signs = this.signs; builder.spillBelow = isRealPicture() && realCity.sillStreaks > 0;
    builder.lateRooms = isRealPicture() ? layout.street.lateRooms ?? null : null;
    const shops = this.shoppingStreet?.chunk(builder);
    const glass = this.neonSigns?.chunk(builder);
    const models = this.wayside?.chunk(builder);
    const group = new CityBlock();
    const theatre = this.cinema?.attach(builder, group, lots, fixtures);
    for (const lot of lots) {
      if (lot === theatre || !models?.front(lot, layout.course, fixtures))
        buildLot(builder, lot, fixtures, layout.course, layout.groundHeightAt, lot === theatre);
      yield;
    }
    this.station?.attach(builder, group);
    this.hall?.attach(builder, group, lots);
    this.pachinko?.attach(builder, group, lots, fixtures);
    this.alley?.attach(builder, group, lots, fixtures);
    this.bridgeGuides?.attach(builder, group);
    yield;
    if (isRealPicture() && realCity.signage > 0) for (const lot of lots) kannaiDirectory(builder, lot);
    yield* buildOpenGroundSlices(builder, layout, key * layout.chunkLength, (key + 1) * layout.chunkLength, this.snow);
    yield;
    buildStreet(builder, layout, key * layout.chunkLength, (key + 1) * layout.chunkLength);
    yield;
    if (isRealPicture()) streetGardens(builder, layout, key * layout.chunkLength, (key + 1) * layout.chunkLength);
    if (isRealPicture()) hakoneForest(builder, layout, key * layout.chunkLength, (key + 1) * layout.chunkLength);
    yield* riversideSlices(builder, layout, key * layout.chunkLength, (key + 1) * layout.chunkLength);
    yield;
    const stores = isRealPicture() ? portFronts(builder, layout, key, this.stores) : undefined;
    if (isRealPicture() && layout.street.akechidairaSummit) irohaKiosk(builder, layout, key);
    group.name = `Period city chunk ${key}`; group.position.set(origin.x, 0, origin.z);
    if (isRealPicture() && layout.street === TOKYO_1986_STREET && key === Math.floor(HIBIYA.fountain / layout.chunkLength))
      group.add(fountainSpray(layout.course, origin, periodCityClock, cityNight));
    if (isRealPicture() && layout.street.mountainWoods === 'irohazaka' && key === Math.floor(CASCADE / layout.chunkLength))
      group.add(irohaSpray(layout.course, origin, periodCityClock, cityNight));
    if (layout.street.hakone1986 && key === Math.floor(TOKIWA / layout.chunkLength)) {
      group.add(this.downstreamSpray ?? kawazuSpray(layout.course, origin, periodCityClock, cityNight));
      this.downstreamSpray = undefined;
    }
    const moveScenery = layout.street.akechidairaSummit && key === Math.floor(layout.course.poses.at(-1)!.p / layout.chunkLength)
      ? buildRopeway(builder, layout, group, this.materials, layout.street.autumn
        ? terrainGroundMaterial(1, 'autumn') : terrainGroundMaterial(), isRealPicture())
      : isRealPicture() ? buildDeyama(builder, layout, key, group, this.materials) : undefined;
    moveScenery?.(this.time, this.progress);
    if (stores) group.add(stores);
    const placeWayside = models?.finish(group, key, layout.chunkLength);
    yield;
    const placeGlass = glass?.finish(group, key, layout.chunkLength);
    // Decode the opening shops during grid preparation and later trades
    // while their blocks are still at the far end of the stream window.
    shops?.prepareCounters();
    const placeShops = shops?.finish(group, this.materials.shop);
    clearRoadFlora(layout.course, builder);
    yield;
    const solids = new Map<CityMaterialKey,THREE.Mesh<THREE.BufferGeometry,THREE.Material>>();
    for (const result of builder.finishSlices(isRealPicture() ? this.buffers : undefined)) {
      if (!result) { yield; continue; }
      const [material, geometry] = result;
      if (material === 'flag' && isRealPicture()) prepareBannerCloth(geometry);
      const mesh = this.multiDraw ? blockSurface(material, geometry, this.materials[material])
        : new THREE.Mesh(geometry, this.materials[material]);
      mesh.name = `Period city ${key} ${material}`;
      if (material === 'metal' && this.multiDraw) {
        yield;
        yield* prepareStreetMetal(mesh, layout.course, key * layout.chunkLength, group.position);
      }
      solids.set(material,mesh);
      // A painted shop front (round 21) is flat in its opening: it casts no shadow.
      mesh.castShadow = !SHADOWLESS.has(material) && material !== 'shop'; mesh.receiveShadow = material !== 'lamp';
      // Round 25's light pools (shop-light.ts) are light on the pavement, not a surface: no shadow either way.
      if (material === 'pool') mesh.castShadow = mesh.receiveShadow = false;
      group.add(mesh);
      yield;
    }
    // The far street's lamps, lanterns and box signs as glowing points (far-lights.ts).
    const lights = farLights(builder.beacons);
    if (lights) group.add(lights);
    // The overhead wires as screen-space lines (wires.ts).
    const wires = cityWires(builder.wires);
    if (wires) group.add(wires);
    // The modelled maples, cedars and grass of the autumn routes (flora.ts).
    for (const mesh of floraMeshes(builder.flora, this.green?.plant.bind(this.green, group))) group.add(mesh);
    // Round 26: the real picture's maples and cedars as its photographed trees (none in the other pictures).
    const cherryAvenue = !layout.course.storySummer && (layout.street.nikkoStations || layout.street.riverside === 'nikko');
    const trees = floraTreeMeshes(builder.flora, 0, cherryAvenue, builder);
    for (const mesh of trees) {
      this.green?.trees(group, mesh);
      group.add(mesh);
    }
    if (isRealPicture() && !moveScenery) group.holdPlacements();
    group.updateMatrixWorld(true);
    if (this.multiDraw) {
      this.surfaces.add(key, group, solids);
      group.userData.solidIndex = key;
    }
    const shared = this.instances ? streetInstanceSources(group, trees) : undefined;
    return { group, trees, shared, fixtures, placeGlass, placeShops, placeWayside, triangles: builder.triangles, used: this.frame, wallLamps: builder.wallLamps, moveScenery };
  }

  /**
   * Round 26 (Codex review #3): the material set of the picture the page draws now (materials.ts keeps one per picture
   * family), asked for whenever the whole city is about to be built again, so a course entered after Settings -> Picture
   * never mixes the old picture's materials with the new one's geometry. (A city made without its constructor, as the
   * tests make one, keeps the materials it was given.)
   */
  private pictureMaterials(): void { if (this.materialUrls) this.materials = periodCityMaterials(...this.materialUrls); }

  private releaseResource(resource: ChunkResource) {
    resource.dispose();
    if (resource instanceof THREE.BufferGeometry) this.buffers?.retired(resource);
  }

  private releaseRetired(until = Infinity): void {
    const queue = this.retiring;
    if (!queue?.length) return;
    do {
      this.releaseResource(queue.pop()!);
    } while (queue.length && (until === Infinity || performance.now() < until));
  }

  private dispose(chunk: Chunk, queue?: ChunkResource[]): void {
    // Stop drawing immediately, including the combined street rows. Three
    // may release dozens of VAOs and buffers for a single former shop.
    const release = (object: ChunkResource) => { if (queue) queue.push(object); else this.releaseResource(object); };
    if (chunk.group.userData.solidIndex !== undefined) this.surfaces.remove(chunk.group.userData.solidIndex, release);
    chunk.group.traverse(object => {
      if (object instanceof THREE.BatchedMesh) release(object);
      // Round 26: the real picture's flora trees share their templates' geometry (real/nature-trees.ts).
      else if (object.userData.sharedGeometry && object instanceof THREE.InstancedMesh) release(object);
      else if (object instanceof THREE.Mesh || object instanceof THREE.Points) release(object.geometry);
    });
    this.group.remove(chunk.group);
  }
}
