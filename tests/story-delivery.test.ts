import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { CONTROL } from '../src/game/rules';
import { DriveAI, DRIVER_SKILLS } from '../src/game/drive/ai';
import { HarborDeliverySession, harborDeliveryTrack, DELIVERY_STOPS } from '../src/game/street/harbor-delivery';
import { CHAPTERS, chapterPosition, completeStoryChapter, migrateStoryProgress, storyObjective } from '../src/game/story';
import { storyWorkshop } from '../src/game/story-workshop';

test('the new delivery chapter keeps both previous campaigns’ progress and the hearing’s place', () => {
  const delivery = chapterPosition(17), hearing = chapterPosition(9);
  assert.equal(CHAPTERS[delivery - 1]?.id, 16);
  assert.equal(hearing, delivery + 1);
  assert.equal(migrateStoryProgress(delivery, 2), delivery);
  assert.equal(migrateStoryProgress(delivery + 1, 2), hearing + 1);
  assert.equal(migrateStoryProgress(17, 2), CHAPTERS.length);
  assert.equal(migrateStoryProgress(9, 1), hearing);
  assert.equal(migrateStoryProgress(delivery + 1, 3), hearing);
  assert.equal(storyWorkshop(delivery).chapter.id, 17);
  assert.equal(storyObjective(delivery).en, 'COMPLETE THE BREAD ROUND');
  assert.equal(completeStoryChapter(delivery, delivery, 0), delivery);
  assert.equal(completeStoryChapter(delivery - 1, delivery, 1), delivery - 1);
});

test('the solo bread round measures both working stops and admits only a completed return', () => {
  const session = new HarborDeliverySession(), track = harborDeliveryTrack();
  assert.equal(session.roster, 1);
  assert.equal(session.delivered, false);
  assert.deepEqual(track.gates.map(gate => track.samples[gate.sample]!.progressMm / 1000), DELIVERY_STOPS.map(stop => stop.at));
  const measured = track.samples.slice(1).reduce((dist, sample, i) =>
    dist + Math.hypot(sample.eastMm - track.samples[i]!.eastMm, sample.northMm - track.samples[i]!.northMm), 0);
  assert.ok(Math.abs(measured - track.lengthMm) < 2000, 'station geometry measures within two metres of the stamped slip');
  const music = readFileSync(new URL(`../public/${track.sound.asset}`, import.meta.url));
  assert.equal(createHash('sha256').update(music).digest('hex'), track.sound.sha256);
  const driver = new DriveAI([DRIVER_SKILLS.club]), counters = new Set<number>();
  let peakKmh = 0;
  while (!session.race.done) {
    const { cars } = session.step([driver.control(session.race, 0) | CONTROL.boost]);
    peakKmh = Math.max(peakKmh, cars[0]!.speedMmPerTick * .108);
    assert.equal(cars[0]!.boosting, 0);
    if (session.atCounter) counters.add(session.stopsCompleted);
  }
  assert.deepEqual([...counters], [0, 1]);
  assert.ok(peakKmh > 50 && peakKmh <= 61, `loaded van peaks at ${peakKmh} km/h`);
  assert.equal(session.state.cars[0]!.status, 1);
  assert.equal(session.delivered, true);
  const failed = new HarborDeliverySession();
  failed.race.tick = failed.race.course.maxTicks - 1;
  failed.step([0]);
  assert.equal(failed.race.done, true);
  assert.equal(failed.delivered, false);
});
