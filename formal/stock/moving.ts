// Exercise natural finishes with the game's native-profile driver. The Lean
// runner also checks the cap, forced removal and refund paths separately.
import { botControl, createRace, raceFinished, stepRace } from '../../src/game/engine';
import { settlementDistribution } from '../../src/chain/settlement-distribution';

const races = [0, 1, 2].map(trackId => {
  const players = 2;
  const state = createRace(trackId, players);
  const inputs: number[][] = [];
  while (!raceFinished(state)) {
    const frame = state.cars.map(car => botControl(state, car.slot));
    inputs.push(frame);
    stepRace(state, frame);
  }
  const finishes = state.cars.map(car => {
    if (car.finishTick === null) throw new Error('Expected both test drivers to cross the line');
    return car.finishTick;
  });
  const winners = state.cars.filter(car => car.finishTick === Math.min(...finishes)).map(car => car.slot);
  const cars = state.cars.map(car => ({
    progress_mm: car.progress,
    lateral_mm: car.x,
    speed_mm_per_tick: car.speed,
    lateral_velocity_mm_per_tick: car.vx,
    boost_energy: car.energy,
    finish_tick: car.finishTick,
    dnf_tick: null,
  }));
  return { trackId, players, inputs, checkpoints: [{ tick: state.tick, cars }], dnfEvents: [], result: { winners } };
});

// Cover every ordered subset, including no winners and ties with remainders.
const distributions = [];
for (let count = 2; count <= 8; count++) {
  const participants = Array.from({ length: count }, (_, i) => i);
  const item_stakes = participants.map(slot => ({ slot }));
  for (let mask = 0; mask < (1 << count); mask++) {
    const winners = participants.filter(i => mask & (1 << i));
    for (const [stake, scale] of [
      ['0', 0],
      ['1', 0],
      ['123456789012345678901.123456789', 9],
      ['0.0000000000000000000000000001', 28],
    ] as const) {
      const result = settlementDistribution({ participants, item_stakes, stake, payout_scale: scale }, winners);
      distributions.push({ count, winners, stake, scale, ...result });
    }
  }
}
process.stdout.write(JSON.stringify({ races, distributions }));
