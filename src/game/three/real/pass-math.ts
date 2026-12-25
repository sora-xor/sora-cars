import * as THREE from 'three';
/** Pure helpers of the real pass (tested without a GPU). */

/** Bytes per unit of the grain tile's field (about +-4 standard deviations around 128). */
export const GRAIN_BYTES_PER_UNIT = 32;

/**
 * Film grain's field (critique 2 B9): a `size` x `size` tile of white Gaussian noise blurred (wrapping, so it tiles)
 * by a Gaussian of `sigma` px, which makes clumps about 2-3 px across at sigma .8, as ISO 400 35 mm grain is at 1080p,
 * instead of per-pixel white noise. Each channel has unit variance; they share 90% of it (very slightly coloured
 * grain). RGBA bytes: 128 + `GRAIN_BYTES_PER_UNIT` per unit. Deterministic (seeded).
 */
export function grainTile(size: number, sigma: number, seed = 0x5a0c4a75): Uint8Array {
  let state = seed >>> 0;
  const random = () => { // mulberry32
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const n = size * size, radius = Math.ceil(3 * sigma);
  const kernel = Array.from({ length: 2 * radius + 1 }, (_, i) => Math.exp(-((i - radius) ** 2) / (2 * sigma * sigma)));
  const blur = (field: Float32Array) => {
    const pass = (from: Float32Array, to: Float32Array, dx: number, dy: number) => {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          const sx = (x + k * dx + size) % size, sy = (y + k * dy + size) % size;
          sum += kernel[k + radius]! * from[sy * size + sx]!;
        }
        to[y * size + x] = sum;
      }
    };
    const temp = new Float32Array(n);
    pass(field, temp, 1, 0); pass(temp, field, 0, 1);
    let mean = 0, square = 0;
    for (const v of field) { mean += v; square += v * v; }
    mean /= n; const deviation = Math.sqrt(Math.max(square / n - mean * mean, 1e-12));
    for (let i = 0; i < n; i++) field[i] = (field[i]! - mean) / deviation;
    return field;
  };
  const shared = blur(Float32Array.from({ length: n }, gauss));
  const bytes = new Uint8Array(n * 4);
  for (let c = 0; c < 3; c++) {
    const own = blur(Float32Array.from({ length: n }, gauss));
    for (let i = 0; i < n; i++) {
      const value = Math.sqrt(0.9) * shared[i]! + Math.sqrt(0.1) * own[i]!;
      bytes[i * 4 + c] = Math.max(0, Math.min(255, Math.round(128 + GRAIN_BYTES_PER_UNIT * value)));
    }
  }
  for (let i = 0; i < n; i++) bytes[i * 4 + 3] = 255;
  return bytes;
}

/**
 * True for a shadow-casting light whose map would shade nothing this frame: its intensity or colour is 0 (every
 * receiver multiplies the shadow by the light's colour), and its map exists (a receiver must never sample a missing
 * one: drawn once, it is kept). The frame it gives light again it is drawn before any receiver reads it (critique 2 F1).
 */
export function shadowUnlit(light: THREE.Light): boolean {
  const colour = light.color;
  return light.intensity * Math.max(colour.r, colour.g, colour.b) === 0 && (light as THREE.DirectionalLight).shadow?.map != null;
}

/** three r186's cube-UV (PMREM) layout constants for an image `imageHeight` px high (as its WebGLProgram computes the
 * defines): (texel width, texel height, max mip). */
export function cubeUvSize(imageHeight: number, out: THREE.Vector3): THREE.Vector3 {
  const maxMip = Math.log2(imageHeight) - 2;
  return out.set(1 / (3 * Math.max(2 ** maxMip, 7 * 16)), 1 / imageHeight, maxMip);
}

/**
 * The projection-matrix change that shifts the image by (jx, jy) world pixels (positive = right/up), so that world
 * texel k holds the scene at k + .5 - jitter: subtract these from elements 8 and 9 (column-major, three.js).
 */
export function jitterTerms(jitterX: number, jitterY: number, width: number, height: number,
  out: [number, number] = [0, 0]): [number, number] {
  out[0] = 2 * jitterX / width; out[1] = 2 * jitterY / height;
  return out;
}

/** At 1:1 the reconstruction kernel only changes with the Halton phase.
 * Matrix columns are rows of taps, matching GLSL weights[y + 1][x + 1]. */
export function temporalWeights(jx: number, jy: number, out: THREE.Matrix3): THREE.Matrix3 {
  let i = 0;
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    const dx = x - jx, dy = y - jy;
    out.elements[i++] = Math.exp(-2.29 * (dx * dx + dy * dy));
  }
  return out;
}

type Mat4 = ArrayLike<number>;
const apply = (m: Mat4, x: number, y: number, z: number, w: number): [number, number, number, number] => [
  m[0]! * x + m[4]! * y + m[8]! * z + m[12]! * w, m[1]! * x + m[5]! * y + m[9]! * z + m[13]! * w,
  m[2]! * x + m[6]! * y + m[10]! * z + m[14]! * w, m[3]! * x + m[7]! * y + m[11]! * z + m[15]! * w];

/**
 * The temporal resolve's reprojection (mirrors TEMPORAL_FRAGMENT): an output uv and its depth-buffer value through
 * the current inverse view-projection to the world, then through last frame's view-projection to last frame's uv.
 * Returns null behind last frame's camera.
 */
export function reprojectUv(u: number, v: number, depth: number, currentToWorld: Mat4, previousViewProjection: Mat4): [number, number] | null {
  const [x, y, z, w] = apply(currentToWorld, u * 2 - 1, v * 2 - 1, depth * 2 - 1, 1);
  const [px, py, , pw] = apply(previousViewProjection, x / w, y / w, z / w, 1);
  if (pw <= 0) return null;
  return [(px / pw) * 0.5 + 0.5, (py / pw) * 0.5 + 0.5];
}
