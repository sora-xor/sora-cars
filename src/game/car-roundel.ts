import { emblemMarkAt } from './three/sora-emblem';

// One small stamp for the Canvas cars, using the wheel enamel's exact
// artwork. Build it on the first visible decal, including on a paused frame.
let stamp: HTMLCanvasElement | undefined;
function roundel() {
  const size = 128, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!, image = ctx.createImageData(size, size);
  const red = [199, 21, 31, 255], white = [255, 253, 247, 255];
  const radius = size / 2, inner = radius * .87;
  for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
    const x = column + .5 - radius, y = row + .5 - radius;
    const r2 = x * x + y * y;
    if (r2 > radius * radius) continue;
    const enamel = r2 < inner * inner && !emblemMarkAt(.5 + x / (2 * inner), .5 + y / (2 * inner));
    image.data.set(enamel ? red : white, (row * size + column) * 4);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export function drawCarRoundel(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.drawImage(stamp ??= roundel(), x - radius, y - radius, radius * 2, radius * 2);
}

type Point = { x: number; y: number };

/** The panel's two projected radii give the inclination and the facing.
 * Skip back faces and marks foreshortened to fewer than five pixels. */
export function projectCarRoundel(ctx: CanvasRenderingContext2D, centre: Point | null, right: Point | null, down: Point | null) {
  if (!centre || !right || !down) return;
  const a = right.x - centre.x, b = right.y - centre.y;
  const c = down.x - centre.x, d = down.y - centre.y;
  if (a * d - b * c <= 2.5 * Math.sqrt(Math.max(a * a + b * b, c * c + d * d))) return;
  ctx.save();
  ctx.transform(a, b, c, d, centre.x, centre.y);
  drawCarRoundel(ctx, 0, 0, 1);
  ctx.restore();
}
