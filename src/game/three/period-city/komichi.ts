import * as THREE from 'three';
import { natureMaterials, natureUniforms } from '../real/nature-trees';
import { CityBlock } from './city-block';
import { FLORA_KIND } from './flora';
import { prepareStreetInstances, simplifierReady, useStreetInstances } from './street-detail';
import { komichiModel } from './komichi-model';
import { plantingMaterials } from './komichi-surface';
import { measureTrunk, rootTransform } from './trunk-section';

// One draw per model, shared by the whole course. Limits are per view,
// independent of the number of streamed chunks or trees in the pools.
const budgets = { tsutsuji: 32, susuki: 44, michikusa: 80, shichu: 10, nebari: 14 };
type Key = keyof typeof budgets;
type Plant = {
  batch: THREE.BatchedMesh; slot: number; kind: number;
  x: number; y: number; z: number; distance: number;
};
type Stem = { mesh: THREE.InstancedMesh; x: number; z: number };
type Scatter = { plants: Plant[]; stems: Stem[] };
const natural = new THREE.Color(1, 1, 1);
const up = new THREE.Vector3(0, 1, 0);

/** The placement pool is rewritten once per frame. Put the visible stems
 * first, before the GPU upload, so the primary view can issue a shorter
 * draw. A reflection or shadow can still see every position and dye. */
const sphere = new THREE.Sphere(), placement = new THREE.Matrix4();
function orderForCamera(mesh: THREE.InstancedMesh, view: THREE.Frustum) {
  if (mesh.count < 2 || !mesh.geometry.boundingSphere) return;
  const m = mesh.instanceMatrix.array, c = mesh.instanceColor!.array;
  let next = 0;
  for (let slot = 0; slot < mesh.count; ++slot) {
    mesh.getMatrixAt(slot, placement);
    sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(placement);
    if (!view.intersectsSphere(sphere)) continue;
    if (slot !== next) {
      for (let j = 0; j < 16; ++j) {
        const a = 16 * slot + j, b = 16 * next + j;
        const value = m[a]!; m[a] = m[b]!; m[b] = value;
      }
      for (let j = 0; j < 3; ++j) {
        const a = 3 * slot + j, b = 3 * next + j;
        const value = c[a]!; c[a] = c[b]!; c[b] = value;
      }
    }
    ++next;
  }
}

export class Komichi {
  readonly group = new CityBlock();
  readonly ready: Promise<void>;
  private readonly assets = new Map<Key, THREE.InstancedMesh>();
  private readonly materials = plantingMaterials(natureMaterials().bark.map);
  private readonly controller = new AbortController();
  private readonly scatter = new WeakMap<THREE.Group, Scatter>();
  private readonly nearby: Plant[] = [];
  private readonly covered = new Set<Plant>();
  private readonly shrubs: THREE.Object3D[] = [];
  private readonly local = new THREE.Matrix4();
  private readonly frame = new THREE.Matrix4();
  private readonly spot = new THREE.Vector3();
  private readonly anchor = new THREE.Vector3();
  private readonly stretch = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private readonly tint = new THREE.Color();
  private view?: THREE.Frustum;

  constructor(load = komichiModel) {
    this.group.name = '木径 / Komichi';
    this.group.holdPlacements();
    const { signal } = this.controller;
    this.ready = Promise.all((Object.keys(budgets) as Key[]).map(async key => {
      try {
        const [geometry] = await Promise.all([load(key, signal), simplifierReady]);
        if (signal.aborted) { geometry.dispose(); return; }
        const mesh = new THREE.InstancedMesh(geometry, this.materials.surface, budgets[key]);
        mesh.name = 'Komichi / ' + key;
        // Nearby plants are reassigned as the camera moves. Their wind and
        // changing roots belong in the moving depth map. Keeping them in
        // the static cache invalidated all of the buildings with every step.
        mesh.userData.realMoving = true;
        prepareStreetInstances(geometry, true);
        // Bound the displacement in komichi-surface.ts at maximum gust.
        // Root collars shear to meet the stem. sqrt(3) times the largest
        // column length also bounds a transform with non-orthogonal axes.
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        const bounds = geometry.boundingSphere!;
        const sway = .036 * (bounds.center.y + bounds.radius) ** 2;
        useStreetInstances(mesh, () => key === 'nebari' ? (Math.sqrt(3) - 1) * bounds.radius
          : key === 'shichu' ? 0 : sway * Math.abs(natureUniforms.natureWind.value));
        mesh.customDepthMaterial = this.materials.depth;
        mesh.receiveShadow = mesh.castShadow = true;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.setColorAt(0, natural);
        mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.visible = false;
        mesh.count = 0;
        this.assets.set(key, mesh);
        this.group.add(mesh);
      } catch (error) {
        if (!signal.aborted) console.warn('Keeping original planting', key, error);
      }
    })).then(() => undefined);
  }

  private chunk(group: THREE.Group) {
    let record = this.scatter.get(group);
    if (!record) {
      record = { plants: [], stems: [] };
      this.scatter.set(group, record);
    }
    return record;
  }

  plant(group: THREE.Group, batch: THREE.BatchedMesh, slot: number, kind: number, position: THREE.Vector3) {
    if (kind === FLORA_KIND.willow) return;
    this.chunk(group).plants.push({ batch, slot, kind, distance: Infinity,
      x: group.position.x + position.x, y: position.y, z: group.position.z + position.z });
  }

  trees(group: THREE.Group, mesh: THREE.InstancedMesh) {
    if (!mesh.name.endsWith(' bark') || mesh.name.includes(' sugi ')) return;
    this.chunk(group).stems.push({ mesh, x: group.position.x, z: group.position.z });
  }

  begin(view?: THREE.Frustum) {
    this.view = view;
    for (const m of this.assets.values()) m.count = 0;
    for (const shrub of this.shrubs) shrub.visible = true;
    this.shrubs.length = this.nearby.length = 0;
  }

  /** Static beds stay tied to their original batch slot. No extra random
   * placement when the city streams them out and back in again. */
  visit(group: THREE.Group, camera: THREE.Vector3) {
    const record = this.scatter.get(group);
    if (!record || !this.group.visible) return;
    for (const p of record.plants) {
      const d = (p.x - camera.x) ** 2 + (p.y - camera.y) ** 2 + (p.z - camera.z) ** 2;
      if (d > (p.kind === FLORA_KIND.susuki ? 900 : p.kind === FLORA_KIND.bush ? 625 : 256)) continue;
      p.distance = d;
      this.nearby.push(p);
    }
    for (const { mesh, x, z } of record.stems) {
      const matrices = mesh.instanceMatrix.array;
      for (let i = 0; i < mesh.count; i++) {
        const dx = matrices[16*i+12]! + x - camera.x, dz = matrices[16*i+14]! + z - camera.z;
        if (dx*dx + dz*dz > 18*18 || Math.abs(matrices[16*i+13]! - camera.y) > 7) continue;
        mesh.getMatrixAt(i, this.frame);
        this.frame.elements[12] += x;
        this.frame.elements[14] += z;
        this.root(mesh.geometry, this.frame);
      }
    }
  }

  private add(key: Key, matrix: THREE.Matrix4, tint = natural) {
    const mesh = this.assets.get(key);
    if (!mesh || mesh.count >= budgets[key]) return false;
    mesh.setMatrixAt(mesh.count, matrix);
    mesh.setColorAt(mesh.count++, tint);
    return true;
  }

  private root(bark: THREE.BufferGeometry, matrix: THREE.Matrix4) {
    if (rootTransform(bark, matrix, this.local)) this.add('nebari', this.local);
  }

  private bed(box: THREE.Object3D, trunk: THREE.LOD, bark: THREE.BufferGeometry) {
    const hedge = this.assets.get('tsutsuji'), shrub = box.children[2];
    if (shrub?.visible && hedge && hedge.count + 4 <= budgets.tsutsuji) {
      for (const k of [-1.5, -.5, .5, 1.5]) {
        const seed = 17.23 * k + box.matrixWorld.elements[12]!;
        this.local.compose(this.spot.set(.85*k,.18,.022*Math.sin(seed)), this.rotation.setFromAxisAngle(up, seed),
          this.stretch.set(1.1,.92 + .1*Math.cos(seed),1.1)).premultiply(box.matrixWorld);
        this.add('tsutsuji', this.local, this.tint.setRGB(.91+.15*Math.cos(seed), .96+.09*Math.sin(seed), .95));
      }
      this.shrubs.push(shrub);
      shrub.visible = false;
    }
    // Tie height is measured along the *leaning* trunk. Orient the beam
    // with the pavement, putting its posts on the roomier side of the bed.
    const tie = measureTrunk(bark)?.tie;
    if (!tie || ['pine', 'maple'].includes(trunk.userData.streetSpecies)) return;
    this.anchor.set(tie.x, 1.85, tie.z).applyMatrix4(trunk.matrixWorld);
    this.spot.copy(this.anchor).applyMatrix4(this.local.copy(box.matrixWorld).invert());
    if (Math.abs(this.spot.z) > .42) return;
    box.getWorldQuaternion(this.rotation);
    if (this.spot.z > 0) this.rotation.multiply(this.rotationTurn);
    const scale = trunk.matrixWorld.getMaxScaleOnAxis();
    const width = scale * tie.radius / .135;
    this.anchor.y = box.matrixWorld.elements[13]!;
    this.local.compose(this.anchor, this.rotation, this.stretch.set(width, scale * 1.85 / 1.1, width));
    this.add('shichu', this.local);
  }
  private readonly rotationTurn = new THREE.Quaternion().setFromAxisAngle(up, Math.PI);

  /** Called between scenery placement and shadow/beauty tree batching. */
  place(camera: THREE.Vector3, ...pools: THREE.Group[][]) {
    if (this.group.visible) for (const pool of pools) for (const tree of pool) {
      if (!tree.visible || tree.position.distanceToSquared(camera) > 26*26) continue;
      const trunk = tree.children.find(o => o.visible && o.userData.streetSpecies);
      if (!(trunk instanceof THREE.LOD)) continue;
      const bark = trunk.levels[0]?.object.children[0];
      if (!(bark instanceof THREE.Mesh)) continue;
      const box = tree.children.find(o => o.visible && o.userData.kerbPlanter);
      if (box) { this.bed(box, trunk, bark.geometry); continue; }
      if (tree.position.distanceToSquared(camera) > 18*18) continue;
      if (trunk.userData.streetSpecies !== 'sugi') this.root(bark.geometry, trunk.matrixWorld);
      const phase = tree.position.x * 2.13 + tree.position.z;
      for (let i = 0; i < 3; i++) {
        const a = phase + i*2.4, size = .42 + .29 * Math.sin(phase*7 + i);
        this.local.makeRotationY(a).scale(this.stretch.setScalar(size));
        this.local.setPosition(.45*Math.sin(a), -.015, .45*Math.cos(a)).premultiply(trunk.matrixWorld);
        this.add('michikusa', this.local);
      }
    }
    this.nearby.sort((a,b) => a.distance - b.distance);
    for (const p of this.nearby) {
      const bush = p.kind === FLORA_KIND.bush, plumes = p.kind === FLORA_KIND.susuki;
      const key = bush ? 'tsutsuji' : plumes ? 'susuki' : 'michikusa';
      const asset = this.assets.get(key);
      if (!asset || asset.count >= budgets[key]) continue;
      p.batch.getMatrixAt(p.slot, this.local);
      this.local.setPosition(p.x, p.y, p.z);
      this.local.scale(this.stretch.setScalar(bush ? 1.37 : plumes ? 1.01 : p.kind === FLORA_KIND.sward ? .71 : 1.05));
      p.batch.getColorAt(p.slot, this.tint);
      if (!bush || this.tint.r < this.tint.g * 1.18) {
        this.tint.setRGB(.84 + .48*this.tint.r, .81 + .53*this.tint.g, .93 + .41*this.tint.b);
      }
      this.add(key, this.local, this.tint);
      if (!this.covered.has(p)) { p.batch.setVisibleAt(p.slot, false); this.covered.add(p); }
      p.distance = -1;
    }
    for (const p of this.covered) {
      if (p.distance >= 0) { p.batch.setVisibleAt(p.slot, true); this.covered.delete(p); }
      p.distance = Infinity;
    }
    for (const mesh of this.assets.values()) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) {
        if (this.view) orderForCamera(mesh, this.view);
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
      }
    }
  }

  dispose() {
    this.controller.abort();
    this.begin();
    for (const p of this.covered) p.batch.setVisibleAt(p.slot, true);
    this.covered.clear();
    for (const m of this.assets.values()) { m.geometry.dispose(); m.dispose(); }
    this.assets.clear();
    this.materials.surface.dispose();
    this.materials.depth.dispose();
    this.group.clear();
  }
}
