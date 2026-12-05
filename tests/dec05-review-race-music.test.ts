import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameAudio } from '../src/game/audio';
import { createRace } from '../src/game/engine';
import type { MusicScore } from '../src/game/music-score';
import { RaceMusic, type RaceMusicView } from '../src/game/race-music';

/** GameAudio's music calls as the director uses them (the same stub as tests/dec05-ost-race-music.test.ts). */
class StubAudio {
  context = { currentTime: 10 };
  calls: string[] = [];
  transitions = 0; track = 0; silent = false; source: 'song' | 'cutscene' = 'song'; score: MusicScore | null = null; startedAt = 0;
  get musicState() { return { transitions: this.transitions, track: this.silent ? null : this.track, source: this.source, silent: this.silent, startedAt: this.startedAt }; }
  #started() { this.startedAt = this.context.currentTime + .08; this.transitions++; }
  setTrack(index: number) { this.track = index; this.source = 'song'; this.silent = false; this.#started(); this.calls.push(`track:${index}`); }
  setScore(score: MusicScore) { this.score = score; this.source = 'song'; this.#started(); this.calls.push('score'); }
  setCutsceneCue(cue: { key: string; track: number | null }) { this.track = cue.track ?? this.track; this.silent = cue.track === null; this.source = 'cutscene'; this.#started(); this.calls.push(`cue:${cue.key}`); }
}
function director(trackId = 0) {
  const audio = new StubAudio(), race = createRace(trackId, 8);
  const host: RaceMusicView = { view: 'home', trackId, preparing: false, countdown: 3, replay: false, live: false, race, player: 6, lapMm: () => 1_000_000, laps: 3 };
  const music = new RaceMusic(audio as unknown as GameAudio, () => host);
  return { audio, host, music, car: race.cars[6]! };
}

test('the coda is one-shot: its silent rest outlasts a day on the results instead of replaying the ending', () => {
  const { audio, host, music, car } = director(0);
  host.view = 'race'; music.startRace(0, null); music.frame();
  audio.context.currentTime += 60; car.finishTick = 4000; music.frame();
  assert.equal(music.state.phase, 'coda');
  // GameAudio loops a score at its `beats`: the ending would sound again once the rest ran out.
  const coda = audio.score!;
  assert.ok(coda.beats * 60 / coda.bpm > 24 * 3600, `the coda loops after ${(coda.beats * 60 / coda.bpm / 60).toFixed(1)} min`);
});
