// Keeps a black or empty picture out of a capture folder. A lost WebGL context, or a canvas read after the browser has
// cleared it, still gives a valid PNG: one flat colour. The checks look at the picture, not at the size of its file.

/** Runs in the page: `await page.evaluate(installFrameCheck)` once, then `await window.soraFrame(renderer, draw)`.
 * It copies the canvas in the same task as the draw, waits until the GPU has finished, and measures the copy.
 * `draw` returns the canvas it drew on. The result says why a picture cannot be used, or carries it as a PNG. */
export function installFrameCheck() {
  const pause = ms => new Promise(done => setTimeout(done, ms));
  window.soraSettled = async (renderer, limit = 120000) => {
    const gl = renderer.getContext(), fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), began = performance.now();
    if (!fence) return false; // a lost context makes no fence
    gl.flush();
    for (;;) {
      if (gl.isContextLost() || performance.now() - began > limit) return false;
      const state = gl.clientWaitSync(fence, 0, 0);
      if (state === gl.ALREADY_SIGNALED || state === gl.CONDITION_SATISFIED) { gl.deleteSync(fence); return true; }
      if (state === gl.WAIT_FAILED) return false;
      await pause(4);
    }
  };
  window.soraFrame = async (renderer, draw) => {
    const from = draw(), copy = document.createElement('canvas'); copy.width = from.width; copy.height = from.height;
    copy.getContext('2d').drawImage(from, 0, 0);
    if (!await window.soraSettled(renderer)) return { problem: 'the graphics context was lost or the GPU did not finish' };
    const small = document.createElement('canvas'); small.width = 96; small.height = 54;
    const g = small.getContext('2d', { willReadFrequently: true }); g.drawImage(copy, 0, 0, 96, 54);
    return { small: [...g.getImageData(0, 0, 96, 54).data], url: copy.toDataURL('image/png') };
  };
}

/** What is wrong with a picture, from the RGBA bytes of a small copy, or null. A dark night street passes: its lamps,
 * wet road and sky differ. One flat colour fails, and so does a picture that is flat but for a few specks. */
export function blankFrame(pixels) {
  const light = [], count = pixels.length >> 2;
  if (!count) return 'no pixels';
  let clear = 0;
  for (let i = 0; i < pixels.length; i += 4) { light.push(0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]); if (pixels[i + 3] < 8) clear++; }
  if (clear > count / 2) return 'the picture is transparent';
  light.sort((a, b) => a - b);
  const low = light[Math.floor(count * 0.02)], high = light[Math.floor(count * 0.98)];
  return high - low < 4 ? `one flat tone (${low.toFixed(1)} to ${high.toFixed(1)} of 255)` : null;
}

/** Takes up to `tries` pictures with `take` and returns the first good one as PNG bytes. It never returns a blank one. */
export async function goodFrame(take, name, tries = 3) {
  let problem = 'nothing was drawn';
  for (let i = 0; i < tries; i++) {
    const frame = await take();
    problem = frame.problem ?? blankFrame(frame.small);
    if (!problem) return Buffer.from(frame.url.slice(frame.url.indexOf(',') + 1), 'base64');
    if (frame.problem) break; // a lost context does not come back by drawing again
  }
  throw new Error(`${name}: not a picture: ${problem}`);
}
