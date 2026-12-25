import * as THREE from 'three';

// Three r186 only submits non-instanced multi-draws for BatchedMesh. In a
// row of matching fittings that still means one Metal draw per fitting.
// The first placement in each run comes from Three's indirect texture.
// gl_InstanceID is zero for the ordinary path, including the GL fallback.
const original = THREE.ShaderChunk.batching_pars_vertex;
const instanced = original.replace('return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );',
  'return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r + uint(gl_InstanceID) );');
const prepared = new WeakSet<THREE.Material>();
export function prepareJoineryRuns(material: THREE.Material) {
  if (prepared.has(material) || original === instanced) return;
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey;
  const base = key === THREE.Material.prototype.customProgramCacheKey ? key.call(material) : undefined;
  material.onBeforeCompile = function(shader, renderer) {
    compile.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <batching_pars_vertex>', instanced);
  };
  material.customProgramCacheKey = function() { return (base ?? key.call(this)) + '/joinery-runs'; };
  material.needsUpdate = true;
  prepared.add(material);
}

const commands = new WeakMap<Int32Array, JoineryRuns>();
const installed = new WeakSet<THREE.WebGLRenderer['extensions']>();

// Limit dispatch to this renderer and the exact two command buffers
// registered by the chunk. Never change the GL context, extension or Three
// prototypes. All other callers get the native functions with the original
// receiver. Three still counts the full, uncompressed geometry for stats.
function support(renderer: THREE.WebGLRenderer) {
  const extensions = renderer.extensions;
  if (!extensions) return false;
  if (installed.has(extensions)) return true;
  const get = extensions.get;
  const ext = get.call(extensions, 'WEBGL_multi_draw') as WEBGL_multi_draw | null;
  if (!ext?.multiDrawElementsInstancedWEBGL) return false;
  const adapter: WEBGL_multi_draw = {
    multiDrawArraysWEBGL: ext.multiDrawArraysWEBGL.bind(ext),
    multiDrawArraysInstancedWEBGL: ext.multiDrawArraysInstancedWEBGL.bind(ext),
    multiDrawElementsInstancedWEBGL: ext.multiDrawElementsInstancedWEBGL.bind(ext),
    multiDrawElementsWEBGL(mode, counts, first, type, starts, offset, size) {
      const runs = starts instanceof Int32Array && commands.get(starts);
      if (runs && runs.length && first === 0 && offset === 0 && runs.counts === counts && runs.size === size) {
        ext.multiDrawElementsInstancedWEBGL(mode, runs.indices, 0, type, runs.offsets, 0, runs.copies, 0, runs.length);
      } else {
        ext.multiDrawElementsWEBGL(mode, counts, first, type, starts, offset, size);
      }
    },
  };
  extensions.get = function(name) { return name === 'WEBGL_multi_draw' ? adapter : get.call(this, name); };
  installed.add(extensions);
  return true;
}

export class JoineryRuns {
  readonly indices: Int32Array;
  readonly offsets: Int32Array;
  readonly copies: Int32Array;
  length = 0;
  size = 0;
  private last = -2;

  constructor(starts: Int32Array, readonly counts: Int32Array) {
    this.indices = new Int32Array(counts.length);
    this.offsets = new Int32Array(counts.length);
    this.copies = new Int32Array(counts.length);
    commands.set(starts, this);
  }
  reset() { this.length = this.size = 0; this.last = -2; }
  enabled(renderer: THREE.WebGLRenderer, material: THREE.Material) {
    return prepared.has(material) && support(renderer);
  }
  // Keep source order, including overlapping surfaces. A hole in the
  // placement IDs, a different view cone or LOD always starts a new run.
  append(id: number, start: number, count: number) {
    this.size++;
    const next = this.length;
    const repeat = id === this.last + 1 && this.offsets[next-1] === start && this.indices[next-1] === count;
    this.last = id;
    if (repeat) { this.copies[next-1]++; return -1; }
    this.offsets[next] = start;
    this.indices[next] = count;
    this.copies[next] = 1;
    return this.length++;
  }
}
