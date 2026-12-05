import { composeSong, noteNumber, parseMelody, type SongSpec } from './music-composer.ts';
import type { MusicScore, ScoreNote } from './music-score.ts';

/**
 * Written parts over the shared composer. composeSong arranges every song's 64-bar form
 * from its harmony and two hooks; its middle eight holds chord tones and its solo is a
 * seeded walk. An arranged song keeps that arrangement (bass, pads, comping, drums) and
 * replaces the lead in the middle eight and the solo with written melodies, optionally
 * adding a second voice through the answering chorus. The released 25 scores and the road
 * themes do not use this module, so their note data stays exactly as recorded.
 */
export interface ArrangedSongSpec extends SongSpec {
  /** Eight bars for the middle eight, beats 128–160 (absolute pitches, `|` between bars). */
  readonly bridgeMelody: string;
  /** Eight bars for the solo, beats 160–192. */
  readonly soloMelody: string;
  /** Eight bars on the arpeggio channel through the answer, beats 96–128, in place of the composer's part there. */
  readonly answerCounter?: string;
}

const BRIDGE = 128, SOLO = 160, ANSWER = 96, SECTION = 32;
const mod = (value: number, size: number) => ((value % size) + size) % size;
const round = (value: number) => Math.round(value * 480) / 480;
const clampVelocity = (value: number) => Math.max(1, Math.min(127, Math.round(value)));

/** A written line as score notes: the composer's accents and articulation, without its random humanizing. */
function writtenLine(text: string, label: string, start: number, channel: number, velocity: number, swing: number): ScoreNote[] {
  return parseMelody(text, label).map(note => {
    const beat = start + note.beat, swung = swing && Math.abs(mod(note.beat * 4, 2) - 1) < 1e-6 ? beat + swing : beat;
    const accent = note.beat % 4 === 0 ? 6 : note.beat % 1 === 0 ? 2 : -3;
    return { channel, beat: round(swung), duration: round(Math.max(1 / 240, note.duration - .04)), pitch: note.pitch, velocity: clampVelocity(velocity + accent) };
  });
}

/** Accompaniment notes a half step against a held written note are left out (no minor ninths). */
function clashes(note: ScoreNote, written: readonly ScoreNote[]): boolean {
  return written.some(line => line.duration >= .45 && line.beat < note.beat + note.duration - 1e-6 && note.beat < line.beat + line.duration - 1e-6
    && (mod(line.pitch - note.pitch, 12) === 1 || Math.abs(line.pitch - note.pitch) === 1));
}

export function arrangeSong(spec: ArrangedSongSpec): MusicScore {
  const score = composeSong(spec), swing = spec.swing ?? 0;
  const bridge = writtenLine(spec.bridgeMelody, `${spec.name} bridge melody`, BRIDGE, 1, 74, swing);
  const solo = writtenLine(spec.soloMelody, `${spec.name} solo`, SOLO, 1, 88, swing);
  const counter = spec.answerCounter ? writtenLine(spec.answerCounter, `${spec.name} answer counter`, ANSWER, 2, 64, swing) : [];
  const lead = [...bridge, ...solo];
  const inside = (note: ScoreNote, from: number, to: number) => note.beat >= from - 1e-9 && note.beat < to - 1e-9;
  const notes = score.notes.filter(note => {
    if (note.channel === 1 && inside(note, BRIDGE, SOLO + SECTION)) return false;
    if (counter.length && note.channel === 2 && inside(note, ANSWER, ANSWER + SECTION)) return false;
    if ((note.channel === 2 || note.channel === 3) && inside(note, BRIDGE - 4, SOLO + SECTION) && clashes(note, lead)) return false;
    if (note.channel === 3 && counter.length && inside(note, ANSWER, ANSWER + SECTION) && clashes(note, counter)) return false;
    return true;
  }).map(note => note.channel === 1 && note.beat < BRIDGE && note.beat + note.duration > BRIDGE ? { ...note, duration: round(BRIDGE - note.beat - 1 / 240) } : note);
  notes.push(...lead, ...counter);
  notes.sort((a, b) => a.beat - b.beat || a.channel - b.channel || a.pitch - b.pitch);
  return { ...score, notes };
}

/** One written cue part: notes or chords (`Bb3+D4+F4:4`) and rests, bars of four beats split by `|`. */
function parsePart(text: string, label: string): { beat: number; duration: number; pitches: number[] }[] {
  const events: { beat: number; duration: number; pitches: number[] }[] = [];
  text.split('|').forEach((bar, index) => {
    let length = 0;
    for (const token of bar.trim().split(/\s+/).filter(Boolean)) {
      const [name = '', value = ''] = token.split(':'), duration = Number(value);
      if (!(duration > 0)) throw new SyntaxError(`${label}: unreadable duration ${token}`);
      if (name !== 'r') events.push({ beat: index * 4 + length, duration, pitches: name.split('+').map(noteNumber) });
      length += duration;
    }
    if (Math.abs(length - 4) > 1e-6) throw new RangeError(`${label}: bar ${index + 1} lasts ${length} beats`);
  });
  return events;
}

/** A short written cue: every part spelled out, then `tail` beats of rest, so it plays once. */
export interface WrittenCueSpec {
  readonly name: string; readonly japanese: string; readonly file: string; readonly bpm: number;
  readonly patches: readonly [SongSpec['patches'][0], SongSpec['patches'][1], SongSpec['patches'][2], SongSpec['patches'][3]];
  /** Bass, lead, arpeggio/bell and pad parts, each with a base velocity. */
  readonly parts: readonly { channel: 0 | 1 | 2 | 3; velocity: number; text: string }[];
  readonly tail: number;
  readonly fx?: { reverb: number; delay: number; chorus: number };
}

export function writtenCue(spec: WrittenCueSpec): MusicScore {
  const notes: ScoreNote[] = [];
  let end = 0;
  for (const part of spec.parts) for (const event of parsePart(part.text, `${spec.name} channel ${part.channel}`)) {
    for (const pitch of event.pitches) notes.push({ channel: part.channel, beat: event.beat, duration: round(event.duration - .04), pitch, velocity: clampVelocity(part.velocity) });
    end = Math.max(end, event.beat + event.duration);
  }
  if (!notes.length) throw new RangeError(`${spec.name}: a cue needs notes`);
  notes.sort((a, b) => a.beat - b.beat || a.channel - b.channel || a.pitch - b.pitch);
  return { name: spec.name, bpm: spec.bpm, beats: Math.ceil(end / 4) * 4 + spec.tail, notes, patches: spec.patches, fx: spec.fx ?? { reverb: 1.3, delay: .9, chorus: 1.1 } };
}
