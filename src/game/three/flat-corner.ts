import type * as THREE from 'three';

/** Which corner of a triangle gives its `flat` shader values.
 *
 * WebGL takes the last corner, Metal the first. On a Mac, Chrome bridges the two by writing a new index buffer for every
 * draw whose shader has a flat value. The street has hundreds of such draws a frame (windows, joinery, passers-by): the
 * GPU process grew from 3 GB to over 20 GB as a race began, and frames waited for it. WEBGL_provoking_vertex lets a
 * page take the first corner instead, and then nothing is rewritten. */
let first = false;
interface ProvokingVertex { readonly FIRST_VERTEX_CONVENTION_WEBGL: number; provokingVertexWEBGL(mode: number): void }

/** Takes flat values from the first corner where the browser offers it. Call once, before any model is loaded. */
export function useFirstCorner(renderer: THREE.WebGLRenderer): boolean {
  const set = () => {
    const ext = renderer.getContext().getExtension('WEBGL_provoking_vertex') as ProvokingVertex | null;
    ext?.provokingVertexWEBGL(ext.FIRST_VERTEX_CONVENTION_WEBGL);
    return ext !== null;
  };
  first = set();
  // A restored context starts again from WebGL's own rule.
  renderer.domElement.addEventListener?.('webglcontextrestored', set);
  return first;
}

const turned = new WeakSet<THREE.BufferAttribute>();
/** For a model whose flat values differ from corner to corner: turns every triangle so that the corner that used to come
 * last comes first. It faces the same way and looks the same. Does nothing where the last corner still counts. */
export function keepLastCorner(index: THREE.BufferAttribute | null | undefined, on = first): void {
  if (!on || !index || turned.has(index)) return;
  turned.add(index);
  const a = index.array;
  for (let i = 0; i + 2 < a.length; i += 3) { const last = a[i + 2]!; a[i + 2] = a[i + 1]!; a[i + 1] = a[i]!; a[i] = last; }
  index.needsUpdate = true;
}
