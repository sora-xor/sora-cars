import test from 'node:test';
import assert from 'node:assert/strict';
import { GameAudio } from '../src/game/audio';
import { raceSongVolume } from '../src/game/race-mix';
import { CHAPTERS, RETRY_SCENE } from '../src/game/story';
import { resolveStoryShot } from '../src/game/story-scenes';
import { CUTSCENE_CUE_SHEETS, resolveCutsceneCue } from '../src/game/music-cues';
import { MUSIC_LIBRARY, makeScore } from '../src/game/music-score';
import { STORY_THEMES } from '../src/game/music-themes';
import { DELIVERY_THEME_TRACK, PLACE_THEMES, PLACE_THEME_BASE, REI_THEME_TRACK, RETRY_CUE_TRACK, storyScore, storySong } from '../src/game/story-place-themes';

/** Cue sheets and cue tests address chapters by stable id, not by place in play order. */
const byId = (id: number) => CHAPTERS.find(chapter => chapter.id === id)!;

test('sixteen new compositions have distinct written melodic, harmonic and rhythmic identities', () => {
  assert.equal(MUSIC_LIBRARY.length, 25);
  assert.equal(STORY_THEMES.length, 16);
  for (const key of ['hookA', 'hookB', 'verse', 'chorus'] as const) {
    assert.equal(new Set(STORY_THEMES.map(theme => JSON.stringify(theme[key]))).size, 16, `all ${key} parts are individually composed`);
  }
  const melodicFingerprints = new Set<string>();
  for (let index = 9; index < MUSIC_LIBRARY.length; index++) {
    const score = makeScore(index), root = MUSIC_LIBRARY[index]!.root;
    // The lead enters with the first full statement at beat 32.
    melodicFingerprints.add(JSON.stringify(score.notes.filter(note => note.channel === 1 && note.beat >= 32 && note.beat < 48).map(note => [note.beat, note.duration, note.pitch - root])));
    assert.equal(score.patches?.length, 4);
    assert.ok(score.notes.every(note => Number.isFinite(note.pitch) && note.pitch >= 0 && note.pitch <= 127 && note.duration > 0 && note.beat + note.duration <= score.beats));
  }
  assert.equal(melodicFingerprints.size, 16, 'the playable themes are not transpositions of each other');
});

test('all screenplay sequences have deliberate cues and every camera cut changes arrangement', () => {
  assert.equal(CUTSCENE_CUE_SHEETS.length, CHAPTERS.length);
  const used = new Set<number>();
  for (const chapter of CHAPTERS) for (const phase of ['intro', 'victory'] as const) {
    const sheet = CUTSCENE_CUE_SHEETS[chapter.id]![phase], lines = chapter[phase];
    assert.equal(sheet[0]!.from, 0); assert.ok(sheet.length >= 3);
    sheet.forEach((beat, index) => {
      assert.ok(beat.from >= 0 && beat.from < lines.length, `${chapter.id} ${phase} beat exists in the script`);
      if (index) assert.ok(beat.from > sheet[index - 1]!.from);
      assert.ok(['fade', 'cut', 'slow', 'powerdown'].includes(beat.transition));
      if (beat.track === null) { assert.equal(beat.entryBeat, 0, 'a silence has no entrance'); return; }
      assert.ok(storySong(beat.track)); used.add(beat.track);
      assert.ok(Number.isInteger(beat.entryBeat) && beat.entryBeat >= 0 && beat.entryBeat < storyScore(beat.track).beats, 'authored entrances remain inside the score');
    });
    lines.forEach((_, index) => {
      const shot = resolveStoryShot(lines, index), cue = resolveCutsceneCue(chapter.id, phase, index, shot);
      assert.ok(cue.narrative.length > 10); assert.ok(cue.arrangement.gains.every(Number.isFinite));
      if (!index) return;
      const previousShot = resolveStoryShot(lines, index - 1), previous = resolveCutsceneCue(chapter.id, phase, index - 1, previousShot);
      if (previousShot.shot !== shot.shot || previousShot.scene !== shot.scene) assert.notEqual(cue.arrangement.id, previous.arrangement.id, `${chapter.id} ${phase} line ${index} follows camera direction`);
      if (previousShot.shot === shot.shot && previousShot.scene === shot.scene && !sheet.some(beat => beat.from === index)) assert.deepEqual(cue, previous, 'held lines do not restart music');
    });
  }
  // December 2026 (OST): Rei's own theme joins the cue sheets for her own moments.
  assert.deepEqual([...used].sort((a, b) => a - b), [...Array.from({ length: 16 }, (_, i) => i + 9), ...PLACE_THEMES.map((_, i) => PLACE_THEME_BASE + i), REI_THEME_TRACK]);
});

test('each road chapter has its own score in the story cue numbering', () => {
  assert.equal(PLACE_THEMES.length, 6);
  assert.equal(MUSIC_LIBRARY.length, 25, 'the original 25 tracks retain their cue numbers');
  for (const key of ['hookA', 'hookB', 'verse', 'chorus'] as const) assert.equal(new Set([...STORY_THEMES, ...PLACE_THEMES].map(theme => JSON.stringify(theme[key]))).size, STORY_THEMES.length + PLACE_THEMES.length, `every ${key} is its own`);
  for (const [index, theme] of PLACE_THEMES.entries()) {
    const score = storyScore(PLACE_THEME_BASE + index);
    assert.equal(score.beats, 256, `${theme.name} is a full 64-bar composition`); assert.equal(score.patches?.length, 4);
    assert.ok(score.notes.every(note => Number.isFinite(note.pitch) && note.pitch >= 0 && note.pitch <= 127 && note.duration > 0 && note.beat + note.duration <= score.beats));
    assert.ok(!MUSIC_LIBRARY.some(song => song.file === theme.file));
  }
  // Each town's introduction opens on its own theme or the story theme it answers.
  for (const [id, theme] of [[12, 0], [13, 1], [14, 2], [16, 4], [17, 5]] as const) assert.equal(CUTSCENE_CUE_SHEETS[id]!.intro[0]!.track, PLACE_THEME_BASE + theme);
  const audio = new GameAudio(), shot = resolveStoryShot(byId(13).intro, 0);
  audio.setCutsceneCue(resolveCutsceneCue(13, 'intro', 0, shot));
  assert.equal(audio.musicState.title, 'Kudan Before Dawn'); assert.equal(audio.musicState.file, 'kudan-before-dawn');
});

test('Daichi’s breakfast tune returns from the promise through the delivery and the missed meal', () => {
  const cue = (chapter: number, phase: 'intro' | 'victory', line: number) =>
    resolveCutsceneCue(chapter, phase, line, resolveStoryShot(byId(chapter)[phase], line));
  assert.equal(cue(3, 'intro', 16).track, DELIVERY_THEME_TRACK);
  assert.equal(cue(3, 'victory', 16).track, null);
  assert.equal(cue(17, 'intro', 0).track, DELIVERY_THEME_TRACK);
  assert.equal(cue(17, 'victory', 3).track, null);
  const audio = new GameAudio();
  audio.setCutsceneCue(cue(17, 'victory', 3));
  audio.setCutsceneCue(cue(17, 'victory', 4));
  assert.equal(audio.musicState.file, 'two-places-set');
  assert.equal(audio.musicState.entryBeat, 128);
  assert.equal(audio.musicState.mood, 'tender');
  assert.equal(cue(9, 'victory', 5).track, DELIVERY_THEME_TRACK);
  assert.equal(cue(10, 'victory', 7).entryBeat, 192);
  assert.equal(cue(7, 'victory', 10).track, null);
});

test('returning themes enter developed phrases while Jun’s song grows from first note to premiere', () => {
  const cue = (chapter: number, phase: 'intro' | 'victory', line: number) => resolveCutsceneCue(chapter, phase, line, resolveStoryShot(byId(chapter)[phase], line));
  assert.equal(cue(7, 'victory', 9).entryBeat, 0, 'Jun first plays the opening on borrowed power');
  assert.equal(cue(9, 'victory', 3).entryBeat, 32, 'the public hearing gets his full statement');
  assert.equal(cue(11, 'intro', 7).entryBeat, 64, 'the finished song introduces its answering phrase');
  assert.equal(cue(11, 'victory', 3).entryBeat, 192, 'the premiere opens with the completed, lifted answer');
  assert.equal(cue(9, 'intro', 8).entryBeat, 192, 'returning the key earns the developed freedom theme');
  const audio = new GameAudio(), premiere = cue(11, 'victory', 3);
  audio.setCutsceneCue(premiere); const first = audio.musicState;
  assert.equal(first.entryBeat, 192); assert.equal(first.requestedEntryBeat, 192); assert.equal(first.transportBeat, 192);
  audio.setCutsceneCue(premiere); assert.deepEqual(audio.musicState, first);
  audio.setCutsceneCue(cue(11, 'victory', 4));
  assert.equal(audio.musicState.startedAt, first.startedAt); assert.equal(audio.musicState.transitions, first.transitions);
  assert.equal(audio.musicState.entryBeat, 192); assert.equal(audio.musicState.transportBeat, 192);
  audio.setCutsceneCue({ ...premiere, key: 'same-song-new-request', entryBeat: 64 });
  assert.equal(audio.musicState.requestedEntryBeat, 64, 'diagnostics distinguish the new cue request');
  assert.equal(audio.musicState.entryBeat, 192, 'a same-song narrative change keeps its actual entrance');
  assert.equal(audio.musicState.startedAt, first.startedAt); assert.equal(audio.musicState.transitions, first.transitions);
  for (const entryBeat of [-1, 256, Infinity, NaN]) {
    const before = audio.musicState;
    assert.throws(() => audio.setCutsceneCue({ ...premiere, key: `invalid-${entryBeat}`, entryBeat }), RangeError);
    assert.deepEqual(audio.musicState, before, 'an invalid entrance cannot change the active cue');
  }
  audio.setTrack(premiere.track!);
  assert.equal(audio.musicState.entryBeat, 0); assert.equal(audio.musicState.requestedEntryBeat, 0, 'the music library plays complete songs');
});

test('the dial changes the level of one continuous song on the ride from Hakone', () => {
  const audio = new GameAudio(), lines = byId(6).victory;
  const states = [0, 1, 2, 3, 4].map(index => {
    audio.setCutsceneCue(resolveCutsceneCue(6, 'victory', index, resolveStoryShot(lines, index)));
    return audio.musicState;
  });
  const [radio, low, waiting, up, blackout] = states;
  assert.equal(radio!.file, 'one-umbrella-two-chairs');
  assert.deepEqual(waiting, low);
  assert.ok(low!.stems.every((gain, index) => gain < radio!.stems[index]! / 10));
  assert.deepEqual(up!.stems, radio!.stems);
  assert.equal(up!.file, radio!.file);
  assert.equal(up!.transitions, radio!.transitions);
  assert.equal(up!.startedAt, radio!.startedAt);
  assert.equal(blackout!.silent, true);
  assert.equal(blackout!.transition, 'powerdown');
});

test('betrayal, intimate rain, public repair and consensual confession have separate intended music', () => {
  const cue = (chapter: number, phase: 'intro' | 'victory', line: number) => resolveCutsceneCue(chapter, phase, line, resolveStoryShot(byId(chapter)[phase], line));
  assert.equal(MUSIC_LIBRARY[cue(4, 'intro', 6).track!]!.file, 'one-umbrella-two-chairs');
  assert.equal(MUSIC_LIBRARY[cue(6, 'victory', 7).track!]!.file, 'dead-air-confession');
  assert.equal(cue(6, 'victory', 7).mood, 'tense');
  assert.equal(cue(6, 'victory', 10).mood, 'grief');
  assert.equal(MUSIC_LIBRARY[cue(7, 'intro', 2).track!]!.file, 'borrowed-power-waltz');
  assert.equal(MUSIC_LIBRARY[cue(11, 'victory', 3).track!]!.file, 'jun-the-first-light');
  assert.equal(MUSIC_LIBRARY[cue(11, 'victory', 7).track!]!.file, 'side-b-press-record');
  assert.equal(cue(11, 'victory', 7).mood, 'tender');
  assert.notEqual(cue(4, 'victory', 4).track, cue(4, 'victory', 5).track, 'the threatening phone call interrupts the romance');
});

test('the score cuts on interruptions, swells into intimacy and falls silent where the story does', () => {
  const cue = (chapter: number, phase: 'intro' | 'victory', line: number) => resolveCutsceneCue(chapter, phase, line, resolveStoryShot(byId(chapter)[phase], line));
  // Two a.m.: the broadcast power dies, the room is dead air, then the betrayal creeps in.
  assert.equal(cue(6, 'victory', 4).track, null); assert.equal(cue(6, 'victory', 4).transition, 'powerdown');
  assert.equal(cue(6, 'victory', 5).track, null);
  assert.equal(MUSIC_LIBRARY[cue(6, 'victory', 6).track!]!.file, 'dead-air-confession'); assert.equal(cue(6, 'victory', 6).transition, 'slow');
  assert.equal(cue(4, 'victory', 5).transition, 'cut', 'the sponsor’s call interrupts the umbrella scene');
  assert.equal(cue(9, 'intro', 8).transition, 'cut', 'returning the key is decisive');
  // Ren leaves silence after Jun's song; Aki speaks into it, and the love theme answers.
  assert.equal(cue(11, 'victory', 4).track, cue(11, 'victory', 3).track);
  assert.equal(cue(11, 'victory', 5).track, null); assert.equal(cue(11, 'victory', 5).transition, 'slow');
  assert.equal(MUSIC_LIBRARY[cue(11, 'victory', 6).track!]!.file, 'side-b-press-record'); assert.equal(cue(11, 'victory', 6).transition, 'slow');
  const audio = new GameAudio();
  audio.setCutsceneCue(cue(6, 'intro', 13)); const playing = audio.musicState;
  audio.setCutsceneCue(cue(6, 'victory', 4));
  assert.equal(audio.musicState.silent, true); assert.equal(audio.musicState.track, null);
  assert.equal(audio.musicState.transitions, playing.transitions + 1);
  audio.setCutsceneCue(cue(6, 'victory', 5));
  assert.equal(audio.musicState.silent, true); assert.equal(audio.musicState.transitions, playing.transitions + 1, 'a held silence changes nothing');
  audio.setCutsceneCue(cue(6, 'victory', 6));
  assert.equal(audio.musicState.silent, false); assert.equal(audio.musicState.file, 'dead-air-confession'); assert.equal(audio.musicState.transition, 'slow');
  audio.setCutsceneCue(cue(6, 'victory', 4)); audio.endCutscene();
  assert.equal(audio.musicState.silent, false, 'skipping out of a silence brings the last song back');
  assert.equal(audio.musicState.source, 'song');
});

test('audio transport holds on repeated dialogue, morphs on an angle and changes song on the deadline', () => {
  const audio = new GameAudio(), lines = CHAPTERS[0]!.intro;
  const cue = (line: number) => resolveCutsceneCue(0, 'intro', line, resolveStoryShot(lines, line));
  audio.setCutsceneCue(cue(0)); const start = audio.musicState;
  audio.setCutsceneCue(cue(0)); assert.deepEqual(audio.musicState, start);
  audio.setCutsceneCue(cue(1)); const angle = audio.musicState;
  assert.equal(angle.transitions, start.transitions); assert.equal(angle.startedAt, start.startedAt);
  assert.equal(angle.arrangementChanges, start.arrangementChanges + 1); assert.notDeepEqual(angle.stems, start.stems);
  audio.setCutsceneCue(cue(2)); assert.deepEqual(audio.musicState, angle);
  audio.setCutsceneCue(cue(3)); assert.equal(audio.musicState.transitions, start.transitions + 1);
  assert.notEqual(audio.musicState.title, start.title);
  audio.setCutsceneCue(cue(1)); assert.equal(audio.musicState.title, start.title, 'Back restores the authored cue');
  audio.setVolumes(.22, .63); audio.setExternalMusic(true); audio.setCutsceneCue(cue(3));
  assert.equal(audio.musicState.external, true); assert.equal(audio.musicState.audible, false); assert.equal(audio.musicState.volume, .22);
  audio.endCutscene(); assert.equal(audio.musicState.source, 'song'); assert.equal(audio.musicState.cue, null);
  audio.setTrack(1); assert.equal(audio.musicState.title, 'Harbor Signals'); assert.equal(audio.effectsVolume, .63);
  // December 2026 (OST): a retry no longer spends Borrowed Power Waltz; it gets its own short cue, then quiet.
  for (const chapter of CHAPTERS) assert.equal(resolveCutsceneCue(chapter.id, 'retry', 0, resolveStoryShot(RETRY_SCENE, 0)).track, RETRY_CUE_TRACK);
});

test('the soundtrack leads the race mix while the engine sounds', () => {
  const audio = new GameAudio(); audio.setVolumes(.25, .35);
  assert.equal(audio.musicState.level, 0, 'music that is switched off has no level');
  audio.musicEnabled = true;
  assert.equal(audio.musicState.raceMix, false); assert.equal(audio.musicState.level, .25);
  audio.drive(1400, true); assert.equal(audio.musicState.raceMix, true);
  assert.equal(audio.musicState.level, 1, 'the music comes up fourfold over the engine');
  audio.drive(1500, true, true, { controls: 33 }); assert.equal(audio.musicState.level, 1);
  audio.setVolumes(.5, .35); assert.equal(audio.musicState.level, 2, 'the slider still sets the level');
  audio.setExternalMusic(true); assert.equal(audio.musicState.level, 0, 'a recorded race song owns the music slot');
  audio.setExternalMusic(false); assert.equal(audio.musicState.level, 2);
  audio.stopDrive(); assert.equal(audio.musicState.level, .5, 'a pause or the finish settles the music back');
  audio.drive(900, false); assert.equal(audio.musicState.raceMix, false);
  audio.drive(Number.NaN, true); assert.equal(audio.musicState.raceMix, false, 'no lift without a sounding engine');
  assert.equal(audio.musicState.volume, .5); assert.equal(audio.effectsVolume, .35, 'the saved sliders are untouched');
  // A recorded race song (−16 LUFS master) lands where the lifted synthesized music does.
  assert.ok(Math.abs(raceSongVolume(.3) - .4) < 1e-9); assert.equal(raceSongVolume(0), 0); assert.equal(raceSongVolume(1), 1);
});
