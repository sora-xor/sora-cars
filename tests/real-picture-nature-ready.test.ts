import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('trees: the world waits for the tree atlases to load before it warms its shaders and captures reflections (round 27)', async () => {
  // A browser's image elements, far enough for three's ImageLoader: each records its listeners until the test fires them.
  const images: { listeners: Record<string, (event: unknown) => void>; src: string }[] = [];
  const element = () => {
    const image = { listeners: {} as Record<string, (event: unknown) => void>, src: '',
      addEventListener(type: string, listener: (event: unknown) => void) { image.listeners[type] = listener; },
      removeEventListener(type: string) { delete image.listeners[type]; } };
    images.push(image);
    return image;
  };
  (globalThis as { document?: unknown }).document = { createElementNS: element, createElement: element };
  try {
    const { natureMaterials, realNatureTexturesLoading } = await import('../src/game/three/real/nature-trees');
    assert.equal(realNatureTexturesLoading(), false, 'nothing requested yet');
    natureMaterials('conifer');
    assert.ok(images.length >= 2, `${images.length} images requested`);
    assert.equal(realNatureTexturesLoading(), true, 'the conifer atlas is still downloading');
    for (const image of images.slice(0, -1)) image.listeners.load?.call(image, {});
    assert.equal(realNatureTexturesLoading(), true, 'one image still downloading');
    // A failed image does not hold the world back for ever.
    const last = images.at(-1)!;
    last.listeners.error?.call(last, {});
    assert.equal(realNatureTexturesLoading(), false, 'all settled');
  } finally {
    delete (globalThis as { document?: unknown }).document;
  }
  const world = await readFile(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  // Review (round 27): only a real world waits for them.
  assert.match(world, /\.every\(key => this\.output\.dataset\[key\] === 'detailed'\) && \(!this\.realPicture \|\| !realNatureTexturesLoading\(\)\);/);
});
