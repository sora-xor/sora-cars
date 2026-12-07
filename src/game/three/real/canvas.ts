import { isRealPicture } from '../graphics';

/**
 * The race canvases' backing-pixel cap. The pixel and clean pictures keep their ~1080p (2.07 MP) bound; the real
 * picture presents at the display's own size (Retina included, up to 4K), because its world target is sized and scaled
 * independently (`pipeline.scale` / `pipeline.maxWorldPixels`) and only the crisp car cells, grain and HUD need the
 * full size.
 */
export function raceCanvasMaxPixels(): number { return isRealPicture() ? 3840 * 2160 : 1920 * 1080; }
