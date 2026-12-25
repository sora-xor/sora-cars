const PICTURE_KEY = 'sora-cars:picture:v1';

/**
 * The race picture.
 * - `pixel`: the whole frame through the pixel-art renderer (docs/pixel-art-renderer.md).
 * - `clean`: the plain cinematic render at display resolution.
 * - `real`: a detailed 3D world with the illustrated finish of the course paintings
 *   (docs/real-picture.md; src/game/three/real/).
 */
export type Picture = 'pixel' | 'clean' | 'real';
const PICTURES: readonly Picture[] = ['pixel', 'clean', 'real'];
const isPicture = (value: string | null): value is Picture => PICTURES.includes(value as Picture);
let picture: Picture | undefined;

/**
 * New players start in Real, subject to the GPU probe below. ?picture=clean, ?picture=pixel and ?picture=real
 * override the saved choice when the page first reads it. An explicit settings change wins for the rest of
 * that page visit; a reload reapplies the URL override. No URL option changes the saved preference.
 */
export function getPicture(): Picture {
  if (picture !== undefined) return picture;
  // Offline scenery builders have no player or GPU probe. Keep their original geometry unless
  // they explicitly select a picture, without caching a choice for a later browser session.
  if (typeof window === 'undefined') return 'pixel';
  try {
    const query = new URLSearchParams(window.location.search).get('picture');
    if (isPicture(query)) return picture = query;
    const saved = window.localStorage.getItem(PICTURE_KEY);
    if (isPicture(saved)) return picture = saved;
  } catch { /* The picture controls also work without browser storage. */ }
  return picture = 'real';
}

export function setPicture(next: Picture): void {
  picture = next;
  try {
    window.localStorage.setItem(PICTURE_KEY, next);
  } catch { /* Keep the choice for this visit when storage is unavailable. */ }
}

let drawable: ReadonlySet<Picture> | null = null;

/**
 * The race renderer's GPU probe (picture-support.ts): the pictures whose every framebuffer layout this browser can
 * render into. Set before the race world reads its picture; null until then (every picture assumed drawable).
 */
export function setDrawablePictures(pictures: Iterable<Picture> | null): void { drawable = pictures === null ? null : new Set(pictures); }

/**
 * The picture the race draws: the chosen one when the GPU can draw it, else pixel, else clean; null when it can draw
 * none (the 2D compatibility renderer). The settings show the chosen one (`getPicture`); everything that builds or
 * draws the race (lighting rig, rain, materials, passes) follows this one.
 */
export function racePicture(): Picture | null {
  const chosen = getPicture();
  if (drawable === null || drawable.has(chosen)) return chosen;
  return drawable.has('pixel') ? 'pixel' : drawable.has('clean') ? 'clean' : null;
}

export function getPixelFinish(): boolean { return racePicture() === 'pixel'; }

export function setPixelFinish(enabled: boolean): void { setPicture(enabled ? 'pixel' : 'clean'); }

/** True while the race draws the detailed, illustrated world. */
export function isRealPicture(): boolean { return racePicture() === 'real'; }
