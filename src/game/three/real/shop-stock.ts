import * as THREE from 'three';
import { ManagedTextureLoader } from '../asset-texture-loader';
import { shopTileIndex } from '../period-city/shop-tiles';

/**
 * The six displays on the insert sheet. Rows start in the top left,
 * unlike the original city atlas. Keep each trade attached to its own
 * tile across changes to the order of the city's other shop fronts.
 */
export const SHOP_STOCK = {
  url: 'assets/r27/city/shop-stock-v1.webp',
  columns: 2,
  rows: 3,
  trades: [['buns'], ['pottery'], ['souvenirs'], ['lacquer'], ['tea'], ['wagashi', 'sweets']],
} as const;

/** Reject a partially decoded image or a different grid. Allow small
 * rounding errors in the encoder's dimensions. */
export function stockSizeValid(width: number, height: number): boolean {
  const w = width / SHOP_STOCK.columns, h = height / SHOP_STOCK.rows;
  return w >= 512 && h >= 256 && Math.abs(w / h - 2) < .08;
}

export function loadShopStock(root: string, loader = new ManagedTextureLoader()) {
  const loaded = { value: 0 };
  const { map, ready } = loader.loadOptional(root + SHOP_STOCK.url, texture => {
    loaded.value = Number(stockSizeValid(texture.image.width, texture.image.height));
  });
  map.name = 'SORA high resolution shop displays';
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 8;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.addEventListener('dispose', () => { loaded.value = 0; });
  return { map, ready, loaded };
}

const byTrade = SHOP_STOCK.trades.map((group, cell) =>
  '  if (' + group.map(name => 'tile == ' + shopTileIndex(name)).join(' || ') + ') return ' + cell + '.;').join('\n');

export const SHOP_STOCK_GLSL = /* glsl */ `
uniform sampler2D rsStock;
uniform float rsStockReady;
const vec2 RS_GRID = vec2(${SHOP_STOCK.columns}., ${SHOP_STOCK.rows}.);
float rsStockIndex(int tile) {
  if (rsStockReady < .5) return -1.;
${byTrade}
  return -1.;
}
vec2 rsStockUV(float cell, vec2 uv) {
  vec2 base = vec2(mod(cell, RS_GRID.x), floor(cell / RS_GRID.x));
  return (base + vec2(uv.x, 1. - uv.y)) / RS_GRID;
}
vec3 rsStockDisplay(float cell, vec2 uv, vec2 scale, vec2 backDx, vec2 backDy) {
  // The room trace supplies derivatives in the original atlas coordinates.
  // Convert to the new cell before Y inversion. Explicit gradients
  // keep anisotropic filtering valid in divergent ray control flow.
  vec2 units = SR_GRID * SR_CELL / SR_SIZE * scale;
  vec2 dx = backDx * units, dy = backDy * units;
  vec2 extent = abs(dx) + abs(dy);
  float span = max(extent.x, extent.y);
  // At oblique angles keep the footprint within this unpadded cell.
  // Distant windows carry just the mean colour of the display.
  vec2 size = vec2(textureSize(rsStock, 0)) / RS_GRID;
  float maxMip = log2(min(size.x, size.y)) - 3.;
  if (span > .24) return textureLod(rsStock, rsStockUV(cell, vec2(.5)), maxMip).rgb;
  float guard = clamp(1.6 * span, .024, .23);
  vec2 at = rsStockUV(cell, clamp(uv, guard, 1. - guard));
  if (rcOpt5.w > 1.5) return textureLod(rsStock, at,
    min(maxMip, log2(max(max(length(dx * size), length(dy * size)), 1.)))).rgb;
  vec2 factor = vec2(1., -1.) * min(.87, .115 / max(span, .001)) / RS_GRID;
  vec3 goods = textureGrad(rsStock, at, dx * factor, dy * factor).rgb;
  if (span > .11) goods = mix(goods, textureLod(rsStock, rsStockUV(cell, vec2(.5)), maxMip).rgb, smoothstep(.11, .24, span));
  return goods;
}
vec3 rsStockBounce(float cell, vec2 uv, float fraction) {
  vec2 size = vec2(textureSize(rsStock, 0)) / RS_GRID;
  float lod = log2(max(1., min(size.x, size.y) * fraction));
  return textureLod(rsStock, rsStockUV(cell, clamp(uv, .12, .88)), lod).rgb;
}
// The cabinet at eye level carries the shop's trade. The adjacent
// cabinets group tea with confectionery and lacquerware with pottery.
float rsTrade(float mainCell, float bay) {
  if (bay == 0.) return mainCell;
  if (mainCell == 0.) return bay < 0. ? 5. : 4.;
  if (mainCell == 4.) return bay < 0. ? 1. : 5.;
  if (mainCell == 5.) return bay < 0. ? 4. : 0.;
  if (mainCell == 1.) return bay < 0. ? 3. : 2.;
  if (mainCell == 3.) return bay < 0. ? 2. : 1.;
  return bay < 0. ? 1. : 3.;
}
// Fit merchandise to a cabinet, never enlarge a few plates or buns
// across the full width of a shop. Keep the old pendant lights and
// counter around the new cabinets. The rails sit in front of the goods.
vec3 rsCabinets(vec3 original, float cell, vec2 at, vec2 dims, float depth, vec3 ray,
    float seed, float aa, vec2 backDx, vec2 backDy) {
  vec2 wall = dims * (SR_WIN.zw - SR_WIN.xy);
  vec2 p = at - dims * SR_WIN.xy;
  float width = clamp(wall.x * (.32 + .066 * seed), 1.28, 1.85);
  vec2 sizeM = vec2(width, min(width * .54, wall.y * .58));
  vec2 base = vec2(wall.x * .5 + (seed - .5) * .67, wall.y * (.44 + .11 * fract(seed * 23.)));
  vec2 q = (p - base) / sizeM;
  float bay = floor(q.x + .5);
  vec2 local = q - vec2(bay, 0.);
  vec2 front = p - base - ray.xy * (min(.098, depth * .13) / max(.02, -ray.z));
  float rim = abs(front.y) - sizeM.y * .5;
  float near = 1. - smoothstep(.065, .22, aa);
  if (near <= 0.) return original;
  // The old confectioner's steamers ran the whole height of the wall.
  // Keep the lamps over the new display, then close its base with
  // sliding cupboard doors, a recessed pull and a shadow under the lip.
  if ((cell == 0. || cell == 5.) && rim > -.035 - aa) {
    if (front.y < 0.) {
      float doors = width * .49;
      vec2 door = vec2((fract(front.x / doors) - .5) * doors, rim);
      float edge = rcJoint(front.x, doors, .013, aa);
      float grain = rcNoise(vec2(front.x * 29., p.y * 2.1));
      float stain = srHash(vec2(floor(front.x / doors), seed));
      vec3 wood = vec3(.138,.069,.041) * (.78 + .43 * stain + .29 * (grain - .5));
      vec2 pull = vec2(abs(door.x) - doors * .38, door.y - .167);
      float recess = 1. - smoothstep(.016, .016 + aa, length(vec2(pull.x, max(0., abs(pull.y) - .032))));
      wood *= (1. - .66 * max(edge, recess)) * (.41 + .59 * smoothstep(.029, .16, rim));
      original = mix(original, wood, near);
    } else {
      original *= 1. - .68 * near * (1. - smoothstep(.75, .96, p.y / wall.y));
    }
  }
  if (rim > .074 + aa) return original;
  float chosen = rsTrade(cell, bay);
  vec2 crop = vec2(.915 - .102 * fract(seed * 31.7 + bay * .52), .931);
  if (fract(seed * 45.8 + bay * .31) < .5) crop.x = -crop.x;
  vec2 uv = local * crop + .5;
  vec3 goods = rsStockDisplay(chosen, uv, dims / sizeM * crop, backDx, backDy);
  // Preserve detail in white glaze and dough under a warm display lamp.
  float white = dot(goods, vec3(.2126, .7152, .0722));
  goods /= 1. + .63 * max(0., white - .21);
  // At oblique angles a ray can enter one opening but meet a different
  // bay at the back. The side of the intervening partition hides that seam.
  float reveal = abs(front.x - bay * width) - width * .5;
  float frame = max(rcJoint(front.x + width * .5, width, .044, aa),
    smoothstep(-.024 - aa, -.024, max(reveal, rim)));
  float edge = min((.5 - abs(local.x)) * width, (.5 - abs(local.y)) * sizeM.y);
  float shade = .48 + .52 * smoothstep(.01, .115, edge);
  float spill = .80 + .22 * smoothstep(-.4, .35, local.y);
  vec3 finish = vec3(.13,.064,.037) * (.6 + .36 * seed);
  finish += vec3(.14,.072,.036) * (1. - smoothstep(.003, .003 + aa, abs(rim - .025)));
  vec3 caseColour = mix(goods * shade * spill, finish, frame);
  return mix(original, caseColour, near * (1. - smoothstep(.043, .043 + aa, rim)));
}
`;
