import { PLAYER_SLOT } from '../../src/game/garage-grid';
import { GarageVisit, applyAward, fitPart, fittedParts, newGarage, partState, raceAward, techNode, type GarageSave } from '../../src/game/garage-tech';
import { PRACTICE_SECTORS } from '../../src/game/practice-sectors';
import { FINISHED_PARTS } from '../../src/game/part-effects';
import { COURSE_TIPS, practicePick } from '../../src/game/story-pit';
import { FIELD_BUILDS, TRACKS, type BalancePlan, type Job, type JobRunner } from './garage-balance';
import { mean, type GarageRun } from './garage-drivers';

function measuredSectors(run: GarageRun): number {
  if (run.cleanSectors === undefined) throw new Error('Practice measurements require per-sector scoring');
  return run.finished ? run.cleanSectors : 0;
}

const starters = {
  stock: [], tyres: ['chassis-tyres'], cage: ['body-cage'], boost: ['turbo-controller'],
  'cage + intake': ['body-cage', 'engine-intake'], 'cage + boost': ['body-cage', 'turbo-controller'],
};
const finished = Object.fromEntries(FINISHED_PARTS.map(parts => [
  parts.filter(id => techNode(id)!.fork).map(id => id.slice(id.indexOf('-') + 1)).join(' '), parts,
]));

/** Same starting position, opponent field and seeds within each comparison. Never award a DNF. */
export async function measurePractice(plan: BalancePlan, run: JobRunner) {
  const jobs: Job[] = [];
  function group(trackId: number, field: 'club' | 'legends', profile: 'regular' | 'pro', builds: Record<string, readonly string[]>) {
    const seeds = field === 'club' ? plan.fields.slice(0, 24) : plan.fields;
    return Object.entries(builds).map(([build, parts]) => {
      const start = jobs.length;
      for (const seed of seeds) jobs.push({ kind: 'pack', trackId, field, profile, parts, seed, slot: PLAYER_SLOT, playerSteering: profile === 'regular', measureSectors: true });
      return { trackId, field, profile, build, start, races: seeds.length };
    });
  }
  const groups = TRACKS.flatMap(trackId => {
    const crew = COURSE_TIPS[trackId]!.plan;
    return [
      ...group(trackId, 'club', 'regular', starters),
      ...group(trackId, 'legends', 'regular', {
        crew, lightweight: crew.map(id => id === 'body-armor' ? 'body-light' : id),
        power: FIELD_BUILDS['power 640k']!, tough: FIELD_BUILDS['tough 640k']!,
      }),
      ...group(trackId, 'legends', 'pro', finished),
    ];
  });
  const results = await run(jobs) as GarageRun[];
  const garage = newGarage();
  return groups.map(({ start, ...row }) => {
    const runs = results.slice(start, start + row.races);
    const places = runs.filter(r => r.finished).map(r => r.place);
    const sectors = runs.map(measuredSectors);
    const income = runs.map(r => raceAward(garage, {
      place: r.place, cars: r.field.length, field: row.field, trackId: row.trackId, finished: r.finished, clean: false, cleanSectors: measuredSectors(r),
    }).total);
    return { ...row, wins: places.filter(n => n === 1).length, podiums: places.filter(n => n <= 3).length,
      meanPlace: +mean(runs.map(r => r.place)).toFixed(2), sectorsPerRace: +mean(sectors).toFixed(2),
      withBonus: sectors.filter(n => n > 0).length, perfect: sectors.filter(n => n === PRACTICE_SECTORS).length,
      yenPerRace: Math.round(mean(income)) };
  });
}

/** Start from a new garage on one road, buy affordable crew picks and carry
 * each prize forward. Optionally revisit the previous field after finishing
 * last. In both cases move up one field on a podium. */
export async function measureProgression(plan: BalancePlan, run: JobRunner, revisit = false) {
  const races = plan.name === 'quick' ? 12 : 36;
  const seasons = TRACKS.flatMap(trackId => (['rookie', 'regular'] as const).flatMap(profile =>
    plan.campaigns.slice(0, plan.name === 'quick' ? 1 : 6).map(seed => ({ trackId, profile, seed }))));
  return Promise.all(seasons.map(async ({ trackId, profile, seed }) => {
    let save: GarageSave = newGarage(), last = 0, streak = 0, longest = 0, podiums = 0, wins = 0;
    let legends: number | null = null, tier = 0;
    for (let i = 0; i < races; i++) {
      const field = save.fields[tier]!, visit = new GarageVisit();
      const picks = new Set<string>();
      for (;;) {
        const pick = practicePick(save, trackId, field);
        if (!pick || partState(save, pick.id) === 'short') break;
        if (picks.has(pick.id)) throw new Error(`Crew recommendation loop on track ${trackId}: ${pick.id}`);
        picks.add(pick.id);
        save = partState(save, pick.id) === 'stored' ? fitPart(save, pick.id) : visit.buy(save, pick.id, true);
      }
      const [result] = await run([{ kind: 'pack', trackId, slot: PLAYER_SLOT, profile, field, seed: seed * 100 + i,
        parts: fittedParts(save), playerSteering: true, measureSectors: true }]) as GarageRun[];
      const car = result!;
      const award = raceAward(save, { field, trackId, place: car.place, cars: car.field.length,
        finished: car.finished, clean: false, cleanSectors: measuredSectors(car) });
      save = applyAward(save, award);
      if (award.unlocked === 'legends') legends = i + 1;
      if (car.finished && car.place <= 3) {
        podiums++;
        tier = Math.min(tier + 1, save.fields.length - 1);
      } else if (revisit && car.finished && car.place === car.field.length) tier = Math.max(0, tier - 1);
      if (car.finished && car.place === 1) wins++;
      if (car.place === car.field.length) { last++; streak++; longest = Math.max(longest, streak); }
      else streak = 0;
    }
    return { trackId, profile, seed, races, wins, podiums, last, longest, legends, earned: save.earned };
  }));
}
