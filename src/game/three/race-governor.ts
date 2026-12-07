import type { PixelArtOptions, PixelArtPass } from './pixel-art/pass';
import {
  createFrameGovernor, getFrameGovernorEnabled, onFrameGovernorPreference, type FrameGovernor, type GovernorStep,
} from './frame-governor';

/**
 * The race picture's governor levels (frame-governor.ts), the smaller look
 * change first. Both are live options of the pixel-art pass: neither compiles
 * a program (every stage's program is built at preparation, enabled or not),
 * and the MSAA step swaps to a scene target allocated before the race.
 *
 * Paired GPU savings (dec 7, M4 Max, blocks of four frames, 95% intervals):
 * msaa alone 2.7 [2.0, 3.5] ms Kanda night, 1.8 [1.1, 3.0] Hakone, 1.6 [1.0, 2.5] Yokohama, 2.8 [1.4, 3.5] Nikko dawn;
 * gi alone 5.0 [4.0, 5.6], 3.9 [3.4, 4.7], 4.4 [3.5, 4.8] at night and nothing by day (Nikko -0.4 [-1.3, 0.2]).
 * Two candidates measured and left out: the round-25 night details (lit wet asphalt, shop rooms) saved nothing
 * once GI was off, and the aerial haze saved nothing anywhere.
 */
export const GOVERNOR_LADDER = ['msaa', 'gi'] as const;

function optionStep(pass: PixelArtPass, id: string, change: string, reduced: Partial<PixelArtOptions>): GovernorStep {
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
  };
}

export function governorSteps(pass: PixelArtPass): Record<(typeof GOVERNOR_LADDER)[number], GovernorStep> {
  return {
    msaa: optionStep(pass, 'msaa',
      'The beauty pass drops 4x MSAA. Each art cell still resolves its 2x2 scene pixels, so only the sub-cell coverage '
      + 'of edges changes: a few cells along thin poles, wires, sign and car outlines take the neighbouring colour.',
      { sceneSamples: 0 }),
    gi: optionStep(pass, 'gi',
      'The screen-space light bounce is off. At night the coloured fill that lamps and lit shop fronts throw onto nearby '
      + 'walls, kerbs and road goes, and shaded areas lose the faint blue-violet ambient lift; by day the picture barely changes.',
      { giBounce: 0 }),
  };
}

/** The governor for one world's pixel-art pass, on unless switched off (frame-governor.ts). */
export function createRaceGovernor(pass: PixelArtPass): FrameGovernor {
  const candidates = governorSteps(pass);
  const steps = GOVERNOR_LADDER.map(id => candidates[id]);
  const governor = createFrameGovernor(steps, { enabled: getFrameGovernorEnabled() });
  // While the governor is on, the reduced MSAA target exists before the first step needs it.
  pass.keepSceneSamples(governor.enabled ? [0] : []);
  onFrameGovernorPreference(enabled => {
    governor.setEnabled(enabled);
    pass.keepSceneSamples(enabled ? [0] : []);
  });
  // Inspection: state(), force(level | null), setEnabled(), and each step by id.
  (window as unknown as { __soraFrameGovernor?: unknown }).__soraFrameGovernor = Object.assign(governor, { candidates, ladder: GOVERNOR_LADDER });
  return governor;
}
