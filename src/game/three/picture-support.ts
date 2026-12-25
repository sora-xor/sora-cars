import * as THREE from 'three';
import type { Picture } from './graphics';

/**
 * Which race pictures this GPU can draw, probed once per race renderer (round 26, PIPELINE; Codex review #2).
 *
 * A framebuffer whose attachments the browser cannot render into (RGBA16F without `EXT_color_buffer_float` or
 * `EXT_color_buffer_half_float`, RGBA32F without `EXT_color_buffer_float`) does not throw: every draw into it fails
 * with a GL error and the frame comes out black. So each picture's actual attachment layouts are built at 4 x 4 and
 * checked with `checkFramebufferStatus` before the world decides anything by its picture (graphics.ts `racePicture`
 * then falls back: the chosen picture, else pixel, else clean, else none, the 2D compatibility renderer).
 */

type Layout = (renderer: THREE.WebGLRenderer) => THREE.WebGLRenderTarget;

const half = (options: THREE.RenderTargetOptions = {}): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(4, 4, {
  type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  depthBuffer: false, stencilBuffer: false, generateMipmaps: false, samples: 0, ...options,
});
const depthTexture = (): THREE.DepthTexture => new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);

/** The layouts, each mirroring the targets named beside it. */
export const PICTURE_LAYOUTS = {
  /** Linear HDR with a depth buffer: the local reflection probe's cube faces (reflections.ts), every picture. */
  hdrDepth: () => half({ depthBuffer: true }),
  /** Linear HDR multisampled with a resolved depth texture: the cinematic target (cinematic.ts) and the pixel-art scene
   * target (pixel-art/stages.ts createSceneTarget). */
  hdrMultisampled: renderer => half({ depthBuffer: true, depthTexture: depthTexture(), resolveDepthBuffer: true,
    samples: Math.min(4, renderer.capabilities.maxSamples) }),
  /** Full float: the pixel-art pass's anchors, scroll, glow rows (FloatType `artTarget`s). */
  float: () => half({ type: THREE.FloatType }),
  /** The pixel-art cell resolve (pixel-art/stages.ts resolveTarget): RGBA16F, RGBA32F and R8 together. */
  cellResolve: () => {
    const target = half({ type: THREE.FloatType, count: 3 });
    target.textures[0]!.type = THREE.HalfFloatType;
    target.textures[2]!.format = THREE.RedFormat;
    target.textures[2]!.type = THREE.UnsignedByteType;
    return target;
  },
  /** The real picture's world target (real/pass.ts): linear HDR with a sampled depth texture, single sample. */
  hdrDepthTexture: () => half({ depthBuffer: true, depthTexture: depthTexture() }),
  /** The real picture's car layer output (real/car-layer.ts): three RGBA16F attachments. */
  hdrTriple: () => half({ count: 3 }),
  /** The trace's radiance, stationary occlusion and scattered light (real/pass.ts). */
  hdrTrace: () => {
    const target = half({ count: 3 });
    target.textures[1]!.format = THREE.RGFormat;
    return target;
  },
} satisfies Record<string, Layout>;

export type PictureLayout = keyof typeof PICTURE_LAYOUTS;

/** Every layout each picture draws into (the real picture's car layer runs a whole pixel-art pass). */
export const PICTURE_NEEDS: Readonly<Record<Picture, readonly PictureLayout[]>> = {
  clean: ['hdrDepth', 'hdrMultisampled'],
  pixel: ['hdrDepth', 'hdrMultisampled', 'float', 'cellResolve'],
  real: ['hdrDepth', 'hdrMultisampled', 'float', 'cellResolve', 'hdrDepthTexture', 'hdrTriple', 'hdrTrace'],
};

/** Whether the GPU can render into one layout (the target is built, bound, checked and released). */
function complete(renderer: THREE.WebGLRenderer, layout: Layout): boolean {
  const gl = renderer.getContext();
  const previous = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
  let target: THREE.WebGLRenderTarget | null = null;
  try {
    target = layout(renderer);
    renderer.setRenderTarget(target);
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  } catch {
    return false;
  } finally {
    renderer.setRenderTarget(previous, face, level);
    target?.dispose();
    // A layout the driver refused leaves its GL error behind: clear it, so nothing later reports it as its own.
    while (gl.getError() !== gl.NO_ERROR && !gl.isContextLost()) { /* drain */ }
  }
}

/** The layouts the GPU can render into, by name. */
export function probeLayouts(renderer: THREE.WebGLRenderer): Record<PictureLayout, boolean> {
  return Object.fromEntries(Object.entries(PICTURE_LAYOUTS).map(([name, layout]) => [name, complete(renderer, layout)])) as Record<PictureLayout, boolean>;
}

/** The pictures whose every layout the GPU can render into, in the order pixel, clean, real. */
export function picturesFor(layouts: Readonly<Record<PictureLayout, boolean>>): Picture[] {
  return (['pixel', 'clean', 'real'] as const).filter(picture => PICTURE_NEEDS[picture].every(layout => layouts[layout]));
}
