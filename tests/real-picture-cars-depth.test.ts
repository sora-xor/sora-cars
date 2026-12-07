import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Round 26 (CARS, Codex review 1 #8): the car composite, the bloom's car mask, the reflection trace's stored distance and
// the late layer's depth decide "car or world in front" by one predicate, so glare, reflections and rain agree with
// what the composite shows (a car cell at 10 m passed the composite against a rail at 9.9 m while the others took the
// rail).

const source = (path: string) => readFileSync(new URL(`../src/game/three/${path}`, import.meta.url), 'utf8');

test('one visibility test for every consumer of the car layer\'s depth', async () => {
  const { CAR_LAYER_GLSL } = await import('../src/game/three/real/car-layer');
  for (const [name, glsl] of [['car layer', CAR_LAYER_GLSL], ['fallback', source('real/car-fallback.ts')]] as const) {
    assert.match(glsl, /bool carLayerInFront\(float carZ, float world\w+\) \{ return carZ > 0\.0? && carZ <= world\w+ \* /, `${name}: the predicate`);
    assert.match(glsl, /float carLayerFrontDepth\(float carZ, float world\w+\) \{ return carLayerInFront\(carZ, world\w+\) \? carZ : world\w+; \}/, name);
  }
  // The composite itself uses it.
  assert.match(CAR_LAYER_GLSL, /return depth > 0\. && !carLayerInFront\(depth, worldViewDepth\) \? vec4\(0\.\) : colour;/);
  const pipeline = source('real/pipeline-glsl.ts');
  assert.ok(pipeline.includes('float onCar = carLayerInFront(carZ, viewDistance('), 'bloom');
  // The trace: each footprint pixel's car against that pixel's own world depth; its distance signed (negative: a car
  // shows), which the reflection march reads instead of re-deciding (PIPELINE, Codex review 1 #8).
  assert.ok(pipeline.includes('if (carLayerInFront(z, pixelWorldZ)) { carZ = z; carPx = px; carWorldZ = pixelWorldZ; }'), 'trace');
  assert.ok(pipeline.includes('fragColor = vec4(radiance, carZ > 0.0 ? -carZ : worldZ);'), 'trace distance');
  assert.ok(pipeline.includes('if (gloss < 0.02 || here.a < 0.0 || here.a >= skyDistance)'), 'reflection receivers');
  assert.ok(pipeline.includes('bool carHit = hitSigned < 0.0;'), 'reflection hits');
  assert.ok(pipeline.includes('float depth = carLayerInFront(carZ, worldZ) ? 0.5 * (projection.y / carZ - projection.x) + 0.5 : rawDepth;'), 'late layer');
  // No consumer keeps a private comparison of its own.
  assert.ok(!/carZ < worldZ|min\(carZ, worldZ\)|carZ < viewDistance|\* 0\.995 - 0\.02/.test(pipeline));
});
