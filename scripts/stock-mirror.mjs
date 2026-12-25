// Static transport for explicitly published public Stock proofs. This process
// has no signer, RPC client, archive reader, policy or consensus authority.
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { closeSync, constants, createReadStream, fstatSync, fsyncSync, linkSync, lstatSync,
  openSync, readSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, join, resolve } from 'node:path';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';

const usage = `node scripts/stock-mirror.mjs NETWORK_HEX ABSOLUTE_PUBLIC_DIRECTORY PORT
node scripts/stock-mirror.mjs recover NETWORK_HEX ABSOLUTE_PUBLIC_DIRECTORY PUBLICATION STAGE`;
const host = '127.0.0.1';
const frameLimit = 64 * 1024 * 1024;
const hash = /^[0-9a-f]{63}[13579bdf]$/u;
const decimal = /^[1-9][0-9]{0,19}$/u;
const history = /^history\/([1-9][0-9]{0,19})\.norito\?through=([1-9][0-9]{0,19})$/u;
const observation = /^([0-9a-f]{63}[13579bdf])(?:\/transactions\/([0-9a-f]{63}[13579bdf])(\/review)?)?\.norito$/u;
const archiveType = 'application/x-norito';
const observationType = 'application/vnd.iroha.stock-observation.v1+norito';
const validHeight = (value, minimum) => typeof value === 'string' && decimal.test(value)
  && BigInt(value) >= minimum && BigInt(value) < (1n << 64n);
const validHash = value => typeof value === 'string' && hash.test(value);

function requireValid(condition) {
  if (!condition) throw new Error('Invalid public Stock proof or mirror configuration.');
}

// All public files are direct children. No remote text is decoded into a
// path. Require a canonical, operator-controlled directory for one network.
function publicDirectory({ directory, networkHex }) {
  requireValid(validHash(networkHex) && basename(directory) === networkHex && realpathSync(directory) === directory);
  const root = lstatSync(directory);
  requireValid(root.isDirectory() && !(root.mode & 0o022) && constants.O_NOFOLLOW && constants.O_NONBLOCK);
  return name => {
    const current = lstatSync(directory);
    requireValid(current.isDirectory() && current.dev === root.dev && current.ino === root.ino
      && !(current.mode & 0o022) && realpathSync(directory) === directory);
    return join(directory, name);
  };
}

const sessionFile = id => 'current-' + id + '.stock';
const receiptFile = (id, tx) => 'receipt-' + id + '-' + tx + '.stock';
const reviewFile = (id, tx) => 'review-' + id + '-' + tx + '.stock';
const pageFile = (first, batch) => (batch ? 'batch-' : 'history-') + first + '.stock';

function syncDirectory(directory) {
  const fd = openSync(directory, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try { fsyncSync(fd); } finally { closeSync(fd); }
}

// The publisher is single-writer. A retry of the same signed observation
// is harmless. A stale export or a different observation at the same
// height must leave the last published file untouched.
function alreadyCurrent(output, height, bytes) {
  const prior = openFrame(output, 2n, BigInt(height));
  if (!prior) return false;
  try {
    if (prior.height !== BigInt(height)) return false;
    requireValid(prior.length === bytes.length);
    const buffer = Buffer.allocUnsafe(Math.min(bytes.length, 64 * 1024));
    for (let offset = 0; offset < bytes.length;) {
      const count = readSync(prior.fd, buffer, 0, Math.min(buffer.length, bytes.length - offset), 8 + offset);
      requireValid(count > 0 && buffer.subarray(0, count).equals(bytes.subarray(offset, offset + count)));
      offset += count;
    }
    return true;
  } finally { closeSync(prior.fd); }
}

// Local publishing helper only. One big-endian u64 and one Norito frame
// share an inode, so even a concurrent replacement cannot mix versions.
export function stockPublisher(options) {
  const path = publicDirectory(options);
  function publish(name, height, bytes, replace = false) {
    requireValid(bytes instanceof Uint8Array && bytes.length > 0 && bytes.length <= frameLimit);
    const header = Buffer.alloc(8);
    header.writeBigUInt64BE(BigInt(height));
    const output = path(name);
    if (replace && alreadyCurrent(output, height, bytes)) {
      syncDirectory(path('.'));
      return;
    }
    const temporary = path('.stage-' + randomBytes(24).toString('hex'));
    const fd = openSync(temporary, 'wx', 0o600);
    let renamed = false;
    try {
      try {
        writeFileSync(fd, header);
        writeFileSync(fd, bytes);
        fsyncSync(fd);
      } finally { closeSync(fd); }
      if (replace) {
        renameSync(temporary, output);
        renamed = true;
      } else {
        // Atomic create-if-absent. The reader refuses files with extra links.
        linkSync(temporary, output);
      }
    } finally { if (!renamed) unlinkSync(temporary); }
    syncDirectory(path('.'));
  }
  return {
    history({ first, last = first, pageBytes }) {
      requireValid(validHeight(first, 1n) && validHeight(last, BigInt(first)) && BigInt(last) - BigInt(first) < 256n);
      publish(pageFile(first, first !== last), last, pageBytes);
    },
    current({ sessionHex, height, observationBytes }) {
      requireValid(validHash(sessionHex) && validHeight(height, 2n));
      publish(sessionFile(sessionHex), height, observationBytes, true);
    },
    receipt({ sessionHex, transactionHashHex, height, observationBytes }) {
      requireValid(validHash(sessionHex) && validHash(transactionHashHex) && validHeight(height, 2n));
      publish(receiptFile(sessionHex, transactionHashHex), height, observationBytes);
    },
    review({ sessionHex, transactionHashHex, height, observationBytes }) {
      requireValid(validHash(sessionHex) && validHash(transactionHashHex) && validHeight(height, 2n));
      publish(reviewFile(sessionHex, transactionHashHex), height, observationBytes);
    },
  };
}

function openFrame(path, minimum, maximum, links = 1) {
  for (let attempt = 0; ; attempt++) {
    const file = lstatSync(path, { throwIfNoEntry: false });
    if (!file) return null;
    requireValid(file.isFile() && file.nlink === links);
    const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    let retained = false;
    try {
      const info = fstatSync(fd);
      // A current observation may have been replaced between open and stat.
      // Reopen once, still requiring exactly one link for any served file.
      if (!attempt && links === 1 && info.nlink === 0) continue;
      requireValid(info.isFile() && info.nlink === links && info.size > 8 && info.size <= frameLimit + 8);
      const header = Buffer.alloc(8);
      requireValid(readSync(fd, header, 0, 8, 0) === 8);
      const height = header.readBigUInt64BE();
      requireValid(height >= minimum && height <= maximum);
      retained = true;
      return { fd, height, length: info.size - 8 };
    } finally { if (!retained) closeSync(fd); }
  }
}

// Local maintenance with the writer stopped. A crash after linkSync can
// leave the completed immutable file and its staging name on the same inode.
export function recoverStockPublication({ directory, networkHex, publication, stage }) {
  const path = publicDirectory({ directory, networkHex });
  requireValid(typeof publication === 'string' && typeof stage === 'string' && /^\.stage-[0-9a-f]{48}$/u.test(stage));
  const page = /^(history|batch)-([1-9][0-9]{0,19})\.stock$/u.exec(publication);
  let minimum = 2n, maximum = (1n << 64n) - 1n;
  if (page) {
    requireValid(validHeight(page[2], 1n));
    const first = BigInt(page[2]);
    minimum = page[1] === 'batch' ? first + 1n : first;
    maximum = page[1] === 'batch' ? first + 255n : first;
  } else {
    requireValid(/^(?:receipt|review)-[0-9a-f]{63}[13579bdf]-[0-9a-f]{63}[13579bdf]\.stock$/u.test(publication));
  }
  const frame = openFrame(path(publication), minimum, maximum, 2);
  requireValid(frame);
  try {
    const temporary = path(stage);
    const staged = lstatSync(temporary, { bigint: true });
    const published = fstatSync(frame.fd, { bigint: true });
    requireValid(staged.isFile() && staged.nlink === 2n && published.nlink === 2n
      && staged.dev === published.dev && staged.ino === published.ino);
    unlinkSync(temporary);
    syncDirectory(path('.'));
  } finally { closeSync(frame.fd); }
}

function getFrame(path, route) {
  const entry = observation.exec(route);
  if (entry) {
    const [, id, tx, review] = entry;
    // Never fall back to the publisher's private observation inventory.
    const file = review ? reviewFile(id, tx) : tx ? receiptFile(id, tx) : sessionFile(id);
    return openFrame(path(file), 2n, (1n << 64n) - 1n);
  }
  const range = history.exec(route);
  if (!range || !validHeight(range[1], 1n) || !validHeight(range[2], 2n)) return null;
  const first = BigInt(range[1]), through = BigInt(range[2]);
  if (first > through) return null;
  if (first < through) {
    const batch = openFrame(path(pageFile(range[1], true)), first + 1n, first + 255n);
    if (batch && batch.height <= through) return batch;
    if (batch) closeSync(batch.fd);
  }
  return openFrame(path(pageFile(range[1], false)), first, first);
}

export async function startStockMirror({ directory, networkHex, port }) {
  const path = publicDirectory({ directory, networkHex });
  requireValid(Number.isInteger(port) && port >= 0 && port <= 65535);
  const prefix = '/v1/stock/' + networkHex + '/';
  const server = createServer({ maxHeaderSize: 8192, headersTimeout: 5000, requestTimeout: 5000,
    connectionsCheckingInterval: 1000 }, (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Connection', 'close');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const headers = req.headers;
    if (req.method !== 'GET') return res.writeHead(405, { Allow: 'GET' }).end();
    if (req.rawHeaders.length > 64 || req.headersDistinct.host?.length !== 1
      || headers.host !== host + ':' + req.socket.localPort || headers['transfer-encoding'] !== undefined
      || (headers['content-length'] ?? '0') !== '0' || headers.authorization !== undefined
      || headers['proxy-authorization'] !== undefined || headers.cookie !== undefined
      || headers.range !== undefined || headers.expect !== undefined) return res.writeHead(400).end();
    if (!req.url.startsWith(prefix)) return res.writeHead(404).end();
    const route = req.url.slice(prefix.length);
    let frame;
    try { frame = getFrame(path, route); } catch { return res.writeHead(503).end(); }
    if (!frame) return res.writeHead(404).end();
    const page = route.startsWith('history/');
    res.setHeader('Content-Type', page ? archiveType : observationType);
    if (!page) res.setHeader('x-iroha-stock-height', String(frame.height));
    res.setHeader('Content-Length', frame.length);
    const stream = createReadStream(null, { fd: frame.fd, start: 8, end: 7 + frame.length, autoClose: true });
    pipeline(stream, res, () => {}); // Disconnects close the file. Never log a path or request.
  });
  server.maxConnections = 16;
  server.maxRequestsPerSocket = 1;
  server.on('connection', socket => {
    const deadline = setTimeout(() => socket.destroy(), 15_000).unref();
    socket.once('close', () => clearTimeout(deadline));
  });
  server.on('clientError', (_, socket) => socket.destroy());
  server.on('checkContinue', (_, res) => res.writeHead(417, { Connection: 'close' }).end());
  const ready = once(server, 'listening');
  server.listen({ host, port, backlog: 32 });
  await ready;
  return { origin: 'http://' + host + ':' + server.address().port, close: () => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args[0] === '--help' && args.length === 1) console.log(usage);
  else try {
    if (args[0] === 'recover') {
      const [, networkHex, directory, publication, stage] = args;
      requireValid(args.length === 5);
      recoverStockPublication({ networkHex, directory, publication, stage });
      console.log('Completed interrupted Stock publication.');
    } else {
      const [networkHex, directory, port] = args;
      requireValid(args.length === 3 && /^[1-9][0-9]{0,4}$/u.test(port));
      const mirror = await startStockMirror({ networkHex, directory, port: Number(port) });
      console.log('Stock proof mirror listening on ' + mirror.origin);
    }
  } catch {
    console.error('Stock mirror operation failed. Check the local settings and file names.');
    process.exitCode = 1;
  }
}
