/**
 * The same indexed batch carries the wet and dry outfits. Layers 24–27
 * use the existing garment coordinates so folded umbrellas need no draw
 * and open ones share their wearer's shadow and walk cycle.
 */
export const CANOPY = 24, YUKATA = 25, INDIGO = 26, MAIKO = 27;

// Horizontal distance to the shaft, height above the feet. Oiled paper
// stretches almost straight across its many bamboo ribs. Nylon pulls
// into a deeper dome on eight spring steel ribs.
const paper = [[.526, 1.803], [.304, 1.902], [.005, 1.998]] as const;
const nylon = [[.533, 1.777], [.435, 1.896], [.26, 1.974], [.005, 2.006]] as const;

export function umbrella(vertices: number[], indices: number[], colors: number[], garment: number[], pattern: number[],
  traditional: boolean, woman: boolean, vinyl: boolean) {
  const profile = traditional ? paper : nylon;
  const ribs = traditional ? 24 : 8, segments = 24;
  for (let ring = 0; ring < profile.length; ring++) {
    const [radius, height] = profile[ring];
    // Split the seam so the last panel joins the first without dragging
    // an entire canopy's worth of rib lines across a single triangle.
    for (let i = 0; i <= segments; i++) {
      const a = i * (2 * Math.PI / segments), rib = i * ribs / segments;
      const sewn = !Number.isInteger(rib) && ring < profile.length - 1;
      const d = radius * (sewn ? .955 : 1);
      const x = d * Math.sin(a), z = d * Math.cos(a);
      const y = height + (sewn ? ring === 0 ? .019 : -.008 : 0);
      const shade = traditional ? 1 : sewn ? .93 : .76;
      // Tip the whole canopy away from the hand. Keep the peak at the
      // ferrule and pitch the hem down behind the head.
      vertices.push(.034 + x, y + .096 * x + .166 * z, .018 + z);
      colors.push(shade, shade, shade);
      garment.push(0, traditional ? .43 : vinyl ? .23 : .34, 0, CANOPY);
      pattern.push(rib, radius / profile[0][0], traditional ? woman ? 3 : 2 : vinyl ? 1 : 0);
      if (ring && i) {
        const v = vertices.length / 3 - 1, below = v - segments - 1;
        indices.push(below - 1, below, v - 1, below, v, v - 1);
      }
    }
  }
}

// The women's printed cottons: crimson, indigo, plum, moss, teal, persimmon, dove and midnight blue. The shader reads the
// bolt from the wearer's height, so kimonoHeight moves a height by under two per cent to put a chosen bolt on it.
export const KIMONO_BOLTS = ['.454,.068,.061', '.117,.151,.314', '.28,.083,.148', '.138,.168,.081', '.059,.172,.183',
  '.405,.168,.062', '.236,.204,.262', '.034,.051,.126'] as const;
const KIMONO_TURN = 31.7;
/** The bolt worn at a drawn height (the walker's matrix scale). */
export const kimonoBolt = (height: number) => Math.floor((KIMONO_TURN * height - Math.floor(KIMONO_TURN * height)) * KIMONO_BOLTS.length);
/** The nearest height to `height` that wears `bolt`. */
export function kimonoHeight(height: number, bolt: number): number {
  const middle = (bolt + .5) / KIMONO_BOLTS.length;
  return (Math.round(KIMONO_TURN * height - middle) + middle) / KIMONO_TURN;
}

// Colours are linear, chosen once per outfit from the wearer's stable
// height. A coat and its umbrella come from separate bolts of cloth.
export const RAINWEAR_DYE = /* glsl */ `
if (garment.w == ${CANOPY}.) {
  float bolt = fract(47.1 * length(batchingMatrix[1].xyz));
  vec3 shade = bolt < .47 ? vec3(.024,.039,.076) : bolt < .71 ? vec3(.196,.036,.046) : vec3(.041,.085,.097);
  if (pattern.z == 1.) shade = mix(vec3(.12,.159,.19), vec3(.32,.29,.23), bolt);
  if (pattern.z == 2.) shade = bolt < .51 ? vec3(.06,.095,.14) : vec3(.31,.184,.079);
  if (pattern.z == 3.) shade = bolt < .64 ? vec3(.58,.058,.055) : vec3(.49,.136,.125);
  vColor.rgb *= shade;
} else if (garment.w >= ${YUKATA}. && garment.w <= ${MAIKO}.) {
  float dyeLot = fract(${KIMONO_TURN} * length(batchingMatrix[1].xyz));
  vec3 cotton = ${KIMONO_BOLTS.map((dye, i) => i === KIMONO_BOLTS.length - 1 ? `vec3(${dye})` : `dyeLot < ${((i + 1) / KIMONO_BOLTS.length).toFixed(3)} ? vec3(${dye}) : `).join('')};
  if (garment.w == ${INDIGO}.) cotton = mix(vec3(.033,.052,.091), vec3(.211,.286,.317), dyeLot);
  if (garment.w == ${MAIKO}.) cotton = vec3(.408,.044,.04);
  vCut.z = color.r; // Undyed cotton carries the cavity bake in all three channels.
  vColor.rgb *= cotton;
}
`;

export const RAINWEAR_FINISH = /* glsl */ `
if (layer == ${CANOPY}.) {
  // Integrate a spoke's width over a fragment. Keep the binding on the
  // hem dark even when the ribs disappear into the distant silhouette.
  bool paper = panel.z > 1.5;
  vec2 aa = max(vec2(.001), footprint * .5);
  float seam = abs(fract(panel.x + .5) - .5);
  float width = paper ? .034 : .015;
  float rib = (1. - smoothstep(width - aa.x, width + aa.x, seam))
    * min(1., width / aa.x) * (1. - smoothstep(.18,.45,aa.x));
  float hem = smoothstep(.968 - aa.y, .968 + aa.y, panel.y);
  float band = 1. - smoothstep(.052 - aa.y, .052 + aa.y, abs(panel.y - .766));
  if (paper) {
    // A pale snake-eye ring is visible through the lacquered paper from
    // below. Light from the shop behind diffuses through the canopy.
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8,.63,.41), band * .88);
    diffuseColor.rgb *= .71 + .29 * smoothstep(.034,.16,panel.y);
  }
  diffuseColor.rgb *= 1. - .71 * max(rib, hem);
  float scatter = paper ? .28 : panel.z > .5 ? .22 : .055;
  totalEmissiveRadiance += diffuseColor.rgb * walkNight * scatter * vec3(1.,.77,.56);
} else if (layer >= ${YUKATA}. && layer <= ${MAIKO}.) {
  // Staggered plum blossom print or an indigo lozenge. Sample the
  // average dye once the repeating motif becomes too fine to resolve.
  vec2 texel = panel.xy * 8.;
  texel.x += .5 * mod(floor(texel.y), 2.);
  vec2 p = fract(texel) - .5;
  float span = max(.018, 4. * max(footprint.x, footprint.y));
  float detail = 1. - smoothstep(.064,.23,span);
  float motif;
  vec3 resist = vec3(.68,.55,.39);
  if (layer == ${INDIGO}.) {
    vec2 q = abs(p);
    float d = abs(q.x + q.y - .306);
    motif = 1. - smoothstep(.046 - span, .046 + span, d);
    float inner = abs(q.x + q.y - .194);
    motif += .67 * detail * (1. - smoothstep(.012-span,.012+span,inner));
    resist = vec3(.43,.51,.56);
  } else {
    // Alternate large and small plum blossoms. Edge bleeding, an
    // interior ring and the stamens drop away before the whole print.
    float bud = mod(dot(floor(texel),vec2(3.,2.)),5.);
    p *= 1.04 + .136 * bud;
    p = mat2(.93969,.34202,-.34202,.93969) * p;
    if (bud > 2.) p = -p;
    float s = dot(p,p);
    float petal = max(p.y, max(.95106 * abs(p.x) + .30902 * p.y, .58779 * abs(p.x) - .80902 * p.y));
    float dist = s - .313 * petal + .004;
    motif = 1. - smoothstep(-.45 * span, .45 * span, dist);
    float vein = 1. - smoothstep(.002,.006,abs(dist+.009));
    float pollen = 1. - smoothstep(.0002,.002,s - .143 * petal + .0046);
    float core = 1. - smoothstep(.0004,.003,s);
    motif *= 1. - detail * (.32 * vein + .65 * pollen);
    resist = mix(resist,vec3(.79,.37,.105),detail * core);
    // Two pointed leaves on opposing corners of the print block.
    vec2 leaf = vec2(abs(p.x)-.25,p.y+.235);
    leaf.y += .63 * leaf.x;
    float sprig = 1. - smoothstep(.069-span,.069+span,abs(leaf.y)+.35*abs(leaf.x));
    motif = max(motif,.44 * detail * sprig);
  }
  motif = mix(motif, .139, smoothstep(.08, .32, span));
  // Baked shadow in the cloth must also reach the undyed motif.
  diffuseColor.rgb = mix(diffuseColor.rgb, resist * vCut.z, motif * .58);
  if (wardrobeReady > .5 && detail > 0.) {
    vec2 yarn = (vec2(73.,687.) + fract(panel.xy * 2.) * vec2(82.,71.)) / 1254.;
    float weave = clamp(textureLod(wardrobeSheet,yarn,0.).g / clothGrey[8] - 1.,-.4,.4);
    diffuseColor.rgb *= 1. + .24 * detail * weave;
    warp = .41 * detail * weave;
  }
}
`;
