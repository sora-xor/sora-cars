import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { MUSIC_SONGS, musicItemMetadata, musicSleeves } from '../src/game/music-catalog';
import { MUSIC_LIBRARY } from '../src/game/music-score';
import suppliedRecordings from '../src/game/music-supplied-recordings.json';
import { RELEASED_ROUTE_SONGS } from '../src/game/street/route-songs';
import { REI_THEME_TRACK, SCORED_THEME_BASE, SCORED_THEMES, STORY_MENU_TRACK, storyScore, storySong } from '../src/game/story-place-themes';
import { SINGLE_ENDING_BARS, SINGLE_RELEASE_BEATS, singleScore, THEME_SINGLES } from '../src/game/theme-singles';
import sleeves from '../docs/art-prompts/soundtrack-covers-v2.json';
import art from '../docs/art-prompts/dec05-ost.json';
import sr032 from '../artifacts/music-sr032-unsigned-editions.json';
import sr033 from '../artifacts/music-sr033-unsigned-editions.json';

const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const manifest = JSON.parse(readFileSync('public/assets/music/audio/manifest.json', 'utf8'));
const mod = (value: number, size: number) => ((value % size) + size) % size;
const FIRST = MUSIC_LIBRARY.length + suppliedRecordings.length + RELEASED_ROUTE_SONGS.length;

test('SR-032 and SR-033 release Rei’s theme and the story-menu theme after the street races’ songs', () => {
  assert.deepEqual(THEME_SINGLES.map(single => [single.catalog, single.track, single.file]),
    [['SR-032', REI_THEME_TRACK, 'in-her-own-hand'], ['SR-033', STORY_MENU_TRACK, 'request-line-1am']]);
  assert.equal(MUSIC_SONGS.length, FIRST + THEME_SINGLES.length);
  THEME_SINGLES.forEach((single, index) => {
    const song = MUSIC_SONGS[FIRST + index]!, info = storySong(single.track);
    assert.equal(song.file, single.file); assert.equal(song.track, FIRST + index);
    assert.equal(`SR-${String(song.track + 1).padStart(3, '0')}`, single.catalog, 'the catalog number is the store position');
    assert.deepEqual(song.name, { ja: info.japanese, en: info.name });
    assert.equal(song.bpm, info.bpm); assert.equal(song.collection, 'Side B Stories'); assert.equal(song.artist, 'SORA Cars');
    assert.deepEqual(song.description, single.description); assert.ok(single.description.ja && single.description.en);
    assert.equal(song.provenance.kind, 'game-synthesizer-score');
    const [omote, ura] = musicSleeves(song.sku);
    assert.deepEqual([omote!.sku, ura!.sku], [`music-${single.file}`, `music-${single.file}-ura`]);
    assert.notEqual(omote!.artwork!.sha256, ura!.artwork!.sha256);
  });
  assert.equal(MUSIC_SONGS.at(-1)!.file, 'request-line-1am', 'the store opens on the newest release');
});

test('each record plays the theme’s 64 bars once and resolves the dominant the game loops on', () => {
  for (const single of THEME_SINGLES) {
    const game = storyScore(single.track), record = singleScore(single), spec = storySong(single.track);
    assert.equal(record.beats, 256 + SINGLE_ENDING_BARS * 4 + SINGLE_RELEASE_BEATS);
    assert.deepEqual(record.notes.filter(note => note.beat < 256), game.notes, 'the form is the game’s own performance, note for note');
    assert.equal(record.bpm, game.bpm); assert.deepEqual(record.patches, game.patches);
    const ending = record.notes.filter(note => note.beat >= 256), tonic = mod(SCORED_THEMES[single.track - SCORED_THEME_BASE]!.root, 12);
    // The form's last two bars are the home dominant (its bass a fifth above the tonic); the ending's bass lands on the tonic.
    const lastBass = game.notes.filter(note => note.channel === 0 && note.beat >= 248);
    assert.ok(lastBass.length && lastBass.every(note => mod(note.pitch - tonic, 12) === 7), `${spec.name}: the form ends on the dominant`);
    const finalBass = ending.filter(note => note.channel === 0).at(-1)!, finalLead = ending.filter(note => note.channel === 1).at(-1)!;
    assert.equal(mod(finalBass.pitch - tonic, 12), 0, `${spec.name}: the bass lands on the tonic`);
    assert.equal(mod(finalLead.pitch - tonic, 12), 0, `${spec.name}: the melody lands on the tonic`);
    assert.ok(finalLead.duration >= 3.5, 'the last melody note is held for its bar');
    // Ranges as the game's parts, and no half step between notes sounding together.
    for (const note of ending) {
      const [low, high] = ({ 0: [28, 60], 1: [60, 93], 2: [54, 93], 3: [54, 79] } as Record<number, [number, number]>)[note.channel]!;
      assert.ok(note.pitch >= low && note.pitch <= high, `${spec.name} ending channel ${note.channel} pitch ${note.pitch}`);
      for (const other of ending) {
        if (other === note || other.beat >= note.beat + note.duration || note.beat >= other.beat + other.duration) continue;
        // A minor second or ninth has the upper note a half step (plus octaves) above the lower; a major seventh, such as the ninth over a minor third, is allowed.
        const high = Math.max(note.pitch, other.pitch), low = Math.min(note.pitch, other.pitch);
        assert.notEqual(mod(high - low, 12), 1, `${spec.name}: no minor second or ninth in the ending (${low}/${high} at ${Math.max(note.beat, other.beat)})`);
      }
    }
    assert.ok(Math.max(...ending.map(note => note.beat + note.duration)) <= record.beats - SINGLE_RELEASE_BEATS, 'the last bar is rest, for the releases');
    // The ending continues the outro's decrescendo: no part plays louder than it did in the outro.
    for (const channel of [0, 1, 2, 3]) {
      const outro = game.notes.filter(note => note.channel === channel && note.beat >= 224).map(note => note.velocity);
      for (const note of ending.filter(note => note.channel === channel)) assert.ok(note.velocity <= Math.max(...outro), `${spec.name} ending channel ${channel} at velocity ${note.velocity}`);
    }
  }
});

test('the singles’ recordings, previews and MIDI files are complete, mastered and bound by hash', () => {
  const singles = manifest.tracks.filter((track: { single?: string }) => track.single);
  assert.deepEqual(singles.map((track: { file: string }) => track.file), THEME_SINGLES.map(single => single.file));
  assert.deepEqual(manifest.tracks.slice(-THEME_SINGLES.length), singles, 'the singles close the manifest, after the routes');
  assert.ok(manifest.themeSingles.sourceHashes['src/game/theme-singles.ts'] && manifest.themeSingles.sourceHashes['src/game/music-arranger.ts']);
  for (const [source, sha] of Object.entries(manifest.themeSingles.sourceHashes as Record<string, string>)) {
    assert.equal(hash(readFileSync(source)), sha, `${source} changed after the singles were rendered: run node scripts/export-theme-singles.mjs`);
  }
  THEME_SINGLES.forEach((single, offset) => {
    const track = singles[offset], record = singleScore(single), seconds = .08 + record.beats * 60 / record.bpm + 1;
    assert.equal(track.index, FIRST + offset); assert.equal(track.single, single.catalog); assert.equal(track.storyTrack, single.track);
    assert.equal(track.bpm, record.bpm); assert.equal(track.beats, record.beats); assert.equal(track.noteCount, record.notes.length);
    assert.ok(Math.abs(track.durationSeconds - seconds) <= 1 / 44100 + 1e-9, `${single.file} is the whole record`);
    assert.ok(Math.abs(track.integratedLufs + 16) <= .5, `${single.file} is mastered to the catalog's −16 LUFS`);
    assert.ok(track.truePeakDbtp <= -1.35); assert.ok(track.peak > .1 && track.peak < 1); assert.ok(track.rms > .02);
    assert.equal(track.preview.durationSeconds, 30); assert.ok(Math.abs(track.preview.startSeconds - (.08 + 32 * 60 / record.bpm)) < 1e-9, 'the preview starts at bar nine');
    for (const [format, file] of [['wav', `public/assets/music/audio/${single.file}.wav`], ['mp3', `public/assets/music/audio/${single.file}.mp3`],
      ['preview', `public/assets/music/audio/${single.file}-preview.mp3`], ['midi', `public/assets/music/${single.file}.mid`]] as const) {
      const bytes = readFileSync(file);
      assert.equal(track[format].path, `/${file.slice('public/'.length)}`); assert.equal(bytes.length, track[format].bytes); assert.equal(hash(bytes), track[format].sha256, `${file} content integrity`);
    }
    // The written ending joins without a click, and the record starts and ends in silence.
    assert.ok(track.measurements.endingJoin.toP999 < 1, `${single.file}: the ending's join steps less than the music's own 99.9th-percentile transients`);
    assert.ok(track.measurements.silence.headSeconds >= .05 && track.measurements.silence.headSeconds < .5);
    assert.ok(track.measurements.silence.tailSeconds > .3, `${single.file} rests in silence at the end`);
    assert.ok(track.measurements.stereo.correlation > .3, `${single.file} folds down to mono without cancelling`);
  });
});

test('each single’s MIDI file is a Standard MIDI type 1 file of the record’s notes', () => {
  for (const single of THEME_SINGLES) {
    const bytes = readFileSync(`public/assets/music/${single.file}.mid`), record = singleScore(single);
    assert.equal(bytes.subarray(0, 4).toString(), 'MThd'); assert.equal(bytes.readUInt16BE(8), 1); assert.equal(bytes.readUInt16BE(10), 6); assert.equal(bytes.readUInt16BE(12), 480);
    let cursor = 14;
    const counts = new Map<number, number>();
    let tempo = 0;
    for (let track = 0; track < 6; track++) {
      assert.equal(bytes.subarray(cursor, cursor + 4).toString(), 'MTrk');
      const end = cursor + 8 + bytes.readUInt32BE(cursor + 4); cursor += 8;
      const held = new Set<number>();
      const vlq = () => { let value = 0, b: number; do { b = bytes[cursor++]!; value = (value << 7) | (b & 127); } while (b & 128); return value; };
      while (cursor < end) {
        vlq(); const status = bytes[cursor++]!;
        if (status === 255) { const type = bytes[cursor++]!, length = vlq(); if (type === 81) tempo = bytes.readUIntBE(cursor, 3); cursor += length; }
        else if ((status & 240) === 192) cursor++;
        else {
          const pitch = bytes[cursor++]!; cursor++;
          if ((status & 240) === 144) { assert.ok(!held.has(pitch), 'no overlapping MIDI note'); held.add(pitch); counts.set(status & 15, (counts.get(status & 15) ?? 0) + 1); }
          else assert.ok(held.delete(pitch), 'every note-off has its note-on');
        }
      }
      assert.equal(held.size, 0);
    }
    assert.equal(tempo, Math.round(60_000_000 / record.bpm));
    for (const channel of [0, 1, 2, 3, 9]) assert.equal(counts.get(channel) ?? 0, record.notes.filter(note => note.channel === channel).length, `${single.file} channel ${channel}`);
  }
});

test('both sleeves of each single are recorded with their prompts, and the unsigned editions bind the exact release', () => {
  for (const [index, single] of THEME_SINGLES.entries()) {
    const entry = art.singles[index]!, song = MUSIC_SONGS[FIRST + index]!, [omote, ura] = musicSleeves(song.sku);
    assert.equal(entry.catalog, single.catalog); assert.equal(entry.file, single.file);
    assert.ok(entry.omote.prompt.length > 400 && entry.omote.references.includes('public/assets/branding/sora-emblem-source.png'), '表 was generated with the exact emblem attached');
    assert.equal(entry.omote.sha256, omote!.artwork!.sha256); assert.equal(hash(readFileSync(entry.omote.file)), entry.omote.sha256);
    assert.equal(entry.ura.sha256, ura!.artwork!.sha256); assert.equal(hash(readFileSync(entry.ura.source)), entry.ura.sourceSha256);
    const printed = sleeves.covers.find(cover => cover.file === single.file)!;
    assert.equal(printed.catalog, single.catalog); assert.equal(printed.output.sha256, entry.ura.sha256);
    const record = [sr032, sr033][index]!;
    assert.equal(record.catalog_number, single.catalog); assert.equal(record.state, 'unsigned-local-candidate');
    assert.deepEqual(record.editions.map(edition => edition.sku), [omote!.sku, ura!.sku]);
    record.editions.forEach((edition, sleeve) => {
      assert.deepEqual(edition.new_nft.content, musicItemMetadata([omote!, ura!][sleeve]!, record.application_id, record.collection.licensor));
      assert.equal(edition.expected_offer.nft_id, edition.new_nft.id); assert.equal(edition.expected_offer.metadata_hash, edition.content_hash);
      assert.equal(edition.expected_offer.price, '1');
    });
    for (const [file, sha] of Object.entries(record.checked_files)) assert.equal(hash(readFileSync(`public/${file}`)), sha, file);
  }
});
