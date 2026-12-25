import * as THREE from 'three';
import { ManagedTextureLoader } from './asset-texture-loader';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface UnderstoryPatch {
  /** Optional identity for a fixed station, terrain and clearance test.
   * Change the key if any input other than the shadow assignment changes. */
  placementKey?: object;
  /** Stable world-station seed: retained patches must keep the same seed. */
  seed: number;
  x: number; y: number; z: number;
  heading: number;
  /** Patch dimensions in metres, centred on x/z. Local +Z follows heading. */
  width: number; depth: number;
  /** Optional local bank gradients. Roots follow the bank instead of floating. */
  slopeX?: number; slopeZ?: number;
  /** Override linear slopes for a curved bank; returns height relative to patch.y. */
  heightAt?: (localX: number, localZ: number) => number;
  /** Test a circular plant footprint in world metres against all nearby road segments. */
  clear?: (x: number, z: number, radius: number) => boolean;
  density?: number;
  /** Keep shadows to nearby plants; distant cover still receives scene shadows. */
  castShadow?: boolean;
  /** 'far' is suitable beyond 12 m and is the default; 'near' retains fuller fern crowns. */
  detail?: 'near' | 'far';
}

export interface UnderstoryField {
  readonly group: THREE.Group;
  /** Call when the scenery window changes, not on every display frame. */
  setPatches(patches: readonly UnderstoryPatch[]): void;
  /** Select stable, distance-appropriate ground cover for the camera and the car probe. */
  placeCover(eye: THREE.Vector3, car: THREE.Vector3, camera?: THREE.Camera, sun?: THREE.DirectionalLight): void;
  /** Draw the selected plants that can reach one face of the reflection cube. */
  renderReflectionFace(camera: THREE.PerspectiveCamera, draw: () => void): void;
  readonly stats: { plants: number; shadowPlants: number; triangles: number; batches: number; clipped: number };
  /** Releases instance buffers. Cached source geometry/maps remain shared. */
  dispose(): void;
}

/** Start a planting pass on the same ground. Clipping earlier plants can shift the later
 * seeded positions, so only a matching pair of coordinates reuses its previous elevation. */
export function retainedPlantHeights(samples: number[], ground: (x: number, z: number) => number): (x: number, z: number) => number {
  let offset = 0;
  return (x, z) => {
    const i = offset; offset += 3;
    if (samples[i] === x && samples[i + 1] === z) return samples[i + 2]!;
    const height = ground(x, z);
    samples[i] = x; samples[i + 1] = z; samples[i + 2] = height;
    return height;
  };
}

interface Plant { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial }

// All root transforms are affine. For each world axis the signs of that
// matrix row select the two extreme corners of the template box. This gives
// the same limits as transforming eight corners, in the frustum-bound loop.
function includePlant(box: THREE.Box3, local: THREE.Box3, m: THREE.Matrix4) {
  const e = m.elements, a = local.min, b = local.max;
  for (let i = 0; i < 3; i++) {
    const x = e[i]!, y = e[i+4]!, z = e[i+8]!, offset = e[i+12]!;
    const lo = x * (x < 0 ? b.x : a.x) + y * (y < 0 ? b.y : a.y) + z * (z < 0 ? b.z : a.z) + offset;
    const hi = x * (x < 0 ? a.x : b.x) + y * (y < 0 ? a.y : b.y) + z * (z < 0 ? a.z : b.z) + offset;
    if (lo < box.min.getComponent(i)) box.min.setComponent(i, lo);
    if (hi > box.max.getComponent(i)) box.max.setComponent(i, hi);
  }
}
let templates: Promise<Plant[]> | undefined;

function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => { state = (state + 0x6D2B79F5) | 0; let value = Math.imul(state ^ state >>> 15, 1 | state);
    value ^= value + Math.imul(value ^ value >>> 7, 61 | value); return ((value ^ value >>> 14) >>> 0) / 4294967296; };
}

async function loadPlants(): Promise<Plant[]> {
  const root = `${import.meta.env.BASE_URL}assets/models/understory/`;
  const loader = new GLTFLoader(), textureLoader = new ManagedTextureLoader();
  const ids = ['fern_02', 'grass_medium_01'];
  const sources = await Promise.all(ids.map(async id => {
    const [gltf, alpha] = await Promise.all([
      loader.loadAsync(`${root}${id}/${id}_2k.gltf`),
      textureLoader.loadAsync(`${root}${id}/textures/${id}_alpha_2k.png`),
    ]);
    alpha.flipY = false; alpha.colorSpace = THREE.NoColorSpace; alpha.anisotropy = 4;
    const first = gltf.scene.children.find(object => object instanceof THREE.Mesh) as THREE.Mesh;
    if (!first || Array.isArray(first.material) || !(first.material instanceof THREE.MeshStandardMaterial)) {
      throw new Error(`Understory ${id} has no supported source surface.`);
    }
    const material = first.material;
    // Poly Haven's glTF uses JPEG diffuse maps; add the original separate
    // opacity scan so the spaces between pinnae and grass blades stay open.
    material.alphaMap = alpha; material.alphaTest = 0.35; material.alphaToCoverage = true;
    material.transparent = false; material.depthWrite = true; material.side = THREE.DoubleSide;
    material.metalness = 0; material.roughness = 0.88; material.normalScale.setScalar(0.65);
    for (const map of [material.map, material.normalMap, material.roughnessMap, material.metalnessMap]) if (map) map.anisotropy = 4;
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking,
      alphaMap: alpha, alphaTest: material.alphaTest, side: THREE.DoubleSide });
    return { scene: gltf.scene, material, depth };
  }));
  const specifications = [
    [0, 'fern_02_b'], [0, 'fern_02_c'], [0, 'fern_02_a'], [0, 'fern_02_d'],
    [1, 'grass_medium_01_tall_a_LOD0'], [1, 'grass_medium_01_tall_b_LOD0'], [1, 'grass_medium_01_tall_c_LOD0'],
  ] as const;
  return specifications.map(([sourceIndex, name]) => {
    const source = sources[sourceIndex]!, mesh = source.scene.getObjectByName(name) as THREE.Mesh;
    if (!mesh?.isMesh) throw new Error(`Understory source is missing ${name}.`);
    // Ignore source-catalog translations: each specimen is independently rooted.
    const geometry = mesh.geometry.clone(); geometry.computeBoundingBox();
    geometry.translate(0, -geometry.boundingBox!.min.y, 0);
    geometry.computeBoundingBox(); geometry.computeBoundingSphere(); geometry.name = `SORA understory ${name}`;
    return { geometry, material: source.material, depth: source.depth };
  });
}

/** Photographed fern fronds and curved grass blades, instanced as individual
 * 3D plants. No whole-plant billboard and no camera-facing geometry is used.
 * Sources, original checksums, and CC0 license are beside the model files.
 */
export async function createUnderstory(options: { maxPlants?: number } = {}): Promise<UnderstoryField> {
  const plants = await (templates ??= loadPlants().catch(error => { templates = undefined; throw error; }));
  return createUnderstoryField(plants, options.maxPlants);
}

/** Build the batches from rooted templates, independently of texture loading. */
export function createUnderstoryField(plants: readonly Plant[], maxPlants = 12000): UnderstoryField {
  const budget = Math.max(128, Math.floor(maxPlants));
  // Both tilt angles are at most .04 rad, with vertical stretch up to 1.07.
  // Bound each frond's reach from the root at any yaw, then apply its actual scale below.
  const radii = plants.map(({ geometry }) => {
    const position = geometry.getAttribute('position');
    let radius = 0;
    for (let i = 0; i < position.count; i++)
      radius = Math.max(radius, Math.hypot(position.getX(i), position.getZ(i)) + .09 * Math.abs(position.getY(i)));
    return radius;
  });
  const maxRadius = Math.max(...radii) * 3.1;
  const group = new THREE.Group(); group.name = 'SORA instanced forest understory';
  const stats = { plants: 0, shadowPlants: 0, triangles: 0, batches: 0, clipped: 0 };
  const object = new THREE.Object3D(), tint = new THREE.Color();
  // Separate near shadow casters from the bulk cover. Every variant has one
  // ordinary batch and one small shadow batch, regardless of patch count.
  const batches = plants.flatMap((plant, index) => [false, true].map(shadow => {
    const capacity = shadow ? Math.min(1024, budget) : Math.ceil(budget / 2);
    const mesh = new THREE.InstancedMesh(plant.geometry, plant.material, capacity);
    mesh.name = `Understory ${index} ${shadow ? 'near shadows' : 'cover'}`;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0;
    mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.customDepthMaterial = plant.depth;
    mesh.userData.capacity = capacity;
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage); group.add(mesh); return mesh;
  }));
  // One instance buffer in three runs: plants in the main camera, additional
  // plants in the sun's box, and the remainder for mirrors and probe faces.
  let mainCamera: THREE.Camera | undefined, sunCamera: THREE.Camera | undefined;
  const sunlight = new THREE.Frustum(), sunProjection = new THREE.Matrix4();
  const projection = new THREE.Matrix4(), view = new THREE.Frustum(), sphere = new THREE.Sphere();
  const faceMeshes: THREE.InstancedMesh[] = [];
  // The previous window's cover arrays already hold the exact Float32
  // placements in station order. Only store spans into those arrays. They
  // stay intact until all stations have been written to the mesh buffers.
  type Run = { start: number; count: number };
  const planted = new WeakMap<object, { runs: Run[]; total: number; triangles: number; shadow: number; window: number }>();
  let windowId = 0;
  const starts = new Int32Array(plants.length);
  function reuse(key: object, shadow: number) {
    const cached = planted.get(key);
    // A filled bank skips random draws before clearance, which can affect
    // later plants, including ones discarded when the patch was first made.
    // Even equality needs the ordinary path for those rejected candidates.
    if (!cached || cached.window < windowId - 1 || stats.plants + cached.total >= budget) return false;
    for (let i = 0; i < cached.runs.length; i++) {
      const mesh = batches[2*i + shadow]!;
      if (mesh.count + cached.runs[i]!.count >= mesh.instanceMatrix.count) return false;
    }
    for (let i = 0; i < cached.runs.length; i++) {
      const mesh = batches[2*i + shadow]!, run = cached.runs[i]!;
      if (!run.count) continue;
      const source = cover[2*i + cached.shadow]!;
      // A repeated key within this window refers to an earlier, disjoint
      // prefix of the mesh buffers. Avoid per-span typed array views.
      const current = cached.window === windowId;
      const matrices = current ? source.mesh.instanceMatrix.array : source.matrices;
      const colours = current ? source.mesh.instanceColor!.array : source.colours;
      const transforms = mesh.instanceMatrix.array, tints = mesh.instanceColor!.array;
      for (let k = 0; k < 16 * run.count; k++) transforms[16 * mesh.count + k] = matrices[16 * run.start + k]!;
      for (let k = 0; k < 3 * run.count; k++) tints[3 * mesh.count + k] = colours[3 * run.start + k]!;
      run.start = mesh.count;
      mesh.count += run.count;
    }
    cached.window = windowId;
    cached.shadow = shadow;
    stats.plants += cached.total;
    if (shadow) stats.shadowPlants += cached.total;
    stats.triangles += cached.triangles;
    return true;
  }
  const cover = batches.map(mesh => {
    const batch = {
      mesh, count: 0, selected: 0, prefix: 0, casting: 0,
      matrices: new Float32Array(mesh.instanceMatrix.array.length),
      colours: new Float32Array(mesh.instanceColor!.array.length),
      reach: new Float32Array(mesh.instanceMatrix.count),
      bounds: new Float32Array(mesh.instanceMatrix.count * 4),
      order: new Int32Array(mesh.instanceMatrix.count),
      shadowOnly: new Int32Array(mesh.castShadow ? mesh.instanceMatrix.count : 0),
      drawn: new Int32Array(mesh.instanceMatrix.count),
    };
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      if (camera === mainCamera) mesh.count = batch.prefix;
    };
    mesh.onAfterRender = (_renderer, _scene, camera) => {
      if (camera === mainCamera) mesh.count = batch.selected;
    };
    if (mesh.castShadow) {
      mesh.onBeforeShadow = (_renderer, _object, _camera, lens) => {
        // A reconfigured shadow map or a second light gets the whole bank.
        // Three has uploaded this buffer already. Only change the draw count.
        if (lens !== sunCamera || batch.casting === batch.selected) return;
        projection.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse).multiply(mesh.matrixWorld);
        if (projection.equals(sunProjection)) mesh.count = batch.casting;
      };
      mesh.onAfterShadow = () => { mesh.count = batch.selected; };
    }
    return batch;
  });
  let disposed = false;

  return {
    group, stats,
    setPatches(patches) {
      if (disposed) return;
      windowId++;
      mainCamera = sunCamera = undefined;
      for (const mesh of batches) mesh.count = 0;
      stats.plants = stats.shadowPlants = stats.triangles = stats.batches = stats.clipped = 0;
      for (const patch of patches) {
        if (![patch.x, patch.y, patch.z, patch.heading, patch.width, patch.depth].every(Number.isFinite)
          || patch.width <= 0 || patch.depth <= 0) continue;
        const key = patch.placementKey, shadow = patch.castShadow ? 1 : 0;
        const before = stats.plants, triangles = stats.triangles, clipped = stats.clipped;
        if (key) {
          if (reuse(key, shadow)) continue;
          for (let i = 0; i < plants.length; i++) starts[i] = batches[2*i + shadow]!.count;
        }
        const rng = random(patch.seed), c = Math.cos(patch.heading), s = Math.sin(patch.heading);
        const area = patch.width * patch.depth * Math.max(0, patch.density ?? 1);
        const far = patch.detail !== 'near';
        const fernCount = Math.round(area * (far ? 0.3 : 0.4));
        const grassCount = Math.round(area * (far ? 0.4 : 0.9));
        // Only test individual plants where a corner or the outermost fronds could overlap.
        const clear = patch.clear && !patch.clear(patch.x, patch.z, Math.hypot(patch.width, patch.depth) / 2 + maxRadius)
          ? patch.clear : undefined;
        for (let index = 0; index < fernCount + grassCount; index++) {
          const fern = index < fernCount;
          const variant = fern ? (far ? 2 : 0) + Math.floor(rng() * 2) : 4 + Math.floor(rng() * 3);
          const mesh = batches[variant * 2 + (patch.castShadow ? 1 : 0)]!;
          const x = (rng() - 0.5) * patch.width, z = (rng() - 0.5) * patch.depth;
          const slopeX = patch.slopeX ?? 0, slopeZ = patch.slopeZ ?? 0;
          const y = patch.heightAt ? patch.heightAt(x, z) : x * slopeX + z * slopeZ;
          const scale = fern ? (far ? 2.5 : 1.65) + rng() * 0.6 : 1.8 + rng() * 1.2;
          const yaw = patch.heading + rng() * Math.PI * 2;
          const brightness = 0.76 + rng() * 0.24;
          if (!Number.isFinite(y)) continue;
          if (stats.plants >= budget || mesh.count >= mesh.userData.capacity) { stats.clipped++; continue; }
          object.position.set(patch.x + c * x + s * z, patch.y + y - 0.005, patch.z - s * x + c * z);
          // Roots remain upright while their elevations follow the real bank.
          object.rotation.set((rng() - 0.5) * 0.08, yaw, (rng() - 0.5) * 0.08);
          object.scale.set(scale, scale * (0.83 + rng() * 0.24), scale);
          tint.setRGB(brightness, brightness, brightness * (0.92 + rng() * 0.08));
          // Finish all seeded draws before clipping so other plants stay fixed.
          if (clear && !clear(object.position.x, object.position.z, radii[variant]! * scale)) continue;
          object.updateMatrix(); mesh.setMatrixAt(mesh.count, object.matrix);
          mesh.setColorAt(mesh.count, tint); mesh.count++;
          stats.plants++; if (patch.castShadow) stats.shadowPlants++;
          const geometry = plants[variant]!.geometry;
          stats.triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
        }
        if (key && stats.clipped === clipped) {
          const runs = plants.map((_, i) => {
            const mesh = batches[2*i + shadow]!, start = starts[i]!;
            return { start, count: mesh.count - start };
          });
          planted.set(key, { runs, total: stats.plants - before, triangles: stats.triangles - triangles, shadow, window: windowId });
        }
      }
      for (const mesh of batches) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        for (const attr of [mesh.instanceMatrix, mesh.instanceColor!]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, mesh.count * attr.itemSize);
          attr.needsUpdate = true;
        }
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
        (mesh.boundingBox ??= new THREE.Box3()).makeEmpty();
        (mesh.boundingSphere ??= new THREE.Sphere()).makeEmpty();
        stats.batches++;
      }
      for (const batch of cover) {
        const { mesh, matrices, colours, reach, drawn } = batch;
        batch.count = batch.selected = batch.prefix = mesh.count;
        matrices.set(mesh.instanceMatrix.array.subarray(0, mesh.count * 16));
        colours.set(mesh.instanceColor!.array.subarray(0, mesh.count * 3));
        for (let i = 0; i < mesh.count; i++) {
          const x = matrices[i*16+12]!, z = matrices[i*16+14]!;
          mesh.getMatrixAt(i, object.matrix);
          includePlant(mesh.boundingBox!, mesh.geometry.boundingBox!, object.matrix);
          sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(object.matrix);
          mesh.boundingSphere!.union(sphere);
          sphere.center.toArray(batch.bounds, i*4);
          batch.bounds[i*4+3] = sphere.radius + .32; // movement in wind, jitter and float precision
          const hash = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
          const rank = hash - Math.floor(hash);
          // Dense up to 56 m, about one quarter at 112 m. The last
          // scattered stems remain visible out to the scenery horizon.
          reach[i] = mesh.castShadow ? Infinity : 56 * 56 / Math.max(.024, rank);
          drawn[i] = i;
        }
      }
    },
    placeCover(eye, car, camera, sun) {
      if (disposed) return;
      mainCamera = camera;
      if (camera) {
        projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(group.matrixWorld);
        view.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth);
      }
      sunCamera = stats.shadowPlants ? sun?.shadow.camera : undefined;
      if (sun && sunCamera) {
        sun.shadow.updateMatrices(sun);
        sunProjection.multiplyMatrices(sunCamera.projectionMatrix, sunCamera.matrixWorldInverse).multiply(group.matrixWorld);
        sunlight.setFromProjectionMatrix(sunProjection, sunCamera.coordinateSystem, sunCamera.reversedDepth);
      }
      for (const batch of cover) {
        const { mesh, matrices, colours, reach, drawn } = batch;
        const transforms = mesh.instanceMatrix, tints = mesh.instanceColor!;
        const { order, bounds, shadowOnly } = batch;
        const cullShadows = sunCamera && shadowOnly.length > 0;
        let extra = 0;
        let count = 0, tail = batch.count, first = batch.count, end = 0;
        for (let i = 0; i < batch.count; i++) {
          const x = matrices[16*i+12]!, z = matrices[16*i+14]!;
          const dx = x - eye.x, dz = z - eye.z, cx = x - car.x, cz = z - car.z;
          if (Math.min(dx*dx + dz*dz, cx*cx + cz*cz) > reach[i]!) continue;
          if (camera) {
            sphere.center.fromArray(bounds, i*4);
            sphere.radius = bounds[i*4+3]!;
            if (!view.intersectsSphere(sphere)) {
              // Include the same wind allowance as the beauty pass. A plant
              // behind the car may still cast a shadow across the pavement.
              if (cullShadows && sunlight.intersectsSphere(sphere)) shadowOnly[extra++] = i;
              else order[--tail] = i;
              continue;
            }
          }
          order[count++] = i;
        }
        batch.prefix = count;
        count += extra;
        batch.casting = count;
        count += batch.count - tail;
        for (let slot = 0; slot < count; slot++) {
          const i = slot < batch.prefix ? order[slot]! : slot < batch.casting ? shadowOnly[slot - batch.prefix]!
            : order[batch.count - 1 - (slot - batch.casting)]!;
          if (slot >= batch.selected || drawn[slot] !== i) {
            first = Math.min(first, slot); end = slot + 1;
            drawn[slot] = i;
            for (let k = 0; k < 16; k++) transforms.array[slot * 16 + k] = matrices[i * 16 + k]!;
            for (let k = 0; k < 3; k++) tints.array[slot * 3 + k] = colours[i * 3 + k]!;
          }
        }
        // The original full bounds stay conservative for all subsets.
        batch.selected = mesh.count = count;
        mesh.visible = count > 0;
        if (end > first) for (const attr of [transforms, tints]) {
          attr.addUpdateRange(first * attr.itemSize, (end - first) * attr.itemSize);
          attr.needsUpdate = true;
        }
      }
    },
    renderReflectionFace(camera, draw) {
      // Preserve the original instance arrays, upload versions and shadow
      // signatures. The six probe cameras reuse one scratch set. Copy only
      // the selected stems whose wind-expanded bounds touch this face.
      if (!mainCamera || !group.visible || disposed) return draw();
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(group.matrixWorld);
      view.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth);
      for (let b = 0; b < cover.length; ++b) {
        const { mesh, selected, drawn, bounds } = cover[b]!;
        let face = faceMeshes[b];
        if (!face) {
          const capacity = mesh.instanceMatrix.count;
          face = new THREE.InstancedMesh(mesh.geometry, mesh.material, capacity);
          face.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          face.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
          face.matrixAutoUpdate = face.matrixWorldAutoUpdate = face.frustumCulled = false;
          face.name = mesh.name;
          faceMeshes[b] = face;
          // The renderer releases resident scene meshes on a picture
          // change. Release this off-scene instance buffer at the same time.
          mesh.addEventListener('dispose', () => face.dispose());
        }
        face.count = 0;
        face.visible = false;
        if (!mesh.visible) continue;
        face.layers.mask = mesh.layers.mask;
        face.matrixWorld.copy(mesh.matrixWorld);
        face.receiveShadow = mesh.receiveShadow;
        face.material = mesh.material;
        for (let slot = 0; slot < selected; ++slot) {
          const i = drawn[slot]! * 4;
          sphere.center.fromArray(bounds, i);
          sphere.radius = bounds[i+3]!;
          if (!view.intersectsSphere(sphere)) continue;
          face.instanceMatrix.copyAt(face.count, mesh.instanceMatrix, slot);
          face.instanceColor!.copyAt(face.count, mesh.instanceColor!, slot);
          face.count++;
        }
        if (face.count > 0) {
          face.visible = true;
          for (const attr of [face.instanceMatrix, face.instanceColor!]) {
            attr.clearUpdateRanges();
            attr.addUpdateRange(0, face.count * attr.itemSize);
            attr.needsUpdate = true;
          }
        }
      }
      const children = group.children;
      group.children = faceMeshes;
      try { draw(); } finally { group.children = children; }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const mesh of batches) mesh.dispose();
      faceMeshes.length = 0;
      group.clear();
    },
  };
}
