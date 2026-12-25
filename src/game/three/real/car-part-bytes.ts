// The whole fleet shares one mandatory shell. On a cold load the browser
// queues some of the small parts behind it. Start their fallback budget
// only once the shell is available, while still fetching them in parallel.
let pendingShells = 0;

export async function trackCoupeShell<T>(shell: Promise<T>): Promise<T> {
  pendingShells++;
  try {
    return await shell;
  } finally {
    pendingShells--;
  }
}

/** Optional detail shares the loading screen with city construction and shader
 * compilation. A single wall-clock alarm can run before the browser dispatches
 * the already downloaded response. Give the event loop eight chances to deliver
 * it, including the body. A genuinely stalled request still falls back. */
export async function carPartBytes(base: string, path: string, cache: RequestCache = 'default'): Promise<ArrayBuffer> {
  const request = new AbortController();
  let remaining = 8;
  let alarm = setTimeout(check, 1000);
  function check() {
    if (pendingShells || --remaining) alarm = setTimeout(check, 1000);
    else request.abort(new DOMException(path, 'TimeoutError'));
  }
  try {
    const response = await fetch(base + 'assets/models/' + path, { signal: request.signal, cache });
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    return await response.arrayBuffer();
  } finally {
    clearTimeout(alarm);
  }
}
