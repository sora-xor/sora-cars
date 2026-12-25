import test from 'node:test';
import assert from 'node:assert/strict';
import type { ReplayCamera } from '../src/game/renderer';
import { getPicture, setDrawablePictures, setPicture } from '../src/game/three/graphics';
import { cameraChoices, cameraLabel, nextCamera } from '../src/ui/race-camera';

function checkCycle(replay: boolean, expected: ReplayCamera[]): void {
  assert.deepEqual(cameraChoices(replay), expected);
  let camera: ReplayCamera = 'chase';
  for (const angle of expected) {
    assert.equal(camera, angle);
    assert.ok(cameraLabel(camera).endsWith(angle.toUpperCase()));
    camera = nextCamera(camera, replay);
  }
  assert.equal(camera, 'chase');
}

test('one press enters the cockpit while driving and replays retain the three original cuts first', () => {
  const saved = getPicture();
  try {
    setPicture('real');
    checkCycle(false, ['chase', 'cockpit', 'bumper', 'aerial']);
    checkCycle(true, ['chase', 'bumper', 'aerial', 'cockpit']);
    assert.equal(cameraLabel('cockpit'), '運転席 / COCKPIT');
  } finally { setPicture(saved); }
});

test('camera choices follow the drawable picture, including GPU fallback', () => {
  const saved = getPicture();
  try {
    for (const picture of ['clean', 'pixel', 'real'] as const) {
      setPicture(picture);
      if (picture === 'real') setDrawablePictures(['pixel', 'clean']);
      for (const replay of [false, true]) {
        checkCycle(replay, ['chase', 'bumper', 'aerial']);
        assert.equal(nextCamera('cockpit', replay), 'chase');
      }
    }
  } finally { setDrawablePictures(null); setPicture(saved); }
});
