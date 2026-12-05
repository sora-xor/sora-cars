import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { TRACKS } from '../src/game/rules';
import { CHAPTERS } from '../src/game/story';
import { STREET_ROUTES } from '../src/game/street/assets';
import { DELIVERY_ROUTE } from '../src/game/street/harbor-delivery';
import { ARCADE_COURSE_ART, DEFAULT_COVER_ART, RESULT_ART, STREET_COURSE_ART, circuitCardMarkup, courseArt, courseThumb, loadingCoverArt, resultArtMarkup, routeThumbMarkup } from '../src/ui/screen-art';

const file = (path: string) => new URL(`../public/${path}`, import.meta.url);

/** Width and height of a lossy, lossless or extended WebP. */
function webpSize(bytes: Buffer): [number, number] {
  assert.equal(bytes.subarray(0, 4).toString(), 'RIFF');
  assert.equal(bytes.subarray(8, 12).toString(), 'WEBP');
  const chunk = bytes.subarray(12, 16).toString();
  if (chunk === 'VP8 ') return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
  if (chunk === 'VP8L') { const bits = bytes.readUInt32LE(21); return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]; }
  assert.equal(chunk, 'VP8X');
  return [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
}

const painted = [...Object.values(ARCADE_COURSE_ART), ...Object.values(STREET_COURSE_ART).filter(path => path.startsWith('assets/screens/')), ...Object.values(RESULT_ART)];

test('every Arcade circuit and street route has its own painting', () => {
  for (const track of TRACKS) assert.ok(courseArt(track.id), track.name);
  for (const route of STREET_ROUTES) assert.ok(courseArt(route.id), route.id);
  assert.ok(courseArt(DELIVERY_ROUTE));
  assert.equal(courseArt(99), null);
  assert.equal(new Set(painted).size, painted.length, 'no painting is shared between courses or results');
});

test('screen paintings ship as distinct 16:9 WebP files beside their 1672×941 PNG masters', () => {
  const hashes = new Set<string>();
  for (const path of painted) {
    const webp = readFileSync(file(path));
    const [width, height] = webpSize(webp);
    assert.ok(width >= 1280 && Math.abs(width / height - 16 / 9) < .03, `${path}: ${width}×${height}`);
    assert.ok(webp.length < 600_000, `${path}: ${webp.length} bytes is too heavy for a loading screen`);
    const png = readFileSync(file(path.replace(/\.webp$/, '.png')));
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1672, 941], `${path}: master`);
    hashes.add(createHash('sha256').update(png).digest('hex'));
  }
  assert.equal(hashes.size, painted.length);
  assert.ok(existsSync(file(STREET_COURSE_ART[DELIVERY_ROUTE]!)));
});

test('street route buttons use light 480×270 thumbnails of the course paintings', () => {
  for (const route of STREET_ROUTES) {
    const thumb = courseThumb(STREET_COURSE_ART[route.id]!);
    assert.ok(thumb, route.id);
    const bytes = readFileSync(file(thumb));
    assert.deepEqual(webpSize(bytes), [480, 270], thumb);
    assert.ok(bytes.length < 80_000, `${thumb}: ${bytes.length} bytes`);
    assert.ok(routeThumbMarkup(route.id).includes(thumb.split('/').pop()!));
  }
  assert.equal(courseThumb('assets/story/scenes/bubble-dispatch-run.png'), null);
});

test('the loading cover shows the course in practice, the chapter in a story run, and the garage in menus', () => {
  assert.equal(loadingCoverArt('home', 1, null), DEFAULT_COVER_ART);
  assert.equal(loadingCoverArt('lobby', 2, null), DEFAULT_COVER_ART);
  assert.equal(loadingCoverArt('race', 1, null), ARCADE_COURSE_ART[1]);
  assert.equal(loadingCoverArt('street', 'kyoto-1986', null), STREET_COURSE_ART['kyoto-1986']);
  const chapter = CHAPTERS.findIndex(item => item.route !== undefined);
  assert.equal(loadingCoverArt('street', CHAPTERS[chapter]!.route!, chapter), `assets/story/${CHAPTERS[chapter]!.art}`);
  assert.equal(loadingCoverArt('race', 0, 0), `assets/story/${CHAPTERS[0]!.art}`);
  assert.equal(loadingCoverArt('race', 42, null), DEFAULT_COVER_ART, 'an unknown course keeps the garage painting');
});

test('screen art is decorative markup that names its painting', () => {
  assert.match(resultArtMarkup(true), /data-result-art="podium".*results-podium-v1\.webp.*aria-hidden="true"/);
  assert.match(resultArtMarkup(false), /data-result-art="regroup".*results-regroup-v1\.webp/);
  assert.match(circuitCardMarkup(2), /class="circuit-card".*course-nikko-v2\.webp.*alt=""/);
  assert.equal(circuitCardMarkup(7), '');
  assert.match(routeThumbMarkup('nara-1986'), /course-nara-v1-thumb\.webp/);
  assert.equal(routeThumbMarkup('nowhere'), '');
});
