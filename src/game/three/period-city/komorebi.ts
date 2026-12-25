import type { IUniform } from 'three';
import { bakedEnamel } from './baked-model';
import type { CityMeshBuilder } from './geometry';
import { hashInts, type PeriodLot } from './layout';

export type Joinery = 'ranma' | 'degoshi';

/** The white pigment in the asset is a stain mask on the posts and
 * lattice. Use the same finish on adjacent bays, including the two halves
 * of a post. The copper, paper and stoneware keep their own reflectance. */
const stains = ['#7d4835', '#ac6238', '#854c2b', '#542e28', '#a2674a'] as const;
export const stain = (lot: PeriodLot) => stains[(lot.seed >>> 6) % stains.length]!;

/** Set a projecting bay into an existing opening. Its coping reaches .42 m
 * forward of the back board, just behind the rolled sunshade. */
export function displayBay(b: CityMeshBuilder, lot: PeriodLot, left: number, pitch: number, i: number,
  count: number, dining: number, seed: number): boolean {
  if (!b.joinery || lot.row !== 1 || pitch < 1.81 || pitch > 2.92 || i === dining || b.frontage?.hasKoshi(lot)) return false;
  // One flower arrangement per house. Keep the old paper behind the blind,
  // and avoid the planter on the corner. No changes to the lot's RNG.
  const blind = lot.district === 'nikko' ? (seed % 3 !== 1 ? seed % count : -1) : (seed % 3 === 0 ? 0 : -1);
  const start = (seed >>> 6) % count;
  for (let j = 0; j < count; j++) {
    const bay = (start + j) % count;
    if (bay === dining || bay === blind) continue;
    return i === bay && b.joinery('degoshi', left + pitch / 2, 3.362, -.165, (pitch - .11) / 2.2, 1, stain(lot));
  }
  return false;
}

/** Match the cap centres of innRailing. The open lintel sits on the
 * posts, outside the hanging screens and dining tables, below the eave.
 * Keep both ends clear for the inn blade and the downpipe. */
export function innTransom(b: CityMeshBuilder, lot: PeriodLot, floor: number, y: number, bays: number, deep: number) {
  if (!b.joinery || lot.row !== 1 || floor > 2 || bays < 4 || lot.clearance < 2.49) return;
  const selected = hashInts(lot.seed, 1986, 103) >>> 0;
  // A short gallery above the entrance, or a full run on the principal floor.
  if (floor === 2 && (selected & 1) === 0) return;
  const width = lot.width - .14, pitch = width / bays;
  const span = (selected & 2) && floor === 1 ? bays - 2 : Math.min(bays - 2, 2 + selected % 3);
  const first = 1 + ((selected >>> 3) % (bays - 1 - span));
  for (let i = first; i < first + span; i++) {
    b.joinery('ranma', (i + .5) * pitch - width / 2, y + .991, -deep + .05, pitch / 2.6, 1, stain(lot));
  }
}

export function timberFinish(night: IUniform<number>) {
  const material = bakedEnamel(night);
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.name = 'Komorebi / joinery';
  material.customProgramCacheKey = () => key + ':komorebi';
  material.onBeforeCompile = function(shader, renderer) {
    compile.call(this, shader, renderer);
    // The photographed courses (real/photo-course.ts) light bare wood from the lamps that are there: transoms and
    // slats share this material but hold no pendant, and glowed white beside the boards next to them.
    const aged = 'soraTimberAge' in shader.uniforms;
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', `
      // The high pendant transmits warm light through the paper. Allow
      // for the dark rails at its edges, even at grazing angles.
      vec3 toBulb = vHull - vec3(-.146, 1.155, -.18);
      float falloff = 1. / (.37 + dot(toBulb,toBulb));
      if (vFinish.z > .8) {
        vec2 edge = abs(vec2((abs(vHull.x)-.73)*3.22, (vHull.y-.89)*1.95));
        float shade = 1. - .35 * smoothstep(.73,1.,max(edge.x,edge.y));
        float fibre = salt(floor(vHull.xy*460.))-.5;
        float weight = 1.-smoothstep(.002,.007,fwidth(vHull.x)+fwidth(vHull.y));
        totalEmissiveRadiance *= vec3(1.,.82,.64) * (.46 + .69 * falloff) *
          (shade + .13 * fibre * weight);
      } else {
        // A glancing edge on the raised grain. Use the rough sawn and
        // planed stock's individual finishes to orient the grain.
        vec2 grain = vHull.xy + vHull.zz;
        if (vFinish.y > .455 && vFinish.y < .49) grain = grain.yx;
        float bands = grain.x*608. + 1.3*sin(14.*grain.x + grain.y*6.);
        float wood = 1. - smoothstep(1.15,4.1,fwidth(bands));
        if (vFinish.x < .06 && vFinish.y < .63) {
          float streak = (sin(bands)+.52*sin(bands*.48+2.)) * wood;
          diffuseColor.rgb *= 1. + .092*streak;
          roughnessFactor += .048*streak;
        }
        // The lantern is recessed behind two runners. Light falls away
        // across the sill. On the lintel the nearest source is the room.
        float reflected = mix(.59,1.,dusk) * (.155 + .35*falloff);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.,.61,.27) * reflected${aged ? ' * (1. - .72 * soraTimberAge)' : ''};
      }
      #include <lights_physical_fragment>
    `);
  };
  return material;
}
