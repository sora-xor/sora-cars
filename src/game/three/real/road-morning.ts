import { CHERRY_SHADE } from './road-cherries';
import { PASS_KEY_AZIMUTH, PASS_SUN } from './sunrise';
import { poseAt } from '../period-city/layout';
import { MARK_BUCKET, type RoadPlanInput } from './road-marks';

/** Convert the pass key from a world azimuth to a bearing from the road's
 * +Z axis. Store it and the openness of the verge in the crossing row's
 * unused GBA channels. The shader interpolates them along the bends. */
export function bakeMorningVerge(table: Float32Array, buckets: number, input: Omit<RoadPlanInput, 'oneWay'>, sun = PASS_KEY_AZIMUTH - Math.PI / 2): void {
  const { course, districtAt, bridges } = input;
  const density = (p: number, side: -1 | 1) => {
    const d = districtAt?.(p, side);
    return d === 'forest' ? 1 : d === 'park' || d === 'moat' ? .86 : d === 'pond' ? .68 : d === 'rural' ? .48 : 0;
  };
  for (let i = 0; i < buckets; i++) {
    const p = i * MARK_BUCKET;
    const angle = poseAt(course, p).heading + sun;
    const bridge = bridges.some(b => Math.abs(b.p - p) < (b.half ?? 11) + 8);
    table[i * 4 + 1] = Math.sin(angle);
    table[i * 4 + 2] = Math.cos(angle);
    table[i * 4 + 3] = bridge ? 0 : Math.max(density(p, -1), density(p, 1));
  }
}

/** Filter branch sprays in ground metres. The pass uses the planted cherry
 * silhouettes. The Street verges use a regular twelve-metre line of trunks. */
export const MORNING_VERGE = /* glsl */ `
${CHERRY_SHADE}
vec2 soraMorningLight = vec2(0.);
float soraAwning = 0.;

// Radiance from the disc in the eastern saddle. It is at a different
// bearing from the broad key used for the main directional shadow map.
// Evaluate the GGX lobe of the worn aggregate on the actual bank of the
// road. Its Fresnel rise is most visible down the two polished tyre paths.
vec3 soraMorningNormal = vec3(0.,1.,0.);
vec3 soraMorningStone(vec3 toward, float roughness, float polish) {
  const vec3 sun = vec3(${PASS_SUN.x},${PASS_SUN.y},${PASS_SUN.z});
  vec3 h = sun - toward;
  h *= inversesqrt(max(.0001,dot(h,h)));
  float nv = clamp(dot(soraMorningNormal,-toward),.002,1.);
  float nl = clamp(dot(soraMorningNormal,sun),0.,1.);
  float nh = clamp(dot(soraMorningNormal,h),0.,1.);
  float vh = clamp(dot(-toward,h),0.,1.);
  float alpha = clamp(roughness*roughness - .075*polish,.205,.46);
  float a2 = alpha * alpha;
  float d = 1. + (a2 - 1.) * nh * nh;
  float distribution = a2 / (3.141593 * d * d);
  float masking = .5 / (nl * mix(nv,1.,alpha) + nv * mix(nl,1.,alpha));
  float fresnel = .04 + .96 * pow(1. - vh,5.);
  float reflectedSun = nl * fresnel * distribution * masking;
  // The clear strip above each roof illuminates the edges of the lane
  // even after the shadow crosses it. A rust-red fascia reflects a little
  // of the sun down onto the shaded road, falling off past the kerb.
  float side = smoothstep(.05,.54,abs(toward.x*sun.z - toward.z*sun.x));
  float upper = sqrt(soraAwning) * soraMorningLight.y;
  float frontage = (.31 + .69*side) * soraAwning + .4 * upper;
  vec3 bounce = vec3(.045,.029,.018) * frontage;
  return bounce + vec3(.38,.235,.125) * reflectedSun * soraMorningLight.x;
}
float soraMapleLight = 0.;
float soraDryPass = 0.;
vec2 soraMorningDapple(vec2 road, float halfRoad, float footprint, vec2 coarse, vec2 wash, vec2 flecks) {
  float knot = clamp(road.y / 16., 0., soraRealCrossingBuckets - 1.);
  vec3 site = mix(texelFetch(soraRealCrossings, ivec2(int(knot), 0), 0).gba,
    texelFetch(soraRealCrossings, ivec2(int(min(knot + 1., soraRealCrossingBuckets - 1.)), 0), 0).gba, fract(knot));
  float verge = site.z;
  float across = road.x * clamp(site.x * 5., -1., 1.);
  float slope = site.y / max(.26, abs(site.x));
  // Back-project to the near line of trunks. Two forks leave the bole as
  // the shadow spreads away from the trees, then vanish into the crowns.
  float reach = halfRoad + 2.15 + across;
  float base = road.y + reach * slope;
  float t = mod(base, 12.) - 6. + .24 * (wash.x - .5);
  float fork = max(0., reach - 3.4);
  float arm = min(abs(t - fork * .37), abs(t + fork * .61));
  float travel = length(soraRGTravel());
  float aa = .095 + .58 * footprint + .19 * travel;
  float wood = (1. - smoothstep(.12 - aa, .27 + aa, min(abs(t), arm + .086)))
    * smoothstep(.19, .48, abs(site.x)) * (1. - smoothstep(5.2, 8.8, reach));
  // Run the openings along the slant of the rays. Cross-strokes cut leaf
  // edges out of the larger shapes. Fade the small gaps first at speed.
  // Use the world-space bearing here. Rotating progress itself on a bend
  // would shear the noise at longer distances from the starting line.
  vec2 acrossSun = soraMapleLight > 0. || soraTokyo > 0. ? soraMapleBearing : vec2(${Math.sin(PASS_KEY_AZIMUTH)}, ${-Math.cos(PASS_KEY_AZIMUTH)});
  vec2 uv = vec2(dot(soraRealWorld.xz, acrossSun), dot(soraRealWorld.zx, acrossSun * vec2(1., -1.)));
  vec2 branch = soraRGNoiseTex(uv / vec2(.45, 1.85), footprint / .45).xw;
  vec2 spray = soraRGNoiseTex(uv / vec2(.095, .265), footprint / .095).xw;
  float soft = min(.19, .24 * footprint + .04 * travel);
  float leaf = dot(vec4(branch.x, wash.y, spray.x, coarse.y), vec4(.38, .24, .25, .13));
  float gap = smoothstep(.517 - soft, .607 + soft, leaf + .075 * (flecks.y - .5));
  float edge = smoothstep(-.15, .78, -across / halfRoad);
  float dapples = (.074 + .89 * gap + .26 * spray.y * spray.y) * (1. - wood);
  float open = smoothstep(.53, .7, .5 * wash.y + .5 * branch.y);
  if (soraRoadBlossom > .5) {
    vec2 shade = soraCherryShade(road, halfRoad);
    float cover = shade.x;
    float penumbra = smoothstep(.075, .64, cover + .23 * (branch.y - .5));
    float shadow = penumbra * (.68 + .32 * cover) * (1. - .48 * gap);
    // Leave the centre in cool shade between inns. Across the open
    // avenue shafts reach the pavement between successive crowns.
    float beam = smoothstep(.41 - soft, .72 + soft, .56 * branch.x + .44 * wash.y);
    // Only the angular size of the sun and the shutter soften the edge of
    // a roof. A gap between buildings throws one continuous shaft across
    // the street. Reserve the finer, broken silhouette for actual branches.
    float blur = min(.23, .28 * footprint + .11 * travel);
    float eaves = smoothstep(.29 - blur, .71 + blur, shade.y);
    float street = (.78 + .13 * beam + .09 * gap) * (1. - eaves);
    float pools = mix(street, .08 + .31 * beam + .66 * gap, verge);
    return vec2(pools * (1. - .94 * shadow) * (1. - smoothstep(.13, .92, footprint)),
      max(shadow, .78 * eaves * (1. - verge)));
  }
  float gold = mix((.15 + .38 * edge) * open, (.44 + .63 * edge) * dapples, verge);
  return vec2(gold * (1. - .63 * smoothstep(.18, .84, footprint)), verge * max(wood, .44 * (1. - gap)));
}
`;
