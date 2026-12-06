import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Objective measurements of a recording, for the soundtrack's verification notes:
// loudness (EBU R128 integrated, true peak, range), duration, spectral balance by band,
// stereo correlation, silence at the head and tail, and sample-step clicks at given joins.
//
//   node scripts/music-measure.mjs <file> [--seam=<seconds>]... [--json]
//
// A click shows as a single-sample step far above the music's own steepest transients, so
// each join reports its largest step (within 20 ms) against the recording's 99.9th and
// 99.99th percentile steps; a ratio under 1 means nothing at the join is steeper than the
// music around it.
const sampleRate = 44100;
export const BANDS = [['sub', 20, 60], ['bass', 60, 250], ['low-mid', 250, 1000], ['mid', 1000, 4000], ['presence', 4000, 8000], ['air', 8000, 16000]];

function run(binary, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args); const chunks = [], errors = [];
    child.stdout.on('data', chunk => chunks.push(chunk)); child.stderr.on('data', chunk => errors.push(chunk));
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve({ stdout: Buffer.concat(chunks), stderr: Buffer.concat(errors).toString() }) : reject(new Error(`${binary} exited ${code}: ${Buffer.concat(errors)}`)));
  });
}

export async function loudness(file) {
  const result = await run('ffmpeg', ['-hide_banner', '-nostdin', '-i', file, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-']);
  const match = result.stderr.match(/\{\s*"input_i"[\s\S]*?\}/);
  assert.ok(match, `loudness measurements available for ${file}`);
  const value = JSON.parse(match[0]);
  return { integratedLufs: Number(value.input_i), truePeakDbtp: Number(value.input_tp), loudnessRangeLu: Number(value.input_lra) };
}

/** Interleaved stereo float samples at 44.1 kHz. */
export async function decode(file) {
  const bytes = (await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-i', file, '-f', 'f32le', '-acodec', 'pcm_f32le', '-ac', '2', '-ar', String(sampleRate), '-'])).stdout;
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const step = -2 * Math.PI / size, half = size >> 1;
    for (let start = 0; start < n; start += size) for (let k = 0; k < half; k++) {
      const cos = Math.cos(step * k), sin = Math.sin(step * k), a = start + k, b = a + half;
      const tr = re[b] * cos - im[b] * sin, ti = re[b] * sin + im[b] * cos;
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
    }
  }
}

/** Share of the mid (L+R) signal's energy in each band, in dB relative to the total 20 Hz–16 kHz. */
export function spectralBalance(samples) {
  const size = 8192, hop = 4096, frames = samples.length / 2, window = new Float64Array(size), energy = BANDS.map(() => 0);
  for (let i = 0; i < size; i++) window[i] = .5 - .5 * Math.cos(2 * Math.PI * i / (size - 1));
  const bandOf = new Int8Array(size / 2).fill(-1);
  for (let bin = 1; bin < size / 2; bin++) { const hz = bin * sampleRate / size; bandOf[bin] = BANDS.findIndex(([, low, high]) => hz >= low && hz < high); }
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let start = 0; start + size <= frames; start += hop) {
    for (let i = 0; i < size; i++) { re[i] = (samples[(start + i) * 2] + samples[(start + i) * 2 + 1]) * .5 * window[i]; im[i] = 0; }
    fft(re, im);
    for (let bin = 1; bin < size / 2; bin++) if (bandOf[bin] >= 0) energy[bandOf[bin]] += re[bin] ** 2 + im[bin] ** 2;
  }
  const total = energy.reduce((sum, value) => sum + value, 0);
  return Object.fromEntries(BANDS.map(([name], index) => [name, Number((10 * Math.log10(energy[index] / total)).toFixed(2))]));
}

export function stereo(samples) {
  let ll = 0, rr = 0, lr = 0;
  for (let i = 0; i < samples.length; i += 2) { const l = samples[i], r = samples[i + 1]; ll += l * l; rr += r * r; lr += l * r; }
  const mid = (ll + rr + 2 * lr) / 4, side = (ll + rr - 2 * lr) / 4;
  return { correlation: Number((lr / Math.sqrt(ll * rr)).toFixed(4)), sideToMidDb: Number((10 * Math.log10(side / mid)).toFixed(2)), balanceDb: Number((10 * Math.log10(ll / rr)).toFixed(2)) };
}

/** Seconds before the first and after the last sample above `thresholdDb` dBFS. */
export function silence(samples, thresholdDb = -60) {
  const threshold = 10 ** (thresholdDb / 20), frames = samples.length / 2;
  let first = frames, last = -1;
  for (let i = 0; i < samples.length; i++) if (Math.abs(samples[i]) > threshold) { first = Math.floor(i / 2); break; }
  for (let i = samples.length - 1; i >= 0; i--) if (Math.abs(samples[i]) > threshold) { last = Math.floor(i / 2); break; }
  return { thresholdDb, headSeconds: Number((first / sampleRate).toFixed(4)), tailSeconds: Number(((frames - 1 - last) / sampleRate).toFixed(4)) };
}

/** The largest sample step near each join, against the recording's own step distribution. */
export function clicks(samples, seams) {
  const bins = 20000, scale = bins / 2, histogram = new Float64Array(bins + 1);
  let count = 0;
  for (let i = 2; i < samples.length; i++) { const step = Math.abs(samples[i] - samples[i - 2]); histogram[Math.min(bins, Math.floor(step * scale))]++; count++; }
  const percentile = q => { let seen = 0; for (let bin = 0; bin <= bins; bin++) { seen += histogram[bin]; if (seen >= q * count) return (bin + 1) / scale; } return 2; };
  const p999 = percentile(.999), p9999 = percentile(.9999);
  return { p999Step: Number(p999.toFixed(5)), p9999Step: Number(p9999.toFixed(5)), joins: seams.map(seconds => {
    const centre = Math.round(seconds * sampleRate), reach = Math.round(.02 * sampleRate);
    let largest = 0;
    for (let frame = Math.max(1, centre - reach); frame < Math.min(samples.length / 2, centre + reach); frame++) for (let channel = 0; channel < 2; channel++) {
      largest = Math.max(largest, Math.abs(samples[frame * 2 + channel] - samples[(frame - 1) * 2 + channel]));
    }
    return { seconds: Number(seconds.toFixed(4)), largestStep: Number(largest.toFixed(5)), toP999: Number((largest / p999).toFixed(3)), toP9999: Number((largest / p9999).toFixed(3)) };
  }) };
}

export async function measure(file, seams = []) {
  const samples = await decode(file);
  return { durationSeconds: Number((samples.length / 2 / sampleRate).toFixed(4)), ...await loudness(file), bandsDb: spectralBalance(samples),
    stereo: stereo(samples), silence: silence(samples), clicks: clicks(samples, seams) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const files = process.argv.slice(2).filter(argument => !argument.startsWith('--'));
  const seams = process.argv.filter(argument => argument.startsWith('--seam=')).map(argument => Number(argument.slice(7)));
  for (const file of files) process.stdout.write(`${JSON.stringify({ file, ...await measure(file, seams) }, null, 2)}\n`);
}
