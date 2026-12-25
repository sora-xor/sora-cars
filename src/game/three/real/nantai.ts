import * as THREE from 'three';
import type { FarLandGrid } from '../period-city/far-land';
import { hashInts } from '../period-city/layout';

const { lerp, smoothstep } = THREE.MathUtils;
const HALF = 9, STEPS = 7, SPAN = 2 * HALF * STEPS, WIDTH = SPAN + 1;

function noise(x: number, z: number, metres: number): number {
  const u = x / metres, v = z / metres, i = Math.floor(u), j = Math.floor(v);
  const a = smoothstep(u - i, 0, 1), b = smoothstep(v - j, 0, 1);
  const n = (c: number, r: number) => hashInts(c, r, 6301) / 4294967296 - .5;
  return lerp(lerp(n(i, j), n(i + 1, j), a), lerp(n(i, j + 1), n(i + 1, j + 1), a), b);
}

// Between surveyed heights, the gullies fan out from the summit rim. Each
// side receives tributaries which join it at different points downhill.
function erosion(x: number, z: number) {
  const r = Math.hypot(x, z), fold = noise(x, z, 348), crag = noise(x, z, 89);
  const spoke = Math.atan2(z, x) * (23 / (2 * Math.PI)) + .71 * fold + .19 * crag;
  const across = spoke - Math.round(spoke), centre = Math.abs(across);
  const run = r / 523 + .27 * fold + .14 * crag + Math.sign(across) * .37 + Math.sin(Math.round(spoke) * 10 * Math.PI / 23);
  const fork = 1 - (run - Math.floor(run));
  const branch = (1 - smoothstep(Math.abs(centre - .58 * fork), 0, .12)) * (1 - smoothstep(centre, .29, .48));
  const wash = Math.max(1 - smoothstep(centre, 0, .235), branch * .58);
  const cut = smoothstep(r, 120, 610) * (38 + 34 * noise(x, z, 253)) * wash;
  return { wash, height: 38 * fold + 26 * crag + 14 * noise(x, z, 47) - cut };
}

function cubic(a: number, b: number, c: number, d: number, t: number): number {
  return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

/** The Nantai survey just above Akechidaira. Refine this one 4.5 km square
 * from 250 m to 36 m, retaining all the original survey vertices, the same
 * draw and a 16-bit index. The rest of the Daiya basin stays at map scale. */
export function refineNantai(land: THREE.BufferGeometry, grid: FarLandGrid): boolean {
  const { rows, cols } = grid;
  const c0 = Math.round((139.4908 - grid.west) / (grid.east - grid.west) * (cols - 1)) - HALF;
  const r0 = Math.round((36.765 - grid.south) / (grid.north - grid.south) * (rows - 1)) - HALF;
  const survey = (c: number, r: number) => (r0 + r) * cols + c0 + c;
  const total = cols * rows + WIDTH ** 2 - (2 * HALF + 1) ** 2;
  if (c0 < 1 || r0 < 1 || c0 + 2 * HALF + 1 >= cols || r0 + 2 * HALF + 1 >= rows || total > 65535) return false;
  const extend = (name: string) => {
    const original = land.getAttribute(name), data = new Float32Array(total * original.itemSize);
    data.set(original.array);
    land.setAttribute(name, new THREE.BufferAttribute(data, original.itemSize));
    return data;
  };
  const pos = extend('position'), slope = extend('landSlope'), colour = extend('landColour');
  const shade = extend('landShade'), wood = extend('landWood'), relief = new Float32Array(3 * total);
  const peak = survey(HALF, HALF), cx = pos[3 * peak]!, cz = pos[3 * peak + 2]! + 136;
  const dx = (pos[0]! - pos[3]!) / STEPS, dz = (pos[3 * cols + 2]! - pos[2]!) / STEPS;
  const vertices = new Uint16Array(WIDTH * WIDTH), at = (c: number, r: number) => vertices[r * WIDTH + c]!;
  const source = new Float32Array(cols * rows);
  // Interpolate the difference between the map and the erosion field.
  // Adding the field back then reproduces the measured heights at every knot.
  for (let r = -1; r <= 2 * HALF + 1; r++) for (let c = -1; c <= 2 * HALF + 1; c++) {
    const i = survey(c, r);
    source[i] = pos[3 * i + 1]! - erosion(pos[3 * i]! - cx, pos[3 * i + 2]! - cz).height;
  }
  let next = rows * cols;
  for (let r = 0; r <= SPAN; r++) for (let c = 0; c <= SPAN; c++) {
    const col = Math.min(Math.floor(c / STEPS), 2 * HALF - 1), row = Math.min(Math.floor(r / STEPS), 2 * HALF - 1);
    const u = c / STEPS - col, v = r / STEPS - row, a = survey(col, row);
    const i = c % STEPS || r % STEPS ? next++ : survey(c / STEPS, r / STEPS);
    vertices[r * WIDTH + c] = i;
    const bilinear = (data: Float32Array, stride = 1, offset = 0) => {
      const get = (k: number) => data[stride * k + offset]!;
      return lerp(lerp(get(a), get(a + 1), u), lerp(get(a + cols), get(a + cols + 1), u), v);
    };
    const x = bilinear(pos, 3), z = bilinear(pos, 3, 2), h = bilinear(pos, 3, 1);
    const weight = smoothstep(h, 1350, 1580) * (1 - smoothstep(Math.hypot(x - cx, z - cz), 1630, 2100));
    const form = erosion(x - cx, z - cz);
    relief[3 * i] = weight;
    relief[3 * i + 1] = form.wash;
    if (i < rows * cols) continue;
    const scan = (j: number) => cubic(source[j - 1]!, source[j]!, source[j + 1]!, source[j + 2]!, u);
    const smooth = cubic(scan(a - cols), scan(a), scan(a + cols), scan(a + 2 * cols), v);
    pos[3 * i] = x;
    pos[3 * i + 1] = lerp(h, smooth + form.height, weight);
    pos[3 * i + 2] = z;
    wood[i] = bilinear(wood);
    shade[i] = bilinear(shade);
    for (let j = 0; j < 3; j++) colour[3 * i + j] = bilinear(colour, 3, j);
    for (let j = 0; j < 2; j++) slope[2 * i + j] = bilinear(slope, 2, j);
  }

  const y = (c: number, r: number) => pos[3 * at(c, r) + 1]!;
  for (let r = 1; r < SPAN; r++) for (let c = 1; c < SPAN; c++) {
    const i = at(c, r), mask = relief[3 * i]!;
    if (!mask) continue;
    slope[i * 2] = lerp(slope[i * 2]!, (y(c + 1, r) - y(c - 1, r)) / (2 * dx), mask);
    slope[i * 2 + 1] = lerp(slope[i * 2 + 1]!, (y(c, r - 1) - y(c, r + 1)) / (2 * dz), mask);
    // Horizon angle towards the low WSW sun. A projecting rib shades the
    // next gully even where its opposite wall faces the light.
    let horizon = 0;
    for (let j = 1; j <= 17 && j <= c && Math.round(j * .46) <= r; j++) {
      const high = y(c - j, r - Math.round(j * .46));
      horizon = Math.max(horizon, (high - y(c, r)) / (j * dx * 1.1));
    }
    relief[3 * i + 2] = 1 - smoothstep(horizon, .17, .39);
  }
  land.setAttribute('nantai', new THREE.BufferAttribute(relief, 3));

  // Split the adjacent coarse triangles into fans sharing the perimeter
  // indices. A hanging edge would leave a crack in the compressed depth band.
  const index: number[] = [];
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
    const x = (c - c0) * STEPS, z = (r - r0) * STEPS;
    const across = x >= 0 && x < SPAN, along = z >= 0 && z < SPAN;
    if (across && along) continue;
    const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
    if (across && z === SPAN) {
      for (let k = x; k < x + STEPS; k++) index.push(at(k, z), at(k + 1, z), d);
    } else if (along && x === SPAN) {
      for (let k = z; k < z + STEPS; k++) index.push(at(x, k), b, at(x, k + 1));
    } else index.push(a, b, d);
    if (across && z === -STEPS) {
      for (let k = x; k < x + STEPS; k++) index.push(b, at(k + 1, 0), at(k, 0));
    } else if (along && x === -STEPS) {
      for (let k = z; k < z + STEPS; k++) index.push(at(0, k), at(0, k + 1), d);
    } else index.push(b, e, d);
  }
  for (let r = 0; r < SPAN; r++) for (let c = 0; c < SPAN; c++) {
    const a = at(c, r), b = at(c + 1, r), d = at(c, r + 1), e = at(c + 1, r + 1);
    if ((c + r) & 1) index.push(a, b, d, b, e, d);
    else index.push(a, b, e, e, d, a);
  }
  land.setIndex(index);
  return true;
}

/** Upper Nantai in the basin's own light. Narrow gullies gather the first
 * snow. The exposed shoulders stay dark and the treeline follows the rock.
 * Reuse the mountain pass so no separate surface can fight the survey. */
export const NANTAI_FRAGMENT = /* glsl */ `
  varying vec3 vNantai;
  vec3 nantaiSurface() {
    float altitude = vWorld.y, steep = length(vSlope);
    vec3 n = normalize(vec3(vSlope.x, 1., vSlope.y));
    float facing = dot(n, normalize(vec3(farSun.x, .31, farSun.y)));
    float direct = smoothstep(-.09, .78, facing) * (.28 + .72 * vNantai.z);
    float range = length(vWorld - cameraPosition);
    vec2 p = vWorld.xz;
    float slab = farNoise(p / 83. + 7.);
    float chip = farNoise((p + altitude * vec2(-.33, .72)) / 24. + slab * 1.8);
    float grain = mix(farNoise(p / 10. + chip), .5, smoothstep(4100., 6700., range));
    float chute = smoothstep(.16, .8, vNantai.y + .29 * (chip - .5));
    float tooth = .42 * slab + .32 * chip + .26 * grain;
    float altitudeRock = altitude + 235. * (slab - .5) + 166. * (grain - .5);
    float rock = smoothstep(1840., 2180., altitudeRock + 275. * chute + 315. * (steep - .6));
    vec3 air = mix(hazeColour, hazeSunward, vSunward);
    float level = dot(air, vec3(.2126, .7152, .0722));
    // Hazel and larch catch the warm last light between darker conifers.
    float autumn = smoothstep(.38, .63, farNoise(p / 166. + .52 * chip) + .29 * (grain - .5)) * farCanopy.y;
    // Keep the reflected green in the conifer stands. Their cooler cast
    // comes from the skylight and the intervening blue air below.
    vec3 wood = mix(vec3(.041,.067,.061), vec3(.137,.061,.032), autumn);
    wood += direct * mix(vec3(.075,.07,.044), vec3(.196,.094,.039), autumn);
    float skylight = smoothstep(-.43, .55, facing + .34 * (slab - .5));
    vec3 lava = mix(vec3(.084,.097,.129) * (.56 + .85 * skylight), vec3(.286,.196,.161), direct);
    vec3 pigment = mix(wood, lava, rock) * level * (.32 + 1.47 * tooth) * (1. - .68 * chute);
    // Blue skylight on the upper wall is still visible after the sun
    // drops behind the rim. Keep the rock ribs distinct from the chutes.
    pigment += vec3(.015,.02,.034) * (.55 + .68 * tooth) * (1. - .56 * chute);
    if (farRelief.z > 0.) {
      // Thin broken patches in the high gullies, fading off windward ribs.
      float limit = farRelief.y + 188. - 358. * chute + 122. * (tooth - .48) + 72. * (steep - .42);
      float cover = smoothstep(limit - 11., limit + 28., altitude) * (1. - smoothstep(.84, 1.18, steep));
      vec3 snow = farSnow * mix(vec3(.52,.59,.78) * (.67 + .77 * skylight), vec3(1.21,.99,.84), direct);
      snow += vec3(.099,.104,.161) * (.34 + .66 * skylight);
      pigment = mix(pigment, snow, cover * farRelief.z * (.21 + .21 * chip + .57 * chute));
    }
    // Cooler, thinner air above the basin. Pockets of mist hang in the
    // sheltered folds of the lower, wooded shoulder.
    float high = smoothstep(1480., 2350., altitude);
    float veil = (1. - high) * (.65 + .24 * chute + .23 * slab);
    vec3 sky = mix(air * vec3(.47,.55,.73), level * vec3(.38,.43,.61), high);
    float haze = 1. - pow(max(.001, 1. - vHaze), .27 + .55 * veil);
    return mix(pigment, sky, haze);
  }

  // The first two ridges about the Daiya. The near slope and the far
  // survey have very different scales. Carry the trees down their faces
  // in elevation space to keep them from smearing across steep rock.
  vec3 daiyaSlope(vec3 base) {
    float distanceXZ = length(vWorld.xz - cameraPosition.xz);
    float near = 1. - smoothstep(1350.,3400.,distanceXZ);
    if (near < .001) return base;
    vec2 face = vec2(vWorld.x * .74 + vWorld.z * .67, vWorld.y);
    float bough = .43 * farNoise(face / 95.) + .34 * farNoise(face / 39.) + .23 * farNoise(face / 13.);
    float crown = farNoise(face / 5.5 + 8.);
    float stand = smoothstep(.46, .7, bough + .27 * (crown - .5)) * farCanopy.y;
    vec3 forest = mix(vec3(.019,.026,.024),vec3(.079,.031,.016),stand);
    float mist = smoothstep(190., 1900., distanceXZ + 220. * (bough - .5));
    vec3 veil = mix(vec3(.016,.019,.025),vec3(.058,.068,.095),mist);
    float value = dot(hazeColour, vec3(.2126,.7152,.0722));
    vec3 hillside = (veil + forest * (.3 + .72 * crown + .68 * bough)) * clamp(.35 + 3.2 * value,.36,1.18);
    return mix(base, hillside, near * .86 * smoothstep(.1,.65,vWood + vRidge));
  }`;
