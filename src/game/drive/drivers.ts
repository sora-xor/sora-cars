import { DRIVER_SKILLS, NEUTRAL_STYLE, type DriverSkill, type DriverStyle, type Hands } from './ai';

/** The story's drivers race the way they live (docs/story-bible.md). Every value is 0–1; see `DriverStyle`.
 *
 * - Ren, the late-night DJ, is quick with a joke and skips like a scratched record when it gets personal: brave on the
 *   way past, shaky with a car on his bumper.
 * - Mei, the photographer, listens before she presses the shutter: patient, clean, rarely wrong.
 * - Daichi, the harbor courier, says "I'll go" too easily: the latest braker of the crew, and the likeliest to run wide.
 * - Yui, the design engineer, finds it hard to let go of an elegant circuit: a precise line she defends to the last metre.
 * - Jun, the synthesizer repairer, keeps time: smooth and unflappable, never the one who forces a move.
 * - Rei, the credit analyst, works the numbers: measured defence, clinical passes, very few errors.
 * - Toru draws a perfect line through cities and corners and rarely hears the people outside it: he shuts the door on
 *   every attack and almost never makes a mistake.
 * Host clubs and local regulars are a little bolder on their own roads. */
const STYLES = {
  ren: { defend: 0.35, attack: 0.7, composure: 0.3, error: 0.02 },
  mei: { defend: 0.4, attack: 0.3, composure: 0.8, error: 0.01 },
  daichi: { defend: 0.6, attack: 0.9, composure: 0.45, error: 0.02 },
  yui: { defend: 0.9, attack: 0.4, composure: 0.75, error: 0.01 },
  jun: { defend: 0.35, attack: 0.35, composure: 0.9, error: 0.008 },
  rei: { defend: 0.65, attack: 0.7, composure: 0.85, error: 0.007 },
  toru: { defend: 1, attack: 0.8, composure: 0.95, error: 0.004 },
  local: { defend: 0.55, attack: 0.6, composure: 0.6, error: 0.015 },
} as const satisfies Record<string, DriverStyle>;
export type DriverId = keyof typeof STYLES;
/** Story names, with or without their kana reading, by surname. */
const SURNAMES: readonly (readonly [string, DriverId])[] = [
  ['空井', 'ren'], ['天羽', 'mei'], ['雲野', 'daichi'], ['空木', 'yui'], ['天野', 'jun'], ['空城', 'rei'], ['天宮', 'toru'],
];
export function driverId(name: string): DriverId | null {
  for (const [surname, id] of SURNAMES) if (name.includes(surname)) return id;
  return /クラブ|常連|タクシー|職人|走り屋|ドライバー/.test(name) ? 'local' : null;
}
/** How the driver of this name races: its story personality, or the neutral style of an anonymous entrant. */
export function driverStyle(name: string): DriverStyle {
  const id = driverId(name);
  return id ? STYLES[id] : NEUTRAL_STYLE;
}

/** Street-race chapters run equal cars, so the grid's pace is the drivers' own. Each chapter's field is fixed: two
 * fast drivers for the win (the host clubs on Irohazaka, a pro and a club regular; pros in Act 2, the hosts or Rei and
 * a host; by Act 3 the host club's ace and Rei), and the crew, who drive these roads as a first-time keyboard player
 * does, steering by eye and sawing at the wheel (`Hands`), braking early and leaving a margin in every bend. A naive
 * player who keeps the car on the road can fight them for third; the narrower and twistier the road, the more the
 * weaving costs both. Until 2026-12-05 every street chapter raced the practice field (two aces and three pros), then
 * planner-driven novices four per cent off club pace, and no naive keyboard player podiumed a street chapter: their
 * weaving costs them 40-50% of the leaders' pace on Irohazaka and Nara, and even the slowest planner-driven driver was
 * 30-130 s ahead (docs/driving-model.md has the tables). Nobody slows down or speeds up for the player. */
export function streetStoryField(act: number, names: readonly string[]): DriverSkill[] {
  let guest = 0;
  return names.map((name, slot) => {
    const id = driverId(name);
    const local = id === 'local' ? guest++ : -1;
    const level: StreetLevel = id === 'local' ? (act >= 3 ? 'ace' : act === 2 || local === 1 ? 'pro' : 'club')
      : id === 'rei' || id === 'toru' ? 'pro' : 'novice';
    return { ...STREET_SKILLS[level], lane: STREET_LANES[slot % STREET_LANES.length]!, style: driverStyle(name) };
  });
}
/** Steering by eye like a naive keyboard player who judges the road well: 0.17 s late, aiming 0.9 s up the road but
 * never nearer than 14 m (nearer, at a crawl, the car slaloms from lock to lock and never gathers speed). */
export const BY_EYE: Hands = { delay: 5, preview: 0.9, near: 14, press: 0.035, release: 0.008, minPress: 3 };
/** The street crew: steering by eye, braking early (0.45 of the braking) and leaving a margin in every bend (0.55 of the
 * grip), planned on the road's own curvature. */
export const STREET_NOVICE: DriverSkill = { corner: 0.55, brake: 0.45, lane: 0, boostAt: 1001, drift: false, hands: BY_EYE };
/** The AI tiers, and below club the crew. */
const STREET_SKILLS = { ...DRIVER_SKILLS, novice: STREET_NOVICE } as const satisfies Record<string, DriverSkill>;
type StreetLevel = keyof typeof STREET_SKILLS;
/** Street races spread the field across the road. */
export const STREET_LANES = [0, 0.4, -0.4, 0.8, -0.2, -0.8, 0.2, 0.6] as const;
