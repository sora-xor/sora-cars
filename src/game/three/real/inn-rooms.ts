import * as THREE from 'three';
import { ManagedTextureLoader } from '../asset-texture-loader';
import { INN_ART, type InnArt } from '../period-city/painted-shops';

// Row-major, from the top left of the sheet. Keep the empty rooms for
// narrow panes, where cropping a group of diners would split their heads.
const plates = ['supper', 'tea', 'party', 'lobby', 'futon', 'keys', 'bar', 'alcove',
  'breakfast', 'crafts', 'coffee', 'travel'] as const;
type Plate = typeof plates[number];
const choices = {
  dining: ['supper', 'breakfast', 'party', 'coffee'],
  tea: ['tea', 'breakfast', 'supper', 'lobby'],
  banquet: ['party', 'supper', 'breakfast', 'party'],
  lounge: ['lobby', 'coffee', 'bar', 'travel'],
  curtain: ['futon', 'alcove', 'breakfast', 'lobby'],
  library: ['keys', 'crafts', 'coffee', 'travel'],
  counter: ['bar', 'keys', 'crafts', 'bar'],
  corner: ['crafts', 'alcove', 'travel', 'keys'],
} as const satisfies Partial<Record<InnArt, readonly [Plate, Plate, Plate, Plate]>>;

export const INN_ROOMS = { path: 'assets/r27/city/inn-rooms-v1.webp', width: 1536, height: 1024 } as const;

export const INN_GUESTS = { path: 'assets/r27/city/inn-guests-v1.webp', width: 1536, height: 1024 } as const;

/** Only complete sheets can be sampled. A failed or disposed image leaves
 * the painted room or empty place setting visible and never stalls the race. */
export function loadInnSheet(root: string, sheet: typeof INN_ROOMS | typeof INN_GUESTS, loader = new ManagedTextureLoader()) {
  const loaded = { value: 0 };
  const { map, ready } = loader.loadOptional(root + sheet.path, texture => {
    const { width, height } = texture.image;
    loaded.value = Number(width === sheet.width && height === sheet.height);
  });
  map.name = sheet.path;
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  if (sheet === INN_GUESTS) map.anisotropy = 4;
  map.addEventListener('dispose', () => { loaded.value = 0; });
  return { map, ready, loaded };
}

// Derive the shader's tile IDs from the same ordering used to draw the
// opening. Shoji and slats remain translucent paper and timber.
const select = Object.entries(choices).map(([kind, options]) =>
  `  if (tile == ${INN_ART.keys.indexOf(kind as InnArt)}) return vec4(${options.map(p => plates.indexOf(p) + '.').join(', ')});`
).join('\n');

export const INN_ROOMS_GLSL = /* glsl */ `
uniform sampler2D innScenes;
uniform float innScenesReady;
vec4 innVariants(int tile) {
${select}
  return vec4(-1.);
}

// No gutter on this sheet. Keep both bilinear footprints inside the
// selected cell, including at a fractional mip and at the two row seams.
vec3 innPhoto(float cell, vec2 uv, float span) {
  vec2 size = vec2(textureSize(innScenes, 0)) / vec2(4., 3.);
  float lod = clamp(log2(max(span, 1.)), 0., 4.);
  vec2 guard = (4. + exp2(ceil(lod))) / size;
  vec2 origin = vec2(mod(cell, 4.), floor(cell / 4.));
  vec2 sampleUV = clamp(vec2(uv.x, 1. - uv.y), guard, 1. - guard);
  return textureLod(innScenes, (origin + sampleUV) / vec2(4., 3.), lod).rgb;
}

// A second, virtual frontage across the street. Trace the reflection
// to a plane parallel to the glass, using the tangent at the pane and
// a shared origin along the street. Empty rooms only, so a moving
// reflection cannot repeat one of the diners inside the real room.
vec3 innOpposite(vec2 at, vec2 slope, vec2 footprint, float distanceToGlass, float night) {
  const float street = 17.5;
  vec2 hit = at + street*slope;
  vec2 width = footprint * (1. + street/max(.3,distanceToGlass));
  // Account for the spread of the reflection across the bowed glass.
  width += .089 + .029 * abs(slope);
  float span = max(width.x,width.y);
  float resolve = (1. - smoothstep(.43,1.64,span)) *
                  (1. - smoothstep(6.6,9.3,abs(hit.y)));
  if (resolve <= .0) return vec3(0.);
  vec2 pitch = vec2(3.64,3.18);
  vec2 bay = hit / pitch + .5;
  float id = rcHash(floor(bay));
  vec2 opening = vec2(3.31,2.09);
  vec2 pos = (fract(bay)-.5) * pitch;
  vec2 mask = 1. - smoothstep(.5 * (opening-width), .5 * (opening+width), abs(pos));
  float post = rcJoint(hit.x, .91, .092, width.x);
  float cell = id < .39 ? ${plates.indexOf('crafts')}. : id < .78 ? ${plates.indexOf('keys')}. : ${plates.indexOf('alcove')}.;
  vec3 room = innPhoto(cell, .5 + pos/opening, span*143.);
  vec3 light = mix(vec3(.82,.59,.41),vec3(2.61,1.86,1.24),night);
  return room * light * (resolve * mask.x * mask.y * (1.-post) * smoothstep(.15,.61,id));
}

// Metres in the opening's own axes. A turn past the window reveals the
// return wall in place of the diners. The return uses an unoccupied room,
// so a person can never be folded round the corner or repeated in a mirror.
vec3 innView(vec4 variants, vec2 uv, vec2 dims, vec2 fw, vec2 slant, float seed) {
  float pick = fract(seed * 23.41);
  float plate = pick < .25 ? variants.x : pick < .5 ? variants.y : pick < .75 ? variants.z : variants.w;
  float shelf = seed < .52 ? ${plates.indexOf('crafts')}. : ${plates.indexOf('alcove')}.;
  if (dims.x < .79 || dims.y < .86) plate = shelf;
  float depth = .53 + .62 * fract(17.89 * seed);
  vec2 pos = (uv - .5) * dims;
  vec2 halfRoom = max(.5 * dims + vec2(.29,.16), vec2(1.04,.90));
  vec2 wall = (halfRoom - sign(slant) * pos) / max(abs(slant), vec2(.0001));
  float hit = min(depth, min(wall.x, wall.y));
  vec2 at = .5 + .5 * (pos + hit * slant) / halfRoom;
  float returnDepth = 1. - hit / depth;
  if (wall.x < wall.y) at.x -= sign(slant.x) * returnDepth * .67;
  else at.y -= sign(slant.y) * returnDepth * .48;

  float span = max(192. * fw.x / halfRoom.x, 171. * fw.y / halfRoom.y);
  float corner = smoothstep(0., .065 + .0015 * span, returnDepth);
  // A narrow dark post masks the seam between the two walls. Filter its
  // shadow at distance, without cross-fading figures across the join.
  float shade = mix(1., .63, corner) * mix(.35, 1., smoothstep(.0, .08, abs(min(wall.x, wall.y) - depth)));
  vec3 room = innPhoto(returnDepth > .0 ? shelf : plate, at, span);
  // A glowing shade has much higher radiance than the scan can store.
  float glow = smoothstep(.54, .96, room.r) * smoothstep(.16, .66, room.g);
  return shade * (room * (1. + 1.65 * glow) + vec3(.014, .0055, .0015));
}

// Front and rear edges of the sliding sash occlude the interior. The rail
// widths are in metres and integrate to their mean as a window recedes.
float innSash(vec2 pos, vec2 dims, vec2 fw, vec2 slant, float seed) {
  float count = max(1., floor(dims.x / (.78 + .29 * seed) + .5));
  float pitch = dims.x / count;
  vec2 reach = clamp(.037 * slant, vec2(-.14), vec2(.14));
  vec2 at = pos + .5 * reach;
  float post = rcJoint(at.x, pitch, min(.42 * pitch, .046 + abs(reach.x)), fw.x);
  float crossbar = 1. - smoothstep(.021 - .5 * fw.y, .021 + .5 * fw.y,
    abs(at.y - dims.y * (.76 + .10 * seed)) - .5 * abs(reach.y));
  return (1. - post) * (1. - crossbar * step(1.35, dims.y));
}
`;
