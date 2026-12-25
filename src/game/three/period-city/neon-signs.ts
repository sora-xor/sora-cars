import * as THREE from 'three';
import { FrontageCards, FrontageInstances } from './frontage-mesh';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { realCity, realNeonOn, realTubeLights } from '../real/city';
import { realLight } from '../real/light-state';
import { bakedEnamel, decodeModel } from './baked-model';
import type { CityMeshBuilder } from './geometry';
import type { PeriodCityLayout } from './layout';
import { neonGlass } from './neon-glass';
import { planStops, stopFurniture } from './noriba';
import { neonPrint } from './signs';

const plates = new Map(Array.from({ length: 32 }, (_, i) =>
  [neonPrint(i < 16 ? 'neon' : 'vneon', i % 16).join(','), i] as const));

export async function decodeSigns(bytes: ArrayBuffer) {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '');
  const shapes = new Map<number, THREE.BufferGeometry>();
  scene.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    const geometry: THREE.BufferGeometry = child.geometry;
    child.material.dispose();
    const id = Math.round(geometry.getAttribute('_tube')?.getZ(0));
    if (id >= 0 && id < plates.size && !shapes.has(id)) shapes.set(id, geometry);
    else geometry.dispose();
  });
  if (shapes.size !== plates.size) {
    shapes.forEach(g => g.dispose());
    throw new Error('Incomplete neon library');
  }
  return shapes;
}

async function load(name: string, signal: AbortSignal) {
  const url = `${import.meta.env.BASE_URL}assets/models/neon/${name}`;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.arrayBuffer();
}
type Level = { value: number };

/** Per course. Keep the old painted face until both the tube meshes and their light field are ready. */
export class NeonSigns {
  private readonly request = new AbortController();
  private readonly stops;
  private readonly gas = new Map<number, THREE.Color>();
  private readonly distances = new Float32Array(realTubeLights.value.length / 2);
  private readonly enamel;
  private signs?: Map<number, THREE.BufferGeometry>;
  private glass?: THREE.ShaderMaterial;
  private stop?: THREE.BufferGeometry;
  private spill?: THREE.Texture;
  readonly ready: Promise<void>;

  constructor(layout: PeriodCityLayout, clock: Level, night: Level, bytes = load,
    texture: () => Promise<THREE.Texture> = () => new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}assets/models/neon/spill.png`)) {
    this.stops = planStops(layout);
    this.enamel = bakedEnamel(night);
    const { signal } = this.request;
    const tasks: Promise<void>[] = [];
    if (layout.street.mountainWoods !== 'irohazaka') {
      tasks.push(bytes('signs.glb', signal).then(decodeSigns).then(shapes => {
        if (signal.aborted) shapes.forEach(g => g.dispose());
        else {
          this.signs = shapes;
          for (const [id, g] of shapes) this.gas.set(id, tubeColour(g));
        }
      }), texture().then(map => {
        if (signal.aborted) { map.dispose(); return; }
        this.spill = map;
        this.glass = neonGlass(map, clock, {
          get value() { return realCity.neonDay > 0 ? realNeonOn(realLight.lamps.lens) : 1; },
        }, { get value() { return realCity.neonGain; } });
      }));
    }
    if (this.stops.length) tasks.push(bytes('noriba.glb', signal).then(decodeModel).then(geometry => {
      if (signal.aborted) geometry.dispose();
      else this.stop = geometry;
    }));
    this.ready = Promise.allSettled(tasks).then(results => {
      for (const r of results) if (r.status === 'rejected' && !signal.aborted) console.warn('Street model unavailable', r.reason);
    });
  }

  beginFrame() {
    this.distances.fill(32 * 32);
    for (let i = 1; i < realTubeLights.value.length; i += 2) realTubeLights.value[i]!.w = 0;
  }

  // Keep at most four nearby emitters, independent of the lamp slots used by restaurants and inns.
  light(mount: Mount, distanceSq: number) {
    const slots = realTubeLights.value, d = this.distances;
    if (distanceSq >= d[d.length - 1]!) return;
    const power = this.glass!.uniforms.discharge!.value * realCity.neonGain;
    if (power <= 0) return;
    let i = d.length - 1;
    while (i && distanceSq < d[i - 1]!) {
      d[i] = d[i - 1]!;
      slots[2*i]!.copy(slots[2*i - 2]!);
      slots[2*i + 1]!.copy(slots[2*i - 1]!);
      i--;
    }
    d[i] = distanceSq;
    const { x, y, z } = mount.center, c = this.gas.get(mount.id)!;
    slots[2*i]!.set(x, y, z, mount.halfSpan);
    slots[2*i + 1]!.set(c.r, c.g, c.b, power * .255 * (1 - distanceSq / (32 * 32)));
  }

  chunk(b: CityMeshBuilder) {
    const { glass, signs, stop } = this;
    const mounts: Mount[] = [];
    if (glass && signs) b.neonMount = (points, normal) => {
      const id = plates.get(b.print.join(','));
      if (id === undefined || points.length !== 4) return false;
      const [a, edge, c] = points;
      const width = Math.hypot(edge![0] - a![0], edge![2] - a![2]), height = c![1] - a![1];
      if (height <= 0 || width <= 0) return false;
      const n = b.world(new THREE.Vector3(...normal)).sub(b.world(new THREE.Vector3())).normalize();
      const center = b.world(new THREE.Vector3(...a!)).lerp(b.world(new THREE.Vector3(...c!)), .5).addScaledVector(n, .005);
      const local = center.clone(); local.x -= b.originX; local.z -= b.originZ;
      const sx = width / (id < 16 ? 1.6 : .9), sy = height / (id < 16 ? .8 : 3.6);
      const matrix = new THREE.Matrix4().makeRotationY(Math.atan2(-n.x, -n.z))
        .scale(new THREE.Vector3(sx, sy, Math.min(1.5, sx))).setPosition(local);
      // Only one light per double-sided blade. Its two normal vectors are opposite.
      const sleeve = normal[0] === 1 && normal[2] === 0;
      mounts.push({ id, center, n, matrix, near: false, halfSpan: sleeve ? height * .39 : 0 });
      return true;
    };
    return {
      finish: (group: THREE.Group, key: number, length: number) => {
        if (stop) stopFurniture(b, this.stops, key, length, (x, y, z, yaw) => {
          const mesh = instances(group, stop, this.enamel, 1, 'Bus stop');
          mesh.setMatrixAt(0, new THREE.Matrix4().makeRotationY(yaw).setPosition(x - b.originX, y, z - b.originZ));
          mesh.castShadow = mesh.receiveShadow = true;
          b.triangles += (stop.index?.count ?? stop.getAttribute('position').count) / 3;
        });
        if (glass && signs && mounts.length) {
          b.triangles += mounts.length * 2;
          return streetSigns(group, mounts, glass, signs, this);
        }
      },
    };
  }

  dispose() {
    this.request.abort();
    this.beginFrame();
    this.signs?.forEach(g => g.dispose());
    this.stop?.dispose();
    this.enamel.dispose();
    this.spill?.dispose();
    this.glass?.dispose();
  }
}

/** Sample only glass vertices. Brightness is set separately from the colour of the mixed gases. */
function tubeColour(g: THREE.BufferGeometry) {
  const parts = g.getAttribute('_tube'), colours = g.getAttribute('color');
  const gas = new THREE.Color(0, 0, 0);
  for (let i = 0; i < parts.count; i++) if (parts.getX(i) > .5) {
    gas.r += colours.getX(i); gas.g += colours.getY(i); gas.b += colours.getZ(i);
  }
  return gas.multiplyScalar(1 / Math.max(1, gas.r, gas.g, gas.b));
}

function instances(group: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material, count: number, name: string) {
  const mesh = new FrontageInstances(g, m, count);
  mesh.name = name;
  mesh.userData.sharedGeometry = true;
  group.add(mesh);
  return mesh;
}

interface Mount {
  id: number; center: THREE.Vector3; n: THREE.Vector3; matrix: THREE.Matrix4; near: boolean; halfSpan: number;
}

/** One distant draw per block. Exchange only the indices and instance matrices when crossing a threshold.
 * Set each bounding sphere once to cover every possible instance, including those currently far away. */
function streetSigns(group: THREE.Group, mounts: Mount[], glass: THREE.ShaderMaterial,
  signs: Map<number, THREE.BufferGeometry>, library: NeonSigns) {
  const geometry = new THREE.BufferGeometry(), vertices = [], uv = [], part = [], paint = [], normals = [];
  const pan = new THREE.Color('#1a1a25'), point = new THREE.Vector3();
  const batches = new Map<number, THREE.InstancedMesh>();
  const counts = new Map<number, number>();
  for (const { id } of mounts) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const [id, count] of counts) {
    const mesh = instances(group, signs.get(id)!, glass, count, 'Bent neon ' + id);
    mesh.count = 0;
    batches.set(id, mesh);
  }
  const indices = new Uint16Array(6 * mounts.length);
  for (const [i, { id, matrix, n }] of mounts.entries()) {
    const mesh = batches.get(id)!;
    mesh.setMatrixAt(mesh.count++, matrix);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      point.set((.5 - u) * (id < 16 ? 1.6 : .9), (v - .5) * (id < 16 ? .8 : 3.6), 0).applyMatrix4(matrix);
      vertices.push(point.x, point.y, point.z); normals.push(n.x, n.y, n.z);
      uv.push(u, v); part.push(-2, 0, id); paint.push(pan.r, pan.g, pan.b);
    }
    writeQuad(indices, i * 6, i * 4);
  }
  for (const mesh of batches.values()) { mesh.computeBoundingSphere(); mesh.count = 0; }
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
  geometry.setAttribute('_tube', new THREE.Float32BufferAttribute(part, 3));
  const cards = new FrontageCards(geometry, glass);
  cards.name = 'Distant neon';
  group.add(cards);
  let extraTriangles = 0;
  return (eye: THREE.Vector3) => {
    let changed = false;
    for (const mount of mounts) {
      const distance = point.subVectors(eye, mount.center).lengthSq();
      if (mount.halfSpan > 0) library.light(mount, distance);
      const near = distance < (mount.near ? 48 * 48 : 42 * 42) && point.dot(mount.n) > -.05;
      if (near !== mount.near) { mount.near = near; changed = true; }
    }
    if (!changed) return extraTriangles;
    for (const mesh of batches.values()) mesh.count = 0;
    let n = 0;
    for (const [i, mount] of mounts.entries()) {
      if (mount.near) {
        const mesh = batches.get(mount.id)!;
        mesh.setMatrixAt(mesh.count++, mount.matrix);
      } else {
        writeQuad(indices, n, i * 4);
        n += 6;
      }
    }
    geometry.setDrawRange(0, n);
    geometry.index!.needsUpdate = true;
    // The base chunk count already includes two triangles per distant face.
    extraTriangles = 0;
    for (const mesh of batches.values()) if (mesh.count) {
      mesh.instanceMatrix.needsUpdate = true;
      const g = mesh.geometry;
      extraTriangles += mesh.count * ((g.index?.count ?? g.getAttribute('position').count) / 3 - 2);
    }
    return extraTriangles;
  };
}

function writeQuad(index: Uint16Array, offset: number, i: number) {
  index.set([i, i + 1, i + 2, i, i + 2, i + 3], offset);
}
