// Run from the repository root with node art/coachwork/bake.mjs. Export the
// exact batched vertices in runtime order. No scene render or GPU required.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const work = await mkdtemp(join(tmpdir(), 'sora-coach-'));
const file = join(work, 'coupe.json');
try {
  const server = await createServer({ cacheDir: join(work, 'vite'), server: { host: '127.0.0.1', port: 59138, hmr: false, watch: null } });
  try {
    await server.listen();
    const browser = await chromium.launch({ channel: 'chromium', args: ['--disable-gpu'] });
    try {
      const page = await browser.newPage();
      await page.route('**/bake?picture=clean', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
      await page.goto(server.resolvedUrls.local[0] + 'bake?picture=clean');
      const data = await page.evaluate(async () => {
        const { loadDetailedCarFleet } = await import('/src/game/three/asset-car.ts');
        const { Texture } = await import('/node_modules/three/build/three.module.js');
        const [car] = await loadDetailedCarFleet(new Texture());
        const batches = [];
        car.group.traverse(mesh => {
          // Light passes through windows and clear lamp covers. Axles,
          // driver and bolt-ons can move independently of these surfaces.
          const key = mesh.userData.shadowKey;
          if (!key?.startsWith('-1:') || ['Windows', 'LampCovers'].includes(mesh.material.name)) return;
          const { attributes, index } = mesh.geometry;
          batches.push({ key, position: Array.from(attributes.position.array),
            normal: Array.from(attributes.normal.array), index: Array.from(index.array) });
        });
        return JSON.stringify(batches);
      });
      await writeFile(file, data);
    } finally { await browser.close(); }
  } finally { await server.close(); }
  execFileSync('blender', ['--background', '--factory-startup', '--python-exit-code', '1',
    '--python', 'art/coachwork/visibility.py', '--', file], { stdio: 'inherit' });
} finally { await rm(work, { recursive: true, force: true }); }
