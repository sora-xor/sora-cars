import test from 'node:test';
import assert from 'node:assert/strict';
import { vehicleSpec } from '../src/game/drive/vehicle';
import { tuneFor } from '../src/game/garage-tech';
import { effectLines } from '../src/game/part-effects';

test('a part that raises the grip on oil reads as a gain, whichever field raised it', () => {
  // The oil reading shows the car's grip on oil (dry grip times the oil share); Lightweight trades a little dry grip
  // load (cornerLoad) and leaves oilSteer alone, so judging the line by the oilSteer field coloured a change by
  // nothing it shows.
  const before = tuneFor(['body-cage', 'body-bumpers']), after = tuneFor(['body-cage', 'body-bumpers', 'body-light']);
  const oil = (tune: typeof before) => vehicleSpec(tune).grip * vehicleSpec(tune).oilGrip;
  const line = effectLines(before, after).find(entry => entry.field === 'oilSteer');
  assert.ok(line, 'the oil reading moves');
  assert.notEqual(line.before, line.after);
  assert.equal(line.better, oil(after) > oil(before), `${line.before} -> ${line.after} marked ${line.better ? 'better' : 'worse'}`);
  // Every shared reading is judged on what it shows: no line says better while its number falls, or worse while it rises.
  const builds = [['body-cage'], ['body-cage', 'body-bumpers'], ['body-cage', 'body-bumpers', 'body-light'], ['body-cage', 'body-bumpers', 'body-armor']];
  for (const from of builds) for (const to of builds) for (const entry of effectLines(tuneFor(from), tuneFor(to))) {
    const was = Number.parseFloat(entry.before), now = Number.parseFloat(entry.after);
    if (entry.field !== 'oilSteer' || !Number.isFinite(was) || !Number.isFinite(now)) continue;
    assert.equal(entry.better, now > was, `${from.join('+')} -> ${to.join('+')}: ${entry.label.en} ${entry.before} -> ${entry.after}`);
  }
});
