import type { PixelArtGrid } from './pixel-art/grid';
import type { PixelArtOptions, PixelArtPass } from './pixel-art/pass';
import {
  createFrameGovernor, getFrameGovernorEnabled, onFrameGovernorPreference, type FrameGovernor, type GovernorStep,
} from './frame-governor';

/**
 * The race picture's governor levels (frame-governor.ts), the smaller look
 * change first. Both are live options of the pixel-art pass. Before a level
 * can be needed, `warm` draws the frame once at each level (behind the loading
 * cover after a course's preparation; again after the picture is resized): its
 * render targets, programs and the driver's pipelines for that sample count
 * and those attachments all exist before the race asks for them.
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

interface OptionStep extends GovernorStep {
  /** The full-quality values while the step is taken. */
  saved(): Partial<PixelArtOptions> | null;
}

function optionStep(pass: PixelArtPass, id: string, change: string, reduced: Partial<PixelArtOptions>): OptionStep {
  let saved: Partial<PixelArtOptions> | null = null;
  return {
    id, change,
    apply(on) {
      if (on && !saved) {
        const now = pass.options();
        saved = Object.fromEntries(Object.keys(reduced).map(key => [key, now[key as keyof PixelArtOptions]])) as Partial<PixelArtOptions>;
        pass.configure(reduced);
      } else if (!on && saved) {
        pass.configure(saved);
        saved = null;
      }
    },
    saved: () => saved,
  };
}

export function governorSteps(pass: PixelArtPass): Record<(typeof GOVERNOR_LADDER)[number], OptionStep> {
  return {
    msaa: optionStep(pass, 'msaa',
      'The beauty pass drops 4x MSAA. Each art cell still resolves its 2x2 scene pixels, but detail thinner than a scene '
      + 'pixel now lands in a cell whole or not at all: on wet night streets many of the thin light streaks fanning along '
      + 'the road (Kanda, Kyoto) break up or disappear, and poles, wires and car outlines step a cell here and there. '
      + 'Hakone\'s and Yokohama\'s wet roads and the dawn road change little.',
      { sceneSamples: GOVERNOR_REDUCED_SAMPLES }),
    gi: optionStep(pass, 'gi',
      'The screen-space light bounce is off. At night the coloured fill that lamps and lit shop fronts throw onto walls, '
      + 'kerbs and the wet road goes: the gold reflected light across Yokohama\'s wet road falls away to dark asphalt, '
      + 'and shaded areas lose their faint blue-violet lift. By day the picture does not change.',
      { giBounce: 0 }),
  };
}

export interface RaceGovernor extends FrameGovernor {
  /** Each drawn race frame, before it renders. `fresh`: the first frame after a scene preparation (a new course). */
  begin(now: number, fresh: boolean): void;
  /**
   * Just before the frame renders: if the levels are cold (a new course, a new picture size, just switched on),
   * `draw` the frame once at every other level, then put back the level and the pass's history.
   */
  warm(draw: () => void): void;
}

/** The governor for one world's pixel-art pass, on unless switched off (frame-governor.ts). */
export function createRaceGovernor(pass: PixelArtPass): RaceGovernor {
  const candidates = governorSteps(pass);
  const steps = GOVERNOR_LADDER.map(id => candidates[id]);
  const governor = createFrameGovernor(steps, { enabled: getFrameGovernorEnabled() });
  /** The picture size the levels were last drawn at; null: cold. */
  let warmGrid: PixelArtGrid | null = null;
  // While on, the pass keeps a scene target for both sample counts: a step swaps targets and allocates nothing.
  const keepTargets = () => {
    const full = candidates.msaa.saved()?.sceneSamples ?? pass.options().sceneSamples;
    pass.keepSceneSamples(governor.enabled ? [full, GOVERNOR_REDUCED_SAMPLES] : []);
  };
  const race: RaceGovernor = {
    frame: now => governor.frame(now),
    get level() { return governor.level; },
    get enabled() { return governor.enabled; },
    setEnabled(enabled) {
      governor.setEnabled(enabled);
      keepTargets();
      if (enabled) warmGrid = null;
    },
    force: level => governor.force(level),
    restart: () => governor.restart(),
    rehearse: draw => governor.rehearse(draw),
    state: () => governor.state(),
    begin(now, fresh) {
      if (fresh) { governor.restart(); warmGrid = null; }
      governor.frame(now);
    },
    warm(draw) {
      if (!governor.enabled || (warmGrid !== null && warmGrid === pass.grid())) return;
      keepTargets();
      pass.rehearse(() => governor.rehearse(() => draw()));
      warmGrid = pass.grid();
    },
  };
  // The preference reaches this governor while its world lives; a replaced world's pass is not kept alive by it.
  const ref = new WeakRef(race);
  const unsubscribe = onFrameGovernorPreference(enabled => {
    const live = ref.deref();
    if (live) live.setEnabled(enabled); else unsubscribe();
  });
  // Inspection: state(), force(level | null), setEnabled(), and what each step changes.
  (window as unknown as { __soraFrameGovernor?: unknown }).__soraFrameGovernor = Object.assign(race,
    { ladder: GOVERNOR_LADDER, changes: Object.fromEntries(steps.map(step => [step.id, step.change])) });
  return race;
}
