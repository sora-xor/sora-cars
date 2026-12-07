// How promptly and evenly steering key presses reach the car and the picture, at controlled frame rates.
//
// The real game runs in Chromium on the GPU path. An injected rAF wrapper busy-waits after each frame so the main
// thread is blocked for the whole frame period, as on a loaded machine (10-30 fps, optional jitter and hitches); key
// events are sent through CDP Input.dispatchKeyEvent at scheduled times without waiting for the page, so they arrive
// between frames like real ones. A simple closed-loop driver holds the car near the road's centre at 65-95 km/h with
// steering taps of 20-250 ms. The game's input probe (src/game/input-probe.ts) logs every frame, tick and drawn pose.
//
// Per steering press it reports: the delay from the key's event time to the frame that simulates the first tick
// carrying the steering bit; the delay to the first drawn frame whose player pose includes any of that tick's motion
// (and the whole tick); how long the steering was held in the simulation against how long the key was held; and taps
// that never reached a tick. Several builds are compared in interleaved sessions (A B, B A, ...) at each frame rate.
// handledDelay is how long the browser took to hand the key event to the page (busy main thread, CDP delivery): it
// is the same for any build, so the game's own part of a delay is that delay less handledDelay. releaseDelay is the
// same for the key's release: a release handed over late lengthens the press in any build.
//
//   INPUT_LATENCY_BUILDS=before=http://127.0.0.1:5311,after=http://127.0.0.1:5312 \
//   INPUT_LATENCY_FPS=60,30,20,15,10 INPUT_LATENCY_MODE=arcade INPUT_LATENCY_PRESSES=40 node scripts/measure-input-latency.mjs
//
// INPUT_LATENCY_JITTER (0-0.5) varies each frame's period; INPUT_LATENCY_HITCH=<frames>:<ms> adds a hitch of <ms> on
// average every <frames> frames. Frame rate 60 means no added load (whatever the machine gives).
import { launchChromium } from './lib/browser-launch.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';

const builds = (process.env.INPUT_LATENCY_BUILDS ?? 'current=http://127.0.0.1:5173').split(',').map(entry => {
  const at = entry.indexOf('='); return { label: entry.slice(0, at), url: entry.slice(at + 1) };
});
const rates = (process.env.INPUT_LATENCY_FPS ?? '60,30,20,15,10').split(',').map(Number);
const modes = (process.env.INPUT_LATENCY_MODE ?? 'arcade').split(',');
const presses = Number(process.env.INPUT_LATENCY_PRESSES ?? 40);
const rounds = Number(process.env.INPUT_LATENCY_ROUNDS ?? 1);
const jitter = Number(process.env.INPUT_LATENCY_JITTER ?? 0);
const busy = Number(process.env.INPUT_LATENCY_BUSY ?? 0.7);
const [hitchEvery, hitchMs] = (process.env.INPUT_LATENCY_HITCH ?? '0:0').split(':').map(Number);
const out = process.env.INPUT_LATENCY_OUT ?? 'output/input-latency';
const DURATIONS = [20, 40, 60, 80, 100, 150, 250];
const KEYS = { ArrowLeft: { bit: 4, code: 37 }, ArrowRight: { bit: 8, code: 39 }, ArrowUp: { bit: 1, code: 38 } };
await mkdir(out, { recursive: true });

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(at) {
  const wait = at - performance.now() - 3;
  if (wait > 0) await sleep(wait);
  while (performance.now() < at) { /* the last few ms precisely */ }
}
function random(seed) { let s = seed % 2147483646 + 1; return () => (s = s * 48271 % 2147483647) / 2147483647; }

async function session(browser, build, fps, mode, seed) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(url => !['127.0.0.1', 'localhost'].includes(url.hostname) && /^https?:$/.test(url.protocol), route => route.abort());
  await page.routeWebSocket(/.*/, socket => socket.close());
  await page.addInitScript(({ seed }) => {
    window.__soraInputProbe = [];
    window.__inputKeys = [];
    const frames = window.__inputLatencyFrames = { period: 0, busy: 0.7, jitter: 0, hitchEvery: 0, hitchMs: 0 };
    let s = seed % 2147483646 + 1, due = 0;
    const rnd = () => (s = s * 48271 % 2147483647) / 2147483647;
    const schedule = window.requestAnimationFrame.bind(window);
    // A loaded machine: each frame keeps the main thread busy for `busy` of its period (all of a hitch), and the game's
    // next frame waits for the first vsync at or after the period; between, the page is idle and handles input.
    window.requestAnimationFrame = callback => {
      const run = time => {
        const start = performance.now();
        if (frames.period > 0 && start < due - 8) { schedule(run); return; }
        callback(time);
        if (frames.period > 0) {
          const hitch = frames.hitchEvery > 0 && rnd() < 1 / frames.hitchEvery;
          const length = hitch ? frames.hitchMs : frames.period * (1 + (rnd() * 2 - 1) * frames.jitter);
          due = start + length;
          const end = start + length * (hitch ? 1 : frames.busy);
          while (performance.now() < end) { /* busy */ }
        }
      };
      return schedule(run);
    };
    for (const type of ['keydown', 'keyup']) window.addEventListener(type, event => {
      if (!event.repeat) window.__inputKeys.push({ type, code: event.code, t: event.timeStamp, handled: performance.now() });
    }, true);
    // Headless focus changes must not pause the race.
    window.addEventListener('blur', event => event.stopImmediatePropagation(), true);
    document.addEventListener('visibilitychange', event => event.stopImmediatePropagation(), true);
  }, { seed });
  const cdp = await context.newCDPSession(page);
  const sends = [];
  // The event carries its physical time (as a keyboard's would); CDP delivers each key event after the page has handled
  // the one before, so without it a busy page would see later timestamps.
  const key = (type, name) => sends.push(cdp.send('Input.dispatchKeyEvent', {
    timestamp: (performance.timeOrigin + performance.now()) / 1000, type: type === 'down' ? 'rawKeyDown' : 'keyUp', key: name, code: name,
    windowsVirtualKeyCode: KEYS[name].code, nativeVirtualKeyCode: KEYS[name].code }).catch(error => errors.push(String(error))));
  await page.goto(build.url);
  await page.waitForFunction(() => window.soraCars && document.fonts.status === 'loaded', null, { timeout: 180000 });
  const read = () => page.evaluate(() => JSON.parse(window.render_game_to_text()));
  if (mode === 'arcade') await page.evaluate(() => window.soraCars.startPractice());
  else await page.evaluate(() => window.soraCars.startStreet());
  await page.waitForFunction(() => {
    const s = JSON.parse(window.render_game_to_text());
    return s.graphics.status === 'ready' && !s.graphics.preparing && (s.mode !== 'street' || s.street.phase === 'ready');
  }, null, { timeout: 240000, polling: 250 });
  if (mode === 'street') await page.locator('[data-action="street-start"]').click();
  await page.waitForFunction(() => { const s = JSON.parse(window.render_game_to_text()); return s.countdown === 0 && s.tick > 0; }, null, { timeout: 60000, polling: 50 });
  await page.evaluate(config => Object.assign(window.__inputLatencyFrames, config),
    { period: fps >= 60 ? 0 : 1000 / fps, busy, jitter, hitchEvery, hitchMs });
  // The driver: the latest simulated pose, polled in the background.
  let pose = null, polling = true, throttle = false;
  const poller = (async () => {
    while (polling) {
      pose = await page.evaluate(() => { const p = window.__soraInputProbe; for (let i = p.length - 1; i >= 0; i--) if (p[i].k === 't') return p[i]; return null; }).catch(() => pose);
      const speed = pose ? pose.v * 30 / 1000 : 0;
      if (!throttle && speed < 18) { throttle = true; key('down', 'ArrowUp'); }
      else if (throttle && speed > 26) { throttle = false; key('up', 'ArrowUp'); }
      await sleep(40);
    }
  })();
  const rnd = random(seed * 7 + fps);
  const started = performance.now();
  let at = started + 2500;
  for (let i = 0; i < presses; i++) {
    const duration = DURATIONS[Math.floor(rnd() * DURATIONS.length)], gap = 280 + rnd() * 380;
    await until(at);
    const speed = pose ? pose.v * 30 / 1000 : 0;
    const aim = pose ? pose.x / 1000 + pose.psi * Math.max(5, speed) * 0.6 : 0;
    const name = aim > 0 ? 'ArrowLeft' : 'ArrowRight';
    key('down', name);
    await until(at + duration);
    key('up', name);
    at += duration + gap;
  }
  await sleep(600);
  polling = false; await poller;
  if (throttle) key('up', 'ArrowUp');
  await Promise.all(sends);
  const log = await page.evaluate(() => ({ probe: window.__soraInputProbe, keys: window.__inputKeys, state: JSON.parse(window.render_game_to_text()) }));
  await context.close();
  return { log, errors, wallSeconds: (performance.now() - started) / 1000 };
}

/** Per-press timings from one session's probe and key logs. */
export function analyse(log) {
  const frames = [], ticks = [], draws = [];
  let frame = null;
  for (const record of log.probe) {
    if (record.k === 'f') frames.push(frame = { at: record.at, now: record.now });
    else if (record.k === 't' && frame) ticks.push({ ...record, frame });
    else if (record.k === 'd' && frame) draws.push({ ...record, frame });
  }
  // Ticks of the one race in this session (a restart would start the count again).
  const byTick = new Map(); for (const tick of ticks) byTick.set(tick.tick, tick);
  const lastTickAt = (now) => { let last = null; for (const tick of ticks) { if (tick.frame.now > now) break; last = tick; } return last; };
  const represented = draw => {
    const latest = lastTickAt(draw.frame.now); if (!latest) return null;
    for (let k = latest.tick; k > 0; k--) {
      const a = byTick.get(k - 1), b = byTick.get(k);
      if (!a || !b) return null;
      if (draw.p >= a.p && draw.p <= b.p) return b.p > a.p ? k - 1 + (draw.p - a.p) / (b.p - a.p) : k;
      if (latest.tick - k > 12) return null;
    }
    return null;
  };
  const steering = log.keys.filter(key => key.code === 'ArrowLeft' || key.code === 'ArrowRight');
  const rows = [];
  for (let i = 0; i < steering.length; i++) {
    const down = steering[i]; if (down.type !== 'keydown') continue;
    const up = steering.slice(i + 1).find(key => key.type === 'keyup' && key.code === down.code);
    const next = steering.slice(i + 1).find(key => key.type === 'keydown');
    if (!up) continue;
    const bit = down.code === 'ArrowLeft' ? 4 : 8;
    const window = ticks.filter(tick => tick.frame.now >= down.handled && (!next || tick.frame.now <= next.handled));
    const first = window.find(tick => tick.bits & bit);
    const held = up.t - down.t;
    if (!first) { rows.push({ code: down.code, held, lost: true, handledDelay: down.handled - down.t, releaseDelay: up.handled - up.t }); continue; }
    let run = 0; for (let k = first.tick; byTick.get(k) && byTick.get(k).bits & bit; k++) run++;
    const after = draws.filter(draw => draw.frame.now >= first.frame.now);
    let pictureAny = null, pictureTick = null;
    for (const draw of after) {
      const rep = represented(draw); if (rep === null) continue;
      if (pictureAny === null && rep > first.tick - 1 + 1e-6) pictureAny = draw.frame.now - down.t;
      if (pictureTick === null && rep >= first.tick - 1e-6) { pictureTick = draw.frame.now - down.t; break; }
    }
    rows.push({ code: down.code, held, lost: false, tick: first.tick, ticks: run, simulatedMs: run * 1000 / 30, errorMs: run * 1000 / 30 - held,
      tickDelay: first.frame.now - down.t, pictureAny, pictureTick, handledDelay: down.handled - down.t, releaseDelay: up.handled - up.t });
  }
  // Frame pacing while the presses ran (from the first steering press).
  const from = steering.length ? steering[0].t - 500 : -Infinity;
  const timed = frames.filter(frame => frame.now >= from);
  const intervals = []; for (let i = 1; i < timed.length; i++) intervals.push(timed[i].now - timed[i - 1].now);
  const drawFrames = [...new Set(draws.filter(draw => draw.frame.now >= from).map(draw => draw.frame))];
  const drawIntervals = []; for (let i = 1; i < drawFrames.length; i++) drawIntervals.push(drawFrames[i].now - drawFrames[i - 1].now);
  return { rows, frames: { count: timed.length, intervals: stats(intervals), draws: drawFrames.length, drawIntervals: stats(drawIntervals) } };
}

function stats(values) {
  const list = values.filter(value => value !== null && Number.isFinite(value)).sort((a, b) => a - b);
  if (!list.length) return null;
  const q = p => list[Math.min(list.length - 1, Math.floor((list.length - 1) * p))];
  return { n: list.length, mean: list.reduce((a, b) => a + b, 0) / list.length, p5: q(0.05), p50: q(0.5), p95: q(0.95), max: list.at(-1) };
}
export function summarise(rows) {
  const kept = rows.filter(row => !row.lost);
  return { presses: rows.length, lost: rows.length - kept.length, lostShort: rows.filter(row => row.lost && row.held < 45).length,
    short: rows.filter(row => row.held < 45).length,
    tickDelay: stats(kept.map(row => row.tickDelay)), pictureAny: stats(kept.map(row => row.pictureAny)),
    pictureTick: stats(kept.map(row => row.pictureTick)), errorMs: stats(kept.map(row => row.errorMs)),
    absErrorMs: stats(kept.map(row => Math.abs(row.errorMs))) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const browser = await launchChromium({ headless: true, channel: 'chromium', args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] });
  const report = { started: new Date().toISOString(), builds, rates, modes, presses, rounds, busy, jitter, hitch: { every: hitchEvery, ms: hitchMs }, sessions: [] };
  try {
    for (let round = 0; round < rounds; round++) for (const mode of modes) for (const fps of rates) {
      const order = (round + rates.indexOf(fps)) % 2 ? [...builds].reverse() : builds;
      for (const build of order) {
        const seed = 1000 * round + fps;
        let result;
        try { result = await session(browser, build, fps, mode, seed); }
        catch (error) { console.log(JSON.stringify({ build: build.label, mode, fps, round, failed: String(error).slice(0, 300) })); continue; }
        const analysis = analyse(result.log);
        const summary = summarise(analysis.rows);
        report.sessions.push({ build: build.label, mode, fps, round, seed, errors: result.errors, frames: analysis.frames, summary, rows: analysis.rows, ...(process.env.INPUT_LATENCY_RAW ? { raw: result.log } : {}),
          endState: { tick: result.log.state.tick, mode: result.log.state.mode } });
        console.log(JSON.stringify({ build: build.label, mode, fps, round, frameMs: analysis.frames.intervals?.p50, drawMs: analysis.frames.drawIntervals?.p50,
          lost: `${summary.lost}/${summary.presses}`, tick: summary.tickDelay && Math.round(summary.tickDelay.mean), pictureAny: summary.pictureAny && Math.round(summary.pictureAny.mean),
          pictureTick: summary.pictureTick && Math.round(summary.pictureTick.mean), absErr: summary.absErrorMs && Math.round(summary.absErrorMs.mean), errors: result.errors.length }));
        await writeFile(`${out}/report.json`, JSON.stringify(report, null, 1));
      }
    }
  } finally { await browser.close(); }
}
