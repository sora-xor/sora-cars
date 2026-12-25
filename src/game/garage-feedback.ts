import { DriveStatus, FINISH_ROLL_TICKS, type DriveCar, type DriveRace } from './drive/race';
import { PracticeSectors } from './practice-sectors';

export function newRunStats() {
  return { offroad: 0, impacts: 0, sectors: new PracticeSectors(), sectorTick: -Infinity, draftTicks: 0, driftEnergy: 0 };
}

export type RunStats = ReturnType<typeof newRunStats>;

/** The story clean bonus watches the same ticks that play out on screen.
 * Give a wreck three seconds and the finish two before advancing the rest of the grid. */
export function watchingPlayer(car: Pick<DriveCar, 'status' | 'wreckTick' | 'finishTime'>, tick: number): boolean {
  return car.status === DriveStatus.Racing || car.status === DriveStatus.Wrecked && tick - car.wreckTick < 90
    || car.status === DriveStatus.Finished && tick - car.finishTime < FINISH_ROLL_TICKS;
}

/** Read the completed physics tick. Pass the car's unrounded energy from just before step(). */
export function driveTuningFeedback(race: DriveRace, slot: number, energyBefore: number): { driftCharge: number; drafting: boolean } {
  const car = race.cars[slot]!, spec = race.specs[slot]!;
  // Every car gets a natural wake. Only the wind-tunnel body adds the tuning bonus.
  const drafting = car.wake && spec.draft > 0;
  let driftCharge = 0;
  // A wreck skips both energy updates, even if boost was active at the start of the tick.
  if (car.drifting && spec.driftCharge > 0 && car.status !== DriveStatus.Wrecked) {
    const baseline = car.boosting
      ? Math.max(0, energyBefore - spec.boostCost)
      : Math.min(1000, energyBefore + spec.boostRecharge);
    driftCharge = Math.max(0, car.energy - baseline);
  }
  return { driftCharge, drafting };
}
