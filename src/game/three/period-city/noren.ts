import { norenIndex, norenPrint, norenWidth } from './awnings';
import drape from './generated/noren.json';
import { type CityMeshBuilder, type Vec3, REAL_CLOTH_PATTERN } from './geometry';
import { paintedQuad } from './painted-shops';

// The three dark slits in the padded inn tile. Keep its crest across the
// middle seam. A station print instead has one equal bay for each kana.
const INN_SEAMS = [0, .28, .56, .795, 1];

/** A short rod on two brackets above a station concession. The face of
 * the counter is at z. All dimensions are local to the platform. */
export function counterNoren(b: CityMeshBuilder, x: number, top: number, z: number, word: 'そば' | '甘味'): void {
  const design = norenIndex(word);
  b.tint('#55341d').box('metal', x - 1.05, x + 1.05, top, top + .034, z - .132, z - .098);
  for (const side of [-1, 1]) {
    const hook = x + side * .98;
    b.tint('#6f5035').box('metal', hook - .018, hook + .018, top - .01, top + .044, z - .14, z + .012, 'k');
  }
  b.tint(word === 'そば' ? '#26396a' : '#922e33');
  hangNoren(b, x, 1.84, top - .73, top, z - .135, design, design);
}

function normal(a: Vec3, b: Vec3, c: Vec3, d: Vec3): Vec3 {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  const u = d[0] - c[0], v = d[1] - c[1], w = d[2] - c[2];
  const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
  const length = Math.hypot(nx, ny, nz);
  return [nx / length, ny / length, nz / length];
}

/** Real picture. The caller supplies a rod, tint and print. A dyer's two
 * panels, sampled in art/noren/build.py, hang by short folded ties. Their
 * outer corners tuck back, leaving a widening opening at the parting.
 * No backing plane. A passer-by sees the actual door through the gap. */
export function hangNoren(b: CityMeshBuilder, cx: number, width: number, bottom: number, top: number,
  z: number, seed: number, design: number | 'inn' | 'plain'): void {
  if (b.mute) return;
  const { pattern, print } = b;
  const sign = typeof design === 'number';
  const material = sign ? 'awning' : design === 'inn' ? 'painted' : 'wall';
  const count = sign ? Math.round(norenWidth(design) / drape.width) : INN_SEAMS.length - 1;
  const [u0, v0, u1, v1] = sign ? norenPrint(design) : print;
  const span = width / count, head = top - .048, height = head - bottom;
  const gain = (.78 + .04 * (seed & 7)) * Math.min(1.25, height / drape.height);
  b.pattern = REAL_CLOTH_PATTERN;
  for (let i = 0; i < count; i++) {
    const start = sign ? i / count : INN_SEAMS[i]!;
    const end = sign ? (i + 1) / count : INN_SEAMS[i + 1]!;
    // Crop the painted gap at the inn. The awning print already has alpha.
    const lo = start + (!sign && i ? .019 : 0);
    const hi = end - (!sign && i < count - 1 ? .019 : 0);
    const samples = drape.panels[i % 2]!;
    const cols = samples[0]!.length - 1, rows = samples.length - 1;
    const left = cx + width / 2 - i * span;
    // Metres in the street frame. Blender +X runs to the viewer's right.
    const grid = samples.map((row, j) => row.map(([dx, dy, dz], k): Vec3 => {
      const d = drape.drop[j]!, u = k / cols;
      // At an adjoining pair of panels take in the hem just enough that
      // their outside corners never overlap, even on a narrow doorway.
      const turn = (.004 + .014 * d * d) * (1 - 2 * u);
      return [left - u * span - dx * .001 - turn, head - d * height + dy * .001, z - dz * .001 * gain];
    }));
    const normals = grid.map((row, j) => row.map((p, k) =>
      normal(grid[j - 1]?.[k] ?? p, grid[j + 1]?.[k] ?? p, row[k - 1] ?? p, row[k + 1] ?? p)));
    for (let j = 0; j < rows; j++) for (let k = 0; k < cols; k++) {
      const l = lo + (hi - lo) * k / cols, r = lo + (hi - lo) * (k + 1) / cols;
      const bot = 1 - drape.drop[j + 1]!, high = 1 - drape.drop[j]!;
      const points = [grid[j+1]![k]!, grid[j+1]![k+1]!, grid[j]![k+1]!, grid[j]![k]!];
      if (material === 'painted') {
        paintedQuad(b, 'noren', points, [0, 0, -1], 1.21, [l, bot, r, high]);
      } else {
        if (sign) b.print = [u0 + (u1 - u0) * l, v0 + (v1 - v0) * bot, u0 + (u1 - u0) * r, v0 + (v1 - v0) * high];
        b.face(material, points, [0, 0, -1]);
      }
      b.smoothPaper(material, normals[j+1]![k]!, normals[j+1]![k+1]!, normals[j]![k+1]!, normals[j]![k]!);
    }
    if (sign) b.print = [u0, v1 - .08 * (v1 - v0), u0 + .04 * (u1 - u0), v1];
    for (const u of [.105, .5, .895]) {
      const x = left - span * u;
      b.front(sign ? 'awning' : 'wall', x - .023, x + .023, head - .045, top + .025, z - .004);
    }
  }
  b.pattern = pattern;
  b.print = print;
}
