import type { PeriodLot } from './layout';

/** The sliding tracks and the two window jambs have to fit side by side. */
export function mountainHouse(lot: PeriodLot): boolean {
  return lot.typology === 'house' && lot.row === 1 && !lot.roadFront && lot.character !== 'gion' &&
    (lot.district === 'onsen' || lot.district === 'nikko') &&
    lot.width >= 7 && lot.width <= 11.8 && lot.depth >= 4 && lot.clearance >= 2.49;
}

/** The opening in the concrete wall is 1.4 m wide, even at a wide house. */
export function mountainCourt(lot: PeriodLot): boolean {
  return mountainHouse(lot) && lot.clearance > 4 && !lot.blockedForecourt;
}
