import * as THREE from 'three';

interface Source { mesh: THREE.Mesh; mask: number }
interface Batch {
  beauty: THREE.InstancedMesh; shadow: THREE.InstancedMesh; sources: Source[];
  uncullablePrefix: number;
}

/** Keep each camera's instance order and publish only the Float32 matrices that changed. */
function appendTree(mesh: THREE.InstancedMesh, matrix: THREE.Matrix4): void {
  const slot = mesh.count++, start = slot * 16;
  const attribute = mesh.instanceMatrix;
  for (let i = 0; i < 16; i++) {
    if (Object.is(attribute.array[start + i], Math.fround(matrix.elements[i]!))) continue;
    mesh.setMatrixAt(slot, matrix);
    // A hidden or undrawn batch may still have an upload pending from an earlier frame.
    const pending = attribute.updateRanges[0];
    if (pending) {
      const end = Math.max(pending.start + pending.count, start + 16);
      pending.start = Math.min(start, pending.start);
      pending.count = end - pending.start;
    } else attribute.addUpdateRange(start, 16);
    attribute.needsUpdate = true;
    break;
  }
}

/** Instance repeated source trees without changing their meshes, LODs or leaf cutouts. */
export class TreeBatch {
  readonly group = new THREE.Group();
  private readonly batches: Batch[] = [];
  private readonly sourceBatch = new Map<THREE.Mesh, Batch>();
  private readonly lods: THREE.LOD[] = [];
  private readonly view = new THREE.Frustum();
  private readonly shadowView = new THREE.Frustum();
  private readonly projection = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere();
  private readonly instance = new THREE.Matrix4();
  private readonly captureView = new THREE.Frustum();
  private readonly captureCenter = new THREE.Vector3();
  private readonly captureClip = new THREE.Matrix4();
  private readonly captureStates: Uint32Array[] = [];
  private captureDepth = 0;
  private enabled = true;
  /** Source trees with nothing of their own the renderer draws: every mesh in them is a batch source. */
  private readonly sourceOnly = new Set<THREE.Object3D>();
  private readonly hidden: THREE.Object3D[] = [];

  /**
   * `lazyLods` (round 26, the real picture, whose tree roots carry several species each): a LOD picks its level only
   * when the traversal reaches it (placed, its species shown), not every LOD of every root each frame.
   */
  constructor(private readonly trees: readonly THREE.Group[], private readonly lazyLods = false) {
    this.group.name = 'Instanced authored trees';
    const bySurface = new Map<string, Source[]>();
    for (const tree of trees) tree.traverse(object => {
      if (object instanceof THREE.LOD) this.lods.push(object);
      if (!(object instanceof THREE.Mesh) || Array.isArray(object.material)) return;
      const key = `${object.geometry.uuid}:${object.material.uuid}`;
      const sources = bySurface.get(key) ?? [];
      sources.push({ mesh: object, mask: object.layers.mask }); bySurface.set(key, sources);
      object.layers.mask = 0;
    });
    for (const sources of bySurface.values()) {
      const source = sources[0]!.mesh;
      const create = (shadow: boolean) => {
        const mesh = new THREE.InstancedMesh(source.geometry, source.material, sources.length);
        mesh.name = `${shadow ? 'Shadow' : 'Beauty'} instances: ${source.name}`;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false; // Each source instance is culled before upload.
        mesh.castShadow = shadow; mesh.receiveShadow = !shadow;
        mesh.customDepthMaterial = source.customDepthMaterial;
        mesh.customDistanceMaterial = source.customDistanceMaterial;
        mesh.count = 0;
        if (shadow) {
          // The shadow renderer uses the viewing camera's layers. A zero count
          // in the beauty callback keeps these independent shadow instances out
          // of color rendering without changing GPU buffers between passes.
          let count = 0;
          mesh.onBeforeRender = () => { count = mesh.count; mesh.count = 0; };
          mesh.onAfterRender = () => { mesh.count = count; };
        }
        this.group.add(mesh); return mesh;
      };
      const batch = { beauty: create(false), shadow: create(true), sources, uncullablePrefix: 0 };
      this.batches.push(batch);
      for (const { mesh } of sources) this.sourceBatch.set(mesh, batch);
    }
    for (const tree of trees) {
      let draws = false;
      tree.traverse(object => {
        const drawn = (object as THREE.Mesh).isMesh || (object as THREE.Points).isPoints || (object as THREE.Line).isLine || (object as THREE.Sprite).isSprite;
        if ((drawn && object.layers.mask !== 0) || (object as THREE.Light).isLight) draws = true;
      });
      if (!draws) this.sourceOnly.add(tree);
    }
  }

  /** Whether `object` is a source tree that draws nothing of its own while the batch draws it (its LODs pick sources only). */
  holdsOnlySources(object: THREE.Object3D): boolean {
    return this.enabled && this.sourceOnly.has(object);
  }

  /**
   * Takes what the visible source trees hold out of the renderer's scene walks (beauty, shadow map, reflection faces)
   * until showSources(). They draw nothing there, yet every walk visited their meshes and updated their LODs, which
   * update() has already placed for this camera. A tree's own visibility stays scenery placement's: only its children
   * are hidden, so a frame lost before showSources() cannot leave placement reading or writing a batch-hidden tree
   * (update() restores them before it reads visibility).
   */
  hideSources(): void {
    if (!this.enabled || this.hidden.length > 0) return;
    for (const tree of this.sourceOnly) if (tree.visible) for (const child of tree.children) {
      if (child.visible) { child.visible = false; this.hidden.push(child); }
    }
  }

  showSources(): void {
    for (const child of this.hidden) child.visible = true;
    this.hidden.length = 0;
  }

  /** Also used by visual comparison tooling to render the original source trees. */
  setEnabled(enabled: boolean): void {
    this.showSources();
    this.enabled = enabled; this.group.visible = enabled;
    for (const batch of this.batches) for (const source of batch.sources)
      source.mesh.layers.mask = enabled ? 0 : source.mask;
  }

  update(camera: THREE.PerspectiveCamera, light: THREE.DirectionalLight): void {
    this.showSources();
    if (!this.enabled) return;
    camera.updateMatrixWorld();
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.view.setFromProjectionMatrix(this.projection);
    light.shadow.updateMatrices(light);
    this.shadowView.copy(light.shadow.getFrustum());
    if (!this.lazyLods) for (const lod of this.lods) lod.update(camera);
    for (const batch of this.batches) batch.beauty.count = batch.shadow.count = batch.uncullablePrefix = 0;
    for (const tree of this.trees) tree.traverseVisible(object => {
      // The callback runs before the children are visited, so the level it shows is the one traversed.
      if (this.lazyLods && object instanceof THREE.LOD) { object.update(camera); return; }
      const mesh = object as THREE.Mesh, batch = this.sourceBatch.get(mesh);
      if (!batch) return;
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      this.sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld);
      if (!mesh.frustumCulled || this.view.intersectsSphere(this.sphere)) {
        appendTree(batch.beauty, mesh.matrixWorld);
        if (!mesh.frustumCulled) batch.uncullablePrefix = batch.beauty.count;
      }
      if (mesh.castShadow && (!mesh.frustumCulled || this.shadowView.intersectsSphere(this.sphere)))
        appendTree(batch.shadow, mesh.matrixWorld);
    });
    for (const batch of this.batches) for (const mesh of [batch.beauty, batch.shadow]) {
      mesh.visible = mesh.count > 0;
    }
  }

  /** The full buffer stays on the GPU. A cube face only needs the prefix through its last possible tree. */
  renderReflectionFace(camera: THREE.PerspectiveCamera, draw: () => void): void {
    if (!this.enabled) { draw(); return; }
    // Reuse one state buffer per nested draw. Batch membership is fixed at construction.
    const saved = this.captureStates[this.captureDepth] ??= new Uint32Array(this.batches.length * 3);
    this.captureDepth++;
    let used = 0;
    try {
      this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      let previous: THREE.Matrix4 | undefined;
      for (const batch of this.batches) {
        const mesh = batch.beauty;
        saved[used++] = mesh.count;
        saved[used++] = +mesh.visible;
        saved[used++] = +batch.shadow.visible;
        batch.shadow.visible = false; // The probe reuses the race camera's completed shadow map.
        if (!mesh.visible) continue;
        // Surface batches normally share the same world transform.
        if (!previous || !previous.equals(mesh.matrixWorld)) {
          this.captureClip.multiplyMatrices(this.projection, mesh.matrixWorld);
          this.captureView.setFromProjectionMatrix(this.captureClip, camera.coordinateSystem, camera.reversedDepth);
          previous = mesh.matrixWorld;
        }
        const sphere = mesh.geometry.boundingSphere!;
        while (mesh.count > batch.uncullablePrefix) {
          mesh.getMatrixAt(mesh.count - 1, this.instance);
          if (this.intersectsCapture(sphere)) break;
          mesh.count--;
        }
        mesh.visible = mesh.count > 0;
      }
      draw();
    } finally {
      this.captureDepth--;
      for (let i = 0, j = 0; j < used; i++) {
        const { beauty, shadow } = this.batches[i]!;
        beauty.count = saved[j++]!;
        beauty.visible = !!saved[j++];
        shadow.visible = !!saved[j++];
      }
    }
  }

  private intersectsCapture(sphere: THREE.Sphere): boolean {
    const center = this.captureCenter.copy(sphere.center).applyMatrix4(this.instance), m = this.instance.elements;
    // Allow for float32 vertex and camera arithmetic, including translated courses.
    const margin = .001 + 1e-6 * (Math.abs(center.x) + Math.abs(center.y) + Math.abs(center.z));
    for (const plane of this.captureView.planes) {
      const distance = plane.distanceToPoint(center) + margin;
      if (distance >= 0) continue;
      // A sphere transformed by A has radius r |Aᵀ n| along the plane normal n, even under shear.
      const { x, y, z } = plane.normal;
      const a = m[0] * x + m[1] * y + m[2] * z, b = m[4] * x + m[5] * y + m[6] * z;
      const c = m[8] * x + m[9] * y + m[10] * z;
      if (distance * distance > sphere.radius * sphere.radius * (a * a + b * b + c * c)) return false;
    }
    return true;
  }

  dispose(): void {
    this.setEnabled(false);
    // Source geometry and materials belong to the shared scenery asset cache.
    for (const batch of this.batches) { batch.beauty.dispose(); batch.shadow.dispose(); }
    this.group.clear();
  }
}
