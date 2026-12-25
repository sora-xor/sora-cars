import { MathUtils } from 'three';

/** Reverse dolly on the starting straight. Offset and pan are measured from
 * the centre line, mirrored for the opposite starting lane. */
export function startingLens(style: number, t: number) {
  switch (style) {
    case 0: // Hakone: look across the two cars toward the inn.
      return { offset: 3.74 - .84 * t, height: 2.55 - .24 * t, distance: 5.6 + .13 * t,
        pan: .76 + .29 * t, aim: 1.58 - .22 * t, fov: 51 - t };
    case 1: // Yokohama: leave the waterline clear above the roof.
      return { offset: 3.4 - .3 * t, height: 2.45 - .2 * t, distance: 5.67 - .05 * t,
        pan: .87 + .13 * t, aim: 1.56 - .2 * t, fov: 52 - t };
    case 2: // Nikkō: track toward the bridge on the far bank.
      return { offset: 2.31 - 1.92 * t, height: 2.77 - .24 * t, distance: 5.95 + .35 * t,
        pan: 1.17 + .06 * t, aim: 1.64 - .17 * t, fov: 52 - 3 * t };
    default:
      return { offset: 5.15 - .85 * t, height: 1.57 + .38 * t, distance: 4.65 + .8 * t,
        pan: .81, aim: .91 + .12 * t, fov: 46 };
  }
}

/** Share of the wide, over-the-shoulder composition. The rail limits travel on the camera side.
 * The sine compares headings continuously even when a turn crosses north. */
export function chaseShoulder(aspect: number, clearance: number, speed: number, turn: number): number {
  return MathUtils.smoothstep(aspect, .85, 1.65) * MathUtils.smoothstep(clearance, .6, 2.9)
    * (1 - .67 * speed) * (1 - .75 * MathUtils.smoothstep(Math.abs(Math.sin(turn)), .1, .6));
}

/** Keep the view of the driver open as a following car crosses the sightline.
 * The corridor runs from the player to the offset camera. Leave the adjacent lane
 * solid, widening the fade only where a car could run through the lens itself. */
export function chaseOpacity(gap: number, lateral: number, shoulder: number): number {
  if (gap >= -.7) return 1;
  const behind = MathUtils.smoothstep(-gap, .7, 7);
  const offset = Math.abs(lateral - behind * shoulder * 2.25);
  const edge = 1.4 + MathUtils.smoothstep(-gap, 3.5, 6) * .64;
  const outside = MathUtils.smoothstep(offset, edge - .25, edge + .25);
  return MathUtils.lerp(MathUtils.clamp((gap + 2.9) / 2.2, 0, 1), 1, outside);
}

/** During the reverse grid shot the front row is behind or beside the lens.
 * Cull a bumper only when it intrudes from that side of the camera. The
 * starting positions and the adjacent driver remain exactly as raced. */
export function gridOpacity(gap: number, lateral: number, acrossBothLanes = false): number {
  return gap > 2.5 && gap < 9 && Math.abs(lateral) < (acrossBothLanes ? 4.4 : 2.5) ? 0 : 1;
}

/** On the Sarusawa straight the tall pagoda is just outside the left edge of
 * the usual shoulder shot. Ease the view towards the road centre before the
 * pond, then return to looking well into the next bend. */
export function pagodaApproach(progress: number): number {
  return MathUtils.smoothstep(progress, 925, 1080) * (1 - MathUtils.smoothstep(progress, 1160, 1300));
}

/** A tangent boom can swing outside the rail on a hairpin. Measure its
 * signed offset in the road frame under the camera, easing into the last
 * metre of clearance. The derivative at the start of the limit is one. */
export function hairpinCorrection(offset: number, halfWidth: number): number {
  const limit = Math.max(.5, halfWidth - .63);
  const ease = Math.min(1, limit);
  const excess = Math.max(0, Math.abs(offset) - limit + ease);
  return Math.sign(offset) * (ease * Math.tanh(excess / ease) - excess);
}

/** Street camera at landscape aspect. The player car keeps roughly the
 * same size at racing speed. On the inside of a bend look ahead into the
 * exit, limiting that pan so the driver stays close to screen centre.
 * Lateral travel is expressed in the same units as chaseOpacity. */
export function streetLens(speed: number, bend: number, pond: number, lateral = 0, route?: string) {
  const boulevard = route === 'tokyo-1986';
  const turn = Math.sin(bend);
  // When the driver is on an outside lane, keep the car in frame as the
  // camera looks into the bend. Leave the separate pond pan undisturbed.
  const outside = MathUtils.smoothstep(Math.abs(lateral), 1.6, 3.4) * (1 - pond);
  if (route === 'kyoto-1986') {
    // Keep the driver near the middle between the galleries, with room
    // above the lanterns for Yasaka and the lintel over the avenue.
    return {
      follow: .065 * outside, aim: .24 * outside, shoulder: .39,
      fov: 47.5 + 3.4 * speed, height: 2.47 + .17 * speed,
      distance: 8.38 + .57 * speed, tilt: .26, pan: -2.39,
      turn: 1.86 * turn / (1 + 1.5 * Math.abs(turn)),
    };
  }
  return {
    follow: .07 * outside,
    aim: .29 * outside,
    shoulder: .68 - .53 * pond,
    // Tokyo's wider streets need both shop fronts in frame. Lift the eye
    // over the boot and shorten the boom to keep the car at reading size.
    fov: (boulevard ? 51 : 46.4) + 3.4 * speed + 3.35 * pond,
    height: (boulevard ? 2.67 : 2.39) + .17 * speed + .04 * pond,
    distance: (boulevard ? 8.43 : 8.76) + .55 * speed,
    tilt: boulevard ? -.28 : 0,
    pan: -2.75 + 2.87 * pond,
    turn: 2.5 * turn / (1 + 1.5 * Math.abs(turn)),
  };
}
