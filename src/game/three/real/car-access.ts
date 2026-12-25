import { carPartBytes } from './car-part-bytes';
import * as THREE from 'three';

// One byte per original vertex, shared by every livery and index-only LOD.
// See public/assets/models/sora-ae86/PROVENANCE.md for model attribution.
const SOURCE = 'cc67905d1d492bf0d2eb8fc632f9baa812449770801a7eea4f7a3b50d02057e0';
type RecordRange = [offset: number, vertices: number, indices: number];

export function coupeOcclusion(bytes: ArrayBuffer) {
  if (bytes.byteLength < 5) return;
  const length = new DataView(bytes).getUint32(0, true);
  if (length > 4096 || length + 4 >= bytes.byteLength) return;
  let header;
  try {
    header = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length)));
  } catch { return; }
  if (header?.source !== SOURCE || !header.records || typeof header.records !== 'object') return;
  const ranges: Record<string, RecordRange> = header.records;
  let next = 0;
  for (const range of Object.values(ranges)) {
    if (!Array.isArray(range) || range.length !== 3 || !range.every(Number.isSafeInteger)
      || range[0] !== next || range[1] < 1 || range[2] < 3) return;
    next += range[1];
  }
  if (4 + length + next !== bytes.byteLength) return;
  return (key: string, geometry: THREE.BufferGeometry) => {
    const range = ranges[key];
    if (!range || range[1] !== geometry.getAttribute('position').count || range[2] !== geometry.index?.count) return;
    const shade = new Uint8Array(bytes, 4 + length + range[0], range[1]);
    geometry.setAttribute('soraOcclusion', new THREE.BufferAttribute(shade, 1, true));
  };
}

export async function loadCoupeOcclusion(base: string) {
  try {
    return coupeOcclusion(await carPartBytes(base, 'sora-ae86/occlusion.bin'));
  } catch {
    // An old offline pack still has the complete original geometry and textures.
  }
  return undefined;
}

/** Attach after the material's finish. Other bodies and replacement parts
 * can still use that finish without this particular mesh's data. */
export function shadeCoupe(material: THREE.Material) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '|access';
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.vertexShader = 'attribute float soraOcclusion;\nvarying float vCarAccess;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarAccess = 1. - soraOcclusion;');
    shader.fragmentShader = '#define SORA_CAR_ACCESS\nvarying float vCarAccess;\n' + shader.fragmentShader;
  };
}
