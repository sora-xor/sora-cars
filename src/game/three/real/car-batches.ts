import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAR_DETAIL, detailLevels, levelForView } from '../detail-levels';
import { CabinVisibility } from './car-cabin-visibility';
import { runningGear } from './car-running-gear';

// The measured shell and wheel castings are shared across factory and
// customised coupes. Track per-car controls independently of those parts.
interface VehicleState {
  opacity: { value: number };
  wipers?: { value: number };
  highStop?: { value: number };
  periodBody?: THREE.Group;
}
const registered = new WeakMap<THREE.Object3D, VehicleState>();
export function registerCoupe(car: THREE.Object3D, state: VehicleState) {
  registered.set(car, state);
}
export function registerPeriodRacer(car: THREE.Object3D, periodBody: THREE.Group, opacity: { value:number }) {
  registered.set(car, {periodBody,opacity});
}

type Surface = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

// The factories opt in only immutable finishes whose sole per-vehicle
// uniform is the dissolve. Template materials identify an imported finish.
// Pressed bodies use their factory names, independent of the paint scheme.
const fixed = new WeakMap<THREE.Material, THREE.Material | string>();
export function fixedCarFinish(material: THREE.Material, key: THREE.Material | string = material.name) {
  fixed.set(material,key);
}

interface FinishUse {
  mesh: Surface;
  state: VehicleState;
  original: THREE.MeshStandardMaterial;
}

class FleetFinishes {
  readonly groups = new Map<THREE.Material | string,FinishUse[]>();
  readonly active: FinishUse[] = [];

  add(mesh: Surface, state: VehicleState) {
    const key = fixed.get(mesh.material);
    if (!key) return;
    let uses = this.groups.get(key);
    if (!uses) this.groups.set(key,uses = []);
    uses.push({ mesh,state,original:mesh.material });
  }

  // Settle on one existing instance for each finish. The ordinary opaque
  // sorter can then draw different geometries without rebinding uniforms.
  // Never overwrite damage groups, or borrow a fading car's opacity.
  select() {
    for (const uses of this.groups.values()) {
      let shared: THREE.MeshStandardMaterial | undefined;
      for (const use of uses) {
        const { mesh,state,original } = use;
        if (!mesh.visible || mesh.material !== original || state.opacity.value !== 1 || !original.visible) continue;
        shared ??= original;
        if (original === shared) continue;
        mesh.material = shared;
        this.active.push(use);
      }
    }
  }

  restore() {
    for (const use of this.active) use.mesh.material = use.original;
    this.active.length = 0;
  }
}

interface Source {
  car: THREE.Object3D;
  state: VehicleState;
  mesh: Surface;
}
const common = /^(Trim1|Trim2|Trueno|Mirror|Reflector|Shadow|TailightFrame|Rear fittings|Shelf speakers and stop lamp|RimMaterial|TireMaterial)$/;
const frustum = new THREE.Frustum(), clip = new THREE.Matrix4();

function eligible({ mesh, car, state }: Source, camera: THREE.Camera) {
  if (!car.visible || car.userData.detached || state.opacity.value !== 1 || !mesh.layers.test(camera.layers)
    || Array.isArray(mesh.material) || !mesh.material.visible || mesh.geometry.groups.length) return false;
  let child: THREE.Object3D | null = mesh;
  while (child && child !== car && child.visible) child = child.parent;
  return child === car && (!mesh.frustumCulled || frustum.intersectsObject(mesh));
}

// Each source refers to one particular surface of the shared coupe.
// Cars with different livery, glazing or lamps keep all of those draws.
function compatible(a: Source, b: Source) {
  const m = a.mesh.material, n = b.mesh.material;
  if (m === n) return true;
  if (m.name !== n.name || m.map !== n.map || m.roughness !== n.roughness || m.metalness !== n.metalness
    || m.side !== n.side || m.normalMap !== n.normalMap || !m.emissive.equals(n.emissive)
    || !m.color.equals(n.color) || a.mesh.receiveShadow !== b.mesh.receiveShadow) return false;
  // A single frame of reference and load transfer for four spinning tyres.
  if (a.state.periodBody || b.state.periodBody || m.name === 'TireMaterial') return a.car === b.car;
  if (m.name === 'Trim2') return a.state.wipers?.value === b.state.wipers?.value;
  if (m.name === 'Shelf speakers and stop lamp') return a.state.highStop?.value === b.state.highStop?.value;
  return true;
}

// These fixed opaque parts have one shader and finish across all five
// pressed shells, but each shell has a different casting. Use a single
// hardware multi-draw per compatible vertex layout. Keep the geometry
// and material on each original mesh for masks, reflections and damage.
const hardware = /^(Rear fittings|SORA enamel pins|Reflector|Shadow|TailightFrame)$/;
function hardwareLayout(mesh: Surface) {
  const m = mesh.material, g = mesh.geometry;
  const key = fixed.get(m);
  if (typeof key !== 'string' || !hardware.test(key) || m.transparent || !mesh.receiveShadow ||
      mesh.renderOrder || g.groups.length || detailLevels(g) || !g.index || g.drawRange.start ||
      g.drawRange.count < g.index.count) return;
  return key + Object.keys(g.attributes).sort().map(name => {
    const attr = g.attributes[name]!;
    return `|${name}:${attr.itemSize}:${attr.normalized}:${attr.array.constructor.name}`;
  }).join('');
}

class HardwareDraw {
  readonly draw: THREE.BatchedMesh;
  private readonly shapes = new Map<THREE.BufferGeometry,number>();
  private readonly items: { part: Source; slot: number; geometry: THREE.BufferGeometry;
    far?: THREE.BufferGeometry }[] = [];

  constructor(parts: Source[]) {
    const shapes = this.shapes;
    let vertices = 0, indices = 0;
    function include(g: THREE.BufferGeometry) {
      if (shapes.has(g)) return;
      shapes.set(g,-1);
      vertices += g.getAttribute('position').count;
      indices += g.index!.count;
    }
    for (const part of parts) {
      const gear = runningGear(part.car);
      const geometry = part.mesh.geometry;
      const far = gear?.mesh === part.mesh && gear.near === geometry ? gear.far : undefined;
      include(geometry);
      if (far) include(far);
      this.items.push({part,slot:-1,geometry,far});
    }
    const first = parts[0]!.mesh;
    const draw = this.draw = new THREE.BatchedMesh(parts.length,vertices,indices,first.material);
    draw.name = 'Fleet hardware ' + first.material.name;
    draw.matrixAutoUpdate = draw.matrixWorldAutoUpdate = draw.frustumCulled = false;
    // Each source gets the same visibility test as an ordinary instanced part.
    draw.perObjectFrustumCulled = draw.sortObjects = false;
    draw.receiveShadow = true;
    for (const g of shapes.keys()) shapes.set(g,draw.addGeometry(g));
    for (const item of this.items) item.slot = draw.addInstance(shapes.get(item.geometry)!);
  }

  submit(target: THREE.Scene, camera: THREE.Camera, replaced: THREE.Object3D[]) {
    const draw = this.draw;
    let first: Surface | undefined;
    let count = 0;
    for (const {part,slot,geometry,far} of this.items) {
      const mesh = part.mesh;
      const active = (mesh.geometry === geometry || mesh.geometry === far) && eligible(part,camera) &&
        (!first || first.material === mesh.material) && mesh.matrixWorld.determinant() > 0;
      draw.setVisibleAt(slot,active);
      if (!active) continue;
      first ??= mesh;
      if (far) {
        // Far cars trade the suspension for the occupied cabin in this
        // same draw. Keep the original body transform for either casting.
        const shape = this.shapes.get(mesh.geometry)!;
        if (draw.getGeometryIdAt(slot) !== shape) draw.setGeometryIdAt(slot,shape);
      }
      draw.setMatrixAt(slot,mesh.matrixWorld);
      if (++count === 2) { first.visible = false; replaced.push(first); }
      if (count >= 2) { mesh.visible = false; replaced.push(mesh); }
    }
    if (!first || count < 2) return;
    draw.material = first.material;
    draw.layers.mask = camera.layers.mask;
    target.children.push(draw);
  }
}

// Convex camera volumes in body space. The side views of a neighbouring
// lane can exclude faces that a camera on the opposite side could see.
// Use the original wide rear volume when cresting, low or close up.
const rearViews = [
  { left: -.45, right: .45, near: 3, far: Infinity, floor: .6, height: 1.2, rise: .24 },
  { left: -.09, right: .09, near: 4, far: 100, floor: 1.12, height: 1.9, rise: .14 },
  { left: -.45, right: -.09, near: 4, far: 100, floor: 1.12, height: 1.9, rise: .14 },
  { left: .09, right: .45, near: 4, far: 100, floor: 1.12, height: 1.9, rise: .14 },
] as const;
const panelEye = new THREE.Vector3(), inverseBody = new THREE.Matrix4();
function rearView(body: THREE.Group, camera: THREE.PerspectiveCamera) {
  const eye = panelEye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverseBody.copy(body.matrixWorld).invert());
  const d = -eye.z;
  for (let i = rearViews.length - 1; i >= 0; --i) {
    const v = rearViews[i]!;
    if (d >= v.near && d <= v.far && eye.x >= v.left*d && eye.x <= v.right*d &&
        eye.y >= v.floor && eye.y <= v.height + v.rise*d) return i;
  }
  return -1;
}

// For each face maximise dot(eye-a,n) over x,y and then over distance.
// A flat underside can face away at both ends of a bounded volume even
// when the slope is zero. Keep grazing faces and every moving wiper.
function rearPanels(g: THREE.BufferGeometry, material: THREE.MeshStandardMaterial) {
  if (material.side !== THREE.FrontSide || !(/^(Primary|Secondary|Trim1)$/.test(material.name) ||
      (material.name === 'Interior' && g.hasAttribute('_seat')))) return;
  const p = g.getAttribute('position'), uv = g.getAttribute('uv'), index = g.index!.array;
  const a = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Vector3();
  const ranges = rearViews.map(() => ({ start: 0, count: 0 }));
  const kept = rearViews.map(() => index.slice());
  for (let i = 0; i < index.length; i += 3) {
    const ia = index[i]!, ib = index[i+1]!, ic = index[i+2]!;
    a.fromBufferAttribute(p,ia);
    n.fromBufferAttribute(p,ib).sub(a).cross(c.fromBufferAttribute(p,ic).sub(a)).normalize();
    const moving = uv && (uv.getX(ia) < -2.5 || uv.getX(ib) < -2.5 || uv.getX(ic) < -2.5);
    const offset = a.dot(n);
    for (let k = 0; k < rearViews.length; k++) {
      const v = rearViews[k]!;
      const slope = (n.x < 0 ? v.left : v.right)*n.x + v.rise*Math.max(n.y,0) - n.z;
      const unbounded = v.far === Infinity;
      const distance = unbounded || slope < 0 ? v.near : v.far;
      const maximum = distance*slope + (n.y < 0 ? v.floor : v.height)*n.y - offset;
      if (!moving && maximum < -.04 && (!unbounded || slope < -.001)) continue;
      const r = ranges[k]!, out = kept[k]!;
      out[r.count++] = ia; out[r.count++] = ib; out[r.count++] = ic;
    }
  }
  let size = index.length;
  for (const r of ranges) {
    if (r.count === index.length) continue;
    r.start = size;
    size += r.count;
  }
  if (size === index.length) return;
  const array = new (index.constructor as THREE.TypedArrayConstructor)(size);
  array.set(index);
  for (let i=0; i<ranges.length; ++i) {
    const r = ranges[i]!;
    if (r.start) array.set(kept[i]!.subarray(0,r.count),r.start);
  }
  g.setIndex(new THREE.BufferAttribute(array,1));
  g.setDrawRange(0,index.length);
  return ranges;
}

// These panels all live directly in body space and use the exact same
// material object, including colour, stripe, wetness and wiper uniforms.
// Only the private index changes on detachment, repair or detail culling.
class Panels {
  readonly draw: Surface;
  private readonly rear: ReturnType<typeof rearPanels>;
  private attachedCount: number;
  private readonly full: THREE.TypedArray;
  private readonly kept: boolean[];

  constructor(readonly car: THREE.Object3D, readonly body: THREE.Group, readonly pieces: Surface[]) {
    const geometry = pieces.length === 1 ? new THREE.BufferGeometry() : mergeGeometries(pieces.map(piece=>piece.geometry))!;
    if (pieces.length === 1) {
      // The seat mould is already one piece. Share its vertex buffers.
      const seat = pieces[0]!.geometry;
      geometry.attributes = { ...seat.attributes };
      geometry.setIndex(seat.index!.clone());
    }
    // Projected transfers are triangle lists. Give their private copy
    // the same removable ranges as the indexed body panels underneath.
    if (!geometry.index) {
      const count = geometry.getAttribute('position').count;
      geometry.setIndex(Array.from({length:count},(_,i)=>i));
    }
    geometry.computeBoundingSphere();
    this.draw = new THREE.Mesh(geometry,pieces[0]!.material);
    this.draw.name = 'Assembled ' + pieces[0]!.name;
    this.draw.matrixWorldAutoUpdate = this.draw.matrixAutoUpdate = false;
    this.draw.receiveShadow = pieces[0]!.receiveShadow;
    // A camera cut or overtake now selects another range of the buffer
    // already bound for this panel, without uploading a second geometry.
    const entries = geometry.index!.array;
    this.rear = rearPanels(geometry,this.draw.material);
    this.full = this.rear ? entries : entries.slice();
    this.attachedCount = entries.length;
    this.kept = pieces.map(()=>true);
  }

  submit(target: THREE.Scene, camera: THREE.PerspectiveCamera, hidden: THREE.Object3D[]) {
    if (!this.car.visible || !this.body.visible || !this.draw.material.visible) return;
    // A seat disappears as a whole. Its index never needs rewriting
    // when an opponent enters or leaves the occupied-cabin range.
    if (this.pieces.length === 1 && !this.pieces[0]!.visible) return;
    const geometry = this.draw.geometry, index = geometry.index!;
    let changed = false;
    for (let i=0; i<this.pieces.length; i++) {
      const piece = this.pieces[i]!;
      if (piece.visible !== this.kept[i]) { this.kept[i] = piece.visible; changed = true; }
      if (piece.visible) { hidden.push(piece); piece.visible = false; }
    }
    if (changed) {
      let read = 0, written = 0;
      for (let i=0; i<this.pieces.length; i++) {
        const part = this.pieces[i]!.geometry;
        const size = part.index?.count ?? part.getAttribute('position').count;
        if (this.kept[i]) {
          index.array.set(this.full.subarray(read,read+size),written);
          written += size;
        }
        read += size;
      }
      this.attachedCount = written;
      if (written) {
        index.clearUpdateRanges();
        index.addUpdateRange(0,written);
        index.needsUpdate = true;
      }
    }
    if (!this.attachedCount) return;
    const range = this.rear && this.attachedCount === this.full.length && this.draw.material.side === THREE.FrontSide
      ? this.rear[rearView(this.body,camera)] : undefined;
    if (range) geometry.setDrawRange(range.start,range.count);
    else geometry.setDrawRange(0,this.attachedCount);
    this.draw.matrixWorld.copy(this.body.matrixWorld);
    target.children.push(this.draw);
  }

  dispose() {
    if (this.pieces.length === 1) this.draw.geometry.attributes = {};
    this.draw.geometry.dispose();
  }
}

function panelDraws(car: THREE.Object3D, body: THREE.Group, result: Panels[]) {
  const groups = new Map<THREE.Material,Surface[]>();
  for (const piece of body.children) {
    if (!(piece instanceof THREE.Mesh) || piece.userData.part === undefined) continue;
    const m = piece.material;
    if (!m.isMeshStandardMaterial || detailLevels(piece.geometry)) continue;
    // Only disjoint transfers backed by opaque paint are safe to combine.
    // Keep clear glass, lamps and window strips in their own sort order.
    if (m.transparent && !(m.depthWrite && m.polygonOffset && /^SORA (wordmark|flag|emblem|number) decal$/.test(piece.name))) continue;
    let pieces = groups.get(m);
    if (!pieces) groups.set(m,pieces=[]);
    pieces.push(piece as Surface);
  }
  for (const pieces of groups.values()) {
    const first = pieces[0]!.geometry, attrs = Object.keys(first.attributes);
    if (pieces.length === 1) {
      const m = pieces[0]!.material;
      if (m.name !== 'Interior' || m.side !== THREE.FrontSide || !first.hasAttribute('_seat') ||
          !first.index || first.groups.length || first.drawRange.start || first.drawRange.count < first.index.count) continue;
    }
    if (pieces.every(({geometry:g}) => !!g.index === !!first.index && Object.keys(g.attributes).length === attrs.length &&
      attrs.every(key => {
        const a = first.getAttribute(key), b = g.getAttribute(key);
        return b && b.array.constructor === a.array.constructor && b.itemSize === a.itemSize && b.normalized === a.normalized;
      }))) {
      result.push(new Panels(car,body,pieces));
    }
  }
}

/** Keep the source mesh's selected index range, including its pending first
 * upload. All instances in this draw already selected that same range. */
class RepeatedPart extends THREE.InstancedMesh {
  first: Source;
  start = 0;

  constructor(part: Source, capacity: number) {
    super(part.mesh.geometry, part.mesh.material, capacity);
    this.first = part;
    this.name = 'Fleet ' + part.mesh.name;
    this.count = 0;
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.frustumCulled = false;
    this.matrixAutoUpdate = this.matrixWorldAutoUpdate = false;
    this.receiveShadow = part.mesh.receiveShadow;
    this.onBeforeRender = (...args) => { this.first.mesh.onBeforeRender(...args); };
    this.onAfterRender = (...args) => { this.first.mesh.onAfterRender(...args); };
  }

  append(source: Source, start: number) {
    if (!this.count) {
      this.start = start;
      this.first = source;
      this.material = source.mesh.material;
      this.layers.mask = source.mesh.layers.mask;
      this.receiveShadow = source.mesh.receiveShadow;
    }
    this.setMatrixAt(this.count++,source.mesh.matrixWorld);
  }
}

/** The primary car render uses its own scene. Instance repeated opaque parts
 * only there, leaving the objects and index buffers available to the garage,
 * the part masks, shadow draws and reflections. */
export class CarBatches {
  private readonly cabin = new CabinVisibility();
  private readonly finishes = new FleetFinishes();
  private readonly panels: Panels[] = [];
  private readonly hardware: HardwareDraw[] = [];
  private readonly sources: Source[] = [];
  private readonly pool = new Map<THREE.BufferGeometry, RepeatedPart[]>();
  private readonly active: RepeatedPart[] = [];
  private readonly replaced: THREE.Object3D[] = [];
  private readonly capacity: number;

  constructor(cars: readonly THREE.Object3D[], multiDraw = false) {
    this.capacity = Math.max(4, cars.length);
    const layouts = new Map<string,Source[]>();
    for (const car of cars) {
      const state = registered.get(car);
      if (!state) continue;
      if (state.periodBody) {
        const start = this.panels.length;
        panelDraws(car,state.periodBody,this.panels);
        for (let i = start; i < this.panels.length; i++) this.finishes.add(this.panels[i]!.draw,state);
      }
      car.traverse(object => {
        if (!(object instanceof THREE.Mesh) || object instanceof THREE.SkinnedMesh || Array.isArray(object.material)) return;
        const material = object.material as THREE.MeshStandardMaterial;
        if (!material.isMeshStandardMaterial || material.transparent) return;
        this.finishes.add(object as Surface,state);
        if (multiDraw) {
          const key = hardwareLayout(object as Surface);
          if (key) {
            let list = layouts.get(key);
            if (!list) layouts.set(key,list=[]);
            list.push({car,state,mesh:object as Surface});
          }
        }
        if (state.periodBody) {
          if (!/^(Wheel (tyre|rim|wheelTrim|disc)|Brake caliper)$/.test(object.name)) return;
        } else {
          if (/^Interior(Plastic2?)?$/.test(material.name) && object.name.startsWith('Detailed coupe ')) {
            this.cabin.add(object,car,state.opacity);
            return;
          }
          const garageRim = object.parent?.name === 'Build rim' && /^(RimMaterial|SORA wheel trim)$/.test(material.name);
          if (!garageRim && !common.test(material.name) && !/^SORA club (strip|banner) on the /.test(object.name)) return;
          if (object.name.startsWith('Kit ')) return;
          if (!garageRim && (material.name === 'TireMaterial' || material.name === 'RimMaterial') && !object.geometry.hasAttribute('_finish')) return;
        }
        this.sources.push({ car, state, mesh: object as Surface });
      });
    }
    for (const parts of layouts.values()) {
      if (new Set(parts.map(part=>part.car)).size >= 3) this.hardware.push(new HardwareDraw(parts));
    }
  }

  // The private layer has a different shader light count and output space
  // from the world pass. Compile the instanced variants in that same layer.
  warmup(target: THREE.Scene) {
    const seen = new Set<THREE.BufferGeometry>();
    for (const part of this.sources) {
      const g = part.mesh.geometry;
      if (seen.has(g) || Array.isArray(part.mesh.material)) continue;
      seen.add(g);
      let draws = this.pool.get(g);
      if (!draws) this.pool.set(g,draws = [new RepeatedPart(part,this.capacity)]);
      target.children.push(draws[0]!);
    }
    for (const batch of this.hardware) target.children.push(batch.draw);
    return seen.size + this.hardware.length;
  }

  fill(target: THREE.Scene, camera: THREE.PerspectiveCamera, height: number) {
    this.cabin.select(camera,height);
    this.finishes.select();
    if (this.hardware.length || this.sources.length) {
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    for (const batch of this.hardware) batch.submit(target,camera,this.replaced);
    for (const panels of this.panels) panels.submit(target,camera,this.replaced);
    if (!this.sources.length) return;
    for (const draw of this.active) draw.count = 0;
    this.active.length = 0;
    for (const part of this.sources) {
      if (!eligible(part,camera)) continue;
      const { mesh } = part, geometry = mesh.geometry;
      const levels = detailLevels(geometry);
      const start = levels && CAR_DETAIL.value > 0 ? levelForView(levels,mesh,camera,height).start : 0;
      let copies = this.pool.get(geometry);
      if (!copies) this.pool.set(geometry, copies = []);
      let batch: RepeatedPart | undefined;
      for (const draw of copies) {
        if (draw.count === 0 || (draw.start === start && draw.count < this.capacity && compatible(draw.first,part))) {
          batch = draw;
          break;
        }
      }
      if (!batch) copies.push(batch = new RepeatedPart(part,this.capacity));
      if (!batch.count) this.active.push(batch);
      batch.append(part,start);
      // A lone object uses its usual material and never needs a GPU upload.
      if (batch.count === 2) {
        batch.first.mesh.visible = false;
        this.replaced.push(batch.first.mesh);
      }
      if (batch.count >= 2) {
        mesh.visible = false;
        this.replaced.push(mesh);
      }
    }
    for (const draw of this.active) {
      if (draw.count < 2) continue;
      draw.instanceMatrix.needsUpdate = true;
      target.children.push(draw);
    }
  }

  /** The mask stage reads each source vehicle's visible local bounds. */
  restore() {
    this.finishes.restore();
    this.cabin.restore();
    for (const mesh of this.replaced) mesh.visible = true;
    this.replaced.length = 0;
  }

  dispose() {
    this.restore();
    this.finishes.groups.clear();
    for (const batch of this.hardware) batch.draw.dispose();
    this.hardware.length = 0;
    this.cabin.dispose();
    for (const panels of this.panels) panels.dispose();
    this.panels.length = 0;
    for (const draws of this.pool.values()) for (const draw of draws) draw.dispose();
    this.pool.clear();
    this.sources.length = this.active.length = 0;
  }
}
