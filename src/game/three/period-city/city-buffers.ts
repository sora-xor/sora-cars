import type { BufferGeometry } from 'three';

// A block can retire dozens of small surfaces. Keep the larger allocations
// only, with a hard bound on both idle memory and the best-fit search.
const minimum = 16 * 1024, limit = 16 * 1024 * 1024, slots = 96;
const transfer = (ArrayBuffer.prototype as ArrayBuffer & {
  transfer?: (this: ArrayBuffer) => ArrayBuffer;
}).transfer;

/** One backing store per sizeable city material. The geometry owns the
 * allocation until its final disposal. Separate packed rows, replacement
 * indices and shared model buffers are never adopted. */
export class CityBuffers {
  private owners = new WeakMap<BufferGeometry, ArrayBuffer>();
  private readonly idle: ArrayBuffer[] = [];
  private bytes = 0;

  acquire(geometry: BufferGeometry, size: number): ArrayBuffer | undefined {
    if (!transfer || size < minimum || size > limit) return;
    // Use exact-length views into a slightly larger former surface. Don't
    // strand a large block of steel behind a small sign for a whole lap.
    let best = -1, capacity = size + Math.min(size * .25, 256 * 1024);
    for (let i = this.idle.length - 1; i >= 0; i--) {
      const bytes = this.idle[i]!.byteLength;
      if (bytes >= size && bytes <= capacity) {
        best = i;
        capacity = bytes;
        if (bytes === size) break;
      }
    }
    const buffer = best < 0 ? new ArrayBuffer(size) : this.idle.splice(best, 1)[0]!;
    if (best >= 0) this.bytes -= buffer.byteLength;
    this.owners.set(geometry, buffer);
    return buffer;
  }

  /** Called after Three and all dispose listeners have finished, never
   * on hide or eviction. Transfer detaches even a separately held view
   * so no reference to the old geometry can read or alter its successor. */
  retired(geometry: BufferGeometry) {
    const buffer = this.owners.get(geometry);
    if (!buffer || !transfer) return;
    this.owners.delete(geometry);
    if (!buffer.byteLength) return;
    while (this.idle.length >= slots || this.bytes + buffer.byteLength > limit)
      this.bytes -= this.idle.shift()!.byteLength;
    const owned = transfer.call(buffer);
    this.idle.push(owned);
    this.bytes += owned.byteLength;
  }

  clear() {
    this.idle.length = this.bytes = 0;
    this.owners = new WeakMap();
  }
}
