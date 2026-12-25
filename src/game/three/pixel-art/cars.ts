import * as THREE from 'three';
import { CLUB_ITEMS } from '../../catalog';
import { LIVERIES } from '../../rules';
import { EMBLEM_MARK } from '../sora-emblem';
export { EMBLEM_MARK, emblemMarkAt } from '../sora-emblem';
import { PLATE_SERIALS } from '../car-plates';
import { CAR_DETAIL, originalIndexCount } from '../detail-levels';
import { EMBLEM_COVER_SIZE, EMBLEM_COVER_WORDS } from './emblem-mask.generated';
import type { PixelArtGrid } from './grid';
import { GLINTS_GLSL, LINE_COLOURS, LINEWORK_COMMON, nearestPaletteIndex } from './linework';
import { oklabFromHex, type PixelPalette } from './palette';
import {
  artTarget, stageMaterial,
  type PixelArtFrame, type PixelArtSharedUniforms, type PixelArtStage,
} from './stages';
import { MAX_MOVERS, type LampHeads, type MoverSlots } from './surfaces';

/**
 * Car definition stages of the pixel-art renderer (docs/pixel-art-renderer.md,
 * "Implementation notes: car definition"). The cutscene AE86s are drawn with a
 * crisp 1-cell tinted outline around the whole silhouette and along window
 * frames, bumpers, lamp blocks and panel gaps, flat 3-5 band paint with a few
 * horizontal reflection streaks and single-cell glints, dark glass, flat
 * two-tone lamp blocks and a pale plate with a dark border.
 *
 *   carMask  - (after normals) which car covers each art cell: the owning
 *              depth layer's world position tested against each mover's
 *              oriented box (slightly inflated), then glass cells that look
 *              through the car (glazing writes no depth) are filled when the
 *              view ray crosses that car's box and the car's own cells enclose
 *              them on all four sides. Shared as `cars` (artCarId, artCarKind);
 *              the band offset uses it for sparse streaks on paint;
 *   carPaint - (after grade) car paint in graded OKLab: an edge-preserving
 *              smoothing inside each material, soft specular lobes flattened to
 *              the lit band with their peak kept as a glint candidate, and red
 *              paint held on the crimson ramp under amber lamps;
 *   carLines - (after lines) silhouettes from the mask (a dark tinted line on
 *              the car side, lit top edges a beaded rim), interior lines from
 *              colour structure on the darker side, lamp blocks and plates,
 *              and the glints marked by carPaint.
 */
export interface CarOptions {
  /** 1 runs the car stages, 0 leaves cars to the generic stages (A/B). */
  carMask: number;
  carPaint: number;
  carLines: number;
  /** Box inflation: at least this many metres, and this fraction of a cell's footprint. */
  carPadMetres: number;
  carPadCells: number;
  /** Largest glass opening searched for enclosing body cells, in cells at a 315-cell short side. */
  carGlassReach: number;
  /** 1: paint takes sparse streaks instead of the band field (and glass none); 0 keeps the band field. */
  carBand: number;
  /** Band offset on paint: streak amplitude (bands) and the |field| where a streak starts / is full. */
  carStreakAmount: number;
  carStreakStart: number;
  carStreakFull: number;
  /** Edge-preserving paint smoothing: OKLab L and ab differences that still count as the same material. */
  carSmoothL: number;
  carSmoothAB: number;
  /** Highlight knee (OKLab L) of paint: soft specular lobes above it keep carLobeKeep of their rise (1 off). */
  carLobeKnee: number;
  carLobeKeep: number;
  /** Rise (OKLab L) of a lobe peak that becomes a glint cell. */
  carGlintRise: number;
  /** Red paint: weight of the crimson ramp mapping (0 off). */
  carCrimson: number;
  /** Dark glass (cabin cells darker than carGlassMax): L = floor + keep x L, chroma at least carGlassChroma, hue toward indigo. */
  carGlassFloor: number;
  carGlassKeep: number;
  carGlassChroma: number;
  carGlassMax: number;
  /** Interior colour lines: OKLab L step where a line starts / is certain, and the ab step that also counts. */
  carEdgeStart: number;
  carEdgeFull: number;
  carEdgeAB: number;
  /** Fill lightness below which an interior line is not drawn (already dark). */
  carEdgeMinFill: number;
  /** View depths (m) over which outlines turn hazy and interior lines fade. */
  carHazeStart: number;
  carHazeEnd: number;
  /** Fraction of lit top-edge cells that take a rim (1: a continuous line; below 1 beads on a car-local 3-cell lattice). */
  carRimKeep: number;
  /** Fraction of lit panel edges under a darker panel (boot lid, bumper) that take a bright line (1: continuous). */
  carEdgeBeadKeep: number;
  /** Smooth paint lightness (OKLab L) a panel edge needs to take its bright line (refine round 2: only lit edges). */
  carEdgeLit: number;
  /** Fill lightness above which a top edge can take a rim. */
  carRimMinFill: number;
  /**
   * Distant cars (refine round 1): beyond carFarStart .. carFarFull metres a
   * car's paint is drawn in its livery's palette ramp (setMoverColour), at
   * least carFarContrast OKLab L off the road around it, flat (no streaks,
   * interior lines, glints or beads), with its dark outline and a guaranteed
   * lamp-red taillight pair, so the pack stays readable at race speed.
   */
  carFarStart: number;
  carFarFull: number;
  carFarContrast: number;
  /** 1 draws the analytic taillight pair (the TailightFrame box's halves projected into cells) on distant cars. */
  carTaillights: number;
  /** Glints and panel-edge beads on car paint only nearer than this (m): farther they are sub-cell sparkle. */
  carMarksFar: number;
  /** Lit paint keeps its livery's hue within this many degrees (0 off): a teal car never turns olive under amber lamps. */
  carHueLock: number;
  /**
   * Refine round 3, rival-car flicker. carPlateHold 1: each car's rear plate
   * is the rectangle of its LicensePlate box projected into cells, its edges
   * held on whole cells (moved only when the projection leaves them by 0.75
   * cell), and its tone one step of the plate ramp chosen once per car with
   * hysteresis (carPlateStepHold OKLab L), instead of per cell from the
   * feature mask (plates stepped cream, pink and red at sub-cell motion).
   */
  carPlateHold: number;
  carPlateStepHold: number;
  /**
   * 1: lamp blocks take fixed palette tones per lens family (red, amber, the
   * pale reverse lens: shade, lit, lamp on), the lit tone on the upper half of
   * the taillight frame in the car's own frame, instead of the lens section's
   * mean colour split at its mean lightness (which flipped cell by cell).
   */
  carLampFlat: number;
  /**
   * 1: interior lines and lit panel edges are judged on the painted (and,
   * with temporalAccumulate, reprojected and accumulated) paint instead of the
   * raw grade, so they follow the steadied paint rather than the render's
   * sub-cell shimmer.
   */
  carEdgeSteady: number;
  /**
   * Round 21 (car parts; each 0 reproduces the frame before it exactly).
   * carLampRelief (0-1): a rear red lens is drawn as a lamp, not a red block: a warm bulb centre in each red section
   * with a connected bright-red shoulder over a darker lower housing, in the lens's own frame (the car-local anchor
   * against the rear lens's measured box), the shoulder wider under braking; amber and reverse inserts keep theirs.
   */
  carLampRelief: number;
  /** Reach scale (art cells) of the lit rear lamps' red bloom on the cells around them, the road beside the car included; 0 off. */
  carLampHalo: number;
  /**
   * Rear glass (0-1): the cabin keeps more of its own contrast (carPaint), the lower pane lifts toward the sky, the
   * street's lamps are mirrored in the glass as warm catches (each lamp head's true mirror direction), rain leaves
   * short runs that brighten near a catch, and the rear wiper is drawn. All in the glass's own plane, measured from
   * the model's rear-facing 'Windows' triangles.
   */
  carRearGlassDetail: number;
  /**
   * 1: the roof's SORA emblem is drawn on the art grid from the master artwork's own geometry (EMBLEM_MARK, checked
   * against branding/sora-emblem-source.png in tests): where a bar or the gap between the bars is thinner than a
   * cell it is drawn exactly one cell thick, so the emblem stays the emblem instead of a smear. 2 (round 22, for
   * comparison): no whole-cell strokes; every emblem is area-sampled in three flat tones, as the far ones are.
   */
  carEmblemCrisp: number;
  /**
   * 1: where the chase camera's grazing view leaves the roof emblem's disc fewer rows than its strokes need
   * (EMBLEM_ROWS), the roundel is drawn up to EMBLEM_TALLEST times taller on the grid, about its own centre; 0 draws
   * it exactly as it projects.
   */
  carEmblemTall: number;
  /**
   * Round 22: 1 gives the cars beyond the near ones their parts at their own scale: a bulb in a lens down to 2.5 x 1.2
   * cells, a white plate with strokes for its serial where the full lettering does not fit, the rear glass's panes and
   * catches at any distance, and the roof roundel area-sampled in three flat tones where its strokes are thinner than
   * a cell (down to EMBLEM_FAR_LIMIT). 0: round 21's near-only parts. 0.5 (for comparison): the parts with the
   * roundel's first sampler, 3 x 4 point samples of the fitted outline, in place of the master artwork's coverage.
   */
  carFarParts: number;
  /**
   * Round 22: 1 makes the brake lamp read as one. The pale reverse insert stays reflective while the red lamps burn
   * (the model lights its whole lens texture, so under braking, and wherever the exposure makes the lens an emitter,
   * the insert drew its 'lamp on' white: a reversing lamp lit by the brake pedal), and the bulb's cream centre is kept
   * for braking (round 21 drew it on every night lamp, so a braking car was hard to tell at race size; Codex's
   * round-22 review). 0.5 keeps only the reflective insert (the cream centre on every night lamp, as round 21 and the
   * Kanda repaint have it; the default since the round-22 merge, chosen against that repaint); 0: as round 21.
   */
  carBrakeLamps: number;
  /**
   * Round 22 (Codex's review: the red car's hatch read as one flat scarlet slab where the repaint has a bright upper
   * lip over a deeper rear face): OKLab L taken off paint on upright panels (the rear face, the doors), eased in
   * between surface normals 0.6 and 0.3 up, so decks and roofs stand a step lighter than the faces under them. 0 off.
   */
  carPanelShade: number;
  /**
   * Round 22 (Codex's review: a white car seen through a rival's rear glass merged with the pane as a cream patch):
   * how far the scene seen through a car's glazing is taken toward glass (darker, a little toward the cabin's navy),
   * 0-1. Lamps seen through it keep their light. 0 off.
   */
  carGlassTint: number;
  /**
   * Round 22 review: 1 records a nearer car's glazing over another car's cells (the mask's alpha: the car in front).
   * A car seen through a rival's rear window owns its cells by its own opaque depth, so the mask gave them no glass
   * and carGlassTint never reached the white rival it was meant to darken. With it, those cells take the tint, the
   * car behind draws no lines, lamp tones or plate over it, the pane in front draws its own detail there, and the
   * pane's outline no longer runs round the car seen through it. A broad highlight inside the rear pane (a pale car
   * mirrored in the glazing, a sunlit seat, the low sun's glare seven cells wide or more) is drawn as glass too, most
   * of the way to the pane's tone, instead of a paper-white wedge that joined the pane to the car beside it; a lamp
   * seen through the glass (a few cells) keeps its light. 0: as before (the mask's alpha stays 1).
   */
  carGlassOver: number;
  /**
   * Round 22 (Codex's review: the lettered plates looked self-lit against the bumpers): 1 lets a plate in shade fall
   * to 0.74 by day, dusk and sunrise; at night its own lamp keeps round 21's 0.86 floor. 0: 0.86 always.
   */
  carPlateShade: number;
  /**
   * 1: a near car's rear plate carries drawn lettering (a class line and a four-digit serial per car) on its held
   * rectangle. Round 27: 2 also letters a plate too small for the full lettering but 20 x 11 cells or more with the serial
   * alone in 3 x 5 figures under the class line's weight (plateCompact; the real picture's chunkier car cells).
   */
  carPlateSerial: number;
  /**
   * Round 27: 1 measures a car's plate box from its rear plate alone (the rear-most 'LicensePlate' mesh). The procedural
   * fleet carries a front and a rear plate as two meshes at different heights, and their union ran the length of the car
   * from the front bumper's height to the rear plate's top: the plate's darker share and its frame covered the rear
   * bumper and the plate's lettering never fitted. 0: the union, as before.
   */
  carRearPlate: number;
  /**
   * Round 25 (cars): 1 draws each tail lamp's wet-road reflection as wide as its lens, with a hot core, broken into
   * ripple patches, lit by the brake and faded as the rear lens turns from the camera, aimed from this frame's camera
   * (tail-streaks.ts TAIL_REFLECT). 0: round 24's streaks (wetFineWidth cells wide) exactly.
   */
  carTailReflect: number;
  /** Round 25: satin alloy rims that read silver against the tyres (1); 0 the stock metal finish (round 24's car). */
  carWheelFinish: number;
  /** Round 25: driving effects as pixel art (hard-cut smoke in stepped tones, tapered sparks, a rooted flame); 0 as before. */
  carFxPaint: number;
  /**
   * Round 25: with carFxPaint, spray behind the rear tyres on a wet road at speed (1). Off by default: in motion the
   * puffs read as separate grey discs strobing behind the cars, not a fan of mist (output/dec05/cars/notes.md).
   */
  carFxSpray: number;
}

export const CAR_DEFAULTS: CarOptions = {
  carMask: 1, carPaint: 1, carLines: 1,
  carPadMetres: 0.05, carPadCells: 0.6, carGlassReach: 40,
  carBand: 1, carStreakAmount: 1, carStreakStart: 0.38, carStreakFull: 0.46,
  carSmoothL: 0.06, carSmoothAB: 0.035,
  // Refine round 4: glossier paint that keeps the street's warm light in its highlights, as the cutscenes paint a
  // red car at night (orange-gold reflections along the flank and boot lid); the crimson ramp, which held lit red on
  // the palette's crimson, now only leans on it.
  carLobeKnee: 0.84, carLobeKeep: 0.65, carGlintRise: 0.09,
  carCrimson: 0.15,
  carGlassFloor: 0.1, carGlassKeep: 0.6, carGlassChroma: 0.04, carGlassMax: 0.32,
  carEdgeStart: 0.1, carEdgeFull: 0.16, carEdgeAB: 0.07, carEdgeMinFill: 0.14,
  carHazeStart: 70, carHazeEnd: 200,
  carRimKeep: 1, carEdgeBeadKeep: 1, carEdgeLit: 0.5, carRimMinFill: 0.22,
  carFarStart: 28, carFarFull: 42, carFarContrast: 0.1, carTaillights: 1, carMarksFar: 22, carHueLock: 25,
  // Refine round 3.
  carPlateHold: 1, carPlateStepHold: 0.03, carLampFlat: 1, carEdgeSteady: 1,
  // Round 21.
  carLampRelief: 1, carLampHalo: 1, carRearGlassDetail: 0.7, carEmblemCrisp: 1, carEmblemTall: 1, carPlateSerial: 1, carRearPlate: 0,
  // Round 22.
  carFarParts: 1, carBrakeLamps: 0.5, carPanelShade: 0.05, carGlassTint: 0.8, carPlateShade: 1, carGlassOver: 1,
  // Round 25.
  carTailReflect: 1, carWheelFinish: 1, carFxPaint: 1, carFxSpray: 0,
};

/**
 * The palette's livery ramp (palette.generated.json 'livery/<name>') for a
 * livery colour: the race liveries (rules.ts) and club skins (catalog.ts) by
 * their exact colour, else the ramp whose middle steps are nearest in OKLab.
 */
export function liveryRampFor(palette: PixelPalette, hex: string): readonly number[] | null {
  const key = hex.toLowerCase();
  const named = LIVERIES.find(livery => livery.color.toLowerCase() === key)?.name
    ?? CLUB_ITEMS.find(item => item.kind === 'skin' && item.color.toLowerCase() === key)?.sku;
  const ramps = palette.ramps.filter(ramp => ramp.kind === 'livery');
  const exact = named ? ramps.find(ramp => ramp.name === `livery/${named}`) : undefined;
  if (exact) return exact.indices;
  if (!/^#[0-9a-f]{6}$/.test(key) || ramps.length === 0) return null;
  const [L, a, b] = oklabFromHex(key);
  let best: readonly number[] | null = null, bestDistance = Infinity;
  for (const ramp of ramps) {
    for (const index of ramp.indices.slice(2, 5)) {
      const d = Math.hypot((palette.oklab[index * 4]! - L) * 0.5, palette.oklab[index * 4 + 1]! - a, palette.oklab[index * 4 + 2]! - b);
      if (d < bestDistance) { bestDistance = d; best = ramp.indices; }
    }
  }
  return best;
}
/** Steps of each car's livery ramp passed to the shaders (padded with the last step). */
export const CAR_RAMP_STEPS = 6;

const STAGES = { mask: 'carMask', band: 'carBand', paint: 'carPaint', lines: 'carLines' } as const;

/** ?pixelCars=off disables the car stages; ?pixelCars=mask,band,paint,lines keeps only those. */
export function carOptionsFromQuery(search: string): Partial<CarOptions> {
  const value = new URLSearchParams(search).get('pixelCars');
  if (value === null) return {};
  const enabled = new Set(value.split(',').map(name => name.trim()));
  return Object.fromEntries(Object.entries(STAGES).map(([name, key]) => [key, enabled.has(name) ? 1 : 0]));
}

/** Measured cutscene car colours (style spec: cars; red ramp from sunrise-wide). */
export const CAR_COLOURS = {
  glintCream: '#fdf5d5', glintGold: '#fee59a', glintPeach: '#ef915c',
  /** Warm pale greys of the palette for the plate, dark to light. */
  plateRamp: ['#7a5d62', '#926d61', '#a2817f', '#bd9a85', '#d1ae91'],
  /** The cutscenes' lamp red, for distant cars' analytic taillights. */
  lampRed: '#d13d32',
  /**
   * Refine round 3: flat lamp-block tones per lens family, [shade, lit, lamp
   * on] (the cutscene crimson ramp for red lenses; amber and the pale reverse
   * lens from the lamp ramps).
   */
  lampTones: {
    red: ['#95211e', '#d13d32', '#e24a3a'],
    amber: ['#b65d2e', '#fab15a', '#fdd176'],
    pale: ['#bd9a85', '#e7d3bb', '#fbf5d2'],
  },
  /**
   * Refine round 4 (the user's concept): the same tones drawn as their own colours rather than palette entries, the
   * red lenses glowing a clean signal red with a pink-white hot core, as the concept's tail lights do (the palette's
   * crimson ramp read as dark red blocks; red-orange read as salmon beside the concept). The palette entries above
   * still give the cells' index.
   */
  lampGlow: {
    red: ['#a9141b', '#ec2427', '#ff7a6c'],
    amber: ['#d0702c', '#ffb85a', '#ffe08a'],
    pale: ['#c9a68c', '#efdcc2', '#fff6dc'],
  },
} as const;

/**
 * Round 22 review: the share of the master artwork that is white over a rectangle of the master circle's square
 * (centre and half size; y down): the box integral of the coverage table scripts/build-emblem-mask.mjs builds from
 * branding/sora-emblem-source.png (the mark, and the white round the circle; beyond the square it is white). A far
 * car's roundel cell is this share of the artwork itself. The shader's emblemCover is the same sum.
 */
export function emblemCoverOver(cx: number, cy: number, hx: number, hy: number): number {
  const n = EMBLEM_COVER_SIZE, x0 = (cx - hx) * n, x1 = (cx + hx) * n, y0 = (cy - hy) * n, y1 = (cy + hy) * n;
  let sum = 0;
  for (let j = Math.floor(y0); j <= Math.floor(y1); j++) {
    const wy = Math.min(y1, j + 1) - Math.max(y0, j);
    for (let i = Math.floor(x0); i <= Math.floor(x1); i++) {
      const cover = i < 0 || j < 0 || i >= n || j >= n ? 1 : ((EMBLEM_COVER_WORDS[j * (n / 4) + (i >> 2)]! >>> (8 * (i & 3))) & 255) / 255;
      sum += cover * wy * (Math.min(x1, i + 1) - Math.max(x0, i));
    }
  }
  return sum / Math.max((x1 - x0) * (y1 - y0), 1e-9);
}
/** Round 21: the four-digit serials drawn on the rear plates, by mover slot (car-plates.ts; the cars' plate textures read the same). */
export { PLATE_SERIALS };
/**
 * Round 22: a plate too small for its lettering, cell (x, y from the bottom) of a held rectangle w x h cells (the
 * shader's plateCompact, kept in step by tests). 0: the full lettering fits (not such a plate); 1: its dark frame (from
 * 11 x 6 cells); 2: its white face; 3: a stroke. From 9 x 3 cells of face: four upright strokes in two pairs with the
 * serial's dash between them, each varied by its digit, and from 5 rows a class line of dots above; from 5 x 2: two
 * short dashes.
 */
export function plateCompactAt(w: number, h: number, x: number, y: number, serial = 1111, small = false): 0 | 1 | 2 | 3 {
  if (Math.min(Math.trunc((w - 2) / 23), Math.trunc((h - 2) / 9)) >= 1) return 0;
  const frame = w >= 11 && h >= 6 ? 1 : 0;
  if (frame === 1 && (x === 0 || x === w - 1 || y === 0 || y === h - 1)) return 1;
  const faceW = w - 2 * frame, faceH = h - 2 * frame, fx = x - frame, fy = y - frame;
  if (small && faceW >= 18 && faceH >= 9) {
    // Round 27 (carPlateSerial 2): the serial alone in 3 x 5 figures under the class line's weight (18 x 9 units).
    const ux = fx - Math.trunc((faceW - 18) / 2), uy = faceH - 1 - Math.trunc((faceH - 9) / 2) - fy;
    if (ux < 0 || ux >= 18 || uy < 0 || uy >= 9) return 2;
    const glyph = (bits: number, gx: number, gy: number, rows: number) =>
      gx >= 0 && gx < 3 && gy >= 0 && gy < rows && ((bits >> (rows * 3 - 1 - (gy * 3 + gx))) & 1) === 1;
    if (uy < 3) return glyph(495, ux - 1, uy, 3) || glyph(189, ux - 5, uy, 3) || glyph(430, ux - 10, uy, 3) || glyph(435, ux - 14, uy, 3) ? 3 : 2;
    const row = uy - 4, digit = (d: number) => PLATE_DIGITS[d % 10]!;
    return glyph(digit(Math.trunc(serial / 1000)), ux, row, 5) || glyph(digit(Math.trunc(serial / 100)), ux - 4, row, 5)
      || (row === 2 && ux >= 8 && ux <= 9) || glyph(digit(Math.trunc(serial / 10)), ux - 11, row, 5) || glyph(digit(serial), ux - 15, row, 5) ? 3 : 2;
  }
  if (faceW >= 9 && faceH >= 3) {
    const at = fx - Math.trunc((faceW - 9) / 2);
    const classRow = faceH >= 6 ? faceH - 2 : faceH - 1;
    const low = faceH >= 6 ? 1 : 0, high = faceH >= 5 ? classRow - 2 : faceH - 1;
    // Each digit is a stroke and the cell beside it (the pairs mirror about the dash): the stroke loses its bottom or
    // top row and the cell beside it sits low, high or stays empty by the digit, so no two cars' plates read alike.
    const digit = Math.trunc(at <= 1 ? serial / 1000 : at <= 3 ? serial / 100 : at <= 6 ? serial / 10 : serial) % 10;
    const row = fy - low, rows = high - low + 1, beside = at === 1 || at === 3 || at === 5 || at === 7;
    if (at >= 0 && at <= 8 && at !== 4 && row >= 0 && row < rows) {
      if (beside ? (digit >= 5 ? row === rows - 1 : digit >= 2 ? row === 0 : false)
        : !((digit % 3 === 1 && row === 0) || (digit % 3 === 2 && row === rows - 1))) return 3;
    }
    if (at === 4 && fy === Math.trunc((low + high) / 2)) return 3;
    if (faceH >= 5 && fy === classRow && (at === 1 || at === 3 || at === 5 || at === 7)) return 3;
    return 2;
  }
  if (faceW >= 5 && faceH >= 2) {
    const at = fx - Math.trunc((faceW - 5) / 2);
    return fy === Math.trunc(faceH / 2) && (at === 0 || at === 1 || at === 3 || at === 4) ? 3 : 2;
  }
  return 2;
}
/** 3 x 5 digits for the plate, rows from the top, three bits a row. */
export const PLATE_DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
  '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'].map(bits => parseInt(bits, 2));
/** Round 21: the largest half cell (master-circle units) at which the roof emblem is still drawn: about four rows of disc. */
export const EMBLEM_HINT_LIMIT = 0.125;
/** Round 22: the largest half cell at which a far car's roundel is still drawn, area-sampled (about two and a half rows of roundel). */
export const EMBLEM_FAR_LIMIT = 0.3;
/** Rows of red disc the drawn roof emblem keeps (a row of disc, bar, gap, bar and two of legs). */
export const EMBLEM_ROWS = 6;
/** The most the roundel is drawn taller than it projects to reach those rows (the chase camera sees the roof at a grazing angle). */
export const EMBLEM_TALLEST = 1.35;
/** Lamp heads mirrored in the rear glass (the nearest of the ground stage's). */
export const CAR_STREET_LAMPS = 8;

// Use the exact oriented-box tests for unusually large cell footprints.
const MASK_PAD = 0.2;
const CAR_BOXES = /* glsl */ `
const int MAX_CARS = ${MAX_MOVERS};
uniform vec4 moverMin[MAX_CARS];   // local box min (w: last transform known)
uniform vec4 moverMax[MAX_CARS];   // local box max (w: 1 active)
uniform mat4 moverToLocal[MAX_CARS];
uniform vec2 carPad;               // x: metres; y: fraction of the cell footprint
#ifdef CAR_MASK_BOUNDS
uniform vec4 carMaskBounds[MAX_CARS];
bool outsideCar(int i, ivec2 cell) {
  vec4 box = carMaskBounds[i];
  vec2 p = vec2(cell) + .5;
  return any(lessThan(p, box.xy)) || any(greaterThan(p, box.zw));
}
#endif
`;

/** Lamp and plate boxes of each car in its own frame (from the model's named meshes; w: 1 known). */
const CAR_FEATURES = /* glsl */ `
uniform vec4 carPlateMin[MAX_CARS];
uniform vec4 carPlateMax[MAX_CARS];
uniform vec4 carTailMin[MAX_CARS];
uniform vec4 carTailMax[MAX_CARS];
uniform vec4 carCabinMin[MAX_CARS];
uniform vec4 carCabinMax[MAX_CARS];
bool inFeature(vec3 p, vec4 lo, vec4 hi, vec3 grow) {
  return lo.w > .5 && all(greaterThanEqual(p, lo.xyz - grow)) && all(lessThanEqual(p, hi.xyz + grow));
}
`;

const MASK_DIRECT_FRAGMENT = /* glsl */ `
${CAR_BOXES}
layout(location = 0) out vec4 outDirect;
#ifdef CAR_DEPTH_OUTPUT
uniform bool carSingleSample;
layout(location = 1) out vec4 outData;
#endif
/** The car whose inflated box holds the owning layer's world position (deepest inside wins). */
void main() {
  ivec2 cell = artCell();
  outDirect = vec4(0.);
#ifdef CAR_DEPTH_OUTPUT
  // With one sample the sole depth owns the cell. Preserve the resolve's
  // full precision, including its far-plane value on sky cells.
  vec4 data;
  if (carSingleSample) {
    float raw = texelFetch(sceneDepth, cell, 0).r;
    float z = artLinearDepth(raw);
    data = vec4(z, 1., z, step(1., raw));
  } else {
    data = texelFetch(resolvedData, cell, 0);
  }
  outData = vec4(data.w >= .5 ? -data.x : data.x, 0., 0., 1.);
#else
  vec4 data = texelFetch(resolvedData, cell, 0);
#endif
  if (data.w >= .5) return;
  vec3 world = artWorldPosition(vec2(cell) + .5, data.x);
  float pad = max(carPad.x, carPad.y * artCellWorldSize(data.x));
  int best = 0;
  float deepest = 0.;
  for (int i = 0; i < MAX_CARS; i++) {
    if (moverMax[i].w < .5) continue;
#ifdef CAR_MASK_BOUNDS
    if (pad <= ${MASK_PAD} && outsideCar(i, cell)) continue;
#endif
    vec3 local = (moverToLocal[i] * vec4(world, 1.)).xyz;
    // Respect the mover's floor. Only a pass that also draws the road needs a raised floor.
    vec3 inside3 = min(local - (moverMin[i].xyz - vec3(pad, 0., pad)), moverMax[i].xyz + pad - local);
    float inside = min(inside3.x, min(inside3.y, inside3.z));
    if (inside >= 0. && (best == 0 || inside > deepest)) { deepest = inside; best = i + 1; }
  }
  outDirect = vec4(float(best) / 255., 0., 0., 1.);
}`;

const MASK_FRAGMENT = /* glsl */ `
${CAR_BOXES}
${CAR_FEATURES}
uniform sampler2D carDirect;
uniform ivec2 carReach;            // glass enclosure search: horizontal / vertical cells
layout(location = 0) out vec4 outCar;
int directAt(ivec2 c) {
  if (any(lessThan(c, ivec2(0))) || any(greaterThanEqual(c, ivec2(artSize)))) return 0;
  return int(texelFetch(carDirect, c, 0).r * 255. + .5);
}
vec3 safeDirection(vec3 d) {
  return vec3(abs(d.x) < 1e-6 ? 1e-6 : d.x, abs(d.y) < 1e-6 ? 1e-6 : d.y, abs(d.z) < 1e-6 ? 1e-6 : d.z);
}
/** Entry distance of a ray into a box (negative: missed). */
float boxEntry(vec3 origin, vec3 direction, vec3 lo, vec3 hi) {
  vec3 inverse = 1. / safeDirection(direction);
  vec3 t0 = (lo - origin) * inverse, t1 = (hi - origin) * inverse;
  vec3 near = min(t0, t1), far = max(t0, t1);
  float enter = max(max(near.x, near.y), max(near.z, 0.)), exit = min(far.x, min(far.y, far.z));
  return exit > enter ? enter : -1.;
}
uniform float carGlassOver;        // round 22 review: 1 records a nearer car's glazing over another car's cells (alpha)
/**
 * The car (slot + 1; 0 none) whose glazing lies between the camera and a cell's surface: the view ray crosses that
 * car's box before reaching the surface and the car's own cells enclose the cell on all four sides (pillars, roof,
 * door, boot). The cell's opaque owner (own) is never its own glass.
 */
int glassCar(ivec2 cell, vec4 data, int own) {
  vec2 centre = vec2(cell) + .5;
  float distance = data.w >= .5 ? 1e9 : length(artViewPosition(centre, data.x));
  vec3 origin = artCameraWorld[3].xyz, ray = artWorldRay(centre);
  int candidate = 0;
  float nearest = 1e9;
  for (int i = 0; i < MAX_CARS; i++) {
    if (moverMax[i].w < .5 || i + 1 == own) continue;
#ifdef CAR_MASK_BOUNDS
    if (outsideCar(i, cell)) continue;
#endif
    vec3 o = (moverToLocal[i] * vec4(origin, 1.)).xyz, d = mat3(moverToLocal[i]) * ray;
    float enter = boxEntry(o, d, moverMin[i].xyz - vec3(carPad.x, 0., carPad.x), moverMax[i].xyz + carPad.x);
    // Entry is zero when the eye is inside the car. The gap between its
    // mirror and A-pillar looks enclosed but must still show the road.
    if (enter > 0. && enter < distance - .05 && enter < nearest) { nearest = enter; candidate = i + 1; }
  }
  if (candidate == 0) return 0;
  bool left = false, right = false, below = false, above = false;
  for (int k = 1; k <= 128; k++) {
    if (k > carReach.x || (left && right)) break;
    left = left || directAt(cell - ivec2(k, 0)) == candidate;
    right = right || directAt(cell + ivec2(k, 0)) == candidate;
  }
  if (!(left && right)) return 0;
  for (int k = 1; k <= 128; k++) {
    if (k > carReach.y || (below && above)) break;
    below = below || directAt(cell - ivec2(0, k)) == candidate;
    above = above || directAt(cell + ivec2(0, k)) == candidate;
  }
  return below && above ? candidate : 0;
}
void main() {
  ivec2 cell = artCell();
  int id = directAt(cell);
  vec4 data = artCarDepthData(cell);
  // Alpha: 1 as it always was, or (carGlassOver) the car whose glazing lies in front of this cell's owner.
  if (id > 0) {
    // Features in the car's own frame: 2 the rear plate, 1 the taillight
    // frame, 3 the cabin behind the glazing (interior seen through the glass).
    vec3 local = (moverToLocal[id - 1] * vec4(artWorldPosition(vec2(cell) + .5, data.x), 1.)).xyz;
    float grow = max(carPad.x, .5 * artCellWorldSize(data.x));
    vec3 reach = vec3(grow, grow, max(grow, .06));
    int feature = inFeature(local, carPlateMin[id - 1], carPlateMax[id - 1], reach) ? 2
      : inFeature(local, carTailMin[id - 1], carTailMax[id - 1], reach) ? 1
      : inFeature(local, carCabinMin[id - 1], carCabinMax[id - 1], vec3(-.02)) ? 3 : 0;
    // Another car seen through a nearer car's glazing owns the cell by its opaque depth; the glazing over it is
    // recorded beside it (round 22 review).
    float over = carGlassOver > .5 ? float(glassCar(cell, data, id)) / 255. : 1.;
    outCar = vec4(float(id) / 255., 1. / 255., float(feature) / 255., over);
    return;
  }
  outCar = vec4(0.);
  // Glazing writes no depth, so glass cells resolve to what lies behind it:
  // the interior, or the scene beyond the car. They belong to the car when the
  // view ray crosses the car's box before reaching that surface and the car's
  // own cells enclose them on all four sides (pillars, roof, door, boot).
  int candidate = glassCar(cell, data, 0);
  if (candidate > 0) outCar = vec4(float(candidate) / 255., 2. / 255., 3. / 255., carGlassOver > .5 ? 0. : 1.);
}`;

/**
 * One tone pair per distant car (refine round 2), a texel per mover slot: the
 * pair of neighbouring livery steps nearest the ramp's middle whose tones both
 * stand carFar.z off the road around the car (sampled around the car's box on
 * screen), kept from last frame while it still stands 0.8 x that off. Chosen
 * per cell from the 8 road cells around it, the pair followed the lamp pools
 * and flecks cell by cell and the small cars' bands hopped.
 */
const TONE_FRAGMENT = /* glsl */ `
const int MAX_CARS = ${MAX_MOVERS};
const int RAMP_STEPS = ${CAR_RAMP_STEPS};
uniform vec4 carLivery[MAX_CARS];
uniform int carRamp[MAX_CARS * RAMP_STEPS];
uniform vec4 carFar;
uniform vec4 carScreen[MAX_CARS];   // the car's box on screen in cells: xy min, zw max (z < x: off screen)
uniform sampler2D carGradedIn;
uniform sampler2D carTonePrevious;
uniform float carToneValid;
uniform vec4 carPlateRect[MAX_CARS];  // the held plate rectangle in cells (x0, y0, x1, y1)
uniform vec4 carPlateState[MAX_CARS]; // x: view depth of the plate; y: 1 held
uniform int carPlateRamp[5];          // warm pale greys, dark to light
uniform float carPlateStepHold;       // OKLab L a new plate step must win by (negative: no plate steps)
layout(location = 0) out vec4 outTone;
float stepL(int base, int s) { return texelFetch(paletteLab, ivec2(carRamp[base + s], 0), 0).x; }
float pairScore(int base, int s, float road) { return min(abs(stepL(base, s) - road), abs(stepL(base, s + 1) - road)); }
float plateStepL(int s) { return texelFetch(paletteLab, ivec2(carPlateRamp[s], 0), 0).x; }
/**
 * The plate's tone, one step of the plate ramp per car (refine round 3): the
 * palest cell of the held plate rectangle (its background, not the
 * lettering), lifted 0.08 toward 0.78, kept on last frame's step unless
 * another step is closer by carPlateStepHold. Returns step + 1 (0: none).
 */
float plateStep(int slot) {
  vec4 rect = carPlateRect[slot];
  if (carPlateStepHold < 0. || carPlateState[slot].y < .5 || rect.z <= rect.x || rect.w <= rect.y) return 0.;
  float palest = -1.;
  for (int y = 0; y < 8; y++) for (int x = 0; x < 16; x++) {
    ivec2 c = ivec2(rect.xy) + ivec2(x, y);
    if (c.x >= int(rect.z) || c.y >= int(rect.w) || artCarId(c) != slot + 1) continue;
    palest = max(palest, texelFetch(carGradedIn, artClamp(c), 0).x);
  }
  if (palest < 0.) return 0.;
  float plateL = max(palest, min(palest + .08, .78));
  int best = 0;
  for (int s = 1; s < 5; s++) if (abs(plateStepL(s) - plateL) < abs(plateStepL(best) - plateL)) best = s;
  int previous = carToneValid > .5 ? int(texelFetch(carTonePrevious, ivec2(slot, 0), 0).b * 255. + .5) - 1 : -1;
  if (previous >= 0 && previous < 5 && abs(plateStepL(previous) - plateL) < abs(plateStepL(best) - plateL) + carPlateStepHold) best = previous;
  return float(best + 1);
}
void main() {
  int slot = int(gl_FragCoord.x);
  float plate = plateStep(slot) / 255.;
  outTone = vec4(0., 0., plate, 1.);
  vec4 box = carScreen[slot];
  if (carLivery[slot].w < .5 || box.z < box.x) return;
  float road = 0., count = 0.;
  for (int k = 0; k < 16; k++) {
    vec2 p = k < 8 ? vec2(mix(box.x - 2., box.z + 2., float(k) / 7.), box.y - 2.)
      : k < 12 ? vec2(box.x - 3., mix(box.y, box.w, float(k - 8) / 6.))
      : vec2(box.z + 3., mix(box.y, box.w, float(k - 12) / 6.));
    ivec2 c = ivec2(floor(p));
    if (any(lessThan(c, ivec2(0))) || any(greaterThanEqual(c, ivec2(artSize))) || artCarId(c) != 0) continue;
    if (texelFetch(resolvedData, c, 0).w >= .5) continue;
    road += texelFetch(carGradedIn, c, 0).x; count += 1.;
  }
  if (count < 1.) return;
  road /= count;
  int base = slot * RAMP_STEPS;
  int previous = carToneValid > .5 ? int(texelFetch(carTonePrevious, ivec2(slot, 0), 0).r * 255. + .5) : 0;
  if (previous >= 1 && previous <= 4 && pairScore(base, previous, road) >= .8 * carFar.z) {
    outTone = vec4(float(previous) / 255., road, plate, 1.);
    return;
  }
  int shade = 2;
  float bestScore = -1.;
  for (int k = 0; k < 4; k++) {
    int s0 = k == 0 ? 2 : k == 1 ? 3 : k == 2 ? 1 : 4;
    float score = pairScore(base, s0, road);
    if (score > bestScore + (bestScore >= carFar.z ? 1. : 0.)) { bestScore = score; shade = s0; }
  }
  outTone = vec4(float(shade) / 255., road, plate, 1.);
}`;

/**
 * Round 22 review: the car (slot + 1; 0 none) whose glazing lies in front of a cell another car owns (the mask's
 * alpha, carGlassOver). The alpha is 1 (255) while the option is off: never a slot.
 */
const CAR_GLASS_OVER = /* glsl */ `
/** Whether the mask records glazing over what lies behind it (carGlassOver): a car cell's alpha is then a slot or 0, never 1. */
bool carGlassOwns(ivec2 c) {
  if (artCarsReady < .5) return false;
  vec4 mask = texelFetch(cars, artClamp(c), 0);
  return mask.r > 0. && mask.a < .5;
}
int carGlassOverAt(ivec2 c) {
  if (artCarsReady < .5) return 0;
  int over = int(texelFetch(cars, artClamp(c), 0).a * 255. + .5);
  return over <= ${MAX_MOVERS} ? over : 0;
}
`;

const PAINT_FRAGMENT = /* glsl */ `
const int MAX_CARS = ${MAX_MOVERS};
const int RAMP_STEPS = ${CAR_RAMP_STEPS};
uniform vec4 carLivery[MAX_CARS];     // OKLab of each car's livery colour (w: 1 known)
uniform int carRamp[MAX_CARS * RAMP_STEPS]; // its palette livery ramp, dark to light
uniform vec4 carFar;                  // x, y: depth (m) where paint turns into the livery ramp; z: L kept off the road around the car; w: glints only nearer (m)
uniform float carHueLock;             // radians a lit livery may turn off its own hue (0: off)
uniform sampler2D carGradedIn;
uniform float carExposure;
uniform float carEmitter;     // exposure-scaled HDR luminance of a lamp (left as is)
uniform vec2 carSmooth;       // x: L, y: ab difference that still counts as the same material
uniform vec3 carLobe;         // x: highlight knee (OKLab L); y: kept fraction above it; z: glint rise over the paint around a peak
uniform float carCrimson;
uniform vec4 carGlass;        // x: lightness floor; y: kept fraction of the interior's lightness; z: chroma floor; w: darkest-cell limit
uniform float carGlassDepth;  // round 21: the cabin's own contrast kept about its midpoint (0: the flat remap)
uniform float carPanelShade;  // round 22: OKLab L taken off paint on upright panels (0 off)
uniform float carGlassTint;   // round 22: how far the scene seen through the glazing is taken toward glass (0 off)
uniform sampler2D carTone;    // per mover slot: r the distant car's tone pair (lower step, 1-4)
uniform vec4 moverMin[MAX_CARS];
uniform vec4 moverMax[MAX_CARS];
uniform float carSplit;       // car-local height (share of the box) above which a distant car takes its lighter tone
layout(location = 0) out vec4 outGraded;
${CAR_GLASS_OVER}
const ivec2 RING[8] = ivec2[8](ivec2(3, 0), ivec2(-3, 0), ivec2(0, 2), ivec2(0, -2), ivec2(2, 2), ivec2(-2, 2), ivec2(2, -2), ivec2(-2, -2));
vec3 labAt(ivec2 c) { return texelFetch(carGradedIn, artClamp(c), 0).xyz; }
bool emitterAt(ivec2 c) { return artLuminance(texelFetch(hdr, artClamp(c), 0).rgb) * carExposure > carEmitter; }
bool paintAt(ivec2 c, int id) { return artCarId(c) == id && artCarKind(c) == 1 && !emitterAt(c); }
/**
 * Red paint weight: saturated crimson to lamp-lit orange-red (amber light on
 * red paint graded toward h40-56). Lamp-lit white paint (C < 0.09), yellow
 * paint (h > 64) and violet-rotated shade keep their own colours.
 */
float redness(vec3 lab) {
  float chroma = length(lab.yz);
  // A neutral has no hue: atan(0, 0) is undefined, and no later product clears a NaN.
  if (chroma < 1e-5) return 0.;
  float hue = degrees(atan(lab.z, lab.y));
  float window = smoothstep(-35., -20., hue) * (1. - smoothstep(56., 64., hue));
  float need = mix(.092, .105, smoothstep(30., 45., hue));
  return window * smoothstep(need, need + .02, chroma);
}
/**
 * The crimson ramp of the cutscene red cars (#491915 #99221f #ae2e2b #c23935
 * #d1423f, highlight #ef915c). Lightness keeps the rendered form; lit red
 * holds its hue and chroma on the ramp instead of turning coral or salmon
 * under amber lamps, and only the top band turns peach.
 */
vec3 crimsonRamp(vec3 lab) {
  float chroma = length(lab.yz), hue = chroma > 1e-5 ? atan(lab.z, lab.y) : 0.;
  float lit = smoothstep(.36, .44, lab.x), top = smoothstep(.68, .72, lab.x);
  float L = mix(lab.x < .56 ? lab.x : .56 + (lab.x - .56) * .3, .744, top);
  float ramp = mix(.074, .18, smoothstep(.25, .56, L));
  float C = mix(mix(chroma, max(chroma, ramp), lit), .133, top);
  float h = mix(mix(hue, radians(26.), lit), radians(49.), top);
  return vec3(L, C * cos(h), C * sin(h));
}
void main() {
  ivec2 cell = artCell();
  vec4 source = texelFetch(carGradedIn, cell, 0);
  outGraded = vec4(source.xyz, 0.);
  int id = artCarId(cell);
  if (id == 0) return;
  // Glass: the dark cabin seen through the glazing (and the scene seen through
  // both windows) becomes the cutscenes' dark navy/indigo glass, keeping the
  // interior's silhouette as lighter shapes instead of near-black.
  if (artCarFeature(cell) == 3 && source.x < carGlass.w && !emitterAt(cell)) {
    // A neutral cabin cell has no hue of its own (atan(0, 0) is undefined): it takes the glass's.
    float chroma = max(length(source.yz), carGlass.z), hue = length(source.yz) > 1e-5 ? atan(source.z, source.y) : radians(285.);
    float turn = radians(285.) - hue;
    turn = mod(turn + 3.14159265, 6.28318531) - 3.14159265;
    hue += turn * .7;
    float glassL = carGlass.x + source.x * carGlass.y;
    // Round 21: seats and the parcel shelf keep their depth: the cabin's lightness spread about its midpoint.
    if (carGlassDepth > 0.) glassL = clamp(glassL + carGlassDepth * .9 * (source.x - .15), .045, carGlass.x + carGlass.w * carGlass.y + .04);
    outGraded = vec4(glassL, chroma * cos(hue), chroma * sin(hue), 0.);
    return;
  }
  // Round 22: the scene seen through the glazing (the cell is glass, its surface something beyond the car) is seen
  // through glass: darker and a little toward the cabin's navy, so a pale car behind does not merge with the pane.
  // Round 22 review: so is another car seen through a nearer car's glazing (the mask's alpha), which owns its cells by
  // its own opaque depth and went untinted: the white rival behind the blue car's rear window.
  if (carGlassTint > 0. && (artCarKind(cell) == 2 || carGlassOverAt(cell) > 0) && !emitterAt(cell)) {
    float chroma = length(source.yz), glassL = mix(source.x, min(source.x, .1 + .55 * source.x), carGlassTint);
    // A neutral has no hue to turn (atan(0, 0) is undefined and no product clears a NaN): it stays neutral.
    if (chroma < 1e-5) { outGraded = vec4(glassL, source.yz, 0.); return; }
    float hue = atan(source.z, source.y);
    float turn = mod(radians(285.) - hue + 3.14159265, 6.28318531) - 3.14159265;
    hue += turn * .25 * carGlassTint;
    outGraded = vec4(glassL, chroma * cos(hue), chroma * sin(hue), 0.);
    return;
  }
  if (!paintAt(cell, id)) return;
  vec3 lab = source.xyz;
  // Edge-preserving smoothing within one material: 3x3 cells of the same car
  // whose colour is close; mottle and render noise go, edges stay.
  vec3 sum = lab;
  float weight = 1.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    if (x == 0 && y == 0) continue;
    ivec2 other = cell + ivec2(x, y);
    if (!paintAt(other, id)) continue;
    vec3 o = labAt(other);
    float w = (1. - smoothstep(.5 * carSmooth.x, carSmooth.x, abs(o.x - lab.x)))
      * (1. - smoothstep(.5 * carSmooth.y, carSmooth.y, length(o.yz - lab.yz)));
    sum += o * w; weight += w;
  }
  vec3 paint = sum / weight;
  // Refine round 4: a pale, nearly neutral cell on a coloured car is a decal or badge (SORA's white roundel on the
  // roof, the club strip) or a white specular streak: it keeps its own light and colour, so the emblem reads white
  // and red on a red car and the paint's highlights stay glossy, instead of being pulled down the knee and toward
  // the livery's hue.
  vec4 owner = carLivery[id - 1];
  bool foreign = owner.w > .5 && length(owner.yz) > .06 && length(paint.yz) < .045 && paint.x > owner.x + .12;
  // Soft specular lobes (a lamp or the sky mirrored in a roof or boot lid)
  // rise far above the lit band and quantise into rings. Above a knee the
  // paint keeps only a fraction of its rise: a lobe reads as one or two flat
  // lit bands, and its peak becomes a glint cell below. (A lower envelope per
  // panel was tried: its per-cell estimate mottled flat panels.)
  if (paint.x > carLobe.x && !foreign) paint.x = carLobe.x + (paint.x - carLobe.x) * carLobe.y;
  // A highlight peak (a lamp or the sky caught by the paint): the strict
  // maximum of its 7x5 paint cells, risen above the paint around it, becomes
  // one glint cell instead of a soft lobe.
  float glint = 0.;
  bool top = true;
  for (int y = -2; y <= 2 && top; y++) for (int x = -3; x <= 3; x++) {
    if (x == 0 && y == 0) continue;
    ivec2 other = cell + ivec2(x, y);
    if (!paintAt(other, id)) continue;
    float o = labAt(other).x;
    if (o > lab.x || (o == lab.x && (y > 0 || (y == 0 && x > 0)))) { top = false; break; }
  }
  float depth = texelFetch(resolvedData, cell, 0).x;
  // Glints only where the car is big enough to carry one (farther they are sub-cell sparkle).
  if (top && depth < carFar.w) {
    float around = 0., count = 0.;
    for (int k = 0; k < 8; k++) {
      ivec2 other = cell + RING[k];
      if (!paintAt(other, id)) continue;
      around += labAt(other).x; count += 1.;
    }
    // A point highlight, not a lit line: a lit bumper lip or roof edge rose
    // above the ring too and took a glint at every local maximum along it, a
    // row of evenly spaced beads (refine round 2). Along the row the peak
    // must stand clear as well.
    float row = 0.;
    for (int k = 0; k < 2; k++) {
      ivec2 other = cell + RING[k];
      row = max(row, paintAt(other, id) ? labAt(other).x : 0.);
    }
    glint = count >= 5. && lab.x - around / count > carLobe.z && lab.x - row > .5 * carLobe.z ? 1. : 0.;
  }
  // Round 22: upright panels stand a step under the decks above them (the rear face under the boot lid's lip).
  if (carPanelShade > 0.) {
    float upright = 1. - smoothstep(.3, .6, texelFetch(normals, cell, 0).y);
    paint.x -= carPanelShade * upright * smoothstep(.25, .4, paint.x);
  }
  float red = redness(paint) * carCrimson;
  if (red > 0.) paint = mix(paint, crimsonRamp(paint), red);
  // Livery hue lock: lit paint stays near its livery's hue (a teal car under
  // an amber lamp stays teal instead of flipping to olive and back).
  vec4 livery = carLivery[id - 1];
  float liveryChroma = length(livery.yz), chroma = length(paint.yz);
  if (livery.w > .5 && carHueLock > 0. && liveryChroma > .05 && red <= 0. && chroma > .02 && !foreign) {
    float hue = atan(paint.z, paint.y), target = atan(livery.z, livery.y);
    hue = target + clamp(mod(hue - target + 3.14159265, 6.28318531) - 3.14159265, -carHueLock, carHueLock);
    paint.yz = vec2(cos(hue), sin(hue)) * chroma;
  }
  // Distant cars are drawn as a pixel artist draws a small car: two flat tones
  // of their livery's own mid steps (the lit upper body, the shaded rest,
  // split at the car's local mean lightness), one step darker when the road
  // around them is as light as those steps (lit haze, sunrise), so the pack
  // keeps its liveries at race speed instead of collapsing to navy.
  float far = smoothstep(carFar.x, carFar.y, depth);
  if (far > 0. && livery.w > .5) {
    int base = (id - 1) * RAMP_STEPS;
    // The car's tone pair (one per car, with hysteresis: carTone), split at a
    // height in the car's own frame (refine round 2): the lit upper body over
    // the shaded rest rides with the car, where the split at the local mean
    // lightness hopped with every lamp pool.
    int shade = int(texelFetch(carTone, ivec2(id - 1, 0), 0).r * 255. + .5);
    if (shade < 1 || shade > 4) shade = 2;
    vec4 anchor = texelFetch(anchors, cell, 0);
    float height = (anchor.y - moverMin[id - 1].y) / max(moverMax[id - 1].y - moverMin[id - 1].y, 1e-3);
    bool upper = artSurfaceReady > .5 && abs(anchor.w - float(id)) < .5 ? height >= carSplit : lab.x >= paint.x - .005;
    int best = carRamp[base + (upper ? shade + 1 : shade)];
    paint = mix(paint, texelFetch(paletteLab, ivec2(best, 0), 0).xyz, far);
    glint = 0.;
  }
  outGraded = vec4(paint, glint);
}`;

/**
 * Round 21: car parts drawn on the art grid in the car's own frame (docs/pixel-art-renderer.md, round twenty-one):
 * the lit rear lamp and its bloom, the rear glass, the roof emblem and the plate's lettering.
 */
/** Round 27 (carPlateSerial 2): plateCompact's small-plate branch, written in before the anchor's second line (createCars). */
const PLATE_SMALL_GLSL = `  if (carPartScene.z > 1.5 && faceW >= 18 && faceH >= 9) {
    // Round 27 (carPlateSerial 2): the serial alone in 3 x 5 figures, its dash two cells wide, under the class line's
    // weight (18 x 9 units, no kana): the real picture's chunkier cells keep a legible plate.
    int ux = fx - (faceW - 18) / 2, uy = faceH - 1 - (faceH - 9) / 2 - fy;
    if (ux < 0 || ux >= 18 || uy < 0 || uy >= 9) return 2;
    if (uy < 3) return glyph3(495, ux - 1, uy, 3) || glyph3(189, ux - 5, uy, 3) || glyph3(430, ux - 10, uy, 3) || glyph3(435, ux - 14, uy, 3) ? 3 : 2;
    int row = uy - 4;
    return glyph3(PLATE_DIGITS[(serial / 1000) % 10], ux, row, 5) || glyph3(PLATE_DIGITS[(serial / 100) % 10], ux - 4, row, 5)
      || (row == 2 && ux >= 8 && ux <= 9) || glyph3(PLATE_DIGITS[(serial / 10) % 10], ux - 11, row, 5)
      || glyph3(PLATE_DIGITS[serial % 10], ux - 15, row, 5) ? 3 : 2;
  }
`;
const PLATE_SMALL_ANCHOR = `  int faceW = w - 2 * frame, faceH = h - 2 * frame, fx = x - frame, fy = y - frame;
  if (faceW >= 9 && faceH >= 3) {
    int at = fx - (faceW - 9) / 2;`;

const PARTS_GLSL = /* glsl */ `
const int STREET_LAMPS = ${CAR_STREET_LAMPS};
const int EMBLEM_ROWS = ${EMBLEM_ROWS};
uniform vec4 carParts;                  // x: lamp relief (0-1); y: rear-glass detail (0-1); z: 1 crisp roof emblem; w: lamp bloom reach scale (0 off)
uniform vec4 carPartScene;              // x: rain on the glass (0-1); y: night (0-1); z: 1 plate lettering; w: parts on the cars beyond the near ones (round 22: above 0.25 on; above 0.75 the far roundel is the master's coverage)
uniform vec4 carLens[MAX_CARS];         // one side's rear lens in the car's frame: inner |x|, outer |x|, bottom y, top y (outer <= inner: unknown)
uniform vec4 carGlassTop[MAX_CARS];     // world: top centre of the rear glass; w: its length down the slope (0: none)
uniform vec4 carGlassSlope[MAX_CARS];   // world: unit vector down the slope; w: half width at the top
uniform vec4 carGlassAcross[MAX_CARS];  // world: unit vector across the car; w: half width at the bottom
uniform vec4 carEmblemU[MAX_CARS];      // master-circle x of a world point: dot(world, xyz) + w
uniform vec4 carEmblemV[MAX_CARS];      // master-circle y (down)
uniform vec4 carEmblemY[MAX_CARS];      // height over the roof patch's floor: dot(world, xyz) + w (xyz zero: no emblem)
uniform vec4 carEmblemRim[MAX_CARS];    // x: the roundel's outer radius in master-circle units (0.5 is the red disc's); y, z: half an art cell in master x and y (0: too small to draw); w: master units a screen row in the row frame (0: as projected)
uniform vec4 carEmblemFrame[MAX_CARS];  // the row frame: the roundel's top edge in cells (x) at column y, leaning z rows a column
uniform vec4 carStreetLamp[STREET_LAMPS]; // world position of a lamp head; w: its level (0: none)
/** Set by a cell the lamp bloom must leave alone (a lamp, the plate). */
bool carOwnLight = false;
vec3 displayToLinear(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(vec3(.04045), c)); }
vec3 displayOfLab(vec3 lab) { return clamp(artLinearToDisplay(artOklabToLinear(lab)), 0., 1.); }
/** A car's lamp state from its tail state: x 1 braking, y 1 smoked lenses. */
vec2 lampState(int id) {
  int state = int(carTailState[id - 1].y + .5) - 1;
  return state < 0 ? vec2(0.) : vec2(float(state & 1), float((state >> 1) & 1));
}
/** How strongly a car's rear lamps burn: running lamps by day and by night, full under braking. */
float lampLevel(int id) { return lampState(id).x > .5 ? 1. : mix(.35, .72, carPartScene.y); }
/**
 * A red lens cell as a lamp: lens coordinates (x 0 inner .. 1 outer, y 0 bottom .. 1 top) from the car-local anchor.
 * Each red section holds one bulb: a warm centre, a connected bright-red shoulder that widens under braking, the rest
 * of the lens lit red over a darker lower housing. Never white: an incandescent bulb behind a red lens.
 */
vec3 lampRelief(ivec2 cell, int id, float depth, vec3 plain) {
  vec4 lens = carLens[id - 1];
  vec4 anchor = texelFetch(anchors, cell, 0);
  if (artSurfaceReady < .5 || lens.y <= lens.x || abs(anchor.w - float(id)) > .5) return plain;
  vec2 uv = vec2((abs(anchor.x) - lens.x) / (lens.y - lens.x), (anchor.y - lens.z) / (lens.w - lens.z));
  vec2 cells = vec2(lens.y - lens.x, lens.w - lens.z) / max(artCellWorldSize(depth), 1e-4);
  // Too small to hold a bulb: the flat lens (and, farther, the distant pair). Round 22 (carFarParts): a lens down to
  // 2.5 x 1.2 cells still holds one (a cell or two of warm centre in a short red bar).
  if (carPartScene.w > .25 ? cells.x < 2.5 || cells.y < 1.2 : cells.x < 5. || cells.y < 2.5) return plain;
  vec2 state = lampState(id);
  float glow = lampLevel(id), wide = smoothstep(.3, 1., glow);
  bool two = cells.x >= 18.;
  vec2 radius = vec2(max(.05, .8 / cells.x), max(.2, .8 / cells.y));
  vec2 shoulder = max(vec2(mix(.13, .3, wide), mix(.34, .5, wide)), 1.7 * radius);
  float core = 1e9, lit = 1e9;
  for (int b = 0; b < 2; b++) {
    if (b == 1 && !two) break;
    vec2 d = uv - (two ? (b == 0 ? vec2(.17, .6) : vec2(.68, .6)) : vec2(.5, .6));
    core = min(core, length(d / radius));
    lit = min(lit, length(d / shoulder));
  }
  // Housing, lens, the lit shoulder, the bulb and its centre: dark red to warm amber, each a flat step.
  vec3 colour = uv.y < .34 ? vec3(.431, .047, .071) : vec3(.722, .078, .11);
  // Round 22: a lens too small for a housing row (a far car's) is one bright-red bar round its warm centre; drawn
  // with the near lens's dark housing it read dimmer than the flat lamp it replaced.
  if (carPartScene.w > .25 && (cells.x < 5. || cells.y < 3.)) colour = mix(vec3(.87, .12, .125), vec3(1., .173, .133), glow);
  if (lit < 1.) colour = mix(vec3(.87, .12, .125), vec3(1., .173, .133), glow);
  if (core < (state.x > .5 ? 1.5 : 1.)) colour = mix(vec3(1., .416, .235), vec3(1., .635, .306), glow);
  // The cream centre: round 22 keeps it for braking (carBrakeLamps), so a braking car stands out at night too.
  if (core < (state.x > .5 ? .8 : .5) && (carBrakeLamps > .75 ? state.x > .5 : glow > .6)) colour = vec3(1., .847, .565);
  return state.y > .5 ? colour * .62 : colour;
}
/**
 * The red bloom of the lit rear lamps on the cells round them (the bumper and boot lip, the road beside the car): two
 * flat rings falling off from each lamp's rectangle, screened over the cell. Cells well in front of a lamp take none.
 */
vec3 lampBloom(ivec2 cell, vec3 colour, float depth) {
  if (carParts.w <= 0.) return colour;
  float best = 0.;
  vec2 at = vec2(cell) + .5;
  for (int i = 0; i < MAX_CARS; i++) {
    vec4 state = carTailState[i];
    if (state.y < .5 || depth < state.x - 1.5) continue;
    // The lens's half size in cells (its measured box's shape; state.w: its centre's shift outward along the pair).
    vec4 lens = carLens[i];
    vec2 halfSize = max(vec2(state.z, state.z * (lens.y > lens.x ? (lens.w - lens.z) / (lens.y - lens.x) : .45)), vec2(.5));
    float reach = carParts.w * clamp(.9 * halfSize.y + .9, 1.2, 4.);
    float level = lampLevel(i + 1) * (lampState(i + 1).y > .5 ? .6 : 1.);
    vec4 tail = carTail[i];
    vec2 pair = tail.zw - tail.xy;
    vec2 outward = state.w * pair / max(length(pair), 1e-3);
    for (int side = 0; side < 2; side++) {
      vec2 d = max(abs(at - (side == 0 ? tail.xy - outward : tail.zw + outward)) - halfSize, 0.);
      // The bloom is wider than tall: lamps are wide, and a wet lens smears sideways.
      best = max(best, level * (1. - length(d * vec2(.8, 1.)) / reach));
    }
  }
  if (best <= 0.) return colour;
  // On dark cells only: a lit road or pale paint outshines a tail lamp's spill.
  float amount = (best > .6 ? .55 : best > .3 ? .34 : .16) * mix(.3, 1., carPartScene.y)
    * (1. - smoothstep(.12, .45, artLuminance(displayToLinear(colour))));
  return 1. - (1. - colour) * (1. - vec3(1., .13, .09) * amount);
}
/**
 * The rear glass in its own plane (the model's rear-facing Windows triangles; the cell's ray meets it). The cooler
 * lower pane, the street's lamp heads mirrored where their true mirror direction falls, rain as short runs that
 * brighten near a catch, the parked wiper. A cell of margin stays with the frame's ink; whatever lies on the glass
 * (the club strip) keeps its cell.
 */
bool drawRearGlass(ivec2 cell, int id, vec4 data, vec4 current, vec4 prior) {
  float amount = carParts.y;
  vec4 top = carGlassTop[id - 1];
  if (amount <= 0. || top.w <= 0. || carExact < .5) return false;
  vec4 slope = carGlassSlope[id - 1], across = carGlassAcross[id - 1];
  vec3 n = normalize(cross(slope.xyz, across.xyz));
  if (n.y < 0.) n = -n;
  vec2 centre = vec2(cell) + .5;
  vec3 origin = artCameraWorld[3].xyz, ray = artWorldRay(centre);
  float facing = dot(ray, n);
  if (facing > -.06) return false;
  float reach = dot(top.xyz - origin, n) / facing;
  if (reach <= 0.) return false;
  float behind = data.w >= .5 ? 1e9 : length(artViewPosition(centre, data.x));
  if (behind < reach + .05) return false;
  vec3 hit = origin + ray * reach, rel = hit - top.xyz;
  float along = dot(rel, slope.xyz), t = along / top.w, x = dot(rel, across.xyz);
  float halfSize = mix(slope.w, across.w, clamp(t, 0., 1.));
  float cellSize = max(artCellWorldSize(reach), 1e-4), cellAlong = cellSize / max(-facing, .1);
  if (along < 1.3 * cellAlong || along > top.w - 1.3 * cellAlong || abs(x) > halfSize - 1.3 * cellSize) return false;
  float night = carPartScene.y, wet = carPartScene.x;
  vec3 colour = current.rgb;
  // Round 22 review (carGlassOver): a broad highlight inside the pane is seen in glass, not paper-white: the glazing
  // mirrors a pale car beside it, or shows a sunlit seat, and the bright wedge joined the pane to that car. It is
  // taken most of the way to the pane's own tone; the narrow lamp catches drawn below keep their light.
  if (carGlassOwns(cell) && artCarKind(cell) != 2) {
    float glare = smoothstep(.07, .16, artLuminance(displayToLinear(colour)));
    colour = mix(colour, mix(vec3(.22, .24, .4), vec3(.1, .1, .22), night), .58 * glare);
  }
  float mark = 0.;
  // The lower pane mirrors the open sky behind the car: cooler and a little lighter, split on a slant.
  float pane = step(.56 + .1 * x / max(halfSize, 1e-3), t);
  colour = mix(colour, mix(vec3(.36, .4, .58), vec3(.15, .16, .34), night), amount * (.1 + .22 * pane));
  // The street's lamps in the glass: each lamp head where the cell's mirror direction meets it, smeared down the slope.
  // The glass bulges: its normal leans outward toward each edge, so lamps over the pavements find the pane's sides.
  float across01 = x / max(halfSize, 1e-3);
  vec3 mirror = reflect(ray, normalize(n + across.xyz * (.36 * across01) + slope.xyz * (.22 * (t - .5))));
  float catchLight = 0., lobe = 0.;
  for (int i = 0; i < STREET_LAMPS; i++) {
    vec4 lamp = carStreetLamp[i];
    if (lamp.w <= 0.) continue;
    vec3 toLamp = lamp.xyz - hit;
    float distance = length(toLamp);
    toLamp /= max(distance, 1e-3);
    if (dot(toLamp, n) <= 0.) continue;
    vec3 off = toLamp - mirror;
    vec2 e = vec2(dot(off, across.xyz), dot(off, slope.xyz));
    float level = min(lamp.w, 1.) * clamp(1.5 - distance / 36., 0., 1.);
    // Wet glass draws a lamp out down the slope, as the wet road does.
    catchLight = max(catchLight, level * (1. - length(e / vec2(.03, mix(.05, .08, wet)))));
    lobe = max(lobe, level * (1. - length(e / vec2(.2, .4))));
  }
  if (catchLight > 0.) {
    // Restrained: an amber smear with a small warm heart, never a pale bar across the pane.
    colour = mix(colour, catchLight > .6 ? vec3(1., .8, .5) : vec3(.8, .45, .18), amount * (catchLight > .6 ? .9 : catchLight > .3 ? .5 : .25));
    mark = .6;
  }
  // Rain: short runs down the glass on a lattice in the glass's own frame, warm and bright near a catch.
  if (wet > 0. && mark <= 0.) {
    float sx = exp2(floor(log2(cellSize * 3.) + .5)), sy = exp2(floor(log2(cellAlong * 5.) + .5));
    vec2 g = vec2(x / sx, along / sy), f = fract(g);
    ivec3 key = ivec3(ivec2(floor(g)), id * 131 + 17);
    float pick = artHash01(key), place = artHash01(key + ivec3(0, 0, 53)), run = artHash01(key + ivec3(0, 0, 97));
    vec2 size = vec2(cellSize / sx, cellAlong / sy);
    vec2 from = vec2(place * (1. - size.x), run * (1. - 3. * size.y));
    bool inside = f.x >= from.x && f.x < from.x + size.x && f.y >= from.y && f.y < from.y + size.y * (run > .5 ? 3. : 2.);
    if (inside && pick < wet * (.14 + .6 * max(lobe, 0.))) {
      colour = lobe > .08 ? mix(colour, vec3(1., .8, .52), amount) : mix(colour, vec3(.42, .43, .62), .6 * amount);
      mark = .6;
    }
  }
  // The parked rear wiper: from its pivot at the bottom centre along the lower edge.
  if (reach < carFar.w) {
    vec2 pivot = vec2(0., top.w - 2.2 * cellAlong), tip = vec2(-.5 * across.w, top.w - 2.2 * cellAlong - .09);
    vec2 pa = vec2(x, along) - pivot, ba = tip - pivot;
    vec2 d = pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.);
    if (length(d / vec2(cellSize, cellAlong)) < .6) { colour = mix(colour, mix(vec3(.5, .49, .56), vec3(.3, .29, .4), night), amount); mark = .6; }
  }
  outImage = vec4(colour, current.a);
  outMarks = mark > 0. ? vec4(prior.r, mark, prior.b, 1.) : prior;
  return true;
}
/**
 * Round 22 review: the master artwork's white share by texel (emblem-mask.generated.ts, built from
 * branding/sora-emblem-source.png) and its box integral over a rectangle of the master circle's square: what a far
 * roundel's cell covers of the artwork itself. Beyond the square the artwork is white.
 */
const int EMBLEM_COVER = ${EMBLEM_COVER_SIZE};
const uint EMBLEM_COVER_WORDS[${EMBLEM_COVER_WORDS.length}] = uint[${EMBLEM_COVER_WORDS.length}](${EMBLEM_COVER_WORDS.map(word => `${word >>> 0}u`).join(', ')});
float emblemCoverAt(int x, int y) {
  if (x < 0 || y < 0 || x >= EMBLEM_COVER || y >= EMBLEM_COVER) return 1.;
  return float((EMBLEM_COVER_WORDS[y * (EMBLEM_COVER / 4) + (x >> 2)] >> uint(8 * (x & 3))) & 255u) / 255.;
}
float emblemCover(vec2 centre, vec2 halfSize) {
  vec2 lo = (centre - halfSize) * float(EMBLEM_COVER), hi = (centre + halfSize) * float(EMBLEM_COVER);
  ivec2 from = ivec2(floor(lo)), to = min(ivec2(floor(hi)), from + 31);
  float sum = 0.;
  for (int y = from.y; y <= to.y; y++) {
    float wy = min(hi.y, float(y + 1)) - max(lo.y, float(y));
    for (int x = from.x; x <= to.x; x++) sum += emblemCoverAt(x, y) * wy * (min(hi.x, float(x + 1)) - max(lo.x, float(x)));
  }
  return sum / max((hi.x - lo.x) * (hi.y - lo.y), 1e-6);
}
/** The emblem's mark in the master circle's frame (EMBLEM_MARK), with half a cell (h) of hinting; see emblemMarkAt. */
bool emblemMark(vec2 p, vec2 h) {
  const float C1 = ${((EMBLEM_MARK.topBar[0] + EMBLEM_MARK.topBar[1]) / 2).toFixed(6)}, C2 = ${((EMBLEM_MARK.bottomBar[0] + EMBLEM_MARK.bottomBar[1]) / 2).toFixed(6)};
  const float BAR = ${((EMBLEM_MARK.topBar[1] - EMBLEM_MARK.topBar[0]) / 2).toFixed(6)}, BOTTOM = ${EMBLEM_MARK.bottomBar[1].toFixed(6)};
  float barHalf = max(BAR, h.y), halfSep = max(.5 * (C2 - C1), 2. * h.y);
  float mid = min(max(.5 * (C1 + C2), 2. * h.y + halfSep + barHalf), .52);
  float top = mid - halfSep - barHalf, bottom = mid + halfSep + barHalf, a = abs(p.x - .5);
  if (p.y < top) return false;
  if (p.y < bottom) {
    float upper = p.y - (mid - halfSep), lower = p.y - (mid + halfSep);
    if (p.x >= ${EMBLEM_MARK.barLeft.toFixed(6)} && p.x <= ${EMBLEM_MARK.barRight.toFixed(6)}
      && ((upper >= -barHalf && upper < barHalf) || (lower >= -barHalf && lower < barHalf))) return true;
    return a <= max(${EMBLEM_MARK.connectorHalf.toFixed(6)}, h.x);
  }
  float v = BOTTOM + (p.y - bottom) * (1. - BOTTOM) / max(1. - bottom, 1e-3);
  float inner = ${EMBLEM_MARK.legSlope.toFixed(6)} * (v - ${EMBLEM_MARK.legInnerFrom.toFixed(6)});
  float outer = max(${EMBLEM_MARK.legOuterAt.toFixed(6)} + ${EMBLEM_MARK.legSlope.toFixed(6)} * (v - BOTTOM), inner + 2. * h.x);
  return a >= inner && a <= outer;
}
/** A roof paint cell's place in the emblem's master circle (ok: this car's own roof paint over the emblem's floor). */
vec2 emblemAt(ivec2 c, int id, out bool ok) {
  vec4 d = texelFetch(resolvedData, artClamp(c), 0);
  vec3 world = artWorldPosition(vec2(c) + .5, d.x);
  ok = artCarId(c) == id && artCarKind(c) == 1 && artCarFeature(c) == 0 && d.w < .5
    && dot(world, carEmblemY[id - 1].xyz) + carEmblemY[id - 1].w >= 0.;
  return vec2(dot(world, carEmblemU[id - 1].xyz) + carEmblemU[id - 1].w, dot(world, carEmblemV[id - 1].xyz) + carEmblemV[id - 1].w);
}
/**
 * A cell's height in the drawn roundel, from its centre (master units, down): as projected (shape.w 0), or evenly by
 * screen rows from the roundel's top row (frame.x at column frame.y, leaning frame.z rows a column), shape.w a row.
 */
float emblemDown(ivec2 c, float projected, vec4 shape, vec3 frame) {
  if (shape.w <= 0.) return projected - .5;
  return (frame.x + (float(c.x) + .5 - frame.y) * frame.z - (float(c.y) + .5)) * shape.w - shape.x;
}
/**
 * The roof's emblem drawn on the grid: the roundel's white ring, the red disc and the mark, each cell one of two flat
 * tones lit as the roof is (the palest and least coloured light on the cells round it), with the strokes hinted to
 * whole cells. The decal's blended rim cells take the paint beyond them.
 */
bool drawRoofEmblem(ivec2 cell, int id, vec4 data, vec4 current, vec4 prior) {
  vec4 up = carEmblemY[id - 1], shape = carEmblemRim[id - 1];
  // One hint per car (the emblem's centre on screen), so every cell agrees on where the strokes fall. A negative x
  // half cell (round 22): too small for whole-cell strokes, so the mark is area-sampled instead.
  bool sampled = shape.y < 0.;
  vec2 h = vec2(abs(shape.y), shape.z);
  if (carParts.z < .5 || carExact < .5 || dot(up.xyz, up.xyz) < .5 || h.y <= 0.) return false;
  bool ok;
  vec2 p = emblemAt(cell, id, ok);
  if (!ok) return false;
  // The drawn frame: from behind, the roof's crown squeezes the roundel's far rows together and hides its far edge,
  // so the roundel is drawn evenly over the screen rows that show it (emblemDown), tall enough for its strokes.
  float rim = shape.x;
  vec3 frame = carEmblemFrame[id - 1].xyz;
  if (shape.w > 0.) h.y = .5 * shape.w;
  vec2 q = vec2(p.x - .5, emblemDown(cell, p.y, shape, frame));
  float r = length(q);
  float cellR = 2. * (abs(q.x) * h.x + abs(q.y) * h.y) / max(r, 1e-3);
  if (r > rim) {
    if (r > rim + cellR) return false;
    // The decal's blended rim: the roof paint two cells farther out (the neighbour farthest from the centre).
    ivec2 beyond = cell;
    float farthest = r;
    for (int k = 0; k < 4; k++) {
      ivec2 other = cell + 2 * STEPS[k];
      bool there;
      vec2 o = emblemAt(other, id, there);
      float radius = length(vec2(o.x - .5, emblemDown(other, o.y, shape, frame)));
      if (there && radius > farthest) { farthest = radius; beyond = other; }
    }
    if (farthest < rim + cellR) return false;
    outImage = texelFetch(image, artClamp(beyond), 0);
    outMarks = prior;
    return true;
  }
  // The red disc: the master's own share of the roundel while that gives its strokes their rows, else grown toward
  // the rim until the white ring is one row.
  float row = 2. * h.y, disc = max(.5, min(.5 * float(EMBLEM_ROWS) * row, rim - row));
  bool white = r > disc || emblemMark(.5 + q * (.5 / disc), h * (.5 / disc));
  // Round 22: a far roundel's cell is the share of the master artwork it covers (the mark, and the white round the
  // circle): the coverage table's box integral over the cell, so the tone comes from the artwork itself (the review
  // found the first version's 3 x 4 samples of the fitted outline a sample off the master in places; against the
  // artwork's true area twelve point samples of either miss the tone in a fifth of the cells, the integral in 2%).
  float cover = white ? 1. : 0.;
  if (sampled && carPartScene.w > .75) {
    cover = emblemCover(.5 + q * (.5 / disc), h * (.5 / disc));
    white = cover > .6;
  } else if (sampled) {
    // carFarParts 0.5: the first version's 3 x 4 samples of the fitted outline, kept for the before | after.
    cover = 0.;
    for (int j = 0; j < 4; j++) for (int i = 0; i < 3; i++) {
      vec2 at = q + ((vec2(float(i), float(j)) + .5) / vec2(1.5, 2.) - 1.) * h;
      cover += length(at) > disc || emblemMark(.5 + at * (.5 / disc), vec2(0.)) ? 1. : 0.;
    }
    cover /= 12.;
    white = cover > .6;
  }
  // The roof's light: the palest cell round this one that is not red (the ring, the mark, white paint).
  float light = 0.;
  vec2 tint = vec2(0.);
  for (int y = -2; y <= 2; y++) for (int x = -5; x <= 5; x++) {
    ivec2 other = cell + ivec2(x, y);
    if (artCarId(other) != id) continue;
    vec3 lab = texelFetch(graded, artClamp(other), 0).xyz;
    float chroma = length(lab.yz), hue = chroma > 1e-5 ? degrees(atan(lab.z, lab.y)) : 0.;
    if ((chroma < .1 || hue < -25. || hue > 52.) && lab.x > light) { light = lab.x; tint = lab.yz; }
  }
  if (light <= 0.) light = max(texelFetch(graded, cell, 0).x, .6);
  // Warm light tints the white; a cool glare does not (it read as a grey cell).
  if (tint.y < 0.) tint = vec2(0.);
  vec3 whiteLab = vec3(clamp(light, .6, .97), tint * .6);
  vec3 redLab = vec3(clamp(light * .62, .34, .6), vec2(.168, .089) * clamp(light * 1.15, .7, 1.05));
  vec3 lab = white ? whiteLab : sampled && cover > .28 ? mix(redLab, whiteLab, .5) : redLab;
  outImage = vec4(displayOfLab(lab), float(snapToPalette(lab)) / 255.);
  outMarks = vec4(0., .6, prior.b, 1.);
  return true;
}
/**
 * The plate's lettering on its held rectangle: a class line (two characters and two figures) over the serial (a kana
 * and four digits in two pairs), 23 x 9 units scaled by whole cells; false where the plate is too small to carry it.
 */
const int PLATE_DIGITS[10] = int[10](${PLATE_DIGITS.join(', ')});
const int PLATE_SERIALS[MAX_CARS] = int[MAX_CARS](${Array.from({ length: MAX_MOVERS }, (_, i) => PLATE_SERIALS[i % PLATE_SERIALS.length]).join(', ')});
bool glyph3(int bits, int x, int y, int rows) { return x >= 0 && x < 3 && y >= 0 && y < rows && ((bits >> (rows * 3 - 1 - (y * 3 + x))) & 1) == 1; }
/**
 * Round 22: a plate too small for its lettering (plateLettering's 23 x 9 units do not fit). 0: not such a plate; 1: its
 * dark frame (from 11 x 6 cells); 2: its white face; 3: a stroke. From 9 x 3 cells of face: four upright strokes in two
 * pairs with the serial's dash between them, and from 5 rows a class line of dots above; from 5 x 2: two short dashes.
 */
int plateDigitInk(int digit, int row, int rows, bool beside) {
  if (row < 0 || row >= rows) return 0;
  if (beside) return (digit >= 5 ? row == rows - 1 : digit >= 2 ? row == 0 : false) ? 1 : 0;
  return (digit % 3 == 1 && row == 0) || (digit % 3 == 2 && row == rows - 1) ? 0 : 1;
}
int plateCompact(ivec2 cell, vec4 rect, int serial) {
  int w = int(rect.z) - int(rect.x), h = int(rect.w) - int(rect.y);
  if (min((w - 2) / 23, (h - 2) / 9) >= 1) return 0;
  int x = cell.x - int(rect.x), y = cell.y - int(rect.y);
  int frame = w >= 11 && h >= 6 ? 1 : 0;
  if (frame == 1 && (x == 0 || x == w - 1 || y == 0 || y == h - 1)) return 1;
  int faceW = w - 2 * frame, faceH = h - 2 * frame, fx = x - frame, fy = y - frame;
  if (faceW >= 9 && faceH >= 3) {
    int at = fx - (faceW - 9) / 2;
    int classRow = faceH >= 6 ? faceH - 2 : faceH - 1;
    int low = faceH >= 6 ? 1 : 0, high = faceH >= 5 ? classRow - 2 : faceH - 1;
    // Each digit is a stroke and the cell beside it (the pairs mirror about the dash): the stroke loses its bottom or
    // top row and the cell beside it sits low, high or stays empty by the digit, so no two cars' plates read alike.
    int digit = at <= 1 ? (serial / 1000) % 10 : at <= 3 ? (serial / 100) % 10 : at <= 6 ? (serial / 10) % 10 : serial % 10;
    bool beside = at == 1 || at == 3 || at == 5 || at == 7;
    if (at >= 0 && at <= 8 && at != 4 && plateDigitInk(digit, fy - low, high - low + 1, beside) == 1) return 3;
    if (at == 4 && fy == (low + high) / 2) return 3;
    if (faceH >= 5 && fy == classRow && (at == 1 || at == 3 || at == 5 || at == 7)) return 3;
    return 2;
  }
  if (faceW >= 5 && faceH >= 2) {
    int at = fx - (faceW - 5) / 2;
    return fy == faceH / 2 && (at == 0 || at == 1 || at == 3 || at == 4) ? 3 : 2;
  }
  return 2;
}
bool plateLettering(ivec2 cell, vec4 rect, int id, out bool ink) {
  ink = false;
  int width = int(rect.z) - int(rect.x) - 2, height = int(rect.w) - int(rect.y) - 2;
  int scale = min(width / 23, height / 9);
  if (carPartScene.z < .5 || scale < 1) return false;
  int left = int(rect.x) + 1 + (width - 23 * scale) / 2, topRow = int(rect.w) - 2 - (height - 9 * scale) / 2;
  int x = (cell.x - left) / scale, y = (topRow - cell.y) / scale;
  if (cell.x < left || cell.y > topRow || x >= 23 || y >= 9) return true;
  int serial = PLATE_SERIALS[id - 1];
  if (y < 3) {
    // The class line: two characters and two figures, too small to read, drawn as their weight.
    ink = glyph3(495, x - 4, y, 3) || glyph3(189, x - 8, y, 3) || glyph3(430, x - 13, y, 3) || glyph3(435, x - 17, y, 3);
  } else if (y > 3) {
    int row = y - 4;
    ink = glyph3(1982, x, row - 1, 4)
      || glyph3(PLATE_DIGITS[(serial / 1000) % 10], x - 5, row, 5) || glyph3(PLATE_DIGITS[(serial / 100) % 10], x - 9, row, 5)
      || (row == 2 && x >= 13 && x <= 14)
      || glyph3(PLATE_DIGITS[(serial / 10) % 10], x - 16, row, 5) || glyph3(PLATE_DIGITS[serial % 10], x - 20, row, 5);
  }
  return true;
}
`;

const LINES_FRAGMENT = /* glsl */ `
${LINEWORK_COMMON}
${LINE_COLOURS}
uniform sampler2D carGradedSource; // graded OKLab before carPaint: edges of materials, not of flattened bands
uniform float carPaintOn;          // 1 when carPaint ran this frame (graded alpha carries its glint flags)
uniform float carGlassMax;         // cabin cells darker than this are glass
uniform vec3 keyLightDirection;
uniform vec2 keyLight;         // x: strength, y: warmth
uniform vec3 keyLightScreen;   // xy: key direction in the image plane; z: reliability
uniform float carEmitter;
uniform vec4 carEdge;          // x, y: L step start / full; z: ab step; w: min fill L
uniform vec2 carHaze;          // m: outlines haze and interior lines fade
uniform vec3 carRim;           // x: rim keep (1: continuous); y: min fill L; z: panel-edge keep (1: continuous)
uniform float carEdgeLit;      // smooth paint L a lit panel edge needs for its bright line
uniform ivec4 carGlints;       // cream, gold, peach
uniform int carPlateRamp[5];   // warm pale greys, dark to light
const int MAX_CARS = ${MAX_MOVERS};
uniform vec4 carFar;           // x, y: depth (m) where a car is drawn as a distant car; w: glints and beads only nearer (m)
uniform vec4 carTail[MAX_CARS];      // analytic taillight pair: left (xy), right (zw) lamp centres in cells
uniform vec4 carTailState[MAX_CARS]; // x: view depth of the lamps; y: 0 hidden, else 1 (+1 braking, +2 smoked lenses); z: a lamp's half width in cells; w: its centre's shift outward (round 21)
uniform int carLampRed;              // the cutscene lamp red (#d13d32)
uniform vec4 carTailMin[MAX_CARS];   // taillight frame box in the car's own frame (w: 1 known)
uniform vec4 carTailMax[MAX_CARS];
uniform int carLampTones[9];         // refine round 3: red, amber, pale lens: shade, lit, lamp on
uniform vec3 carLampGlow[9];         // refine round 4: the same tones' own display colours (CAR_COLOURS.lampGlow)
uniform float carLampFlat;           // 1: flat lamp tones (refine round 3)
uniform float carBrakeLamps;         // round 22: above 0.25 the pale reverse insert never takes its lamp-on tone; above 0.75 the bulb's cream centre is kept for braking
uniform float carPlateShade;         // 1: by day a lettered plate in shade falls to 0.74; 0: the 0.86 floor always (round 22)
uniform float carExact;              // refine round 4: 1 full colour (the plate's lettering and the lamps' lens ridges drawn), 0 palette lock
uniform vec4 carPlateRect[MAX_CARS]; // held plate rectangle in cells (x0, y0, x1, y1)
uniform vec4 carPlateState[MAX_CARS];// x: view depth of the plate; y: 1 held
uniform sampler2D carTone;           // b: the held plate step + 1 (tone pass)
uniform float carToneReady;
uniform float carEdgeSteady;         // 1: interior lines judged on the painted, accumulated paint
layout(location = 0) out vec4 outImage;
layout(location = 1) out vec4 outMarks;
const ivec2 STEPS[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
const float LAMP_PI = 3.14159265;
vec3 sourceLab(ivec2 c) { return texelFetch(carGradedSource, artClamp(c), 0).xyz; }
/**
 * A plate cell in full colour (refine round 4): the plate's own texture (its green lettering on white), lifted by the
 * same step as its palest cell (plateL over palest), so the lettering keeps its contrast; the palette entry's index.
 */
vec4 plateTexel(ivec2 c, float palest, float plateL, int plateEntry) {
  vec3 lab = sourceLab(c);
  lab.x *= plateL / max(palest, 1e-3);
  lab.yz *= .55; // a white plate under the red tail lamps stays near white
  return vec4(clamp(artLinearToDisplay(artOklabToLinear(lab)), 0., 1.), entryTexel(plateEntry).a);
}
/** Paint for interior lines: the painted and accumulated paint (refine round 3), or the raw grade. */
bool steadyEdges = false;
vec3 edgeLab(ivec2 c) { return steadyEdges ? texelFetch(graded, artClamp(c), 0).xyz : sourceLab(c); }
/** Whether a cell lies on this car's held plate rectangle (refine round 3); -1: no held plate, use the feature mask. */
int heldPlate(ivec2 c, int id, float depth) {
  vec4 rect = carPlateRect[id - 1], state = carPlateState[id - 1];
  if (state.y < .5 || rect.z <= rect.x || rect.w <= rect.y) return -1;
  bool inside = c.x >= int(rect.x) && c.x < int(rect.z) && c.y >= int(rect.y) && c.y < int(rect.w);
  return inside && artCarId(c) == id && abs(depth - state.x) < .3 + .05 * state.x ? 1 : 0;
}
float gradedL(ivec2 c) { return texelFetch(graded, artClamp(c), 0).x; }
bool emitterAt(ivec2 c) { return cellLuminance(c) > carEmitter; }
/** A lamp cell: inside the taillight frame, red to amber or lit. */
/** A lamp lens: red to amber, or lit. */
bool lensColour(ivec2 c) {
  if (emitterAt(c)) return true;
  vec3 lab = sourceLab(c);
  float chroma = length(lab.yz), hue = chroma > 1e-5 ? degrees(atan(lab.z, lab.y)) : 0.;
  return chroma > .07 && hue > -40. && hue < 80.;
}
/**
 * A lamp cell: inside the taillight frame, a red or amber lens, or a pale
 * lens (the reverse lamp) held between red lenses on both sides.
 */
bool lampAt(ivec2 c, int id) {
  if (artCarId(c) != id || artCarFeature(c) != 1) return false;
  if (lensColour(c)) return true;
  if (sourceLab(c).x < .38) return false;
  bool left = false, right = false;
  for (int k = 1; k <= 3; k++) {
    left = left || (artCarFeature(c - ivec2(k, 0)) == 1 && lensColour(c - ivec2(k, 0)));
    right = right || (artCarFeature(c + ivec2(k, 0)) == 1 && lensColour(c + ivec2(k, 0)));
  }
  return left && right;
}
/**
 * Bright line for a lit car edge: amber/cream under a warm key, lavender where
 * the edge faces the sky under a cool key (the night views).
 */
vec3 carBright(vec3 lch, bool skyward, float gain) {
  return skyward && keyLight.y < .5 ? vec3(clamp(max(lch.x * 1.35, lch.x + .1), .45, .82), .1, HUE_LAVENDER) : brightLine(lch, gain);
}
/** Line colour for a car cell: the tinted dark line, hazier (lighter, lavender) with distance. */
vec3 carDark(vec3 lch, float haze) {
  vec3 dark = darkLine(lch);
  if (haze <= 0.) return dark;
  return vec3(mix(dark.x, lch.x * .8, haze), mix(dark.y, max(dark.y, .04), haze), hueToward(dark.z, HUE_LAVENDER, radians(40.) * haze));
}
/** The lit top edge of a panel under a darker one of the same car (a boot lip, a bumper under the lamps). */
bool litPanelEdge(ivec2 c, int id) {
  if (artCarId(c) != id || artCarId(c + ivec2(0, 1)) != id) return false;
  float L = edgeLab(c).x;
  return L >= max(carRim.y, carEdgeLit) && L - edgeLab(c + ivec2(0, 1)).x >= carEdge.y && L >= edgeLab(c - ivec2(0, 1)).x - .04;
}
bool heldGlint(ivec2 c) { return artHistoryReady > .5 && (int(texelFetch(history, artClamp(c), 0).a * 255. + .5) & 64) != 0; }
/**
 * Round 22 review (carGlassOver): a broad glare on this car's own cabin cells (the low sun or the sky mirrored in the
 * rear glass: seven or more cells of the 5 x 5 round it as bright as a lamp). A lamp seen through the glass is a few
 * cells and keeps its light; a glare this wide is the pane itself and is drawn as glass.
 */
bool broadGlare(ivec2 cell, int id) {
  int n = 0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    ivec2 other = cell + ivec2(x, y);
    if (artCarId(other) == id && artCarFeature(other) == 3 && emitterAt(other)) n++;
  }
  return n >= 7;
}
${CAR_GLASS_OVER}
${PARTS_GLSL}
void drawCarCells() {
  ivec2 cell = artCell();
  vec4 current = texelFetch(image, cell, 0);
  vec4 prior = texelFetch(marks, cell, 0);
  outImage = current;
  outMarks = prior;
  int id = artCarId(cell);
  if (id == 0) return;
  int feature = artCarFeature(cell);
  vec4 data = texelFetch(resolvedData, cell, 0);
  // Round 22 review: this car is seen through a nearer car's glazing here (the mask's alpha). What shows is behind
  // glass: none of its own lines, lamp tones or plate are drawn over the tint, the bloom leaves it alone, and the
  // pane in front draws its own detail (panes, catches, rain, wiper) as on any cell seen through it.
  int through = carGlassOverAt(cell);
  if (through > 0) {
    carOwnLight = carParts.w > 0.;
    if (!emitterAt(cell)) drawRearGlass(cell, through, data, current, prior);
    return;
  }
  int index = indexOf(current);
  vec3 lch = lchOf(entryLab(index));
  // Bright edge colours follow the smooth paint, not the quantised fill, so a
  // bead or rim keeps one colour along an edge instead of flipping entries.
  vec3 smoothLch = lchOf(texelFetch(graded, cell, 0).xyz);
  float haze = smoothstep(carHaze.x, carHaze.y, data.x);
  float far = smoothstep(carFar.x, carFar.y, data.x);
  bool emitter = emitterAt(cell);
  bool lamp = lampAt(cell, id);
  // Distant cars keep a lamp-red taillight pair however small they get: the
  // car's own TailightFrame halves projected into cells.
  vec4 tail = carTail[id - 1], tailState = carTailState[id - 1];
  // Round 22 (carFarParts): while the lens still holds a bulb (lampRelief, down to 2.5 x 1.2 cells) the lamp draws
  // itself; smaller, the pair's cell is the lit bulb (warm, never the flat lamp red) with the bloom round it.
  vec4 farLens = carLens[id - 1];
  vec2 farLensCells = vec2(farLens.y - farLens.x, farLens.w - farLens.z) / max(artCellWorldSize(data.x), 1e-4);
  bool farBulb = carPartScene.w > .25 && carParts.x > 0. && carExact > .5;
  bool lensDraws = farBulb && farLens.y > farLens.x && farLensCells.x >= 2.5 && farLensCells.y >= 1.2;
  if (far > .5 && !lensDraws && tailState.y > .5 && abs(data.x - tailState.x) < 1. + .04 * tailState.x
    && (all(equal(cell, ivec2(floor(tail.xy)))) || all(equal(cell, ivec2(floor(tail.zw)))))) {
    outImage = entryTexel(emitter ? index : carLampRed);
    if (farBulb) {
      carOwnLight = carParts.w > 0.;
      outImage.rgb = mix(outImage.rgb, mix(vec3(1., .3, .2), vec3(1., .52, .27), lampLevel(id)) * (lampState(id).y > .5 ? .62 : 1.), carParts.x);
    }
    outMarks = vec4(0., 0., prior.b, 1.);
    return;
  }

  // Silhouette: a neighbour that is not this car (another car only when it is
  // farther: the nearer car draws the shared edge).
  vec2 outward = vec2(0.);
  int sides = 0;
  for (int k = 0; k < 4; k++) {
    ivec2 other = cell + STEPS[k];
    int otherId = artCarId(other);
    // (Round 22 review: a car seen through this car's glazing is inside this car's outline.)
    if (otherId == id || carGlassOverAt(other) == id) continue;
    if (otherId > 0 && texelFetch(resolvedData, artClamp(other), 0).x < data.x) continue;
    outward += vec2(STEPS[k]);
    sides++;
  }
  // Lamps stay bright blocks at every distance.
  if (sides > 0 && !lamp && !emitter) {
    // The outward direction from the car's own cells in a 5 x 5 window, so
    // every cell of a straight (or stair-stepped diagonal) edge decides alike:
    // from the four neighbours alone, only the corners of each stair step
    // faced up, and a diagonal flank took a rim bead at every step.
    vec2 around = vec2(0.);
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
      if (x == 0 && y == 0) continue;
      ivec2 other = cell + ivec2(x, y);
      int otherId = artCarId(other);
      if (otherId == id || carGlassOverAt(other) == id || (otherId > 0 && texelFetch(resolvedData, artClamp(other), 0).x < data.x)) continue;
      around += vec2(x, y) / float(x * x + y * y);
    }
    if (length(around) > 1e-3) outward = around;
    vec2 dir = length(outward) > 1e-3 ? normalize(outward) : vec2(0., 1.);
    // Lit top edges (roof, boot lid, bonnet lip) and edges toward the key take
    // a beaded rim when the paint inside is lit and the background darker.
    vec3 n = texelFetch(normals, cell, 0).xyz;
    ivec2 inward = ivec2(-sign(dir.x) * step(.5, abs(dir.x)), -sign(dir.y) * step(.5, abs(dir.y)));
    float inside = .5 * (gradedL(cell + inward) + gradedL(cell + 2 * inward));
    float behind = gradedL(cell + ivec2(round(dir)));
    float keySide = smoothstep(.25, .6, dot(dir, keyLightScreen.xy)) * keyLightScreen.z * smoothstep(-.1, .2, dot(n, keyLightDirection));
    float topSide = smoothstep(.35, .8, dir.y);
    // Under a cool key (the night moon) only top edges, which face the sky,
    // take a rim (lavender); a moonlit side edge keeps its dark outline
    // (refine round 2: lavender beads down the flanks read as LED strips).
    bool warm = keyLight.y > .5;
    float lit = (warm ? max(keySide, topSide) : topSide) * smoothstep(carRim.y, carRim.y + .08, inside) * (1. - haze);
    if (lit > .5 && behind < inside - .05) {
      // A continuous 1-cell line (carRimKeep 1), as the cutscene cars draw a
      // lit roof or boot edge, rather than a string of beads.
      if (carRim.x >= 1. || anchoredHash(cell, data, 3., 7) < carRim.x) {
        outImage = entryTexel(drawnIndex(carBright(smoothLch, !warm || keySide <= topSide, 1.8), index, true));
        outMarks = vec4(0., 1., prior.b, 1.);
      }
      return;
    }
    // Near-black fills (tyres, grilles, the underside) already read as ink.
    if (lch.x < .1) return;
    outImage = entryTexel(drawnIndex(carDark(lch, haze), index, false));
    outMarks = vec4(1., 0., prior.b, 1.);
    return;
  }

  // Round 21: the rear glass and the roof emblem, each drawn in its own frame.
  // (Round 22 review, carGlassOver: a bright cabin cell inside the pane is glass too; drawRearGlass caps it.)
  if (feature == 3 && (far < .5 || carPartScene.w > .25)
    && (!emitter || (artCarKind(cell) == 1 && carGlassOwns(cell) && broadGlare(cell, id)))
    && (artCarKind(cell) == 2 || sourceLab(cell).x < carGlassMax || carGlassOwns(cell))
    && drawRearGlass(cell, id, data, current, prior)) return;
  if (feature == 0 && (far <= 0. || carPartScene.w > .25) && drawRoofEmblem(cell, id, data, current, prior)) return;

  // The rear plate: a flat pale rectangle (its lettering dropped) with a dark
  // border where the plate is big enough to carry one. Refine round 3: the
  // plate is the held rectangle of the car's plate box and its tone one held
  // step per car (the tone pass), so it no longer steps between tones or
  // changes shape at sub-cell motion.
  int onPlate = heldPlate(cell, id, data.x);
  if (onPlate == 1) {
    vec4 rect = carPlateRect[id - 1];
    int plateIndex = carToneReady > .5 ? int(texelFetch(carTone, ivec2(id - 1, 0), 0).b * 255. + .5) - 1 : -1;
    int plateEntry = carPlateRamp[clamp(plateIndex, 0, 4)];
    float heldPalest = -1., heldPlateL = 0.;
    if (plateIndex < 0) {
      vec3 plate = sourceLab(cell);
      for (int y = 0; y < 8; y++) for (int x = 0; x < 16; x++) {
        ivec2 other = ivec2(rect.xy) + ivec2(x, y);
        if (other.x >= int(rect.z) || other.y >= int(rect.w) || artCarId(other) != id) continue;
        vec3 o = sourceLab(other);
        if (o.x > plate.x) plate = o;
      }
      float plateL = max(plate.x, min(plate.x + .08, .78));
      for (int k = 1; k < 5; k++) {
        if (abs(entryLab(carPlateRamp[k]).x - plateL) < abs(entryLab(plateEntry).x - plateL)) plateEntry = carPlateRamp[k];
      }
      heldPalest = plate.x; heldPlateL = plateL;
    } else if (carExact > .5) {
      // Full colour: the plate's palest cell, lifted to the held tone's lightness (steady from frame to frame).
      float palest = sourceLab(cell).x;
      for (int y = 0; y < 8; y++) for (int x = 0; x < 16; x++) {
        ivec2 other = ivec2(rect.xy) + ivec2(x, y);
        if (other.x >= int(rect.z) || other.y >= int(rect.w) || artCarId(other) != id) continue;
        palest = max(palest, sourceLab(other).x);
      }
      heldPalest = palest; heldPlateL = max(entryLab(plateEntry).x, palest);
    }
    bool wide = rect.z - rect.x >= 3., tall = rect.w - rect.y >= 3.;
    bool border = (wide && (cell.x == int(rect.x) || cell.x == int(rect.z) - 1)) || (tall && (cell.y == int(rect.y) || cell.y == int(rect.w) - 1));
    bool lettered = false, ink = false;
    carOwnLight = carParts.w > 0.;
    // Round 22: a plate too small for its lettering is still a white plate with strokes for its serial (plateCompact).
    int compact = carPartScene.w > .25 && carPartScene.z > .5 && carExact > .5 && heldPalest > 0. ? plateCompact(cell, rect, PLATE_SERIALS[id - 1]) : 0;
    if (compact > 1) {
      float plateWhite = max(heldPlateL, mix(.86, mix(.74, .86, carPartScene.y), carPlateShade));
      vec3 face = compact == 3 ? vec3(plateWhite * .36, -.05, .014) : vec3(plateWhite, -.002, .014);
      outImage = vec4(displayOfLab(face), entryTexel(plateEntry).a);
      outMarks = vec4(0., compact == 3 ? .6 : 0., prior.b, 1.);
    } else if (border || compact == 1) {
      outImage = entryTexel(drawnIndex(carDark(lchOf(entryLab(plateEntry)), haze), plateEntry, false));
      outMarks = vec4(1., 0., prior.b, 1.);
    } else if (carExact > .5 && heldPalest > 0. && wide && tall && plateLettering(cell, rect, id, ink)) {
      // Round 21: drawn lettering, dark green on the plate's white (its own lamp keeps it white at night).
      float plateWhite = max(heldPlateL, mix(.86, mix(.74, .86, carPartScene.y), carPlateShade));
      vec3 face = ink ? vec3(plateWhite * .36, -.05, .014) : vec3(plateWhite, -.002, .014);
      outImage = vec4(displayOfLab(face), entryTexel(plateEntry).a);
      outMarks = vec4(0., ink ? .6 : 0., prior.b, 1.);
    } else {
      outImage = carExact > .5 && heldPalest > 0. ? plateTexel(cell, heldPalest, heldPlateL, plateEntry) : entryTexel(plateEntry);
      outMarks = vec4(0., 0., prior.b, 1.);
    }
    return;
  }
  if (onPlate < 0 && feature == 2) {
    // The plate's background: the palest plate cell across most of the plate.
    vec3 plate = sourceLab(cell);
    for (int y = -2; y <= 2; y++) for (int x = -6; x <= 6; x++) {
      ivec2 other = cell + ivec2(x, y);
      if (artCarId(other) != id || artCarFeature(other) != 2) continue;
      vec3 o = sourceLab(other);
      if (o.x > plate.x) plate = o;
    }
    vec3 plateLch = lchOf(plate);
    // A pale, nearly neutral panel that reads as the plate against the dark
    // bumper at night too: the nearest step of the palette's warm pale greys
    // (the nearest colour alone lands on sage or mint entries).
    float plateL = max(plateLch.x, min(plateLch.x + .08, .78)), palest = plateLch.x;
    int plateEntry = carPlateRamp[0];
    for (int k = 1; k < 5; k++) {
      if (abs(entryLab(carPlateRamp[k]).x - plateL) < abs(entryLab(plateEntry).x - plateL)) plateEntry = carPlateRamp[k];
    }
    plateLch = lchOf(entryLab(plateEntry));
    bool edgeX = artCarFeature(cell + ivec2(1, 0)) != 2 || artCarFeature(cell - ivec2(1, 0)) != 2;
    bool edgeY = artCarFeature(cell + ivec2(0, 1)) != 2 || artCarFeature(cell - ivec2(0, 1)) != 2;
    bool thinX = artCarFeature(cell + ivec2(1, 0)) != 2 && artCarFeature(cell - ivec2(1, 0)) != 2;
    bool thinY = artCarFeature(cell + ivec2(0, 1)) != 2 && artCarFeature(cell - ivec2(0, 1)) != 2;
    if ((edgeX && !thinX) || (edgeY && !thinY)) {
      outImage = entryTexel(drawnIndex(carDark(plateLch, haze), plateEntry, false));
      outMarks = vec4(1., 0., prior.b, 1.);
    } else {
      outImage = carExact > .5 ? plateTexel(cell, palest, plateL, plateEntry) : entryTexel(plateEntry);
      outMarks = vec4(0., 0., prior.b, 1.);
    }
    return;
  }

  // Lamp blocks: each lens section flattened to two tones (its lit and its
  // shaded half), framed by a dark bezel in the cells around the lamp.
  if (lamp) {
    vec3 own = sourceLab(cell);
    vec3 sum = vec3(0.);
    float count = 0.;
    for (int y = -1; y <= 1; y++) for (int x = -2; x <= 2; x++) {
      ivec2 other = cell + ivec2(x, y);
      if (!lampAt(other, id)) continue;
      vec3 o = sourceLab(other);
      if (abs(o.x - own.x) > .18 || length(o.yz - own.yz) > .07) continue;
      sum += o; count += 1.;
    }
    vec3 mean = sum / max(count, 1.);
    vec3 core = lchOf(mean);
    if (carLampFlat > .5) {
      // Flat lamp tones (refine round 3): the lens family from the section's
      // mean colour (red, amber, or the pale reverse lens), the lit tone on
      // the upper half of the taillight frame in the car's own frame and the
      // shade below it, one step up while the lamp is lit (brakes): fixed
      // palette entries that ride with the car instead of flipping with the
      // render's shimmer.
      int family = core.y < .07 ? 2 : degrees(core.z) < 42. ? 0 : 1;
      vec4 anchor = texelFetch(anchors, cell, 0);
      vec4 lo = carTailMin[id - 1], hi = carTailMax[id - 1];
      bool upper = artSurfaceReady > .5 && abs(anchor.w - float(id)) < .5 && lo.w > .5
        ? anchor.y >= mix(lo.y, hi.y, .5) : own.x >= mean.x - .015;
      // Round 22 (carBrakeLamps): the reverse insert is no brake lamp; it stays its reflective tones.
      int tone = family * 3 + (upper ? 1 : 0) + (emitter && !(family == 2 && carBrakeLamps > .25) ? 1 : 0);
      // In full colour the lens keeps its ridges (refine round 4): the tone scaled by the cell's light against its
      // section's, as the model's lamp texture moulds it.
      float ridge = carExact > .5 ? clamp(.5 + .5 * own.x / max(mean.x, 1e-3), .78, 1.18) : 1.;
      vec3 lampColour = carLampGlow[tone] * ridge;
      // Round 21: a red lens is a lamp (a bulb centre, a lit shoulder, a darker housing), its ridges kept at a third of their strength.
      if (carParts.x > 0. && carExact > .5 && family == 0) {
        vec3 flatColour = lampColour;
        vec3 relief = lampRelief(cell, id, data.x, flatColour);
        if (relief != flatColour) lampColour = mix(flatColour, relief * mix(1., ridge, .3), carParts.x);
      }
      carOwnLight = carParts.w > 0.;
      outImage = vec4(clamp(lampColour, 0., 1.), entryTexel(carLampTones[tone]).a);
      outMarks = vec4(0., 0., prior.b, 1.);
      return;
    }
    if (emitter) core.x = max(core.x, .8);
    else if (own.x < mean.x - .015) core = vec3(core.x * .8, core.y * .92, hueToward(core.z, HUE_VIOLET, radians(6.)));
    else core = vec3(core.x + .03, core.y * 1.05, core.z);
    outImage = entryTexel(snapToPalette(labOf(core)));
    outMarks = vec4(0., 0., prior.b, 1.);
    return;
  }
  bool bezel = false;
  for (int k = 0; k < 4; k++) bezel = bezel || lampAt(cell + STEPS[k], id);
  if (bezel && haze < .8) {
    outImage = entryTexel(drawnIndex(carDark(lch, haze), index, false));
    outMarks = vec4(1., 0., prior.b, 1.);
    return;
  }

  // Glints marked by carPaint at the peak of a highlight, with hysteresis: a
  // glint the surface carried last frame (temporal history, reprojected with
  // the car) stays while its cell is still at the peak, and a new peak nearby
  // yields to it, so glints stop hopping cell to cell on the bumper.
  bool flagged = carPaintOn > .5 && texelFetch(graded, cell, 0).w > .5;
  bool held = carPaintOn > .5 && data.x < carFar.w && heldGlint(cell);
  if (held && !flagged) {
    float own = gradedL(cell), peak = own;
    for (int y = -1; y <= 1; y++) for (int x = -2; x <= 2; x++) {
      ivec2 other = cell + ivec2(x, y);
      if (artCarId(other) == id && artCarKind(other) == 1) peak = max(peak, gradedL(other));
    }
    flagged = own >= peak - .03;
  } else if (flagged && !held) {
    for (int y = -2; y <= 2 && flagged; y++) for (int x = -3; x <= 3; x++) {
      if ((x != 0 || y != 0) && artCarId(cell + ivec2(x, y)) == id && heldGlint(cell + ivec2(x, y))) { flagged = false; break; }
    }
  }
  if (flagged && haze < .6 && far < .5 && feature == 0 && lch.x > .42) {
    int entry = lch.x > .62 ? carGlints.x : lch.y > .07 && abs(hueArc(lch.z, .45)) < .5 ? carGlints.z : carGlints.y;
    if (entryLab(entry).x > lch.x + .04) {
      outImage = entryTexel(entry);
      outMarks = vec4(prior.r, .6, prior.b, 1.);
      return;
    }
  }

  // Interior lines from colour structure: a strong lightness or hue step to a
  // neighbour of the same car puts a dark line on the darker side (window
  // frames, bumper and stripe edges). Steps are judged before carPaint, so
  // flattened highlight bands draw no ink.
  // Refine round 3: judged on the painted paint (edge-preserving smoothing,
  // and reprojected accumulation when temporalAccumulate runs), except where
  // a distant car's two tones blend in (their split is no panel edge).
  steadyEdges = carEdgeSteady > .5 && far <= 0.;
  vec3 lab = edgeLab(cell);
  // Distant cars are flat livery with their outline: interior lines on a car
  // a dozen cells wide are noise, not drawing.
  if (emitter || haze >= 1. || far >= .5 || lab.x < carEdge.w) return;
  // Glass keeps the interior as soft shapes: only its frame is inked.
  bool glass = feature == 3 && sourceLab(cell).x < carGlassMax;
  float edge = 0.;
  for (int k = 0; k < 4; k++) {
    ivec2 other = cell + STEPS[k];
    if (artCarId(other) != id) continue;
    vec3 o = edgeLab(other);
    if (glass && artCarFeature(other) == 3 && sourceLab(other).x < carGlassMax) continue;
    float rise = o.x - lab.x;
    if (rise <= .02) continue;
    // The brighter side must be a region, not a 1-cell stroke (decal
    // lettering, a lit trim line): those keep their own crisp strokes.
    vec3 beyond = edgeLab(cell + 2 * STEPS[k]);
    if (artCarId(cell + 2 * STEPS[k]) != id || beyond.x - lab.x < .5 * rise) continue;
    // Hue steps from the raw grade: the crimson ramp's lit and shaded reds
    // differ in chroma, and ink along those band edges followed the bands.
    edge = max(edge, max(smoothstep(carEdge.x, carEdge.y, rise),
      smoothstep(carEdge.z, carEdge.z * 1.6, length(sourceLab(other).yz - sourceLab(cell).yz))));
  }
  if (edge * (1. - haze) >= .5) {
    outImage = entryTexel(drawnIndex(darkLine(lch), index, false));
    outMarks = vec4(.8, prior.g, prior.b, 1.);
    return;
  }
  // The lit top edge of a panel under a darker one (the boot lid under the
  // rear window, the bumper under the lamps) catches a bright line: the
  // cutscenes pair the dark frame line with a lit edge below it. Only where
  // the edge is actually lit (carEdgeLit) and faces up or out, never on a
  // bumper's underside, and warm: a lit edge catches the amber lamps or the
  // sun, never the moon's lavender (refine round 2).
  // A lone cell that passes is a dot, not an edge: the line needs a
  // neighbour along it that passes too.
  if (haze > .6 || data.x > carFar.w || texelFetch(normals, cell, 0).y < -.3) return;
  if (!litPanelEdge(cell, id) || !(litPanelEdge(cell + ivec2(1, 0), id) || litPanelEdge(cell - ivec2(1, 0), id))) return;
  if (carRim.z < 1. && anchoredHash(cell, data, 3., 13) >= carRim.z) return;
  outImage = entryTexel(drawnIndex(brightLine(smoothLch, 1.4), index, true));
  outMarks = vec4(prior.r, .8, prior.b, 1.);
}
/** Car cells, then (round 21) the lit rear lamps' bloom on every car cell that is no lamp or plate. */
void drawCarLines() {
  drawCarCells();
  ivec2 cell = artCell();
  if (carParts.w > 0. && !carOwnLight && artCarId(cell) > 0) outImage.rgb = lampBloom(cell, outImage.rgb, texelFetch(resolvedData, cell, 0).x);
}
/** Round 21: the same bloom on the cells beside a car (the road, a kerb), after their own stage drew them. */
void carBloomOutside() {
  ivec2 cell = artCell();
  vec4 data = texelFetch(resolvedData, cell, 0);
  if (carParts.w > 0. && data.w < .5) outImage.rgb = lampBloom(cell, outImage.rgb, data.x);
}`;

export interface Cars {
  /** carMask (after normals), carPaint (after grade), carLines (after lines). */
  readonly stages: { readonly mask: PixelArtStage; readonly paint: PixelArtStage; readonly lines: PixelArtStage };
  /** The direct HDR layer reads only the mask's ID, kind and feature. */
  renderLinearMask(frame: PixelArtFrame, singleSample: boolean): void;
  /** Draws car lines and street glints together if the car mask is ready. */
  renderLinesWithGlints(frame: PixelArtFrame): boolean;
  /** Car options plus the linework emitter threshold (lamps are never inked or smoothed). */
  configure(options: CarOptions & { emitterThreshold: number }): void;
  /** Livery colour (sRGB hex) of a mover slot; cached, so calling it every frame costs a string compare. */
  setMoverColour(slot: number, hex: string): void;
  /** Round 21: rain (0-1, with the road's wetness 0.6 damp .. 1 soaked) for the drops on the rear glass. */
  setWetness(wetness: number, rain: number): void;
  /** Round 21: the night level (0 day, dusk and sunrise .. 1 night) for the rear lamps' glow and the glass. */
  setNight(night: number): void;
}

export interface CarDependencies {
  /** The private HDR layer can resolve single-sample depth alongside the IDs. */
  directDepth?: boolean;
  /** Mover slots of the surface stage (boxes and transforms). */
  movers: MoverSlots;
  /** Grade exposure (shared by reference), for lamp thresholds. */
  exposure: THREE.IUniform<number>;
  /** The key light uniforms the lines stage refreshes, and its car handoff switch. */
  key: {
    keyLightDirection: THREE.IUniform<THREE.Vector3>;
    keyLight: THREE.IUniform<THREE.Vector2>;
    keyLightScreen: THREE.IUniform<THREE.Vector3>;
    lineSkipCars: THREE.IUniform<number>;
  };
  /** Live street glint thresholds when the linework stage is present. */
  glints?: Record<string, THREE.IUniform>;
  /** The quantize stage's band uniforms (carBandStreaks). */
  band: Record<string, THREE.IUniform>;
  /** Round 21: this frame's lamp heads (the ground stage's), mirrored in the rear glass. */
  lampHeads?: LampHeads;
}

export function createCars(shared: PixelArtSharedUniforms, palette: PixelPalette, deps: CarDependencies): Cars {
  const entry = (hex: string) => nearestPaletteIndex(palette, hex);
  const directTarget = artTarget(THREE.UnsignedByteType, 'SORA pixel-art car ids (direct)', deps.directDepth ? 2 : 1);
  if (deps.directDepth) {
    // The enclosure scan reads only one byte per tap. Keep depth separate
    // and update both on the same tile mesh, even across changes of mode.
    directTarget.texture.format = THREE.RedFormat;
    directTarget.textures[1]!.type = THREE.FloatType;
    directTarget.textures[1]!.format = THREE.RedFormat;
  }
  const maskTarget = artTarget(THREE.UnsignedByteType, 'SORA pixel-art car mask');
  const paintTarget = artTarget(THREE.HalfFloatType, 'SORA pixel-art car paint');
  const linesTarget = artTarget(THREE.UnsignedByteType, 'SORA pixel-art car lines', 2);
  // One texel per mover slot, ping-ponged: each distant car's tone pair.
  const toneTargets = [artTarget(THREE.UnsignedByteType, 'SORA pixel-art car tone A'),
    artTarget(THREE.UnsignedByteType, 'SORA pixel-art car tone B')] as const;
  for (const target of toneTargets) target.setSize(MAX_MOVERS, 1);
  let toneIndex = 0, toneFrame = -2, paintFrame = 0;
  const { movers } = deps;

  const boxes = {
    moverMin: { value: movers.min }, moverMax: { value: movers.max }, moverToLocal: { value: movers.toLocal },
    carPad: { value: new THREE.Vector2() },
    carMaskBounds: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
  };
  const features = createCarFeatures(movers);
  const maskUniforms = {
    ...boxes, carDirect: { value: directTarget.texture }, carReach: { value: new THREE.Vector2(40, 20) }, carGlassOver: { value: 0 },
    carPlateMin: { value: features.plateMin }, carPlateMax: { value: features.plateMax },
    carTailMin: { value: features.tailMin }, carTailMax: { value: features.tailMax },
    carCabinMin: { value: features.cabinMin }, carCabinMax: { value: features.cabinMax },
  };
  const carFar = { value: new THREE.Vector4(28, 42, 0.1, 22) };
  const paintUniforms = {
    carGradedIn: { value: null as THREE.Texture | null }, carExposure: deps.exposure, carEmitter: { value: 0.9 },
    carSmooth: { value: new THREE.Vector2() }, carLobe: { value: new THREE.Vector3() }, carCrimson: { value: 1 },
    carGlass: { value: new THREE.Vector4() }, carGlassDepth: { value: 0 }, carPanelShade: { value: 0 }, carGlassTint: { value: 0 },
    carLivery: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    carRamp: { value: new Array<number>(MAX_MOVERS * CAR_RAMP_STEPS).fill(0) },
    carFar, carHueLock: { value: 0 },
    carTone: { value: toneTargets[0].texture as THREE.Texture }, moverMin: { value: movers.min }, moverMax: { value: movers.max },
    carSplit: { value: 0.5 },
  };
  // Refine round 3: each car's held plate rectangle in cells, and its plate's view depth.
  const plateRect = { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) };
  const plateState = { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) };
  const plateRamp = { value: CAR_COLOURS.plateRamp.map(entry) };
  const toneUniforms = {
    carLivery: paintUniforms.carLivery, carRamp: paintUniforms.carRamp, carFar, carGradedIn: paintUniforms.carGradedIn,
    carScreen: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4(1, 1, 0, 0)) },
    carTonePrevious: { value: toneTargets[1].texture as THREE.Texture }, carToneValid: { value: 0 },
    carPlateRect: plateRect, carPlateState: plateState, carPlateRamp: plateRamp, carPlateStepHold: { value: 0.03 },
  };
  const boxCorner = new THREE.Vector3(), boxClip = new THREE.Vector4(), boxViewProjection = new THREE.Matrix4();
  /** Each car's local box on screen, in art cells (allocation-free). */
  const projectCarBoxes = (frame: PixelArtFrame, mask = false) => {
    const size = frame.uniforms.artSize.value;
    // Bound both the glass ray and the direct ID tests, including their
    // local-space inflation. Never reject a camera-straddling box or an
    // orthographic ray (it has no common eye at the projection centre).
    const pad = mask ? Math.max(MASK_PAD, boxes.carPad.value.x) + .02 : 0;
    const screens = mask ? boxes.carMaskBounds.value : toneUniforms.carScreen.value;
    boxViewProjection.multiplyMatrices(frame.camera.projectionMatrix, frame.camera.matrixWorldInverse);
    for (let i = 0; i < MAX_MOVERS; i++) {
      const out = screens[i]!, object = movers.objects[i];
      if (mask) {
        out.set(0, 0, size.x, size.y);
        if (!frame.uniforms.artCameraPerspective.value) continue;
      } else out.set(1, 1, 0, 0);
      if (!object || movers.max[i]!.w < 0.5) continue;
      const lo = movers.min[i]!, hi = movers.max[i]!;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, ok = true;
      for (let c = 0; c < 8 && ok; c++) {
        boxCorner.set(c & 1 ? hi.x + pad : lo.x - pad, c & 2 ? hi.y + pad : lo.y - pad,
          c & 4 ? hi.z + pad : lo.z - pad).applyMatrix4(object.matrixWorld);
        boxClip.set(boxCorner.x, boxCorner.y, boxCorner.z, 1).applyMatrix4(boxViewProjection);
        if (boxClip.w <= 0.2) { ok = false; break; }
        const x = (boxClip.x / boxClip.w * 0.5 + 0.5) * size.x, y = (boxClip.y / boxClip.w * 0.5 + 0.5) * size.y;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      if (mask && ok) out.set(x0 - 2, y0 - 2, x1 + 2, y1 + 2);
      else if (ok && x1 > -4 && x0 < size.x + 4 && y1 > -4 && y0 < size.y + 4) out.set(x0, y0, x1, y1);
    }
  };
  const liveryHex: (string | null)[] = new Array(MAX_MOVERS).fill(null);
  const linesUniforms = {
    lineExposure: deps.exposure,
    keyLightDirection: deps.key.keyLightDirection, keyLight: deps.key.keyLight, keyLightScreen: deps.key.keyLightScreen,
    carEmitter: { value: 0.9 }, carEdge: { value: new THREE.Vector4() }, carHaze: { value: new THREE.Vector2() },
    carRim: { value: new THREE.Vector3() }, carEdgeLit: { value: 0.5 }, carGradedSource: { value: null as THREE.Texture | null }, carPaintOn: { value: 0 },
    carGlassMax: { value: 0.32 }, carPlateRamp: plateRamp,
    carGlints: { value: new THREE.Vector4(entry(CAR_COLOURS.glintCream), entry(CAR_COLOURS.glintGold), entry(CAR_COLOURS.glintPeach), 0) },
    carFar, carLampRed: { value: entry(CAR_COLOURS.lampRed) },
    carTail: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    carTailState: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    carTailMin: { value: features.tailMin }, carTailMax: { value: features.tailMax },
    carLampTones: { value: [...CAR_COLOURS.lampTones.red, ...CAR_COLOURS.lampTones.amber, ...CAR_COLOURS.lampTones.pale].map(entry) },
    carLampGlow: { value: [...CAR_COLOURS.lampGlow.red, ...CAR_COLOURS.lampGlow.amber, ...CAR_COLOURS.lampGlow.pale]
      .map(hex => { const c = new THREE.Color(hex).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace); return new THREE.Vector3(c.r, c.g, c.b); }) },
    carLampFlat: { value: 1 }, carBrakeLamps: { value: 0 }, carPlateShade: { value: 0 }, carExact: deps.band.paletteFull ?? { value: 1 }, carPlateRect: plateRect, carPlateState: plateState,
    carTone: { value: toneTargets[0].texture as THREE.Texture }, carToneReady: { value: 0 }, carEdgeSteady: { value: 1 },
    // Round 21: car parts.
    carParts: { value: new THREE.Vector4() }, carPartScene: { value: new THREE.Vector4(0, 0, 0, 0) },
    carLens: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    carGlassTop: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    carGlassSlope: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    carGlassAcross: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    carEmblemU: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    carEmblemV: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    carEmblemY: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    carEmblemRim: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    carEmblemFrame: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    carStreetLamp: { value: Array.from({ length: CAR_STREET_LAMPS }, () => new THREE.Vector4()) },
  };
  let partsOn = false, glassOn = false, emblemOn = false, emblemRows = 1, rain = 0, farParts = false, emblemSampleAll = false;
  const partPoint = new THREE.Vector3(), partAxis = new THREE.Vector3(), lampPicked = new Float32Array(CAR_STREET_LAMPS);
  /**
   * Round 21: each car's rear glass (world frame) and roof emblem (as functions of a world point), and the lamp
   * heads nearest the camera, once per frame after the mover slots updated. Allocation-free.
   */
  const emblemCentre = new THREE.Vector2(), emblemAlongU = new THREE.Vector2(), emblemAlongV = new THREE.Vector2();
  let emblemDepth = 0;
  /** Where the roof emblem's master point (0.5 + du, 0.5 + dv) falls on screen, in cells (false: behind the camera). */
  const emblemPoint = (emblem: NonNullable<CarPartShapes['emblem']>, object: THREE.Object3D, size: THREE.Vector2, du: number, dv: number, out: THREE.Vector2) => {
    const { u, v } = emblem, det = u[0] * v[1] - u[1] * v[0], ru = 0.5 + du - u[2], rv = 0.5 + dv - v[2];
    partPoint.set((ru * v[1] - u[1] * rv) / det, emblem.top, (u[0] * rv - ru * v[0]) / det).applyMatrix4(object.matrixWorld);
    boxClip.set(partPoint.x, partPoint.y, partPoint.z, 1).applyMatrix4(boxViewProjection);
    if (boxClip.w <= 0.2) return false;
    out.set((boxClip.x / boxClip.w * 0.5 + 0.5) * size.x, (boxClip.y / boxClip.w * 0.5 + 0.5) * size.y);
    emblemDepth = boxClip.w;
    return true;
  };
  const projectParts = (frame: PixelArtFrame) => {
    const size = frame.uniforms.artSize.value;
    boxViewProjection.multiplyMatrices(frame.camera.projectionMatrix, frame.camera.matrixWorldInverse);
    for (let i = 0; i < MAX_MOVERS; i++) {
      const shapes = features.parts[i], object = movers.objects[i];
      const lens = linesUniforms.carLens.value[i]!, top = linesUniforms.carGlassTop.value[i]!;
      const up = linesUniforms.carEmblemY.value[i]!;
      lens.set(0, 0, 0, 0); top.set(0, 0, 0, 0); up.set(0, 0, 0, 0);
      if (!partsOn || !shapes || !object || movers.max[i]!.w < 0.5) continue;
      if (shapes.lens) lens.set(shapes.lens.inner, shapes.lens.outer, shapes.lens.bottom, shapes.lens.top);
      if (shapes.glass && glassOn) {
        const glass = shapes.glass;
        partPoint.copy(glass.top).applyMatrix4(object.matrixWorld);
        top.set(partPoint.x, partPoint.y, partPoint.z, glass.length);
        partAxis.copy(glass.slope).transformDirection(object.matrixWorld);
        linesUniforms.carGlassSlope.value[i]!.set(partAxis.x, partAxis.y, partAxis.z, glass.halfTop);
        partAxis.set(1, 0, 0).transformDirection(object.matrixWorld);
        linesUniforms.carGlassAcross.value[i]!.set(partAxis.x, partAxis.y, partAxis.z, glass.halfBottom);
      }
      if (shapes.emblem && emblemOn) {
        // local = toLocal x world: each local coordinate is a row of toLocal, so u = a x + b z + c is one row too.
        const e = movers.toLocal[i]!.elements, { u, v, floor } = shapes.emblem;
        linesUniforms.carEmblemU.value[i]!.set(u[0] * e[0]! + u[1] * e[2]!, u[0] * e[4]! + u[1] * e[6]!, u[0] * e[8]! + u[1] * e[10]!, u[0] * e[12]! + u[1] * e[14]! + u[2]);
        linesUniforms.carEmblemV.value[i]!.set(v[0] * e[0]! + v[1] * e[2]!, v[0] * e[4]! + v[1] * e[6]!, v[0] * e[8]! + v[1] * e[10]!, v[0] * e[12]! + v[1] * e[14]! + v[2]);
        up.set(e[1]!, e[5]!, e[9]!, e[13]! - floor);
        // Half a cell in master units at the emblem's centre: the centre and a tenth of a unit along each master
        // axis, projected into cells; the inverse of that map is the master step per cell.
        const det = u[0] * v[1] - u[1] * v[0];
        const rim = linesUniforms.carEmblemRim.value[i]!;
        rim.set(shapes.emblem.rim, 0, 0, 0);
        if (Math.abs(det) > 1e-9) {
          let centreDepth = 0;
          if (emblemPoint(shapes.emblem, object, size, 0, 0, emblemCentre) && (centreDepth = emblemDepth) > 0
            && emblemPoint(shapes.emblem, object, size, 0.1, 0, emblemAlongU) && emblemPoint(shapes.emblem, object, size, 0, 0.1, emblemAlongV)) {
            const fromTop = emblemDepth <= centreDepth, rimRadius = shapes.emblem.rim;
            // Cells per master unit along each axis; its inverse gives master units per cell.
            const ax = (emblemAlongU.x - emblemCentre.x) * 10, ay = (emblemAlongU.y - emblemCentre.y) * 10;
            const bx = (emblemAlongV.x - emblemCentre.x) * 10, by = (emblemAlongV.y - emblemCentre.y) * 10;
            const j = ax * by - bx * ay;
            if (Math.abs(j) > 1e-6) {
              const hx = 0.5 * Math.max(Math.abs(by / j), Math.abs(bx / j)), hy = 0.5 * Math.max(Math.abs(ay / j), Math.abs(ax / j));
              // Under about four rows of disc the strokes cannot be told apart: the rendered decal stays, or (round 22,
              // carFarParts) the roundel is area-sampled in three flat tones (a negative x half cell tells the shader).
              const hinted = hx <= EMBLEM_HINT_LIMIT && hy <= EMBLEM_HINT_LIMIT;
              const sampled = (emblemSampleAll || !hinted && farParts) && hx <= EMBLEM_FAR_LIMIT && hy <= EMBLEM_FAR_LIMIT;
              if (hinted || sampled) {
                rim.set(rimRadius, sampled ? -hx : hx, hy, 0);
                // From behind and above (the master's lower half nearer, its y down the screen): the roof's own
                // profile along the centre line gives the rows that show the roundel, its top under the crown's
                // horizon (whose own row is the roof's lit edge line).
                const profile = shapes.emblem.profile;
                if (fromTop && emblemRows > 0 && by < 0 && Math.abs(ax) > 2 * Math.abs(ay) && profile.length >= 4) {
                  let top = -Infinity, bottom = Infinity, topZ = 0, farZ = profile[0]!;
                  for (let k = 0; k < profile.length; k += 2) {
                    partPoint.set(0, profile[k + 1]!, profile[k]!).applyMatrix4(object.matrixWorld);
                    boxClip.set(partPoint.x, partPoint.y, partPoint.z, 1).applyMatrix4(boxViewProjection);
                    if (boxClip.w <= 0.2) continue;
                    const y = (boxClip.y / boxClip.w * 0.5 + 0.5) * size.y;
                    if (y > top) { top = y; topZ = profile[k]!; }
                    bottom = Math.min(bottom, y);
                    // The far end of the patch: the master's smallest y.
                    if (v[1] * profile[k]! < v[1] * farZ) farZ = profile[k]!;
                  }
                  if (Math.abs(topZ - farZ) > 0.03) top -= 1;
                  const rows = top - bottom;
                  if (rows >= (sampled ? 2 : 3) && rows < 3 * (EMBLEM_ROWS + 2)) {
                    const drawn = THREE.MathUtils.clamp(EMBLEM_ROWS + 2, rows, rows * EMBLEM_TALLEST);
                    rim.w = 2 * rimRadius / drawn;
                    linesUniforms.carEmblemFrame.value[i]!.set(top, emblemCentre.x, ay / ax, 0);
                  }
                }
              }
            }
          }
        }
      }
    }
    // The lamp heads nearest the camera (the glass mirrors those just ahead of the car).
    const heads = deps.lampHeads, lamps = linesUniforms.carStreetLamp.value;
    for (const lamp of lamps) lamp.set(0, 0, 0, 0);
    if (!glassOn || !heads) return;
    cameraPosition.setFromMatrixPosition(frame.camera.matrixWorld);
    lampPicked.fill(Infinity);
    for (let k = 0; k < heads.count; k++) {
      const head = heads.positions[k]!, level = heads.level[k] ?? 1;
      if (!(level > 0.05)) continue;
      const d = (head.x - cameraPosition.x) ** 2 + (head.y - cameraPosition.y) ** 2 + (head.z - cameraPosition.z) ** 2;
      // Insertion into the nearest CAR_STREET_LAMPS.
      let slot = -1;
      for (let j = 0; j < CAR_STREET_LAMPS; j++) if (d < lampPicked[j]!) { slot = j; break; }
      if (slot < 0) continue;
      for (let j = CAR_STREET_LAMPS - 1; j > slot; j--) { lampPicked[j] = lampPicked[j - 1]!; lamps[j]!.copy(lamps[j - 1]!); }
      lampPicked[slot] = d; lamps[slot]!.set(head.x, head.y, head.z, level);
    }
  };
  let taillightsOn = true;
  const tailLocal = new THREE.Vector3(), tailWorld = new THREE.Vector3(), tailClip = new THREE.Vector4();
  const tailNormal = new THREE.Vector3(), cameraPosition = new THREE.Vector3(), tailViewProjection = new THREE.Matrix4();
  /** Projects each car's taillight pair (the TailightFrame box halves) into art cells, once per frame. */
  const projectTaillights = (frame: PixelArtFrame) => {
    const size = frame.uniforms.artSize.value;
    tailViewProjection.multiplyMatrices(frame.camera.projectionMatrix, frame.camera.matrixWorldInverse);
    cameraPosition.setFromMatrixPosition(frame.camera.matrixWorld);
    for (let i = 0; i < MAX_MOVERS; i++) {
      const state = linesUniforms.carTailState.value[i]!, tail = linesUniforms.carTail.value[i]!;
      const object = movers.objects[i], lo = features.tailMin[i]!, hi = features.tailMax[i]!;
      state.set(0, 0, 0, 0);
      if (!taillightsOn || !object || movers.max[i]!.w < 0.5 || lo.w < 0.5) continue;
      // The rear face is the box's z extreme farther from the car's origin.
      const rear = Math.abs(lo.z) > Math.abs(hi.z) ? lo.z : hi.z;
      const y = 0.5 * (lo.y + hi.y), inset = 0.18 * (hi.x - lo.x);
      tailNormal.set(0, 0, Math.sign(rear) || 1).transformDirection(object.matrixWorld);
      let depth = 0, ok = true;
      for (let side = 0; side < 2 && ok; side++) {
        tailLocal.set(side === 0 ? lo.x + inset : hi.x - inset, y, rear);
        tailWorld.copy(tailLocal).applyMatrix4(object.matrixWorld);
        if (side === 0 && tailNormal.x * (cameraPosition.x - tailWorld.x) + tailNormal.y * (cameraPosition.y - tailWorld.y)
          + tailNormal.z * (cameraPosition.z - tailWorld.z) <= 0) { ok = false; break; }
        tailClip.set(tailWorld.x, tailWorld.y, tailWorld.z, 1).applyMatrix4(tailViewProjection);
        if (tailClip.w <= 0.2) { ok = false; break; }
        const x = (tailClip.x / tailClip.w * 0.5 + 0.5) * size.x, yy = (tailClip.y / tailClip.w * 0.5 + 0.5) * size.y;
        if (side === 0) tail.set(x, yy, tail.z, tail.w); else tail.set(tail.x, tail.y, x, yy);
        depth += 0.5 * tailClip.w;
      }
      if (!ok) continue;
      // Round 21: each lamp's half width in cells and how far its centre lies outside the pair's point (the
      // measured lens; else a third of the frame, no shift) for the bloom, and the lamp state (1 lit, +1 braking,
      // +2 smoked lenses) from the car model (asset-car.ts, period-cars/model.ts).
      const lens = features.parts[i]?.lens ?? null;
      const cells = size.y / (2 * Math.tan(THREE.MathUtils.degToRad((frame.camera as THREE.PerspectiveCamera).fov ?? 50) / 2) * Math.max(depth, 0.5));
      const halfX = 0.5 * (lens ? lens.outer - lens.inner : 0.3 * (hi.x - lo.x)) * cells;
      const shift = lens ? (0.5 * (lens.inner + lens.outer) - (0.5 * (hi.x - lo.x) - inset)) * cells : 0;
      const lamp = object.userData.tailLamp as { braking?: boolean; smoked?: boolean } | undefined;
      state.set(depth, 1 + (lamp?.braking ? 1 : 0) + (lamp?.smoked ? 2 : 0), halfX, shift);
    }
  };
  let platesOn = true, rearPlate = false;
  const plateHeld = new Float32Array(MAX_MOVERS * 4), plateKnown = new Uint8Array(MAX_MOVERS);
  const plateCorner = new THREE.Vector3(), plateClip = new THREE.Vector4(), plateNormal = new THREE.Vector3();
  /**
   * Each car's rear plate as a rectangle of whole cells (refine round 3): the
   * LicensePlate box's rear face projected into cells, each edge held until
   * the projection leaves it by 0.75 cell, so the plate keeps its shape under
   * sub-cell motion. Allocation-free; after the mover slots updated.
   */
  const projectPlates = (frame: PixelArtFrame) => {
    const size = frame.uniforms.artSize.value;
    tailViewProjection.multiplyMatrices(frame.camera.projectionMatrix, frame.camera.matrixWorldInverse);
    cameraPosition.setFromMatrixPosition(frame.camera.matrixWorld);
    for (let i = 0; i < MAX_MOVERS; i++) {
      const rect = plateRect.value[i]!, state = plateState.value[i]!;
      const object = movers.objects[i], lo = features.plateMin[i]!, hi = features.plateMax[i]!;
      let ok = platesOn && !!object && movers.max[i]!.w > 0.5 && lo.w > 0.5;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, depth = 0;
      if (ok) {
        const rear = Math.abs(lo.z) > Math.abs(hi.z) ? lo.z : hi.z;
        plateNormal.set(0, 0, Math.sign(rear) || 1).transformDirection(object!.matrixWorld);
        for (let c = 0; c < 4 && ok; c++) {
          // The feature mask's 5 cm reach around the plate box (its round-2 size).
          plateCorner.set(c & 1 ? hi.x + 0.05 : lo.x - 0.05, c & 2 ? hi.y + 0.05 : lo.y - 0.05, rear).applyMatrix4(object!.matrixWorld);
          if (c === 0 && plateNormal.x * (cameraPosition.x - plateCorner.x) + plateNormal.y * (cameraPosition.y - plateCorner.y)
            + plateNormal.z * (cameraPosition.z - plateCorner.z) <= 0) { ok = false; break; }
          plateClip.set(plateCorner.x, plateCorner.y, plateCorner.z, 1).applyMatrix4(tailViewProjection);
          if (plateClip.w <= 0.2) { ok = false; break; }
          const x = (plateClip.x / plateClip.w * 0.5 + 0.5) * size.x, y = (plateClip.y / plateClip.w * 0.5 + 0.5) * size.y;
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
          depth += 0.25 * plateClip.w;
        }
        // Half a cell of frame on every side, as the feature mask grows the
        // plate box (the plate keeps its round-2 size); too small to draw as a
        // rectangle (a distant car) or off screen: none.
        x0 -= 0.5; y0 -= 0.5; x1 += 0.5; y1 += 0.5;
        ok = ok && x1 - x0 >= 2 && y1 - y0 >= 1.5 && x1 > 0 && y1 > 0 && x0 < size.x && y0 < size.y;
      }
      if (!ok) { plateKnown[i] = 0; rect.set(0, 0, 0, 0); state.set(0, 0, 0, 0); continue; }
      const b = i * 4, fresh = !plateKnown[i];
      if (fresh || Math.abs(x0 - plateHeld[b]!) > 0.75) plateHeld[b] = Math.round(x0);
      if (fresh || Math.abs(y0 - plateHeld[b + 1]!) > 0.75) plateHeld[b + 1] = Math.round(y0);
      if (fresh || Math.abs(x1 - plateHeld[b + 2]!) > 0.75) plateHeld[b + 2] = Math.round(x1);
      if (fresh || Math.abs(y1 - plateHeld[b + 3]!) > 0.75) plateHeld[b + 3] = Math.round(y1);
      if (plateHeld[b + 2]! <= plateHeld[b]!) plateHeld[b + 2] = plateHeld[b]! + 1;
      if (plateHeld[b + 3]! <= plateHeld[b + 1]!) plateHeld[b + 3] = plateHeld[b + 1]! + 1;
      plateKnown[i] = 1;
      rect.set(plateHeld[b]!, plateHeld[b + 1]!, plateHeld[b + 2]!, plateHeld[b + 3]!);
      state.set(depth, 1, 0, 0);
    }
  };
  const carSingleSample = { value: false };
  const directMaterial = stageMaterial('SORA pixel-art car ids', shared, MASK_DIRECT_FRAGMENT, { ...boxes, carSingleSample });
  const maskMaterial = stageMaterial('SORA pixel-art car mask', shared, MASK_FRAGMENT, maskUniforms);
  if (deps.directDepth) {
    directMaterial.defines.CAR_DEPTH_OUTPUT = 1;
    directMaterial.defines.CAR_MASK_BOUNDS = maskMaterial.defines.CAR_MASK_BOUNDS = 1;
  }
  const paintMaterial = stageMaterial('SORA pixel-art car paint', shared, PAINT_FRAGMENT, paintUniforms);
  const toneMaterial = stageMaterial('SORA pixel-art car tone', shared, TONE_FRAGMENT, toneUniforms);
  /*
   * Round 27 (carPlateSerial 2, the real picture's car layer only): plateCompact's small-plate serial is written into the
   * car lines' programs only when the option asks for it, so the pixel picture compiles its programs' text unchanged
   * (an inactive branch still moved the pixel picture's pixels once, with the street people's).
   */
  // At the distance where the layer resolves the registration in car space,
  // the held screen rectangle can include the bumper or part of a lamp.
  // Only the physical plate mask may borrow its ink. Keep the whole rectangle
  // for distant plates whose projected corners fall between cells.
  const smallPlates = (text: string) => text
    .replace('if (onPlate == 1) {', 'if (onPlate == 1 && (feature == 2 || carPlateRect[id - 1].z - carPlateRect[id - 1].x <= 14.)) {')
    .replace(PLATE_SMALL_ANCHOR, PLATE_SMALL_ANCHOR.split('\n')[0] + '\n' + PLATE_SMALL_GLSL
      + PLATE_SMALL_ANCHOR.slice(PLATE_SMALL_ANCHOR.indexOf('\n') + 1));
  const linesMaterial = stageMaterial('SORA pixel-art car lines', shared,
    `${LINES_FRAGMENT}
void main() { drawCarLines(); if (artCarId(artCell()) == 0) carBloomOutside(); }`, linesUniforms);
  // The car mask partitions these adjacent passes: each shader writes exclusively on its side.
  const combinedMaterial = deps.glints && stageMaterial('SORA pixel-art car lines and glints', shared, /* glsl */ `
${LINES_FRAGMENT}
${GLINTS_GLSL}
void main() {
  if (artCarId(artCell()) > 0) drawCarLines();
  else { drawStreetGlints(); carBloomOutside(); }
}`, { ...linesUniforms, ...deps.glints });
  const linesText = [linesMaterial.fragmentShader, combinedMaterial ? combinedMaterial.fragmentShader : ''];
  let glassReach = CAR_DEFAULTS.carGlassReach;
  let paintRan = false;

  function renderMask(frame: PixelArtFrame, linework = true) {
    // Both paths need the feature boxes and continuous plate tracking.
    // Only the illustrated lines read the fitted lenses, glass and emblem.
    features.update(rearPlate, linework);
    projectPlates(frame);
    if (linework) projectParts(frame);
    if (deps.directDepth) projectCarBoxes(frame, true);
    frame.draw(directMaterial, directTarget);
    if (carSingleSample.value) {
      shared.resolvedData.value = directTarget.textures[1]!;
      shared.artSignedDepth.value = true;
    }
    frame.draw(maskMaterial, maskTarget);
    shared.cars.value = maskTarget.texture;
    shared.artCarsReady.value = 1;
  }

  const mask: PixelArtStage = {
    name: 'carMask', enabled: true,
    setSize(grid: PixelArtGrid) {
      for (const target of [directTarget, maskTarget, paintTarget, linesTarget]) target.setSize(grid.artWidth, grid.artHeight);
      const scale = grid.artHeight / 315;
      maskUniforms.carReach.value.set(Math.max(4, Math.round(glassReach * scale)), Math.max(2, Math.round(glassReach * 0.5 * scale)));
    },
    beginFrame() { shared.artCarsReady.value = 0; paintRan = false; },
    render: renderMask,
    dispose() {
      directMaterial.dispose(); maskMaterial.dispose();
      for (const target of [directTarget, maskTarget, paintTarget, linesTarget]) target.dispose();
    },
  };
  const paint: PixelArtStage = {
    name: 'carPaint', enabled: true,
    setSize() { /* sized by the mask stage */ },
    render(frame) {
      if (shared.artCarsReady.value < 0.5) return;
      paintUniforms.carGradedIn.value = frame.uniforms.graded.value;
      // Distant cars' tone pairs, one per car, against last frame's.
      paintFrame++;
      projectCarBoxes(frame);
      const write = toneTargets[toneIndex], read = toneTargets[1 - toneIndex];
      toneUniforms.carTonePrevious.value = read.texture;
      toneUniforms.carToneValid.value = toneFrame === paintFrame - 1 ? 1 : 0;
      frame.draw(toneMaterial, write);
      paintUniforms.carTone.value = write.texture;
      toneIndex = 1 - toneIndex;
      toneFrame = paintFrame;
      frame.draw(paintMaterial, paintTarget);
      frame.uniforms.graded.value = paintTarget.texture;
      paintRan = true;
    },
    dispose() { paintMaterial.dispose(); toneMaterial.dispose(); for (const target of toneTargets) target.dispose(); },
  };
  function renderLines(frame: PixelArtFrame, material: THREE.RawShaderMaterial) {
    projectTaillights(frame);
    // Material edges are judged on the grade before carPaint flattened it;
    // carPaint's glint flags (graded alpha) exist only when it ran.
    linesUniforms.carGradedSource.value = paintRan ? paintUniforms.carGradedIn.value : frame.uniforms.graded.value;
    linesUniforms.carPaintOn.value = paintRan ? 1 : 0;
    // The tone pass (carPaint) wrote this frame's held plate steps.
    linesUniforms.carTone.value = paintUniforms.carTone.value;
    linesUniforms.carToneReady.value = paintRan ? 1 : 0;
    frame.draw(material, linesTarget);
    frame.uniforms.image.value = linesTarget.textures[0]!;
    frame.uniforms.marks.value = linesTarget.textures[1]!;
  }
  const lines: PixelArtStage = {
    name: 'carLines', enabled: true,
    setSize() { /* sized by the mask stage */ },
    render(frame) {
      if (shared.artCarsReady.value < 0.5) return;
      renderLines(frame, linesMaterial);
    },
    dispose() { linesMaterial.dispose(); combinedMaterial?.dispose(); },
  };

  return {
    stages: { mask, paint, lines },
    renderLinearMask(frame, singleSample) {
      // Only carPaint and carLines need glass over another car's opaque
      // cells. Keep the enclosure search on unowned cells for window depth.
      const over = maskUniforms.carGlassOver;
      const saved = over.value;
      over.value = 0;
      carSingleSample.value = singleSample && !!deps.directDepth;
      try { renderMask(frame, false); } finally { over.value = saved; carSingleSample.value = false; }
    },
    renderLinesWithGlints(frame) {
      if (!combinedMaterial || shared.artCarsReady.value < 0.5 || deps.key.lineSkipCars.value <= 0.5) return false;
      renderLines(frame, combinedMaterial);
      return true;
    },
    configure(o) {
      mask.enabled = o.carMask > 0;
      paint.enabled = mask.enabled && o.carPaint > 0;
      lines.enabled = mask.enabled && o.carLines > 0;
      deps.key.lineSkipCars.value = lines.enabled ? 1 : 0;
      boxes.carPad.value.set(Math.max(0, o.carPadMetres), Math.max(0, o.carPadCells));
      if (o.carGlassReach !== glassReach) {
        glassReach = Math.max(1, o.carGlassReach);
        const size = maskTarget.height;
        if (size > 1) {
          const scale = size / 315;
          maskUniforms.carReach.value.set(Math.max(4, Math.round(glassReach * scale)), Math.max(2, Math.round(glassReach * 0.5 * scale)));
        }
      }
      // A negative amplitude leaves the band field on car cells untouched (glsl.ts).
      (deps.band.carBandStreaks!.value as THREE.Vector3).set(o.carBand > 0 ? Math.max(0, o.carStreakAmount) : -1,
        o.carStreakStart, Math.max(o.carStreakFull, o.carStreakStart + 1e-3));
      paintUniforms.carSmooth.value.set(o.carSmoothL, o.carSmoothAB);
      paintUniforms.carLobe.value.set(o.carLobeKnee, THREE.MathUtils.clamp(o.carLobeKeep, 0, 1), o.carGlintRise);
      paintUniforms.carCrimson.value = o.carCrimson;
      paintUniforms.carGlass.value.set(o.carGlassFloor, o.carGlassKeep, o.carGlassChroma, o.carGlassMax);
      linesUniforms.carGlassMax.value = o.carGlassMax;
      paintUniforms.carEmitter.value = linesUniforms.carEmitter.value = o.emitterThreshold;
      linesUniforms.carEdge.value.set(o.carEdgeStart, Math.max(o.carEdgeFull, o.carEdgeStart + 1e-3), o.carEdgeAB, o.carEdgeMinFill);
      linesUniforms.carHaze.value.set(o.carHazeStart, Math.max(o.carHazeEnd, o.carHazeStart + 1));
      linesUniforms.carRim.value.set(o.carRimKeep, o.carRimMinFill, o.carEdgeBeadKeep);
      linesUniforms.carEdgeLit.value = o.carEdgeLit;
      carFar.value.set(o.carFarStart, Math.max(o.carFarStart + 1, o.carFarFull), Math.max(0, o.carFarContrast), Math.max(0, o.carMarksFar));
      paintUniforms.carHueLock.value = Math.max(0, o.carHueLock) * Math.PI / 180;
      taillightsOn = o.carTaillights > 0;
      platesOn = o.carPlateHold > 0;
      rearPlate = o.carRearPlate > 0;
      toneUniforms.carPlateStepHold.value = platesOn ? Math.max(0, o.carPlateStepHold) : -1;
      linesUniforms.carLampFlat.value = o.carLampFlat > 0 ? 1 : 0;
      linesUniforms.carBrakeLamps.value = THREE.MathUtils.clamp(o.carBrakeLamps, 0, 1);
      linesUniforms.carPlateShade.value = o.carPlateShade > 0 ? 1 : 0;
      paintUniforms.carPanelShade.value = Math.max(0, o.carPanelShade);
      paintUniforms.carGlassTint.value = THREE.MathUtils.clamp(o.carGlassTint, 0, 1);
      maskUniforms.carGlassOver.value = o.carGlassOver > 0 ? 1 : 0;
      linesUniforms.carEdgeSteady.value = o.carEdgeSteady > 0 ? 1 : 0;
      // Round 21.
      const relief = THREE.MathUtils.clamp(o.carLampRelief, 0, 1), glass = THREE.MathUtils.clamp(o.carRearGlassDetail, 0, 1);
      glassOn = glass > 0; emblemOn = o.carEmblemCrisp > 0; emblemRows = o.carEmblemTall > 0 ? 1 : 0; emblemSampleAll = o.carEmblemCrisp >= 2;
      partsOn = relief > 0 || o.carLampHalo > 0 || glassOn || emblemOn;
      linesUniforms.carParts.value.set(relief, glass, emblemOn ? 1 : 0, Math.max(0, o.carLampHalo));
      linesUniforms.carPartScene.value.z = o.carPlateSerial >= 2 ? 2 : o.carPlateSerial > 0 ? 1 : 0;
      [linesMaterial, combinedMaterial].forEach((material, i) => {
        if (!material) return;
        const text = o.carPlateSerial >= 2 ? smallPlates(linesText[i]!) : linesText[i]!;
        if (material.fragmentShader !== text) { material.fragmentShader = text; material.needsUpdate = true; }
      });
      linesUniforms.carPartScene.value.w = THREE.MathUtils.clamp(o.carFarParts, 0, 1);
      farParts = o.carFarParts > 0.25;
      paintUniforms.carGlassDepth.value = glass;
      (deps.band.carFarBand!.value as THREE.Vector2).set(o.carFarStart, Math.max(o.carFarStart + 1, o.carFarFull));
    },
    setMoverColour(slot, hex) {
      if (!(slot >= 0 && slot < MAX_MOVERS) || liveryHex[slot] === hex) return;
      liveryHex[slot] = hex;
      const livery = paintUniforms.carLivery.value[slot]!;
      const ramp = typeof hex === 'string' ? liveryRampFor(palette, hex) : null;
      if (!ramp || ramp.length === 0) { livery.w = 0; return; }
      const [L, a, b] = oklabFromHex(hex);
      livery.set(L, a, b, 1);
      for (let k = 0; k < CAR_RAMP_STEPS; k++) paintUniforms.carRamp.value[slot * CAR_RAMP_STEPS + k] = ramp[Math.min(k, ramp.length - 1)]!;
    },
    setWetness(wetness, rainLevel) {
      // Drops stand on the glass in rain, and with the road's wetness as the paint's do (surfaces.ts carDrop).
      const soaked = Number.isFinite(wetness) ? THREE.MathUtils.clamp((wetness - 0.3) / 0.55, 0, 1) : 0;
      rain = Math.max(Number.isFinite(rainLevel) ? THREE.MathUtils.clamp(rainLevel, 0, 1) : 0, soaked);
      linesUniforms.carPartScene.value.x = rain;
    },
    setNight(night) { linesUniforms.carPartScene.value.y = Number.isFinite(night) ? THREE.MathUtils.clamp(night, 0, 1) : 0; },
  };
}

/** Round 21: a rear lens (one side), the rear glass and the roof emblem of a car, in its own frame. */
export interface CarPartShapes {
  /** One side's rear lens: inner and outer |x|, bottom and top y. */
  lens: { inner: number; outer: number; bottom: number; top: number } | null;
  /** The rear glass: its top centre, the unit vector down its slope, its length down the slope and half widths at top and bottom. */
  glass: { top: THREE.Vector3; slope: THREE.Vector3; length: number; halfTop: number; halfBottom: number } | null;
  /**
   * The roof emblem: master-circle x and y (y down; EMBLEM_MARK) as a x + b z + c of the car-local point, above `floor`
   * (local y); `rim` the roundel's radius in those units, `profile` the roof along the car's centre line (z, y pairs).
   */
  emblem: { u: [number, number, number]; v: [number, number, number]; floor: number; top: number; rim: number; profile: Float32Array } | null;
}

/**
 * Round 21: the parts' shapes from a car's meshes (once per object), in the frame `toCar` maps each mesh into.
 *  - lens: the 'LampCovers', 'Indicator' and 'Reverse' vertices at the taillight frame's end of the car, one side;
 *  - glass: the 'Windows' triangles facing the rear and the sky in the rear third of the glazing's box (`cabin`; the
 *    instrument glass faces the same way), their area-weighted plane and extent;
 *  - emblem: the roof patch of the mesh whose map is the SORA roundel (sora-emblem.ts), its decal uv fitted to the
 *    car-local x and z by least squares (a decal projects along the vertical), turned into the master circle's frame.
 */
export function measureCarParts(object: THREE.Object3D, tail: THREE.Box3 | null, cabin: THREE.Box3 | null = null): CarPartShapes {
  const inverse = new THREE.Matrix4().copy(object.matrixWorld).invert(), toCar = new THREE.Matrix4();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), normal = new THREE.Vector3(), edge = new THREE.Vector3();
  const rear = tail ? Math.sign(tail.min.z + tail.max.z) || -1 : -1;
  // The rear screen lies behind the middle of the glazing by at least a sixth of its length.
  const cabinMiddle = cabin ? (cabin.min.z + cabin.max.z) / 2 : 0, cabinReach = cabin ? (cabin.max.z - cabin.min.z) / 6 : 0.4;
  const lens = { inner: Infinity, outer: -Infinity, bottom: Infinity, top: -Infinity };
  const glassNormal = new THREE.Vector3(), glassCentre = new THREE.Vector3(), glassPoints: number[] = [];
  let glassArea = 0;
  // Roof emblem fit: sums for u, v = a x + b z + c.
  const roof: number[] = [];
  let roofTop = -Infinity, ring = 0.1;
  object.traverse(child => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || !mesh.visible) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!position) return;
    toCar.multiplyMatrices(inverse, mesh.matrixWorld);
    const names = materials.map(material => material?.name ?? '');
    if (tail && names.some(name => name === 'LampCovers' || name === 'Indicator' || name === 'Reverse')) {
      for (let i = 0; i < position.count; i++) {
        a.fromBufferAttribute(position, i).applyMatrix4(toCar);
        if (a.z < tail.min.z - 0.12 || a.z > tail.max.z + 0.12 || a.y < tail.min.y - 0.1 || a.y > tail.max.y + 0.1) continue;
        const x = Math.abs(a.x);
        lens.inner = Math.min(lens.inner, x); lens.outer = Math.max(lens.outer, x);
        lens.bottom = Math.min(lens.bottom, a.y); lens.top = Math.max(lens.top, a.y);
      }
    }
    if (names.includes('Windows')) {
      const index = mesh.geometry.index;
      // Preserve the round-23 fit over the packed levels when enabled and the original plane when off.
      const count = index && !(CAR_DETAIL.value > 0) ? originalIndexCount(index) : index?.count ?? position.count;
      for (let i = 0; i + 2 < count; i += 3) {
        a.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(toCar);
        b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1).applyMatrix4(toCar);
        c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2).applyMatrix4(toCar);
        normal.copy(b).sub(a).cross(edge.copy(c).sub(a));
        const area = normal.length() / 2;
        if (area < 1e-7) continue;
        normal.divideScalar(area * 2);
        // The rear screen's outer face: toward the rear and the sky, not a side window.
        if (normal.z * rear < 0.2 || normal.y < 0.2 || Math.abs(normal.x) > 0.35) continue;
        if (((a.z + b.z + c.z) / 3 - cabinMiddle) * rear < cabinReach) continue;
        glassNormal.addScaledVector(normal, area); glassArea += area;
        glassCentre.addScaledVector(a, area / 3).addScaledVector(b, area / 3).addScaledVector(c, area / 3);
        glassPoints.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      }
    }
    const map = (materials[0] as THREE.MeshStandardMaterial | undefined)?.map;
    const uv = mesh.geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
    if (map?.name === 'SORA emblem roundel' && uv) {
      if (typeof map.userData?.ring === 'number') ring = map.userData.ring;
      for (let i = 0; i < position.count; i++) {
        a.fromBufferAttribute(position, i).applyMatrix4(toCar);
        roof.push(a.x, a.y, a.z, uv.getX(i), uv.getY(i));
        roofTop = Math.max(roofTop, a.y);
      }
    }
  });
  const shapes: CarPartShapes = { lens: null, glass: null, emblem: null };
  if (lens.outer - lens.inner > 0.05 && lens.top - lens.bottom > 0.02) shapes.lens = lens;
  if (glassArea > 0.05) {
    glassNormal.normalize(); glassCentre.divideScalar(glassArea);
    // Down the slope: in the glass's plane, across the car's x axis, toward the ground.
    const slope = new THREE.Vector3(0, -glassNormal.z, glassNormal.y).normalize();
    if (slope.y > 0) slope.negate();
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < glassPoints.length; i += 3) {
      const t = (glassPoints[i]! - glassCentre.x) * slope.x + (glassPoints[i + 1]! - glassCentre.y) * slope.y + (glassPoints[i + 2]! - glassCentre.z) * slope.z;
      low = Math.min(low, t); high = Math.max(high, t);
    }
    const length = high - low;
    let halfTop = 0, halfBottom = 0;
    for (let i = 0; i < glassPoints.length; i += 3) {
      const t = ((glassPoints[i]! - glassCentre.x) * slope.x + (glassPoints[i + 1]! - glassCentre.y) * slope.y + (glassPoints[i + 2]! - glassCentre.z) * slope.z - low) / length;
      if (t < 0.25) halfTop = Math.max(halfTop, Math.abs(glassPoints[i]!));
      if (t > 0.75) halfBottom = Math.max(halfBottom, Math.abs(glassPoints[i]!));
    }
    if (length > 0.15 && halfTop > 0.1 && halfBottom > 0.1) {
      const top = glassCentre.clone().addScaledVector(slope, low); top.x = 0;
      shapes.glass = { top, slope, length, halfTop, halfBottom };
    }
  }
  if (roof.length) {
    // Least squares over the roof patch (the bonnet's emblem lies well below it).
    const profile: number[] = [];
    let n = 0, sx = 0, sz = 0, sxx = 0, sxz = 0, szz = 0, su = 0, sxu = 0, szu = 0, sv = 0, sxv = 0, szv = 0, floor = Infinity;
    for (let i = 0; i < roof.length; i += 5) {
      const x = roof[i]!, y = roof[i + 1]!, z = roof[i + 2]!, u = roof[i + 3]!, v = roof[i + 4]!;
      if (y < roofTop - 0.2) continue;
      n++; sx += x; sz += z; sxx += x * x; sxz += x * z; szz += z * z; su += u; sxu += x * u; szu += z * u; sv += v; sxv += x * v; szv += z * v;
      floor = Math.min(floor, y);
      if (Math.abs(x) < 0.08 && profile.length < 192) profile.push(z, y);
    }
    const normalEquations = new THREE.Matrix3().set(sxx, sxz, sx, sxz, szz, sz, sx, sz, n);
    const solvable = Math.abs(normalEquations.determinant()) > 1e-9;
    if (solvable) normalEquations.invert();
    const solve = (r0: number, r1: number, r2: number): [number, number, number] | null =>
      solvable ? new THREE.Vector3(r0, r1, r2).applyMatrix3(normalEquations).toArray() as [number, number, number] : null;
    const u = n >= 3 ? solve(sxu, szu, su) : null, v = n >= 3 ? solve(sxv, szv, sv) : null;
    if (u && v) {
      // Texture uv to the master circle (its radius is 1 - ring of the roundel's; the canvas's y runs down).
      const k = 1 / (1 - THREE.MathUtils.clamp(ring, 0, 0.5));
      shapes.emblem = { u: [u[0] * k, u[1] * k, (u[2] - 0.5) * k + 0.5], v: [-v[0] * k, -v[1] * k, (0.5 - v[2]) * k + 0.5], floor: floor - 0.03, top: roofTop, rim: 0.5 * k, profile: Float32Array.from(profile) };
    }
  }
  return shapes;
}

/**
 * Lamp and plate boxes of each mover slot in the car's own frame, measured
 * once per object from the model's named meshes ('LicensePlate',
 * 'TailightFrame' and the 'Windows' glazing, whose box is the cabin, in the
 * detailed AE86). Models without them (the procedural fleet) get none, and
 * are drawn from colour structure alone.
 */
export function createCarFeatures(movers: MoverSlots) {
  const slots = () => Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4());
  const plateMin = slots(), plateMax = slots(), tailMin = slots(), tailMax = slots(), cabinMin = slots(), cabinMax = slots();
  const known = new WeakMap<THREE.Object3D, { plate: THREE.Box3 | null; rearPlate: THREE.Box3 | null; tail: THREE.Box3 | null; cabin: THREE.Box3 | null;
    parts: [CarPartShapes?, CarPartShapes?] }>();
  const parts: (CarPartShapes | null)[] = new Array(MAX_MOVERS).fill(null);
  const names = ['LicensePlate', 'TailightFrame', 'Windows'];
  const inverse = new THREE.Matrix4(), relative = new THREE.Matrix4(), box = new THREE.Box3();
  const measure = (object: THREE.Object3D) => {
    let entry = known.get(object);
    if (entry) return entry;
    const plate = new THREE.Box3(), tail = new THREE.Box3(), cabin = new THREE.Box3(), rearPlate = new THREE.Box3();
    inverse.copy(object.matrixWorld).invert();
    object.traverse(child => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const name = materials.map(material => material?.name ?? '').find(n => names.includes(n));
      if (!name) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      box.copy(mesh.geometry.boundingBox!).applyMatrix4(relative.multiplyMatrices(inverse, mesh.matrixWorld));
      (name === 'LicensePlate' ? plate : name === 'Windows' ? cabin : tail).union(box);
      // The rear-most plate mesh (the car's frame looks down +z).
      if (name === 'LicensePlate' && (rearPlate.isEmpty() || box.max.z + box.min.z < rearPlate.max.z + rearPlate.min.z)) rearPlate.copy(box);
    });
    entry = { plate: plate.isEmpty() ? null : plate, rearPlate: rearPlate.isEmpty() ? null : rearPlate, tail: tail.isEmpty() ? null : tail,
      cabin: cabin.isEmpty() ? null : cabin, parts: [] };
    known.set(object, entry);
    return entry;
  };
  const write = (min: THREE.Vector4, max: THREE.Vector4, from: THREE.Box3 | null) => {
    if (!from) { min.w = max.w = 0; return; }
    min.set(from.min.x, from.min.y, from.min.z, 1); max.set(from.max.x, from.max.y, from.max.z, 1);
  };
  return {
    plateMin, plateMax, tailMin, tailMax, cabinMin, cabinMax,
    /** Round 21: each slot's lens, rear glass and roof emblem in the car's own frame (null: inactive slot). */
    parts: parts as readonly (CarPartShapes | null)[],
    /** After the mover slots updated this frame (matrixWorld current); `rear`: the rear plate's box alone (carRearPlate). */
    update(rear = false, linework = true) {
      const detail = CAR_DETAIL.value > 0 ? 1 : 0;
      for (let i = 0; i < MAX_MOVERS; i++) {
        const object = movers.objects[i];
        const entry = object && movers.max[i]!.w > 0.5 ? measure(object) : null;
        write(plateMin[i]!, plateMax[i]!, (rear ? entry?.rearPlate : entry?.plate) ?? null);
        write(tailMin[i]!, tailMax[i]!, entry?.tail ?? null);
        write(cabinMin[i]!, cabinMax[i]!, entry?.cabin ?? null);
        if (linework && entry && object && !entry.parts[detail]) entry.parts[detail] = measureCarParts(object, entry.tail, entry.cabin);
        parts[i] = entry?.parts[detail] ?? null;
      }
    },
  };
}
