import * as THREE from 'three';
import { artTarget, stageMaterial, type PixelArtFrame, type PixelArtSharedUniforms } from './stages';

/**
 * Round twenty-five (road): the wet night road's middle values. The cutscene paintings cover the whole road with lit
 * wet asphalt (rust, orange, gold and red-violet strokes of middle value between a few brilliant marks); ours was a
 * black mirror with narrow columns. A low-frequency mirror of the lit street, steady because it is a wide average and
 * not a per-cell pick, is laid on the fine wet road as crosswise strokes anchored to the asphalt (they ride with it)
 * in the painters' low tones.
 *
 * Two small passes at a quarter of the art grid each way (209 x 118 at 835 x 470): gather (the mean of each 4 x 4 block
 * of wet road cells' traced mirror, soft-clipped, with the share of road cells) and glow (a wide weighted mean over the
 * rows above, where a light's streak comes from, and a few blocks to each side, eased with last frame's glow). The wet
 * composite samples the glow once per fine wet road cell (bilinear) and reads its last row, which carries the strokes'
 * settings and the road's travel (so the composite needs no new uniform vectors; it is at 220 of 224).
 */
export interface RoadGlowOptions {
  /**
   * Round 25 (road): mid-value strokes of the low-frequency mirror on the fine wet road (0 off: round 25's frame
   * exactly). wetRoadGlowGain scales the mirrored light, wetRoadGlowCap is the exposed level the strokes top out at
   * (the painted ramp's second tone is 0.24), wetRoadGlowDuty the share of strokes lit, wetRoadGlowFloor the level the
   * other strokes keep (a share of the lit level), wetRoadGlowSky the weight of mirrors that never stretch (the sky,
   * canopies), wetRoadGlowHold the share of last frame's glow kept (0 none), wetRoadGlowCells and wetRoadGlowRows a
   * stroke's width across (cells) and length along the road (rows) at rest, wetRoadGlowStretch how many frames of the
   * camera's travel a stroke is at least long (so strokes never strobe at speed).
   */
  wetRoadGlow: number;
  wetRoadGlowGain: number;
  wetRoadGlowCap: number;
  wetRoadGlowDuty: number;
  wetRoadGlowFloor: number;
  wetRoadGlowSky: number;
  wetRoadGlowHold: number;
  wetRoadGlowCells: number;
  wetRoadGlowRows: number;
  wetRoadGlowStretch: number;
}

export const ROAD_GLOW_DEFAULTS: RoadGlowOptions = {
  // On by default (the coordinator's call, 2026-12-05): the clearest full-frame gain of round 25 for a small rise in motion
  // A-B-A on the wet night road (road pixels reversing per frame, 40 m/s drive, off to on in one run: Kanda 1.64 to
  // 1.78%, Yokohama 0.18 to 0.19%, Hakone 0.22 to 0.24%; dry roads unchanged). wetRoadGlow 0 gives the frame without it.
  wetRoadGlow: 1, wetRoadGlowGain: 2, wetRoadGlowCap: 0.2, wetRoadGlowDuty: 0.5, wetRoadGlowFloor: 0.1, wetRoadGlowSky: 0,
  wetRoadGlowHold: 0.5, wetRoadGlowCells: 5, wetRoadGlowRows: 1.5, wetRoadGlowStretch: 6,
};

/** Art cells per glow block, each way. */
export const ROAD_GLOW_SCALE = 4;
/** The road's travel along itself wraps at this many metres (a multiple of every stroke length, so the wrap is seamless). */
export const ROAD_GLOW_PERIOD = 1024;
/** The lateral anchoring's travel wraps at this many metres (createLateralTravel in surfaces.ts): the strokes' columns wrap with it. */
export const ROAD_GLOW_ACROSS_PERIOD = 4096;
/** Low-res rows above (a light's streak runs down from it) and blocks to each side the glow averages. */
export const ROAD_GLOW_REACH = { rows: 24, side: 2 } as const;

/** The glow target's size for an art grid: a quarter each way plus one row of settings. */
export function roadGlowSize(artWidth: number, artHeight: number): { width: number; height: number } {
  return { width: Math.max(2, Math.ceil(artWidth / ROAD_GLOW_SCALE)), height: Math.max(1, Math.ceil(artHeight / ROAD_GLOW_SCALE)) + 1 };
}

/** How much of the glow applies by the night level (0 day .. 1 night): none by day, most of it at dusk. */
export function roadGlowNight(night: number): number {
  return Number.isFinite(night) ? THREE.MathUtils.smoothstep(night, 0.05, 0.4) : 0;
}

/**
 * The road's travel along itself (m, wrapped at ROAD_GLOW_PERIOD), so that dot(p - camera, forward) + travel holds
 * still for a point on the road while the camera drives (forward = (right.z, 0, -right.x), the level right vector the
 * lateral anchoring uses). A cut or teleport keeps the travel. Allocation-free.
 */
export function createRoadTravel() {
  const position = new THREE.Vector3(), last = new THREE.Vector3();
  let known = false, travel = 0;
  return {
    update(camera: THREE.Camera, right: THREE.Vector4): number {
      position.setFromMatrixPosition(camera.matrixWorld);
      if (known) {
        const dx = position.x - last.x, dz = position.z - last.z;
        if (dx * dx + dz * dz < 900) travel = THREE.MathUtils.euclideanModulo(travel + dx * right.z - dz * right.x, ROAD_GLOW_PERIOD);
      }
      last.copy(position);
      known = true;
      return travel;
    },
    reset() { known = false; },
    get travel() { return travel; },
  };
}

const GATHER_FRAGMENT = /* glsl */ `
uniform sampler2D roadGlowTrace;  // the wet trace (art grid): each wet cell's mirrored light; alpha < 0 never stretches
uniform vec3 roadGlowGather;      // x the weight of mirrors that never stretch, y the soft clip (exposed), z exposure
layout(location = 0) out vec4 outGather;
void main() {
  ivec2 block = ivec2(gl_FragCoord.xy), size = ivec2(artSize);
  vec3 sum = vec3(0.);
  float road = 0.;
  for (int j = 0; j < ${ROAD_GLOW_SCALE}; j++) for (int i = 0; i < ${ROAD_GLOW_SCALE}; i++) {
    ivec2 cell = block * ${ROAD_GLOW_SCALE} + ivec2(i, j);
    // Wet ground, not open water: a moat's or pond's mirror (the sky, the far shore) does not light the asphalt beside it.
    if (cell.x >= size.x || cell.y >= size.y || texelFetch(surfaceFields, cell, 0).y <= 0. || artWaterShare(cell) >= .5) continue;
    vec4 trace = texelFetch(roadGlowTrace, cell, 0);
    vec3 light = trace.rgb * (trace.a < 0. ? roadGlowGather.x : 1.);
    // A wide average, not a lamp's peak: a lamp hundreds of times the street's light would carry its own glow far
    // past the shop fronts beside it.
    float l = artLuminance(light) * roadGlowGather.z;
    sum += light * (roadGlowGather.y / (roadGlowGather.y + l));
    road += 1.;
  }
  outGather = vec4(sum, road) * ${(1 / ROAD_GLOW_SCALE ** 2).toFixed(4)};
}`;

const GLOW_FRAGMENT = /* glsl */ `
uniform sampler2D roadGlowGathered;
uniform sampler2D roadGlowPrevious;
uniform vec2 roadGlowParams;  // x gain (0: zeros), y last frame's share (0 none)
uniform vec4 roadGlowStroke;  // the settings row's first texel: whole metres of travel, its fraction, duty, cap
uniform vec4 roadGlowShape;   // the second: stroke width (cells), length (rows), unlit strokes' share, frames of travel
layout(location = 0) out vec4 outGlow;
void main() {
  ivec2 block = ivec2(gl_FragCoord.xy), size = textureSize(roadGlowGathered, 0);
  if (block.y >= size.y) { outGlow = block.x == 0 ? roadGlowStroke : block.x == 1 ? roadGlowShape : vec4(0.); return; }
  if (roadGlowParams.x <= 0.) { outGlow = vec4(0.); return; }
  vec4 sum = vec4(0.);
  float total = 0.;
  for (int j = -1; j <= ${ROAD_GLOW_REACH.rows}; j++) {
    int y = block.y + j;
    if (y < 0) continue;
    if (y >= size.y) break;
    // Mostly the rows above (farther up the road), where the lights whose streaks reach this block stand.
    float wy = j < 0 ? .5 : pow(1. - float(j) / ${ROAD_GLOW_REACH.rows + 1}., 1.5);
    for (int i = -${ROAD_GLOW_REACH.side}; i <= ${ROAD_GLOW_REACH.side}; i++) {
      int x = block.x + i;
      if (x < 0 || x >= size.x) continue;
      float w = wy * (1. - float(abs(i)) / ${ROAD_GLOW_REACH.side + 1}.);
      sum += texelFetch(roadGlowGathered, ivec2(x, y), 0) * w;
      total += w;
    }
  }
  // The mean light of the wet road cells around (sparse road counts for less: a kerb's few cells do not light it).
  vec3 glow = sum.rgb / max(sum.a, .25 * total + 1e-6) * roadGlowParams.x;
  if (roadGlowParams.y > 0.) glow = mix(glow, texelFetch(roadGlowPrevious, block, 0).rgb, roadGlowParams.y);
  outGlow = vec4(glow, 1.);
}`;

/**
 * GLSL for the wet composite (after paintTone): roadGlowStrokes returns the stroke light (linear HDR) for a fine wet road
 * cell, zero where the glow is off or dark. Reads the composite's own uniforms (artCameraWorld, groundAcross,
 * surfaceMotion, surfaceExposure) and the glow texture; declares only the sampler.
 */
export const ROAD_GLOW_COMPOSITE_GLSL = /* glsl */ `
uniform sampler2D roadGlow; // round twenty-five (road): the low-frequency mirror (road-glow.ts); its last row the strokes' settings
/**
 * A lattice index along coord (m) with cells of a power-of-two size (from 1/64 m) near target: each cell of the coarser
 * level splits in two at its own point as the target shrinks, so a stroke changes size once as it nears the camera, not
 * every stroke at once. period (cells of 1/64 m; 0 none): the coordinate wraps there, and the indices with it. least
 * (m): a cell never splits below it (the stroke length the camera's travel needs).
 */
float roadGlowLattice(float coord, float target, int salt, float period, float least, out float size) {
  float level = clamp(log2(target * 64.), 0., 14.), k = floor(level);
  float coarse = exp2(k + 1.) / 64.;
  float parent = floor(coord / coarse);
  if (period > 0.) parent = mod(parent, period / exp2(k + 1.));
  size = artHash01(ivec3(int(mod(parent, 65536.)), int(k), salt)) >= level - k && coarse * .5 >= least ? coarse * .5 : coarse;
  float index = floor(coord / size);
  return period > 0. ? mod(index, period * (1. / 64.) / size) : index;
}
vec3 roadGlowStrokes(ivec2 cell, vec3 world, float depth, float cosine) {
  ivec2 size = textureSize(roadGlow, 0);
  int rows = size.y - 1;
  vec4 stroke = texelFetch(roadGlow, ivec2(0, rows), 0);
  if (stroke.z <= 0.) return vec3(0.);
  vec2 p = (vec2(cell) + .5) * ${(1 / ROAD_GLOW_SCALE).toFixed(4)};
  p.y = min(p.y, float(rows) - .51);
  vec3 glow = textureLod(roadGlow, p / vec2(size), 0.).rgb;
  float light = artLuminance(glow) * surfaceExposure;
  if (light < 1e-4) return vec3(0.);
  vec4 shape = texelFetch(roadGlow, ivec2(1, rows), 0);
  // On the asphalt: along the road from the travel (whole metres and fraction), across from the lateral anchoring.
  vec3 rel = world - artCameraWorld[3].xyz;
  float across = dot(rel, groundAcross.xyz) + groundAcross.w;
  float along = dot(rel, vec3(groundAcross.z, 0., -groundAcross.x)) + stroke.x + stroke.y;
  float cellMetres = max(artCellWorldSize(depth), 1e-4);
  // A stroke is at least a few frames of the camera's travel long (surfaceMotion is per 60 Hz frame), so a stroke and
  // the gap after it each cover several frames: they stream past, never strobe.
  float longSize, wideSize, least = length(surfaceMotion.xz) * shape.w;
  // The target is at least twice the minimum, so both candidate sizes satisfy it and each cell's own split point staggers
  // the change as the speed changes (at exactly the minimum every row took the larger size together).
  float row = roadGlowLattice(along, max(cellMetres / max(cosine, .08) * shape.y, 2. * least), 12701, ${ROAD_GLOW_PERIOD * 64}., least, longSize);
  int longLevel = int(floor(log2(longSize * 64.) + .5));
  float shift = artHash01(ivec3(int(row), longLevel, 12703)) * 64.;
  float column = roadGlowLattice(across + shift, cellMetres * shape.x, 12707, ${ROAD_GLOW_ACROSS_PERIOD * 64}., 0., wideSize);
  ivec3 key = ivec3(int(row), int(column), 12709 + longLevel * 32 + int(floor(log2(wideSize * 64.) + .5)));
  // A dab covers its own stretch of its cell (40-100%): separate marks with asphalt between, not abutting bricks.
  float inside = fract((across + shift) / wideSize);
  if (inside < .3 * artHash01(key + ivec3(0, 0, 3)) || inside > 1. - .3 * artHash01(key + ivec3(0, 0, 4))) return vec3(0.);
  float roll = artHash01(key), tone = artHash01(key + ivec3(0, 0, 1));
  // The mirrored light eased to the cap: a dim street still lays its low tones, a bright one never a streak's.
  float lit = stroke.w * (1. - exp(-light / max(stroke.w, 1e-4)));
  float level = (roll < stroke.z ? mix(.75, 1.2, tone) : shape.z) * lit;
  // The painters' low tones, chosen per stroke so a stroke is one flat colour, not a ramp: rust, red-orange,
  // orange-gold (WET_PAINT_TONES' first three) for lamp-warm light, the light's own hue otherwise. The nearest tone,
  // its edges dithered by each stroke's own hash, so neighbouring strokes in one light mostly share a tone.
  float rungs = level < .07 ? level / .07 : level < .16 ? 1. + (level - .07) / .09 : min(2. + (level - .16) / .14, 3.);
  float entry = rungs + .5 + .6 * (artHash01(key + ivec3(0, 0, 2)) - .5);
  int rung = int(floor(entry));
  if (rung <= 0) return vec3(0.);
  // A dab fades in over the bottom of the first tone's band and slides into the next tone over the top of each band, so
  // a light that wavers a little never switches a dab on and off, or between two tones, from frame to frame; the middle
  // of each band stays one flat tone.
  float fade = rung == 1 ? smoothstep(1., 1.4, entry) : 1.;
  float next = rung < 3 ? smoothstep(.7, 1., entry - float(rung)) : 0.;
  vec3 lab = artLinearToOklab(max(glow, vec3(1e-6)));
  float angle = length(lab.yz) > 1e-5 ? degrees(atan(lab.z, lab.y)) : 0.;
  float warm = smoothstep(38., 56., angle) * (1. - smoothstep(104., 122., angle));
  // Pale light (white shop fronts, window grids) takes the street lamps' gold while they burn at night strength, as the
  // composite's own reflections do (reflectionWarmth): mirrored pale it read as a lavender cobble carpet.
  float pale = 1. - smoothstep(.06, .16, length(lab.yz) / max(lab.x, .05));
  warm = max(warm, pale * reflectionWarmth * fleckSplit.w);
  // A cool hue (a blue sign) keeps its colour but only the lowest tone, and darker: the paintings' road is navy there.
  // Warm to cool over a band of warmth (a hue wavering about one value never switches a dab between tones).
  vec3 hue = glow / max(artLuminance(glow), 1e-6);
  vec3 dab = paintTone(min(rung, 3), hue, warm);
  if (next > 0.) dab = mix(dab, paintTone(rung + 1, hue, warm), next);
  float cool = 1. - smoothstep(.4, .6, warm);
  if (cool > 0.) dab = mix(dab, paintTone(1, hue, warm), cool);
  return dab * (mix(.6, 1., warm) * fade) / max(surfaceExposure, 1e-4);
}
`;

export interface RoadGlow {
  /** The glow texture the wet composite samples (rebound each frame). */
  readonly texture: THREE.IUniform<THREE.Texture>;
  setSize(artWidth: number, artHeight: number): void;
  configure(options: RoadGlowOptions): void;
  /**
   * Draws the two passes before the wet composite (right: the lateral anchoring's level right vector; night 0 day .. 1;
   * active: the composite lays the fine wet road). Switched off, inactive or by day it draws nothing and binds a 1 x 1
   * zero texture (duty 0: the composite returns on its first fetch). A texture, not a clearing draw: the pass's compile
   * frames skip draws, and a lost clear left the last glow on the road.
   */
  render(frame: PixelArtFrame, right: THREE.Vector4, night: number, active: boolean, frameNumber: number): void;
  /**
   * Compile-only frames (the pass's `prepare`): submits both programs whatever the weather and the hour, so they are
   * built with the scene. Every Arcade race starts dry and its rain begins 10-30 s in: compiled on first use, the
   * glow's programs were built mid-race (a stall) the first time the road turned wet at night or dusk. Switched off,
   * nothing. Leaves the glow's state untouched.
   */
  prepare(frame: PixelArtFrame): void;
  resetHistory(): void;
  /** Inspection: on, the road's travel, and the draws issued last frame. */
  readonly state: { on: boolean; travel: number; draws: number };
  dispose(): void;
}

export function createRoadGlow(shared: PixelArtSharedUniforms, deps: { exposure: THREE.IUniform<number>; trace: THREE.IUniform<THREE.Texture> }): RoadGlow {
  const gatherTarget = artTarget(THREE.HalfFloatType, 'SORA pixel-art road glow gather');
  const glowTargets = [artTarget(THREE.HalfFloatType, 'SORA pixel-art road glow A'), artTarget(THREE.HalfFloatType, 'SORA pixel-art road glow B')] as const;
  for (const target of glowTargets) { target.texture.minFilter = THREE.LinearFilter; target.texture.magFilter = THREE.LinearFilter; }
  const zero = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  zero.name = 'SORA pixel-art road glow (off)';
  zero.needsUpdate = true;
  const texture = { value: zero as THREE.Texture };
  const gatherUniforms = { roadGlowTrace: deps.trace, roadGlowGather: { value: new THREE.Vector3(.5, 2, 1) } };
  const glowUniforms = {
    roadGlowGathered: { value: gatherTarget.texture as THREE.Texture }, roadGlowPrevious: { value: glowTargets[1].texture as THREE.Texture },
    roadGlowParams: { value: new THREE.Vector2() }, roadGlowStroke: { value: new THREE.Vector4() }, roadGlowShape: { value: new THREE.Vector4() },
  };
  const gatherMaterial = stageMaterial('SORA pixel-art road glow gather', shared, GATHER_FRAGMENT, gatherUniforms);
  const glowMaterial = stageMaterial('SORA pixel-art road glow', shared, GLOW_FRAGMENT, glowUniforms);
  const travel = createRoadTravel();
  let options: RoadGlowOptions = { ...ROAD_GLOW_DEFAULTS };
  let index = 0, lastDrawn = -2, historyReset = true;
  const state = { on: false, travel: 0, draws: 0 };
  const finite = (value: number, fallback: number, lo: number, hi: number) => Number.isFinite(value) ? THREE.MathUtils.clamp(value, lo, hi) : fallback;
  return {
    texture,
    setSize(artWidth, artHeight) {
      const size = roadGlowSize(artWidth, artHeight);
      gatherTarget.setSize(size.width, size.height - 1);
      for (const target of glowTargets) target.setSize(size.width, size.height);
      historyReset = true;
    },
    configure(o) {
      options = o;
      state.on = o.wetRoadGlow > 0;
    },
    render(frame, right, night, active, frameNumber) {
      state.draws = 0;
      const o = options, d = ROAD_GLOW_DEFAULTS;
      state.travel = travel.update(frame.camera, right);
      const write = glowTargets[index]!, read = glowTargets[1 - index]!;
      const gain = finite(o.wetRoadGlowGain, d.wetRoadGlowGain, 0, 16) * roadGlowNight(night);
      if (!state.on || !active || !(gain > 0)) {
        // Off: the composite reads duty 0 from the zero texture and returns before anything else (round 25's frame).
        texture.value = zero;
        historyReset = true;
        return;
      }
      gatherUniforms.roadGlowGather.value.set(finite(o.wetRoadGlowSky, d.wetRoadGlowSky, 0, 2), 2, deps.exposure.value);
      frame.draw(gatherMaterial, gatherTarget);
      const valid = !historyReset && lastDrawn === frameNumber - 1 && shared.artHasPrevious.value > 0.5;
      glowUniforms.roadGlowParams.value.set(gain, valid ? finite(o.wetRoadGlowHold, d.wetRoadGlowHold, 0, 0.9) : 0);
      const whole = Math.floor(state.travel);
      glowUniforms.roadGlowStroke.value.set(whole, state.travel - whole, finite(o.wetRoadGlowDuty, d.wetRoadGlowDuty, 0.01, 1),
        finite(o.wetRoadGlowCap, d.wetRoadGlowCap, 0.02, 0.6));
      glowUniforms.roadGlowShape.value.set(finite(o.wetRoadGlowCells, d.wetRoadGlowCells, 2, 16), finite(o.wetRoadGlowRows, d.wetRoadGlowRows, 1, 8),
        finite(o.wetRoadGlowFloor, d.wetRoadGlowFloor, 0, 1), finite(o.wetRoadGlowStretch, d.wetRoadGlowStretch, 0, 12));
      glowUniforms.roadGlowPrevious.value = read.texture;
      frame.draw(glowMaterial, write);
      texture.value = write.texture;
      index = 1 - index;
      lastDrawn = frameNumber;
      historyReset = false;
      state.draws = 2;
    },
    prepare(frame) {
      if (!state.on) return;
      frame.draw(gatherMaterial, gatherTarget);
      frame.draw(glowMaterial, glowTargets[index]!);
    },
    resetHistory() { historyReset = true; travel.reset(); },
    state,
    dispose() { gatherMaterial.dispose(); glowMaterial.dispose(); gatherTarget.dispose(); zero.dispose(); for (const target of glowTargets) target.dispose(); },
  };
}
