import * as THREE from 'three';
import { countAttachments } from './attachments';
import { CityBlock } from './city-block';
import { cullTreeStand, packedTrees, treePrefix, type TreeLens } from './tree-prefix';

interface Packet {
  mesh: THREE.InstancedMesh;
  sphere: THREE.Sphere;
  end: number;
  version: number;
  tint: number;
  count: number;
  distance: number;
}

const projection = new THREE.Matrix4(), frustum = new THREE.Frustum(), sphere = new THREE.Sphere();
const fixedHardware = new Set(['pole', 'linepost', 'yagi', 'cooler', 'kemuri', 'monitor', 'suzuran']
  .map(name => 'Wayside / ' + name));

/** Keep the original template and shader. Group only draws whose positions
 * are relative to a translated chunk, and whose shader uses world positions
 * for variation. The near shop models use their own screen-space ranges. */
export function streetInstanceSources(group: THREE.Group, trees: readonly THREE.InstancedMesh[]) {
  const list = [...trees];
  for (const tree of trees) cullTreeStand(tree);
  for (const mesh of group.children) {
    if (!(mesh instanceof THREE.InstancedMesh) || Array.isArray(mesh.material) || mesh.material.transparent) continue;
    if (mesh.name.startsWith('Kasumi / distant ') || fixedHardware.has(mesh.name)) {
      if (mesh.onBeforeRender === THREE.Object3D.prototype.onBeforeRender) list.push(mesh);
    }
  }
  return list;
}

class TemplateDraw {
  private draw?: THREE.InstancedMesh;
  private readonly packets: Packet[] = [];
  private used = 0;
  private changed = false;
  private total = 0;

  reset() {
    if (this.draw) this.draw.visible = false;
    if (this.used > 1) for (let i = 0; i < this.used; i++) this.packets[i]!.mesh.visible = true;
    this.used = 0;
  }

  shadowView(active: boolean) {
    if (this.used < 2 || !this.draw?.castShadow) return;
    this.draw.visible = !active;
    for (const packet of this.packets) packet.mesh.visible = active;
  }

  add(mesh: THREE.InstancedMesh, bounds: THREE.Sphere, eye: THREE.Vector3) {
    const first = this.draw ?? (this.used ? this.packets[0]!.mesh : undefined);
    if (first) {
      if (first.material !== mesh.material || first.customDepthMaterial !== mesh.customDepthMaterial ||
          first.castShadow !== mesh.castShadow || first.receiveShadow !== mesh.receiveShadow ||
          !!first.userData.realMoving !== !!mesh.userData.realMoving ||
          !!first.instanceColor !== !!mesh.instanceColor) return;
    }
    const version = mesh.instanceMatrix.version, tint = mesh.instanceColor?.version ?? -1;
    const slot = this.used++;
    const packet = this.packets[slot];
    if (!packet) {
      this.packets.push({ mesh, sphere: bounds.clone(), end: 0, version, tint, count: mesh.count, distance: 0 });
      this.changed = true;
    } else if (packet.mesh !== mesh || packet.version !== version || packet.tint !== tint ||
               packet.count !== mesh.count || !packet.sphere.equals(bounds)) {
      packet.mesh = mesh;
      packet.sphere.copy(bounds);
      packet.version = version;
      packet.tint = tint;
      packet.count = mesh.count;
      this.changed = true;
    }
    this.packets[slot]!.distance = eye.distanceToSquared(bounds.center);
  }

  finish(group: THREE.Group) {
    const packets = this.packets;
    if (packets.length !== this.used) {
      packets.length = this.used;
      this.changed = true;
    }
    if (this.used < 2) { this.order.length = 0; return; }
    let total = 0;
    for (const packet of packets) {
      packet.mesh.visible = false;
      total += packet.mesh.count;
    }
    if (!this.draw || this.draw.instanceMatrix.count < total) {
      if (this.draw) { group.remove(this.draw); this.draw.dispose(); }
      const first = packets[0]!.mesh;
      const capacity = Math.max(16, THREE.MathUtils.ceilPowerOfTwo(total));
      const draw = this.draw = new THREE.InstancedMesh(first.geometry, first.material, capacity);
      draw.name = first.name;
      draw.userData.sharedGeometry = true;
      if (first.userData.realMoving) draw.userData.realMoving = true;
      draw.customDepthMaterial = first.customDepthMaterial;
      draw.castShadow = first.castShadow;
      draw.receiveShadow = first.receiveShadow;
      draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (first.instanceColor)
        draw.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3 * capacity), 3).setUsage(THREE.DynamicDrawUsage);
      draw.boundingSphere = new THREE.Sphere();
      draw.onBeforeRender = (_renderer, _scene, camera) => this.limit(camera);
      draw.onBeforeShadow = (_renderer, _object, _camera, shadow) => this.limit(shadow);
      draw.onAfterRender = draw.onAfterShadow = () => { draw.count = this.total; };
      group.add(draw);
      this.changed = true;
    }
    const draw = this.draw;
    draw.visible = true;
    if (!this.changed && this.total === total) return;
    this.changed = false;
    this.total = draw.count = total;
    const matrices = draw.instanceMatrix.array, colours = draw.instanceColor?.array;
    const bounds = draw.boundingSphere!.makeEmpty();
    let cursor = 0;
    // Keep nearby blocks at the start so a short probe or shadow volume
    // can stop before the far end. Leave the source order intact.
    this.order.length = packets.length;
    for (let i = 0; i < packets.length; ++i) this.order[i] = packets[i]!;
    this.order.sort(byDistance);
    for (const packet of this.order) {
      const source = packet.mesh, origin = source.parent!.position;
      const m = source.instanceMatrix.array, c = source.instanceColor?.array;
      // Match the Float32 chunk translation used by modelMatrix in the
      // original wind, lamp and crown shaders, including the tint per tree.
      const x = Math.fround(origin.x), y = Math.fround(origin.y), z = Math.fround(origin.z);
      matrices.set(m.subarray(0, 16 * source.count), cursor * 16);
      if (colours && c) colours.set(c.subarray(0, 3 * source.count), cursor * 3);
      const end = cursor + source.count;
      for (let i = cursor; i < end; i++) {
        matrices[16*i+12] += x;
        matrices[16*i+13] += y;
        matrices[16*i+14] += z;
      }
      packet.end = cursor = end;
      bounds.union(packet.sphere);
    }
    draw.instanceMatrix.needsUpdate = true;
    if (draw.instanceColor) draw.instanceColor.needsUpdate = true;
  }

  private readonly order: Packet[] = [];
  private limit(camera: THREE.Camera) {
    if ((camera as THREE.ArrayCamera).isArrayCamera) return;
    const mesh = this.draw!;
    if (packedTrees(mesh)) return;
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    frustum.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth);
    mesh.count = 0;
    for (let i = this.order.length - 1; i >= 0; --i) {
      const packet = this.order[i]!;
      if (!frustum.intersectsSphere(packet.sphere)) continue;
      const kept = packet.count >= 16 ? treePrefix(packet.mesh, frustum, packet.mesh.parent?.position) : packet.count;
      if (kept) { mesh.count = packet.end - packet.count + kept; break; }
    }
  }

  dispose() { this.draw?.dispose(); }
}
const byDistance = (a: Packet, b: Packet) => a.distance - b.distance;

/** The chunk still owns the placement, LOD and streaming schedule. Only
 * combine visible copies after those decisions. Hidden and reverse-only
 * chunks remain independent for the rear view, sun and reflection probe. */
export class StreetInstances {
  readonly group = new CityBlock();
  private readonly batches = new Map<THREE.BufferGeometry, TemplateDraw>();
  constructor() {
    this.group.name = 'Period city / shared templates';
    countAttachments(this.group);
    // Only the instance attributes change. A growing buffer replaces the
    // child and invalidates the held transforms through the group's events.
    this.group.holdPlacements();
  }
  reset() { for (const batch of this.batches.values()) batch.reset(); }
  add(list: readonly THREE.InstancedMesh[], view: THREE.Frustum, eye: THREE.Vector3) {
    for (const mesh of list) {
      if (!mesh.visible || !mesh.count || !mesh.parent) continue;
      if (!mesh.boundingSphere) mesh.computeBoundingSphere();
      sphere.copy(mesh.boundingSphere!).translate(mesh.parent.position);
      if (!view.intersectsSphere(sphere)) continue;
      let batch = this.batches.get(mesh.geometry);
      if (!batch) this.batches.set(mesh.geometry, batch = new TemplateDraw());
      batch.add(mesh, sphere, eye);
    }
  }
  selectTrees(lens: TreeLens, camera: THREE.Camera) {
    for (const mesh of this.group.children) lens.select(mesh as THREE.InstancedMesh, camera, true);
  }
  finish() { for (const batch of this.batches.values()) batch.finish(this.group); }
  // The main camera's frustum can split or regroup a row even when the sun
  // and every placement in its box stand still. Use the original, stable
  // block draws for the shadow signature and map, without repacking buffers.
  shadowView(active: boolean) { for (const batch of this.batches.values()) batch.shadowView(active); }
  dispose() {
    this.reset();
    for (const batch of this.batches.values()) batch.dispose();
    this.batches.clear();
    this.group.clear();
  }
}
