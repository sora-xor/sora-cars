import type { EntryHint, ExpectedGrid } from 'virtual:sora-cars-stock-entry';

type Page = { items: EntryHint[]; nextCursor?: string; currentHeight?: string };

// Listings are untrusted. Only choose complete public hints in the exact
// requested bracket. The entry dialog binds the bracket again on reread.
export async function findStockMatch(grid: ExpectedGrid, signal: AbortSignal,
  read: (kind: 'height' | 'match', cursor?: string) => Promise<Page>) {
  signal.throwIfAborted();
  const height = BigInt((await read('height')).currentHeight!);
  let cursor: string | undefined;
  let best: EntryHint | undefined;
  for (let page = 0; page < 8; page++) {
    signal.throwIfAborted();
    const { items, nextCursor } = await read('match', cursor);
    signal.throwIfAborted();
    for (const item of items) {
      if (item.track !== grid.track || item.capacity !== grid.capacity || item.stake !== grid.stake
        || item.count === undefined || item.count < 0 || item.count >= grid.capacity
        || !item.deadline || BigInt(item.deadline) <= height) continue;
      if (!best || item.count > best.count! || (item.count === best.count && item.sessionId < best.sessionId)) best = item;
    }
    if (best?.count === grid.capacity - 1 || !nextCursor || (cursor && nextCursor <= cursor)) break;
    cursor = nextCursor;
  }
  return best;
}
