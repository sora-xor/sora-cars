import type { WebGLRenderer } from 'three';

// Keep sRGB on both sides of drawImage. Float storage carries values above
// reference white from the offscreen WebGL world to the visible 2D HUD canvas.
const extended = { alpha: false, colorType: 'float16', toneMapping: { mode: 'extended' } } as CanvasRenderingContext2DSettings;
type HdrCanvas = HTMLCanvasElement & {
  configureHighDynamicRange?(options: { mode: 'extended' | 'default' }): void;
};
type HdrGL = WebGL2RenderingContext & {
  readonly drawingBufferFormat: number;
  drawingBufferStorage(format: number, width: number, height: number): void;
};
const displays = new WeakMap<HTMLCanvasElement, { media: MediaQueryList; legacy: boolean }>();

function supportsExtended(ctx: CanvasRenderingContext2D | null, legacy: boolean): boolean {
  const attrs = ctx?.getContextAttributes?.() as { colorType?: string; toneMapping?: { mode: string } } | undefined;
  return attrs?.colorType === 'float16' && (legacy || attrs.toneMapping?.mode === 'extended');
}

/** The 2D context's storage is fixed by the first getContext, before a race world exists. */
export function raceCanvasContext(canvas: HdrCanvas, overlay = false): CanvasRenderingContext2D | null {
  const media = canvas.ownerDocument?.defaultView?.matchMedia?.('(dynamic-range: high)');
  if (media?.matches) {
    try {
      // Browsers may silently ignore toneMapping. Try a tiny canvas before
      // committing the whole HUD to float16 on a browser that clips highlights.
      const probe = canvas.ownerDocument.createElement('canvas');
      probe.width = probe.height = 1;
      const legacy = !supportsExtended(probe.getContext('2d', extended), false);
      if (!legacy || typeof canvas.configureHighDynamicRange === 'function') {
        const ctx = canvas.getContext('2d', extended);
        if (supportsExtended(ctx, legacy)) displays.set(canvas, { media, legacy });
        if (ctx) return ctx;
      }
    } catch { /* An unsupported context option can throw instead of being ignored. */ }
  }
  // An SDR live race can composite the HUD over the WebGL surface directly.
  // HDR uses the extended 2D surface above for the final display transfer.
  return canvas.getContext('2d', { alpha: overlay });
}

const sdr = { update: (_enabled: boolean) => false, dispose() {} };

/** Called after sizing the world. A normal canvas resize retains the WebGL drawing buffer format. */
export function createHdrDisplay(renderer: WebGLRenderer, output?: HdrCanvas) {
  const display = output && displays.get(output);
  if (!display || !output) return sdr;
  const gl = renderer.getContext() as HdrGL;
  if (typeof gl.drawingBufferStorage !== 'function' || gl.drawingBufferFormat !== gl.RGBA8) return sdr;
  let active = false, failed = false;
  const storage = (format: number) => {
    const width = gl.drawingBufferWidth;
    gl.drawingBufferStorage(format, width, gl.drawingBufferHeight);
    // Chromium caches the first drawImage source, often an 8-bit loading frame.
    // Invalidate that copy on a format change or it clips the new float buffer.
    if (gl.drawingBufferFormat === format) renderer.domElement.width = width;
  };
  const disable = () => {
    if (!active) return;
    active = false;
    if (gl.drawingBufferFormat === gl.RGBA16F && !gl.isContextLost()) storage(gl.RGBA8);
    if (display.legacy) {
      try { output.configureHighDynamicRange!({ mode: 'default' }); }
      catch { /* Some experimental implementations reject both modes. */ }
    }
  };
  return {
    update(enabled: boolean): boolean {
      if (failed || !enabled || !display.media.matches) { disable(); return false; }
      if (gl.isContextLost()) return false;
      if (active && gl.drawingBufferFormat === gl.RGBA16F) return true;
      // Also re-enable the extension when a restored context starts in RGBA8.
      if (gl.getContextAttributes()?.alpha && gl.getExtension('EXT_color_buffer_float')) {
        try {
          storage(gl.RGBA16F);
          active = gl.drawingBufferFormat === gl.RGBA16F;
          if (active && display.legacy) output.configureHighDynamicRange!({ mode: 'extended' });
          if (active) return true;
        } catch { /* A rejected allocation or presentation mode must leave the SDR path usable. */ }
      }
      failed = true;
      disable();
      return false;
    },
    dispose: disable,
  };
}
