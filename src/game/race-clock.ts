/** Timing rules of the local race loops (main.ts, ui/street-practice.ts). Pure, so tests run them without a browser.
 *
 * A race steps in fixed 30 Hz ticks. Each animation frame runs the ticks up to the one that holds the present moment
 * (so the race's time runs up to a tick ahead of the frame's) and the picture is drawn at the present, between the last
 * two ticks. A key pressed since the last frame is then in the newest tick, and it shows in the very next picture. */
export const TICK_SECONDS = 1 / 30;

/** Whether the race owes another tick: more than float residue of time not yet raced (subtracting 1/30 from 0.1
 * three times leaves 1e-17, which must not run the next tick a frame early, before its keys are known). */
export function tickDue(accumulated: number): boolean {
  return accumulated > 1e-9;
}

/** The longest frame the race catches up on in real time. At 4 fps and above the race keeps time with the clock and
 * the keys' timeline; a longer stall (a hitch, a background tab) is not raced, the race resumes where it stood, and
 * keys pressed in the part it skipped count as taps (input-timeline.ts). */
export const MAX_FRAME_SECONDS = 0.25;

/** Where the present falls between the two newest ticks (0 the older, 1 the newer) when the race has run
 * `-accumulated` seconds past the clock (accumulated is in (−1/30, 0] after a frame's ticks). */
export function tickBlend(accumulated: number): number {
  return Math.min(1, Math.max(0, 1 + accumulated / TICK_SECONDS));
}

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
