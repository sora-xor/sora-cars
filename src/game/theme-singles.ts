// Explicit extensions, so plain `node scripts/build-music-manifest.mjs` can load this module.
import { writtenCue } from './music-arranger.ts';
import type { MusicScore } from './music-score.ts';
import { REI_THEME_TRACK, STORY_MENU_TRACK, storyScore, storySong } from './story-place-themes.ts';

/**
 * SORA RECORDS singles of story themes scored after the original soundtrack. The record is the
 * game's own performance (story-place-themes.ts storyScore) played through the 64-bar form once.
 * In the game the form's last two bars are the home dominant and it loops into the intro; the
 * record resolves that dominant instead, with a two-bar written ending on the tonic.
 */
export interface ThemeSingle {
  readonly catalog: string;
  readonly track: number;
  readonly file: string;
  readonly description: { readonly ja: string; readonly en: string };
  /** Where the song is heard in the game, for the liner notes and docs. */
  readonly heard: string;
  /** The written ending at beat 256: bass, lead, bell/comp and pad parts, two bars each. */
  readonly ending: readonly { channel: 0 | 1 | 2 | 3; velocity: number; text: string }[];
}

const FORM_BEATS = 256;
/** The written ending: two bars of notes, then a bar of rest in which the final chord's releases ring. */
export const SINGLE_ENDING_BARS = 2, SINGLE_RELEASE_BEATS = 4;

export const THEME_SINGLES: readonly ThemeSingle[] = [
  {
    catalog: 'SR-032', track: REI_THEME_TRACK, file: 'in-her-own-hand',
    description: { ja: '最後の書類に、自分の字で名前を書く。', en: 'The last form, signed in her own hand.' },
    heard: "Rei's own moments in the story (chapters 2, 3, 6 and 11, and the Nara chapter)",
    // F7 resolves to B-flat minor; the hook's head (F Db C) comes back once and falls to the tonic, while the
    // bells climb the fifth and the ninth to the minor third on top. Levels continue the outro's decrescendo.
    ending: [
      { channel: 0, velocity: 64, text: 'Bb1:4 | Bb1:4' },
      { channel: 1, velocity: 64, text: 'F5:1.5 Db5:.5 C5:2 | Bb4:4' },
      { channel: 2, velocity: 46, text: 'r:2 F5:1 C6:1 | Db6:4' },
      { channel: 3, velocity: 38, text: 'Bb3+Db4+F4:4 | Bb3+Db4+F4:4' },
    ],
  },
  {
    catalog: 'SR-033', track: STORY_MENU_TRACK, file: 'request-line-1am',
    description: { ja: '午前一時、ラジオに届いた一枚のリクエストはがき。', en: 'One request card, read on the radio at one in the morning.' },
    heard: 'the story menu',
    // B-flat 7 resolves to E-flat 6/9; the hook's opening figure climbs to the tonic on top. Levels continue the outro's decrescendo.
    ending: [
      { channel: 0, velocity: 64, text: 'Eb2:1.5 Eb2:.5 Bb1:2 | Eb2:4' },
      { channel: 1, velocity: 66, text: 'G5:1.5 F5:.5 G5:1 Bb5:1 | Eb6:4' },
      { channel: 2, velocity: 50, text: 'G4+C5+F5:1.5 G4+C5+F5:2.5 | r:4' },
      { channel: 3, velocity: 38, text: 'G3+C4+F4+Bb4:4 | G3+C4+F4+Bb4:4' },
    ],
  },
];

export const themeSingle = (file: string) => THEME_SINGLES.find(single => single.file === file);

/** The record's score: the theme's 64 bars, then the written ending, then the end of the record. */
export function singleScore(single: ThemeSingle): MusicScore {
  const song = storyScore(single.track), info = storySong(single.track);
  if (info.file !== single.file || song.beats !== FORM_BEATS) throw new RangeError(`${single.catalog}: track ${single.track} is not ${single.file}`);
  const ending = writtenCue({ name: `${song.name} ending`, japanese: info.japanese, file: single.file, bpm: song.bpm,
    patches: song.patches as never, parts: single.ending, tail: SINGLE_RELEASE_BEATS });
  if (ending.beats !== SINGLE_ENDING_BARS * 4 + SINGLE_RELEASE_BEATS) throw new RangeError(`${single.catalog}: the ending lasts ${ending.beats} beats`);
  const notes = [...song.notes, ...ending.notes.map(note => ({ ...note, beat: note.beat + FORM_BEATS }))];
  return { ...song, beats: FORM_BEATS + ending.beats, notes };
}
