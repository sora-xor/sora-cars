import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { measure } from './music-measure.mjs';

// Listening and measurement renders for the music direction, through the game's own GameAudio
// in a Chromium OfflineAudioContext (no race graphics). Nothing here is shipped.
//
//   node scripts/render-music-evidence.mjs [--out=<dir>] [--only=loops|races|retry]
//
// loops: each scored theme played past the end of its 64 bars, where the game loops it, and
//        measured for clicks at the loop and at the arranger's written sections.
// races: the race director (src/game/race-music.ts) driving GameAudio through a scripted race:
//        three-second countdown, GO, the last lap, the line (or a wreck), results, then home.
// retry: the retry cue, which must die away into silence.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv.find(argument => argument.startsWith('--out='))?.slice(6) ?? path.join(root, 'output/audio/music-evidence'));
const only = process.argv.find(argument => argument.startsWith('--only='))?.slice(7);
const sampleRate = 44100, leadInSeconds = .08;
await mkdir(out, { recursive: true });

/** Race scripts: seconds after the first count. GO is at 3 s. */
const RACES = [
  { name: 'sakura-express-win', track: 2, lastLap: 48, line: 78, rivalsAhead: 0, wreck: false },
  { name: 'midnight-transistor-second', track: 0, lastLap: 44, line: 70, rivalsAhead: 1, wreck: false },
  { name: 'harbor-signals-wreck', track: 1, lastLap: 40, line: 61, rivalsAhead: 0, wreck: true },
];

const server = await createServer({ root, server: { port: 0, strictPort: false, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const address = server.httpServer.address(), origin = `http://127.0.0.1:${address.port}`;
const browser = await chromium.launch({ headless: true });
const errors = [], results = [];
async function save(page, name, render, fresh) {
  await fresh();
  const download = page.waitForEvent('download', { timeout: 900000 });
  const info = await render();
  const file = path.join(out, `${name}.wav`);
  await (await download).saveAs(file);
  return { file, info };
}
try {
  const page = await browser.newPage({ acceptDownloads: true });
  page.on('pageerror', error => errors.push(error.message));
  await page.route(`${origin}/__music_evidence`, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>SORA music evidence</title><link rel="icon" href="data:,">' }));
  // A float WAV download of an AudioBuffer, installed on each fresh page.
  const fresh = async () => {
    await page.goto(`${origin}/__music_evidence`);
    await page.evaluate(() => {
      window.downloadBuffer = buffer => {
        const data = [buffer.getChannelData(0), buffer.getChannelData(1)], rate = buffer.sampleRate;
        const bytes = new Uint8Array(44 + buffer.length * 8), view = new DataView(bytes.buffer);
        const text = (offset, value) => [...value].forEach((letter, index) => bytes[offset + index] = letter.charCodeAt(0));
        text(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); text(8, 'WAVE'); text(12, 'fmt '); view.setUint32(16, 16, true);
        view.setUint16(20, 3, true); view.setUint16(22, 2, true); view.setUint32(24, rate, true); view.setUint32(28, rate * 8, true);
        view.setUint16(32, 8, true); view.setUint16(34, 32, true); text(36, 'data'); view.setUint32(40, buffer.length * 8, true);
        for (let frame = 0; frame < buffer.length; frame++) for (let channel = 0; channel < 2; channel++) view.setFloat32(44 + (frame * 2 + channel) * 4, data[channel][frame], true);
        const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })), link = document.createElement('a');
        link.href = url; link.download = 'render.wav'; document.body.append(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      };
    });
  };

  if (!only || only === 'loops') for (const track of [106, 107]) {
    const { file, info } = await save(page, `loop-${track}`, () => page.evaluate(async ({ track, sampleRate, leadInSeconds }) => {
      const { GameAudio } = await import('/src/game/audio.ts');
      const { storyScore, storySong } = await import('/src/game/story-place-themes.ts');
      const score = storyScore(track), beat = 60 / score.bpm, seconds = leadInSeconds + (score.beats + 16) * beat + 1;
      const context = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
      const audio = new GameAudio(context); audio.musicEnabled = true; audio.setVolumes(.75, 0); audio.setScore(score);
      audio.scheduleOfflineMusic(4);
      const windows = [];
      for (let at = 4; at < seconds - 1; at += 4) windows.push(context.suspend(at).then(async () => { audio.scheduleOfflineMusic(Math.min(4, seconds - 1 - context.currentTime)); await context.resume(); }));
      const buffer = await context.startRendering(); await Promise.all(windows); audio.dispose();
      window.downloadBuffer(buffer);
      return { file: storySong(track).file, bpm: score.bpm, joins: { answer: leadInSeconds + 96 * beat, bridge: leadInSeconds + 128 * beat, solo: leadInSeconds + 160 * beat, final: leadInSeconds + 192 * beat, loop: leadInSeconds + 256 * beat } };
    }, { track, sampleRate, leadInSeconds }), fresh);
    const measured = await measure(file, Object.values(info.joins));
    results.push({ kind: 'loop', track, ...info, wav: path.relative(root, file), measured });
    process.stdout.write(`loop ${track} ${info.file}: joins ${measured.clicks.joins.map(join => join.toP999).join(' / ')} of p99.9 step\n`);
  }

  if (!only || only === 'retry') {
    const { file, info } = await save(page, 'retry-cue-108', () => page.evaluate(async ({ sampleRate, leadInSeconds }) => {
      const { GameAudio } = await import('/src/game/audio.ts');
      const { storyScore } = await import('/src/game/story-place-themes.ts');
      const score = storyScore(108), beat = 60 / score.bpm, notesEnd = Math.max(...score.notes.map(note => note.beat + note.duration)), seconds = leadInSeconds + notesEnd * beat + 6;
      const context = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
      const audio = new GameAudio(context); audio.musicEnabled = true; audio.setVolumes(.75, 0); audio.setScore(score);
      audio.scheduleOfflineMusic(seconds - 1);
      const buffer = await context.startRendering(); audio.dispose();
      window.downloadBuffer(buffer);
      return { bpm: score.bpm, notesEndSeconds: leadInSeconds + notesEnd * beat, renderedSeconds: seconds };
    }, { sampleRate, leadInSeconds }), fresh);
    const measured = await measure(file);
    results.push({ kind: 'retry', track: 108, ...info, wav: path.relative(root, file), measured });
    process.stdout.write(`retry cue: silent ${measured.silence.tailSeconds}s before the end, notes end ${info.notesEndSeconds.toFixed(2)}s\n`);
  }

  if (!only || only === 'races') for (const race of RACES) {
    const { file, info } = await save(page, `race-${race.name}`, () => page.evaluate(async ({ race, sampleRate }) => {
      const { GameAudio } = await import('/src/game/audio.ts');
      const { RaceMusic } = await import('/src/game/race-music.ts');
      const { createRace } = await import('/src/game/engine.ts');
      const results = race.line + 4, home = race.line + 34, seconds = home + 12, step = 1 / 30, lapMm = 1_000_000, laps = 3;
      const context = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
      const audio = new GameAudio(context); audio.musicEnabled = true; audio.setVolumes(.75, 0);
      const state = createRace(race.track, 8), player = 6, car = state.cars[player];
      const host = { view: 'race', trackId: race.track, preparing: false, countdown: 3, replay: false, live: false, race: state, player, lapMm: () => lapMm, laps };
      const music = new RaceMusic(audio, () => host);
      audio.setTrack(race.track);
      music.startRace(race.track, null);
      const events = [];
      const tick = () => {
        const t = context.currentTime;
        host.countdown = 3 - t;
        car.progress = t < race.lastLap ? Math.max(0, (t - 3) / (race.lastLap - 3)) * (laps - 1) * lapMm : (laps - 1) * lapMm + Math.min(1, (t - race.lastLap) / (race.line - race.lastLap)) * lapMm;
        if (t >= race.line && car.finishTick === null && !car.dnf) {
          if (race.wreck) { car.dnf = true; car.damage = 100; car.dnfTick = Math.round(t * 30); }
          else {
            state.cars.filter(other => other.slot !== player).slice(0, race.rivalsAhead).forEach((other, index) => { other.finishTick = 2000 + index; });
            car.finishTick = 2000 + race.rivalsAhead;
          }
        }
        host.view = t >= home ? 'home' : t >= results ? 'results' : 'race';
        const before = music.log.length;
        music.frame();
        for (const entry of music.log.slice(before)) events.push({ ...entry, at: Number(t.toFixed(4)) });
        audio.scheduleOfflineMusic(.25);
      };
      tick();
      const pending = [];
      for (let at = step; at < seconds - .5; at += step) pending.push(context.suspend(Math.round(at * sampleRate / 128) * 128 / sampleRate).then(async () => { tick(); await context.resume(); }));
      const buffer = await context.startRendering(); await Promise.all(pending); audio.dispose();
      window.downloadBuffer(buffer);
      return { ...race, go: 3, results, home, renderedSeconds: seconds, events, state: music.state };
    }, { race, sampleRate }), fresh);
    // Each switch is heard from its call plus GameAudio's fade lead.
    const joins = info.events.filter(event => ['go', 'finale', 'extend', 'coda', 'screen'].includes(event.event)).map(event => event.at + .08);
    const measured = await measure(file, joins);
    results.push({ kind: 'race', ...info, wav: path.relative(root, file), measured });
    process.stdout.write(`race ${race.name}: ${info.events.map(event => `${event.event}@${event.at.toFixed(2)}${event.detail ? ` (${event.detail})` : ''}`).join(', ')}; joins ${measured.clicks.joins.map(join => join.toP999).join(' / ')} of p99.9 step\n`);
  }
  assert.deepEqual(errors, []);
  const existing = only ? await import('node:fs/promises').then(fs => fs.readFile(path.join(out, 'evidence.json'), 'utf8')).then(JSON.parse).catch(() => []) : [];
  const merged = [...existing.filter(entry => !results.some(result => result.wav === entry.wav)), ...results];
  await writeFile(path.join(out, 'evidence.json'), JSON.stringify(merged, null, 2) + '\n');
} finally { await browser.close(); await server.close(); }
