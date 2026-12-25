import * as THREE from 'three';

/**
 * Linking a program doesn't create every Metal pipeline. The vertex format,
 * attachment and sample count are known together on the first draw. Use a
 * pixel inside the impending clear, with the actual camera, lights and target.
 * Called once after preparation, with shadow updates disabled by the pass.
 */
export function warmSurfaceDraws(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera,
  roots: readonly THREE.Object3D[]) {
  const target = renderer.getRenderTarget();
  if (!target || !roots.length) return;
  const preview = new THREE.Scene();
  preview.matrixWorldAutoUpdate = false;
  preview.fog = scene.fog;
  preview.environment = scene.environment;
  preview.environmentIntensity = scene.environmentIntensity;
  preview.environmentRotation.copy(scene.environmentRotation);
  scene.traverseVisible(node => {
    if ((node as THREE.Light).isLight) preview.children.push(node);
  });
  const surfaces = new StreamPrograms();
  const meshes = new Set<THREE.Mesh>();
  for (const root of roots) for (const node of surfaces.collect(root)) {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry.attributes.position?.count && mesh.layers.test(camera.layers)) meshes.add(mesh);
  }
  if (!meshes.size) return;
  const face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
  const previous = target.scissor.clone(), clipped = target.scissorTest;
  const restore: (() => void)[] = [];
  try {
    for (const mesh of meshes) {
      // Borrow the original skeletons and instance buffers without reparenting
      // anything or pulling hidden children into this view a second time.
      const { visible, frustumCulled, children } = mesh;
      restore.push(() => { mesh.visible = visible; mesh.frustumCulled = frustumCulled; mesh.children = children; });
      mesh.visible = true;
      mesh.frustumCulled = false;
      mesh.children = [];
      preview.children.push(mesh);
    }
    target.scissor.set(clipped ? previous.x : 0, clipped ? previous.y : 0, 1, 1);
    target.scissorTest = true;
    renderer.setRenderTarget(target, face, mip);
    renderer.render(preview, camera);
  } finally {
    for (const reset of restore) reset();
    target.scissor.copy(previous);
    target.scissorTest = clipped;
    renderer.setRenderTarget(target, face, mip);
  }
}

/** Three r186 uploads vertex attributes in projectObject, before looking for
 * visible materials. Project geometry-only proxies during loading. This uses
 * the renderer's normal buffers and dispose events, never changes the real
 * meshes, and issues no draw, clear, texture bind or shadow-map refresh.
 * Index buffers stay with the first VAO binding. */
export function warmBlockVertices(renderer: THREE.WebGLRenderer, block: THREE.Group,
  rows: readonly THREE.BufferGeometry[]) {
  const geometries = new Set(rows);
  block.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh && !mesh.userData.sharedGeometry && mesh.geometry.attributes.position)
      geometries.add(mesh.geometry);
  });
  if (!geometries.size) return;
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  const hidden = new THREE.MeshBasicMaterial();
  hidden.visible = false;
  for (const geometry of geometries) {
    const proxy = new THREE.Mesh(geometry, hidden);
    proxy.frustumCulled = false;
    scene.add(proxy);
  }
  const clear = renderer.autoClear, shadows = renderer.shadowMap.enabled, sort = renderer.sortObjects;
  try {
    renderer.autoClear = renderer.shadowMap.enabled = renderer.sortObjects = false;
    renderer.render(scene, camera);
  } finally {
    renderer.autoClear = clear;
    renderer.shadowMap.enabled = shadows;
    renderer.sortObjects = sort;
    hidden.dispose();
  }
}

/** Three r186 exposes completion per program, including multiple variants of one material. */
export interface ReadyShaderProgram { readonly usedTimes?: number; isReady(): boolean }

/**
 * Do not query link logs/uniforms until every compiled variant reports completion. `cancelled` ends the wait (review 3
 * #2: a lost context never completes a program, so a disposed world's warm-up polled it, and kept the world, for ever).
 */
export async function waitForShaderPrograms(programs: readonly ReadyShaderProgram[], cancelled = () => false): Promise<void> {
  const pending = new Set(programs);
  while (pending.size && !cancelled()) {
    // Releasing the final material deletes the GL program, even while a previous course is warming.
    for (const program of pending) if (program.usedTimes === 0 || program.isReady()) pending.delete(program);
    if (pending.size) await new Promise(resolve => setTimeout(resolve, 10));
  }
}

/**
 * Round 27 (third pass, review 3): the linked programs whose samplers come within `margin` of the fragment stage's
 * texture units (MAX_TEXTURE_IMAGE_UNITS; a sampler array counts its length). One more sampler (a map, a shadowed light,
 * the real picture's occlusion) fails a program's link: on the M1 Ultra the real asphalt uses all 16. World.ts reports
 * them in development after the course warm-up.
 */
export function programsNearUnitLimit(gl: WebGL2RenderingContext, programs: readonly { readonly name?: string; readonly program?: unknown }[],
  margin = 1): { name: string; units: number; max: number }[] {
  const max = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) as number, near: { name: string; units: number; max: number }[] = [];
  const samplers = new Set<number>([gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_ARRAY_SHADOW,
    gl.SAMPLER_CUBE_SHADOW, gl.INT_SAMPLER_2D, gl.INT_SAMPLER_3D, gl.INT_SAMPLER_CUBE, gl.INT_SAMPLER_2D_ARRAY, gl.UNSIGNED_INT_SAMPLER_2D,
    gl.UNSIGNED_INT_SAMPLER_3D, gl.UNSIGNED_INT_SAMPLER_CUBE, gl.UNSIGNED_INT_SAMPLER_2D_ARRAY].filter(type => type !== undefined));
  for (const { name, program } of programs) {
    const linked = program as WebGLProgram | null | undefined;
    if (!linked || gl.getProgramParameter(linked, gl.LINK_STATUS) !== true) continue;
    let units = 0;
    const count = gl.getProgramParameter(linked, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const uniform = gl.getActiveUniform(linked, i);
      if (uniform && samplers.has(uniform.type)) units += uniform.size;
    }
    if (units >= max - margin) near.push({ name: name || '(unnamed)', units, max });
  }
  return near.sort((a, b) => b.units - a.units);
}

/** Submit streamed materials for the layouts used on this course. Three gathers lights synchronously when
 * compileAsync is called, so restoring the racing layout needn't wait for the driver to finish linking. */
export function forWarmSpotLayouts(active: 0 | 1 | 2, layouts: Iterable<0 | 1 | 2>,
  apply: (level: 0 | 1 | 2) => void, submit: () => void): void {
  let current = active;
  try {
    for (const level of layouts) {
      if (level !== current) { current = level; apply(level); }
      submit();
    }
  } finally {
    if (current !== active) apply(active);
  }
}

/** WebGLShadowMap's side flip for PCF shadows (its `shadowSide`). */
const SHADOW_SIDE: Record<THREE.Side, THREE.Side> = {
  [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide,
};

type SurfaceMaterial = THREE.Material & {
  map?: THREE.Texture | null; alphaMap?: THREE.Texture | null;
  displacementMap?: THREE.Texture | null; displacementScale?: number; displacementBias?: number; wireframe?: boolean;
};

/** A caster's surface as the shadow pass draws it: what its depth material takes from the surface. */
interface ShadowSurface {
  readonly mesh: THREE.Mesh;
  readonly custom: THREE.Material | undefined;
  readonly side: THREE.Side;
  readonly alphaTest: number;
  readonly surface: SurfaceMaterial;
}

// WebGLPrograms in r186 keys USE_BATCHING_COLOR on the presence of the
// batch colour texture, even in the depth pass. A plain parked body and
// a tinted one can have the same vertex attributes and material.
function drawKind(mesh: THREE.Mesh): string {
  const instances = mesh as THREE.InstancedMesh;
  if (instances.isInstancedMesh) return instances.instanceColor ? 'tinted' : 'instances';
  const batch = mesh as unknown as THREE.BatchedMesh & { _colorsTexture: THREE.Texture | null };
  if (batch.isBatchedMesh) return batch._colorsTexture !== null ? 'tintedBatch' : 'batch';
  return 'plain';
}

/** Everything about a shadow surface that selects its depth program. */
function programKey(shadow: ShadowSurface): string {
  const { mesh, surface } = shadow, attributes = Object.keys(mesh.geometry.attributes).sort().join('+');
  const channel = (texture: THREE.Texture | null | undefined) => texture ? texture.channel : -1;
  return [shadow.custom?.uuid ?? 'plain', shadow.side, shadow.alphaTest, channel(surface.map), channel(surface.alphaMap),
    surface.displacementMap && surface.displacementScale !== 0 ? channel(surface.displacementMap) : -1, !!surface.wireframe,
    drawKind(mesh), !!(mesh as THREE.SkinnedMesh).isSkinnedMesh, attributes].join('|');
}

/**
 * Dress a depth material as WebGLShadowMap's getDepthMaterial does for a directional light: the side, maps, alpha
 * test and displacement of the surface it stands for.
 */
function dress(material: THREE.Material, shadow: ShadowSurface): THREE.Material {
  const result = material as SurfaceMaterial, { surface } = shadow;
  result.side = shadow.side;
  result.alphaTest = shadow.alphaTest;
  result.alphaMap = surface.alphaMap ?? null;
  result.map = surface.map ?? null;
  result.displacementMap = surface.displacementMap ?? null;
  result.displacementScale = surface.displacementScale ?? 1;
  result.displacementBias = surface.displacementBias ?? 0;
  result.wireframe = surface.wireframe ?? false;
  return result;
}

/**
 * The scene's shadow casters as the shadow pass will draw them, in batches that can each compile at once: a stand-in
 * inherits everything from its caster (geometry, instancing, batching) but wears the depth material the shadow map
 * gives that surface. A custom depth material shared by casters with different surfaces (the shadow map re-dresses
 * it for each draw) appears once per batch, so each of its programs compiles in a batch of its own. Casters the
 * camera never draws count too: the tree batch's hidden sources stand for the hazard trees cloned from them later.
 */
export function shadowCasterBatches(scene: THREE.Object3D, warmed?: Set<string>): (() => THREE.Object3D[])[] {
  const surfaces = new Map<string, ShadowSurface>();
  scene.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.castShadow) return;
    for (const surface of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as SurfaceMaterial[]) {
      if (!surface.visible) continue;
      const shadow: ShadowSurface = { mesh, surface, custom: mesh.customDepthMaterial,
        side: surface.shadowSide ?? SHADOW_SIDE[surface.side], alphaTest: surface.alphaToCoverage ? 0.5 : surface.alphaTest };
      const key = programKey(shadow);
      if (warmed?.has(key)) continue;
      warmed?.add(key);
      if (!surfaces.has(key)) surfaces.set(key, shadow);
    }
  });
  const layers: ShadowSurface[][] = [];
  const depth = (custom: THREE.Material | undefined) => layers.findIndex(layer => !layer.some(other => custom && other.custom === custom));
  for (const shadow of surfaces.values()) {
    const at = shadow.custom ? depth(shadow.custom) : 0;
    (layers[at < 0 ? layers.length : at] ??= []).push(shadow);
  }
  // Each batch dresses its depth materials when it compiles, after the batch before it has.
  return layers.map(layer => () => layer.map(shadow => {
    const standIn = Object.create(shadow.mesh) as THREE.Mesh;
    standIn.material = dress(shadow.custom ?? new THREE.MeshDepthMaterial(), shadow);
    return standIn;
  }));
}

/**
 * Every texture the materials under `root` sample, once each, shader uniforms included: three.js uploads a texture the
 * first time a material using it is drawn, inside that frame (eight 2048² understory maps took 330 ms of one frame on
 * Tokyo, 3 November), so the warm-up uploads the ones the race's first seconds draw. With `near`, only visible objects
 * whose bounds reach into it count: a whole route's scenery is about 130 textures and 1.7 GiB, too much to send to
 * the GPU before GO. Without it, hidden and pooled objects count too. An object kept hidden for the warm-up
 * (`userData.soraWarm`, round 27: the hazard tree's instance) counts wherever it stands, its descendants too.
 */
export function materialTextures(root: THREE.Object3D, near?: THREE.Sphere): THREE.Texture[] {
  const textures = new Set<THREE.Texture>(), bounds = new THREE.Sphere();
  const add = (value: unknown) => { if ((value as THREE.Texture | null)?.isTexture) textures.add(value as THREE.Texture); };
  const reaches = (object: THREE.Object3D) => {
    const mesh = object as THREE.Mesh & { computeBoundingSphere?: () => void; boundingSphere?: THREE.Sphere | null };
    // Pools refilled around the camera as it moves (dynamic instance matrices: the understory's ferns and grasses
    // sit empty and hidden until their patches arrive, 2-3 s after GO) count wherever they are now.
    if ((object as THREE.InstancedMesh).isInstancedMesh && (object as THREE.InstancedMesh).instanceMatrix.usage === THREE.DynamicDrawUsage) return true;
    for (let at: THREE.Object3D | null = object; at; at = at.parent) if (at.userData.soraWarm) return true;
    for (let at: THREE.Object3D | null = object; at; at = at.parent) if (!at.visible) return false;
    // Instanced and batched meshes bound all their instances; a plain mesh, its geometry.
    if (mesh.computeBoundingSphere && !mesh.boundingSphere) mesh.computeBoundingSphere();
    if (!mesh.boundingSphere && mesh.geometry && !mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const sphere = mesh.boundingSphere ?? mesh.geometry?.boundingSphere;
    return !sphere || near!.intersectsSphere(bounds.copy(sphere).applyMatrix4(object.matrixWorld));
  };
  root.traverse(object => {
    const material = (object as THREE.Mesh).material;
    if (!material || near && !reaches(object)) return;
    for (const surface of Array.isArray(material) ? material : [material]) {
      Object.values(surface).forEach(add);
      // Textures a material binds only through onBeforeCompile uniforms (the street people's size ladder).
      const warm = (surface as THREE.Material).userData?.warmTextures;
      if (Array.isArray(warm)) warm.forEach(add);
      const uniforms = (surface as THREE.ShaderMaterial).uniforms;
      if (uniforms) for (const uniform of Object.values(uniforms)) add(uniform?.value);
    }
  });
  return [...textures];
}

/**
 * Lets a renderer about to be disposed go of everything under `root` (round 27, review 2 #8). three registers a
 * `dispose` listener on each material, geometry, texture and instanced mesh a renderer draws, and the listener holds the
 * renderer: module-level assets every race world shares (the period city's, the shop interiors', the nature assets')
 * kept each disposed world's renderer reachable. Dispatching their dispose events while it lives makes three release
 * them (a later renderer uploads and compiles its own; the objects stay usable: a batched mesh is not disposed, only its
 * dispose event sent, see below). Each is released once.
 */
export function releaseRendererHolds(root: THREE.Object3D): void {
  const done = new Set<{ dispose(): void }>();
  const release = (item: { dispose(): void } | null | undefined) => { if (item && !done.has(item)) { done.add(item); item.dispose(); } };
  for (const texture of materialTextures(root)) release(texture);
  root.traverse(object => {
    const mesh = object as THREE.Mesh & { isInstancedMesh?: boolean; isBatchedMesh?: boolean };
    if (mesh.isInstancedMesh) release(mesh as unknown as { dispose(): void });
    // A batched mesh's own dispose() nulls its matrices and indirect textures (three 0.186: a later draw, or a second
    // dispose, throws): the renderer's listener is called by the event alone, and its textures are let go as any.
    else if (mesh.isBatchedMesh && !done.has(mesh as unknown as { dispose(): void })) {
      done.add(mesh as unknown as { dispose(): void });
      (mesh as unknown as THREE.EventDispatcher<{ dispose: object }>).dispatchEvent({ type: 'dispose' });
      const own = mesh as unknown as Record<'_matricesTexture' | '_indirectTexture' | '_colorsTexture', THREE.Texture | null>;
      release(own._matricesTexture); release(own._indirectTexture); release(own._colorsTexture);
    }
    const material = mesh.material;
    if (material) for (const surface of Array.isArray(material) ? material : [material]) release(surface);
    if (mesh.geometry) release(mesh.geometry);
  });
}

/** The state the real picture's shadow maps are drawn in: no lights, no fog (compileFor `lights: false`). */
const unlitScene = new THREE.Scene();

/**
 * Compile `objects`' programs against `scene`'s lights without drawing them: three.js otherwise builds a program on
 * its first draw, inside the frame, which stalls the race. With `fog: false` they compile as the shadow pass draws,
 * without the scene's fog. Stand-in materials are never disposed, so their programs stay cached for the materials
 * the renderer draws with later. With `lights: false` they compile with no lights and no fog, as the real picture's
 * shadow pass draws its maps (pass.ts renderShadows: inside a render of an empty scene, so three builds every depth
 * program with no lights and shadowMapEnabled false; round 27's compile logs found the warm-up's lit depth programs
 * unused there and the shadow pass compiling its own mid-race).
 */
export function compileFor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera,
  objects: readonly THREE.Object3D[], options: { fog?: boolean; lights?: boolean } = {}): Promise<void> {
  if (!objects.length) return Promise.resolve();
  const group = {
    traverse: (callback: (object: THREE.Object3D) => void) => objects.forEach(callback),
    traverseVisible: () => undefined,
  } as unknown as THREE.Scene;
  if (options.lights === false) return renderer.compileAsync(group, camera, unlitScene).then(() => undefined);
  const fog = scene.fog;
  if (options.fog === false) scene.fog = null;
  try {
    return renderer.compileAsync(group, camera, scene).then(() => undefined);
  } finally {
    scene.fog = fog;
  }
}


/** The same shop and tree templates turn up in many successive streaming
 * windows. Track their program variants per course and spotlight layout,
 * without retaining the chunks or their geometry after eviction. */
export class StreamPrograms {
  readonly depth = new Set<string>();
  private readonly known = new WeakMap<THREE.Material, Set<string>>();

  collect(group: THREE.Object3D): THREE.Object3D[] {
    const draws: THREE.Object3D[] = [];
    group.traverse(object => {
      const mesh = object as THREE.Mesh;
      const geometry = mesh.geometry;
      if (!mesh.material || !geometry) return;
      if (Array.isArray(mesh.material) || !mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh ||
          Object.keys(geometry.morphAttributes).length) {
        draws.push(mesh);
        return;
      }
      const material = mesh.material;
      let variants = this.known.get(material);
      if (!variants) this.known.set(material, variants = new Set());
      const attrs = geometry.attributes;
      const key = [material.version,drawKind(mesh),attrs.color?.itemSize ?? 0,!!attrs.tangent,
        !!attrs.uv,!!attrs.uv1,!!attrs.uv2,!!attrs.uv3].join('/');
      if (variants.has(key)) return;
      variants.add(key);
      draws.push(mesh);
    });
    return draws;
  }
}
