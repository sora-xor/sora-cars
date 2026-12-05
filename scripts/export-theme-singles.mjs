import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { measure } from './music-measure.mjs';

// SORA RECORDS singles of the story themes scored after the soundtrack (src/game/theme-singles.ts):
// each is rendered through the game synthesizer (GameAudio in a Chromium OfflineAudioContext), as
// scripts/export-street-songs.mjs --store does, and stored as a 16-bit WAV master, a 320 kbps MP3,
// a 30-second preview from bar nine and a Standard MIDI file, then entered in the store manifest
// after the street races' songs. Released files of other songs are never rewritten.
//
//   node scripts/export-theme-singles.mjs [--single=<file>]
//
// The record plays the theme's 64 bars once and resolves the home dominant the game loops on
// into a two-bar written ending; a final bar of rest carries the releases, faded to silence.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidence = path.join(root, 'output/audio/theme-singles'), audioDestination = path.join(root, 'public/assets/music/audio');
const sampleRate = 44100, tailSeconds = 1, leadInSeconds = .08, targetLufs = -16, ceilingDbtp = -1.5;
const requested = process.argv.find(argument => argument.startsWith('--single='))?.slice(9);
await mkdir(evidence, { recursive: true });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function command(binary, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { cwd: root }); const chunks = [], errors = [];
    child.stdout.on('data', chunk => chunks.push(chunk)); child.stderr.on('data', chunk => errors.push(chunk));
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve({ stdout: Buffer.concat(chunks), stderr: Buffer.concat(errors).toString() }) : reject(new Error(`${binary} exited ${code}: ${Buffer.concat(errors)}`)));
  });
}
async function loudness(file) {
  const result = await command('ffmpeg', ['-hide_banner', '-nostdin', '-i', file, '-af', `loudnorm=I=${targetLufs}:TP=${ceilingDbtp}:LRA=11:print_format=json`, '-f', 'null', '-']);
  const match = result.stderr.match(/\{\s*"input_i"[\s\S]*?\}/);
  assert.ok(match, `loudness measurements available for ${file}`);
  const value = JSON.parse(match[0]);
  return { integratedLufs: Number(value.input_i), truePeakDbtp: Number(value.input_tp), loudnessRangeLu: Number(value.input_lra) };
}
async function durationMs(file) {
  const probe = JSON.parse((await command('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file])).stdout.toString());
  assert.equal(probe.streams[0].channels, 2); assert.equal(Number(probe.streams[0].sample_rate), sampleRate);
  return Math.round(Number(probe.format.duration) * 1000);
}
async function fileInfo(file) {
  const bytes = await readFile(file);
  return { path: `/assets/music/audio/${path.basename(file)}`, bytes: bytes.length, sha256: sha(bytes) };
}
/** The store checks of scripts/export-soundtrack.mjs: the whole song, finite, unclipped, ending in silence. */
async function inspect(file, expectedSeconds) {
  assert.ok(Math.abs(await durationMs(file) / 1000 - expectedSeconds) < .12, `${file} contains the entire song`);
  const decoded = (await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-i', file, '-f', 'f32le', '-acodec', 'pcm_f32le', '-'])).stdout;
  let peak = 0, power = 0, lastPeak = 0;
  for (let offset = 0; offset < decoded.length; offset += 4) {
    const value = decoded.readFloatLE(offset);
    assert.ok(Number.isFinite(value), `${file} has finite samples`);
    peak = Math.max(peak, Math.abs(value)); power += value ** 2;
    if (offset >= decoded.length - sampleRate * 2 * 4 / 10) lastPeak = Math.max(lastPeak, Math.abs(value));
  }
  const rms = Math.sqrt(power / (decoded.length / 4));
  assert.ok(peak > .1 && peak < 1, `${file} is audible without digital clipping`);
  assert.ok(rms > .02, `${file} has musical energy`);
  assert.ok(lastPeak < .0001, `${file} ends in silence after the release tail`);
  return { peak, rms, last100msPeak: lastPeak };
}

// General MIDI programs nearest each synthesized patch, as scripts/generate-midi.mjs writes the soundtrack's.
const PROGRAMS = { 'round-bass': 38, 'rubber-bass': 39, 'moog-bass': 38, 'fm-bass': 39, pulse: 80, 'sync-lead': 81, 'fm-reed': 65, whistle: 78, vocoder: 85,
  'fm-bell': 10, glass: 98, pluck: 81, marimba: 12, koto: 107, clav: 7, epiano: 5, 'warm-pad': 89, 'hollow-pad': 95, 'string-pad': 50, brass: 62, 'vox-pad': 91 };
/** A Standard MIDI type 1 file of a score, laid out as scripts/generate-midi.mjs lays out the soundtrack's 25. */
function midi(score) {
  const bytes = (...values) => Buffer.from(values.flat());
  const u32 = n => bytes((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
  const vlq = value => { let n = value; const out = [n & 127]; while ((n >>>= 7)) out.unshift((n & 127) | 128); return out; };
  const chunk = (id, content) => Buffer.concat([Buffer.from(id), u32(content.length), content]);
  const track = events => {
    events.sort((a, b) => a.tick - b.tick || a.priority - b.priority);
    let last = 0;
    const data = events.flatMap(event => { const out = [...vlq(event.tick - last), ...event.data]; last = event.tick; return out; });
    return chunk('MTrk', bytes(data, 0, 255, 47, 0));
  };
  const tempo = Math.round(60_000_000 / score.bpm), title = Buffer.from(score.name);
  const tracks = [track([
    { tick: 0, priority: 0, data: [255, 3, title.length, ...title] },
    { tick: 0, priority: 0, data: [255, 81, 3, tempo >>> 16, (tempo >>> 8) & 255, tempo & 255] },
    { tick: 0, priority: 0, data: [255, 88, 4, 4, 2, 24, 8] },
  ])];
  for (const channel of [0, 1, 2, 3, 9]) {
    const program = PROGRAMS[score.patches?.[channel]] ?? [38, 80, 81, 89][channel] ?? 0;
    const events = [{ tick: 0, priority: 0, data: [192 | channel, program] }];
    for (const note of score.notes.filter(item => item.channel === channel)) {
      events.push({ tick: Math.round(note.beat * 480), priority: 2, data: [144 | channel, note.pitch, note.velocity] });
      events.push({ tick: Math.round((note.beat + note.duration) * 480), priority: 1, data: [128 | channel, note.pitch, 0] });
    }
    tracks.push(track(events));
  }
  return Buffer.concat([chunk('MThd', bytes(0, 1, 0, tracks.length, 1, 224)), ...tracks]);
}

const server = await createServer({ root, server: { port: 0, strictPort: false, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const address = server.httpServer.address(), origin = `http://127.0.0.1:${address.port}`;
const browser = await chromium.launch({ headless: true });
const errors = [];
try {
  const page = await browser.newPage({ acceptDownloads: true });
  page.on('pageerror', error => errors.push(error.message));
  await page.route(`${origin}/__theme_single_export`, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>SORA theme single export</title><link rel="icon" href="data:,">' }));
  await page.goto(`${origin}/__theme_single_export`);
  const singles = await page.evaluate(async () => {
    const { THEME_SINGLES } = await import('/src/game/theme-singles.ts');
    const { storySong } = await import('/src/game/story-place-themes.ts');
    return THEME_SINGLES.map(single => ({ catalog: single.catalog, file: single.file, track: single.track, title: storySong(single.track).name, japanese: storySong(single.track).japanese }));
  });
  const selected = singles.filter(single => requested === undefined || single.file === requested);
  assert.ok(selected.length, 'requested single exists');
  const manifestPath = path.join(audioDestination, 'manifest.json'), manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const before = manifest.tracks.filter(track => !track.single), stored = [];
  for (const single of selected) {
    const download = page.waitForEvent('download', { timeout: 600000 });
    const render = await page.evaluate(async ({ file, sampleRate, tailSeconds, leadInSeconds }) => {
      const { GameAudio } = await import('/src/game/audio.ts');
      const { themeSingle, singleScore, SINGLE_RELEASE_BEATS } = await import('/src/game/theme-singles.ts');
      const score = singleScore(themeSingle(file)), scoreSeconds = score.beats * 60 / score.bpm;
      const context = new OfflineAudioContext(2, Math.ceil((leadInSeconds + scoreSeconds + tailSeconds) * sampleRate), sampleRate);
      const audio = new GameAudio(context); audio.musicEnabled = true; audio.setVolumes(.75, 0); audio.setScore(score);
      const lastOnset = leadInSeconds + scoreSeconds - 1 / sampleRate, windowSeconds = 8;
      audio.scheduleOfflineMusic(Math.min(windowSeconds, lastOnset));
      const windows = [];
      for (let at = windowSeconds; at < lastOnset; at += windowSeconds) {
        windows.push(context.suspend(at).then(async () => {
          audio.scheduleOfflineMusic(Math.min(windowSeconds, lastOnset - context.currentTime));
          await context.resume();
        }));
      }
      const buffer = await context.startRendering(); await Promise.all(windows); audio.dispose();
      const data = [buffer.getChannelData(0), buffer.getChannelData(1)];
      // The final chord sounds for its whole bar; its releases ring a beat into the rest bar, then fade to silence.
      const beat = 60 / score.bpm, fadeStartSeconds = leadInSeconds + (score.beats - SINGLE_RELEASE_BEATS + 1) * beat, fadeEndSeconds = buffer.length / sampleRate - .15;
      for (let frame = Math.floor(fadeStartSeconds * sampleRate); frame < buffer.length; frame++) {
        const position = Math.min(1, Math.max(0, (frame / sampleRate - fadeStartSeconds) / (fadeEndSeconds - fadeStartSeconds)));
        const gain = (1 - position * position * (3 - 2 * position)) ** 1.4;
        data[0][frame] *= gain; data[1][frame] *= gain;
      }
      const bytes = new Uint8Array(44 + buffer.length * 2 * 4), view = new DataView(bytes.buffer);
      const text = (offset, value) => [...value].forEach((letter, index) => bytes[offset + index] = letter.charCodeAt(0));
      text(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); text(8, 'WAVE'); text(12, 'fmt '); view.setUint32(16, 16, true);
      view.setUint16(20, 3, true); view.setUint16(22, 2, true); view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 8, true);
      view.setUint16(32, 8, true); view.setUint16(34, 32, true); text(36, 'data'); view.setUint32(40, buffer.length * 8, true);
      for (let frame = 0; frame < buffer.length; frame++) for (let channel = 0; channel < 2; channel++) view.setFloat32(44 + (frame * 2 + channel) * 4, data[channel][frame], true);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })), link = document.createElement('a');
      link.href = url; link.download = 'render.wav'; document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return { name: score.name, bpm: score.bpm, beats: score.beats, noteCount: score.notes.length, scoreSeconds, durationSeconds: buffer.length / sampleRate,
        fadeStartSeconds, fadeEndSeconds, endingSeconds: leadInSeconds + 256 * beat, patches: score.patches, notes: score.notes };
    }, { file: single.file, sampleRate, tailSeconds, leadInSeconds });
    const raw = path.join(evidence, `${single.file}-render-f32.wav`);
    await (await download).saveAs(raw);
    const input = await loudness(raw);
    const gainDb = Math.min(targetLufs - input.integratedLufs, ceilingDbtp - input.truePeakDbtp);
    assert.ok(Number.isFinite(gainDb), `${single.file} loudness can be mastered`);

    const base = path.join(audioDestination, single.file), wav = `${base}.wav`, mp3 = `${base}.mp3`, preview = `${base}-preview.mp3`;
    const number = before.length + singles.findIndex(item => item.file === single.file) + 1, total = before.length + singles.length;
    const tags = ['-metadata', `title=${single.japanese} / ${single.title}`, '-metadata', 'artist=SORA CARS', '-metadata', 'album=SORA CARS — Original Soundtrack',
      '-metadata', `track=${number}/${total}`, '-metadata', 'date=2026', '-metadata', 'genre=Electronic'];
    await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', raw, '-af', `volume=${gainDb.toFixed(6)}dB,aresample=dither_method=triangular`, '-c:a', 'pcm_s16le', '-ar', String(sampleRate), '-ac', '2', ...tags, wav]);
    await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '320k', '-ar', String(sampleRate), '-id3v2_version', '3', ...tags, mp3]);
    // From bar nine, as the soundtrack's previews start.
    const previewStartSeconds = leadInSeconds + 32 * 60 / render.bpm;
    await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-ss', String(previewStartSeconds), '-i', wav, '-t', '30', '-af', 'afade=t=in:st=0:d=0.3,afade=t=out:st=27.3:d=2.5', '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', String(sampleRate), ...tags, preview]);
    const checked = await inspect(wav, render.durationSeconds);
    await inspect(mp3, render.durationSeconds); assert.ok(Math.abs(await durationMs(preview) / 1000 - 30) < .12, `${preview} is thirty seconds`);
    const after = await loudness(wav);
    assert.ok(after.truePeakDbtp <= -1.35, `${single.file} retains mastering headroom`);
    const midiFile = path.join(root, 'public/assets/music', `${single.file}.mid`), midiBytes = midi(render);
    await writeFile(midiFile, midiBytes);
    // The written ending joins the form at bar 65; nothing there may step harder than the music itself.
    const measured = await measure(wav, [render.endingSeconds]);
    stored.push({ file: single.file, single: single.catalog, storyTrack: single.track, title: single.title, japanese: single.japanese, bpm: render.bpm, bars: render.beats / 4, beats: render.beats,
      noteCount: render.noteCount, durationSeconds: render.durationSeconds, scoreSeconds: render.scoreSeconds,
      sampleRate, channels: 2, bitsPerSample: 16, ...after, peak: checked.peak, rms: checked.rms,
      wav: await fileInfo(wav), mp3: await fileInfo(mp3), preview: { ...await fileInfo(preview), durationSeconds: 30, startSeconds: previewStartSeconds },
      midi: { path: `/assets/music/${single.file}.mid`, bytes: midiBytes.length, sha256: sha(midiBytes) },
      mastering: { gainDb, targetLufs, ceilingDbtp, input, ending: 'The 64-bar form once; the home dominant resolves into a two-bar written ending, whose final bar of rest fades the releases to silence.' },
      measurements: { bandsDb: measured.bandsDb, stereo: measured.stereo, silence: measured.silence, endingJoin: measured.clicks.joins[0], p999Step: measured.clicks.p999Step } });
    await writeFile(path.join(evidence, `${single.file}.json`), JSON.stringify({ ...stored.at(-1), measured }, null, 2) + '\n');
    await rm(raw);
    process.stdout.write(`${single.catalog} ${single.title}: ${render.durationSeconds.toFixed(3)}s, ${render.bpm} bpm, ${after.integratedLufs} LUFS, ${after.truePeakDbtp} dBTP, wav ${stored.at(-1).wav.sha256.slice(0, 12)}\n`);
    await page.reload();
  }
  assert.deepEqual(errors, []);
  const sourceHashes = {};
  for (const relative of ['src/game/audio.ts', 'src/game/music-synth.ts', 'src/game/music-composer.ts', 'src/game/music-arranger.ts', 'src/game/story-place-themes.ts',
    'src/game/theme-singles.ts', 'scripts/export-theme-singles.mjs', 'scripts/music-measure.mjs']) sourceHashes[relative] = sha(await readFile(path.join(root, relative)));
  const renderSource = { source: 'Story theme singles rendered through GameAudio in Chromium OfflineAudioContext (scripts/export-theme-singles.mjs)',
    ffmpegVersion: (await command('ffmpeg', ['-version'])).stdout.toString().split('\n')[0], chromiumVersion: browser.version(), sourceHashes };
  // A selective export keeps the renderer provenance of the singles it leaves alone.
  const themeSingles = requested && manifest.themeSingles ? manifest.themeSingles : renderSource;
  const additions = themeSingles === renderSource ? stored : stored.map(track => ({ ...track, renderSource }));
  const byFile = new Map([...manifest.tracks.filter(track => track.single), ...additions].map(track => [track.file, track]));
  const ordered = singles.map(single => byFile.get(single.file)).filter(Boolean);
  const updated = { ...manifest, catalogUpdatedAt: new Date().toISOString(), themeSingles,
    tracks: [...before, ...ordered.map((track, offset) => ({ ...track, index: before.length + offset }))] };
  await writeFile(manifestPath, JSON.stringify(updated, null, 2) + '\n');
  process.stdout.write(`manifest: ${updated.tracks.length} tracks, singles ${ordered.map(track => track.file).join(', ')}\n`);
} finally { await browser.close(); await server.close(); }
