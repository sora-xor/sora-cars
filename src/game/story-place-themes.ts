import { arrangeSong, writtenCue, type ArrangedSongSpec, type WrittenCueSpec } from './music-arranger.ts';
import { composeSong, type SongSpec } from './music-composer.ts';
import { makeScore, MUSIC_LIBRARY, type MusicScore } from './music-score.ts';

/**
 * In-game themes for the road chapters. They are scored
 * like the story themes (64 bars: statement, answer, sparse middle, lifted return) but
 * live outside the original soundtrack's track numbering. The Yokohama route also
 * releases its theme as a SORA RECORDS single. Cue sheets address these themes from PLACE_THEME_BASE upward.
 */
export const PLACE_THEME_BASE = 100;
export const DELIVERY_THEME_TRACK = 105;
export const PLACE_THEMES: readonly SongSpec[] = [
  { name: 'Akechidaira Teahouse', japanese: '明智平の茶屋', file: 'akechidaira-teahouse', bpm: 96, root: 50, mode: 'major',
    groove: 'citypop', swing: .04, bass: 'funk', arp: 'bells', pad: 'sustain', patches: ['round-bass', 'koto', 'fm-bell', 'warm-pad'],
    verse: 'Imaj7 V/I IVmaj7 I | vi7 iii7 IVmaj7 V7sus4',
    chorus: 'IVmaj7 V iii7 vi7 | ii7 V7sus4 Imaj7 Imaj7',
    bridge: 'bVIImaj7 IVmaj7 bVIImaj7 IVmaj7 | vi7 iii7 ii7 V7sus4',
    hookA: 'F#5:1 A5:.5 B5:.5 A5:1 F#5:1 | E5:1.5 F#5:.5 D5:2 | B4:1 D5:.5 E5:.5 F#5:1 A5:1 | A5:3 r:1 | F#5:1 A5:.5 B5:.5 D6:1 B5:1 | A5:1.5 F#5:.5 E5:2 | D5:1 E5:.5 F#5:.5 A5:1 E5:1 | D5:3 r:1',
    hookB: 'B5:1.5 A5:.5 F#5:1 E5:1 | D5:1 E5:1 A4:2 | B4:1 D5:.5 E5:.5 F#5:1 B5:1 | A5:2 F#5:2 | B5:1.5 A5:.5 F#5:1 E5:1 | D5:1 E5:1 F#5:2 | E5:1 F#5:.5 A5:.5 B5:1 A5:1 | A5:3 r:1',
    lift: 2 },
  { name: 'Kudan Before Dawn', japanese: '九段、夜明け前', file: 'kudan-before-dawn', bpm: 112, root: 45, mode: 'dorian',
    groove: 'citypop', swing: .05, bass: 'funk', arp: 'pulse16', pad: 'stab', patches: ['rubber-bass', 'sync-lead', 'glass', 'string-pad'],
    verse: 'i9 IV9 i9 IV9 | bIIImaj7 bVIImaj7 iv7 V7sus4',
    chorus: 'bIIImaj7 IV9 bVImaj7 bVII7 | i9 IV9 V7sus4 V7',
    bridge: 'iv9 iv9 bVImaj7 bVImaj7 | ii7 ii7 V7sus4 V7',
    hookA: 'E5:.5 A5:.5 G5:1 E5:.5 D5:.5 C5:1 | B4:1 C5:.5 D5:.5 E5:2 | E5:.5 A5:.5 B5:1 C6:.5 B5:.5 A5:1 | G5:1.5 F#5:.5 E5:2 | E5:.5 A5:.5 G5:1 E5:.5 D5:.5 C5:1 | B4:1 C5:.5 D5:.5 G5:2 | F#5:1 E5:.5 D5:.5 E5:1 B4:1 | A4:3 r:1',
    hookB: 'C6:1 B5:.5 A5:.5 E5:2 | G5:1 F#5:.5 E5:.5 D5:2 | C5:1 E5:.5 A5:.5 B5:1 C6:1 | B5:3 r:1 | C6:1 B5:.5 A5:.5 E5:2 | G5:1 A5:.5 B5:.5 D6:2 | C6:1 B5:1 A5:1 G5:1 | A5:3 r:1' },
  { name: 'Red Ink, Black Lacquer', japanese: '朱と漆', file: 'red-ink-black-lacquer', bpm: 78, root: 43, mode: 'minor',
    groove: 'ballad', bass: 'ballad', arp: 'bells', pad: 'sustain', patches: ['fm-bass', 'koto', 'fm-bell', 'hollow-pad'],
    verse: 'i9 bVII6 bVImaj7 bVImaj7 | iv9 bIImaj7 V7sus4 V7',
    chorus: 'bIIImaj7 bVII6 bVImaj7 bVImaj7 | iv9 bVII7 bIIImaj7 V7sus4',
    bridge: 'bVImaj7:8 bIIImaj7:8 | iv9:8 V7:8',
    hookA: 'D5:1.5 C5:.5 Bb4:1 A4:1 | G4:2 Bb4:1 D5:1 | Eb5:1.5 D5:.5 C5:1 Bb4:1 | A4:3 r:1 | D5:1.5 C5:.5 Bb4:1 A4:1 | G4:1 Bb4:1 D5:1 G5:1 | F#5:1.5 Eb5:.5 D5:1 C5:1 | D5:3 r:1',
    hookB: 'G5:2 F5:1 Eb5:1 | D5:1.5 C5:.5 Bb4:2 | C5:1 D5:.5 Eb5:.5 F5:1 G5:1 | A5:3 r:1 | Bb5:2 A5:1 G5:1 | F5:1.5 Eb5:.5 D5:2 | Eb5:1 D5:1 C5:1 A4:1 | G4:3 r:1' },
  { name: 'Canal Current', japanese: '疏水の流れ', file: 'canal-current', bpm: 104, root: 41, mode: 'lydian',
    groove: 'motorik', bass: 'sequencer16', arp: 'up16', pad: 'sustain', patches: ['moog-bass', 'pluck', 'marimba', 'string-pad'],
    verse: 'Imaj7 II7 Imaj7 II7 | vi7 iii7 IVmaj7 V7sus4',
    chorus: 'IVmaj7 iii7 vi9 vi9 | IVmaj7 II7 V7sus4 V7',
    bridge: 'bVImaj7 bVIImaj7 Imaj7 Imaj7 | bVImaj7 bVIImaj7 V7sus4 V7',
    hookA: 'C5:.5 F5:.5 A5:1 G5:.5 F5:.5 E5:1 | D5:1 E5:.5 F5:.5 G5:2 | A5:.5 B5:.5 C6:1 B5:.5 A5:.5 G5:1 | E5:3 r:1 | C5:.5 F5:.5 A5:1 G5:.5 F5:.5 E5:1 | D5:1 E5:.5 G5:.5 B5:2 | A5:1 G5:.5 F5:.5 E5:1 D5:1 | F5:3 r:1',
    hookB: 'A5:1.5 B5:.5 C6:2 | G5:1.5 A5:.5 B5:2 | F5:1 G5:.5 A5:.5 C6:1 E6:1 | D6:3 r:1 | A5:1.5 B5:.5 C6:2 | G5:1 B5:1 D6:2 | C6:1 B5:.5 A5:.5 G5:1 E5:1 | F5:3 r:1',
    lift: 1 },
  { name: 'A Handful of Earth', japanese: '一把の土', file: 'a-handful-of-earth', bpm: 90, root: 44, mode: 'major',
    groove: 'halftime', bass: 'pulse8', arp: 'bells', pad: 'sustain', patches: ['round-bass', 'fm-reed', 'epiano', 'vox-pad'],
    verse: 'Imaj7 iii7 IVmaj7 Imaj7 | vi7 iii7 ii9 V7sus4',
    chorus: 'IVmaj7 V iii7 vi7 | IVmaj7 V Imaj7 Imaj7',
    bridge: 'vi7 vi7 IVmaj7 IVmaj7 | ii7 iii7 IVmaj7 V7sus4',
    hookA: 'C5:1 Eb5:.5 F5:.5 Eb5:1 C5:1 | Bb4:1.5 C5:.5 Ab4:2 | Db5:1 C5:.5 Bb4:.5 Ab4:1 F4:1 | G4:3 r:1 | C5:1 Eb5:.5 F5:.5 Ab5:1 G5:1 | F5:1.5 Eb5:.5 C5:2 | Db5:1 Eb5:.5 F5:.5 Eb5:1 Bb4:1 | Ab4:3 r:1',
    hookB: 'Ab5:1.5 G5:.5 F5:1 Eb5:1 | F5:1 Eb5:1 C5:2 | Db5:1 Eb5:.5 F5:.5 Ab5:1 Bb5:1 | G5:3 r:1 | Ab5:1.5 G5:.5 F5:1 Eb5:1 | F5:1 Ab5:1 C6:2 | Bb5:1 Ab5:.5 G5:.5 F5:1 G5:1 | Ab5:3 r:1',
    lift: 2 },
  // Paired piano pickups answer each other across the bar. The last question
  // hangs for a bar; the answer arrives when the tune comes round again.
  { name: 'Two Places Set', japanese: '二人ぶんの朝ごはん', file: 'two-places-set', bpm: 112, root: 40, mode: 'major',
    groove: 'motorik', bass: 'pulse8', arp: 'bells', pad: 'sustain', patches: ['round-bass', 'epiano', 'marimba', 'hollow-pad'],
    verse: 'I69 Imaj7/III IVmaj7 iv6 | iii7 vi9 ii9 V7sus4',
    chorus: 'IVmaj9 I/III ii9 vi7 | IVmaj7 iv6 I69 V7sus4',
    bridge: 'vi9:8 IVmaj7:8 | iv6:8 Imaj9:8',
    hookA: 'r:.5 B4:.5 E5:1 r:1 B4:.5 G#5:.5 | F#5:1.5 E5:.5 B4:1 r:1 | r:.5 C#5:.5 E5:1 A5:1 E5:1 | F5:2 E5:1 r:1 | r:.5 B4:.5 D#5:1 r:1 B4:.5 G#5:.5 | E5:1.5 C#5:.5 B4:1 r:1 | A4:.5 C#5:.5 E5:1 F#5:1 A5:1 | F#5:1 B4:1 r:2',
    hookB: 'A5:1 E5:.5 C#5:.5 r:1 B4:1 | G#4:1 B4:1 E5:1.5 r:.5 | F#5:.5 A5:.5 G#5:1 E5:1 C#5:1 | G#4:2 r:1 E5:1 | A5:1 E5:.5 C#5:.5 r:1 A4:1 | C5:1 E5:1 F#5:1 E5:1 | B4:1.5 G#4:.5 E4:1 r:1 | r:2 F#4:1 B4:1',
    fx: { reverb: .12, delay: .08 } },
];
/** Character and screen themes with written middle eights and solos (music-arranger.ts),
 * numbered after the road themes. Rei Kanzaki's own theme carries her bank storyline; the
 * story menu has its own late-night radio piece. Both are released as SORA RECORDS singles. */
export const SCORED_THEME_BASE = 106;
export const REI_THEME_TRACK = 106;
export const STORY_MENU_TRACK = 107;
export const SCORED_THEMES: readonly ArrangedSongSpec[] = [
  // A low tine piano asks F–D♭–C and leaves the question on the ninth; the chorus turns to
  // D♭ major, where a second voice holds F above her answer, and the middle eight signs it.
  // The last chorus rises a half step to B minor for the hearing.
  { name: 'In Her Own Hand', japanese: '自筆で', file: 'in-her-own-hand', bpm: 84, root: 46, mode: 'minor',
    groove: 'ballad', bass: 'ballad', arp: 'bells', pad: 'sustain', patches: ['fm-bass', 'epiano', 'glass', 'string-pad'],
    verse: 'i9 bVImaj7 iv9 V7sus4 | i9 bVImaj7 bIImaj7 V7',
    chorus: 'bIIImaj9 bVII6 bVImaj7 V7sus4 | bIIImaj9 bVII6 iv9 V7',
    bridge: 'bVImaj9:8 bVII6:8 | bIIImaj7 bVImaj7 bIImaj7 V7sus4',
    hookA: 'F5:1.5 Db5:.5 C5:2 | r:1 Bb4:.5 C5:.5 Db5:1 F5:1 | Gb5:1.5 F5:.5 Eb5:1 Db5:1 | C5:3 r:1 | F5:1.5 Db5:.5 C5:2 | r:1 Bb4:.5 C5:.5 Db5:1 Gb5:1 | Eb5:1.5 Db5:.5 Cb5:2 | A4:2 C5:1 r:1',
    hookB: 'Ab5:1.5 F5:.5 Eb5:1 F5:1 | C6:2 Bb5:1 Ab5:1 | F5:1.5 Gb5:.5 Ab5:1 Bb5:1 | C6:3 r:1 | Ab5:1.5 F5:.5 Eb5:1 F5:1 | Eb6:1.5 Db6:.5 C6:1 Ab5:1 | Db6:1 C6:.5 Bb5:.5 Gb5:1 F5:1 | F5:1.5 A5:.5 C6:2',
    answerCounter: 'F6:4 | Eb6:2 F6:2 | Db6:4 | Eb6:4 | F6:4 | Ab6:4 | Gb6:2 F6:2 | Eb6:4',
    bridgeMelody: 'Bb5:3 Ab5:1 | F5:4 | Eb5:1 F5:1 Ab5:2 | Eb6:3 r:1 | Ab5:1.5 F5:.5 C5:2 | Db5:1.5 Eb5:.5 F5:2 | Gb5:1.5 Eb5:.5 Bb4:2 | C5:4',
    soloMelody: 'F5:.5 Db5:.5 C5:1 r:.5 Db5:.5 F5:.5 Ab5:.5 | Bb5:1.5 Ab5:.5 F5:1 Db5:1 | Gb5:.5 F5:.5 Eb5:1 r:.5 Gb5:.5 Bb5:.5 Db6:.5 | C6:2 Bb5:1 Eb5:1 | F5:.5 Ab5:.5 C6:1 Db6:.5 C6:.5 Ab5:1 | Bb5:.5 Ab5:.5 F5:.5 Gb5:.5 F5:1 Db5:1 | Eb5:.25 Gb5:.25 Bb5:.25 Cb6:.25 Bb5:.25 Gb5:.25 Eb5:.25 Gb5:.25 Bb5:.25 Eb6:.25 Db6:.25 Bb5:.25 Gb5:.25 Bb5:.25 Cb6:.25 Bb5:.25 | B5:.5 Db6:.5 E6:1 Db6:1 Bb5:1',
    lift: 1, fx: { reverb: .9, delay: 1.1 } },
  // Choosing a side of the tape: a descending bass under major ninths, a reed melody that
  // falls by half steps through the chorus, and a written reed solo before the lift to F.
  { name: 'Request Line, 1:00 A.M.', japanese: '午前一時のリクエスト', file: 'request-line-1am', bpm: 86, root: 51, mode: 'major',
    groove: 'citypop', swing: .06, bass: 'funk', arp: 'comp', pad: 'sustain', patches: ['round-bass', 'fm-reed', 'epiano', 'vox-pad'],
    verse: 'Imaj9 V/VII vi9 Imaj7/V | IVmaj9 iii7 ii9 V7sus4',
    chorus: 'IVmaj9 iii7 bIIImaj7 ii9 | IVmaj9 V/IV iii7:2 vi9:2 ii9:2 V7sus4:2',
    bridge: 'vi9:4 iii7:4 IVmaj9:8 | bVIImaj9:4 bVImaj7:4 V7sus4:4 V7:4',
    hookA: 'G5:1.5 F5:.5 G5:1 Bb5:1 | F5:2 D5:.5 Eb5:.5 F5:1 | G5:1.5 Eb5:.5 C5:1 D5:1 | Bb4:2.5 r:.5 G5:1 | C6:1.5 Bb5:.5 G5:1 Ab5:1 | Bb5:2 F5:1 G5:1 | Ab5:1.5 G5:.5 F5:1 Eb5:1 | F5:3 r:1',
    hookB: 'Eb6:1.5 C6:.5 Bb5:1 G5:1 | D6:1.5 Bb5:.5 F5:2 | Db6:1.5 Bb5:.5 F5:2 | C6:1 Ab5:.5 G5:.5 F5:1 Eb5:1 | Eb5:.5 Ab5:.5 C6:1.5 Bb5:.5 C6:1 | D6:1.5 C6:.5 Bb5:1 F5:1 | G5:1 Bb5:1 Eb6:1.5 D6:.5 | Eb6:1 C6:1 Bb5:2',
    bridgeMelody: 'G5:2 Bb5:1 D6:1 | D6:3 r:1 | C6:1.5 Bb5:.5 G5:2 | Eb5:4 | F5:1.5 Ab5:.5 C6:2 | Bb5:1.5 Gb5:.5 Eb5:2 | F5:2 Eb5:1 F5:1 | D5:2 r:2',
    soloMelody: 'G5:.75 F5:.25 G5:.5 Bb5:.5 D6:1 C6:.5 Bb5:.5 | F5:1.5 D5:.5 F5:.5 Bb5:.5 D6:1 | Eb6:.5 D6:.5 C6:.5 Bb5:.5 G5:1 Bb5:1 | G5:2 r:1 Bb5:.5 C6:.5 | Eb6:1.5 C6:.5 Ab5:.5 Bb5:.5 C6:1 | D6:.5 C6:.5 Bb5:.5 G5:.5 F5:1 D5:1 | F5:.25 G5:.25 Ab5:.25 C6:.25 Eb6:.25 C6:.25 Ab5:.25 G5:.25 F5:.25 Ab5:.25 C6:.25 Eb6:.25 F6:.25 Eb6:.25 C6:.25 Ab5:.25 | Bb5:2.5 r:1.5',
    lift: 2, fx: { reverb: 1.15, delay: .9 } },
];
/** A retried race's few lines: a low electric-piano pickup, a fretless-style bass answer and
 * an open fifth that dies under the crew's reassurance; then the scene is quiet. */
export const RETRY_CUE_TRACK = 108;
export const RETRY_CUE: WrittenCueSpec = {
  name: 'Take a Breath', japanese: '深呼吸', file: 'take-a-breath', bpm: 78, patches: ['round-bass', 'epiano', 'fm-bell', 'warm-pad'], tail: 4096,
  parts: [
    { channel: 1, velocity: 70, text: 'r:2 D4:.5 G4:.5 Bb4:1 | D5:1.5 C5:.5 Bb4:2 | Eb5:1.5 D5:.5 C5:1 Bb4:1 | A4:2 C5:1 A4:1 | G4:4' },
    { channel: 0, velocity: 84, text: 'G2:3.5 F2:.5 | Eb2:2 G2:.5 Bb2:.5 D3:.5 C3:.5 | C2:3 D2:.5 Eb2:.5 | D2:4 | G1:4' },
    { channel: 3, velocity: 52, text: 'Bb3+D4+F4:4 | Bb3+D4+G4:4 | Bb3+Eb4+G4:4 | A3+D4+G4:2 A3+C4+F#4:2 | G3+D4+G4:4' },
    { channel: 2, velocity: 44, text: 'r:4 | r:4 | r:4 | r:4 | D6:2 r:2' },
  ],
  fx: { reverb: 1.4, delay: .8, chorus: 1.1 },
};
/** What a cue track names: enough for the music state, the catalog and the exporters. */
export interface StorySongInfo { readonly name: string; readonly japanese: string; readonly file: string; readonly bpm: number; }
/** The song a cutscene cue names: a soundtrack composition, a place theme, a scored theme or the retry cue. */
export function storySong(track: number): StorySongInfo {
  const song = track === RETRY_CUE_TRACK ? RETRY_CUE : track >= SCORED_THEME_BASE ? SCORED_THEMES[track - SCORED_THEME_BASE]
    : track >= PLACE_THEME_BASE ? PLACE_THEMES[track - PLACE_THEME_BASE] : MUSIC_LIBRARY[track];
  if (!song) throw new RangeError('Unknown SORA composition');
  return song;
}
const placeScores = new Map<number, MusicScore>();
/** The playable score for a cue's track. */
export function storyScore(track: number): MusicScore {
  if (track < PLACE_THEME_BASE) return makeScore(track);
  let score = placeScores.get(track);
  if (!score) {
    storySong(track);
    score = track === RETRY_CUE_TRACK ? writtenCue(RETRY_CUE) : track >= SCORED_THEME_BASE ? arrangeSong(SCORED_THEMES[track - SCORED_THEME_BASE]!) : composeSong(PLACE_THEMES[track - PLACE_THEME_BASE]!);
    placeScores.set(track, score);
  }
  return score;
}
