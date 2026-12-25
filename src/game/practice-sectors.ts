import { RAIL_DAMAGE_FROM, impactPoints } from './drive/damage';
import type { DriveEvent, DriveRace } from './drive/race';
import { RULES } from './rules';

export const PRACTICE_SECTORS = 4;
type Sector = 'clean' | 'damage' | 'offroad' | 'current' | 'ahead';

/** Use the same damaging impact threshold as the driving model. A rail brush
 * can cause gradual panel wear without an impact. The clean line survives it. */
export function hardImpact(event: Pick<DriveEvent, 'kind' | 'strength'>): boolean {
  if (event.kind !== 'wall' && event.kind !== 'car' && event.kind !== 'prop') return false;
  return impactPoints(event.strength, 1, event.kind === 'wall' ? RAIL_DAMAGE_FROM : undefined) > 0;
}

/** Sample after every player tick up to and including the finish. */
export class PracticeSectors {
  readonly #sectors = Array<Sector>(PRACTICE_SECTORS).fill('ahead');
  #completed = 0;
  #clean = 0;
  #offroadTicks = 0;

  constructor() { this.#sectors[0] = 'current'; }

  get clean(): number { return this.#clean; }
  get completed(): number { return this.#completed; }
  /** The sector at index `completed` shows any lost bonus immediately. */
  get sectors(): readonly Sector[] { return this.#sectors; }

  recordDrive(race: DriveRace, slot: number): void {
    const car = race.cars[slot]!;
    let hit = false;
    for (const event of race.events) if (event.slot === slot && hardImpact(event)) { hit = true; break; }
    this.record(car.s, race.course.finish, hit, car.offroad);
  }

  /** Native races use millimetres and a non-oil contact, drive races use metres and hard impacts. */
  record(progress: number, finish: number, hit: boolean, offroad: boolean): void {
    if (this.#completed === PRACTICE_SECTORS || !(finish > 0)) return;

    // Even while reversing, charge the next unfinished sector. Damage takes
    // precedence if both conditions fail. One second off the road is allowed.
    const index = this.#completed;
    if (offroad) this.#offroadTicks++;
    if (hit) this.#sectors[index] = 'damage';
    else if (this.#offroadTicks > RULES.hz && this.#sectors[index] === 'current') this.#sectors[index] = 'offroad';

    // The crossing tick belongs only to the first sector it closes. A jump
    // through more gates closes those intervening sectors without another hit.
    while (this.#completed < PRACTICE_SECTORS && progress * PRACTICE_SECTORS >= (this.#completed + 1) * finish) {
      if (this.#sectors[this.#completed] === 'current') {
        this.#sectors[this.#completed] = 'clean';
        this.#clean++;
      }
      this.#offroadTicks = 0;
      this.#completed++;
      if (this.#completed < PRACTICE_SECTORS) this.#sectors[this.#completed] = 'current';
    }
  }
}
