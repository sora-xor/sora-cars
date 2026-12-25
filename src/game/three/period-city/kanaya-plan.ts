import type { ArcadeGroundField } from '../arcade-ground';
import { poseAt, type PeriodCityCourse } from './layout';

/** Nikkō Kanaya Hotel. In the street entrance frame +x leads back to the
 * stations. The drive first climbs to the southeast, then curves back
 * towards the bluff. Heights from the GSI 5 m grid at the foot and court. */
export const KANAYA = 1725;
export const KANAYA_COURT = 18.4;

function ease(x: number) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

export function kanayaDrive(z: number) {
  const x = 32 * ease((z - 8) / 72) - 14 * ease((z - 81) / 35);
  const rise = Math.min(1, Math.max(0, (z - 8) / 108));
  const y = z < 8 ? .06 + .09 * (z - 5.25) : .3075 + (KANAYA_COURT - .3075) * (1 - (1 - rise) ** 1.32);
  const half = 2.65 + 1.3 * (1 - ease((z - 5) / 8)) + .8 * ease((z - 101) / 15);
  return { x, y, half };
}

function reference(course: PeriodCityCourse) {
  const at = poseAt(course, KANAYA);
  return { at, c: Math.cos(at.heading), s: Math.sin(at.heading) };
}
const frames = new WeakMap<PeriodCityCourse, ReturnType<typeof reference>>();

export function inKanaya(course: PeriodCityCourse, wx: number, wz: number): boolean {
  let frame = frames.get(course);
  if (!frame) { frame = reference(course); frames.set(course, frame); }
  const { at, c, s } = frame, dx = wx - at.x, dz = wz - at.z;
  if (Math.abs(dx) > 180 || Math.abs(dz) > 180) return false;
  const x = -dx * s - dz * c, z = dx * c - dz * s;
  return x > -16 && z > 4 && z < 156 && x < (z < 50 ? 30 : 82);
}

export function kanayaGround(field: ArcadeGroundField, course: PeriodCityCourse): ArcadeGroundField {
  const { at, c, s } = reference(course);
  const sample = (wx: number, wz: number) => {
    const h = field.sample(wx, wz);
    const dx = wx - at.x, dz = wz - at.z;
    if (h.height === null || Math.abs(dx) > 180 || Math.abs(dz) > 180) return h;
    const x = -dx * s - dz * c, z = dx * c - dz * s;
    if (x < -16 || x > 82 || z < 6 || z > 156) return h;
    // A shallow cutting follows the crown of the drive. Feather the sides
    // into the natural slope, leaving the last shop row at street grade.
    const drive = kanayaDrive(z);
    const shoulder = 30 + 52 * ease((z - 39) / 36);
    const weight = Math.min(1, (x + 16) / 9, Math.max(0, (shoulder - x) / 10), (z - 6) / 6, (156 - z) / 12);
    const flank = ease((Math.abs(x - drive.x) - 4) / 11);
    const slope = flank * 2.6 * ease((z - 16) / 12) * (1 - ease((z - 93) / 18));
    const y = at.y + drive.y - .65 + slope;
    return { ...h, height: h.height + (y - h.height) * weight };
  };
  return { sample, heightAt: (x, z) => sample(x, z).height, clearOfOtherLegs: field.clearOfOtherLegs };
}
