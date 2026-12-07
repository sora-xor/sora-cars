import type * as THREE from 'three';

const EXTENSION = 'EXT_disjoint_timer_query_webgl2';
type TimerExtension = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };

/** The real pass's GPU frame timer (`createFrameTimer`). */
export interface FrameTimer {
  /** Whether there is a GPU timer now: none in browsers without the extension (Safari), none while the context is lost. */
  readonly available: boolean;
  /** Whether a frame's query is open (begun, not yet ended or dropped). */
  readonly open: boolean;
  /** Opens this frame's query; false when there is no timer, a query is open, or too many wait to be read. */
  begin(): boolean;
  /** Closes the open query and queues it for reading (`poll`). */
  end(): void;
  /** Closes the open query unread (a frame that never rendered). */
  drop(): void;
  /** Drops the open query and every queued one unread (their frames belong to a scene or size that is gone). */
  discard(): void;
  /** The newest finished GPU time in ms, once (null when none finished since the last call); a disjoint drops them all, the open one too. */
  poll(): number | null;
  dispose(): void;
}

/**
 * Dynamic resolution's GPU timer (round 26): one TIME_ELAPSED query per frame where the browser has the timer, read a
 * few frames later. A lost WebGL context takes the queries and the extension with it (round 26 review 2 #6: its dead
 * queries never finished, so no new one began and the quality ladder froze on its rung): they are dropped on the loss,
 * and the extension is fetched again on the restore. While there is none, `available` is false (frame intervals).
 */
export function createFrameTimer(renderer: THREE.WebGLRenderer): FrameTimer {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  // Read at call time: three replaces `renderer.extensions` when it restores the context.
  const fetch = (): TimerExtension | null => renderer.extensions.has(EXTENSION) ? renderer.extensions.get(EXTENSION) as TimerExtension : null;
  let timer = fetch();
  const queries: WebGLQuery[] = [];
  let current: WebGLQuery | null = null;
  // Lost: every query is gone with the context (deleting one on the restored context is an invalid operation).
  const lost = () => { timer = null; queries.length = 0; current = null; };
  const restored = () => { lost(); timer = fetch(); };
  const canvas = renderer.domElement as HTMLCanvasElement | undefined;
  canvas?.addEventListener?.('webglcontextlost', lost);
  canvas?.addEventListener?.('webglcontextrestored', restored);
  const close = (keep: boolean) => {
    if (current && timer) { gl.endQuery(timer.TIME_ELAPSED_EXT); if (keep) queries.push(current); else gl.deleteQuery(current); }
    current = null;
  };
  const discard = () => {
    close(false);
    for (const query of queries) gl.deleteQuery(query);
    queries.length = 0;
  };
  return {
    get available() { return timer !== null; },
    get open() { return current !== null; },
    begin() {
      if (!timer || current || queries.length > 4 || gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY) !== null) return false;
      const query = gl.createQuery();
      if (!query) return false;
      gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      current = query;
      return true;
    },
    end() { close(true); },
    drop() { close(false); },
    discard,
    poll() {
      if (!timer) return null;
      // A disjoint makes every query that ran across it undefined: the open one too (review 3 #16: kept, its invalid
      // time was read on the next poll).
      if (gl.getParameter(timer.GPU_DISJOINT_EXT)) { discard(); return null; }
      let fresh: number | null = null;
      while (queries.length > 0 && gl.getQueryParameter(queries[0]!, gl.QUERY_RESULT_AVAILABLE)) {
        const query = queries.shift()!;
        fresh = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
        gl.deleteQuery(query);
      }
      return fresh;
    },
    dispose() {
      canvas?.removeEventListener?.('webglcontextlost', lost);
      canvas?.removeEventListener?.('webglcontextrestored', restored);
      discard();
    },
  };
}
