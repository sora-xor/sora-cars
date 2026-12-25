import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPicture, getPixelFinish, isRealPicture, racePicture, setDrawablePictures, setPicture } from '../src/game/three/graphics';
import { PICTURE_LAYOUTS, PICTURE_NEEDS, picturesFor, type PictureLayout } from '../src/game/three/picture-support';

const every = (value: boolean) => Object.fromEntries(Object.keys(PICTURE_LAYOUTS).map(name => [name, value])) as Record<PictureLayout, boolean>;

test('a picture is drawable only where every one of its framebuffer layouts renders', () => {
  assert.deepEqual(picturesFor(every(true)), ['pixel', 'clean', 'real']);
  // Half floats only (EXT_color_buffer_half_float, no EXT_color_buffer_float): the RGBA32F layouts fail.
  assert.deepEqual(picturesFor({ ...every(true), float: false, cellResolve: false }), ['clean']);
  assert.deepEqual(picturesFor(every(false)), []);
  // The real picture's car layer runs a whole pixel-art pass: it needs everything the pixel picture needs.
  for (const layout of PICTURE_NEEDS.pixel) assert.ok(PICTURE_NEEDS.real.includes(layout), layout);
  for (const layout of PICTURE_NEEDS.clean) assert.ok(PICTURE_NEEDS.pixel.includes(layout), layout);
  assert.deepEqual(picturesFor({ ...every(true), hdrTriple: false }), ['pixel', 'clean']);
  assert.deepEqual(picturesFor({ ...every(true), hdrTrace: false }), ['pixel', 'clean']);
});

test('the race draws the chosen picture where the GPU can, else pixel, else clean, else none', () => {
  try {
    setPicture('real');
    setDrawablePictures(null);
    assert.equal(racePicture(), 'real', 'before the probe: the chosen picture');
    setDrawablePictures(['pixel', 'clean']);
    assert.equal(racePicture(), 'pixel');
    assert.equal(isRealPicture(), false, 'the light rig, rain and materials follow the picture actually drawn');
    assert.equal(getPixelFinish(), true);
    assert.equal(getPicture(), 'real', 'the settings keep the choice');
    setDrawablePictures(['clean']);
    assert.equal(racePicture(), 'clean');
    assert.equal(getPixelFinish(), false);
    setDrawablePictures([]);
    assert.equal(racePicture(), null, 'none: the 2D compatibility renderer');
    setPicture('clean');
    setDrawablePictures(['pixel', 'clean', 'real']);
    assert.equal(racePicture(), 'clean');
  } finally { setDrawablePictures(null); }
});
