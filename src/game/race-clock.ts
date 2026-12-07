/** Timing rules of the local race loops (main.ts). Pure, so tests run them without a browser. */

/** The picture is drawn about 60 times a second: every frame on a 60 Hz display, every other one at 120 Hz (a few
 * percent more at 144 Hz).
 * Frame times jitter and browsers round them to 0.1 ms, so a frame up to DRAW_SLACK ms early still draws; without it
 * a 60 Hz display skipped a draw whenever a frame came a hair under 1/60 s after the last. */
const DRAW_INTERVAL = 1000 / 60, DRAW_SLACK = 2;
export function drawDue(time: number, lastDraw: number): boolean {
  return time - lastDraw >= DRAW_INTERVAL - DRAW_SLACK;
}
/** The draw clock after drawing at `time`: the next point of its 1/60 s grid, or the frame time if that is earlier. */
export function nextDrawTime(time: number, lastDraw: number): number {
  return Math.min(time, lastDraw + Math.max(1, Math.floor((time - lastDraw + DRAW_SLACK) / DRAW_INTERVAL)) * DRAW_INTERVAL);
}
