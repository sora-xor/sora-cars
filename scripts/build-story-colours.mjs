// Rebuild with node scripts/build-story-colours.mjs. Only pigment statistics
// survive the reduction. The sky, cars and scenery in each frame still move
// and receive light independently.
import { readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';

const size = 9; // Include exact black, middle grey and white.
const luma = (r, g, b) => .213 * r + .715 * g + .072 * b;
const byte = x => Math.round(Math.min(255, Math.max(0, x)));

function pigments(name) {
  const path = name.startsWith('course-') ? 'public/assets/screens/' : 'art/reference/mockups/';
  const {data} = PNG.sync.read(readFileSync(new URL('../' + path + name + '.png', import.meta.url)));
  const bins = new Map();
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i+1], b = data[i+2];
    const key = (r >> 3) * 1024 + (g >> 3) * 32 + (b >> 3);
    if (!bins.has(key)) bins.set(key, {r: 0, g: 0, b: 0, n: 0});
    const bin = bins.get(key);
    bin.r += r; bin.g += g; bin.b += b; bin.n++;
  }
  // Let the small, bright flowers and lamp colours compete with large fields
  // of asphalt. Preserve chroma separately from the value of the paint.
  return [...bins.values()].map(({r,g,b,n}) => {
    const y = luma(r,g,b) / n;
    return { y, r: r / n - y, g: g / n - y, b: b / n - y, mass: Math.sqrt(n) };
  });
}

function cube(name, values, strength, chroma = 1) {
  const samples = [name].flat().flatMap(pigments);
  const rgb = Buffer.alloc(size ** 3 * 3);
  let cursor = 0;
  for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = x * 255 / (size - 1), g = y * 255 / (size - 1), b = z * 255 / (size - 1);
    const l = luma(r,g,b), pos = l * (values.length - 1) / 255, i = Math.min(values.length - 2, Math.floor(pos));
    const value = values[i] + (pos - i) * (values[i+1] - values[i]);
    // A soft neighbourhood in opponent colour space. A small, saturated
    // red reflector must not average into the violet of the road around it.
    let red = 0, green = 0, blue = 0, total = 0;
    for (const p of samples) {
      const dr = r - l - p.r, dg = g - l - p.g, db = b - l - p.b;
      const weight = p.mass * Math.exp(-((dr*dr + dg*dg + db*db) / 1225 + (value - p.y) ** 2 / 752));
      red += p.r * weight; green += p.g * weight; blue += p.b * weight; total += weight;
    }
    const mix = (local, pigment) => byte(value + chroma * ((local - l) * (1 - strength) + strength * pigment / total));
    rgb[cursor++] = mix(r, red);
    rgb[cursor++] = mix(g, green);
    rgb[cursor++] = mix(b, blue);
  }
  return rgb.toString('base64');
}

// Values at equal intervals in display space. Leave enough highlight latitude
// for moving glints while keeping readable detail in the darkest regions.
const cubes = {
  hakone: cube('course-hakone-v2',    [8, 36, 61, 85, 112, 139, 169, 200, 239], .62),
  yokohama: cube('course-yokohama-v1', [22, 47, 68, 90, 114, 140, 169, 201, 238], .77),
  nikko: cube('course-nikko-v2',    [14, 52, 83, 111, 137, 161, 186, 211, 239], .72),
  // Outside the starting town the paintings have deeper cools and stronger
  // colour separation between the foliage and the gold of the low sun.
  forest: cube('hakone-forest-v1',    [3, 21, 46, 72, 103, 138, 173, 210, 245], .58, 1.25),
  cranes: cube('yokohama-cranes-v1',  [5, 25, 50, 76, 105, 143, 176, 211, 242], .56, 1.23),
  cherry: cube('nikko-cherry-v1',     [6, 34, 61, 91, 122, 156, 189, 219, 249], .58, 1.31),
  // The streets share light within a chapter. Include both the shadow side
  // and the lit side of the district when selecting pigments.
  kanda: cube(['kanda-night-l095-v2', 'tokyo-moat-l025-v1', 'tokyo-office-l062-v1'],
    [4, 22, 42, 66, 98, 136, 172, 209, 245], .61, 1.27),
  dusk: cube('tokyo-dusk-l040-v1', [5, 24, 46, 69, 101, 131, 170, 206, 240], .66, 1.26),
  dawn: cube('tokyo-sunrise-l080-v3', [8, 34, 64, 93, 121, 153, 181, 208, 242], .62, 1.26),
  kyoto: cube(['kyoto-shijo-gion-l262-v1', 'kyoto-heian-torii-l453-v2'],
    [6, 27, 49, 77, 111, 142, 178, 213, 246], .63, 1.2),
  aizu: cube(['aizu-nanokamachi-l118-v1', 'aizu-castle-moat-l450-v2'],
    [6, 28, 56, 82, 114, 147, 177, 211, 244], .66, 1.23),
  nara: cube(['nara-sanjo-l050-v3', 'nara-sarusawa-l185-v3', 'nara-park-l600-v2', 'nara-wakakusa-l950-v3'],
    [10, 38, 67, 98, 130, 162, 189, 217, 244], .66, 1.25),
  iroha: cube(['irohazaka-maples-l450-v2', 'irohazaka-bends-l300-v2'],
    [8, 32, 65, 95, 126, 157, 183, 209, 240], .65, 1.23),
};
writeFileSync(new URL('../src/game/three/real/story-colours.json', import.meta.url), JSON.stringify({size, cubes}, null, 2) + '\n');
