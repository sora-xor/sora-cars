import type * as THREE from 'three';
import type { PixelArtGrid } from './pixel-art/grid';
import type { PixelArtOptions, PixelArtPass } from './pixel-art/pass';
import {
  createFrameGovernor, getFrameGovernorEnabled, onFrameGovernorPreference, type FrameGovernor, type GovernorStep,
} from './frame-governor';

/**
 * The race picture's governor levels (frame-governor.ts), the smaller look
 * change first: dropping MSAA moves edge pixels but keeps the light (mean luma
 * within 1.4% on the dec 7 sheets), while GI off darkens night facades by a
 * fifth, so it fades. Both are live options of the pixel-art pass. Before a level
 * can be needed, `warm` gives its render paths their first draw after a frame
 * (the scene into the other sample count's target; the composite handoff of
 * the other GI setting): behind the loading cover after a preparation, again
 * after the picture is resized. Its render targets, programs and the driver's
 * pipelines for those sample counts and attachments then exist before the race
 * asks for them, and no stage's history moves.
 *
 * Paired GPU savings (dec 7, M4 Max, blocks of four frames, 95% intervals):
 * msaa alone 2.7 [2.0, 3.5] ms Kanda night, 1.8 [1.1, 3.0] Hakone, 1.6 [1.0, 2.5] Yokohama, 2.8 [1.4, 3.5] Nikko dawn;
 * gi alone 5.0 [4.0, 5.6], 3.9 [3.4, 4.7], 4.4 [3.5, 4.8] at night and nothing by day (Nikko -0.4 [-1.3, 0.2]).
 * Two candidates measured and left out: the round-25 night details (lit wet asphalt, shop rooms) saved nothing
 * once GI was off, and the aerial haze saved nothing anywhere.
 */
export const GOVERNOR_LADDER = ['msaa', 'gi'] as const;
/** The MSAA step's sample count for the beauty pass. */
export const GOVERNOR_REDUCED_SAMPLES = 0;
/** How long the GI step fades its light out or back in, in time between drawn frames (a pause holds it). */
export const GOVERNOR_GI_FADE_MS = 800;
/** Least active time between two GI fades: the light going and coming back reads as an event, never a flicker. */
export const GOVERNOR_GI_HOLD_MS = 20000;

interface OptionStep extends GovernorStep {
  /** The full-quality values while the step is taken. */
  saved(): Partial<PixelArtOptions> | null;
  /** Each drawn frame: advance a fade. */
  tick(now: number): void;
}

function optionStep(pass: PixelArtPass, id: string, change: string, reduced: Partial<PixelArtOptions>): OptionStep {
  let saved: Partial<PixelArtOptions> | null = null;
  return {
    id, change,
    apply(on) {
      if (on && !saved) {
        const now = pass.options();
        saved = Object.fromEntries(Object.keys(reduced).map(key => [key, now[key as keyof PixelArtOptions]])) as Partial<PixelArtOptions>;
        pass.configure(reduced, true);
      } else if (!on && saved) {
        pass.configure(saved, true);
        saved = null;
      }
    },
    tick() {},
    saved: () => saved,
  };
}

/**
 * The GI step: switching the bounce off in one frame darkens the night façades by a fifth at once, which reads as a
 * light going out. It fades instead (the indirect light is linear in the bounce: pass.setGiFade), and only at the dark
 * end of the fade is the stage switched off, which is when its passes stop costing. Back on, the stage starts with no
 * light and fades it in. The end looks are exactly `configure({ giBounce: 0 })` and the configured picture.
 */
function giFadeStep(pass: PixelArtPass, change: string): OptionStep {
  let saved: Partial<PixelArtOptions> | null = null;
  /** The fade's position (1: the full light) and where it is going; the last drawn frame's time. */
  let fade = 1, target = 1, last = NaN;
  const show = (value: number) => pass.setGiFade(value * value * (3 - 2 * value));
  const settle = () => {
    fade = target; last = NaN;
    pass.setGiFade(1);
    if (target === 0) pass.configure({ giBounce: 0 });
    else saved = null;
  };
  return {
    id: 'gi', change, holdMs: GOVERNOR_GI_HOLD_MS,
    apply(on, instant = false) {
      if (on) {
        saved ??= { giBounce: pass.options().giBounce };
        target = 0;
      } else {
        if (!saved) return;
        target = 1;
        // From the end look the stage comes back on with no light, at the bounce it had.
        if (fade === 0) { if (!instant) show(0); pass.configure(saved); }
      }
      if (instant || fade === target) settle();
    },
    settling: () => fade !== target,
    finish() { if (fade !== target) settle(); },
    tick(now) {
      if (fade === target || !Number.isFinite(now)) return;
      const step = Number.isFinite(last) ? Math.min(Math.max(now - last, 0), 100) / GOVERNOR_GI_FADE_MS : 0;
      last = now;
      fade = target > fade ? Math.min(target, fade + step) : Math.max(target, fade - step);
      if (fade === target) settle(); else show(fade);
    },
    saved: () => saved,
  };
}

export function governorSteps(pass: PixelArtPass): Record<(typeof GOVERNOR_LADDER)[number], OptionStep> {
  return {
    msaa: optionStep(pass, 'msaa',
      'The beauty pass drops 4x MSAA, in one frame. Each art cell still resolves its 2x2 scene pixels, so brightness and '
      + 'colour stay (mean luma within 1.4%); detail thinner than a scene pixel now lands in a cell whole or not at all. '
      + 'Overhead wires and far poles turn into broken dashes, some of the thin light streaks fanning along the wet road '
      + '(Kanda, Kyoto) break into dashes or shift a cell, and car, sign and roof outlines step a cell harder. On a still '
      + '4-8% of the pixels change visibly; in motion edges crawl a little more.',
      { sceneSamples: GOVERNOR_REDUCED_SAMPLES }),
    gi: giFadeStep(pass,
      'The screen-space light bounce fades out over 0.8 s, then its passes stop. At night the warm fill that lit windows, '
      + 'lamps and signs throw onto the walls around them goes, and shaded walls lose their faint blue-violet lift: '
      + 'facades turn a flatter, darker blue (walls 16-24% darker; the whole picture 9-12% darker in Kanda, Hakone and '
      + 'Yokohama) and red and pink signs read a shade deeper. The wet road and its reflections barely change. At dawn '
      + 'and by day the picture hardly changes (Kyoto 0.5% darker, Nikko unchanged), and the step saves nothing there.'),
  };
}

export interface RaceGovernor extends FrameGovernor {
  /**
   * Each drawn frame, before it renders. `course`: the course drawn (a new one starts the governor afresh at full
   * quality); `preparation`: changes with each scene preparation, in either finish (new materials: the levels are
   * warmed again); `idle`: not a frame of a race being driven (the menus' attract race, a paused race), not timed.
   * A step's fade advances on every drawn frame.
   */
  begin(now: number, course: object | null, preparation: number, idle?: boolean): void;
  /** Just after the frame rendered: if the levels are cold (a preparation, a new picture size, just switched on), warm them. */
  warm(scene: THREE.Scene, camera: THREE.Camera): void;
  /**
   * A frame of the world drawn without the pixel-art pass (the clean picture; Codex review 3 #8): the steps are let go
   * at once (the configured picture back), so a return starts at full quality and is judged afresh, as a new course
   * is. A forced level stays. Leaving again changes nothing.
   */
  leave(): void;
}

/** The governor for one world's pixel-art pass, off unless switched on (frame-governor.ts). */
export function createRaceGovernor(pass: PixelArtPass): RaceGovernor {
  const candidates = governorSteps(pass);
  const steps = GOVERNOR_LADDER.map(id => candidates[id]);
  const governor = createFrameGovernor(steps, { enabled: getFrameGovernorEnabled() });
  /** The picture size the levels were last warmed at; null: cold. */
  let warmGrid: PixelArtGrid | null = null;
  let course: object | null = null, preparation = NaN, away = false;
  // While on, the pass keeps a scene target for both sample counts: a step swaps targets and allocates nothing.
  const keepTargets = () => {
    const full = candidates.msaa.saved()?.sceneSamples ?? pass.options().sceneSamples;
    pass.keepSceneSamples(governor.enabled ? [full, GOVERNOR_REDUCED_SAMPLES] : []);
  };
  const tick = (now: number) => { for (const step of steps) step.tick(now); };
  const race: RaceGovernor = {
    frame(now) { tick(now); governor.frame(now); },
    get level() { return governor.level; },
    get enabled() { return governor.enabled; },
    setEnabled(enabled) {
      if (enabled === governor.enabled) return;
      governor.setEnabled(enabled);
      keepTargets();
      warmGrid = null;
    },
    force: level => governor.force(level),
    restart: () => governor.restart(),
    state: () => governor.state(),
    begin(now, next, scene, idle = false) {
      away = false;
      if (next !== course) { course = next; governor.restart(); warmGrid = null; }
      if (scene !== preparation) { preparation = scene; warmGrid = null; }
      tick(now);
      // An untimed frame leaves a gap in the timed ones: the clock cuts it out.
      if (!idle) governor.frame(now);
    },
    leave() {
      if (away) return;
      away = true;
      governor.restart();
    },
    warm(scene, camera) {
      if (!governor.enabled || (warmGrid !== null && warmGrid === pass.grid())) return;
      keepTargets();
      pass.warmSwitches(scene, camera);
      warmGrid = pass.grid();
    },
  };
  followPreference(race);
  // Inspection: state(), force(level | null), setEnabled(), and what each step changes.
  expose(race, { ladder: GOVERNOR_LADDER, changes: Object.fromEntries(steps.map(step => [step.id, step.change])) });
  return race;
}

// Kept apart from createRaceGovernor: a closure made there would share its scope, and the pass with it.
/** The preference reaches this governor while its world lives; the listener holds it weakly. */
function followPreference(race: RaceGovernor): void {
  const ref = new WeakRef(race);
  const unsubscribe = onFrameGovernorPreference(enabled => {
    const live = ref.deref();
    if (live) live.setEnabled(enabled); else unsubscribe();
  });
}

/** window.__soraFrameGovernor: the latest governor, held weakly. */
function expose(race: RaceGovernor, details: object): void {
  const ref = new WeakRef(Object.assign(race, details));
  Object.defineProperty(window, '__soraFrameGovernor', { configurable: true, enumerable: false, get: () => ref.deref() });
}
