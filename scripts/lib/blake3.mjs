// BLAKE3 (unkeyed, 32-byte digest) for checking multi-gigabyte release archives.
// @noble/hashes manages about 50 MB per CPU second here, a minute or more for a full
// CAR. This compression function is unrolled and allocates nothing, and is over ten
// times faster. tests/release-files.test.ts checks it against @noble/hashes.
import { endianness } from 'node:os';

const IV = Int32Array.of(0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19);
const PERMUTATION = [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8];
const COLUMNS_THEN_DIAGONALS = [[0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15], [0, 5, 10, 15], [1, 6, 11, 12], [2, 7, 8, 13], [3, 4, 9, 14]];
const CHUNK_START = 1, CHUNK_END = 2, PARENT = 4, ROOT = 8;
const CHUNK = 1024, BLOCK = 64;

/**
 * Generates compress(cv, words, at, counterLow, counterHigh, length, flags). It reads 16
 * message words from words[at] and replaces the eight words of cv with the new chaining value.
 */
function generateCompress() {
  const half = (a, b, c, d, word, first, second) => `v${a}=(v${a}+v${b}|0)+m${word}|0;v${d}^=v${a};v${d}=v${d}>>>${first}|v${d}<<${32 - first};`
    + `v${c}=v${c}+v${d}|0;v${b}^=v${c};v${b}=v${b}>>>${second}|v${b}<<${32 - second};`;
  let order = Array.from({ length: 16 }, (_, i) => i), rounds = '';
  for (let round = 0; round < 7; round++) {
    COLUMNS_THEN_DIAGONALS.forEach(([a, b, c, d], i) => {
      rounds += half(a, b, c, d, order[2 * i], 16, 12) + half(a, b, c, d, order[2 * i + 1], 8, 7) + '\n';
    });
    order = PERMUTATION.map(i => order[i]);
  }
  const each = (count, text) => Array.from({ length: count }, (_, i) => text(i)).join('');
  return new Function('cv', 'words', 'at', 'counterLow', 'counterHigh', 'length', 'flags',
    `${each(16, i => `const m${i}=words[at+${i}];`)}\n${each(8, i => `let v${i}=cv[${i}];`)}${each(4, i => `let v${i + 8}=${IV[i]};`)}`
    + `let v12=counterLow,v13=counterHigh,v14=length,v15=flags;\n${rounds}${each(8, i => `cv[${i}]=v${i}^v${i + 8};`)}`);
}
const compress = generateCompress();

export class Blake3 {
  #cv = new Int32Array(8);
  // One eight-word chaining value per completed subtree. 54 levels cover any file.
  #stack = new Int32Array(54 * 8);
  #depth = 0;
  #chunks = 0;
  #pending = new Uint8Array(CHUNK);
  #pendingWords = new Int32Array(this.#pending.buffer);
  #used = 0;

  constructor() { if (endianness() !== 'LE') throw new Error('This BLAKE3 needs a little-endian host.'); }

  update(bytes) {
    let at = 0;
    while (at < bytes.length) {
      // The last chunk is finished differently, so a full one waits until more bytes arrive.
      if (this.#used === CHUNK) { this.#absorb(this.#pendingWords, 0); this.#used = 0; }
      const left = bytes.length - at;
      if (this.#used === 0 && left > CHUNK && (bytes.byteOffset + at) % 4 === 0) {
        const count = Math.floor((left - 1) / CHUNK), words = new Int32Array(bytes.buffer, bytes.byteOffset + at, count * CHUNK / 4);
        for (let i = 0; i < words.length; i += CHUNK / 4) this.#absorb(words, i);
        at += count * CHUNK;
      } else {
        const take = Math.min(CHUNK - this.#used, left);
        this.#pending.set(bytes.subarray(at, at + take), this.#used);
        this.#used += take; at += take;
      }
    }
    return this;
  }

  /** Finishes the hash. Call it once; the instance cannot be updated afterwards. */
  digest() {
    this.#pending.fill(0, this.#used);
    const last = Math.max(0, Math.ceil(this.#used / BLOCK) - 1), cv = this.#cv;
    cv.set(IV);
    for (let block = 0; block <= last; block++) {
      const flags = (block === 0 ? CHUNK_START : 0) | (block === last ? CHUNK_END | (this.#depth === 0 ? ROOT : 0) : 0);
      compress(cv, this.#pendingWords, block * BLOCK / 4, this.#chunks | 0, Math.floor(this.#chunks / 2 ** 32), block === last ? this.#used - last * BLOCK : BLOCK, flags);
    }
    while (this.#depth > 0) {
      this.#stack.set(cv, this.#depth * 8);
      this.#depth--;
      this.#parent(this.#depth === 0 ? ROOT : 0);
    }
    return Buffer.from(Uint8Array.from(new Uint8Array(cv.buffer)));
  }

  /** Hashes one full, non-final chunk, then joins every subtree it completes. */
  #absorb(words, at) {
    const cv = this.#cv, low = this.#chunks | 0, high = Math.floor(this.#chunks / 2 ** 32);
    cv.set(IV);
    for (let block = 0; block < 16; block++) compress(cv, words, at + block * BLOCK / 4, low, high, BLOCK, block === 0 ? CHUNK_START : block === 15 ? CHUNK_END : 0);
    this.#chunks++;
    this.#stack.set(cv, this.#depth * 8);
    for (let total = this.#chunks; total % 2 === 0; total /= 2) { this.#depth--; this.#parent(0); this.#stack.set(cv, this.#depth * 8); }
    this.#depth++;
  }

  /** Leaves in cv the parent of the two chaining values at stack positions depth and depth + 1. */
  #parent(flags) {
    this.#cv.set(IV);
    compress(this.#cv, this.#stack, this.#depth * 8, 0, 0, BLOCK, PARENT | flags);
  }
}
