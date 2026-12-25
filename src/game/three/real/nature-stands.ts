import * as THREE from 'three';
import { seeded } from '../period-city/layout';
import { realLight } from './light-state';
import views from './crown-views.json';

// 62 cm per texel. One repeat covers thousands of trees, from rounded
// broadleaf crowns to the narrow spires of old sugi. Every mountain uses
// the same linear data, including across changes of season and weather.
const SIZE = 512, METRES = 320, PX = SIZE / METRES;
const BELTS = 8, TREE_HEIGHT = 26;
const FIELD_SIZE = 128, FIELD_METRES = 5290;
let shared: THREE.DataTexture | undefined;
let field: THREE.DataTexture | undefined;
let fringe: THREE.DataTexture | undefined;
const STRIDE = SIZE / BELTS, ROOT = 9;
const cedar = [views.sugi, views.sugiYoung, views.sugiOld];
const deciduous = [views.oak, views.beech, views.maple];

function groveNoise(random: () => number, period: number) {
  // Duplicate the first column and row for the two interpolation taps
  // at the seam. The warped coordinates can straddle either boundary.
  const stride = period + 1, lattice = new Float64Array(stride * stride);
  for (let j = 0; j < period; j++) {
    for (let i = 0; i < period; i++) lattice[j * stride + i] = random();
    lattice[j * stride + period] = lattice[j * stride]!;
  }
  lattice.copyWithin(period * stride, 0, stride);
  const lerp = THREE.MathUtils.lerp;
  return (x: number, y: number) => {
    const u = (x / SIZE - Math.floor(x / SIZE)) * period;
    const v = (y / SIZE - Math.floor(y / SIZE)) * period;
    const i = Math.floor(u), j = Math.floor(v), a = j * stride + i, b = a + stride;
    return lerp(lerp(lattice[a]!,lattice[a+1]!,u-i), lerp(lattice[b]!,lattice[b+1]!,u-i), v-j);
  };
}

/** One low-frequency field for the wooded flanks of a mountain. RG
 * carry continuous shifts in the position of the stands. B follows the
 * spurs, A the mix of deciduous and evergreen forest. No whole number of
 * crown tiles fits into one repeat of the field. */
export function woodlandField(): THREE.DataTexture {
  if (field) return field;
  const bytes = new Uint8Array(FIELD_SIZE * FIELD_SIZE * 4), random = seeded(19861012);
  const east = groveNoise(random, 7), north = groveNoise(random, 9);
  const slope = groveNoise(random, 19), ridge = groveNoise(random, 42);
  const growth = groveNoise(random, 23), cluster = groveNoise(random, 53);
  const encode = (t: number) => Math.round(255 * THREE.MathUtils.clamp(t, 0, 1));
  for (let j = 0; j < FIELD_SIZE; j++) for (let i = 0; i < FIELD_SIZE; i++) {
    const x = i * SIZE / FIELD_SIZE, z = j * SIZE / FIELD_SIZE;
    const u = east(x,z), v = north(x,z);
    // A drainage basin narrows into smaller fingers towards the summit.
    // Warp the subsidiary gullies along the same contours as their trees.
    const a = x + 34 * (u - .5), b = z + 31 * (v - .5);
    const side = slope(a,b), spur = ridge(a + 13 * side,b);
    const hollow = .62 * side + .38 * spur;
    const species = .63 * growth(a,b) + .37 * cluster(a,b + 9 * side);
    const k = (j * FIELD_SIZE + i) * 4;
    bytes[k] = encode(u);
    bytes[k+1] = encode(v);
    bytes[k+2] = encode(.5 + 1.35 * (hollow - .5));
    bytes[k+3] = encode(.5 + 1.58 * (species - .5) + .28 * (hollow - .5));
  }
  const texture = new THREE.DataTexture(bytes, FIELD_SIZE, FIELD_SIZE);
  texture.name = 'Woodland slopes and species';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return field = texture;
}

/** Each crown is an orthographic projection of the full Blender model.
 * Read the individual leaves at a fixed bearing, including the gaps through
 * to the trees behind it. The packed values are from art/juei/bake.py. */
function scatter(data: Uint8Array, edge: boolean, random: () => number) {
  const grove = groveNoise(random, 5), thicket = groveNoise(random, 16);
  if (!edge) {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 57;
      data[i+1] = 128;
      data[i+2] = 97;
    }
  }
  // Wrap both the roots and the draw order over the hillside seam.
  // The separate horizon strips are transparent and premultiplied so
  // the finest twigs can fade into the sky without a black fringe.
  const rows = 64, ahead = edge ? 0 : 6;
  const trees = Array.from({ length: rows }, (_, row) => {
    const count = 55 + Math.floor(random() * 19);
    return Array.from({ length: count }, (_, i) => {
      const x = (i + random() * .88) * SIZE / count;
      const y = (row + random()) * SIZE / rows;
      const stand = 1.21 * grove(x, y) + .79 * thicket(x, y) - .5;
      const conifer = random() < stand;
      const family = conifer ? cedar : deciduous;
      const specimen = family[Math.floor(random() * family.length)]!;
      const cells = specimen.views[Math.floor(random() * specimen.views.length)]!;
      const growth = edge ? [.33,.43,.58,.75,1.04,.91,.73,.52][row % 8]! : 1;
      const scale = growth * (.77 + .46 * random()) * PX;
      const height = Math.min(TREE_HEIGHT * PX, specimen.top * scale);
      // The exposed tops of adjacent trees bend in the same direction,
      // with some shelter in a dense thicket. Keep the roots anchored.
      const lean = (.77 * grove(x+30,y-36) + .23 * thicket(x,y) - .5) * (conifer ? .24 : .34);
      return { x, y, cells, height, lean, width: 2 * specimen.radius * scale * (.87 + .31*random()),
        tone: conifer ? .04 + .14 * random() : .76 + .23 * random(),
        flip: random() < .5, light: .83 + .23 * random() };
    });
  });
  for (let row = 0; row < rows + ahead; row++) {
    const belt = Math.floor(row / 8) * STRIDE;
    for (const t of trees[(rows - 1 - row % rows)]!) {
      const y = edge ? belt + ROOT - (t.y % 5) : t.y - (row >= rows ? SIZE : 0);
      const bottom = Math.max(0,Math.ceil(y + t.height * (edge ? .16 : .22)));
      const top = Math.min(SIZE, y+t.height);
      for (let dy = bottom; dy < top; dy++) {
        const h = (dy-y) / t.height;
        const centre = t.x + t.height*t.lean*h*h, start = Math.floor(h*32)*16;
        for (let dx = Math.ceil(centre-.5*t.width); dx < centre+.5*t.width; dx++) {
          const x = (dx+SIZE)%SIZE, side = (dx-centre)/t.width;
          const col = Math.floor((side+.5)*16);
          const u = t.flip ? 15-col : col;
          const cell = t.cells[start+u]!;
          if (!cell) continue;
          const cover = (cell & 15) / 15, depth = ((cell >> 4) & 15) / 15;
          const light = ((cell >> 8) & 15) / 15, turn = (cell >> 12) / 15 - .5;
          // A rim of illuminated twigs per tier, with deep, cool recesses.
          const value = t.light * (.54*h + .62*light + .49*(depth-.63));
          const normal = .5 + .76*side + .74*(t.flip ? -turn : turn);
          const offset = (dy * SIZE + x) * 4, keep = 1 - cover;
          data[offset] = 255 * Math.min(1,Math.max(.12,value)) * cover + keep*data[offset]!;
          data[offset+1] = 255 * Math.min(1,Math.max(0,normal)) * cover + keep*data[offset+1]!;
          data[offset+2] = 255 * t.tone * cover + keep*data[offset+2]!;
          if (edge) data[offset+3] = 255 * cover + keep*data[offset+3]!;
        }
      }
    }
  }
}

function linearTile(bytes: Uint8Array<ArrayBuffer>, name: string) {
  const map = new THREE.DataTexture(bytes, SIZE, SIZE);
  map.name = name;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  // A grazing slope stretches along one axis. Preserve the individual
  // crowns along the shorter footprint without sharpening the skyline.
  map.anisotropy = 4;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

/** Premultiplied colour of the actual tree line above its roots. Keep
 * the margins empty so adjacent ranks stay separate in coarse mip levels. */
export function woodlandFringe(): THREE.DataTexture {
  if (fringe) return fringe;
  const bytes = new Uint8Array(SIZE * SIZE * 4);
  scatter(bytes, true, seeded(19861130));
  return fringe = linearTile(bytes, 'Crest boughs and coverage');
}

/** R is the light reaching a bough, G its signed lateral normal, B the mix
 * of evergreen and deciduous trees. A holds a coarser skyline for when a
 * pixel spans several complete trees. Measure it from the same strips. */
export function woodlandTile(): THREE.DataTexture {
  if (shared) return shared;
  const bytes = new Uint8Array(SIZE * SIZE * 4);
  scatter(bytes, false, seeded(19861118));
  const strip = woodlandFringe().image.data!;
  for (let belt = 0; belt < BELTS; belt++) for (let x = 0; x < SIZE; x++) {
    const start = belt * STRIDE;
    let tip = 6;
    for (let y = ROOT; y < STRIDE; y++) {
      if (strip[((start+y)*SIZE+x)*4+3]! >= 94) tip = Math.max(tip,(y - ROOT + .5) / PX);
    }
    for (let y = start; y < start + STRIDE; y++) bytes[(y*SIZE+x)*4+3] = Math.min(255,255*tip/TREE_HEIGHT);
  }
  return shared = linearTile(bytes, 'Mixed mountain stands and treelines');
}

export function woodlandUniforms() {
  return {
    forestProfiles: { value: woodlandTile() },
    forestField: { value: woodlandField() },
    forestFringe: { value: woodlandFringe() },
    forestAir: { value: realLight.fog },
    forestKey: { value: realLight.key.direction },
    forestRain: { get value() { return realLight.rain; } },
    forestCloud: { get value() { return realLight.cloud; } },
  };
}

export const STANDS_GLSL = /* glsl */ `
  uniform sampler2D forestProfiles;
  uniform sampler2D forestField;
  uniform sampler2D forestFringe;
  uniform vec3 forestAir, forestKey;
  uniform float forestRain, forestCloud;
  vec4 forestSite(vec3 world) {
    // The same grove runs over the crest and down its face. A short
    // vertical component keeps the folds legible on steep rock.
    vec2 q = world.xz + world.y * vec2(.39,-.62);
    return textureLod(forestField,q / ${FIELD_METRES}.,0.);
  }
  vec2 forestShift(vec4 site) {
    return vec2(153.,127.) * (site.rg - .5);
  }
  // At the skyline only the horizontal footprint filters the tree profiles.
  // A cliff seen edge-on must not smear the tips down its entire face.
  float forestCrest(float along, float span, float belt, vec4 site, float y, inout vec3 crown) {
    float u = along + 12.0 * sin(along * .0097) + 5.7 * sin(along * .027) + forestShift(site).x;
    float lod = clamp(log2(max(.5, span * ${PX})), 0., 5.);
    float row = mod(floor(belt + .5), ${BELTS}.);
    // Clusters of old trees project above shorter cohorts on the same
    // ridge. Wind gaps occur in groups a few crown widths across.
    float gap = sin(.072 * u + row * 1.618) + .6 * sin(.163 * u - row * 2.16);
    float growth = smoothstep(.16,.84, .66 * site.b + .34 * site.a + .17 * gap);
    float scale = .60 + .42 * growth;
    vec2 uv = vec2(u / ${METRES}., (row + .5) / ${BELTS}.);
    float tip = textureLod(forestProfiles, uv, lod).a * ${TREE_HEIGHT}. * scale;
    float detailed = 1. - smoothstep(2.1, 5.9, span);
    // At a grazing view keep the prefiltered height. As the driver gets
    // closer, resolve the openings between branches. Above 26 m the
    // sample stays in its own strip's blank top margin.
    float h = clamp(y / scale, 0., 27.);
    float v = (row * ${STRIDE}. + ${ROOT}. + h * ${PX}) / ${SIZE}.;
    vec4 tuft = textureLod(forestFringe,vec2(uv.x,v),min(lod,3.));
    // Never resolve a subpixel gap against the sky. The coarse height
    // preserves cover when one pixel spans several upper branches.
    float weight = detailed * smoothstep(0., 6., h);
    crown = mix(crown,tuft.rgb/max(.12,tuft.a),weight * smoothstep(.08,.62,tuft.a));
    float coarse = tip - y;
    return mix(coarse, (tuft.a - .41) * 11., weight);
  }
  // Keep gravity vertical. A gentle shear joins the groves over the spurs
  // without rotating the conifers, unlike the overhead leaf photograph.
  vec3 forestSample(vec2 p, vec2 dx, vec2 dy) {
    vec2 phase = p.yx * vec2(.015, .011);
    vec2 uv = (p + vec2(7., 18.) * sin(phase)) / ${METRES}.;
    vec2 shear = vec2(.105, .198) * cos(phase);
    // Keep the shaded tips when several crowns share a pixel. Bias by
    // less than half a mip and retain trilinear filtering during motion.
    return textureGrad(forestProfiles, uv, (dx + shear * dx.yx) * (.74 / ${METRES}.),
      (dy + shear * dy.yx) * (.74 / ${METRES}.)).rgb;
  }
  // The upper boughs see the open sky. Individual stands run from dark
  // evergreen to oak and beech, with ochre foliage only in the autumn.
  // Transport the sky colour into the intervening air after shading.
  vec3 forestLight(vec3 base, vec3 crown, float side, float aspect, float season,
      float stand, float distanceM, float hollow, vec4 site, vec3 world) {
    float open = 1. - .73 * forestCloud;
    float bough = clamp(.98 + 1.56 * (crown.r - .58) + .89 * (crown.g - .5) * side * open, .34, 1.75);
    float broad = smoothstep(.19,.81,crown.b + .27 * (stand - .5) + .93 * (site.a - .5));
    vec3 ochre = mix(vec3(1.85,.66,.36),vec3(1.53,1.22,.46),
      smoothstep(.26,.72,.47 * stand + .29 * site.g + .24 * site.b));
    vec3 tint = mix(vec3(.54,.81,.78),mix(vec3(.95,1.25,.76),ochre,season),broad);
    float lum = dot(base, vec3(.2126,.7152,.0722));
    float near = 1. - smoothstep(2200., 14200., distanceM);
    float spur = smoothstep(.13, .88, site.b + .21 * (stand - .5));
    // Compare the spur with the next wooded shoulder towards the sun.
    // When the sun drops, spurs still catch it above cooler shaded runs.
    float upSlope = forestSite(world + vec3(forestKey.x,0.,forestKey.z) * 86.).b;
    float screened = smoothstep(.04,.48,upSlope - site.b - .26 * max(0.,forestKey.y));
    float sun = aspect * open * (.52 + .77 * spur) * (1. - .78 * screened);
    vec3 skylight = min(forestAir,vec3(.42)) * vec3(.62,.80,1.);
    vec3 reflected = mix(base,lum * tint,.51 + .25 * near) * (.9 + .48 * sun);
    reflected *= mix(vec3(1.), vec3(.62,.75,.88), screened * open);
    reflected += skylight * (.014 + .027 * broad + .017 * sun);
    reflected *= mix(1., bough, .48 + .52 * near) * (.79 + .40 * spur);
    // Cool, damp air gathers in the sheltered folds. Let the crowns
    // nearest the camera keep their pigment, particularly in autumn.
    float pool = hollow * (.40 + .93 * (1. - spur)) + .18 * (1. - spur);
    // Diffuse blue skylight accumulates between the individual spurs
    // before the general haze softens the back wall of the basin.
    float air = (.027 + .068 * pool) * smoothstep(420., 5400., distanceM)
      + (.045 + .158 * pool + .107 * forestRain) * smoothstep(420., 11100., distanceM);
    // The blue path radiance of an intervening layer of air also mutes
    // the seasonal colour. Make distant stands recede behind the first
    // ridge rather than carrying the same saturated pigment to the sky.
    float depth = smoothstep(1200., 7800., distanceM);
    vec3 dusk = vec3(.69,.86,1.08) * dot(reflected, vec3(.2126,.7152,.0722));
    reflected = mix(reflected,dusk, .37 * depth);
    return mix(reflected, skylight, air + (.021 + .033 * screened) * depth);
  }`;
