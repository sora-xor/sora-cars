import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { isRealPicture } from '../graphics';
import { ART_SHORT_SIDE } from '../pixel-art/grid';

/**
 * Overhead wires (電線) as screen-space lines: every cutscene street draws its
 * wires as unbroken lines about one art pixel wide, near and far alike. Wires
 * modelled as thin ribbons fell below an art cell beyond about 30 m and broke
 * up in the cell resolve; these keep WIDTH_CELLS art cells on screen at every
 * distance (fitted to the target being drawn: the pixel-art scene target, or
 * the canvas).
 */
const WIDTH_CELLS = 1.3;
/** Floats per segment: its two ends (chunk-local x, y, z each). */
export const WIRE_STRIDE = 6;

/**
 * One material per picture family (real, or pixel and clean), as the city's own material sets. A LineMaterial clones
 * three's line uniforms when it is made, so one made in a pixel or clean world has none of the real fog's uniforms
 * (real/light-fog.ts): shared with a real world entered later, its patched fog chunk read zeros and the wires lost the
 * haze's tint toward the sun there, and only there (review 2 #4's leftover, found by the switch proof).
 */
const materials = new Map<boolean, LineMaterial>();
function wireMaterial(): LineMaterial {
  const real = isRealPicture(), kept = materials.get(real);
  if (kept) return kept;
  const material = new LineMaterial({ color: 0x1c1c22, linewidth: 2, worldUnits: false });
  material.name = 'Period city overhead wires';
  material.fog = true;
  materials.set(real, material);
  return material;
}

const target = new THREE.Vector2();
/** Fit the line width to the target being drawn (LineSegments2's own fit reads the canvas viewport, not the target). */
function fitWidth(renderer: THREE.WebGLRenderer, lines: LineMaterial): void {
  const current = renderer.getRenderTarget();
  if (current) target.set(current.width, current.height); else renderer.getDrawingBufferSize(target);
  lines.resolution.set(target.x, target.y);
  lines.linewidth = WIDTH_CELLS * Math.min(target.x, target.y) / ART_SHORT_SIDE;
}

/** A chunk's wires (WIRE_STRIDE floats per segment, in the chunk's frame) as one line object; null when it has none. */
export function cityWires(segments: readonly number[]): LineSegments2 | null {
  if (segments.length < WIRE_STRIDE) return null;
  const geometry = new LineSegmentsGeometry();
  geometry.setPositions(new Float32Array(segments));
  const material = wireMaterial();
  const lines = new LineSegments2(geometry, material);
  lines.name = 'Period city overhead wires';
  // Its own family's material: the other family's is drawn by another world.
  lines.onBeforeRender = renderer => fitWidth(renderer, material);
  return lines;
}
