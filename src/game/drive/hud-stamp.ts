/** A small, transparent patch of the race HUD. Rasterize the lettering and
 * its soft shadow once at the display's own pixel scale. Snap the crop, not
 * the contents, so fractional baselines survive the copy. */
export class HudStamp {
  private image?: CanvasRenderingContext2D;
  private key?: string;
  private sx = 0;
  private sy = 0;
  private x = 0;
  private y = 0;

  /** The display has the race canvas transform: scale(sx, sy), no translation. */
  draw(ctx: CanvasRenderingContext2D, sx: number, sy: number, key: string,
    left: number, top: number, width: number, height: number, paint: (out: CanvasRenderingContext2D) => void) {
    const x = Math.floor(left * sx), y = Math.floor(top * sy);
    const w = Math.ceil((left + width) * sx) - x, h = Math.ceil((top + height) * sy) - y;
    let image = this.image;
    if (!image) {
      const element = ctx.canvas.ownerDocument.createElement('canvas');
      const surface = element.getContext('2d', { alpha: true });
      if (!surface) { paint(ctx); return; }
      element.addEventListener('contextrestored', () => { this.key = undefined; });
      image = this.image = surface;
    }
    const canvas = image.canvas;
    if (this.key !== key || sx !== this.sx || sy !== this.sy || this.x !== x || this.y !== y ||
        w !== canvas.width || h !== canvas.height || image.isContextLost?.()) {
      this.key = undefined;
      if (image.isContextLost?.()) { paint(ctx); return; }
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      image.resetTransform();
      image.clearRect(0, 0, w, h);
      image.setTransform(sx, 0, 0, sy, -x, -y);
      image.shadowBlur = ctx.shadowBlur;
      image.shadowOffsetY = ctx.shadowOffsetY;
      image.shadowColor = ctx.shadowColor;
      paint(image);
      this.key = key;
      this.sx = sx; this.sy = sy;
      this.x = x; this.y = y;
    }
    // Cloning the entire canvas state for every stamp retains a copy of
    // its text and paint state until the next browser garbage collection.
    const shadow = ctx.shadowColor;
    const scaled = sx !== 1 || sy !== 1;
    if (scaled) ctx.resetTransform();
    ctx.shadowColor = 'transparent';
    try {
      ctx.drawImage(canvas, x, y);
    } finally {
      ctx.shadowColor = shadow;
      if (scaled) ctx.setTransform(sx, 0, 0, sy, 0, 0);
    }
  }
}
