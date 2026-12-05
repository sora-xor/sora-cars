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
const cue = (key: string, track: number) => ({ key, track }) as unknown as Parameters<RaceMusic['cutsceneCue']>[0];
const codaEnd = (audio: StubAudio) => audio.startedAt + Math.max(...audio.score!.notes.map(note => note.beat + note.duration)) * 60 / audio.score!.bpm;

test('a story race that ends on the player’s own crossing still plays its ending before the scene’s music', () => {
  // main.ts: raceMusic.frame() runs at the top of update(); the step that ends the race calls finishSession(), which opens
  // the scene and asks for its first cue before any frame has seen the flag. The last car home, the last car still
  // running, and the clock all end the race on the player's own step.
  for (const ending of ['last home', 'wrecked last', 'clock'] as const) {
    const { audio, host, music, car } = director(0);
    host.view = 'race'; music.startRace(0, 3); music.frame();
    audio.context.currentTime += 120; music.frame();
    assert.equal(music.state.phase, 'racing');
    host.race.cars.filter(other => other.slot !== 6).forEach((other, index) => { other.finishTick = 3000 + index; });
    if (ending === 'last home') car.finishTick = 3600;
    else if (ending === 'wrecked last') { car.dnf = true; car.damage = 120; }
    host.view = 'cutscene'; music.cutsceneCue(cue('3:retry:0', 108));
    assert.equal(music.state.phase, 'coda', `${ending}: the race's ending plays`);
    assert.equal(music.state.landing, ending === 'wrecked last' ? 'wreck' : 'finish', ending);
    assert.ok(!audio.calls.some(call => call.startsWith('cue:')), `${ending}: the scene opens under the ending`);
    assert.equal(music.state.held, '3:retry:0');
    // The director then lets the race go (the view is the scene) and releases the cue at the coda's last note.
    const ends = codaEnd(audio);
    music.frame(); audio.context.currentTime = ends - .05; music.frame();
    assert.ok(!audio.calls.some(call => call.startsWith('cue:')), `${ending}: held to the coda's last note`);
    audio.context.currentTime = ends + .01; music.frame();
    assert.deepEqual(audio.calls.filter(call => call.startsWith('cue:')), ['cue:3:retry:0'], ending);
  }
  // A scene that follows no race still plays at once, and music someone else chose is left alone.
  const menu = director(0);
  menu.host.view = 'cutscene'; menu.music.cutsceneCue(cue('3:intro:0', 5));
  assert.equal(menu.audio.calls.at(-1), 'cue:3:intro:0');
  const chosen = director(0);
  chosen.host.view = 'race'; chosen.music.startRace(0, 3); chosen.music.frame();
  chosen.audio.setTrack(7); chosen.car.finishTick = 3600; chosen.host.view = 'cutscene'; chosen.music.cutsceneCue(cue('3:victory:0', 5));
  assert.equal(chosen.music.state.landing, null);
  assert.equal(chosen.audio.calls.at(-1), 'cue:3:victory:0');
});

test('a switch whose clock position rounds a hair past a note keeps that note instead of starting before the score', () => {
  // Sakura Express (156 bpm), counted in at 10.00 s on the audio clock, last lap at 112.92 s: the position works out to a
  // note's beat plus 1e-13. GameAudio enters a new score at `findIndex(note => note.beat >= 0)` (audio.ts #selectScore),
  // so a note copied to beat -1e-13 is never played: the chord under the splice drops out with the outgoing layer.
  const { audio, host, music, car } = director(2);
  host.view = 'race'; music.startRace(2, null); music.frame();
  audio.context.currentTime = 112.92; car.progress = 2_000_100; music.frame();
  assert.equal(music.state.phase, 'finale');
  const notes = audio.score!.notes, early = notes.filter(note => note.beat < 0);
  assert.deepEqual(early, [], `${early.length} notes before the score's first beat`);
  assert.equal(notes.findIndex(note => note.beat >= 0), 0, 'the engine starts the finale at its first note');
});

test('the coda is one-shot: its silent rest outlasts a day on the results instead of replaying the ending', () => {
  const { audio, host, music, car } = director(0);
  host.view = 'race'; music.startRace(0, null); music.frame();
  audio.context.currentTime += 60; car.finishTick = 4000; music.frame();
  assert.equal(music.state.phase, 'coda');
  // GameAudio loops a score at its `beats`: the ending would sound again once the rest ran out.
  const coda = audio.score!;
  assert.ok(coda.beats * 60 / coda.bpm > 24 * 3600, `the coda loops after ${(coda.beats * 60 / coda.bpm / 60).toFixed(1)} min`);
});
