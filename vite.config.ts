import { defineConfig, type Plugin, type ResolvedConfig } from 'vite';
import { selectStockRelease } from './src/chain/stock-profile.ts';
import { createReadStream, existsSync } from 'node:fs';
import { build as bundle } from 'esbuild';
import { spawn } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { cloneTree } from './scripts/lib/release-files.mjs';
import type { IncomingMessage, ServerResponse } from 'node:http';

// This is an explicitly compressed asset decoded by ArchitectureAmbient, not an
// HTTP-encoded representation. Vite's .gz inference would otherwise decode it twice.
const storedGzip = (directory: string) => async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
  const path = '/assets/drive-optimized/v1/models/architecture-ambient/geometry.bin.gz';
  if (request.url?.split('?')[0] !== path || !['GET', 'HEAD'].includes(request.method ?? '')) { next(); return; }
  const file = resolve(directory, path.slice(1));
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) { next(); return; }
  response.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': info.size, 'Cache-Control': 'no-cache' });
  if (request.method === 'HEAD') response.end();
  else createReadStream(file).on('error', error => response.destroy(error)).pipe(response);
};

// Vite copies public/ into every build byte by byte: 3.3 GB, and most of the build's time.
// This makes the same copy with filesystem clones, at the same point: after the output
// folder is emptied and before the bundle is written.
const clonePublic = (): Plugin => {
  let config: ResolvedConfig;
  return {
    name: 'clone-public-files', apply: 'build',
    config: () => ({ build: { copyPublicDir: false } }),
    configResolved(resolved) { config = resolved; },
    async generateBundle() {
      if (config.build.write && config.publicDir && existsSync(config.publicDir)) await cloneTree(config.publicDir, resolve(config.root, config.build.outDir));
    },
  };
};

// npm run build checks types while the bundle is made. A type error stops the build before
// the output folder is touched, as it did when the two ran one after the other.
const checkTypes = (): Plugin => {
  let check: { kill(): void; passed: Promise<boolean> };
  return {
    name: 'check-types', apply: (_, { command }) => command === 'build' && process.env.SORA_CARS_CHECK_TYPES === '1',
    buildStart() {
      const child = spawn(process.execPath, [resolve(import.meta.dirname, 'node_modules/typescript/bin/tsc'), '--noEmit'], { cwd: import.meta.dirname, stdio: 'inherit' });
      check = { kill: () => child.kill(), passed: new Promise((done, reject) => { child.once('error', reject); child.once('close', code => done(code === 0)); }) };
      check.passed.catch(() => {});
    },
    async buildEnd(error) {
      if (error) { check?.kill(); return; }
      if (!await check.passed) throw new Error('Type checking failed. The previous build output is unchanged.');
    },
  };
};

// SCP1 depends on the current Iroha SDK in the sibling checkout. Keep it
// isolated from the portable game's package and Vite's file server. Only the
// browser entry graph enters this virtual module. Never serve the sibling tree.
const stockModule = 'virtual:sora-cars-stock-entry';
export default defineConfig({
  base: './',
  plugins: [checkTypes(), clonePublic(), {
    name: 'native-stock-entry',
    configResolved(config) {
      if (config.command !== 'build') return;
      const release = selectStockRelease(config.env);
      if (release.profile === 'minamoto' && !existsSync(resolve(import.meta.dirname, '../iroha/javascript/iroha_js/dist/connect.browser.js'))) {
        throw new Error('A Minamoto release requires the matching native Stock browser SDK.');
      }
    },
    resolveId(id) { if (id === stockModule) return '\0' + id; },
    async load(id) {
      if (id !== '\0' + stockModule) return;
      const entry = resolve(import.meta.dirname, 'scripts/lib/stock-browser.mjs');
      this.addWatchFile(entry);
      for (const module of ['stock-connect', 'stock-fees', 'stock-voting']) {
        this.addWatchFile(resolve(import.meta.dirname, 'scripts/lib/' + module + '.mjs'));
      }
      if (!existsSync(resolve(import.meta.dirname, '../iroha/javascript/iroha_js/dist/connect.browser.js'))) {
        return 'export const available = false; export const pairStockAccount = null, prepareEntry = null, freshSessionId = null, entryError = null, entryHints = null, readPlaying = null, readRecovery = null, checkpointFor = null, certificate = null;';
      }
      const result = await bundle({ entryPoints: [entry], bundle: true, write: false, platform: 'browser',
        format: 'esm', target: 'es2022', metafile: true, minify: true });
      if (Object.keys(result.metafile.inputs).some(path => /(?:^|\/)native\.js$|vendor\/iroha/u.test(path))) {
        throw new Error('Unexpected native runtime or portable Iroha package in the SCP1 browser graph');
      }
      return result.outputFiles[0].text;
    },
  }, {
    name: 'stored-gzip-asset-bytes',
    configureServer(server) { server.middlewares.use(storedGzip(server.config.publicDir)); },
    configurePreviewServer(server) { server.middlewares.use(storedGzip(resolve(server.config.root, server.config.build.outDir))); },
  }],
  optimizeDeps: { entries: ['index.html', 'tests/*-harness.html'] },
  server: {
    host: '127.0.0.1', port: 5173, strictPort: true,
    // Retained native snapshots can contain entire sibling checkouts and targets.
    watch: { ignored: ['**/output/**', '**/artifacts/**'] },
  },
  build: { target: 'es2022', sourcemap: true },
});
