import type { GameAudio } from './audio';
import type { RaceState } from './engine';
import { MUSIC_LIBRARY, makeScore, type MusicScore, type ScoreNote } from './music-score';
import { menuMusicCue } from './music-cues';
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
/** Long enough to outlast a race at its time limit (RaceV1 4:30) with room for the coda. */
const RACE_SECONDS = 300, FINALE_SECONDS = 200;
/** A one-shot's silent tail: the engine loops a score at `beats`, so a coda ends in a long rest. */
const SILENT_TAIL_BEATS = 4096;
/** The latest a phrase may still be waited for: past this the score would wrap. */
const WRAP_GUARD = 2 * PHRASE;

export type RaceLanding = 'win' | 'podium-2' | 'podium-3' | 'finish' | 'wreck';
const WORKSHOP_TRACK = MUSIC_LIBRARY.findIndex(song => song.file === 'soramotos-workshop');
const SHOWDOWN_TRACK = MUSIC_LIBRARY.findIndex(song => song.file === 'outrun-the-dawn');
/** The harbor showdown (chapter id 10) races to its own final-challenge theme, as its grid cue promises. */
const SHOWDOWN_CHAPTER = 10;
const WORKSHOP_VIEWS: ReadonlySet<string> = new Set(['garage', 'shop', 'custom', 'tuning']);

/** Where 8-bar sections fall in a derived score: from `from` on, at `anchor` + 32k. */
interface GridRegion { from: number; anchor: number; }
/** A score this director selected, with its phrase grid and key shift (the finale's lift). */
export interface DerivedScore { score: MusicScore; regions: readonly GridRegion[]; shifts: readonly { from: number; shift: number }[]; }
interface Piece { at: number; from: number; to: number; transpose?: number; channels?: readonly number[]; velocity?: number; }

const clampVelocity = (value: number) => Math.max(1, Math.min(127, Math.round(value)));
const mod = (value: number, size: number) => ((value % size) + size) % size;

/** The song's notes in [from, to), moved to `at`; drums never transpose. */
export function placePiece(song: MusicScore, piece: Piece): ScoreNote[] {
  const notes: ScoreNote[] = [];
  for (const note of song.notes) {
    if (note.beat < piece.from - 1e-9 || note.beat >= piece.to - 1e-9) continue;
    if (piece.channels && !piece.channels.includes(note.channel)) continue;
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

/** The race edit: the intro once, then verse, chorus, answer and solo for the race limit.
 * A lifted song's solo ends on its pivot into the new key; the race edit takes that bar
 * from the verse's turnaround instead, without its melody, so the verse returns home. */
export function raceEdit(index: number): DerivedScore {
  const spec = MUSIC_LIBRARY[index]!, song = makeScore(index), lift = spec.lift ?? 0;
  const pieces: Piece[] = [{ at: 0, from: FORM.intro, to: FORM.verse }];
  let at = SECTION;
  const total = beatsFor(song, RACE_SECONDS);
  while (at < total) {
    pieces.push({ at, from: FORM.verse, to: FORM.bridge });
    pieces.push({ at: at + 3 * SECTION, from: FORM.solo, to: lift ? FORM.final - BAR : FORM.final });
    if (lift) pieces.push({ at: at + 4 * SECTION - BAR, from: FORM.verse + SECTION - BAR, to: FORM.chorus, channels: [0, 2, 3, 9] });
    at += 4 * SECTION;
  }
  const notes = pieces.flatMap(piece => placePiece(song, piece));
  return { score: finish(song.name, song, notes, at), regions: [{ from: 0, anchor: 0 }], shifts: [{ from: 0, shift: 0 }] };
}

/** The finale for the last lap: (a lifted song's pivot bar,) then the lifted final chorus, the
 * verse and the chorus raised to its key, round again to the end of the race. */
function finalePieces(index: number): { pieces: Piece[]; end: number; music: number } {
  const lift = MUSIC_LIBRARY[index]!.lift ?? 0, song = makeScore(index), pieces: Piece[] = [];
  let at = 0;
  if (lift) { pieces.push({ at, from: FORM.final - BAR, to: FORM.final }); at += BAR; }
  const music = at, total = at + beatsFor(song, FINALE_SECONDS);
  while (at < total) {
    pieces.push({ at, from: FORM.final, to: FORM.outro });
    pieces.push({ at: at + SECTION, from: FORM.verse, to: FORM.chorus, transpose: lift });
    pieces.push({ at: at + 2 * SECTION, from: FORM.chorus, to: FORM.answer, transpose: lift });
    at += 3 * SECTION;
  }
  return { pieces, end: at, music };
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
  const { tonic, minor, scale } = keyOf(index), song = makeScore(index), notes: ScoreNote[] = [];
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
  const song = makeScore(index), offset = b - p, notes: ScoreNote[] = [];
  for (const note of derived.score.notes) {
    const end = Math.min(note.beat + note.duration, b);
    if (note.beat >= p - 1e-9 && note.beat < b - 1e-9) notes.push({ ...note, beat: note.beat - p, duration: end - note.beat });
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
interface RaceRecord { track: number; phase: Phase; edit: DerivedScore; playing: DerivedScore | null; start: number; landing: RaceLanding | null; }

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
  /** Diagnostics for tests and render_game_to_text. */
  readonly log: { at: number; event: string; detail?: string }[] = [];
  constructor(audio: GameAudio, host: () => RaceMusicView) { this.#audio = audio; this.#host = host; }

  get state() {
    const race = this.#race;
    return { phase: race?.phase ?? null, track: race?.track ?? null, landing: race?.landing ?? null, derived: this.#playingDerived(), radio: this.#radio,
      position: race?.playing ? Math.round(this.#position(race.playing, race.start) * 100) / 100 : null };
  }
  /** The course song for a new local race; it begins when the countdown does. */
  startRace(trackId: number, chapterId: number | null): void {
    const track = chapterId === SHOWDOWN_CHAPTER && SHOWDOWN_TRACK >= 0 ? SHOWDOWN_TRACK : trackId;
    this.#race = { track, phase: 'waiting', edit: raceEdit(track), playing: null, start: 0, landing: null };
    this.#radio = null;
    this.#note('race', MUSIC_LIBRARY[track]!.file);
    // Without a running clock nothing can be timed to GO: play the course song as before.
    if (!this.#audio.context) { this.#audio.setTrack(track); this.#race.phase = 'racing'; }
  }
  /** Called every frame, in every view. */
  frame(): void {
    const host = this.#host(), entered = host.view !== this.#view, state = this.#audio.musicState;
    // A song changed while the settings are open is the player's own choice.
    if (host.view === 'settings' && state.transitions !== this.#seenTransitions && this.#seenTransitions >= 0 && state.source === 'song' && !state.silent) this.#radio = state.track;
    this.#seenTransitions = state.transitions;
    this.#view = host.view;
    if (this.#race && host.view !== 'race' && host.view !== 'results') this.#race = null;
    if (this.#race && (host.view === 'race' || host.view === 'results')) { this.#raceFrame(host); return; }
    if (entered) this.#screen(host);
  }
  #note(event: string, detail?: string): void {
    this.log.push({ at: this.#audio.context?.currentTime ?? 0, event, detail });
    if (this.log.length > 64) this.log.shift();
  }
  #playingDerived(): boolean { return this.#derivedAt === this.#audio.musicState.transitions; }
  #position(derived: DerivedScore, start: number): number {
    const now = this.#audio.context?.currentTime ?? 0;
    return mod((now + SCORE_LEAD_SECONDS - start) * derived.score.bpm / 60, derived.score.beats);
  }
  #select(race: RaceRecord, derived: DerivedScore): void {
    this.#audio.setScore(derived.score);
    race.playing = derived; race.start = (this.#audio.context?.currentTime ?? 0) + SCORE_LEAD_SECONDS;
    this.#derivedAt = this.#audio.musicState.transitions;
  }
  #raceFrame(host: RaceMusicView): void {
    const race = this.#race!, car = host.race.cars[host.player];
    if (host.live || !car) return;
    if (race.phase === 'waiting') {
      if (host.view !== 'race' || host.preparing) return;
      // The band's first full bar on GO: the intro's last bars play under the countdown.
      const song = race.edit.score, seconds = host.replay ? 0 : Math.max(0, host.countdown);
      const p = Math.max(0, FORM.verse - Math.max(0, seconds - SCORE_LEAD_SECONDS) * song.bpm / 60);
      this.#audio.setTrack(race.track);
      this.#select(race, raceEntry(race.track, race.edit, p));
      race.phase = 'racing'; this.#note('go', p.toFixed(2));
      return;
    }
    if (race.phase === 'coda' || !race.playing || !this.#playingDerived()) return;
    const wrecked = car.dnf && car.damage !== undefined, done = car.finishTick !== null || car.dnf || host.view === 'results';
    if (done) { this.#coda(race, wrecked ? 'wreck' : this.#landingFor(host)); return; }
    if (race.phase === 'racing' && host.laps > 1 && car.progress >= (host.laps - 1) * host.lapMm()) this.#finale(race);
  }
  #landingFor(host: RaceMusicView): RaceLanding {
    const car = host.race.cars[host.player]!;
    if (car.finishTick === null) return 'finish';
    const place = raceResultPlaces(host.race).get(host.player) ?? 8;
    return place === 1 ? 'win' : place === 2 ? 'podium-2' : place === 3 ? 'podium-3' : 'finish';
  }
  #finale(race: RaceRecord): void {
    const playing = race.playing!, x = this.#position(playing, race.start), b = nextBoundary(playing, x, PHRASE, 2);
    if (b - x > WRAP_GUARD || b > playing.score.beats) return;
    const lift = MUSIC_LIBRARY[race.track]!.lift ?? 0, { pieces, end, music } = finalePieces(race.track);
    this.#select(race, continuation(race.track, playing, x, b, pieces, [], end, [{ from: 0, shift: lift }], music));
    race.phase = 'finale'; this.#note('finale', `${x.toFixed(2)}->${b.toFixed(2)}`);
  }
  #coda(race: RaceRecord, landing: RaceLanding): void {
    const playing = race.playing!, x = this.#position(playing, race.start);
    let b = landing === 'wreck' ? nextBoundary(playing, x, BAR, .5) : nextBoundary(playing, x, PHRASE, 1);
    if (b - x > WRAP_GUARD || b > playing.score.beats) b = x + 1;
    const lifted = shiftAt(playing, Math.max(0, b - .01)) !== 0;
    if (landing === 'wreck') {
      // The band drops out at once (the crossfade into nothing), a bar of silence past the
      // bar line, then the outro's bass and pads, unresolved.
      const silent = { ...playing, score: { ...playing.score, notes: [] } };
      const pieces = outroPieces(race.track, BAR, lifted, [0, 3], .85), extra = landingNotes(race.track, 'wreck', BAR + SECTION);
      this.#select(race, continuation(race.track, silent, x, b, pieces, extra, BAR + SECTION + SILENT_TAIL_BEATS, []));
    } else {
      this.#select(race, continuation(race.track, playing, x, b, outroPieces(race.track, 0, lifted), landingNotes(race.track, landing, SECTION), SECTION + SILENT_TAIL_BEATS, []));
    }
    race.phase = 'coda'; race.landing = landing; this.#note('coda', `${landing} ${x.toFixed(2)}->${b.toFixed(2)}`);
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
    } else if (host.view === 'home') {
      // Home plays tonight's circuit, after a race's coda, the workshop or a story scene.
      if (derived || state.track !== host.trackId || state.source !== 'song' || state.silent) {
        audio.setTrack(host.trackId); this.#note('screen', 'home');
      }
    }
  }
}
