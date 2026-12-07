const PIXEL_FINISH_KEY = 'sora-cars:pixel-finish:v1';
const PICTURE_KEY = 'sora-cars:picture:v1';

/**
 * The race picture.
 * - `pixel`: the whole frame through the pixel-art renderer (docs/pixel-art-renderer.md).
 * - `clean`: the plain cinematic render at display resolution.
 * - `real`: a photorealistic world at display resolution with the cars kept as pixel art on purpose
 *   (docs/real-picture.md; src/game/three/real/).
 */
export type Picture = 'pixel' | 'clean' | 'real';
const PICTURES: readonly Picture[] = ['pixel', 'clean', 'real'];
const isPicture = (value: string | null): value is Picture => PICTURES.includes(value as Picture);
let picture: Picture | undefined;

/**
 * The pixel finish is on by default. For picture reviews, ?picture=clean, ?picture=pixel and ?picture=real
 * override the saved choice when the page first reads it. An explicit settings change wins for the rest of
 * that page visit; a reload reapplies the URL override. No URL option changes the saved preference.
 */
export function getPicture(): Picture {
  if (picture !== undefined) return picture;
  try {
    const query = new URLSearchParams(window.location.search).get('picture');
    if (isPicture(query)) return picture = query;
    const saved = window.localStorage.getItem(PICTURE_KEY);
    if (isPicture(saved)) return picture = saved;
    const finish = window.localStorage.getItem(PIXEL_FINISH_KEY);
    if (finish === 'true' || finish === 'false') return picture = finish === 'true' ? 'pixel' : 'clean';
  } catch { /* The picture controls also work without browser storage. */ }
  return picture = 'pixel';
}

export function setPicture(next: Picture): void {
  picture = next;
  try {
    window.localStorage.setItem(PICTURE_KEY, next);
    if (next !== 'real') window.localStorage.setItem(PIXEL_FINISH_KEY, String(next === 'pixel'));
  } catch { /* Keep the choice for this visit when storage is unavailable. */ }
}

export function getPixelFinish(): boolean { return getPicture() === 'pixel'; }

export function setPixelFinish(enabled: boolean): void { setPicture(enabled ? 'pixel' : 'clean'); }

/** True while the race draws the photorealistic world with pixel-art cars. */
export function isRealPicture(): boolean { return getPicture() === 'real'; }
