import type { GameAudio } from './audio';
import type { RaceState } from './engine';
import { MUSIC_LIBRARY, makeScore, type MusicScore, type ScoreNote } from './music-score';
import { menuMusicCue, type CutsceneMusicCue } from './music-cues';
import { raceResultPlaces } from './presentation';
import { RETRY_CUE_TRACK, STORY_MENU_TRACK } from './story-place-themes';

/**
 * The circuit races' music director and the menus' own songs. It plays only through
 * GameAudio's public calls (setTrack, setScore, setCutsceneCue), with scores cut from
 * the course song's own notes, so audio.ts and every released score stay as they are.
 *
 * - The course song's introduction plays once, timed so the band's first full bar lands
 *   on GO. The race then cycles verse, chorus, answer and solo, so the sparse intro never
 *   returns mid-race (the plain song wrapped into it every 98–122 s).
 * - The player's last lap enters the song's lifted finale at the next four-bar phrase.
 * - At the player's line the current phrase finishes, the song's own final eight bars
 *   play once, and a landing in the song's key and voices marks the placing. At a wreck
 *   the band drops out, a bar of silence follows, then the outro without drums or melody.
 *   Silence follows on the results.
 * - A story scene that opens while that ending still sounds (the field is run to the flag two seconds
 *   after the player's) opens under it: the scene's own cue waits until the ending has played.
 *
 * Every join inside a score is scheduled by the engine on the beat. A switch from
 * JavaScript crossfades into a copy of the very notes already playing, aligned to the
 * audio clock, so it is not heard as a switch; the new material starts at a phrase.
 */

/** GameAudio's `fade` starts the next score this long after the call (TRANSITIONS.fade.lead). */
export const SCORE_LEAD_SECONDS = 0.08;
const SECTION = 32, PHRASE = 16, BAR = 4;
/** Sections of the shared 64-bar form, in quarter-note beats (music-composer.ts SONG_FORM). */
const FORM = { intro: 0, verse: 32, chorus: 64, answer: 96, bridge: 128, solo: 160, final: 192, outro: 224, end: 256 } as const;
const KICK = 36, SNARE = 38, TOM_LO = 45, TOM_MID = 48, CRASH = 49, TOM_HI = 50, HAT = 42;
/** A local race's time limit after GO (ARCADE_REAL_MAX_TICKS at 30 Hz). */
export const RACE_SECONDS = 300;
/** How far ahead every race score reaches: the time limit, and as long again. A hidden tab stops the game
 * loop (and pauses the race) while the music plays on, so nothing can splice until the player returns;
 * on any frame within two phrases of the end, the score is extended by this much again. */
export const AHEAD_SECONDS = 2 * RACE_SECONDS;
/** The race edit repeats verse, chorus, answer and solo; the finale repeats final chorus, verse and chorus. */
const RACE_CYCLE = 4 * SECTION, FINALE_CYCLE = 3 * SECTION;
/** A one-shot's silent tail: the engine loops a score at `beats`, so a coda ends in a long rest (2^20 beats, days at
 * any tempo; 4096 beats ran out after about half an hour on an idle results screen and the ending played again). */
const SILENT_TAIL_BEATS = 2 ** 20;
/** The latest a phrase may still be waited for: past this the score would wrap. */
const WRAP_GUARD = 2 * PHRASE;

export type RaceLanding = 'win' | 'podium-2' | 'podium-3' | 'finish' | 'wreck';
const WORKSHOP_TRACK = MUSIC_LIBRARY.findIndex(song => song.file === 'soramotos-workshop');
const SHOWDOWN_TRACK = MUSIC_LIBRARY.findIndex(song => song.file === 'outrun-the-dawn');
/** The harbor showdown (chapter id 10) races to its own final-challenge theme, as its grid cue promises. */
const SHOWDOWN_CHAPTER = 10;
const WORKSHOP_VIEWS: ReadonlySet<string> = new Set(['garage', 'shop', 'custom', 'tuning']);
/** Screens without a song of their own: reached straight from the results, they take home's circuit
 * instead of the coda's silence. Story scenes, street races and the record store choose their own music. */
const CIRCUIT_VIEWS: ReadonlySet<string> = new Set(['prove', 'proofs', 'history', 'lobby', 'room', 'settings']);
/** A switch built while the clock moved by more than this is rebuilt, so the copied notes line up. */
const CLOCK_TOLERANCE_SECONDS = 0.004;

/** Where 8-bar sections fall in a derived score: from `from` on, at `anchor` + 32k. */
interface GridRegion { from: number; anchor: number; }
/** A score this director selected, with its phrase grid and key shift (the finale's lift). */
export interface DerivedScore { score: MusicScore; regions: readonly GridRegion[]; shifts: readonly { from: number; shift: number }[]; }
interface Piece { at: number; from: number; to: number; transpose?: number; channels?: readonly number[]; velocity?: number; }

const clampVelocity = (value: number) => Math.max(1, Math.min(127, Math.round(value)));
const mod = (value: number, size: number) => ((value % size) + size) % size;

const songs = new Map<number, MusicScore>();
/** The library song, composed once: a switch must not wait on the composer between reading the clock and starting. */
export function songOf(index: number): MusicScore {
  let song = songs.get(index);
  if (!song) { song = makeScore(index); songs.set(index, song); }
  return song;
}

/** The song's notes in [from, to), moved to `at`; drums never transpose. */
export function placePiece(song: MusicScore, piece: Piece, sourceBeats?: number[]): ScoreNote[] {
  const notes: ScoreNote[] = [];
  for (const note of song.notes) {
    if (note.beat < piece.from - 1e-9 || note.beat >= piece.to - 1e-9) continue;
    if (piece.channels && !piece.channels.includes(note.channel)) continue;
    sourceBeats?.push(note.beat);
    notes.push({ ...note, beat: piece.at + note.beat - piece.from, duration: Math.min(note.duration, piece.to - note.beat),
      pitch: note.pitch + (note.channel === 9 ? 0 : piece.transpose ?? 0), velocity: clampVelocity(note.velocity * (piece.velocity ?? 1)) });
  }
  return notes;
}
function finish(name: string, song: MusicScore, notes: ScoreNote[], beats: number): MusicScore {
  notes.sort((a, b) => a.beat - b.beat || a.channel - b.channel || a.pitch - b.pitch);
  return { name, bpm: song.bpm, beats, notes, patches: song.patches, fx: song.fx };
}
const beatsFor = (song: MusicScore, seconds: number) => seconds * song.bpm / 60;

/** One cycle of the race edit from `at`: verse, chorus, answer and solo. A lifted song's solo ends
 * on its pivot into the new key; the race edit takes that bar from the verse's turnaround instead,
 * without its melody, so the verse returns home. */
function raceCycle(index: number, at: number): Piece[] {
  const lift = MUSIC_LIBRARY[index]!.lift ?? 0;
  const pieces: Piece[] = [{ at, from: FORM.verse, to: FORM.bridge }, { at: at + 3 * SECTION, from: FORM.solo, to: lift ? FORM.final - BAR : FORM.final }];
  if (lift) pieces.push({ at: at + RACE_CYCLE - BAR, from: FORM.verse + SECTION - BAR, to: FORM.chorus, channels: [0, 2, 3, 9] });
  return pieces;
}
/** One cycle of the finale from `at`: the lifted final chorus, then the verse and chorus raised to its key. */
function finaleCycle(index: number, at: number): Piece[] {
  const lift = MUSIC_LIBRARY[index]!.lift ?? 0;
  return [{ at, from: FORM.final, to: FORM.outro }, { at: at + SECTION, from: FORM.verse, to: FORM.chorus, transpose: lift },
    { at: at + 2 * SECTION, from: FORM.chorus, to: FORM.answer, transpose: lift }];
}

/** The race edit: the intro once (under the countdown), then race cycles for the race limit after GO. */
export function raceEdit(index: number): DerivedScore {
  const song = songOf(index), pieces: Piece[] = [{ at: 0, from: FORM.intro, to: FORM.verse }];
  let at = SECTION;
  while (at < SECTION + beatsFor(song, AHEAD_SECONDS)) { pieces.push(...raceCycle(index, at)); at += RACE_CYCLE; }
  const notes = pieces.flatMap(piece => placePiece(song, piece));
  return { score: finish(song.name, song, notes, at), regions: [{ from: 0, anchor: 0 }], shifts: [{ from: 0, shift: 0 }] };
}

/** The finale for the last lap: (a lifted song's pivot bar,) then finale cycles. */
function finalePieces(index: number): { pieces: Piece[]; end: number; music: number } {
  const lift = MUSIC_LIBRARY[index]!.lift ?? 0, song = songOf(index), pieces: Piece[] = [];
  let at = 0;
  if (lift) { pieces.push({ at, from: FORM.final - BAR, to: FORM.final }); at += BAR; }
  const music = at, total = at + beatsFor(song, AHEAD_SECONDS);
  while (at < total) { pieces.push(...finaleCycle(index, at)); at += FINALE_CYCLE; }
  return { pieces, end: at, music };
}

/** Prepare the last lap's ten minutes of music with the opening grid. Only the
 * short crossfade and the exact beat of the join depend on the audio clock.
 * The composer sorts by beat, channel and pitch. Each piece keeps that order
 * (one transposition per channel), and these sections never overlap. */
function prepareFinale(index: number) {
  const song = songOf(index), { pieces, end, music } = finalePieces(index);
  const sections = pieces.map(piece => {
    const original: number[] = [];
    const notes = placePiece(song, piece, original);
    return { piece, original, notes };
  });
  return { sections, end, music };
}

/** Tonic and quality of a library song. */
function keyOf(index: number) {
  const spec = MUSIC_LIBRARY[index]!, minor = ['minor', 'dorian', 'phrygian', 'harmonic'].includes(spec.mode);
  const scale = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11], phrygian: [0, 1, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11] }[spec.mode];
  return { tonic: mod(spec.root, 12), minor, scale };
}
/** The pitch of class `pc` nearest `target`. */
const near = (pc: number, target: number) => { const base = target - mod(target - pc, 12); return target - base > 6 ? base + 12 : base; };

/** The landing after the song's last eight bars, composed in its key for the line it marks.
 * win: a four-bar brass-and-band fanfare, I – ♭VI ♭VII – I, major even in a minor song;
 * podium: a two-bar IV – I answer in the song's own mode (second place in sixths, third a single pickup);
 * finish: the tonic, soft; wreck: an unresolved ♭VI, pads and bass alone. */
export function landingNotes(index: number, landing: RaceLanding, at: number): ScoreNote[] {
  const { tonic, minor, scale } = keyOf(index), song = songOf(index), notes: ScoreNote[] = [];
  const lead = song.notes.filter(note => note.channel === 1).map(note => note.pitch);
  const center = lead.length ? (Math.min(...lead) + Math.max(...lead)) / 2 : 72;
  const top = near(tonic, Math.round(center) + 2), bassRoot = near(tonic, 38), padRoot = near(tonic, 57);
  const add = (channel: number, beat: number, duration: number, pitch: number, velocity: number) =>
    notes.push({ channel, beat: at + beat, duration, pitch, velocity: clampVelocity(velocity) });
  const chord = (beat: number, duration: number, root: number, intervals: readonly number[], velocity: number) => {
    for (const interval of intervals) add(3, beat, duration, root + interval, velocity);
  };
  // The tonic chord's colour is the mode's own ninth; phrygian's flat ninth would grate, so it doubles the root.
  const nine = scale[1] === 2 ? 14 : 12;
  const degree = (step: number) => top + Math.floor(step / 7) * 12 + (MUSIC_LIBRARY[index]!.mode === 'lydian' ? [0, 2, 4, 5, 7, 9, 11] : scale)[mod(step, 7)]!;
  if (landing === 'win') {
    const major = [0, 4, 7, 14], flatSix = padRoot - 4, flatSeven = padRoot - 2;
    for (const [beat, length] of [[0, .5], [1.5, .4], [3, .9]] as const) chord(beat, length, padRoot, major, 92);
    // The last chord is a 6/9: no major seventh a half step under the tonic the melody lands on.
    chord(4, 1.9, flatSix, major, 90); chord(6, 1.9, flatSeven, major, 94); chord(8, 7.5, padRoot, [0, 4, 7, 9, 14], 96);
    for (let step = 0; step < 8; step++) add(0, step / 2, .42, bassRoot + (step % 2 ? 12 : 0), step % 2 ? 84 : 104);
    add(0, 4, 1.9, bassRoot - 4, 100); add(0, 6, 1.9, bassRoot - 2, 102); add(0, 8, 7.5, bassRoot, 108);
    // 5 1 3 5 | 3 5 · | 1 ♭7 1 2 | 3 — 5, over the tonic (major scale whatever the song's mode): it ends open, unlike second place
    const m = (semitones: number) => top + semitones;
    for (const [beat, length, pitch] of [[0, .45, m(-5)], [.5, .45, m(0)], [1, .45, m(4)], [1.5, 1.4, m(7)], [3, .45, m(4)], [3.5, .45, m(7)],
      [4, 1.45, m(0)], [5.5, .45, m(-2)], [6, .95, m(0)], [7, .95, m(2)], [8, 1.9, m(4)], [10, 5.5, m(7)]] as const) add(1, beat, length, pitch, beat === 0 || beat === 8 || beat === 10 ? 110 : 100);
    add(1, 10, 5.5, m(0), 74);
    add(9, 0, .5, CRASH, 112); add(9, 0, .1, KICK, 118); add(9, 2, .1, KICK, 104);
    for (const beat of [1, 3, 5]) add(9, beat, .1, SNARE, 100);
    for (let step = 0; step < 6; step++) add(9, step / 2, .06, HAT, step % 2 ? 46 : 64);
    add(9, 4, .1, KICK, 110);
    for (const [beat, drum, velocity] of [[6, TOM_HI, 96], [6.5, TOM_HI, 100], [7, TOM_MID, 104], [7.5, TOM_LO, 112]] as const) add(9, beat, .2, drum, velocity);
    add(9, 8, .5, CRASH, 120); add(9, 8, .1, KICK, 124);
    return notes;
  }
  if (landing === 'podium-2' || landing === 'podium-3') {
    // IV in the song's own mode, stacked from its scale (IV7 in dorian, iv7 in minor); lydian borrows the major IV.
    // Its colour tone is the seventh, else the ninth or sixth: whichever sits no half step under the melody.
    const third = minor ? 3 : 4, iv = padRoot + 5, steps = MUSIC_LIBRARY[index]!.mode === 'lydian' ? [0, 2, 4, 5, 7, 9, 11] : scale;
    const rel = (step: number) => mod(steps[mod(step, 7)]! - steps[3]!, 12), sung = [5, 4, 3, scale[1] === 1 ? 2 : 1].map(rel);
    const colour = [rel(2), rel(4), rel(1)].find(tone => !sung.some(pitch => mod(pitch - tone, 12) === 1)) ?? rel(0);
    chord(0, 3.9, iv - 12 < 54 ? iv : iv - 12, [0, rel(5), rel(0), colour], 78);
    // The ninth only where it lies under the tune; above it, the tonic doubles instead.
    chord(4, 6, padRoot, [0, third, 7, padRoot + nine < top ? nine : 12], 84);
    add(0, 0, 1.9, bassRoot + 5, 92); add(0, 2, .9, bassRoot + 5, 74); add(0, 3, .9, bassRoot + 12, 70); add(0, 4, 6, bassRoot, 96);
    if (landing === 'podium-2') {
      // 6 5 4 2 | 1 (phrygian 6 5 4 3 | 1: its flat second would grind on IV), with a second voice a sixth below on the bells.
      for (const [beat, length, step] of [[0, 1.45, 5], [1.5, .45, 4], [2, .95, 3], [3, .95, scale[1] === 1 ? 2 : 1], [4, 5.5, 0]] as const) {
        add(1, beat, length, degree(step), beat === 4 ? 98 : 90);
        add(2, beat, length, degree(step - 5), 70);
      }
    } else for (const [beat, length, step] of [[3, .95, -3], [4, 5.5, 0]] as const) add(1, beat, length, degree(step), 92);
    add(9, 3.5, .1, SNARE, 62); add(9, 4, .5, CRASH, 78); add(9, 4, .1, KICK, 100);
    return notes;
  }
  if (landing === 'finish') {
    chord(0, 6, padRoot, [0, minor ? 3 : 4, 7, nine], 74); add(0, 0, 6, bassRoot, 84); add(9, 0, .1, KICK, 80);
    return notes;
  }
  // wreck: ♭VI major seventh, held and left open.
  chord(0, 8, padRoot - 4 < 54 ? padRoot + 8 : padRoot - 4, [0, 4, 7, 11], 66); add(0, 0, 8, bassRoot - 4, 78);
  return notes;
}

/** The song's own final eight bars in the key the race has reached: as written after the lifted
 * finale; otherwise brought home (a lifted song's outro is written in the raised key). */
function outroPieces(index: number, at: number, lifted: boolean, channels?: readonly number[], velocity?: number): Piece[] {
  const lift = MUSIC_LIBRARY[index]!.lift ?? 0;
  if (!lift || lifted) return [{ at, from: FORM.outro, to: FORM.end, channels, velocity }];
  return [{ at, from: FORM.outro, to: FORM.end - 2 * BAR, transpose: -lift, channels, velocity }, { at: at + SECTION - 2 * BAR, from: FORM.end - 2 * BAR, to: FORM.end, channels, velocity }];
}

/** The next boundary on a `unit`-beat grid at least `min` beats after `x`. */
export function nextBoundary(derived: DerivedScore, x: number, unit: number, min: number): number {
  const regions = derived.regions;
  for (let index = 0; index < regions.length; index++) {
    const region = regions[index]!, next = regions[index + 1];
    if (next && next.from <= x + min) continue;
    const candidate = region.anchor + unit * Math.ceil((x + min - region.anchor - 1e-9) / unit);
    return next && candidate > next.from ? next.from : candidate;
  }
  return x + min;
}
export const shiftAt = (derived: DerivedScore, x: number) => [...derived.shifts].reverse().find(entry => entry.from <= x)?.shift ?? 0;

/** Continue `derived` from position `p` to boundary `b` with its own notes (sustained notes
 * re-sounded under the crossfade), then the new pieces and notes from `b`. The new material's
 * phrases start `grid` beats after `b`; `shifts` are its key shifts, relative to `b`. */
export function continuation(index: number, derived: DerivedScore, p: number, b: number, pieces: readonly Piece[], extra: readonly ScoreNote[], beats: number,
  shifts: readonly { from: number; shift: number }[], grid = 0): DerivedScore {
  const song = songOf(index), offset = b - p, notes: ScoreNote[] = [];
  for (const note of derived.score.notes) {
    const end = Math.min(note.beat + note.duration, b);
    // A note within the tolerance before `p` starts the new score at 0, not a hair before it, where the engine never enters.
    if (note.beat >= p - 1e-9 && note.beat < b - 1e-9) notes.push({ ...note, beat: Math.max(0, note.beat - p), duration: end - note.beat });
    else if (note.channel !== 9 && note.beat < p && end > p + .25) notes.push({ ...note, beat: 0, duration: end - p });
  }
  for (const piece of pieces) notes.push(...placePiece(song, { ...piece, at: piece.at + offset }));
  for (const note of extra) notes.push({ ...note, beat: note.beat + offset });
  const before = derived.regions.filter(region => region.from < b).map(region => ({ from: Math.max(0, region.from - p), anchor: region.anchor - p }));
  const kept = derived.shifts.filter(entry => entry.from < b).map(entry => ({ from: Math.max(0, entry.from - p), shift: entry.shift }));
  return { score: finish(song.name, song, notes, offset + beats), regions: [...before, { from: offset + grid, anchor: offset + grid }],
    shifts: [...kept, ...shifts.map(entry => ({ from: entry.from + offset, shift: entry.shift }))] };
}

/** The race edit from position `p` on: what plays from the first count so the band's first full bar lands on GO. */
export function raceEntry(index: number, edit: DerivedScore, p: number): DerivedScore {
  const derived = continuation(index, edit, p, edit.score.beats, [], [], 0, []);
  return { ...derived, regions: [{ from: 0, anchor: -p }] };
}

export interface RaceMusicView {
  view: string; trackId: number; preparing: boolean; countdown: number; replay: boolean; live: boolean;
  race: RaceState; player: number; lapMm: () => number; laps: number;
}
type Phase = 'waiting' | 'racing' | 'finale' | 'coda';
interface RaceRecord {
  track: number; phase: Phase; edit?: DerivedScore; finale?: ReturnType<typeof prepareFinale>;
  playing: DerivedScore | null; start: number; landing: RaceLanding | null;
}

export class RaceMusic {
  #audio: GameAudio;
  #host: () => RaceMusicView;
  #race: RaceRecord | null = null;
  #view = '';
  /** GameAudio's transition count right after this director's last score: equal while that score plays. */
  #derivedAt = -1;
  /** A song the player chose from the settings jukebox; screens leave it playing until the next race. */
  #radio: number | null = null;
  #seenTransitions = -1;
  /** While a race's coda plays: when its last note ends on the audio clock (the long rest follows). */
  #codaEnds: number | null = null;
  /** A story scene's cue asked for while the coda still sounds: it enters when the coda has played. */
  #heldCue: CutsceneMusicCue | null = null;
  /** Diagnostics for tests and render_game_to_text. */
  readonly log: { at: number; event: string; detail?: string }[] = [];
  constructor(audio: GameAudio, host: () => RaceMusicView) { this.#audio = audio; this.#host = host; }

  get state() {
    const race = this.#race;
    return { phase: race?.phase ?? null, track: race?.track ?? null, landing: race?.landing ?? null, derived: this.#playingDerived(), radio: this.#radio, held: this.#heldCue?.key ?? null,
      position: race?.playing ? Math.round(this.#position(race.playing, race.start) * 100) / 100 : null };
  }
  /** The course song for a new local race; it begins when the countdown does. */
  startRace(trackId: number, chapterId: number | null): void {
    const track = chapterId === SHOWDOWN_CHAPTER && SHOWDOWN_TRACK >= 0 ? SHOWDOWN_TRACK : trackId;
    this.#race = { track, phase: 'waiting', playing: null, start: 0, landing: null };
    this.#radio = null; this.#codaEnds = null; this.#heldCue = null;
    this.#note('race', MUSIC_LIBRARY[track]!.file);
    // Without a running clock nothing can be timed to GO: play the course song as before.
    if (!this.#audio.context) { this.#audio.setTrack(track); this.#race.phase = 'racing'; }
    else { this.#race.edit = raceEdit(track); this.#race.finale = prepareFinale(track); }
  }
  /** A story scene's music cue. Straight after a race the scene opens under the race song's ending (its own last
   * eight bars and the placing's landing): the cue waits for the coda's last note, and the latest one asked for
   * enters then. Leaving the scene first drops it, and the ending plays on over the results. */
  cutsceneCue(cue: CutsceneMusicCue): void {
    // A race that ends on the player's own step (the last car home, the last car running, the clock) opens its scene in
    // that step, before any frame has seen the flag: land it now, as the first frame on the results would.
    const race = this.#race;
    if (race && (race.phase === 'racing' || race.phase === 'finale')) this.#raceFrame({ ...this.#host(), view: 'results' });
    if (this.#codaSounding()) {
      if (this.#heldCue?.key !== cue.key) this.#note('hold', cue.key);
      this.#heldCue = cue;
      return;
    }
    this.#heldCue = null; this.#codaEnds = null;
    this.#audio.setCutsceneCue(cue);
  }
  #codaSounding(): boolean {
    return this.#codaEnds !== null && this.#playingDerived() && (this.#audio.context?.currentTime ?? Infinity) < this.#codaEnds;
  }
  /** Called every frame, in every view. */
  frame(): void {
    const host = this.#host(), entered = host.view !== this.#view, state = this.#audio.musicState;
    // Music changed by someone else: in the settings it is the player's jukebox choice; anywhere else
    // (a story scene, a new circuit, a live race) it ends that choice.
    // A change that arrives with the view (setView ending a scene restores its song) is not a pick.
    if (this.#seenTransitions >= 0 && state.transitions !== this.#seenTransitions) {
      this.#radio = host.view === 'settings' && !entered && state.source === 'song' && !state.silent ? state.track : null;
    }
    this.#view = host.view;
    if (this.#heldCue) {
      if (host.view !== 'cutscene') this.#heldCue = null;
      else if (!this.#codaSounding()) {
        const cue = this.#heldCue;
        this.#heldCue = null; this.#codaEnds = null;
        this.#audio.setCutsceneCue(cue); this.#note('release', cue.key);
      }
    }
    if (this.#race && host.view !== 'race' && host.view !== 'results') this.#race = null;
    if (this.#race && (host.view === 'race' || host.view === 'results')) this.#raceFrame(host);
    else if (entered) this.#screen(host);
    // This director's own changes are not anyone's choice.
    this.#seenTransitions = this.#audio.musicState.transitions;
  }
  #note(event: string, detail?: string): void {
    this.log.push({ at: this.#audio.context?.currentTime ?? 0, event, detail });
    if (this.log.length > 64) this.log.shift();
  }
  #playingDerived(): boolean { return this.#derivedAt === this.#audio.musicState.transitions; }
  /** Where the playing score will be when a score selected now starts (GameAudio's `fade` lead). */
  #position(derived: DerivedScore, start: number): number {
    // While this director's score plays, the engine's own start time (its scheduler restarts it after a stall).
    const now = this.#audio.context?.currentTime ?? 0, begin = this.#playingDerived() ? this.#audio.musicState.startedAt ?? start : start;
    return mod(Math.max(0, now + SCORE_LEAD_SECONDS - begin) * derived.score.bpm / 60, derived.score.beats);
  }
  #select(race: RaceRecord, derived: DerivedScore): void {
    this.#audio.setScore(derived.score);
    // The engine's own start time for the new score, so positions follow the audio clock exactly.
    const state = this.#audio.musicState;
    race.playing = derived; race.start = state.startedAt ?? (this.#audio.context?.currentTime ?? 0) + SCORE_LEAD_SECONDS;
    this.#derivedAt = state.transitions;
  }
  /** Build a continuation at the playing score's position and select it; if the clock moved while it was
   * built, build it once more at the new position. Returns the position used, or null if `build` declined. */
  #switch<T extends { derived: DerivedScore }>(race: RaceRecord, build: (x: number) => T | null): (T & { x: number }) | null {
    const playing = race.playing!, beats = playing.score.beats;
    let x = this.#position(playing, race.start), built = build(x);
    if (!built) return null;
    const moved = this.#position(playing, race.start), drift = mod(moved - x, beats);
    if (drift < beats / 2 && drift * 60 / playing.score.bpm > CLOCK_TOLERANCE_SECONDS) {
      x = moved; built = build(x);
      if (!built) return null;
    }
    this.#select(race, built.derived);
    return { ...built, x };
  }
  #raceFrame(host: RaceMusicView): void {
    const race = this.#race!, car = host.race.cars[host.player];
    if (host.live || !car) return;
    if (race.phase === 'waiting') {
      if (host.view !== 'race' || host.preparing) return;
      // The band's first full bar on GO: the intro's last bars play under the countdown.
      const edit = race.edit!, song = edit.score, seconds = host.replay ? 0 : Math.max(0, host.countdown);
      const p = Math.max(0, FORM.verse - Math.max(0, seconds - SCORE_LEAD_SECONDS) * song.bpm / 60);
      this.#audio.setTrack(race.track);
      this.#select(race, raceEntry(race.track, edit, p));
      race.edit = undefined;
      race.phase = 'racing'; this.#note('go', p.toFixed(2));
      return;
    }
    if (race.phase === 'coda' || !race.playing || !this.#playingDerived()) return;
    const wrecked = car.dnf && car.damage !== undefined, done = car.finishTick !== null || car.dnf || host.view === 'results';
    if (done) { this.#coda(race, wrecked ? 'wreck' : this.#landingFor(host)); return; }
    if (race.phase === 'racing' && host.laps > 1 && car.progress >= (host.laps - 1) * host.lapMm()) this.#finale(race);
    this.#extend(race);
  }
  /** Within two phrases of the score's end (a long pause, a slow last lap), splice in AHEAD_SECONDS more cycles on
   * the section line where the score ends, so it never wraps back to the intro's tail or the race's start. */
  #extend(race: RaceRecord): void {
    const switched = this.#switch(race, x => {
      const playing = race.playing!, end = playing.score.beats;
      if (end - x > WRAP_GUARD) return null;
      const finale = race.phase === 'finale', lift = finale ? MUSIC_LIBRARY[race.track]!.lift ?? 0 : 0;
      const cycle = finale ? FINALE_CYCLE : RACE_CYCLE, pieces: Piece[] = [];
      let at = 0;
      while (at < beatsFor(playing.score, AHEAD_SECONDS)) { pieces.push(...(finale ? finaleCycle(race.track, at) : raceCycle(race.track, at))); at += cycle; }
      return { derived: continuation(race.track, playing, x, end, pieces, [], at, [{ from: 0, shift: lift }]), end };
    });
    if (switched) this.#note('extend', `${race.phase} ${switched.x.toFixed(2)}->${switched.end.toFixed(2)}`);
  }
  #landingFor(host: RaceMusicView): RaceLanding {
    const car = host.race.cars[host.player]!;
    if (car.finishTick === null) return 'finish';
    const place = raceResultPlaces(host.race).get(host.player) ?? 8;
    return place === 1 ? 'win' : place === 2 ? 'podium-2' : place === 3 ? 'podium-3' : 'finish';
  }
  #finale(race: RaceRecord): void {
    const lift = MUSIC_LIBRARY[race.track]!.lift ?? 0, { sections, end, music } = race.finale!;
    const switched = this.#switch(race, x => {
      const playing = race.playing!, b = nextBoundary(playing, x, PHRASE, 2);
      if (b - x > WRAP_GUARD || b > playing.score.beats) return null;
      const derived = continuation(race.track, playing, x, b, [], [], end, [{ from: 0, shift: lift }], music);
      // Each race owns these notes. Recompute from the original beats, using
      // placePiece's arithmetic even if #switch retries after a clock advance.
      for (const { piece, original, notes } of sections) {
        const at = piece.at + (b - x);
        for (let i = 0; i < notes.length; i++) notes[i]!.beat = at + original[i]! - piece.from;
        derived.score.notes.push(...notes);
      }
      return { derived, b };
    });
    if (!switched) return;
    race.finale = undefined;
    race.phase = 'finale'; this.#note('finale', `${switched.x.toFixed(2)}->${switched.b.toFixed(2)}`);
  }
  #coda(race: RaceRecord, landing: RaceLanding): void {
    race.finale = undefined;
    const landed = landingNotes(race.track, landing, landing === 'wreck' ? BAR + SECTION : SECTION);
    const switched = this.#switch(race, x => {
      const playing = race.playing!;
      let b = landing === 'wreck' ? nextBoundary(playing, x, BAR, .5) : nextBoundary(playing, x, PHRASE, 1);
      if (b - x > WRAP_GUARD || b > playing.score.beats) b = x + 1;
      const lifted = shiftAt(playing, Math.max(0, b - .01)) !== 0;
      if (landing === 'wreck') {
        // The band drops out at once (the crossfade into nothing), a bar of silence past the
        // bar line, then the outro's bass and pads, unresolved.
        const silent = { ...playing, score: { ...playing.score, notes: [] } };
        return { b, derived: continuation(race.track, silent, x, b, outroPieces(race.track, BAR, lifted, [0, 3], .85), landed, BAR + SECTION + SILENT_TAIL_BEATS, []) };
      }
      return { b, derived: continuation(race.track, playing, x, b, outroPieces(race.track, 0, lifted), landed, SECTION + SILENT_TAIL_BEATS, []) };
    })!;
    race.phase = 'coda'; race.landing = landing; this.#note('coda', `${landing} ${switched.x.toFixed(2)}->${switched.b.toFixed(2)}`);
    // The coda's last sounding note, on the engine's clock for this score: a story scene's cue waits for it (cutsceneCue).
    const score = switched.derived.score, last = score.notes.reduce((end, note) => Math.max(end, note.beat + note.duration), 0);
    this.#codaEnds = this.#audio.context ? race.start + last * 60 / score.bpm : null;
  }
  /** Each screen's own song when the view changes. */
  #screen(host: RaceMusicView): void {
    const audio = this.#audio, state = audio.musicState, derived = this.#playingDerived();
    if (this.#radio !== null && !derived && state.track === this.#radio && state.source === 'song' && !state.silent) return;
    if (WORKSHOP_VIEWS.has(host.view) || (host.view === 'pit' && (derived || state.track === RETRY_CUE_TRACK))) {
      // One performance carries across the garage, the shop, the builder and the tech tree;
      // the pre-race garage takes it after a retry or a race, and otherwise keeps the chapter's theme.
      if (WORKSHOP_TRACK >= 0 && (derived || state.track !== WORKSHOP_TRACK || state.source !== 'song' || state.silent)) {
        audio.setTrack(WORKSHOP_TRACK); this.#note('screen', 'workshop');
      }
    } else if (host.view === 'story') {
      if (state.track !== STORY_MENU_TRACK || state.silent || derived) {
        audio.setCutsceneCue(menuMusicCue(STORY_MENU_TRACK, 'Choosing a side of the tape: the story menu')); this.#note('screen', 'story');
      }
    } else if (host.view === 'home' ? derived || state.track !== host.trackId || state.source !== 'song' || state.silent : derived && CIRCUIT_VIEWS.has(host.view)) {
      // Home plays tonight's circuit, after a race's coda, the workshop or a story scene; the screens
      // without a song of their own take it straight after a race rather than the coda's silence.
      audio.setTrack(host.trackId); this.#note('screen', host.view);
    }
  }
}
