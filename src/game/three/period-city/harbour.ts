/** The Shinkō siding and Honmoku cargo terminals on the revised 1986 road. */
import * as THREE from 'three';
import { bakedEnamel as enamel, decodeModel as decodeFreight } from './baked-model';
import { poseAt, type PeriodCityLayout } from './layout';
import { QUAY } from './open-ground';
import { yardMachine } from './port-yard';

export { decodeFreight };
export const SHIOKAZE = { p: 5855, depth: 13 };
export const SIDING = { p: 1086, depth: 8.1, rail: .18 };
const freight = ['carrier', 'truck', 'container', 'coaster', 'wagon', 'switcher'] as const;
type Model = typeof freight[number];

async function loadFreight(name: Model, signal: AbortSignal) {
  const response = await fetch(`${import.meta.env.BASE_URL}assets/models/yokohama/${name}.glb`, { signal });
  if (!response.ok) throw new Error(`${name}.glb: ${response.status}`);
  return decodeFreight(await response.arrayBuffer());
}

type Load = typeof loadFreight;
interface Placement { x: number; y: number; z: number; yaw?: number; paint?: string }
const colours = ['#d55632', '#287587', '#d99f48', '#374f80', '#9a433c', '#c3bdab', '#43755e'];

/** One geometry per model for the whole course. Batches are local to each
 * terminal so the camera can reject the far end of the docks in one test. */
export class Harbour {
  readonly group = new THREE.Group();
  readonly ready: Promise<void>;
  private readonly request = new AbortController();
  private readonly material = enamel();
  private readonly geometries = new Map<Model, THREE.BufferGeometry>();
  private readonly stations = new Map<THREE.Group, number>();
  private progress = 0;
  private vessel?: THREE.Mesh;

  constructor(layout: PeriodCityLayout, load: Load = loadFreight) {
    const { signal } = this.request;
    this.group.name = 'Yokohama / night shift';
    this.ready = Promise.all(freight.map(async name => {
      try {
        const shape = await load(name, signal);
        if (signal.aborted) shape.dispose();
        else this.geometries.set(name, shape);
      } catch (error) {
        if (!signal.aborted) console.warn('Could not load harbour model', name, error);
      }
    })).then(() => {
      if (signal.aborted) return;
      this.build(layout);
      this.update(this.progress);
    });
  }

  private station(p: number, x: number, y: number, z: number, yaw: number) {
    const site = new THREE.Group();
    site.position.set(x, y, z);
    site.rotation.y = yaw;
    this.group.add(site);
    this.stations.set(site, p);
    return site;
  }

  private place(site: THREE.Group, name: Model, items: Placement[]) {
    const geometry = this.geometries.get(name);
    if (!geometry || !items.length) return;
    const mesh = new THREE.InstancedMesh(geometry, this.material, items.length);
    const matrix = new THREE.Matrix4();
    items.forEach(({ x, y, z, yaw, paint }, i) => {
      mesh.setMatrixAt(i, matrix.makeRotationY(yaw ?? 0).setPosition(x, y, z));
      if (paint) mesh.setColorAt(i, new THREE.Color(paint));
    });
    mesh.name = name;
    mesh.receiveShadow = mesh.castShadow = true;
    site.add(mesh);
    return mesh;
  }

  private build(layout: PeriodCityLayout) {
    const left = (p: number, depth: number, height: number) => {
      const a = poseAt(layout.course, p), d = a.width + depth;
      return this.station(p, a.x + Math.cos(a.heading)*d, a.y + height,
        a.z - Math.sin(a.heading)*d, a.heading + Math.PI/2);
    };
    const quay = left(SHIOKAZE.p, SHIOKAZE.depth, QUAY.level);
    this.vessel = this.place(quay, 'coaster', [{ x: 0, y: 0, z: 0 }]);

    this.place(left(SIDING.p, SIDING.depth, SIDING.rail), 'switcher', [{ x: 0, y: 0, z: 0 }]);
    if (this.geometries.has('wagon')) {
      // Sample each chassis on the rail tangent so the bogies follow the curve.
      for (const [i, load] of [[0, 1], [2], [4, 5]].entries()) {
        const rails = left(SIDING.p + 12.2 + i * 13.05, SIDING.depth, SIDING.rail);
        this.place(rails, 'wagon', [{ x: 0, y: 0, z: 0 }]);
        this.place(rails, 'container', load.map((colour, n) =>
          ({ x: 3.075 - n * 6.15, y: 1.125, z: 0, yaw: n * Math.PI, paint: colours[colour] })));
      }
    }

    for (const lot of layout.lots) if (lot.workingYard || lot.cargoStack) {
      const site = this.station(lot.p, lot.x, lot.base + lot.rise + .1, lot.z, lot.yaw);
      const boxes: Placement[] = [];
      const stack = (x: number, z: number, n: number, yaw = 0) => {
        for (let i = 0; i < n; ++i) {
          const reverse = (lot.seed >>> (boxes.length % 16)) & 1;
          boxes.push({ x, y: i*2.59, z, yaw: yaw + reverse * Math.PI,
            paint: colours[(lot.seed + boxes.length*3) % colours.length] });
        }
      };
      if (lot.cargoStack) {
        const count = Math.floor((lot.width - 2) / 6.4);
        for (let i = 0; i < count; ++i) {
          const tiers = (lot.seed >>> (i*3)) % 4;
          if (i === 0 || tiers > 0) stack(6.4*i + 4.03 - lot.width/2, 2.22, tiers === 3 ? 2 : 1);
        }
        this.place(site, 'container', boxes);
        continue;
      }
      for (const k of [-1, 0, 1]) stack(k*6.4, lot.depth - 2.3, 2 + ((lot.seed >> (k+2)) & 1));
      stack(-lot.side*10.5, 4.8, 2, Math.PI/2);
      stack(lot.side*10.5, 5.6, 1, Math.PI/2);
      const machine = yardMachine(lot);
      const vehicle = this.place(site, lot.workingYard!, [machine]);
      if (vehicle && lot.workingYard === 'truck') {
        const { x, z, yaw } = machine;
        boxes.push({ x: x - 1.21 * Math.cos(yaw), y: 1.36, z: z + 1.21 * Math.sin(yaw),
          yaw, paint: colours[(lot.seed >>> 8) % colours.length] });
      }
      this.place(site, 'container', boxes);
    }
  }

  update(progress: number) {
    this.progress = progress;
    for (const [site, p] of this.stations) site.visible = p - progress > -175 && p - progress < 515;
  }

  animate(time: number) {
    if (!this.vessel) return;
    this.vessel.position.y = .048 * Math.sin(.81*time);
    this.vessel.rotation.x = .004 * Math.sin(.69*time + .42);
  }

  dispose() {
    this.request.abort();
    this.group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
    this.group.clear();
    this.stations.clear();
    this.vessel = undefined;
    this.material.dispose();
    for (const g of this.geometries.values()) g.dispose();
    this.geometries.clear();
  }
}
