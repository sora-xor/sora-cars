// Horizontal sections of the neck in metres. The taller, forward end
// lives inside the jaw. The two ends are buried under the head and coat,
// so neither needs a cap that would bias the normals at the joins.
type Section = [number, number, number, number, number];

// Y, half width, half depth, forward displacement, local occlusion.
const close: Section[] = [
  [1.380, .086, .065, .004, .41],
  [1.396, .077, .062, .006, .62],
  [1.408, .069, .059, .008, .77],
  [1.418, .062, .056, .009, .83],
  [1.431, .055, .053, .011, .86],
  [1.443, .051, .051, .012, .84],
  [1.453, .049, .051, .013, .78],
  [1.464, .049, .053, .015, .71],
  [1.477, .051, .054, .016, .61],
  [1.493, .053, .054, .018, .52],
  [1.515, .055, .054, .022, .41],
  // The underside of the skull rises sharply behind the ear. Turn
  // inward *inside* that shell, above the shortest of the haircuts.
  [1.529, .054, .052, .022, .34],
  [1.545, .049, .044, .024, .30],
];

// Preserve the 16-bit far batch. These are the corresponding sections,
// so changing between a coat and its close fit keeps the same profile.
const street = [close[0]!, close[2]!, close[5]!, close[8]!, close[12]!];
export const neckSections = (fine: boolean) => fine ? close : street;

// The registered skull and throat are drawn in separate batches. Give
// the two surfaces a common tangent along the jaw, before the turn and
// nod. At 53 mm from the pivot, the join runs from 1.459 m under the
// chin to 1.490 m at the angle, then rises more sharply to 1.528 m
// behind the ear. Stay clear of the shirt collar, lip and outer cheek.
// No extra attributes on the distant crowd.
export const JAW_NORMAL = /* glsl */ `
    float jawContact = 0.;
    if (position.y > 1.434 && position.y < 1.55 &&
        (reliefSurface || (garment.w == 19. && joint != 4. && abs(position.x) < .09))) {
      vec2 radial = position.xz - vec2(0.,.016);
      float radius = length(radial);
      vec2 axis = radial / max(.001,radius);
      float around = 1. - axis.y;
      float joinY = 1.459 + .029 * smoothstep(-.06,1.05,around)
          + .04 * smoothstep(.9,1.64,around);
      // A full band covers the space between adjacent throat rings.
      // Taper further up the cheek than down the throat, preserving
      // the highlight along the cord from ear to clavicle.
      float above = position.y - joinY;
      jawContact = 1. - smoothstep(.010,above > 0. ? .038 : .033,abs(above));
      // A turned jaw extends past the radius of the throat beneath
      // the ear. Let the contact follow it, easing the normal back
      // to the upright throat on the posterior side of the muscle.
      float side = 1. - smoothstep(.32,.93,axis.y);
      jawContact *= 1. - smoothstep(.008,.024 + .005*side,abs(radius - .053));
      vec3 tangentNormal = normalize(vec3(axis.x,-.14 - .43*max(0.,axis.y),.91*axis.y-.067));
      objectNormal = normalize(mix(objectNormal,tangentNormal,.94*jawContact));
    }
`;

// Follow the two sternomastoid muscles as they travel from the front
// of the collarbone around to the base of the skull behind each ear.
// Work from a periodic ring coordinate. The same coordinates are also
// carried into the skin material when the spectator turns their head.
export function fitThroat(points: number[], uv: number[], first: number, slim: boolean) {
  for (let k = first; k < points.length; k += 3) {
    const dx = 2 * uv[k]! - 1, dz = uv[k+2]!;
    const y = points[k+1]!;
    const t = Math.max(0, Math.min(1, (y - 1.397) / .106));
    const u = Math.atan2(Math.abs(dx), dz);
    const slope = u - (.28 + 1.44 * t);
    const muscle = Math.exp(-10 * slope * slope);
    const hollow = Math.exp(-16 * (slope + .44) ** 2);
    const span = 4 * t * (1 - t);
    const turn = (.0039 * muscle - .0019 * hollow - (slim ? .0028 : 0)) * span;
    const throat = Math.exp(-((y - 1.441) ** 2) / .000099 - 9 * u * u);
    // A softer, longer transition into the digastric beneath the chin.
    const chin = Math.max(0, dz) ** 3 * (1 - Math.cos(Math.PI * t)) * .5;
    // Continue the nape under the occiput, with a short hollow above
    // the collar and a fuller attachment under the hair as it turns.
    const nape = Math.max(0, -dz) ** 1.5;
    const crown = Math.max(0, Math.min(1, (y - 1.5) / .015));
    const occiput = nape * t * t * (.012 + .008 * crown);
    // Behind the angle of the jaw the neck broadens under the ear.
    // Keep the lower attachment and the fitted shirt opening fixed.
    const insertion = Math.exp(-((y - 1.482) ** 2) / .00056 - 3.6 * (u - 1.48) ** 2);
    points[k] += dx * (turn + .0034 * insertion);
    points[k+1] += .010 * dx * dx * t - .003 * chin;
    points[k+2] += dz * turn + (slim ? .0013 : .0038) * throat + .004 * chin - occiput;
  }
}
