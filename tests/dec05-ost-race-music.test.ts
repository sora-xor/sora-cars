import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameAudio } from '../src/game/audio';
import { ARCADE_REAL_MAX_TICKS } from '../src/game/drive/course';
import { DRIVE_HZ } from '../src/game/drive/race';
import { createRace } from '../src/game/engine';
import { MUSIC_LIBRARY, makeScore, type MusicScore, type ScoreNote } from '../src/game/music-score';
import { AHEAD_SECONDS, continuation, landingNotes, nextBoundary, RACE_SECONDS, raceEdit, raceEntry, RaceMusic, shiftAt, songOf, type RaceLanding, type RaceMusicView } from '../src/game/race-music';
import { RETRY_CUE_TRACK, STORY_MENU_TRACK } from '../src/game/story-place-themes';

const CIRCUITS = [0, 1, 2], SHOWDOWN = MUSIC_LIBRARY.findIndex(song => song.file === 'outrun-the-dawn'), WORKSHOP = MUSIC_LIBRARY.findIndex(song => song.file === 'soramotos-workshop');
const RACE_SONGS = [...CIRCUITS, SHOWDOWN];
const same = (a: ScoreNote, b: ScoreNote) => a.channel === b.channel && a.pitch === b.pitch && Math.abs(a.beat - b.beat) < 1e-6;
const notesIn = (score: MusicScore, from: number, to: number, channels?: readonly number[]) =>
  score.notes.filter(note => note.beat >= from - 1e-9 && note.beat < to - 1e-9 && (!channels || channels.includes(note.channel)));
const mod = (value: number, size: number) => ((value % size) + size) % size;

test('the race edit plays the intro once, then never drops back into it for the length of a race', () => {
  for (const index of RACE_SONGS) {
    const edit = raceEdit(index), song = makeScore(index), bpm = song.bpm;
    // The intro plays under the countdown; from GO (beat 32) the edit outlasts a local race at its time limit, and as
    // long again for a hidden tab, when the game loop cannot splice.
    assert.equal(RACE_SECONDS, ARCADE_REAL_MAX_TICKS / DRIVE_HZ); assert.equal(AHEAD_SECONDS, 2 * RACE_SECONDS);
    assert.ok((edit.score.beats - 32) * 60 / bpm >= AHEAD_SECONDS, `${song.name}: the edit outlasts a race at the time limit`);
    assert.equal(songOf(index), songOf(index), 'the song is composed once');
    assert.deepEqual(notesIn(edit.score, 0, 32).map(note => [note.beat, note.pitch, note.channel]), notesIn(song, 0, 32).map(note => [note.beat, note.pitch, note.channel]), 'the intro as written');
    // Every bar after the intro keeps the band: a kick and a bass note (the intro's first bars and the sparse middle have neither).
    for (let bar = 8; bar < edit.score.beats / 4; bar++) {
      const inBar = notesIn(edit.score, bar * 4, bar * 4 + 4);
      assert.ok(inBar.some(note => note.channel === 9 && note.pitch === 36), `${song.name} bar ${bar + 1} keeps the kick`);
      assert.ok(inBar.some(note => note.channel === 0), `${song.name} bar ${bar + 1} keeps the bass`);
    }
    // The plain song does not: it loops back into its intro and passes through the sparse middle.
    assert.ok([32, 33, 64].some(bar => !notesIn(song, (bar % 64) * 4, (bar % 64) * 4 + 4).some(note => note.channel === 9 && note.pitch === 36)));
    // A lifted song's solo pivot (V7 of the new key) is replaced by the verse's own turnaround, without melody, so the verse returns home.
    if (MUSIC_LIBRARY[index]!.lift) for (let at = 32; at + 128 <= edit.score.beats; at += 128) {
      assert.equal(notesIn(edit.score, at + 124, at + 128, [1]).length, 0);
      assert.deepEqual(notesIn(edit.score, at + 124, at + 128, [0]).map(note => note.pitch), notesIn(song, 60, 64, [0]).map(note => note.pitch));
    }
  }
});

test('the band’s first full bar lands on GO and every later switch continues the notes already sounding', () => {
  for (const index of RACE_SONGS) {
    const edit = raceEdit(index), bpm = edit.score.bpm, countdown = 3;
    const p = 32 - (countdown - .08) * bpm / 60, entry = raceEntry(index, edit, p);
    // Started 0.08 s after the call at the top of the countdown, beat (32 - p) of the entry sounds at GO.
    const go = 32 - p;
    assert.ok(Math.abs((go * 60 / bpm + .08) - countdown) < 1e-9);
    assert.deepEqual(notesIn(entry.score, go, go + 4).map(note => [note.channel, note.pitch]), notesIn(edit.score, 32, 36).map(note => [note.channel, note.pitch]));
    assert.equal(nextBoundary(entry, 0, 16, 0), go, 'phrases count from GO');
    // A switch at an arbitrary position: the new score opens with the very notes the old one plays until the boundary.
    const x = go + 117.37, b = nextBoundary(entry, x, 16, 2), next = continuation(index, entry, x, b, [], [], 64, []);
    const phase = mod(b - go, 16);
    assert.ok(b - x >= 2 && b - x <= 18 && Math.min(phase, 16 - phase) < 1e-9);
    for (const note of notesIn(entry.score, x, b)) assert.ok(next.score.notes.some(copy => same(copy, { ...note, beat: note.beat - x })), 'every note up to the boundary carries over');
    // Notes still sustaining across the switch are re-sounded at its start (not drums).
    for (const note of entry.score.notes.filter(note => note.channel !== 9 && note.beat < x && note.beat + note.duration > x + .25)) {
      assert.ok(next.score.notes.some(copy => copy.beat === 0 && copy.channel === note.channel && copy.pitch === note.pitch));
    }
  }
});

test('the last lap enters the song’s lifted finale on a phrase, and the finish plays the song’s own last eight bars home', () => {
  for (const index of RACE_SONGS) {
    const song = makeScore(index), lift = MUSIC_LIBRARY[index]!.lift ?? 0, edit = raceEdit(index), entry = raceEntry(index, edit, 25);
    const x = 140.5, b = nextBoundary(entry, x, 16, 2);
    const pieces = [...(lift ? [{ at: 0, from: 188, to: 192 }] : []), { at: lift ? 4 : 0, from: 192, to: 224 }];
    const finale = continuation(index, entry, x, b, pieces, [], 200, [{ from: 0, shift: lift }], lift ? 4 : 0), offset = b - x;
    if (lift) assert.deepEqual(notesIn(finale.score, offset, offset + 4).map(note => note.pitch), notesIn(song, 188, 192).map(note => note.pitch), 'the pivot bar');
    assert.deepEqual(notesIn(finale.score, offset + (lift ? 4 : 0), offset + (lift ? 36 : 32)).map(note => note.pitch), notesIn(song, 192, 224).map(note => note.pitch), 'the final chorus as written');
    assert.equal(nextBoundary(finale, offset + (lift ? 4 : 0) + 1, 16, 0), offset + (lift ? 4 : 0) + 16, 'the finale counts phrases from its own downbeat');
    assert.equal(shiftAt(finale, offset + 5), lift);
    assert.equal(shiftAt(finale, offset - 1), 0);
  }
});

test('placing landings sit in the song’s key and voices, without a half step against the melody', () => {
  const major = [0, 2, 4, 5, 7, 9, 11];
  const scales: Record<string, number[]> = { major, minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11], phrygian: [0, 1, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11] };
  MUSIC_LIBRARY.forEach((spec, index) => {
    const tonic = spec.root % 12, scale = scales[spec.mode]!;
    for (const landing of ['win', 'podium-2', 'podium-3', 'finish', 'wreck'] as RaceLanding[]) {
      const notes = landingNotes(index, landing, 0), pitched = notes.filter(note => note.channel !== 9);
      assert.ok(pitched.length > 0 && notes.every(note => note.pitch >= 0 && note.pitch <= 127 && note.duration > 0 && note.velocity >= 1 && note.velocity <= 127));
      const allowed = landing === 'win' ? [...major, 3, 8, 10] : landing === 'wreck' ? [8, 0, 3, 7] : spec.mode === 'lydian' ? [...new Set([...scale, ...major])] : scale;
      for (const note of pitched) assert.ok(allowed.includes(mod(note.pitch - tonic, 12)), `${spec.file} ${landing}: ${note.pitch} is in the key`);
      // Every landing ends on the song's tonic in the bass.
      const lastBass = notes.filter(note => note.channel === 0).at(-1)!;
      assert.equal(mod(lastBass.pitch - tonic, 12), landing === 'wreck' ? 8 : 0, `${spec.file} ${landing} lands`);
      for (const lead of pitched.filter(note => note.channel === 1 && note.duration >= .45)) for (const pad of pitched.filter(note => note.channel === 3)) {
        if (pad.beat < lead.beat + lead.duration && lead.beat < pad.beat + pad.duration) assert.notEqual(mod(lead.pitch - pad.pitch, 12), 1, `${spec.file} ${landing}: no minor ninth`);
      }
    }
    assert.ok(landingNotes(index, 'win', 0).filter(note => note.channel === 9 && note.pitch === 49).length === 2, 'the fanfare crashes in and lands');
    assert.equal(landingNotes(index, 'podium-3', 0).filter(note => note.channel === 1).length, 2, 'third place is a single pickup');
  });
});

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

test('preparing the last lap before GO preserves every note and its exact audio-clock join', () => {
  for (const track of RACE_SONGS) {
    const { audio, host, music, car } = director(track === SHOWDOWN ? 1 : track);
    host.view = 'race'; music.startRace(host.trackId, track === SHOWDOWN ? 10 : null); music.frame();
    audio.context.currentTime += 88.137; car.progress = 2_000_100;
    const song = songOf(track), lift = MUSIC_LIBRARY[track]!.lift ?? 0;
    const playing = raceEntry(track, raceEdit(track), 32 - (3 - .08) * song.bpm / 60);
    const x = mod((audio.context.currentTime + .08 - audio.startedAt) * song.bpm / 60, playing.score.beats);
    const boundary = nextBoundary(playing, x, 16, 2), grid = lift ? 4 : 0;
    const pieces: { at: number; from: number; to: number; transpose?: number }[] = [];
    if (lift) pieces.push({ at: 0, from: 188, to: 192 });
    let at = grid;
    for (; at < grid + AHEAD_SECONDS * song.bpm / 60; at += 96) {
      pieces.push({ at, from: 192, to: 224 }, { at: at + 32, from: 32, to: 64, transpose: lift },
        { at: at + 64, from: 64, to: 96, transpose: lift });
    }
    const expected = continuation(track, playing, x, boundary, pieces, [], at, [{ from: 0, shift: lift }], grid);
    music.frame();
    assert.equal(audio.score!.notes.length, expected.score.notes.length);
    for (let i = 0; i < expected.score.notes.length; i++) assert.deepEqual(audio.score!.notes[i], expected.score.notes[i]);
  }
});

test('a local race: GO on the downbeat, the finale on the last lap, a coda for the placing, silence on the results, home afterwards', () => {
  const { audio, host, music, car } = director(0);
  music.frame(); assert.deepEqual(audio.calls, [], 'home already plays the circuit');
  host.view = 'race'; host.preparing = true; music.startRace(0, null); music.frame();
  assert.deepEqual(audio.calls, [], 'the menu music plays on while the scene prepares');
  host.preparing = false; music.frame();
  assert.deepEqual(audio.calls, ['track:0', 'score']);
  assert.equal(music.state.phase, 'racing');
  assert.ok(Math.abs(Number(music.log.find(entry => entry.event === 'go')!.detail) - (32 - 2.92 * 142 / 60)) < .01, 'the intro’s tail plays under the countdown');
  audio.context.currentTime += 60; car.progress = 1_500_000; music.frame();
  assert.equal(music.state.phase, 'racing', 'not yet the last lap');
  car.progress = 2_000_100; music.frame();
  assert.equal(music.state.phase, 'finale'); assert.equal(audio.calls.at(-1), 'score');
  const finale = audio.score!;
  audio.context.currentTime += 30; car.finishTick = 4000; music.frame();
  assert.equal(music.state.phase, 'coda'); assert.equal(music.state.landing, 'win');
  const coda = audio.score!, last = Math.max(...coda.notes.map(note => note.beat + note.duration));
  assert.ok(coda.beats - last > 4000, 'the coda ends in a long rest rather than looping');
  assert.notEqual(coda, finale);
  const calls = audio.calls.length;
  host.view = 'results'; music.frame(); assert.equal(audio.calls.length, calls, 'the results keep the coda and its silence');
  host.view = 'home'; music.frame(); assert.equal(audio.calls.at(-1), 'track:0', 'home brings the circuit back');
});

test('placings, wrecks, time limits, the harbor showdown, live races and replays', () => {
  const placing = (rivalsAhead: number) => {
    const { host, music, car } = director(1);
    host.view = 'race'; music.startRace(1, null); music.frame();
    host.race.cars.filter(other => other.slot !== 6).slice(0, rivalsAhead).forEach((other, index) => { other.finishTick = 3000 + index; });
    car.finishTick = 3500; music.frame();
    return music.state.landing;
  };
  assert.deepEqual([0, 1, 2, 3, 6].map(placing), ['win', 'podium-2', 'podium-3', 'finish', 'finish']);

  const wreck = director(2);
  wreck.host.view = 'race'; wreck.music.startRace(2, null); wreck.music.frame();
  wreck.audio.context.currentTime += 41.3; wreck.car.dnf = true; wreck.car.damage = 120; wreck.music.frame();
  assert.equal(wreck.music.state.landing, 'wreck');
  const wrecked = wreck.audio.score!, firstNote = Math.min(...wrecked.notes.map(note => note.beat));
  assert.ok(firstNote >= 4.5, 'the band drops out at the crash and a bar of silence follows');
  assert.ok(wrecked.notes.every(note => note.channel === 0 || note.channel === 3), 'only the bass and pads come back');

  const timeout = director(0);
  timeout.host.view = 'race'; timeout.music.startRace(0, null); timeout.music.frame();
  timeout.host.view = 'results'; timeout.music.frame();
  assert.equal(timeout.music.state.landing, 'finish', 'a race ended by the clock still lands');

  const showdown = director(1);
  showdown.music.startRace(1, 10); assert.equal(showdown.music.state.track, SHOWDOWN, 'the harbor showdown races to its own grid theme');
  showdown.music.startRace(1, 9); assert.equal(showdown.music.state.track, 1);

  const live = director(0);
  live.host.view = 'race'; live.host.live = true; live.music.startRace(0, null); live.music.frame();
  assert.deepEqual(live.audio.calls, [], 'live races keep their own music');

  const replay = director(0);
  replay.host.view = 'race'; replay.host.replay = true; replay.host.countdown = -1; replay.music.startRace(0, null); replay.music.frame();
  assert.equal(replay.music.log.find(entry => entry.event === 'go')!.detail, '32.00', 'a replay starts at the verse, as it has no countdown');

  const cutscene = director(0);
  cutscene.host.view = 'race'; cutscene.music.startRace(0, null); cutscene.music.frame();
  cutscene.audio.setCutsceneCue({ key: 'victory', track: 20 }); cutscene.car.finishTick = 100; cutscene.music.frame();
  assert.equal(cutscene.music.state.landing, null, 'music someone else chose is left alone');
});

test('screens: one workshop performance, the story menu theme, the jukebox choice, and the pre-race garage after a retry', () => {
  const { audio, host, music } = director(2);
  music.frame();
  assert.deepEqual(audio.calls, ['track:2'], 'home plays the selected circuit');
  host.view = 'garage'; music.frame(); assert.equal(audio.calls.at(-1), `track:${WORKSHOP}`);
  for (const view of ['shop', 'custom', 'tuning', 'garage']) { host.view = view; music.frame(); }
  assert.equal(audio.calls.filter(call => call === `track:${WORKSHOP}`).length, 1, 'one performance across the workshop screens');
  host.view = 'story'; music.frame(); assert.equal(audio.calls.at(-1), `cue:menu:${STORY_MENU_TRACK}`);
  audio.source = 'song'; host.view = 'settings'; music.frame(); host.view = 'story'; music.frame();
  assert.equal(audio.calls.filter(call => call.startsWith('cue:menu')).length, 1, 'the menu theme is not restarted');
  // The jukebox in the settings: a chosen song stays through the menus until the next race.
  host.view = 'settings'; music.frame(); audio.setTrack(17); music.frame();
  for (const view of ['garage', 'home', 'story']) { host.view = view; music.frame(); }
  assert.equal(audio.calls.at(-1), 'track:17'); assert.equal(music.state.radio, 17);
  host.view = 'race'; music.startRace(2, null); assert.equal(music.state.radio, null);
  // The pre-race garage takes the workshop after a retry's short cue, and otherwise keeps the chapter's theme.
  host.view = 'cutscene'; music.frame(); audio.setCutsceneCue({ key: 'retry', track: RETRY_CUE_TRACK });
  host.view = 'pit'; music.frame(); assert.equal(audio.calls.at(-1), `track:${WORKSHOP}`);
  host.view = 'cutscene'; music.frame(); audio.setCutsceneCue({ key: 'intro', track: 13 });
  host.view = 'pit'; music.frame(); assert.equal(audio.calls.at(-1), 'cue:intro');
});

test('a long pause or a slow last lap splices in another cycle instead of wrapping to the intro', () => {
  const { audio, host, music, car } = director(0);
  host.view = 'race'; music.startRace(0, null); music.frame();
  const entry = audio.score!, bpm = entry.bpm;
  assert.equal(music.state.position, 0, 'a score just selected is at its start, not its end');
  // Paused with the music running: twenty beats before the score would wrap back to the intro's tail.
  audio.context.currentTime += (entry.beats - 20) * 60 / bpm; music.frame();
  const extended = audio.score!;
  assert.notEqual(extended, entry); assert.match(music.log.at(-1)!.detail!, /^racing /);
  assert.ok((extended.beats - 20) * 60 / bpm >= AHEAD_SECONDS, 'another ten minutes follow');
  // The copy runs to the old score's end, then the verse returns (with its kick and bass), not the intro.
  const song = songOf(0);
  assert.deepEqual(notesIn(extended, 20, 24).map(note => [note.channel, note.pitch]), notesIn(song, 32, 36).map(note => [note.channel, note.pitch]));
  // The last lap's finale is extended in its own key.
  car.progress = 2_000_100; music.frame(); assert.equal(music.state.phase, 'finale');
  const finale = audio.score!;
  audio.context.currentTime += (finale.beats - 10) * 60 / bpm; music.frame();
  assert.notEqual(audio.score, finale); assert.match(music.log.at(-1)!.detail!, /^finale /);
  assert.deepEqual(notesIn(audio.score!, 10, 14).map(note => note.pitch), notesIn(song, 192, 196).map(note => note.pitch), 'the final chorus comes round again');
});

test('a switch built while the clock moved is rebuilt at the new position', () => {
  const { audio, host, music, car } = director(1);
  host.view = 'race'; music.startRace(1, null); music.frame();
  audio.context.currentTime += 40;
  // The clock jumps by 0.4 s after the director first reads it, as if the build had stalled.
  let reads = 0; const base = audio.context.currentTime;
  Object.defineProperty(audio.context, 'currentTime', { get: () => base + (reads++ > 0 ? .4 : 0), configurable: true });
  const entry = audio.score!;
  car.finishTick = 3000; music.frame();
  const expected = ((base + .4 + .08) - (10 + .08)) * entry.bpm / 60, coda = audio.score!;
  assert.ok(Math.abs(Number(music.log.at(-1)!.detail!.split(' ')[1]!.split('->')[0]) - expected) < .01, 'the coda starts from where the music is when it is selected');
  // The selected score itself was rebuilt there: it opens with the notes the entry plays from that position
  // (the coda's boundary is at least a beat later).
  const copied = notesIn(entry, expected, expected + 1);
  assert.ok(copied.length > 0 && copied.every(note => coda.notes.some(copy => same(copy, { ...note, beat: note.beat - expected }))));
});

test('after a race, screens without their own song take home’s circuit, and only the settings jukebox counts as a choice', () => {
  const { audio, host, music, car } = director(2);
  music.frame(); host.view = 'race'; music.startRace(2, null); music.frame();
  car.finishTick = 3000; music.frame(); host.view = 'results'; music.frame();
  assert.equal(music.state.derived, true);
  host.view = 'history'; music.frame();
  assert.equal(audio.calls.at(-1), 'track:2', 'the race history plays the circuit instead of the coda’s silence');
  host.view = 'settings'; music.frame(); music.frame();
  assert.equal(music.state.radio, null, 'the director’s own change is not a jukebox pick');
  // Ending a scene on the way into the settings restores its song: that is not a pick either.
  host.view = 'cutscene'; music.frame(); host.view = 'settings'; audio.setTrack(5); music.frame();
  assert.equal(music.state.radio, null, 'a change that arrives with the view is not a jukebox pick');
  audio.setTrack(11); music.frame(); assert.equal(music.state.radio, 11);
  host.view = 'cutscene'; music.frame(); audio.setCutsceneCue({ key: 'intro', track: 4 }); music.frame();
  assert.equal(music.state.radio, null, 'a story scene changing the music ends the jukebox choice');
  // Story scenes, street races and the record store choose their own music.
  const other = director(2);
  other.music.frame(); other.host.view = 'race'; other.music.startRace(2, null); other.music.frame();
  other.car.finishTick = 3000; other.music.frame();
  const calls = other.audio.calls.length;
  other.host.view = 'cutscene'; other.music.frame();
  assert.equal(other.audio.calls.length, calls);
});

test('a story scene that opens under the race song’s ending holds its cue until the coda’s last note, then plays the latest one', () => {
  const cue = (key: string, track: number) => ({ key, track }) as unknown as Parameters<RaceMusic['cutsceneCue']>[0];
  const { audio, host, music, car } = director(0);
  host.view = 'race'; music.startRace(0, 3); music.frame();
  audio.context.currentTime += 60; car.finishTick = 4000; music.frame();
  assert.equal(music.state.phase, 'coda');
  const coda = audio.score!, ends = audio.startedAt + Math.max(...coda.notes.map(note => note.beat + note.duration)) * 60 / coda.bpm;
  assert.ok(ends - audio.context.currentTime > 8, 'the phrase, the last eight bars and the landing are still to come');
  // main.ts runs the field to the flag two seconds after the player's and opens the aftermath scene.
  audio.context.currentTime += 2; host.view = 'cutscene'; music.cutsceneCue(cue('3:victory:0', 5)); music.frame();
  assert.ok(!audio.calls.some(call => call.startsWith('cue:')), 'the ending plays on under the scene');
  assert.equal(music.state.held, '3:victory:0'); assert.equal(music.state.derived, true);
  // The player reads on: a later line's cue takes the held one's place.
  music.cutsceneCue(cue('3:victory:2', 6)); music.frame();
  audio.context.currentTime = ends - .05; music.frame();
  assert.ok(!audio.calls.some(call => call.startsWith('cue:')), 'held to the coda’s last note');
  audio.context.currentTime = ends + .01; music.frame();
  assert.deepEqual(audio.calls.filter(call => call.startsWith('cue:')), ['cue:3:victory:2'], 'the latest cue enters once');
  assert.equal(music.state.held, null);
  // From then on the scene's cues go straight through, as in a scene that follows no race.
  music.cutsceneCue(cue('3:victory:4', 7));
  assert.equal(audio.calls.at(-1), 'cue:3:victory:4');
  music.frame(); assert.equal(audio.calls.filter(call => call.startsWith('cue:')).length, 2);

  // Leaving the scene before the coda ends drops the held cue: the ending plays on over the results.
  const second = director(0);
  second.host.view = 'race'; second.music.startRace(0, 3); second.music.frame();
  second.audio.context.currentTime += 60; second.car.finishTick = 4000; second.music.frame();
  second.audio.context.currentTime += 2; second.host.view = 'cutscene'; second.music.cutsceneCue(cue('3:victory:0', 5)); second.music.frame();
  second.host.view = 'results'; second.music.frame();
  second.audio.context.currentTime += 600; second.music.frame();
  assert.ok(!second.audio.calls.some(call => call.startsWith('cue:')));
  assert.equal(second.music.state.held, null);

  // A scene that follows no race, and one opened after the coda has ended, play their cue at once.
  const third = director(0);
  third.host.view = 'cutscene'; third.music.cutsceneCue(cue('3:intro:0', 5));
  assert.equal(third.audio.calls.at(-1), 'cue:3:intro:0');
  const fourth = director(0);
  fourth.host.view = 'race'; fourth.music.startRace(0, 3); fourth.music.frame();
  fourth.audio.context.currentTime += 60; fourth.car.finishTick = 4000; fourth.music.frame();
  fourth.audio.context.currentTime += 600; fourth.host.view = 'cutscene'; fourth.music.cutsceneCue(cue('3:victory:0', 5));
  assert.equal(fourth.audio.calls.at(-1), 'cue:3:victory:0');
  // A new race forgets a cue left held.
  const fifth = director(0);
  fifth.host.view = 'race'; fifth.music.startRace(0, 3); fifth.music.frame();
  fifth.audio.context.currentTime += 60; fifth.car.finishTick = 4000; fifth.music.frame();
  fifth.host.view = 'cutscene'; fifth.music.cutsceneCue(cue('3:victory:0', 5));
  fifth.music.startRace(0, 3);
  assert.equal(fifth.music.state.held, null);
});
