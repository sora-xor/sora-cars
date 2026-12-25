import type { ArcadeGroundField } from '../arcade-ground';
import { asahiLandingGround } from './asahi-landing-plan';
import { TOKIWA, tokiwaGround } from './tokiwa-plan';
import { deyamaShelfGround } from './deyama-shelf-plan';
import { ohiradaiCurveGround } from './ohiradai-curve-plan';
import { sennindaiGround } from './ohiradai-upper-plan';
import { fujiyaGround } from './fujiya-plan';
import { narayaGround } from './naraya-plan';
import { miyanoshitaGround } from './miyanoshita-plan';
import { DEYAMA, deyamaGround } from './deyama-plan';
import { poseAt, type PeriodCityCourse, type PeriodCrossing } from './layout';
import { TAMANOO, tonosawaGround, tonosawaReaches } from './tonosawa-plan';

/** Broad gorges cut the hillside across the road. Two smaller, winding
 * channels have precise footprints and retain their adjacent ground. */
export function acrossGorge(crossings: readonly PeriodCrossing[], p: number) {
  return crossings.some(c => c.kind !== 'tamanoo' && c.kind !== 'tokiwa' && c.rail !== 'giboshi'
    && Math.abs(p - c.p) < (c.half ?? 12) + 3.5);
}

export function hakoneGround(field: ArcadeGroundField, course: PeriodCityCourse): ArcadeGroundField {
  const at = poseAt(course, TAMANOO);
  const valley = tonosawaGround(field, at, tonosawaReaches(at, poseAt(course, 970)), poseAt(course, 1004));
  const landing = asahiLandingGround(valley, course);
  const track = deyamaShelfGround(deyamaGround(landing, poseAt(course, DEYAMA)), course);
  const stream = tokiwaGround(track, poseAt(course, TOKIWA));
  const village = ohiradaiCurveGround(stream, course);
  const station = miyanoshitaGround(sennindaiGround(village, course), course);
  return fujiyaGround(narayaGround(station, course), course);
}
