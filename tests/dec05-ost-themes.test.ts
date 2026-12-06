import test from 'node:test';
import assert from 'node:assert/strict';
import { GameAudio } from '../src/game/audio';
import { CUTSCENE_CUE_SHEETS, menuMusicCue, resolveCutsceneCue } from '../src/game/music-cues';
import { parseMelody, parseProgression } from '../src/game/music-composer';
import { MUSIC_LIBRARY, type ScoreNote } from '../src/game/music-score';
import { STORY_THEMES } from '../src/game/music-themes';
import { CHAPTERS, RETRY_SCENE } from '../src/game/story';
import { resolveStoryShot } from '../src/game/story-scenes';
import { PLACE_THEMES, REI_THEME_TRACK, RETRY_CUE, RETRY_CUE_TRACK, SCORED_THEMES, SCORED_THEME_BASE, STORY_MENU_TRACK, storyScore, storySong } from '../src/game/story-place-themes';

const mod = (value: number, size: number) => ((value % size) + size) % size;
const between = (notes: readonly ScoreNote[], channel: number, from: number, to: number) => notes.filter(note => note.channel === channel && note.beat >= from - 1e-9 && note.beat < to - 1e-9);
const byId = (id: number) => CHAPTERS.find(chapter => chapter.id === id)!;
const THEMES = SCORED_THEMES.map((spec, index) => ({ spec, track: SCORED_THEME_BASE + index, score: storyScore(SCORED_THEME_BASE + index) }));
const SECTIONS = { verse: 32, chorus: 64, answer: 96, bridge: 128, solo: 160, final: 192 };

test('two new scored themes and a retry cue join the story numbering without moving any released track', () => {
  assert.equal(MUSIC_LIBRARY.length, 25); assert.equal(PLACE_THEMES.length, 6);
  assert.deepEqual(THEMES.map(theme => [theme.track, theme.spec.file]), [[REI_THEME_TRACK, 'in-her-own-hand'], [STORY_MENU_TRACK, 'request-line-1am']]);
  assert.equal(storySong(RETRY_CUE_TRACK).file, 'take-a-breath');
  assert.throws(() => storySong(RETRY_CUE_TRACK + 1), RangeError);
  const files = new Set([...MUSIC_LIBRARY, ...PLACE_THEMES].map(song => song.file));
  for (const { spec, score } of THEMES) {
    assert.ok(!files.has(spec.file));
    assert.equal(score.beats, 256); assert.equal(score.patches?.length, 4);
    assert.ok(score.notes.every(note => Number.isFinite(note.pitch) && note.pitch >= 0 && note.pitch <= 127 && note.duration > 0 && note.beat >= 0 && note.beat + note.duration <= score.beats + 1e-9));
  }
  for (const key of ['hookA', 'hookB', 'verse', 'chorus'] as const) {
    const all = [...STORY_THEMES, ...PLACE_THEMES, ...SCORED_THEMES].map(theme => JSON.stringify(theme[key]));
    assert.equal(new Set(all).size, all.length, `every ${key} is its own`);
  }
});

test('every written note survives the arranger: hooks, middle eight, solo and the answering voice', () => {
  for (const { spec, score } of THEMES) {
    const swing = spec.swing ?? 0;
    const expect = (text: string, start: number) => parseMelody(text, spec.name).map(note => [start + note.beat + (swing && Math.abs(mod(note.beat * 4, 2) - 1) < 1e-6 ? swing : 0), note.pitch]);
    const actual = (channel: number, from: number) => between(score.notes, channel, from, from + 32).map(note => [note.beat, note.pitch]);
    const close = (a: number[][], b: number[][], label: string) => {
      assert.equal(a.length, b.length, label);
      a.forEach(([beat, pitch], index) => { assert.ok(Math.abs(beat! - b[index]![0]!) < 1e-3, label); assert.equal(pitch, b[index]![1], `${label}: the composer's fit left the written pitch alone`); });
    };
    close(actual(1, SECTIONS.verse), expect(spec.hookA, SECTIONS.verse), `${spec.name} hook A`);
    close(actual(1, SECTIONS.chorus), expect(spec.hookB, SECTIONS.chorus), `${spec.name} hook B`);
    close(actual(1, SECTIONS.bridge), expect(spec.bridgeMelody, SECTIONS.bridge), `${spec.name} middle eight`);
    close(actual(1, SECTIONS.solo), expect(spec.soloMelody, SECTIONS.solo), `${spec.name} solo`);
    if (spec.answerCounter) close(actual(2, SECTIONS.answer), expect(spec.answerCounter, SECTIONS.answer), `${spec.name} answering voice`);
    // The final chorus is hook B, lifted if the song lifts, and doubled an octave below.
    const final = between(score.notes, 1, SECTIONS.final, SECTIONS.final + 32), hookB = parseMelody(spec.hookB, spec.name);
    assert.equal(final.length, hookB.length * 2);
    assert.deepEqual([...new Set(final.map(note => note.pitch))].sort((a, b) => a - b), [...new Set(hookB.flatMap(note => [note.pitch + (spec.lift ?? 0), note.pitch + (spec.lift ?? 0) - 12]))].sort((a, b) => a - b));
  }
});

test('written lines sit on the harmony: long strong-beat notes on chord tones or clear tensions, singable leaps, the lift prepared', () => {
  for (const { spec } of THEMES) {
    const tonic = mod(spec.root, 12);
    const chordAt = (text: string, beat: number) => {
      let at = 0;
      for (const chord of parseProgression(text, spec.name)) { if (beat < at + chord.beats) return chord.tones.map(tone => mod(tonic + chord.degree + tone, 12)); at += chord.beats; }
      throw new RangeError('outside the progression');
    };
    for (const [text, harmony, label] of [[spec.hookA, spec.verse, 'hook A'], [spec.hookB, spec.chorus, 'hook B'], [spec.bridgeMelody, spec.bridge, 'middle eight'], [spec.soloMelody, spec.verse, 'solo']] as const) {
      const notes = parseMelody(text, `${spec.name} ${label}`);
      for (const note of notes.filter(note => note.beat % 1 === 0 && note.duration >= 1)) {
        // The solo's last bar is the lift's pivot when the song lifts; it is checked against that chord below.
        if (label === 'solo' && spec.lift && note.beat >= 28) continue;
        // A chord tone, or a tension a whole step clear of every chord tone (a ninth over the sixth chord, say).
        const tones = chordAt(harmony, note.beat), pc = mod(note.pitch, 12);
        assert.ok(tones.includes(pc) || tones.every(tone => ![1, 11].includes(mod(pc - tone, 12))), `${spec.name} ${label}: ${note.pitch} at ${note.beat} sits on the harmony`);
      }
      notes.slice(1).forEach((note, index) => assert.ok(Math.abs(note.pitch - notes[index]!.pitch) <= 12, `${spec.name} ${label}: no leap beyond an octave`));
    }
    if (spec.lift) {
      // The pivot bar: V7sus4 then V7 of the lifted key.
      const pivot = mod(tonic + 7 + spec.lift, 12), sus = [0, 5, 7, 10].map(t => mod(pivot + t, 12)), dominant = [0, 4, 7, 10].map(t => mod(pivot + t, 12));
      for (const note of parseMelody(spec.soloMelody, spec.name).filter(note => note.beat >= 28 && note.beat % 1 === 0)) assert.ok((note.beat < 30 ? sus : dominant).includes(mod(note.pitch, 12)), `${spec.name}: the solo's last bar leads into the lift`);
    }
  }
});

test('ranges, density and no half steps against held written notes', () => {
  for (const { spec, score } of THEMES) {
    const range = (channel: number) => { const pitches = score.notes.filter(note => note.channel === channel).map(note => note.pitch); return [Math.min(...pitches), Math.max(...pitches)]; };
    const [leadLow, leadHigh] = range(1), [bassLow, bassHigh] = range(0), [padLow, padHigh] = range(3);
    assert.ok(leadLow >= 60 && leadHigh <= 93, `${spec.name} lead ${leadLow}-${leadHigh}`);
    assert.ok(bassLow >= 28 && bassHigh <= 60, `${spec.name} bass ${bassLow}-${bassHigh}`);
    assert.ok(padLow >= 54 && padHigh <= 79, `${spec.name} pads ${padLow}-${padHigh}`);
    assert.ok(range(2)[1] <= 96);
    for (let bar = 0; bar < 64; bar++) {
      assert.ok(between(score.notes, 1, bar * 4, bar * 4 + 4).length <= 32, `${spec.name} bar ${bar + 1}: lead density`);
      assert.ok(between(score.notes, 0, bar * 4, bar * 4 + 4).length <= 8, `${spec.name} bar ${bar + 1}: bass density`);
    }
    // The solo climbs above the verse statement and the middle eight leaves room (fewer notes than the solo).
    assert.ok(Math.max(...between(score.notes, 1, 160, 192).map(note => note.pitch)) > Math.max(...between(score.notes, 1, 32, 64).map(note => note.pitch)));
    assert.ok(between(score.notes, 1, 128, 160).length < between(score.notes, 1, 160, 192).length);
    const written = score.notes.filter(note => (note.channel === 1 && note.beat >= 128 && note.beat < 192) || (spec.answerCounter && note.channel === 2 && note.beat >= 96 && note.beat < 128));
    for (const line of written.filter(note => note.duration >= .45)) for (const other of score.notes) {
      if ((other.channel !== 2 && other.channel !== 3) || other === line || other.channel === line.channel) continue;
      if (other.beat < line.beat + line.duration - 1e-6 && line.beat < other.beat + other.duration - 1e-6) {
        assert.ok(mod(line.pitch - other.pitch, 12) !== 1 && Math.abs(line.pitch - other.pitch) !== 1, `${spec.name}: ${other.pitch} against the written ${line.pitch} at ${line.beat}`);
      }
    }
  }
});

test('the retry cue is five bars that die on an open fifth, then the scene is quiet', () => {
  const score = storyScore(RETRY_CUE_TRACK), end = Math.max(...score.notes.map(note => note.beat + note.duration));
  assert.equal(score.bpm, 78); assert.ok(end <= 20); assert.ok(score.beats - end >= 4000, 'it plays once');
  assert.ok(score.notes.every(note => note.channel !== 9), 'no drums: three lines of reassurance');
  const last = score.notes.filter(note => note.channel === 3 && note.beat === 16).map(note => mod(note.pitch, 12));
  assert.deepEqual([...new Set(last)].sort((a, b) => a - b), [2, 7], 'G and D without a third');
  assert.equal(mod(score.notes.filter(note => note.channel === 0).at(-1)!.pitch, 12), 7);
  for (const lead of score.notes.filter(note => note.channel === 1)) for (const pad of score.notes.filter(note => note.channel === 3)) {
    if (pad.beat < lead.beat + lead.duration && lead.beat < pad.beat + pad.duration) assert.ok(Math.abs(lead.pitch - pad.pitch) !== 1 && mod(lead.pitch - pad.pitch, 12) !== 1, `retry cue: ${lead.pitch} over ${pad.pitch}`);
  }
  assert.equal(RETRY_CUE.parts.length, 4);
});

test('Rei’s own moments play her theme, the documents keep Carbon Copy, and a retry plays its own cue', () => {
  const cue = (id: number, phase: 'intro' | 'victory' | 'retry', line: number) => resolveCutsceneCue(id, phase, line, resolveStoryShot(phase === 'retry' ? RETRY_SCENE : byId(id)[phase], line));
  const rei = [[1, 'victory', 6], [2, 'intro', 4], [5, 'intro', 10], [10, 'victory', 2], [16, 'victory', 4]] as const;
  for (const [id, phase, line] of rei) assert.equal(cue(id, phase, line).track, REI_THEME_TRACK, `${id} ${phase} ${line}`);
  assert.equal(MUSIC_LIBRARY[cue(9, 'victory', 1).track!]!.file, 'carbon-copy-testimony', 'Rei reads the mileage: the documents keep their theme');
  const reiBeats = CUTSCENE_CUE_SHEETS.flatMap(sheet => [...sheet.intro, ...sheet.victory]).filter(beat => beat.track === REI_THEME_TRACK);
  assert.equal(reiBeats.length, 5); assert.ok(reiBeats.every(beat => /Rei/.test(beat.narrative)));
  for (const chapter of CHAPTERS) assert.equal(cue(chapter.id, 'retry', 0).track, RETRY_CUE_TRACK);
  const audio = new GameAudio();
  audio.setCutsceneCue(cue(1, 'victory', 6));
  assert.equal(audio.musicState.file, 'in-her-own-hand'); assert.equal(audio.musicState.title, 'In Her Own Hand'); assert.equal(audio.musicState.entryBeat, 32);
  audio.setCutsceneCue(cue(3, 'retry', 0));
  assert.equal(audio.musicState.file, 'take-a-breath'); assert.equal(audio.musicState.silent, false);
});

test('the story menu theme plays as a screen cue and hands its performance to the next view', () => {
  const audio = new GameAudio();
  audio.setTrack(0);
  const menu = menuMusicCue(STORY_MENU_TRACK, 'Choosing a side of the tape: the story menu');
  audio.setCutsceneCue(menu);
  const playing = audio.musicState;
  assert.equal(playing.file, 'request-line-1am'); assert.equal(playing.title, 'Request Line, 1:00 A.M.'); assert.equal(playing.source, 'cutscene');
  assert.equal(playing.transition, 'slow'); assert.equal(playing.arrangement, 'menu'); assert.deepEqual(playing.stems, [1, 1, 1, 1, 1]);
  audio.setCutsceneCue(menu); assert.deepEqual(audio.musicState, playing, 'the same screen cue changes nothing');
  audio.endCutscene();
  assert.equal(audio.musicState.source, 'song'); assert.equal(audio.musicState.file, 'request-line-1am'); assert.equal(audio.musicState.transitions, playing.transitions);
});
