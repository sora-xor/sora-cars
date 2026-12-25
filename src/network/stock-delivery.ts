// One ordered log per authenticated WebRTC neighbor. A new channel must
// agree on the prefix already delivered on the old one before play resumes.
// Keep only unacknowledged packets. A lost ACK never causes a second call to
// StockRun.receive, which intentionally rejects duplicate commitments.
export class StockDelivery {
  #sent = 0;
  #received = 0;
  #acked = 0;
  #pending = new Map<number, string>();
  #synced = false;

  get synced() { return this.#synced; }

  suspend() { this.#synced = false; }

  sync() { return JSON.stringify(['sync', this.#received]); }

  heartbeat() { return JSON.stringify(['ack', this.#received]); }

  enqueue(packet: string): string | undefined {
    if (this.#pending.size >= 32 || packet.length >= 7168) throw new Error('Peer delivery window exceeded.');
    const frame = JSON.stringify(['data', ++this.#sent, packet]);
    this.#pending.set(this.#sent, frame);
    return this.#synced ? frame : undefined;
  }

  accept(text: string, receive: (packet: string) => void, send: (text: string) => void) {
    if (typeof text !== 'string' || text.length > 8192) throw new Error('Invalid peer frame.');
    const frame = JSON.parse(text);
    if (!Array.isArray(frame) || !Number.isSafeInteger(frame[1])) throw new Error('Invalid peer cursor.');
    const [kind, index, payload] = frame;
    if (this.#synced && kind === 'data') {
      if (frame.length !== 3 || typeof payload !== 'string' || payload.length >= 7168 || index !== this.#received + 1) {
        throw new Error('Out of order peer packet.');
      }
      receive(payload);
      this.#received = index;
      send(this.heartbeat());
      return;
    }
    if (frame.length !== 2 || kind !== (this.#synced ? 'ack' : 'sync') || index < this.#acked || index > this.#sent) {
      throw new Error('Inconsistent peer history.');
    }
    while (this.#acked < index) this.#pending.delete(++this.#acked);
    if (!this.#synced) {
      this.#synced = true;
      for (const packet of this.#pending.values()) send(packet);
    }
  }
}
