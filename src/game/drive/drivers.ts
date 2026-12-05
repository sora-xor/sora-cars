import { DRIVER_SKILLS, NEUTRAL_STYLE, type DriverSkill, type DriverStyle } from './ai';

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

/** Street-race chapters run equal cars, so the grid's pace is the drivers' own, and it rises through the acts. Until
 * 2026-12-05 every street chapter raced the practice field (two aces and three pros): no naive keyboard player, nor
 * the garage's rookie reference driver, could podium Irohazaka, the story's first street race, and even the regular
 * reference finished it sixth. Now Act 1 has one host regular to chase (a pro) and Daichi at club pace, and the rest of
 * the crew and the other host are still learning the mountain (novice); in Act 2 Daichi pushes like a pro and so do Rei
 * and the first host; in Act 3 Ren and Daichi are pros, Rei too, and the host club brings its ace
 * (output/dec05/gameplay/notes.md has the before/after table). A fixed field per chapter: nobody slows down or speeds
 * up for the player. */
export function streetStoryField(act: number, names: readonly string[]): DriverSkill[] {
  let guest = 0;
  return names.map((name, slot) => {
    const id = driverId(name);
    const local = id === 'local' ? guest++ : -1;
    const level: StreetLevel = id === 'local'
      ? (act >= 3 ? 'ace' : act === 2 ? local === 0 ? 'pro' : 'club' : local === 1 ? 'pro' : 'novice')
      : id === 'rei' || id === 'toru' ? 'pro'
      : act === 1 ? id === 'daichi' ? 'club' : 'novice'
      : id === 'daichi' || id === 'ren' && act >= 3 ? 'pro' : 'club';
    return { ...STREET_SKILLS[level], lane: STREET_LANES[slot % STREET_LANES.length]!, style: driverStyle(name) };
  });
}
/** The AI tiers, and below club a driver new to a mountain road: about 4% slower through Irohazaka's bends. */
const STREET_SKILLS = { ...DRIVER_SKILLS, novice: { corner: 0.8, brake: 0.65, lane: 0, boostAt: 1001, drift: false } } as const satisfies Record<string, DriverSkill>;
type StreetLevel = keyof typeof STREET_SKILLS;
/** Street races spread the field across the road. */
export const STREET_LANES = [0, 0.4, -0.4, 0.8, -0.2, -0.8, 0.2, 0.6] as const;
