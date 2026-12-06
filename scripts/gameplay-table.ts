import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CHAPTERS, storyObjectiveMet } from '../src/game/story';

/** Markdown tables from scripts/gameplay-check.ts output: `npx tsx scripts/gameplay-table.ts <dir> [<dir-after>]`.
 * With two folders every cell reads before → after. */
interface Row {
  chapter: number; id: number; course: number | string; kind: string; seed: number;
  place: number; wrecked: boolean; finished: boolean; time: number | null; winner: number | null; ahead: number | null; behind: number | null;
  spread: number; top2: number | null; overtakes: number; leadChanges: number; passesMade: number; passesLost: number; aiOvertakes: number;
  hits: number; damage: number; walls: number; aiHits: number; hitLoss: number; battleTicks: number; ticks: number; places?: number[];
  racingOvertakes?: number; aiMistakes?: number; aiDefences?: number;
}
const load = (dir: string): Row[] => readdirSync(dir).filter(name => name.endsWith('.jsonl')).flatMap(name =>
  readFileSync(join(dir, name), 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line) as Row));
const [beforeDir, afterDir] = process.argv.slice(2);
const before = load(beforeDir!), after = afterDir ? load(afterDir) : null;
const mean = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : NaN;
const cleared = (row: Row) => storyObjectiveMet(row.chapter, row.place, row.places?.[7] ?? (CHAPTERS[row.chapter]!.id === 10 ? 9 : undefined));
const kinds = [...new Set(before.map(row => row.kind))];
const chapters = [...new Set(before.map(row => row.chapter))].sort((a, b) => a - b);
const cell = (rows: Row[], other: Row[] | null, f: (rows: Row[]) => number, digits = 1, percent = false) => {
  const show = (v: number) => Number.isNaN(v) ? '–' : percent ? `${Math.round(v * 100)}%` : v.toFixed(digits);
  return other ? `${show(f(rows))} → ${show(f(other))}` : show(f(rows));
};
const pick = (rows: Row[] | null, chapter?: number, kind?: string) => rows && rows.filter(row => (chapter === undefined || row.chapter === chapter) && (kind === undefined || row.kind === kind));
const label = (chapter: number) => { const c = CHAPTERS[chapter]!; return `${chapter + 1} (${c.trackId !== undefined ? ['Hakone', 'Yokohama', 'Nikkō'][c.trackId] : c.route!.replace('-1986', '')})`; };

console.log(`### Objective met (podium; ID 10 also ahead of Amamiya), by player\n`);
console.log(`| Chapter | ${kinds.join(' | ')} |\n| --- | ${kinds.map(() => '---').join(' | ')} |`);
for (const chapter of chapters) console.log(`| ${label(chapter)} | ${kinds.map(kind => cell(pick(before, chapter, kind)!, pick(after, chapter, kind), rows => mean(rows.map(row => Number(cleared(row)))), 0, true)).join(' | ')} |`);
console.log(`| **all** | ${kinds.map(kind => cell(pick(before, undefined, kind)!, pick(after, undefined, kind), rows => mean(rows.map(row => Number(cleared(row)))), 0, true)).join(' | ')} |`);

console.log(`\n### Mean place, by player\n`);
console.log(`| Chapter | ${kinds.join(' | ')} |\n| --- | ${kinds.map(() => '---').join(' | ')} |`);
for (const chapter of chapters) console.log(`| ${label(chapter)} | ${kinds.map(kind => cell(pick(before, chapter, kind)!, pick(after, chapter, kind), rows => mean(rows.map(row => row.place)))).join(' | ')} |`);

console.log(`\n### The player's race, all chapters\n`);
const metrics: [string, (rows: Row[]) => number, number, boolean?][] = [
  ['wrecked', rows => mean(rows.map(row => Number(row.wrecked))), 0, true],
  ['hits > 6 m/s', rows => mean(rows.map(row => row.hits)), 1],
  ['km/h lost per hit', rows => mean(rows.filter(row => row.hits).map(row => row.hitLoss)), 1],
  ['damage', rows => mean(rows.map(row => row.damage)), 0],
  ['passes made', rows => mean(rows.map(row => row.passesMade)), 1],
  ['passes lost', rows => mean(rows.map(row => row.passesLost)), 1],
  ['s behind winner', rows => mean(rows.filter(row => row.finished && row.time !== null).map(row => row.time! - row.winner!)), 1],
  ['gap to car ahead at flag (s)', rows => mean(rows.filter(row => row.ahead !== null && row.place > 1).map(row => row.ahead!)), 1],
  ['share of race within 1 s of a rival', rows => mean(rows.map(row => row.battleTicks / row.ticks)), 0, true],
];
console.log(`| Measure | ${kinds.join(' | ')} |\n| --- | ${kinds.map(() => '---').join(' | ')} |`);
for (const [name, f, digits, percent] of metrics) console.log(`| ${name} | ${kinds.map(kind => cell(pick(before, undefined, kind)!, pick(after, undefined, kind), f, digits, percent)).join(' | ')} |`);

console.log(`\n### The field's race, by chapter (all players)\n`);
const field: [string, (rows: Row[]) => number, number, boolean?][] = [
  ['overtakes', rows => mean(rows.map(row => row.overtakes)), 1],
  ['after 20 s', rows => mean(rows.filter(row => row.racingOvertakes !== undefined).map(row => row.racingOvertakes!)), 1],
  ['AI-on-AI', rows => mean(rows.map(row => row.aiOvertakes)), 1],
  ['lead changes', rows => mean(rows.map(row => row.leadChanges)), 1],
  ['P1-P2 (s)', rows => mean(rows.filter(row => row.top2 !== null).map(row => row.top2!)), 2],
  ['P1-P2 < 1 s', rows => mean(rows.filter(row => row.top2 !== null).map(row => Number(row.top2! < 1))), 0, true],
  ['first to last (s)', rows => mean(rows.map(row => row.spread)), 1],
  ['AI hits > 6 m/s', rows => mean(rows.map(row => row.aiHits)), 1],
  ['AI mistakes', rows => mean(rows.filter(row => row.aiMistakes !== undefined).map(row => row.aiMistakes!)), 1],
  ['AI defences', rows => mean(rows.filter(row => row.aiDefences !== undefined).map(row => row.aiDefences!)), 1],
];
console.log(`| Chapter | ${field.map(([name]) => name).join(' | ')} |\n| --- | ${field.map(() => '---').join(' | ')} |`);
for (const chapter of chapters) console.log(`| ${label(chapter)} | ${field.map(([, f, digits, percent]) => cell(pick(before, chapter)!, pick(after, chapter), f, digits, percent)).join(' | ')} |`);
console.log(`| **all** | ${field.map(([, f, digits, percent]) => cell(before, after, f, digits, percent)).join(' | ')} |`);
console.log(`\nRaces: ${before.length}${after ? ` → ${after.length}` : ''}.`);
