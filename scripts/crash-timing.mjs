// Paired timing of a staged crash: the same race drawn with its damage and effects (crash) and without them (plain),
// in the order a b b a, one step and one draw per animation frame. Per frame: main-thread ms, GPU ms and the interval.
//
//   python3 scripts/lib/memory_guard.py --budget-gb 10 --seconds 170 --log mem.jsonl -- \
//     node scripts/crash-timing.mjs --root <source tree> --cases head --runs 8 --out head.json
//
// --root is a source tree. It is built into a temporary folder with the few exports a staged crash needs; the tree is not
// changed. --dist names a build made that way before. Always run it under the memory guard: a build without
// src/game/three/flat-corner.ts grows the GPU process past 20 GB on a Mac.
import http from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from './lib/browser-launch.mjs';

const REPO = dirname(dirname(fileURLToPath(import.meta.url)));
const cfg = { root: '', dist: '', keep: '', size: '1920x1080', cases: 'head,rail', runs: '8', frames: '150', track: '0', picture: 'real', limit: '165', out: '', shots: '', lock: 'yes' };
for (let i = 2; i < process.argv.length; i += 2) {
  const name = process.argv[i].slice(2);
  if (!(name in cfg) || process.argv[i + 1] === undefined) { console.error(`unknown or empty option ${process.argv[i]}`); process.exit(2); }
  cfg[name] = process.argv[i + 1];
}
const LAB = `
import * as labWorld from './game/three/world'; import * as labSetup from './game/drive/setup'; import * as labArcade from './game/drive/arcade'; import * as labTuned from './game/tuned-engine';
(window as any).__lab = { ...labWorld, ...labSetup, ...labArcade, ...labTuned };
`;
let made = '';
async function buildLab(root, outDir) {
  const { build } = await import('vite');
  const main = join(resolve(root), 'src/main.ts');
  await build({
    root: resolve(root), logLevel: 'error', build: { copyPublicDir: false, minify: false, outDir, emptyOutDir: true },
    plugins: [{ name: 'crash-lab', enforce: 'pre', transform: (code, id) => id.split('?')[0] === main ? code + LAB : null }],
  });
}
if (cfg.root) { cfg.dist = cfg.keep ? resolve(cfg.keep) : (made = await mkdtemp(join(tmpdir(), 'crash-lab-'))); await buildLab(cfg.root, cfg.dist); console.log(`built ${cfg.dist}`); }
if (!cfg.dist) { console.error('give --root or --dist'); process.exit(2); }
if (cfg.runs === '0') process.exit(0);

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const server = http.createServer((q, r) => {
  const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname));
  for (const root of [cfg.dist, join(REPO, 'public')]) {
    const f = join(root, p === '/' ? 'index.html' : p);
    try { if (!statSync(f).isFile()) continue; r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'cache-control': 'max-age=3600' }); createReadStream(f).pipe(r); return; } catch { /* the next root */ }
  }
  r.writeHead(404); r.end();
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const [width, height] = cfg.size.split('x').map(Number);
const browser = await launchChromium({ headless: true, args: ['--use-angle=metal', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-webgl-draft-extensions'] });
let lock;
const stop = async code => { lock?.stdin.end(); await browser.close().catch(() => {}); server.close(); if (made) await rm(made, { recursive: true, force: true }); process.exit(code); };
for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, () => stop(1));
setTimeout(() => { console.log('FAILED time limit'); stop(1); }, Number(cfg.limit) * 1000).unref();

const middle = a => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[v.length >> 1] : NaN; };
const at = (a, q) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[Math.min(v.length - 1, Math.floor(q * v.length))] : NaN; };
const f = v => Number.isFinite(v) ? v.toFixed(1) : '-';
try {
  const page = await browser.newPage({ viewport: { width, height } }), errors = [];
  page.on('pageerror', e => errors.push(e.message.slice(0, 300)));
  await page.goto(`http://127.0.0.1:${server.address().port}/?picture=${cfg.picture}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.soraCars && window.render_game_to_text && window.advanceTime && window.__lab, null, { timeout: 120000 });
  await page.evaluate(t => { window.advanceTime(0); window.soraCars.setTrack(t); window.soraCars.startPractice(); }, Number(cfg.track));
  await page.waitForFunction(() => { const s = JSON.parse(window.render_game_to_text()); return s.graphics.status === 'ready' && !s.graphics.preparing && s.mode === 'race'; }, null, { timeout: 160000, polling: 250 });
  await page.evaluate(({ track }) => {
    const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = () => 0;
    const L = window.__lab, canvas = document.querySelector('#race-canvas'), world = () => L.getRaceWorld(canvas);
    const flat = document.createElement('canvas'), ctx = flat.getContext('2d'), next = () => new Promise(raf);
    const gl = world().renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), info = world().renderer.info;
    const plain = s => ({ ...s, cars: s.cars.map(c => ({ ...c, body: undefined, detached: 0, damage: 0 })) });
    let time = 100;
    window.__run = async (cars, full, frames, still, shotAt) => {
      const race = L.arcadeDriveRace(track, cars.map(() => L.STOCK_TUNE));
      cars.forEach((c, i) => Object.assign(race.cars[i], { s: c.s, d: c.d ?? 0, u: c.u, psi: c.psi ?? 0 }));
      const options = { playerSlot: 0, names: cars.map((_, i) => 'C' + i), controls: 0, hud: false, skins: cars.map((_, i) => i), broken: [], builds: cars.map(() => undefined) };
      const draw = events => {
        const s = L.driveArcadeState(track, race), c = world().renderArcade(full ? s : plain(s), { ...options, events }, time);
        if (flat.width !== c.width) { flat.width = c.width; flat.height = c.height; }
        ctx.drawImage(c, 0, 0);
      };
      time += 100; for (let i = 0; i < still; i++) { time += 1 / 60; draw([]); await next(); }
      const out = [], open = [], shots = []; let last = await next(), contact = -1;
      for (let i = 0; i < frames; i++) {
        time += 1 / 60; const t0 = performance.now(); race.step(cars.map(() => 0));
        if (contact < 0 && race.events.some(e => e.kind === 'car' || e.kind === 'wall')) contact = i;
        const q = ext && gl.createQuery(); if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        draw(full ? race.events : []); if (q) gl.endQuery(ext.TIME_ELAPSED_EXT);
        const row = { cpu: performance.now() - t0, gpu: null, gap: 0, calls: info.render.calls }; out.push(row); if (q) open.push([q, row]);
        if (shotAt?.includes(i)) shots.push([i, flat.toDataURL('image/png')]);
        const now = await next(); row.gap = now - last; last = now;
      }
      for (let k = 0; k < 200 && open.length; k++) {
        for (let j = open.length - 1; j >= 0; j--) if (gl.getQueryParameter(open[j][0], gl.QUERY_RESULT_AVAILABLE)) {
          if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) open[j][1].gpu = gl.getQueryParameter(open[j][0], gl.QUERY_RESULT) / 1e6;
          gl.deleteQuery(open[j][0]); open.splice(j, 1);
        }
        await next();
      }
      const cars2 = race.cars.slice(0, 2).map(c => ({ s: c.s, d: c.d, u: c.u, damage: c.damage, detached: c.detached }));
      return { full, contact, rows: out, programs: info.programs.length, cars: cars2, shots };
    };
  }, { track: Number(cfg.track) });
  const pack = [330, 338, 346, 354, 362, 370].map((s, i) => ({ s, d: i % 2 ? 2 : -2, u: 15 }));
  const CASES = { head: [{ s: 300, d: -0.5, u: 15 }, { s: 311, d: 0.3, u: 15, psi: Math.PI }, ...pack], rail: [{ s: 300, d: -1.5, u: 24, psi: 0.6 }, { s: 322, d: 0, u: 15 }, ...pack] };
  const all = { size: cfg.size, track: Number(cfg.track), cases: {} }, n = Number(cfg.frames);
  // Every shader and model is warm before the first timed run.
  for (const name of cfg.cases.split(',')) for (const full of [true, false, true]) await page.evaluate(a => window.__run(...a), [CASES[name], full, 40, 5]);
  if (cfg.lock === 'yes') {
    const asked = Date.now(); lock = spawn('sh', [join(REPO, 'scripts/lib/capture-lock.sh'), 'sh', '-c', 'echo locked; cat >/dev/null'], { stdio: ['pipe', 'pipe', 'inherit'] });
    await new Promise(r => lock.stdout.once('data', r)); console.log(`lock after ${((Date.now() - asked) / 1000).toFixed(0)} s`);
  }
  for (const name of cfg.cases.split(',')) {
    const runs = [];
    for (let k = 0; k < Number(cfg.runs); k++) runs.push(await page.evaluate(a => window.__run(...a), [CASES[name], k % 4 === 0 || k % 4 === 3, n, 6]));
    all.cases[name] = runs;
    const A = runs.filter(r => r.full), B = runs.filter(r => !r.full), c = A[0].contact;
    console.log(`\n${name}: contact at frame ${c}; programs ${runs[0].programs} > ${runs.at(-1).programs}; ${A.length} crash and ${B.length} plain runs`);
    for (const [label, from, to] of [['before', 0, c], ['contact', c, c + 1], ['next 3', c + 1, c + 4], ['next 30', c + 4, c + 34], ['next 60', c + 34, c + 94], ['after', c + 94, n]]) {
      const pick = (R, k) => R.flatMap(r => r.rows.slice(Math.max(0, from), Math.min(n, to)).map(x => x[k]));
      if (!pick(A, 'cpu').length) continue;
      const pair = (k, q) => `${f(q(pick(A, k)))} / ${f(q(pick(B, k)))}`, p99 = a => at(a, 0.99), late = R => { const g = pick(R, 'gap'); return `${(100 * g.filter(v => v > 25).length / g.length).toFixed(0)}%`; };
      console.log(`  ${label.padEnd(8)} crash / plain: main ms ${pair('cpu', middle)}, 99th ${pair('cpu', p99)} | GPU ms ${pair('gpu', middle)}, 99th ${pair('gpu', p99)} | interval ms ${pair('gap', middle)}, longest ${pair('gap', a => at(a, 1))} | late ${late(A)} / ${late(B)}`);
    }
  }
  lock?.stdin.end(); lock = undefined;
  if (cfg.shots) for (const name of cfg.cases.split(',')) for (const full of [true, false]) {
    const c = all.cases[name][0].contact, r = await page.evaluate(a => window.__run(...a), [CASES[name], full, n, 6, [c - 2, c, c + 6, c + 30, c + 90].filter(i => i >= 0 && i < n)]);
    for (const [i, url] of r.shots) await writeFile(join(cfg.shots, `${name}-${full ? 'crash' : 'plain'}-${String(i - c).padStart(3, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
  if (cfg.out) await writeFile(cfg.out, JSON.stringify(all));
  if (errors.length) { console.log('PAGE ERRORS', [...new Set(errors)].slice(0, 5)); await stop(1); }
} catch (e) { console.log('FAILED', String(e).slice(0, 600)); await stop(1); }
await stop(0);
