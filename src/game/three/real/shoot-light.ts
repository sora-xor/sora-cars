import grove from './yamanami.json';
import exposure from './shoot-light.json';

// The Blender bake records sky visibility and the mean unoccluded direction
// per leaf fan. The atlas already includes a little shade within each spray.
// Preserve the average exposure of the species and the gaps between boughs.
type Study = keyof typeof exposure;
const mean: Record<Study, number> = { maple: 19, oak: 22, beech: 23, sugi: 38, sugiYoung: 38, sugiOld: 37 };

export function shootLight(study: Study, index: number) {
  const [sky, x, y, z] = exposure[study][index];
  const middle = mean[study];
  return {
    light: Math.max(.61, Math.min(1.47, 1 + .83 * (sky / middle - 1))),
    x: x * .01, y: y * .01, z: z * .01,
  };
}

// For street trees with their own skeleton, project a reference crown into
// 16 directions and eight height bands. Fill a sparse band from neighbouring
// boughs, wrapping the angle. This lookup happens only at template creation.
const cache = new Map<Study, Float32Array>();
const bins = 16, levels = 8;
function profile(study: Study) {
  const previous = cache.get(study);
  if (previous) return previous;
  const fans = grove[study].fans;
  const base = Math.min(...fans.map(v => v[1])), tall = Math.max(...fans.map(v => v[1])) - base;
  const samples = fans.map(([x,h,z], i) => ({
    a: Math.atan2(z,x) * bins / (2*Math.PI),
    y: (h-base) / tall * (levels-1),
    light: shootLight(study, i).light,
  }));
  const data = new Float32Array(levels * bins);
  for (let j=0; j<levels; j++) for (let i=0; i<bins; i++) {
    let weight = 0, value = 0;
    for (const sample of samples) {
      const d = Math.abs(sample.a - i);
      const delta = Math.min(d, Math.abs(d-bins));
      const w = 1 / (.26 + delta*delta + 1.8*(sample.y-j)**2)**2;
      value += w*sample.light;
      weight += w;
    }
    data[j*bins+i] = value / weight;
  }
  cache.set(study, data);
  return data;
}

export function crownSky(study: Study, height: number, angle: number) {
  const data = profile(study);
  const y = Math.min(1, Math.max(0, height))*(levels-1);
  const j = Math.min(levels-2, Math.floor(y));
  const a = angle*bins/(2*Math.PI), i = Math.floor(a);
  const row = (n: number) => (1-a+i)*data[n*bins+(i & 15)] + (a-i)*data[n*bins+((i+1) & 15)];
  return (1-y+j)*row(j) + (y-j)*row(j+1);
}
