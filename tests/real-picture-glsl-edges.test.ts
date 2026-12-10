import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

/** GLSL ES leaves smoothstep(e0, e1, x) undefined when e0 >= e1: every call with two literal edges must have them in order. */
function reversedSmoothsteps(source: string): string[] {
  const found: string[] = [];
  const literal = /^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/;
  for (let at = source.indexOf('smoothstep('); at >= 0; at = source.indexOf('smoothstep(', at + 1)) {
    const args: string[] = [];
    let depth = 0, current = '', end = at + 'smoothstep('.length;
    for (; end < source.length; end++) {
      const c = source[end]!;
      if (c === ')' && depth === 0) break;
      if (c === '(') depth++;
      if (c === ')') depth--;
      if (c === ',' && depth === 0) { args.push(current.trim()); current = ''; } else current += c;
    }
    args.push(current.trim());
    if (args.length === 3 && literal.test(args[0]!) && literal.test(args[1]!) && Number(args[0]) >= Number(args[1])) {
      found.push(`line ${source.slice(0, at).split('\n').length}: smoothstep(${args.join(', ')})`);
    }
  }
  return found;
}

test('round 26 review #19: no real-picture shader calls smoothstep with reversed literal edges', () => {
  assert.deepEqual(reversedSmoothsteps('a = smoothstep(.2, -.02, y); b = 1. - smoothstep(-.02, .2, y);'), ['line 1: smoothstep(.2, -.02, y)']);
  const dir = join(import.meta.dirname, '../src/game/three/real');
  const reversed = readdirSync(dir).filter(name => name.endsWith('.ts'))
    .flatMap(name => reversedSmoothsteps(readFileSync(join(dir, name), 'utf8')).map(call => `real/${name} ${call}`));
  assert.deepEqual(reversed, []);
});
