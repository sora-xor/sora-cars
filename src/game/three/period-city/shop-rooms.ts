import * as THREE from 'three';
import { SHOP_TILE_GRID, SHOP_TILES, type ShopTile } from './shop-tiles';

/**
 * Rooms behind the painted shop fronts (graphics round 25, docs/graphics-r25/city.md).
 *
 * Round 21 hung each shop's painting flat in its opening, a hand's width behind the facade, so from the chase camera,
 * which sees every front at a slant down the street, a shop was a poster: the painting squeezed, nothing behind it.
 * The cutscenes and the repaints look into lit rooms: the far side wall bright with shelves, rows of tubes running back
 * on the ceiling, the counter and the people at the back, and the frame of the front dark against all of it.
 *
 * Here the shop material traces a box room behind the glass for each tile (interior mapping, in the face's own frame,
 * found from screen derivatives, so the city's geometry is unchanged): the painting's window (inside its painted posts,
 * lintel and sill, which stay on the glass) is the back wall `depth` metres in; the side walls are the painting's own
 * edge colours drawn as stocked shelves; the ceiling carries tubes in the painting's top colour; the floor is dark tile.
 * Seen front on, the frame is the painting exactly; at a slant the back wall slides behind the frame and the far wall
 * opens up. Optionally a customer or two stand inside, between the glass and the back wall, their backs to the street
 * (sprites cut from the street-people atlas, `public/assets/r25/city/shop-people-v1.png`).
 *
 * Pure apart from the live uniform: the per-tile room kinds and the GLSL the material splices in (materials.ts).
 */

/** A tile's room: 0 none (a wall, a lattice front, a shutter: it stays flat), 1 a shop, 2 a hall or a shed's bay (deeper). */
export type ShopRoomKind = 0 | 1 | 2;
/** Tiles that paint something closed in their opening, so they keep the flat painting. */
const CLOSED: ReadonlySet<string> = new Set(['shutter', 'shed-doors', 'garage-shutter']);
export function shopRoomKind(tile: ShopTile): ShopRoomKind {
  if (tile.set === 'side' || tile.lattice || CLOSED.has(tile.id)) return 0;
  return tile.set === 'lobby' || tile.set === 'dock' ? 2 : 1;
}
export const SHOP_ROOM_KINDS: readonly ShopRoomKind[] = SHOP_TILES.map(shopRoomKind);

/**
 * The window inside a tile's painted frame (tile coordinates 0-1 from its lower left: x0, y0, x1, y1). Every painting
 * sets its shop between dark posts, a lintel band and a sill or kick plate; those stay on the glass, the rest is the room.
 */
export const SHOP_ROOM_WINDOW = [.035, .09, .965, .9] as const;
/**
 * The least width of a bay's opening against its window's height. A tile is twice as wide as it is tall (shop-tiles.ts); a shop
 * bay shows at least 0.6 of that width at a scale of at least 0.9 (shopTileLayout), so 1.08 tile heights, 1.33 of the window's
 * 0.81 of the height; a hall's tall tile in a narrow bay is squeezed further, to 0.88. The rooms' fit judges the window by
 * it: a cropped bay's far wall stands at its opening's edge, not its tile's.
 */
export const SHOP_ROOM_LEAST_WIDTH = { shop: 1.3, hall: .85 } as const;

/**
 * The rooms, live (PeriodCity.shopRoom): x a shop's depth (m; 0 with y 0: the flat painting of round 22 exactly), y a hall's
 * or shed bay's depth (m), z the people standing inside (0 none, 1 about half the shops), w the side walls' shelving (0 plain).
 */
export const shopRoom = { value: new THREE.Vector4(1.3, 2.4, 1, 1) };
/** By day the room is darker than the sunlit street (live, PeriodCity.shopRoomDay): the share of the daylight painting's light its surfaces keep,
 * falling a little further toward the back wall. Its customers stand in the shop's warm light, not as silhouettes (r5 at .6
 * left Nara's tea shop dead and its customer a flat navy shape). */
export const shopRoomDay = { value: .8 };
/** How much of the window a room's far side wall may take at a slant (live, PeriodCity.shopRoomFit): x a shop's, y a hall's, z the
 * ceiling's or floor's. A slanting view gets a shallower room, so the painting stays the picture down the street (round 25's
 * first rooms hid the office lobbies behind blank side walls). */
export const shopRoomFit = { value: new THREE.Vector3(.4, .3, .45) };

/** The people atlas: `cells` figures of `cell` texels, one row, feet on `baseline` (the street atlas's own cell and scale). */
export const SHOP_PEOPLE = { cells: 12, cell: { width: 96, height: 144 }, baseline: 140, pixelsPerMetre: 68.82 } as const;

const f = (value: number) => (Number.isInteger(value) ? `${value}.` : `${value}`);

/**
 * GLSL for the shop material, declarations (before main). It reads `map`, `vMapUv`, `vViewPosition` and `vColor`.
 */
export const SHOP_ROOM_DECLARATIONS = /* glsl */ `
uniform vec4 cityShopRoom; uniform vec3 cityShopRoomFit; uniform float cityShopRoomDay; uniform sampler2D cityShopPeople; uniform float cityShopPeopleReady;
const float SHOP_ROOM_KIND[${SHOP_ROOM_KINDS.length}] = float[${SHOP_ROOM_KINDS.length}](${SHOP_ROOM_KINDS.map(f).join(', ')});
const vec2 SR_GRID = vec2(${f(SHOP_TILE_GRID.columns)}, ${f(SHOP_TILE_GRID.rows)});
const vec2 SR_CELL = vec2(${f(SHOP_TILE_GRID.width + SHOP_TILE_GRID.pad * 2)}, ${f(SHOP_TILE_GRID.height + SHOP_TILE_GRID.pad * 2)});
const vec2 SR_SIZE = vec2(${f(SHOP_TILE_GRID.width)}, ${f(SHOP_TILE_GRID.height)});
const float SR_PAD = ${f(SHOP_TILE_GRID.pad)};
const vec4 SR_WIN = vec4(${SHOP_ROOM_WINDOW.map(f).join(', ')});
float srHash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
// A tile coordinate (0-1 in tile \`cell\`) to the atlas.
vec2 srAtlas(vec2 cell, vec2 local) { return (cell + (local * SR_SIZE + SR_PAD) / SR_CELL) / SR_GRID; }
// What the ray sees inside the room: face 0 the back wall (the painting at \`back\`), 1 a side wall, 2 the ceiling, 3 the floor;
// \`at\` the hit in the tile's metres (x along, y up, z depth, negative inward), \`dims\` the tile's size in metres.
// \`aa\`: metres a screen pixel spans on that face (no derivatives here: this runs in non-uniform control flow).
// \`backDx\`, \`backDy\`: the back wall's screen gradients, already scaled by the frame's mip bias (the trace's caller).
vec3 srRoomColour(sampler2D tex, float face, vec3 at, vec2 back, vec2 backDx, vec2 backDy, vec2 cell, vec2 dims, float depth,
    float kind, float side, float shelves, float aa) {
  if (face < .5) return textureGrad(tex, back, backDx, backDy).rgb;
  float s = clamp(-at.z / max(depth, .01), 0., 1.), z = -at.z, y = at.y;
  // The room's own light: the painting's window averaged (its lit goods and walls), never its dark frame.
  vec3 room = textureLod(tex, srAtlas(cell, vec2(.5, .55)), 5.).rgb;
  if (face < 1.5) {
    if (kind > 1.5) {
      // A hall's side wall: stone panels in the hall's light, upright joints, over a dark timber dado with a pale rail,
      // a lamp between every other panel.
      vec3 c = room;
      float joint = 1. - smoothstep(.02, .02 + aa, abs(fract(z / 1.25 + .5) - .5) * 1.25);
      float dado = 1. - smoothstep(.95, .95 + aa, y), rail = smoothstep(.95, .95 + aa, y) * (1. - smoothstep(1.03, 1.03 + aa, y));
      c *= mix(1., .62, joint * (1. - dado) * shelves);
      c = mix(c, room * .36, dado * shelves) + room * .35 * rail * shelves;
      vec2 lamp = vec2((fract(z / 2.5) - .5) * 2.5, y - min(1.95, dims.y * .78));
      float bulb = 1. - smoothstep(.07, .07 + aa, length(lamp));
      return mix(c * mix(.72, 1., s), vec3(1., .9, .72), bulb * shelves);
    }
    // A shop's side wall: shelving in bays, each shelf stocked with goods in the painting's own colours.
    float aaz = aa, aay = aa;
    float row = floor(y / .42), band = fract(y / .42), slot = floor(z / .21), inSlot = fract(z / .21);
    float h1 = srHash(vec2(slot + cell.x * 17. + side * 3., row + cell.y * 11.)), h2 = srHash(vec2(row * 3.1 + cell.y, slot * 1.7 + cell.x));
    vec3 goods = textureLod(tex, srAtlas(cell, vec2(.15 + .7 * h1, .3 + .5 * h2)), 2.).rgb * (.85 + .3 * h2);
    float top = .16 + .7 * (.55 + .45 * h2);
    float filled = step(.16, band) * (1. - smoothstep(top, top + aay / .42, band)) * smoothstep(.06, .06 + aaz / .21, inSlot) * (1. - smoothstep(.94 - aaz / .21, .94, inSlot));
    vec3 c = mix(room * .5, goods, filled * step(.25, h1 + .2));
    float lip = 1. - smoothstep(.1, .1 + aay / .42, band), edge = smoothstep(.1, .1 + aay / .42, band) * (1. - smoothstep(.15, .15 + aay / .42, band));
    c = mix(c, room * .32, lip) + room * .45 * edge;
    float upright = 1. - smoothstep(.03, .03 + aaz, abs(fract(z / .9 + .5) - .5) * .9);
    c = mix(c, room * .28, upright);
    return mix(room * mix(.7, 1., s), c * mix(.7, 1.05, s), shelves);
  }
  if (face < 2.5) {
    // The ceiling: the painting's top colour, rows of tubes across it running back into the room (a hall: wider panels).
    vec3 c = (textureLod(tex, srAtlas(cell, vec2(.3, SR_WIN.w - .05)), 2.).rgb + textureLod(tex, srAtlas(cell, vec2(.7, SR_WIN.w - .05)), 2.).rgb) * .38;
    float run = kind > 1.5 ? 1.6 : 1.05, zz = z / run + .35, x = at.x / dims.x;
    float across = kind > 1.5 ? 1. : step(.18, x) * step(x, .82);
    float halfWidth = (kind > 1.5 ? .11 : .055) / run, aaz = aa / run;
    float tube = (1. - smoothstep(halfWidth, halfWidth + aaz, abs(fract(zz) - .5))) * across;
    return mix(c, vec3(1., .94, .82), tube * step(.04, s));
  }
  // The floor: tile in the room's light, brighter toward the lit back of the room.
  vec2 g = abs(fract(vec2(at.x, z) / .5) - .5);
  return room * .5 * mix(1., .78, step(.45, max(g.x, g.y))) * mix(.75, 1.2, s);
}
`;

/**
 * GLSL in main, before the painting is read: works out what the fragment sees and leaves `srInside` (it sees into the room),
 * `srFace`, `srAt`, `srBackUv` and its gradients, `srCellId`, `srDims`, `srDepthM`, `srKind`, `srSide`, and the person in
 * front of it (`srPerson`: rgb and coverage). All derivatives are taken in uniform control flow.
 */
export const SHOP_ROOM_TRACE = /* glsl */ `
  vec2 srCellId = floor(vMapUv * SR_GRID);
  vec2 srLocal = (fract(vMapUv * SR_GRID) * SR_CELL - SR_PAD) / SR_SIZE;
  vec2 srScale = SR_GRID * SR_CELL / SR_SIZE;
  vec2 srLx = dFdx(vMapUv) * srScale, srLy = dFdy(vMapUv) * srScale;
  vec3 srP = -vViewPosition, srPx = dFdx(srP), srPy = dFdy(srP);
  // Metres a screen pixel spans on the glass, for the people's mip level.
  float srMpp = max(length(srPx), length(srPy));
  int srTile = clamp(int((SR_GRID.y - 1. - srCellId.y) * SR_GRID.x + srCellId.x), 0, ${SHOP_ROOM_KINDS.length - 1});
  float srKind = SHOP_ROOM_KIND[srTile];
  // A painted side wall (the vertex colour's red from 2) is a wall: it keeps its painting.
  float srDepthM = vColor.r > 1.5 ? 0. : srKind > 1.5 ? cityShopRoom.y : srKind > .5 ? cityShopRoom.x : 0.;
  // The face's own frame: metres per tile along (T) and up (B), from the screen derivatives of position and tile coordinates.
  float srDet = srLx.x * srLy.y - srLx.y * srLy.x;
  float srSafe = abs(srDet) > 1e-14 ? srDet : 1.;
  vec3 srT = (srPx * srLy.y - srPy * srLx.y) / srSafe, srB = (srPy * srLx.x - srPx * srLy.x) / srSafe;
  vec2 srDims = max(vec2(length(srT), length(srB)), vec2(1e-4));
  vec3 srTn = srT / srDims.x, srBn = srB / srDims.y, srN = cross(srTn, srBn);
  srN *= dot(srN, srP) > 0. ? -1. : 1.;
  vec3 srR = normalize(srP);
  vec3 srD = vec3(dot(srR, srTn), dot(srR, srBn), dot(srR, srN));
  float srIn = max(-srD.z, .02);
  vec3 srPos = vec3(srLocal * srDims, 0.);
  // Down the street the chase camera sees a front at a slant, and a deep room's far side wall would fill the window and
  // hide the painting: the room is no deeper than lets that wall (or the ceiling or floor) take cityShopRoomFit's share of
  // the window (x a shop's, y a hall's; z up and down), judged from the window's middle so the room stays a box.
  vec2 srWinM = (SR_WIN.zw - SR_WIN.xy) * srDims, srMid = (SR_WIN.xy + SR_WIN.zw) * .5 * srDims;
  // A bay often shows only part of its tile's width (shop-tiles.ts crops to 0.6 at a scale down to 0.9: 1.08 of the
  // tile's height; a hall's, less), and its far wall stands at its opening's edge: judge the window by that least width.
  srWinM.x = min(srWinM.x, srWinM.y * (srKind > 1.5 ? ${f(SHOP_ROOM_LEAST_WIDTH.hall)} : ${f(SHOP_ROOM_LEAST_WIDTH.shop)}));
  vec3 srRc = normalize(srP + srTn * (srMid.x - srPos.x) + srBn * (srMid.y - srPos.y));
  vec2 srSlant = abs(vec2(dot(srRc, srTn), dot(srRc, srBn))) / max(-dot(srRc, srN), .02);
  srDepthM = min(srDepthM, min((srKind > 1.5 ? cityShopRoomFit.y : cityShopRoomFit.x) * srWinM.x / max(srSlant.x, 1e-4),
    cityShopRoomFit.z * srWinM.y / max(srSlant.y, 1e-4)));
  // The back wall's hit for every fragment, so its gradients (the mip) are smooth across the room's faces.
  vec2 srBackLocal = (srPos.xy + srD.xy * (srDepthM / srIn)) / srDims;
  vec2 srBackUv = srAtlas(srCellId, clamp(srBackLocal, SR_WIN.xy, SR_WIN.zw));
  // Its screen gradients from first derivatives only (GFX-CITY-2, merged-round review: a screen derivative of srBackUv,
  // itself built from screen derivatives, is a second derivative, undefined in GLSL ES): the glass's own, srLx and srLy,
  // plus the parallax's change as the ray turns across the pixel, the face's frame and the room's depth held as they are
  // for the whole face.
  float srLen = max(length(srP), .01), srInGrows = -srD.z > .02 ? 1. : 0.;
  vec3 srRx = (srPx - srR * dot(srR, srPx)) / srLen, srRy = (srPy - srR * dot(srR, srPy)) / srLen;
  vec3 srDx = vec3(dot(srRx, srTn), dot(srRx, srBn), dot(srRx, srN)), srDy = vec3(dot(srRy, srTn), dot(srRy, srBn), dot(srRy, srN));
  vec2 srBackDx = (srLx + srDepthM * (srDx.xy * srIn + srD.xy * srDx.z * srInGrows) / (srIn * srIn) / srDims) / srScale;
  vec2 srBackDy = (srLy + srDepthM * (srDy.xy * srIn + srD.xy * srDy.z * srInGrows) / (srIn * srIn) / srDims) / srScale;
  bool srInside = srDepthM > 0. && abs(srDet) > 1e-14 && srD.z < -.02
    && all(greaterThan(srLocal, SR_WIN.xy)) && all(lessThan(srLocal, SR_WIN.zw));
  float srFace = 0., srSide = 0., srAa = .01;
  // The angle a screen pixel spans, from its footprint on the glass.
  float srL0 = max(length(srP), .01), srPixel = srMpp * srIn / srL0;
  vec3 srAt = vec3(0.);
  vec4 srPerson = vec4(0.);
  if (srInside) {
    vec2 lo = SR_WIN.xy * srDims, hi = SR_WIN.zw * srDims;
    float tz = srDepthM / srIn;
    float tx = srD.x > 1e-5 ? (hi.x - srPos.x) / srD.x : srD.x < -1e-5 ? (lo.x - srPos.x) / srD.x : 1e9;
    float ty = srD.y > 1e-5 ? (hi.y - srPos.y) / srD.y : srD.y < -1e-5 ? (lo.y - srPos.y) / srD.y : 1e9;
    float t = min(tz, min(tx, ty));
    srAt = srPos + srD * t;
    srFace = t == tz ? 0. : t == tx ? 1. : srD.y > 0. ? 2. : 3.;
    srSide = srD.x > 0. ? 1. : -1.;
    srAa = (srL0 + t) * srPixel / max(srFace < .5 ? srIn : srFace < 1.5 ? abs(srD.x) : abs(srD.y), .05);
    // A customer or two inside, their backs to the street, on a card part-way in (cityShopRoom.z; about half the shops).
    if (cityShopRoom.z > 0. && cityShopPeopleReady > .5 && srKind < 1.5) {
      float seed = srHash(srCellId * 1.7 + vec2(floor(vColor.r * 4099.), floor(vColor.g * 523.)));
      for (int k = 0; k < 2; k++) {
        float fk = float(k), pick = fract(seed * (7.31 + fk * 3.17));
        if (pick > .55 * cityShopRoom.z) continue;
        float cardZ = srDepthM * (.38 + .22 * fract(seed * 13.7 + fk * .5));
        float tc = cardZ / srIn;
        if (tc >= t) continue;
        vec3 q = srPos + srD * tc;
        float cx = mix(lo.x + .55, hi.x - .55, fract(seed * 31.3 + fk * .618));
        vec2 cellM = vec2(${f(SHOP_PEOPLE.cell.width)}, ${f(SHOP_PEOPLE.cell.height)}) / ${f(SHOP_PEOPLE.pixelsPerMetre)};
        float feet = lo.y - (${f(SHOP_PEOPLE.cell.height - SHOP_PEOPLE.baseline)} / ${f(SHOP_PEOPLE.pixelsPerMetre)});
        vec2 inCell = vec2((q.x - cx) / cellM.x + .5, (q.y - feet) / cellM.y);
        if (any(lessThan(inCell, vec2(0.))) || any(greaterThan(inCell, vec2(1.)))) continue;
        float figure = floor(fract(seed * 57.1 + fk * .37) * ${f(SHOP_PEOPLE.cells)});
        // The card lies tc further than the glass along the ray: a pixel spans that much more of it.
        float lod = log2(max(srMpp * (length(srP) + tc) / max(length(srP), .01) * ${f(SHOP_PEOPLE.pixelsPerMetre)}, 1.));
        vec4 texel = textureLod(cityShopPeople, vec2((figure + inCell.x) / ${f(SHOP_PEOPLE.cells)}, inCell.y), lod);
        if (texel.a > .4) { srPerson = vec4(texel.rgb / max(texel.a, .4), 1.); t = tc; }
      }
    }
  }
`;
