import { CHAPTERS } from '../game/story';
import { assetUrl } from '../asset-url';

/**
 * Painted art for the screens around the race (December 5 art pass): one key-art
 * painting per course, shown while that course loads and on its circuit card, and
 * the results banners. Masters are 1672×941 PNGs beside the lossy WebP files the
 * screens display (`public/assets/screens/`); prompts and sources are recorded in
 * docs/art-prompts/dec05-art.json.
 */
export const DEFAULT_COVER_ART = 'assets/story/angles/garage-wide-v2.png';

/** Arcade circuits by `trackId`: Hakone night, Yokohama harbor in rain, Nikko sunrise. Hakone and Nikko
 * use the v2 paintings (no Fuji over the Hayakawa valley, Shinkyō instead of a lake); v1 stays on disk. */
export const ARCADE_COURSE_ART: Readonly<Record<number, string>> = {
  0: 'assets/screens/course-hakone-v2.webp',
  1: 'assets/screens/course-yokohama-v1.webp',
  2: 'assets/screens/course-nikko-v2.webp',
};

/** Street routes by route id, painted in their practice season and light. The story-only
 * delivery round keeps its own depot painting. */
export const STREET_COURSE_ART: Readonly<Record<string, string>> = {
  'tokyo-1986': 'assets/screens/course-tokyo-v1.webp',
  'irohazaka-1986': 'assets/screens/course-irohazaka-v1.webp',
  'aizu-wakamatsu-1986': 'assets/screens/course-aizu-v1.webp',
  'kyoto-1986': 'assets/screens/course-kyoto-v1.webp',
  'nara-1986': 'assets/screens/course-nara-v1.webp',
  'yokohama-delivery-1986': 'assets/story/scenes/bubble-dispatch-run.png',
};

export const RESULT_ART = {
  podium: 'assets/screens/results-podium-v1.webp',
  regroup: 'assets/screens/results-regroup-v1.webp',
} as const;

export function courseArt(course: number | string): string | null {
  return (typeof course === 'number' ? ARCADE_COURSE_ART[course] : STREET_COURSE_ART[course]) ?? null;
}

/**
 * The painting under the loading panel. A story run shows its chapter's own painting
 * (the race is dressed for the chapter's summer); practice shows the course's key art.
 * Menus keep the garage painting.
 */
export function loadingCoverArt(view: string, course: number | string, storyChapter: number | null): string {
  if (view !== 'race' && view !== 'street') return DEFAULT_COVER_ART;
  const chapter = storyChapter === null ? undefined : CHAPTERS[storyChapter];
  if (chapter) return `assets/story/${chapter.art}`;
  return courseArt(course) ?? DEFAULT_COVER_ART;
}

/** A decorative circuit card for the home picker; the adjacent heading names the course. */
export function circuitCardMarkup(trackId: number): string {
  const art = courseArt(trackId);
  return art ? `<img class="circuit-card" src="${assetUrl(art)}" alt="" aria-hidden="true" draggable="false" decoding="async">` : '';
}

/** The results banner: the podium for a win or a cleared chapter, the regroup otherwise. */
export function resultArtMarkup(won: boolean): string {
  return `<img class="result-art" data-result-art="${won ? 'podium' : 'regroup'}" src="${assetUrl(won ? RESULT_ART.podium : RESULT_ART.regroup)}" alt="" aria-hidden="true" draggable="false" decoding="async">`;
}

/** The 480×270 thumbnail cut beside a painted course's WebP (`…-v1-thumb.webp`). */
export function courseThumb(path: string): string | null {
  return path.startsWith('assets/screens/') ? path.replace(/\.webp$/, '-thumb.webp') : null;
}

/** A small painted thumbnail for a street route button (the 480×270 cut, ~45 KB). */
export function routeThumbMarkup(routeId: string): string {
  const art = STREET_COURSE_ART[routeId];
  const thumb = art ? courseThumb(art) : null;
  return thumb ? `<img class="route-thumb" src="${assetUrl(thumb)}" alt="" aria-hidden="true" draggable="false" loading="lazy" decoding="async">` : '';
}
