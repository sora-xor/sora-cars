import { pixelArtGrid, type PixelArtGrid } from './grid';
import { PIXEL_PALETTE, oklabFromHex, type PixelPalette } from './palette';

/**
 * 2D race overlays in pixel-art mode (docs/pixel-art-renderer.md, Integration).
 *
 * Rain, splashes, petals, dust and speed lines are drawn by the Canvas race
 * renderers after the 3D frame and before the HUD. When that frame came from
 * the pixel-art renderer they must look drawn on the same art grid: whole art
 * cells, opaque palette entries, no anti-aliased strokes and no alpha blends.
 * The HUD, chapter titles, corner cue and countdown stay crisp at display
 * resolution and never use these helpers.
 */

/** Palette entry nearest to a colour in OKLab, as a CSS `#rrggbb` string. */
export function paletteColour(hex: string, palette: PixelPalette = PIXEL_PALETTE): string {
  const [L, a, b] = oklabFromHex(hex);
  let best = 0, bestDistance = Infinity;
  for (let i = 0; i < palette.size; i++) {
    const d = (palette.oklab[i * 4]! - L) ** 2 + (palette.oklab[i * 4 + 1]! - a) ** 2 + (palette.oklab[i * 4 + 2]! - b) ** 2;
    if (d < bestDistance) { bestDistance = d; best = i; }
  }
  return palette.hex[best]!;
}

const RAIN_PERIWINKLE = paletteColour('#6078b0');
const RAIN_LAVENDER = paletteColour('#90a0d8');
const RAIN_PALE = paletteColour('#c8c8f0');

/**
 * Overlay colours, each snapped to the race palette. Rain follows the measured
 * cutscene streaks (office-window-rain, radio-window-rain-city): periwinkle
 * columns with lavender and pale lavender leading dots nearer the camera, never
 * cyan. Petals, dust and speed lines keep their clean-mode hues.
 */
export const PIXEL_OVERLAY_COLOURS = {
  /** Streak body and leading dot for the far, middle and near rain layers. */
  rainBody: [RAIN_PERIWINKLE, RAIN_PERIWINKLE, RAIN_LAVENDER] as const,
  rainHead: [RAIN_PERIWINKLE, RAIN_LAVENDER, RAIN_PALE] as const,
  splash: RAIN_LAVENDER,
  petals: [paletteColour('#f8c9d9'), paletteColour('#e9aac4'), paletteColour('#fff0dc')] as const,
  /** Wind-blown sakura (atmosphere overlays): pale, mid and deep pink, and cream. */
  blossom: [paletteColour('#f6c0d2'), paletteColour('#e88fb2'), paletteColour('#ffffff'), paletteColour('#f9d8e4')] as const,
  /** Snowflakes in the far, middle and near layers: lavender to moonlit white. */
  snow: [paletteColour('#9ea6d6'), paletteColour('#c9cff0'), paletteColour('#f2f0fa')] as const,
  /** Autumn maple leaves: crimson, vermilion, gold and a deep rust. */
  leaves: [paletteColour('#c8402a'), paletteColour('#e07a2c'), paletteColour('#e8b440'), paletteColour('#8a3a2a')] as const,
  dust: paletteColour('#b7b591'),
  speedLine: paletteColour('#8a7a92'),
  speedLineSurge: paletteColour('#e7cfb2'),
} as const;

let cachedGrid: PixelArtGrid | null = null;

/**
 * The art grid of a race canvas whose current frame the pixel-art renderer
 * drew, or null for clean frames, comparison routes and the compatibility
 * renderer. The grid comes from the canvas backing size, exactly as the pass
 * sizes it, so overlay cells land on the rendered cells.
 */
export function pixelOverlayGrid(canvas: HTMLCanvasElement): PixelArtGrid | null {
  if (canvas.dataset.renderStyle !== 'pixel-art') return null;
  if (cachedGrid?.outputWidth !== canvas.width || cachedGrid.outputHeight !== canvas.height) {
    cachedGrid = pixelArtGrid(canvas.width, canvas.height);
  }
  return cachedGrid;
}

/**
 * Fills whole art cells [x, x + w) x [y, y + h). Coordinates are in cells and
 * floored to the cell that contains them. The context must draw in backing
 * pixels (identity transform); cell edges are rounded the same way the pass
 * places them, so a cell never straddles two rendered cells.
 */
export function fillArtCells(ctx: CanvasRenderingContext2D, grid: PixelArtGrid,
  x: number, y: number, w = 1, h = 1): void {
  const cx = Math.floor(x), cy = Math.floor(y);
  if (cx + w <= 0 || cy + h <= 0 || cx >= grid.artWidth || cy >= grid.artHeight) return;
  const left = Math.round(cx * grid.cellWidth), top = Math.round(cy * grid.cellHeight);
  ctx.fillRect(left, top, Math.round((cx + w) * grid.cellWidth) - left, Math.round((cy + h) * grid.cellHeight) - top);
}

/** Stable [0, 1) hash of two integers (the dash pattern follows its particle). */
function hash01(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d);
  h = Math.imul(h ^ h >>> 12, 0x297a2d39);
  return ((h ^ h >>> 15) >>> 0) / 4294967296;
}

/**
 * A falling rain streak as the cutscenes draw it: a vertical column of single
 * cells, `length` cells long and ending at (x, y), with stable gaps (about one
 * cell in four) so it reads as dashed dots. The leading cell is always drawn,
 * in `head` when given. The fill style is the caller's.
 */
export function rainColumn(ctx: CanvasRenderingContext2D, grid: PixelArtGrid,
  x: number, y: number, length: number, seed: number, head?: string): void {
  const bottom = Math.floor(y);
  for (let k = 1; k < length; k++) if (hash01(seed, k) >= 0.25) fillArtCells(ctx, grid, x, bottom - k);
  if (head) ctx.fillStyle = head;
  fillArtCells(ctx, grid, x, bottom);
}

/**
 * A one-cell line from (x0, y0) to (x1, y1), in cells, drawing every
 * `period`-th cell of its stepping so it reads as a dash of single cells.
 */
export function dashedCellLine(ctx: CanvasRenderingContext2D, grid: PixelArtGrid,
  x0: number, y0: number, x1: number, y1: number, period = 2): void {
  const ax = Math.floor(x0), ay = Math.floor(y0);
  const steps = Math.max(Math.abs(Math.floor(x1) - ax), Math.abs(Math.floor(y1) - ay));
  for (let i = 0; i <= steps; i += period) {
    const t = steps ? i / steps : 0;
    fillArtCells(ctx, grid, ax + Math.round((Math.floor(x1) - ax) * t), ay + Math.round((Math.floor(y1) - ay) * t));
  }
}

const SNOW_LAYERS = [
  { sway: 6, drift: 4, fall: 22 },
  { sway: 10, drift: 7, fall: 38 },
  { sway: 16, drift: 11, fall: 62 },
] as const;
const PETAL_LAYERS = [
  { wind: 10, drift: 16, fall: 14, sway: 6 },
  { wind: 18, drift: 30, fall: 24, sway: 10 },
] as const;
const REAL_SNOW = ['rgba(197,212,255,.44)', 'rgba(197,212,255,.44)', 'rgba(255,237,208,.69)'] as const;
const CLEAN_SNOW = ['rgba(170,178,220,.55)', 'rgba(210,214,240,.7)', 'rgba(246,244,252,.85)'] as const;
const PETAL_COLOURS = {
  leaves: ['#c8402a', '#e07a2c', '#e8b440', '#8a3a2a'],
  blossom: ['#f6c0d2', '#e88fb2', '#ffffff', '#f9d8e4'],
} as const;
const mod = (v: number, n: number) => (v % n + n) % n;

/**
 * Atmosphere particles over a race frame: snowfall, sakura petals or maple
 * leaves on the wind. Presentation only, on the render clock. On a pixel-art frame every
 * particle is whole art cells in palette colours; clean frames draw small
 * rectangles. `width` and `height` are the renderer's logical size;
 * `amount` (0-1) thins the particles toward the edge of a zone.
 */
export function drawAtmosphere(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, width: number, height: number,
  kind: 'snow' | 'blossom' | 'leaves', time: number, wind: number, amount = 1): void {
  if (amount <= 0) return;
  const grid = pixelOverlayGrid(canvas), sx = grid ? grid.artWidth / width : 0, sy = grid ? grid.artHeight / height : 0;
  const illustrated = canvas.dataset.renderStyle === 'real';
  // Adjacent particles can share a style. Keep a separate fill for each so overlaps still accumulate.
  let lastColour = '';
  if (grid) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); }
  if (kind === 'snow') {
    // Three depth layers: far flakes are single dim cells drifting slowly,
    // near ones larger, brighter and faster, all swaying on the wind.
    const count = Math.round(220 * amount), colours = grid ? PIXEL_OVERLAY_COLOURS.snow : illustrated ? REAL_SNOW : CLEAN_SNOW;
    const rotation = -.18 * wind;
    for (let i = 0; i < count; i++) {
      const layer = i % 3, motion = SNOW_LAYERS[layer]!, colour = colours[layer]!;
      const sway = Math.sin(time * (.5 + layer * .2) + i * 1.37) * motion.sway;
      const x = mod(i * 127.1 + time * wind * motion.drift + sway, width + 20) - 10;
      const y = mod(i * 53.7 + time * motion.fall, height + 10) - 5;
      if (lastColour !== colour) ctx.fillStyle = lastColour = colour;
      if (grid) {
        fillArtCells(ctx, grid, x * sx, y * sy, layer === 2 ? 2 : 1, layer === 2 ? 2 : 1);
      } else if (illustrated) {
        // Small flecks catch the streetlight. Leave the distant flakes dim.
        const r = (.34 + .32 * layer) * (1 + .23 * Math.sin(i * 12.8 + time));
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 1.35, rotation, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(Math.round(x), Math.round(y), 1 + layer, 1 + layer);
      }
    }
  } else {
    // Petals ride the wind in gusts and tumble: a two-cell petal turns edge-on.
    // Maple leaves are fewer, heavier and slower, and spin more lazily.
    const leaves = kind === 'leaves', direction = wind < 0 ? -1 : 1;
    const count = Math.round((leaves ? 70 : 150) * amount), pace = leaves ? .7 : 1;
    const colours = grid ? PIXEL_OVERLAY_COLOURS[kind] : PETAL_COLOURS[kind];
    for (let i = 0; i < count; i++) {
      const layer = i % 2, motion = PETAL_LAYERS[layer]!, colour = colours[(i + layer) % 4]!;
      const gust = 1 + .5 * Math.sin(time * .7 + i * .37);
      const x = mod(i * 97.3 + time * direction * (Math.abs(wind) * motion.wind + motion.drift) * gust * pace, width + 30) - 15;
      const y = mod(i * 61.1 + time * motion.fall * pace + Math.sin(time * 2.3 * pace + i) * motion.sway, height + 10) - 5;
      const turn = Math.sin(time * (leaves ? 3.5 : 6) + i * 2.1), w = turn > .3 ? 2 : 1, h = turn < -.3 ? 2 : 1;
      if (lastColour !== colour) ctx.fillStyle = lastColour = colour;
      if (grid) {
        fillArtCells(ctx, grid, x * sx, y * sy, w + layer, h + layer * (turn < 0 ? 1 : 0));
      } else if (illustrated) {
        // The projected width of a turning petal varies continuously, including edge-on.
        const span = (leaves ? 2.35 : 1.42) + .84 * layer;
        ctx.beginPath();
        ctx.ellipse(x, y, span, span * (.13 + .49 * Math.abs(turn)), i + turn * 1.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(Math.round(x), Math.round(y), (w + layer) * 2, h * 2);
      }
    }
  }
  if (grid) ctx.restore();
}
