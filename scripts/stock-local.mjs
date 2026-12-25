// Optional loopback-only browser handoff to the same native requester as stock:settle.
// A page can provide public arguments only. The native reader owns every deployment pin.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, loadEnv } from 'vite';
import QRCode from 'qrcode';
import { runStock } from './stock-settle.mjs';
import { selectStockRelease } from '../src/chain/stock-profile.ts';
import { TAIRA_BLS_STOCK_NETWORK_ID } from '../src/chain/taira.ts';

const route = '/__stock/request';
const hash = /^[0-9a-f]{63}[13579bdf]$/u;

export function stockLocalPlugin({ port = 3000, run = runStock, network = TAIRA_BLS_STOCK_NETWORK_ID } = {}) {
  const host = '127.0.0.1:' + port;
  let busy = false;
  return {
    name: 'local-stock-requester',
    apply: 'serve',
    config: () => ({ define: { 'import.meta.env.STOCK_LOCAL_REQUESTER': 'true' } }),
    configureServer(server) {
      if (server.config.server.host !== '127.0.0.1' || server.config.server.port !== port ||
          !server.config.server.strictPort) throw new Error('The requester requires a fixed loopback address.');
      server.middlewares.use(async (req, res, next) => {
        if (req.url !== route) return next();
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
        if (req.method !== 'POST' || req.headers.host !== host || req.headers.origin !== 'http://' + host ||
            req.headers['sec-fetch-site'] !== 'same-origin' || req.headers['content-type'] !== 'application/json' ||
            req.headers['x-sora-stock'] !== '1' || req.socket.remoteAddress !== '127.0.0.1') {
          res.writeHead(403).end();
          return;
        }
        if (!/^[1-9]\d{0,3}$/u.test(req.headers['content-length'] ?? '') || Number(req.headers['content-length']) > 1024) {
          res.writeHead(413).end();
          return;
        }
        let args;
        try {
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          if (!req.complete || res.destroyed) return;
          args = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
          if (!Array.isArray(args) || args[1] !== network || !args.every(item => typeof item === 'string') ||
              !['settle', 'claim', 'receipt', 'verify'].includes(args[0]) || args.length !== (args[0] === 'claim' ? 5 : 4)) {
            throw new Error('Invalid handoff');
          }
        } catch {
          res.writeHead(400).end();
          return;
        }
        if (busy) { res.writeHead(409).end(); return; }
        busy = true;
        const controller = new AbortController();
        const { signal } = controller;
        res.once('close', () => controller.abort());
        res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
        const send = data => {
          signal.throwIfAborted();
          res.write(JSON.stringify(data) + '\n');
        };
        try {
          send({ stage: 'checking' });
          let expectedHash = ['receipt', 'verify'].includes(args[0]) ? args[3] : undefined;
          const receipt = await run(args, {
            signal,
            async pair(uri) {
              const png = await QRCode.toDataURL(uri, { errorCorrectionLevel: 'L', scale: 6, margin: 4 });
              send({ stage: 'pair', png });
              return () => { if (!signal.aborted) send({ stage: 'close' }); };
            },
            report(row) {
              if (row.status === 'signed' && hash.test(row.hash)) {
                if (expectedHash !== undefined) throw new Error('Unexpected second signature.');
                expectedHash = row.hash;
                // Preserve the public recovery handle even on tab loss. Never log a QR or an SDK error.
                console.log('Stock signed transaction', row.hash);
                send({ stage: 'signed', hash: row.hash });
              } else if (row.operation === 'settle' || row.operation === 'claim') {
                send({ stage: 'review', height: row.height, stake: row.stake, amount: row.remaining,
                  winners: row.winner_slots, pool: row.liability });
              }
            },
          });
          if (receipt.status !== 'execution verified' || receipt.network !== network || receipt.sessionId !== args[2] ||
              !hash.test(receipt.hash) || receipt.hash !== expectedHash) throw new Error();
          const unpaid = receipt.outstandingAtExecution;
          send({ stage: 'verified', height: receipt.height, hash: receipt.hash, award: receipt.award,
            unpaid: Array.isArray(unpaid) ? unpaid.map(({ slot, remaining }) => ({ slot, remaining })) : null });
        } catch {
          if (!signal.aborted) send({ stage: 'stopped' });
        } finally {
          busy = false;
          res.end();
        }
      });
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const release = selectStockRelease(loadEnv('development', process.cwd()));
  if (release.profile !== 'taira' || release.pins.network !== TAIRA_BLS_STOCK_NETWORK_ID) {
    throw new Error('This local requester only serves the pinned original Taira testnet.');
  }
  const app = await createServer({
    server: { host: '127.0.0.1', port: 3000, strictPort: true, cors: false,
      headers: { 'Content-Security-Policy': "frame-ancestors 'none'", 'Referrer-Policy': 'no-referrer' } },
    plugins: [stockLocalPlugin()],
  });
  await app.listen();
  app.printUrls();
}
