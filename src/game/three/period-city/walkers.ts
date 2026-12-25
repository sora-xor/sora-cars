import * as THREE from 'three';
import { prepareWalkerDetail, walkerBatch } from './walker-detail';
import { fitThroat, JAW_NORMAL, neckSections } from './neck';
import { SHOE_TRAVEL } from './footsteps';
import { PedestrianWind, WALKER_SLOTS, WIND_BIT, WIND_POSE } from './pedestrian-wind';
import { pedestrianHeight } from '../real/pavement-crowd';
import { loadOrbits } from './shizuku';
import { irisStudy, skinRelief, skinStudy, streetWardrobe } from '../real/street-portraits';
import { finishWalkers } from '../real/walker-finish';
import { photoCourse } from '../real/photo-course';
import { decorateWorldGi } from '../world-gi';
import { CANOPY, YUKATA, INDIGO, MAIKO, umbrella, RAINWEAR_DYE } from './rainwear';
import { cityCycle, CYCLE_POSE } from './city-cycle';
import { flagGrip } from './flag-grip';
import { cheerMouth } from './cheer-mouth';
import { CHEER_BREATH, CHEERING } from './cheering';
import { FineHair, KINU_SWEEP, loadFilaments } from './kinu';
import { StreetSalon, GROOM_BIT, loadGroom } from './nagisa';
import { StreetPortraits, PORTRAIT_BIT, loadFace } from './hitomi';
import { PORTRAIT_RELIEF, STREET_EXPRESSION, STREET_PROPORTIONS } from './portrait-relief';
import { clubLapel, loadJacket, sewJacket, SUPPORTER_RESERVE } from './kaname';
import { CloseOutfits, sewOutfit, type Outfit } from './stroll';
import { komichiModel } from './komichi-model';
import { cityNight } from './materials';
import { SPRITE_LADDER_ROWS } from './street-sprites';

/**
 * Close pavement figures in the Real picture. Metres, feet at zero, looking
 * along +Z. A suit, a yukata and a school uniform have different silhouettes
 * even from behind. Each wardrobe is built once, then worn by a whole batch.
 * The original cast, animation clock and kerb placements live in people.ts.
 */
const HEIGHT = 1.71;
const SKIN = 0xc48e79, HAIR = 0x251d1c, SHOES = 0x292224, SHIRT = 0xe7e2d7;
const NAVY = 0x293347, CHARCOAL = 0x24252c;
const clothes: Record<string, [number, number]> = {
  salaryman: [NAVY, NAVY], trench: [0xaf9d7c, CHARCOAL], drunk: [0x625855, 0x3f3738],
  'office-lady': [NAVY, NAVY], police: [0x596e89, NAVY], schoolgirl: [SHIRT, NAVY],
  sukeban: [0xebdfd4, 0x29263e], schoolboy: [CHARCOAL, CHARCOAL], bosozoku: [0xe6ded3, 0xe6ded3],
  'bosozoku-black': [CHARCOAL, CHARCOAL], fan: [0x97433c, NAVY], crew: [0x464b56, CHARCOAL],
  obaachan: [0x704859, 0x463d52], housewife: [0xaf7562, 0x574752], youth: [0x843737, 0x3a4556],
  denim: [0x40597c, 0x243347], 'yukata-woman': [0x808ab3, 0x808ab3], 'yukata-man': [0x42546b, 0x42546b],
  dock: [0x4d636c, 0x455464], tourist: [0xa78254, 0x474c55], 'old-man': [0x756e5b, 0x424039],
  maiko: [0xa33836, 0xa33836], shopper: [0xa57169, 0x494559],
};

// A horizontal section of a garment. The final two values move its centre
// fore/aft and across the body. Shade bakes the contact darkening of folds.
type Ring = [y: number, rx: number, rz: number, z?: number, shade?: number, x?: number];

// Half sections of the head in mm. Height, half width and depths from
// the midline out to the temples. Put more vertices at the bridge, lips
// and eyelids, where a smooth change of profile is visible from a car.
const headSections = [
  [1462, 27,  97,  96,  94,  91, 86, 78, 62],
  [1471, 46, 108, 107, 104,  98, 86, 71, 48],
  [1483, 56, 112, 111, 107, 100, 85, 62, 33],
  [1496, 62, 111, 111, 108, 101, 86, 62, 28],
  [1504, 65, 116, 115, 111, 103, 88, 60, 23],
  [1510, 67, 115, 114, 111, 103, 88, 60, 21],
  [1516, 69, 118, 116, 112, 104, 89, 60, 20],
  [1530, 74, 115, 115, 113, 105, 91, 63, 19],
  [1537, 76, 123, 123, 115, 107, 94, 65, 18],
  [1545, 78, 133, 127, 116, 109, 97, 68, 18],
  [1556, 80, 128, 119, 113, 110, 99, 68, 18],
  [1578, 80, 118, 110, 105, 106, 93, 65, 18],
  [1597, 80, 117, 116, 114, 111, 98, 68, 17],
  [1626, 79, 112, 111, 110, 108, 94, 65, 16],
  [1660, 63,  91,  90,  88,  83, 73, 50, 12],
] as const;
const halfHead = [0, 9, 18, 32, 52, 69, 80, 53, 0];

// These variations use the same pattern, rig and tailoring as their
// base outfits. The remaining three cloth codes identify the dye lots.
const RECOLOURS: Readonly<Record<string, readonly [string, number]>> = {
  denim: ['youth', 5], 'umbrella-denim': ['umbrella-youth', 5],
  'bosozoku-black': ['bosozoku', 6], fan: ['bosozoku', 7],
};
const DYES = SPRITE_LADDER_ROWS.map(row => RECOLOURS[row.name]?.[1] ?? 0);
export const wardrobeDye = (row: number) => DYES[row] ?? 0;

const VISITOR_RED = 0x83423b;
/** Green and half the blue against red, in linear light: what a baked shade leaves alone. The ribbed cuffs are baked a
 * little bluer than the body, so blue counts for less. */
const paintHue = (hex: number) => { const c = new THREE.Color(hex); return `${(c.g / c.r).toFixed(4)},${(.5 * c.b / c.r).toFixed(4)}`; };

/** What people owned in 1986, by a number from 0 to 1 per wearer: beige windbreakers, navy, moss, tobacco, grey,
 * washed denim blue, off-white, and a few in burgundy. `worn` fades each to its own depth. */
const JACKET_LOTS = /* glsl */ `
vec3 jacketOf(float lot, float worn) {
  vec3 cloth = lot < .19 ? vec3(.42,.35,.25) : lot < .35 ? vec3(.052,.066,.11) : lot < .49 ? vec3(.12,.125,.075)
    : lot < .62 ? vec3(.17,.085,.042) : lot < .77 ? vec3(.21,.215,.22) : lot < .87 ? vec3(.11,.19,.29)
    : lot < .94 ? vec3(.55,.52,.46) : vec3(.15,.024,.03);
  return cloth * (.72 + .5 * worn);
}
// The cut carries baked shade in every fold, down to a third of the open cloth, and the street's light then shades the
// same folds again. Twice over, a pale jacket turned blotched like camouflage. Keep about half of the baked part.
#define SORA_COAT_SHADE
float coatShade(float baked) { return walkPhoto > .5 && baked < 1. ? pow(max(baked, .02), .5) : baked; }
`;

function dyeRatio(name: string, part: 0 | 1) {
  const source = new THREE.Color(clothes[RECOLOURS[name]![0]]![part]).toArray();
  return new THREE.Color(clothes[name]![part]).toArray().map((c, i) => (c / source[i]!).toFixed(6)).join(',');
}

// BatchedMesh copies a prepared sphere. Otherwise the first view of each
// garment walks its entire triangle index twice during draw submission.
// Match its indexed box centre and radius exactly, including garments with
// unused vertices under a replacement layer. Visit each fitted vertex once
// per pass while the arrays are still local to the cut.
function wardrobeBounds(geometry: THREE.BufferGeometry) {
  const positions = geometry.getAttribute('position'), used = new Uint8Array(positions.count);
  const indices = geometry.index!.array;
  for (let i = 0; i < indices.length; i++) used[indices[i]!] = 1;
  const point = new THREE.Vector3(), bounds = new THREE.Box3(), sphere = new THREE.Sphere();
  for (let i = 0; i < used.length; i++) if (used[i]) bounds.expandByPoint(point.fromBufferAttribute(positions, i));
  bounds.getCenter(sphere.center);
  let squared = 0;
  for (let i = 0; i < used.length; i++) if (used[i])
    squared = Math.max(squared, sphere.center.distanceToSquared(point.fromBufferAttribute(positions, i)));
  sphere.radius = Math.sqrt(squared);
  return sphere;
}

function wardrobe(name: string, luggage: 'rucksack' | 'camera' | 'none' = 'rucksack', shell?: THREE.BufferGeometry, outfit?: Outfit) {
  const rain = name.startsWith('umbrella-'), cycling = name.startsWith('rider-');
  const signal = name === 'police-signal', cheer = name === 'fan-cheer';
  const role = name.replace(/^rider-/, '').replace(/-(signal|cheer)$/, '').replace(/^umbrella-/, '').replace(/-painted$/, '').replace(/^woman$/, 'shopper');
  const [jacket, trousers] = clothes[role]!;
  const coat = luggage === 'camera' ? 0x526054 : luggage === 'none' ? VISITOR_RED : jacket;
  const kimono = /yukata|maiko/.test(role), sailor = /schoolgirl|sukeban/.test(role);
  const skirt = !cycling && (sailor || /office-lady|obaachan|housewife|shopper/.test(role));
  const woman = skirt || /maiko|yukata-woman|housewife/.test(role), older = /old-man|obaachan/.test(role);
  const cap = /dock|police|crew/.test(role), satchel = !cycling && /school|salaryman|office-lady|shopper/.test(role);
  const suit = /salaryman|office-lady/.test(role), hair = older ? 0x777370 : HAIR;
  // Camera and pack travellers share the same casting row. Give them
  // different age brackets and cuts to separate companions at a glance.
  const mature = /trench|drunk|housewife|dock|police/.test(role) || role === 'tourist' && luggage === 'camera';
  const portrait = (woman ? 56 : 48) + (older ? 6 : mature ? 4 : 0);
  const robe = role === 'maiko' ? MAIKO : woman ? YUKATA : INDIGO;
  const sleeve = kimono ? robe : 8;
  const textile = kimono ? robe : suit || role === 'trench' || role === 'schoolboy' ? 1
    : sailor || woman || role === 'police' ? 2 : /denim|youth|dock/.test(role) ? 3 : 0;
  const hairPatch = older ? 15 : woman ? 13 : mature ? 12 : 14;
  const swept = mature || /salaryman|office-lady/.test(role);
  const pattern: number[] = [];
  const vertices: number[] = [], indices: number[] = [], colors: number[] = [], surface: number[] = [];
  const paint = new THREE.Color();
  function stitch(start: number, sides: number, closeBase = true, closeTop = true) {
    const end = vertices.length / 3 - sides;
    for (let first = start; first < end; first += sides) for (let i = 0; i < sides; i++) {
      const l = first + i, r = first + (i + 1) % sides;
      indices.push(l, r, l + sides, r, r + sides, l + sides);
    }
    for (let i = 1; i < sides - 1; i++) {
      if (closeBase) indices.push(start, start + i + 1, start + i);
      if (closeTop) indices.push(end, end + i, end + i + 1);
    }
  }
  // The sign of a joint is the side. Legs 1, swinging arms 2, tailored hems 3.
  function form(hex: number, x: number, rings: Ring[], joint = 0, sides = 8, rough = .85, dye = false, part = -1, closed = true) {
    paint.setHex(hex);
    const low = rings[0]![0], span = Math.max(.001, rings[rings.length - 1]![0] - low);
    const layer = part === 30 ? 8 : part >= 0 ? part : hex === hair ? hairPatch : hex === SKIN ? 19 : -1;
    const start = vertices.length / 3;
    for (let k = 0; k < rings.length; k++) {
      const [y, w, d, z = 0, shade = 1, offset = 0] = rings[k]!;
      for (let i = 0; i < sides; i++) {
        const a = i * Math.PI * 2 / sides;
        // Lay the pattern on each ring before the elbow or knee bends.
        // The two faces of a jacket meet at the underarm seam.
        const u = layer === 8 ? Math.sin(a - x) : Math.sin(a);
        // Unroll each half of the robe about the side seam. Using the
        // arc keeps the print from stretching across the outer sleeve.
        const cotton = layer >= YUKATA && layer <= MAIKO;
        if (cotton) pattern.push((x ? .071 : .17) * Math.asin(u), y, Math.cos(a));
        else pattern.push(.5 + .5 * u, 1 - (y - low) / span, hex === hair ? 0 : Math.cos(a));
        const fold = joint === 3 && y < .93 && i % 2;
        // Break the circular section where the cloth bunches at elbows,
        // trouser cuffs and the waist. Keep the seams of tailored hems.
        const loose = cotton ? .023 : layer === 8 || layer === 9 ? .041 : layer === 0 || layer === 3 ? .03 : 0;
        const ripple = loose * Math.sin(3 * a + y * 29) * Math.cos(a + y * 11);
        const radius = fold ? .958 : 1 + ripple;
        // The fabric inside a sleeve faces the flank. The coat is shaded
        // along the corresponding seam, even with the arm swinging free.
        const underarm = layer === 8 && Math.abs(joint) === 2 ? Math.max(0, -Math.sign(x) * u)
          : layer >= 0 && layer < 8 && y > .82 ? u ** 6 : 0;
        const contact = underarm * Math.max(0, Math.min(1, (1.35 - y) * 7));
        const px = x + offset + radius * w * Math.sin(a);
        const crease = layer === 9 && i % (sides / 2) === 0 ? .006 : 0;
        const pz = z + (radius * d + crease) * Math.cos(a);
        let rise = 0;
        let light = fold ? shade * .72 : shade * (1 + 2 * ripple) * (1 - .61 * contact);
        // The jaw shelters the shirt collar. The jacket hem hangs
        // over both thighs. Bake these two short-range occluders into
        // the existing vertex paint, including the folded lapels.
        if (joint === 0 && y >= 1.22 && y <= 1.46) {
          const chin = (y - 1.474) ** 2 + px * px + (pz - .061) ** 2;
          light *= 1 - .64 * Math.max(0, 1 - chin / .036);
        }
        if (layer === 9) {
          // Keep the press line and diagonal break above the shoe on
          // the supporters and the distant eight-sided trouser cut.
          const cuff = Math.max(0, 1 - Math.abs(y - .094) / .086);
          rise = cuff * (.016 * Math.cos(a) + .009 * joint * u);
          const seam = Math.max(0, 1 - Math.abs(px) / .076);
          const shadow = Math.max(0, Math.min(1, (y - hem + .24) / .24));
          light *= (1 - .49 * seam) * (1 - .48 * shadow) * (1 + 15 * crease);
        }
        vertices.push(px, y + ripple * .12 + rise, pz);
        if (cotton) colors.push(light, light, light);
        else colors.push(paint.r * light, paint.g * light, paint.b * light);
        surface.push(cycling ? Math.abs(joint) === 1 ? 6 * joint : 7 : joint, rough, cheer ? 2 : dye ? 1 : layer === 8 && textile !== 0 && textile !== 3 ? -1 : 0, part === 30 ? part : layer);
      }
    }
    stitch(start, sides, closed, closed);
  }
  const shoulders = woman ? .14 : .162;
  const hem = kimono ? .116 : role === 'trench' ? .46 : skirt ? .989 : cheer ? .836 : .772;
  const bottom = role === 'sukeban' ? .216 : sailor ? .5 : .392;
  const tunic: Ring[] = [[hem, skirt ? .141 : .186, skirt ? .11 : hem < .6 ? .17 : .125, 0, .64]];
  if (cheer) {
    tunic.push([.862, .183, .13, 0, .84], [.878, .197, .137, 0, .63],
      [.923, .208, .144, 0, .98], [.966, .199, .145, 0, .83]);
  } else if (role === 'tourist' || /youth|denim/.test(role)) {
    tunic.push([hem + .016, .187, .131, 0, .96], [hem + .032, .194, .144, 0, .76]);
  }
  if (hem < .6) tunic.push([.61, .203, .168], [.9, .182, .147, 0, .8]);
  tunic.push([hem > .6 && !cheer ? hem + .053 : 1.02, skirt ? .154 : .194, skirt ? .115 : .142, 0, .9],
    [1.087, woman ? .145 : cheer ? .19 : .175, cheer ? .139 : .12, .001, .84],
    [1.19, shoulders + .023, .133, .006], [1.294, shoulders + .03, .129, -.003, .98],
    [1.353, shoulders + .034, .103, -.009, .97], [1.392, shoulders, .084, -.008, .91],
    [1.42, .087, .07, 0, .59]);
  if (!shell && !outfit?.coat) form(coat, 0, tunic, hem < .6 ? 3 : 0, hem < .6 ? 20 : 12, .88, suit, textile);
  if (skirt && (sailor || outfit?.knit || !outfit?.coat)) {
    form(trousers, 0, [[bottom, .235, .19, 0, .59], [bottom + .02, .235, .187], [.84, .19, .148], [.98, .163, .139, 0, .77],
      [1.022, .157, .135, 0, .63]], 3, sailor ? 28 : 18, .9, suit, 10);
  }
  // A folded collar in front, sailor's broad square collar behind, or an obi.
  if (kimono) {
    // The narrow men's sash sits low on the hips. Tie the broader sash
    // behind the waist with two folds gathered under the binding.
    const obi = role === 'maiko' ? 0xc59444 : woman ? 0x942f36 : 0x262336;
    if (woman && !outfit?.obi) {
      form(obi, 0, [[.98, .197, .151, 0, .71], [1.01, .198, .152], [1.138, .182, .146], [1.15, .18, .144, 0, .75]], 0, 12);
      form(obi, 0, [[.948, .11, .044, -.168, .61], [1.04, .14, .068, -.17],
        [1.065, .121, .062, -.17, .65], [1.126, .147, .067, -.17], [1.157, .135, .054, -.165]]);
      form(0xdfb277, 0, [[1.057, .197, .154, 0, .79], [1.077, .195, .153]], 0, 14);
      form(0xd19a58, 0, [[1.041, .029, .015, .158, .69], [1.071, .041, .021, .161], [1.086, .023, .015, .16]], 0, 6);
    } else if (!outfit?.obi) {
      form(obi, 0, [[.903, .19, .156, 0, .78], [.927, .193, .156], [.99, .2, .151, 0, .87], [1.003, .2, .15]], 0, 12);
    }
    if (!outfit?.coat) {
      // Tuck one lapel underneath the other at the base of the throat.
      form(SHIRT, 0, [[1.29, .018, .009, .123, .74], [1.358, .021, .015, .089, .96, -.047],
        [1.429, .018, .018, .047, .94, -.074]], 0, 6);
      form(SHIRT, 0, [[1.16, .009, .01, .103, .71, -.09], [1.282, .019, .013, .13, .91, -.008],
        [1.353, .023, .015, .093, 1, .043], [1.43, .021, .023, .052, 1, .072]], 0, 6);
    }
  } else if (!outfit?.coat && (suit || sailor || role === 'trench' || role === 'drunk')) {
    form(SHIRT, 0, [[1.217, .012, .016, .13], [1.36, .095, .035, .096], [1.44, .082, .07, .036, .85]]);
    form(sailor ? NAVY : coat, 0, [[sailor ? 1.275 : 1.37, .166, .067, -.097], [1.389, .19, .084, -.066], [1.438, .09, .073, -.029]], 0, 10, .83, suit);
    form(0x842d31, 0, [[1.19, .003, .006, .14], [1.213, .025, .011, .146], [1.36, sailor ? .041 : .014, .015, .135],
      [1.382, .012, .012, .126], [1.406, .023, .017, .116]], 0, 6);
    for (const side of [-1, 1]) {
      form(SHIRT, 0, [[1.36, .004, .006, .135, .79, side * .039], [1.4, .031, .015, .119, .96, side * .052],
        [1.436, .019, .023, .08, .84, side * .057]], 0, 6);
      form(sailor ? NAVY : coat, 0, [[1.24, .014, .012, .136, .7, side * .026], [1.344, .054, .028, .091, .79, side * .096],
        [1.403, .055, .071, .024, .98, side * .113], [1.433, .026, .062, .01, 1, side * .084]], 0, 6, .76, suit);
    }
  }
  if (role === 'trench' && !outfit?.coat) form(0x917d59, 0, [[1.044, .191, .14, 0, .63], [1.098, .182, .131]], 0, 12);
  if (!outfit?.coat && /denim|youth|dock/.test(role)) {
    // Fold the collar down at the front of the work jacket. Keep
    // the outside of the fold raised at the back of the neck.
    const collar = vertices.length / 3;
    form(coat, 0, [[1.393, .113, .097, .003, .55], [1.414, .102, .094, .008, 1.19],
      [1.448, .084, .078, .013, 1.1], [1.451, .067, .066, .014, .39]], 0, 10, .85, false, 3, false);
    for (let v = collar; v < vertices.length / 3; v++) {
      const opening = Math.max(0, vertices[v * 3 + 2]! * 12);
      vertices[v * 3 + 1] -= .05 * opening;
      vertices[v * 3 + 2] += .018 * opening;
    }
  }
  if (role === 'schoolboy' && !outfit?.coat) {
    // 詰襟: the stand collar hooks shut under the chin and shows a few
    // millimetres of its white liner. Without it the tunic is a jumper.
    form(coat, 0, [[1.398, .08, .068, .004, .55], [1.412, .069, .066, .008, .84], [1.442, .062, .064, .013]], 0, 12, .88, suit, textile);
    form(SHIRT, 0, [[1.436, .06, .062, .013, .7], [1.447, .0585, .0605, .013]], 0, 12, .5, false, -1, false);
    // Five brass buttons, each set on the cloth where the chest is.
    for (const [y, front] of [[1, .128], [1.085, .121], [1.17, .136], [1.255, .127], [1.335, .102]] as const)
      form(0x947653, 0, [[y, .011, .009, front - .003], [y + .017, .01, .007, front - .001]], 0, 5, .39);
  }
  if (role === 'tourist') {
    // A folded windbreaker collar and zipper, then either a canvas pack,
    // a film camera on a thin neck strap, or a light jacket on its own.
    if (!outfit?.coat) {
      form(0xd3c9b0, 0, [[1.288, .009, .02, .119, .55], [1.36, .05, .03, .087, .91], [1.388, .068, .037, .07, .8],
        [1.41, .074, .058, .034, .57]], 0, 10, .86, false, 6);
      form(0xa19a88, 0, [[1.396, .07, .067, .028, .48], [1.40, .074, .07, .028, .97],
        [1.411, .073, .07, .023, .86], [1.416, .071, .068, .021, .63]], 0, 10);
      form(0x483d35, 0, [[.775, .006, .008, .145], [1.081, .007, .008, .116], [1.29, .006, .008, .129]]);
      for (const side of [-1, 1]) {
        form(coat, 0, [[1.28, .009, .011, .129, .57, side * .012], [1.372, .04, .031, .081, 1, side * .079],
          [1.417, .043, .061, .04, .88, side * .093], [1.442, .032, .059, .024, .82, side * .078]], 0, 8, .82, false, 8);
      }
    }
    if (luggage === 'rucksack') {
      form(0x584636, 0, [[.88, .115, .067, -.187, .62], [.938, .153, .111, -.189], [1.218, .143, .105, -.172], [1.302, .13, .079, -.152]], 0, 8, .76, false, 11);
      form(0x4d3d2f, 0, [[.96, .092, .04, -.272, .5], [1.069, .102, .05, -.277], [1.087, .098, .049, -.274, .62]]);
      form(0x77634c, 0, [[1.155, .139, .11, -.195, .58], [1.185, .153, .113, -.188], [1.299, .135, .085, -.168]]);
      for (const side of [-1, 1]) {
        form(0x413527, side * .122, [[.948, .016, .014, -.167, .51, side * .015],
          [1.024, .018, .014, -.027, .79, side * .056], [1.125, .019, .014, .065, 1, side * .025],
          [1.21, .024, .013, .099], [1.308, .023, .012, .091], [1.366, .023, .013, .062],
          [1.401, .022, .021, .013], [1.398, .024, .026, -.041]]);
        form(0x9a8162, side * .131, [[1.149, .027, .018, .09, .54], [1.153, .027, .018, .09],
          [1.175, .027, .017, .096], [1.18, .026, .016, .096, .68]], 0, 8, .47);
        form(0x413527, side * .131, [[1.156, .021, .005, .109], [1.172, .021, .005, .113]], 0, 6);
        form(0x413527, side * .121, [[1.231, .02, .015, -.187], [1.34, .02, .015, -.102], [1.397, .023, .021, -.047]]);
      }
    } else if (luggage === 'camera') {
      for (const side of [-1, 1]) form(0x352d29, 0, [[1.082, .007, .009, .155, 1, side * .068],
        [1.32, .007, .009, .12, 1, side * .076], [1.432, .008, .009, .063, 1, side * .094]], 0, 5);
      form(0x252429, 0, [[1.032, .083, .039, .161, .68], [1.111, .083, .041, .161]], 0, 8, .52);
      form(0xbcb6a9, 0, [[1.109, .084, .04, .161], [1.13, .076, .038, .161]], 0, 8, .39);
      form(0x161721, 0, [[1.046, .024, .04, .213], [1.08, .041, .056, .213], [1.108, .024, .041, .213]], 0, 8, .32);
    }
  }
  const throat = vertices.length;
  // Keep the main cast in one 16-bit batch. The separate commuter
  // batch already carries the close coats and the denser silhouettes.
  form(SKIN, 0, neckSections(!!outfit), 0, outfit ? 28 : 10, .77, false, 19, false);
  fitThroat(vertices, pattern, throat, woman);
  // The two angular channels stay continuous. Carry the cast row in
  // the unused integer part of the remaining channel to match the face.
  for (let i = throat + 1; i < vertices.length; i += 3)
    pattern[i] = portrait + .5 * pattern[i]!;
  // A single continuous surface, including the mouth, nose and eyes.
  // The untextured colours also give the face definition during loading.
  const face = vertices.length / 3;
  for (const [height, width, ...profile] of headSections) {
    for (let i = 0; i < 16; i++) {
      const j = Math.min(i, 16 - i), x = halfHead[j]! * width / 80;
      const z = profile[j] ?? profile[6] - width * (j === 7 ? .56 : .91);
      const eye = height === 1578 && j === 3, lip = height === 1510 && j <= 2;
      paint.setHex(eye ? HAIR : lip ? 0xa0584a : SKIN);
      const shade = height < 1470 ? .46 : height < 1483 || j >= 6 ? .76 : .94;
      // The jaw rises towards the ear. Blend out below the cheekbones.
      const jaw = Math.max(0, 1 - (height - 1462) / 75) * (1 - Math.min(1, z / 96) ** 2);
      const angle = (1 - THREE.MathUtils.smoothstep(height, 1462, 1530)) * THREE.MathUtils.smoothstep(x, 28, 65);
      vertices.push((i > 8 ? -x : x) * .001, height * .001 + .016 * jaw + .007 * angle, z * .001);
      colors.push(paint.r * shade, paint.g * shade, paint.b * shade);
      surface.push(cycling ? 7 : 0, .68, cheer ? 2 : 0, portrait);
      pattern.push(0, 0, 0);
    }
  }
  // Cap from the back of the jaw. A triangle fan anchored at the chin
  // would pull that single normal down and leave a vertical dark streak.
  const faceIndex = indices.length;
  stitch(face, 16, false);
  for (let i = 1; i < 15; i++) indices.push(face + 8, face + (9 + i) % 16, face + (8 + i) % 16);
  if (cheer) cheerMouth(face, faceIndex, vertices, indices, colors, surface, pattern);
  // A continuous cut from the nape, around the ears and over the brow.
  // Curl the lower edge inward, then sweep the texture towards the part.
  const bob = woman && !kimono && !older;
  const startHair = vertices.length / 3, part = swept ? 1 : -1;
  const brow = older ? 1.646 : swept ? 1.638 : 1.626;
  const nape = bob ? (sailor ? 1.383 : 1.351) : swept ? 1.493 : 1.473;
  const hairline = [brow, brow - .004, brow - .014, brow - .033, 1.565, bob ? 1.46 : 1.573,
    nape + .046, nape + .031, nape + .015, nape, nape];
  // The third coordinate on the upper cut stores its portrait's
  // normalised position on the 64-cell sheet. A bun has no fringe.
  const fringe = portrait / 64;
  paint.setHex(hair);
  for (const [t, radius] of [[0,.78], [.058,.99], [.30,1.042],
    [.56,1.01], [.74,.88], [.88,.7], [.962,.43], [1,.18]] as const) {
    for (let i = 0; i < 20; i++) {
      const a = i * Math.PI / 10, j = Math.min(i, 20 - i);
      const front = Math.max(0, Math.cos(a));
      const sweep = part * Math.sin(a * 3 + .25) * front;
      const base = hairline[j]! + sweep * .018 + .005 * Math.cos(7 * a);
      const wave = Math.sin(11 * a + part * t * 2.8);
      const y = base + (HEIGHT - base) * t + (.008 - .005 * t) * wave;
      const curl = .035 * Math.sin(5 * a + y * 18) + .022 * Math.cos(3 * a + y * 28);
      const size = radius * (1 + curl + .036 * wave) * (j >= 6 && !bob ? .87 + .13 * Math.min(1, 2 * t) : 1);
      const width = bob ? .102 : swept || older ? .088 : .092;
      const x = width * Math.sin(a) * size + part * .009 * Math.sin(Math.PI * t);
      const z = (.113 + .005 * sweep) * Math.cos(a) * size + .009 + .004 * front + (j > 5 && t === 0 ? .03 : 0);
      const shade = (.26 + .74 * Math.min(1, 5 * t)) * (1 + 2 * curl);
      vertices.push(x, y, z);
      colors.push(paint.r * shade, paint.g * shade, paint.b * shade);
      surface.push(cycling ? 7 : 0, .61, cheer ? 2 : 0, hairPatch);
      pattern.push(.5 + .44 * Math.asin(Math.sin(a)) / (Math.PI / 2) + .05 * part * Math.sin(Math.PI * t), 1 - t, fringe);
    }
  }
  stitch(startHair, 20, false);
  // Measure from the lip of the cut at each temple, so the forehead
  // always has a soft contact shadow under the modelled hair.
  for (let v = face; v < startHair; v++) {
    if (surface[v * 4 + 3]! < 48) continue;
    const angle = Math.atan2(vertices[3 * v]! * 1.16, vertices[3 * v + 2]! - .013);
    const segment = angle * 10 / Math.PI + 20;
    const j = Math.floor(segment);
    const at = (i: number) => vertices[(startHair + i % 20) * 3 + 1]!;
    pattern[3 * v] = THREE.MathUtils.lerp(at(j), at(j + 1), segment - j) - vertices[3 * v + 1]!;
  }
  // Wisps cross the hard lower edge of the waved cut. Follow two rows
  // of the existing crown into the part and curve the tips back towards
  // the forehead. They tuck under a cap or a headband with the crown.
  if (cheer) {
    for (let i = -4; i <= 4; i++) {
      const a = i * .197, k = vertices.length / 3;
      const at = (j: number) => vertices[3 * (startHair + j % 20) + 1]!;
      const tip = .003 + .004 * Math.cos(13 * a + 1.7);
      const curl = (a > 0 ? 1 : -1) * (.40 + .08 * Math.cos(7 * a));
      for (const [t, side, radius] of [[0,-1,.955], [0,1,.955], [.31,-1,1.041], [.31,1,1.041],
        [.68,-.79,1.046], [.68,.79,1.046], [.87,-.43,1.025], [.87,.43,1.025], [1,0,.975]] as const) {
        const angle = a + curl * (t * t - .27) + side * .11;
        const ring = angle * 10 / Math.PI + 20, left = Math.floor(ring);
        const root = THREE.MathUtils.lerp(at(left), at(left + 1), ring - left);
        const y = Math.max(1.603, root + .037 * (1 - t) ** 2 - tip * t);
        vertices.push(.092 * Math.sin(angle) * radius, y, .014 + .112 * Math.cos(angle) * radius);
        const shade = (.74 + .27 * Math.cos(i * 5.9)) * (side < 0 ? .58 : 1.);
        colors.push(paint.r * shade, paint.g * shade, paint.b * shade);
        surface.push(0, .59, 2, hairPatch);
        pattern.push(.5 + angle * .29, .67 + .30 * t, fringe);
      }
      for (let l = k; l < k + 6; l += 2) indices.push(l, l + 2, l + 1, l + 1, l + 2, l + 3);
      indices.push(k + 6, k + 8, k + 7);
    }
  }
  // Tuck a pair of fine tapered locks from the existing ring around
  // each temple. The sideburns turn in just ahead of the ear.
  for (const side of [-1, 1]) {
    const root = (i: number) => startHair + 20 + (20 + i * side) % 20;
    for (let i = 2; i < 4; i++) {
      const l = root(i), r = root(i + 1), k = vertices.length / 3;
      const temple = i === 3;
      const drop = temple ? .043 : (older || swept ? .007 : .011);
      const bend = temple ? .29 : .23 * part * side;
      for (const [step, offset] of [[.49,-.24], [.49,.24], [1,0]] as const) {
        const u = .5 + offset + step * bend * 2;
        const a = (i + u) * Math.PI / 10;
        const radius = step > .8 ? (temple ? .91 : .842) : .965;
        const y = THREE.MathUtils.lerp(vertices[l * 3 + 1]!, vertices[r * 3 + 1]!, .5 + offset)
          - drop * step;
        vertices.push(side * .09 * Math.sin(a) * radius, y, .012 + .112 * Math.cos(a) * radius);
        const shade = step > .8 ? .41 : .88;
        colors.push(paint.r * shade, paint.g * shade, paint.b * shade);
        surface.push(cycling ? 7 : 0, .62, cheer ? 2 : 0, hairPatch);
        pattern.push(.5 + side * (i + u) * .073, .73 + .26 * step, fringe);
      }
      if (side > 0) indices.push(l, k, r, r, k, k + 1, k, k + 2, k + 1);
      else indices.push(l, r, k, r, k + 1, k, k, k + 1, k + 2);
    }
  }
  if (woman && kimono) form(hair, 0, [[1.594, .062, .042, -.115], [1.657, .076, .061, -.108], [1.707, .045, .044, -.106]], 0, 8, .54);
  // The club issues both caps and cotton hachimaki. The front of the
  // crown carries a patch. Leave the brim free to take its own finish.
  if (cheer) {
    form(NAVY, 0, [[1.609, .096, .112, .012, .42], [1.615, .099, .116, .012, .95],
      [1.621, .098, .117, .012, .71], [1.642, .101, .121, .013], [1.68, .098, .116, .014],
      [1.707, .073, .084, .012], [1.72, .025, .03, .011]], 0, 22, .87, false, 18);
    form(NAVY, 0, [[1.719, .012, .012, .012, .6], [1.725, .01, .01, .012]], 0, 8, .71, false, 23);
    const peak = vertices.length / 3;
    form(NAVY, 0, [[1.611, .092, .07, .123, .34], [1.613, .094, .072, .123, 1.62],
      [1.616, .094, .072, .123, 1.4], [1.618, .092, .07, .123, .84]], 0, 24, .76, false, 23, false);
    // Curve both plies of the bill, including the centre. The cap
    // pattern uses a fan from the rim, so give the bill its own centre
    // line and run its triangles across the bend instead of along it.
    for (let v = peak; v < vertices.length / 3; v++) {
      const x = vertices[3 * v]!, z = vertices[3 * v + 2]!;
      vertices[3 * v + 1] -= 2.22 * x * x + .13 * (z - .115);
    }
    for (const upper of [false, true]) {
      const base = peak + (upper ? 72 : 0);
      for (let i = -6; i < 6; i++) {
        const a = base + (i + 24) % 24, b = base + (i + 25) % 24;
        const c = base + 12 - i, d = c - 1;
        if (a !== c) indices.push(a, upper ? b : c, upper ? c : b);
        if (b !== d) indices.push(b, upper ? d : c, upper ? c : d);
      }
    }
    const band = vertices.length / 3;
    form(SHIRT, 0, [[1.597, .093, .11, .012, .56], [1.601, .097, .114, .012, .97],
      [1.608, .098, .115, .011, .77], [1.629, .099, .116, .011], [1.638, .098, .117, .011, .78],
      [1.642, .096, .115, .011, .92]], 0, 20, .91, false, 28, false);
    for (let v = band; v < vertices.length / 3; v++) {
      vertices[v * 3 + 1] += .24 * (vertices[v * 3 + 2]! - .116) + .04 * vertices[v * 3]!;
    }
    form(SHIRT, 0, [[1.547, .019, .012, -.101, .65], [1.56, .029, .019, -.109],
      [1.575, .025, .021, -.108, .71], [1.588, .021, .014, -.102]], 0, 8, .9, false, 29);
    for (const side of [-1, 1]) {
      form(SHIRT, 0, [[1.403 + .031 * side, .017, .004, -.165, .87, .089 * side],
        [1.459, .02, .007, -.16, .74, .076 * side], [1.49, .021, .005, -.148, .96, .049 * side],
        [1.536, .019, .006, -.121, .85, .029 * side], [1.565, .011, .008, -.115, .5, .008 * side]],
      0, 6, .9, false, 29);
    }
    const shirt = vertices.length;
    form(SHIRT, 0, [[1.308, .014, .01, .123, .54], [1.364, .066, .024, .091, .89],
      [1.397, .078, .046, .049, .83], [1.400, .076, .052, .041, .69], [1.403, .075, .052, .041, .92],
      [1.419, .072, .058, .028, .91], [1.422, .067, .058, .023, .73]], 0, 12, .88, false, 6);
    // Let the ribbed neck fall over the chest and rise at the sides.
    for (let k = shirt; k < vertices.length; k += 3) {
      const face = Math.max(0, pattern[k + 2]!);
      vertices[k + 1] -= .013 * face * face * (1 - pattern[k + 1]!);
    }
    if (!shell) {
      // Enamel slider and a small folded pull on the windbreaker.
      form(0x534741, 0, [[1.292,.009,.008,.128,.48], [1.312,.011,.008,.128], [1.316,.008,.007,.128]], 0, 6, .42);
      form(0xc6bda8, 0, [[1.27,.006,.003,.142,.66,-.005], [1.275,.006,.003,.142,1,-.005],
        [1.307,.004,.004,.136]], 0, 6, .39);
    }
    for (const side of [-1, 1]) {
      const facing = vertices.length / 3;
      clubLapel(side, paint.setHex(coat), vertices, colors, surface, pattern);
      stitch(facing, 8);
    }
  }
  if (cap) {
    const hat = role === 'dock' ? 0xc09548 : NAVY;
    form(hat, 0, [[1.622, .106, .16, .057, .64], [1.634, .111, .16, .057], [1.647, .111, .124], [1.7, .096, .114], [1.727, .042, .057]]);
  }
  for (const side of [-1, 1]) {
    // Loading and distant silhouette, in millimetres. Taper the base
    // into the jaw and turn the upper rim away from the cheek.
    const ear = vertices.length / 3;
    paint.setHex(SKIN);
    for (const [y, root, z, span, width, cavity, light] of [
      [1522, 72, 25, 4.5, 5.1, 0, .31], [1529, 74, 23, 10.5, 10, 1.2, .38],
      [1551, 76.5, 17, 16, 16.2, 9, .98], [1570, 78, 12, 16, 14.4, 5, .94],
      [1581, 79.5, 10, 7.5, 7.6, 0, .78],
    ] as const) {
      const outline = [[-.08, 1, 0], [.46, .52, .07], [.88 - cavity / width, 0, 0],
        [1, -.59, 1], [.48, -1, .66], [-.8, -.68, 0], [-.74, .58, 0]] as const;
      for (let i = 0; i < 7; i++) {
        const [outer, along, through] = outline[side > 0 ? i : (7 - i) % 7]!;
        vertices.push(side * (root + width * outer) * .001, y * .001, (z + along * span) * .001);
        const shade = (.62 + .21 * outer) * (along === 0 ? 1 - .079 * cavity : 1);
        colors.push(paint.r * shade * .91, paint.g * shade, paint.b * shade * 1.08);
        surface.push(cycling ? 7 : 0, .71, cheer ? 2 : 0, 20);
        pattern.push(.5 + .468 * along, (1581 - y) / 59, through * light);
      }
    }
    stitch(ear, 7);
    const leg = side * (woman ? .077 : .089);
    if (!outfit?.shoes) form(SHOES, leg, [[0, .05, .121, .043, .26], [.016, .055, .132, .049, .37], [.024, .053, .128, .049, .82],
      [.047, .054, .12, .046], [.071, .052, .086, .018], [.107, .044, .063, -.004, .57]], side, 8, .39);
    if (skirt || kimono) {
      if (kimono || role === 'sukeban') form(kimono ? SHIRT : NAVY, leg, [[.069, .04, .045], [kimono ? .13 : .242, .036, .04, 0, .65]], side);
      else {
        if (outfit?.shoes) {
          // Carry the instep into the opening and round the calf into
          // the Achilles tendon. Tuck the top section under the pleats.
          form(SKIN, leg, [[.052,.029,.045,.005,.48], [.069,.032,.052,.006,.68],
            [.08,.031,.047,.001,.82], [.099,.032,.042,-.004,.98], [.117,.033,.038,-.005,1,.001*side],
            [.144,.029,.035,-.003], [.197,.033,.039,-.004], [.253,.043,.049,-.008],
            [.297,.048,.055,-.012], [.33,.048,.054,-.009], [.365,.044,.048,-.004],
            [.398,.042,.045,.001,.73], [.433,.041,.042,.002,.48]], side, 18);
        } else form(SKIN, leg, [[.064, .036, .044, 0, .7], [.16, .034, .036], [.308, .048, .056, -.01], [bottom + .015, .047, .057, .013, .67]], side);
        if (sailor) form(NAVY, leg, [[.072, .047, .051], [.192, .043, .05], [.314, .056, .061, -.01]], side);
      }
    } else if (!outfit?.slacks) {
      const legRings: Ring[] = [[.079, .07, .075, 0, .59], [.118, .075, .081], [.146, .07, .074, .002, .72],
        [.297, .068, .071, -.004], [.462, .072, .076, .011, .84]];
      // Keep the upper thigh inside the jacket, including mid-swing. A
      // separate section just under the hem lets the knee swing freely.
      if (role !== 'trench') legRings.push([.632, .081, .091],
        [.755, .077, .079, 0, .81, -side * .013], [.888, .078, .089, 0, .63, -side * .02]);
      form(trousers, leg, legRings, side, 8, .87, suit, 9);
    }
    const holding = rain && side === 1, arm = holding ? 0 : 2 * side, x = side * (shoulders + .032);
    const bag = satchel && side < 0;
    const elbow: Ring[] = [[1.102, .065, .078, -.004, .79], [1.142, .061, .076, -.014, .92],
      [1.245, .067, .082, -.012, .87], [1.307, .069, .085, -.009, .98, -side * .014],
      [1.356, .063, .074, -.005, .97, -side * .029], [1.391, .037, .046, -.003, .97, -side * .064]];
    if (cycling) {
      form(coat, x, [[1.091, .058, .075, .204, .74], [1.156, .067, .077, .159],
        [1.341, .069, .081, .01], [1.391, .05, .061, -.009, .81, -side * .036]], 0, 8, .89, false, 8);
      form(coat, side * .216, [[1.042, .056, .06, .405, .68], [1.077, .058, .124, .342],
        [1.147, .065, .128, .237, .88], [1.165, .059, .063, .159]], 0, 8, .89, false, 8);
      form(SKIN, side * .236, [[1.032, .036, .036, .445], [1.074, .044, .048, .448], [1.119, .036, .036, .438]]);
    } else if (side > 0 && (signal || cheer)) {
      // Pivot the forearm from the elbow. The marshal has
      // white gloves and an open hand, the fan carries a small race flag.
      const joint = signal ? 5 : 4;
      if (!shell) form(coat, 0, [[1.164, .042, .041, .114, .54, .296], [1.195, .066, .078, .11, .79, .283],
        [1.247, .084, .092, .078, .88, .259], [1.309, .088, .093, .039, .92, .228],
        [1.358, .077, .086, .013, 1, .2], [1.396, .05, .059, .008, .96, .155]], 0, 10, .87, false, cheer ? 30 : -1);
      const cuff: Ring[] = signal ? [[1.425, .049, .055, .208, .67],
        [1.431, .048, .051, .21, .9], [1.459, .043, .048, .217, .98]] : [
        [1.409, .051, .06, .204, .72], [1.414, .046, .051, .205, .54],
        [1.419, .044, .047, .208, .84], [1.437, .039, .043, .214, .95],
        [1.441, .039, .042, .215, .66], [1.443, .034, .037, .215, .44],
      ];
      if (!shell) form(coat, .318, [[1.156, .034, .035, .134, .47, -.021], [1.175, .061, .063, .134, .8, -.009],
        [1.212, .073, .076, .142, .98], [1.254, .068, .077, .152, .82], [1.298, .073, .079, .17],
        [1.369, .059, .068, .191, .86], [1.401, .063, .068, .201], ...cuff], joint, 10, .87, false, cheer ? 8 : -1);
      if (signal) {
        form(SHIRT, .318, [[1.441, .037, .039, .211, .67], [1.519, .046, .036, .227], [1.621, .035, .021, .238]], joint);
        form(SHIRT, .282, [[1.476, .012, .016, .237], [1.53, .017, .016, .254]], joint, 5);
      } else {
        // Taper into the ribbed cuff. Keep the heel of the thumb inside
        // the palm and leave room for the staff under the curled fingers.
        const palm = vertices.length / 3;
        form(SKIN, .318, [[1.428, .03, .026, .212, .37], [1.445, .029, .025, .215, .58],
          [1.459, .027, .023, .217, .91, .002], [1.477, .031, .025, .219, .96, .004],
          [1.503, .036, .024, .221, .93, .006], [1.534, .033, .02, .225, .94, .006],
          [1.545, .02, .012, .23, .74, .009]], joint, 10, .71);
        flagGrip(palm, paint, stitch, vertices, colors, surface, pattern);
        // A 14 mm wooden staff inside a rolled cloth sleeve. Reuse the
        // hidden ring in the fist for the shoulder of the turned button
        // so the whole crowd still fits in a single 16-bit index buffer.
        form(0xcfa972, .318, [[1.468, .007, .007, .25, .47], [1.544, .007, .007, .25, .39],
          [1.566, .007, .007, .25], [1.975, .007, .007, .25]], joint, 7, .61, false, 33);
        form(0xe6bf76, .318, [[1.972, .009, .009, .25, .48], [1.98, .012, .012, .25],
          [1.992, .0055, .0055, .25, .92]], joint, 7, .39);
        // One continuous double-sided sheet. The hoist shares the pole's
        // pivot and never flutters away from the hand, even in the depth pass.
        const cols = 18, rows = 8;
        for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
          const u = i / cols, v = j / rows, k = vertices.length / 3;
          vertices.push(.318 + .52 * u, 1.66 + .312 * v, .25);
          colors.push(1, 1, 1);
          surface.push(joint, .82, 2, 16);
          pattern.push(u, v, 0);
          if (i && j) indices.push(k - cols - 2, k - cols - 1, k, k - cols - 2, k, k - 1);
        }
      }
    } else if (holding) {
      if (!outfit?.coat) form(coat, x, [kimono ? [.837, .067, .078, .047, .76] : [1.035, .058, .068, .021], ...elbow], arm, 8, .89, suit, sleeve);
      if (!outfit?.coat) form(coat, x, [[1.045, .058, .073, .007, .65], [1.081, .066, .103, .092, .84, -.018], [1.17, .054, .08, .16, 1, -.063]], arm, 8, .89, suit, sleeve);
      if (!outfit?.grip) form(SKIN, .127, [[1.113, .035, .042, .188, .75], [1.186, .047, .055, .201], [1.228, .035, .049, .201]]);
    } else {
      const cuff = kimono ? .066 : woman ? .044 : .048;
      if (!shell && !outfit?.coat) form(coat, x, [[.846, cuff, kimono ? .112 : .052, .068, .64], [.88, cuff, kimono ? .116 : .055, .063, 1],
        [.893, cuff + .014, kimono ? .113 : .065, .061, .79], [.961, .06, kimono ? .105 : .069, .038],
        [1.042, .065, .078, .004, .96], [1.069, .057, .067, 0, .69], ...elbow], arm, 8, .89, suit, cheer ? 30 : sleeve);
      if (!(bag ? outfit?.carrying : outfit?.relaxed)) {
        // A relaxed hand narrows at the wrist. The fingers curl inward and
        // finish at different heights, or close around the satchel handles.
        form(SKIN, x, [[.763, .016, .03, .108, .71], [.783, .023, .041, .107, .95],
          [.824, .022, .033, .088], [.86, .024, .031, .069, .65]], arm, 8);
        for (let f = 0; f < 4; f++) {
          const z = .08 + f * .018, y = [.73, .718, .711, .717][f]! + (bag ? .025 : 0);
          const curl = bag ? .034 : .019 + (3 - f) * .004;
          form(SKIN, x, [[y, .006, .007, z + .016, .68, -side * curl],
            [y + .021, .01, .01, z + .013, .86, -side * curl * .5],
            [.783, .015, .012, z, .93]], arm, 5);
        }
        form(SKIN, x, [[.759, .008, .011, .158, .66, -side * .027], [.786, .012, .012, .146, .85, -side * .018],
          [.815, .015, .018, .113]], arm, 6);
      }
      if (sailor && !outfit?.coat) form(NAVY, x, [[.842, .047, .056, .071], [.896, .054, .06, .063]], arm);
      else if (suit && !outfit?.coat) form(SHIRT, x, [[.834, .036, .042, .073], [.854, .038, .043, .069]], arm);
    }
    if (bag && !outfit?.bag) {
      // The body clears the hip. The straps converge inside the grip,
      // including on narrower jackets.
      for (const direction of [-1, 1]) form(SHOES, -.258, [[.658, .011, .012, .107 + direction * .068],
        [.745, .009, .012, .107 + direction * .052, 1, x + .235], [.774, .009, .012, .115 + direction * .025, 1, x + .258]], arm, 5);
      form(role === 'shopper' ? 0xc4a986 : 0x312728, -.258, [[.397, .063, .174, .107, .55], [.42, .064, .186, .107],
        [.63, .062, .181, .107], [.674, .045, .179, .107, .85]], arm, 8, .54, false, 11);
    }
  }
  const vinyl = /youth|denim|schoolboy|shopper/.test(role);
  if (rain && !outfit?.kasa) {
    // The grip, shaft and ferrule form one piece. Use the same clear
    // canopy roles as the distant painted cards.
    form(kimono ? 0x794421 : 0x534840, 0, [[1.017, .014, .014, .232, 1, .145], [1.19, .011, .011, .2, 1, .127],
      [1.945, .008, .008, .031, 1, .041], [1.969, .023, .023, .025, .62, .038],
      [2.007, .016, .016, .017, 1, .033], [2.048, .006, .006, .008, .8, .029]], 0, 6, .39);
    umbrella(vertices, indices, colors, surface, pattern, kimono, woman, vinyl);
  }
  if (cycling) {
    cityCycle(vertices, indices, colors, surface, woman);
    while (pattern.length < vertices.length) pattern.push(0);
  }
  const fitNormals = outfit && sewOutfit(outfit, vertices, indices, colors, surface, pattern, trousers, suit,
    shoulders + .032, satchel, rain, vinyl, coat, textile);
  // Tag the sailor blouse and sleeves on both cuts. Leave the collar, pleats,
  // neckerchief and leather satchel as sewn, including under the rain canopy.
  if (sailor) for (let i = 3; i < surface.length; i += 4)
    if (surface[i] === 2 || surface[i] === 8) surface[i - 1] = -4;
  if (shell) sewJacket(shell, vertices, indices, colors, surface, pattern);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('pattern', new THREE.Float32BufferAttribute(pattern, 3));
  geometry.setAttribute('garment', new THREE.Float32BufferAttribute(surface, 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  fitNormals?.(geometry.getAttribute('normal'));
  // BatchedMesh culls each instance against its unposed geometry. Centre
  // the sphere between the two possible elbows and include the far corner
  // through a full swing, whichever hand holds the flag.
  if (cheer) geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.25, .14), 1.48);
  else geometry.boundingSphere = wardrobeBounds(geometry);
  return geometry;
}

// Keep the long-term tempo of the distant wave. Pause a little at each
// reversal and vary the timing over several strokes. Evaluate from the
// race clock so a streamed-out supporter can return mid-gesture.
function wavePhase(cycle: number, phase: number, time: number) {
  const beat = cycle + .29 * Math.sin(time * (1.26 + .31 * phase) + phase * 13);
  return beat + .095 * Math.sin(2 * beat) + .085 * Math.sin(beat - phase * 6.28);
}

// The colour slot in the batch is the pose: stride, rising foot, sway
// (wave phase for supporters) and the distant figure's suit/shop data.
// The shadow pass reads it too, so heels and bags keep their own shadows.
// The Hitomi batch alone uses this bit. It retires the short angular
// lash strips once the curved lashes have been placed for this frame.
const LASH_BIT = 32768;

function poseProgram(source: string, depth = false) {
  return SHOE_TRAVEL + PORTRAIT_RELIEF + source
    .replace('void main() {', `attribute vec4 garment; attribute vec3 pattern; uniform float flagClock; uniform vec2 flagView;
    uniform vec4 walkerWind[${WALKER_SLOTS}];
    void main() {`)
    .replace('#include <batching_vertex>', /* glsl */ `#include <batching_vertex>
    vec4 gait = getBatchingColor(getIndirectIndex(gl_DrawID));
    int windSlot = int(gait.w / ${WIND_BIT}.) - 1;
    // Cast the original solid head and cut even when the colour pass
    // replaces them with finer layers. Keep the lower wardrobe bits.
    gait.w = mod(gait.w, ${depth ? PORTRAIT_BIT : WIND_BIT}.);
    // The fine hairs share one set of curves across all the stances.
    // Reuse the two replacement flags in this batch for the head pose.
    bool replaceLashes = gait.w >= ${LASH_BIT}.;
    if (replaceLashes) gait.w -= ${LASH_BIT}.;
    bool fineHair = garment.z == -8.;
    bool fineRider = fineHair && gait.w >= ${GROOM_BIT}.;
    bool fineFan = fineHair && mod(gait.w, ${GROOM_BIT}.) >= ${PORTRAIT_BIT}.;
    if (fineHair) gait.w = mod(gait.w, ${PORTRAIT_BIT}.);
    bool hair = garment.w >= 12. && garment.w < 16.;
    bool styled = hair && pattern.z >= 1.75;
    // Each of these replacement layers is a complete set of triangles.
    // Clip it before the walk, face muscles, cloth and light calculations.
    // The base shadow pass stripped these flags to keep a solid silhouette.
    if ((replaceLashes && garment.w >= 48. && garment.y == 0.) ||
        (styled && pattern.z >= 2. && gait.w >= ${PORTRAIT_BIT}.) ||
        (garment.w >= 48. && mod(gait.w,${GROOM_BIT}.) >= ${PORTRAIT_BIT}.) ||
        ((hair || garment.w == 20.) && gait.w >= ${GROOM_BIT}.)) {
      gl_Position = vec4(0.,0.,2.,1.);
      return;
    }
    float side = fineRider ? 1. : sign(garment.x), joint = fineRider ? 7. : abs(garment.x);
    float stride = gait.x * side, lift = max(0., gait.y * side);
    float settle = -.051 * gait.x * gait.x;
    vec3 posed = position;
    posed.y += settle;
    float tilt = 0.;
    if (joint == 1.) {
      float reach = shoeReach(gait.xy, side, length(batchingMatrix[1].xyz));
      float ankle = 1. - smoothstep(.09, .793, position.y);
      // A covered knee bends less sharply at the top of the shin.
      float bend = (garment.w == 19. ? .109 : .142) * lift;
      float roll = .37 * lift * stride;
      posed.y += ankle * ((.098 * lift + roll * position.z) * lift - settle);
      posed.z += ankle * reach + bend * 4. * ankle * (1. - ankle);
      tilt = mix(roll * lift, reach + bend * 4. * (1. - 2. * ankle), smoothstep(.066, .18, position.y));
    } else if (joint == 2.) {
      tilt = -.29 * stride;
      vec2 swing = vec2(cos(tilt), sin(tilt));
      posed.yz = mat2(swing.x, -swing.y, swing.y, swing.x) * (position.yz - vec2(1.345, 0.)) + vec2(1.345 + settle, 0.);
    } else if (joint == 3.) {
      float sweep = 1. - smoothstep(.15, .91, position.y);
      if (garment.w == 10.) {
        // A rising knee carries the front pleats forward even at
        // mid-stride, when the two ankles pass at the same depth.
        float front = smoothstep(.015,.113,position.z);
        float knee = smoothstep(-.15,.08,sign(gait.y) * position.x);
        posed.z += .08 * front * knee * abs(gait.y) * sweep;
      }
      posed.z += sweep * (.34 * gait.x * clamp(position.x * 10., -1., 1.) + sign(position.z) * .115 * abs(gait.x));
    }
    float wave = 0.;
    float build = fract(19.71 * length(batchingMatrix[1].xyz)) - .5;
    bool supporter = garment.z == 2. || fineFan;
    bool longLock = pattern.z < 0. && mod(-pattern.z,4.) > 2.5;
    float hat = fract(84.22 * length(batchingMatrix[1].xyz));
    bool withCap = supporter && hat < .36;
    bool withBand = supporter && hat >= .36 && hat < .61;
    // The flag bearers share one pattern and gesture. Keep the wearer
    // fixed for the lifetime of the card, including after streaming.
    float casting = fract(71.27 * length(batchingMatrix[1].xyz));
    bool bobbed = supporter && casting < .38;
    ${KINU_SWEEP}
    bool mature = supporter && casting > .78;
    bool leftHanded = supporter && build < 0.;
    float bearing = fract(72.55 * length(batchingMatrix[1].xyz));
    // Move the two eyelids on their own arcs before posing the whole head.
    // The colour pass also uses this blink for lashes and catchlights.
    // The packed skin values are negative and the lash roots are zero.
    // Both must follow the resting lid and the extra lift in a smile.
    bool articulatedEye = garment.w >= 48. && garment.y <= 0.;
    // Some long Kinu lashes reach above the crease at rest. Only the
    // skin and brow shafts should take the relief of the brow bone.
    bool reliefSurface = articulatedEye && (garment.y < 0. || (fineHair && pattern.x <= 2.));
    float lidClose = 0.;
    if (garment.w >= 48.) {
      float interval = 2.62 + 2.08 * bearing;
      // Shift each blink inside its own interval. A short second
      // closure sometimes follows as the lash line reopens.
      float blinkCycle = flagClock / interval + hat + .5;
      float blinkOffset = fract(.618034 * floor(blinkCycle) + casting);
      float blink = (fract(blinkCycle) - .5) * interval + .65 * (blinkOffset - .5);
      lidClose = 1. - smoothstep(.008, blink < 0. ? .072 : .122, abs(blink));
      float flutter = blink - .234 - .101 * bearing;
      lidClose += .89 * smoothstep(.816,.931,blinkOffset)
        * (1. - smoothstep(.004,flutter < 0. ? .061 : .127,abs(flutter)));
      // A little of the iris remains beneath the resting lid. Only the
      // close head has the paired surfaces needed for this adjustment.
      if (articulatedEye) lidClose += (1.-lidClose) * (.054+.059*bearing);
      posed.y += lidClose * pattern.z;
      // Vary the breadth of the mandible, cheek fullness and nose
      // projection, tapering the change at the mouth and the temples.
      float jawWidth = smoothstep(.028,.057,abs(position.x)) * (1. - smoothstep(1.475,1.551,position.y));
      posed.x *= 1. + jawWidth * (.22 * build - (garment.w >= 56. ? .046 : 0.));
      if (!articulatedEye) {
        float front = smoothstep(.073,.11,position.z);
        float bridge = (1. - smoothstep(.004,.023,abs(position.x))) * (1. - smoothstep(.007,.029,abs(position.y - 1.546)));
        float cheekbone = (1. - smoothstep(.003,.02,abs(abs(position.x) - .044))) * (1. - smoothstep(.004,.031,abs(position.y - 1.544)));
        posed.z += front * (.008 * bridge * (casting - .5) + .007 * cheekbone * (bearing - .5));
      }
    }
    float breath = supporter ? sin(flagClock * (1.9 + .36 * bearing) + build * 6.283) : 0.;
    float sweepSpeed = 0.;
    float cheer = 0.;
    float cheekRaise = 0.;
    float voicePitch = 0.;
    if (supporter) {
      // Keep the direction of travel as well as the angle. At the same
      // arm position the cloth trails to opposite sides on the return.
      float effort = .88 + .12 * breath;
      sweepSpeed = effort * cos(gait.z);
      gait.z = .012 * effort * sin(gait.z);
    }
    float gesture = gait.z * 83.;
    // Weight on one foot, the other slightly forward. Keep the feet
    // rooted through the upper body's motion, including at the kerb.
    bool atRest = gait.xy == vec2(0.);
    if (joint == 1. && atRest) {
      float lower = 1. - smoothstep(.09, .86, position.y);
      posed.xz += lower * shoeStance(side, position.z, bearing, build);
    }
    if (supporter) {
      if (garment.w == 8. && joint == 4.) {
        // The loose nylon follows the forearm with a short lag. Leave
        // both the knitted cuff and the elbow seam on the original bone.
        float slack = smoothstep(1.216,1.312,position.y) * (1. - smoothstep(1.341,1.408,position.y));
        float drift = (.005 * sweepSpeed + .002 * gesture) * slack;
        posed.x += drift;
        posed.y += drift * (pattern.x - .5);
        posed.z += drift * pattern.z * .62;
      }
      if (withCap && (garment.w == 14. || styled)) posed.y -= .039 * smoothstep(1.59, 1.69, position.y);
      // Shorter shoulders, a narrower jaw and a bob tucked behind
      // the ears. Keep the hand, flagstaff and face together.
      if (bobbed) {
        float shoulder = smoothstep(.85,1.305,position.y) * (1. - smoothstep(1.325,1.452,position.y));
        posed.x -= joint == 4. ? .021 : .065 * shoulder * position.x;
        if (joint != 4.) posed.x *= 1. - .062 * smoothstep(1.42,1.52,position.y);
      }
      if (garment.w == 14. || styled) {
        float lower = 1. - smoothstep(1.52,1.664,position.y);
        if (bobbed && longLock) {
          // The close, feathered sides are already cut to the shoulder.
          // Hold the roots under the tie while the ends trail the nod.
          float loose = 1. - smoothstep(1.36,1.54,position.y);
          posed.x -= loose * (.008 * sweepSpeed + .004 * gesture);
          posed.y += loose * (.034 - .115 * casting);
          posed.z += loose * (.006 * gesture + .004 * breath);
        } else if (bobbed && !styled) {
          float ends = lower * (1. - smoothstep(.023,.075,position.z));
          posed.y -= ends * (.122 + .14 * casting);
          posed.x *= 1. + ends * .23;
          posed.z -= ends * .017;
        } else if (mature && !styled) {
          posed.y += lower * .022;
          posed.z *= .96;
        }
        if (withCap) posed.xz *= 1. - .19 * smoothstep(1.576, 1.628, position.y);
        if (withBand) {
          // Follow both slopes of the cotton tie. Only tuck hair that
          // reaches the inside of the band, allowing for the swept
          // fringe and the narrower fit on supporters wearing a bob.
          float band = 1.6195 + .24 * (posed.z - .116) + .04 * posed.x;
          float contact = 1. - smoothstep(.042,.072,abs(posed.y - band));
          vec2 strand = posed.xz - vec2(0.,.011);
          float reach = length(strand / vec2(bobbed ? .08 : .09, .105));
          posed.xz -= strand * contact * (1. - 1. / max(1.,reach));
        }
      }
      if (bobbed && styled) {
        // Comb both the underlying bob and the individual strands around
        // the ear before they fall to the shoulder. Leave the short front
        // sweep free. The two fades keep the section smooth at the tie.
        float temple = smoothstep(.047,.071,abs(posed.x));
        float tuck = smoothstep(1.474,1.526,posed.y) * (1.-smoothstep(1.565,1.604,posed.y));
        // Even at full tuck the slope stays below one. The shorter
        // swept section must never double back over the longer guard.
        float behind = smoothstep(-.034,.036,posed.z) * (1.-smoothstep(.036,.089,posed.z));
        posed.z -= .023 * temple * tuck * behind;
      } else if (styled) {
        // Turn the short nape in behind the jaw. The narrow lower
        // sections should follow the neck as the head rolls away.
        float nape = (1.-smoothstep(1.492,1.553,position.y))
          * (1.-smoothstep(-.022,.042,position.z));
        posed.x *= 1.-.26*nape;
        posed.y += .009*nape;
      }
      // The two ends of the headband trail behind the knot. Pin the
      // knot and side seams to the head, even on a vigorous downstroke.
      if (withBand && garment.w == 29.) {
        float loose = 1. - smoothstep(1.39,1.554,position.y);
        posed.x += loose * (.035 * gesture + .012 * breath);
        posed.z -= loose * (.032 + .029 * sweepSpeed);
      }
      ${CHEER_BREATH}
      // A smile pulls the lip corners outwards and up. The cheeks rise
      // with them. The original portrait stays attached to the skin.
      if (garment.w >= 48. || garment.w == 31. || garment.w == 32.) {
        ${CHEERING}
        if (articulatedEye) {
          // As the cheek rises the lids narrow. Apply the extra travel
          // once and pass the final opening through to the tear film.
          float squint = (1.-lidClose) * squeeze;
          posed.y += squint * pattern.z;
          lidClose += squint;
          // The sculpt and the individual Kinu brow hairs have the
          // same bind-space coordinates. Stop above the lash margin.
          if (reliefSurface) {
            float arch = smoothstep(1.5855,1.593,position.y) * (1. - smoothstep(1.598,1.611,position.y))
                * smoothstep(.004,.019,abs(position.x)) * (1. - smoothstep(.042,.064,abs(position.x)))
                * smoothstep(.053,.091,position.z);
            // The inner ends lift first on the intake. The tails follow
            // the cheek, even as the two brows draw closer during a call.
            float inner = 1.-smoothstep(.018,.046,abs(position.x));
            float height = (.0021+.00059*inner)*browRaise
                + (.00092*(1.-inner)*gather-.00071*inner*cheer);
            posed.y += arch * height * (withBand ? .68 : 1.);
            posed.x -= .00128 * arch * sign(position.x) * inner * (cheer-.27*attend);
            float wing = (1. - smoothstep(.002,.01,abs(abs(position.x) - .012)))
                * (1. - smoothstep(.002,.011,abs(position.y - 1.539))) * smoothstep(.09,.11,position.z);
            // Widen on the in-breath. The upper lip then lifts the
            // outer edge of the nostril towards the cheekbone.
            posed.x += .00112 * wing * sign(position.x) * flare;
            posed.y += wing * (.00032*flare + .00091*cheekRaise);
          }
        }
        // The upper teeth are fixed to the skull. Only the lips, jaw
        // and recessed rim follow the pull of the mouth corners.
        float front = garment.w == 32. ? 0. : smoothstep(.073, .103, position.z);
        float smile = smileStrength * front;
        // A smile raises the cheeks into the lower lids. Preserve the
        // occlusion seam on the lip and its matching inset vertices.
        float cheek = smoothstep(.026, .045, abs(position.x)) * (1. - smoothstep(.045, .069, abs(position.x)));
        float cheekLift = cheek * (1. - smoothstep(.0, .033, abs(position.y - 1.55)));
        posed.y += .005 * cheekRaise * front * cheekLift;
        if (!articulatedEye) posed.z += .0033 * cheekRaise * front * cheekLift;
        float corner = smoothstep(.005, .029, abs(position.x)) * (1. - smoothstep(.03, .058, abs(position.x)));
        float lift = 1. - smoothstep(.003, .04, abs(position.y - 1.51));
        posed.y += (.0075 + .0026 * expressionSide) * smile * corner * lift;
        posed.x += (.0043 + .0014 * expressionSide) * sign(position.x) * smile * corner * lift;
        if (!articulatedEye) posed.z += .004 * smile * corner * (1. - smoothstep(0., .035, abs(position.y - 1.55)));
        // Cheers rise in small bursts on the upswing, with a breath
        // between calls. The lips and the inside of the mouth share
        // one hinge, even for the left-handed supporters.
        float jaw = pattern.y * cheer;
        if (garment.w != 32.) {
          // A rounded call draws the corners towards the centre. Keep
          // the teeth rigid. The vault lives on the body batch, so
          // its rim must follow both resolutions of the portrait.
          float vowel = rounded;
          vowel *= lift * smoothstep(.072,.096,position.z) * (1. - smoothstep(.027,.054,abs(position.x)));
          posed.x -= .116 * vowel * position.x;
          posed.y -= .0027 * vowel * corner;
          // Broaden the lower arc without changing the centre gap.
          // The two slopes meet at the vault's second control point.
          float bow = min(max(-pattern.y,0.), 1.39 * max(0.,abs(position.x) - .00754));
          jaw -= .157 * vowel * bow;
        }
        posed.y += jaw;
        posed.z += min(0.,jaw) * (.11 + 4. * (1.51 - position.y));
      }
    }
    float streetLookX = 0., streetLookY = 0.;
    if (!supporter && articulatedEye) {
      ${STREET_EXPRESSION}
    }
    if (fineHair && garment.y < 0.) {
      // Retract the wet surface into the socket as the eyelid closes.
      // Keep both the colour and shadow silhouettes behind the lashes.
      posed.z -= (pattern.x + .00055) * smoothstep(.41,.94,lidClose);
    }
    vec2 faceSlope = vec2(0.);
    float smileShadow = 0.;
    if (reliefSurface && position.z > .043 && position.y < 1.607) {
      // Cast from the same fixed stature as the portrait and cut. A
      // returning supporter keeps their profile through every pose.
      vec4 shape = fract(length(batchingMatrix[1].xyz) * vec4(136.17,91.43,215.82,173.64)) * 2. - 1.;
      float age = (mature || mod(garment.w,8.) >= 4.) ? 1. : 0.;
      float front = smoothstep(.043,.088,position.z);
      float halfFace = sign(position.x);
      vec2 p = 1000. * vec2(abs(position.x),position.y - 1.578);
      vec3 relief = portraitRelief(p, shape, age, cheekRaise, halfFace * (2. * casting - 1.));
      if (supporter && p.y > -66. && p.y < -34. && p.x < 48.) {
        // As the cheek compresses, the pad rolls over the fold from
        // the nose wing towards the mouth corner. Curve the crease and
        // carry that curvature into its slope. Both ovals finish above
        // the double row of vertices at the moving lip seam.
        float pressure = smoothstep(.21,.94,cheekRaise) * (.83+.23*age+.11*shape.z);
        vec2 d = p-vec2(24.,-52.5);
        d.x += .009*d.y*d.y;
        vec3 crease = faceOval(d,vec2(4.4,13.5),.46);
        crease.z += .018*d.y*crease.y;
        vec3 pad = faceOval(p-vec2(31.,-49.),vec2(11.,15.),.39);
        relief += pressure * (.89*pad-.43*crease);
        smileShadow = .26*pressure*crease.x;
      }
      posed.z += .001 * front * relief.x;
      faceSlope = front * relief.yz * vec2(halfFace,1.);
      // Vary the length and roundness of the chin below the lip seam.
      float chin = 1. - smoothstep(-109.,-75.,p.y);
      posed.y += .0048 * front * chin * shape.w;
      posed.x *= 1. + chin * smoothstep(.043,.075,position.z) * (.081 + .073 * shape.z);
      if (!supporter && position.y < 1.568) {
        ${STREET_PROPORTIONS}
      }
    }
    vec3 flagNormal = vec3(0.,0.,1.);
    mat2 pronation = mat2(1.);
    if (joint == 4. || joint == 5.) {
      // The hoist stays sewn to the pole. The free corner trails the
      // wrist, then keeps travelling as the hand reverses. Project the
      // curved top edge back towards the pole as the cloth bows.
      if (garment.w == 16.) {
        float u = pattern.x, v = pattern.y;
        float lag = -.101 - .132 * sweepSpeed - .049 * gesture;
        float flutter = u * 7.3 - flagClock * (9.1 + build * 1.8) + build * 32. + .69 * v + .48 * gesture;
        float curl = flutter * 1.66 + 1.6 * v;
        float billow = .035 * sin(flutter) + .009 * sin(curl) + .042 * gesture - .034 * sweepSpeed;
        float edge = .0055 * sin(curl) - .008 * v;
        // As the wrist reverses, the slack between the taut sleeve
        // and the flying edge collects into oblique folds. Let them
        // open out across the cut and change angle under tension.
        float rake = 5.2 + 2.4 * gesture;
        float diagonal = 13.6 * v + rake * u + .71 * breath + 4. * bearing;
        float slack = .039 - .014 * abs(sweepSpeed);
        float gather = slack * u * (1. - u);
        float bow = lag * u;
        // Project the same length of cloth as the waves pass. The
        // squared slope has a steady term, twice the main frequency
        // and the sum and difference of the two waves. Integrate the
        // strongest terms to keep the fly from stretching on a snap.
        vec3 phase = vec3(2. * flutter, curl + flutter, curl - flutter);
        vec3 takeUp = vec3(.0022, .0013, .004);
        float tuck = .016 + dot(takeUp, sin(phase)) + 2. * lag * edge;
        posed += u * vec3(-tuck * u - .347 * bow * bow, .52 * bow + edge, billow);
        posed.z += gather * sin(diagonal);
        // Differentiate the entire displacement for both sides. A
        // face normal would break the rolling highlights at each rib.
        vec2 ripple = vec2(7.3, .69), crease = 1.66 * ripple + vec2(0., 1.6);
        vec2 dy = .0055 * cos(curl) * crease - vec2(0., .008);
        vec3 slope = takeUp * cos(phase);
        vec2 dx = (2. * slope.x + slope.y - slope.z) * ripple + (slope.y + slope.z) * crease + 2. * lag * dy;
        vec2 dz = u * (.035 * cos(flutter) * ripple + .009 * cos(curl) * crease);
        dz += gather * cos(diagonal) * vec2(rake, 13.6);
        dz.x += billow + slack * (1. - 2. * u) * sin(diagonal);
        vec3 du = vec3(.52 - 2. * tuck * u - 1.041 * bow * bow - u * u * dx.x, 1.04 * bow + edge + u * dy.x, dz.x);
        vec3 dv = vec3(-u * u * dx.y, .312 + u * dy.y, dz.y);
        flagNormal = normalize(cross(du, dv));
      }
      // The wrist leads the pole. Roll the hand and pennant together
      // around the cuff before the forearm pivots from the elbow.
      if (joint == 4.) {
        // Turn the forearm as the stroke reverses. The rotation tapers
        // down the sleeve but reaches full weight below the fingertips.
        float turn = (.104 * sweepSpeed - .039 * gesture + .083 * (bearing - .5))
          * smoothstep(1.32, 1.458, position.y);
        pronation = mat2(cos(turn), -sin(turn), sin(turn), cos(turn));
        vec2 grip = vec2(bobbed ? .297 : .318, .25);
        posed.xz = grip + pronation * (posed.xz - grip);
        float flick = (.096 * gesture + .054 * sweepSpeed + .087 * (bearing - .5) + .029 * breath)
          * smoothstep(1.431, 1.467, position.y);
        vec2 wrist = vec2(.318, 1.453);
        posed.xy = wrist + mat2(cos(flick), sin(flick), -sin(flick), cos(flick)) * (posed.xy - wrist);
        wave = flick;
      }
      float bend = joint == 4. ? .035 + gait.z * (24. + 8. * build) : -.77 + gait.z * 45.;
      vec2 elbow = vec2(.318, 1.211);
      posed.xy = elbow + mat2(cos(bend), sin(bend), -sin(bend), cos(bend)) * (posed.xy - elbow);
      wave += bend;
      if (joint == 4.) {
        // Carry the hand forward as it rises. A small change in reach
        // from breath to breath keeps consecutive sweeps distinct. The
        // same rotation carries the cuff, knuckles, pole and cloth.
        tilt = -(.057 * gesture - .042 * sweepSpeed + .043 * breath) * smoothstep(1.18,1.28,position.y);
        vec2 pivotYZ = vec2(elbow.y,.142);
        posed.yz = pivotYZ + mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * (posed.yz - pivotYZ);
      }
    }
    float body = smoothstep(.4, .94, position.y) * (1. - smoothstep(1.38, 1.495, position.y));
    // Maintain the distance from the elbow to the grip on wider builds.
    posed.x += .24 * build * (joint == 4. || joint == 5. ? .318 : body * posed.x);
    if (joint == 2.) {
      // The elbow hangs a little away from the ribs, the wrist relaxes back in.
      float forearm = 1. - smoothstep(.78, 1.12, position.y);
      posed.x += side * (.008 - .019 * forearm);
      posed.z += .065 * forearm * (.64 + build);
      // Break the symmetry of a pair of resting arms, without sliding
      // a satchel out of the wearer's hand or reaching for an umbrella.
      if (atRest) {
        float elbow = 1. - smoothstep(0., .29, abs(position.y - 1.08));
        posed.x += side * (.012 + .04 * bearing) * elbow;
        posed.z += side * forearm * (.025 + .031 * build);
      }
    }
    if (supporter) {
      float raising = joint == 4. ? 1. : smoothstep(.135,.258,position.x) * smoothstep(1.1,1.16,position.y);
      if (joint == 0. && garment.w == 30.) {
        // The folded armhole moves with its point on the chest. From
        // there each column has a different length to the elbow. Carry
        // the weight along the column, then turn the normal with the
        // change in slope. Retain the ring fit on the distant jacket.
        if (pattern.z > 1.5) {
          raising = pattern.z - 2.;
          wave += (.097 + .154 * bearing + .135 * gesture)
            * smoothstep(.0,.23,pattern.y);
        } else {
          raising = mix(raising, smoothstep(-.12,.9,pattern.y), .84);
        }
      }
      // Lift from the shoulder and let the free arm counterbalance.
      posed.y += raising * (.013 + .055 * bearing + .04 * gesture);
      posed.x += raising * (.011 - .036 * gesture);
      posed.z += raising * (.035 + .07 * build);
      if (joint == 2. && bearing > .76) {
        // Some spectators keep their free hand in a jacket pocket.
        // The elbow flares out while the wrist turns in at the cuff.
        float elbow = smoothstep(.01,.32,1.39 - position.y);
        float fold = .65 * smoothstep(.0,.19,1.18 - position.y);
        vec2 anchor = vec2(-.194, 1.093);
        posed.xy = anchor + mat2(cos(fold),sin(fold),-sin(fold),cos(fold)) * (position.xy - anchor);
        posed.x = (posed.x - .097 * elbow) * (1. + .24 * build);
        posed.y += .092 * elbow;
        // Drop the point of the elbow and tilt the bicep sections
        // towards the shoulder. A horizontal section pinches the
        // forearm where the elbow flares out from the jacket.
        float pitch = smoothstep(1.11,1.18,position.y) * (1. - smoothstep(1.28,1.372,position.y));
        float drop = smoothstep(.992,1.092,position.y) * (1. - smoothstep(1.092,1.32,position.y));
        posed.x += .007 * drop;
        posed.y -= .014 * drop + .52 * pitch * (position.x + .194);
        wave -= .48 * pitch;
        // Carry the cuff over the slanted welt, then turn the hand
        // inside the pocket. The elbow stays behind the wrist.
        float pocket = 1. - smoothstep(.86, 1.064, position.y);
        posed.z = position.z + .022 * elbow + .043 * pocket - .15 * (1. - smoothstep(.762,.875,position.y));
        wave += fold;
      } else if (joint == 2. && bearing > .5) {
        // Others lift the forearm in front of the chest and beat time
        // with the flag. Each holds it at a different height.
        float fold = smoothstep(.0,.17,1.17 - position.y);
        float lift = (1.32 + .74 * casting + .13 * gesture) * fold;
        vec2 anchorYZ = vec2(1.093, position.z * .4);
        posed.yz = anchorYZ + mat2(cos(lift), -sin(lift), sin(lift), cos(lift)) * (position.yz - anchorYZ);
        posed.x += (.17 + .16 * hat) * max(0., 1.093 - position.y);
        tilt += lift;
      } else if (joint == 2.) {
        float rest = smoothstep(.02,.52,1.375 - position.y);
        posed.x -= rest * (.022 + .016 * gesture);
        posed.z += rest * (.11 * bearing - .017 - .04 * gesture);
      }
      posed.y += .004 * breath * smoothstep(.86,1.25,position.y);
      posed.z += .062 * smoothstep(.95, joint == 4. ? 1.44 : 1.52, position.y);
      posed.x += (.053 * build + .012 * gesture) * smoothstep(.25,1.2,position.y);
    }
    // Cut the lower edge of a bob at different lengths, leaving the
    // fringe, face, hats and swept-up styles in their original positions.
    if (styled) {
      // Give each cut its own sweep. Keep movement at the ends and
      // leave the temples attached to the head, even in profile.
      float exposed = withCap || withBand ? 0. : 1.;
      float sweep = smoothstep(.04,.096,position.z) * (1. - smoothstep(1.613,1.705,position.y));
      float drift = sin(2.13 * flagClock + 11. * bearing + position.x * 21.);
      float bob = garment.w == 13. ? 1. - smoothstep(1.37,1.576,position.y) : 0.;
      float tail = smoothstep(.69,.97,pattern.y);
      // The soft roll above the ear and the direction of the part
      // vary with the wearer. Carry the comb, lining and loose shafts
      // together. Leave the fixed temples clear of the glasses.
      float crownLift = exposed * smoothstep(1.592,1.684,position.y);
      float bank = smoothstep(-.064,.066,position.x);
      float sidePart = (2. * bank - 1.) * (bearing - .5);
      posed.y += crownLift * (.015 * build - .017 * sidePart);
      posed.x += crownLift * (.026 * (casting-.5) + .011 * sidePart);
      posed.z += crownLift * .019 * (hat-.5);
      // Change the fullness of the combed side with each cut. Anchor
      // the lower edge at the ear and keep the two spectacles arms clear.
      float volume = exposed * smoothstep(1.589,1.638,position.y)
          * (1. - smoothstep(1.656,1.706,position.y));
      posed.x += volume * position.x * (.127 * (hat-.5) - .093 * sidePart);
      posed.z += volume * (.021 * build + .015 * sidePart);
      // Let the pageboy swing near the cheek independently of the
      // longer sections at the collar. The lining follows the same arc.
      float sideCurl = exposed * bob * smoothstep(.004,.072,position.z);
      posed.z += sideCurl * (.024 * (casting-.5) + .0037 * drift);
      posed.y += sideCurl * (.019 * (hat-.5) - .013 * bank);
      // Ease the front layer in towards the jaw. Avoid swinging the
      // short temple tips forward independently of the lining.
      float turnIn = sideCurl * smoothstep(.055,.089,abs(position.x));
      posed.x *= 1. - .084 * turnIn;
      posed.z -= .008 * turnIn;
      // The short front layers loosen in the breeze. Tie the slow
      // lateral movement to the brow, with a smaller rise at the tip.
      float toss = exposed * sweep * tail * (.56 + .44 * build)
          * (1. - .76 * smoothstep(.004,.28,bob));
      posed.z += .0061 * toss * drift;
      posed.y += .0043 * toss * (hat-.5 + .37*drift);
      posed.x += (.014 * build + .0017 * tail * drift) * sweep * exposed;
      posed.y += exposed * sweep * (.011 * build + .162 * (casting - .5) * position.x);
      posed.x += bob * (.0045 * drift + .011 * build);
      posed.y += bob * (.089 * bearing - .019 + .10 * position.x);
      posed.z += .004 * bob * drift;
    } else if (garment.w == 14.) {
      // Portraits 49 and 51 have the opposite part to 48 and 50. Sweep
      // the lower front edge towards the photographed strands on the brow.
      float comb = floor(fract(33.77 * length(batchingMatrix[1].xyz)) * 4.);
      float fringe = smoothstep(.04,.09, position.z) * (1. - smoothstep(1.598,1.68,position.y));
      float part = mod(comb, 2.) * 2. - 1.;
      float cut = part < 0. ? .043 : .24;
      posed.y += fringe * (.009 * build - .004 + part * cut * position.x);
      if (supporter && position.z > .084) posed.y = max(posed.y, 1.599);
      posed.z += fringe * .004;
      posed.x *= 1. + .048 * build;
    } else if (garment.w == 13.) {
      float cut = fract(43.12 * length(batchingMatrix[1].xyz));
      float tips = 1. - smoothstep(1.385, 1.574, position.y);
      posed.y += tips * (.131 * cut - .036 + position.x * .086);
      posed.x *= 1. + tips * (.26 * cut - .126);
    }
    float glance = joint >= 4. || garment.w == ${CANOPY}. || garment.w == 35. ? 0. : smoothstep(1.416, 1.49, position.y) * (1. - smoothstep(1.724, 1.756, position.y));
    if (garment.w == 18. || garment.w == 23. || garment.w == 29.) glance = 1.;
    float twist = joint >= 6. ? 0. : .093 * gait.x * smoothstep(.8, 1.33, position.y)
      + glance * (.61 * build + 3. * clamp(gait.z, -.04, .04));
    // Follow a passing car with a small turn of the head. The camera
    // used for a shadow map must see exactly the same pose as the driver.
    float nod = 0.;
    vec2 gaze = vec2(0.);
    bool watching = atRest && joint < 4.;
    if (watching && glance > 0.) {
      vec2 toCar = flagView - batchingMatrix[3].xz;
      float distanceToCar = length(toCar);
      float track = dot(toCar, batchingMatrix[0].xz) / max(1., distanceToCar);
      // A few guests continue their conversation as the field passes.
      // Vary the glance of the others without turning their feet.
      float interest = supporter ? 1. : .67 * smoothstep(.16,.86,casting);
      twist += (leftHanded ? -.57 : .57) * track * glance * interest;
      // Only the residual after the head turn moves the eyes. Offsets
      // here are in source portrait pixels, with +Y down the image.
      float residual = (leftHanded ? -track : track) - sin(twist);
      gaze = interest * vec2(clamp(9. * residual,-3.65,3.65), .16 + .62 * (1. - smoothstep(3.,13.,distanceToCar)));
      // Lower the gaze towards the driver's seat at close range. The
      // chin lifts a little on the intake. The eyes compensate to
      // keep the driver in view as the head settles after a call.
      float dip = supporter ? .031 * gesture - .020 * sweepSpeed + voicePitch : .038 * (bearing - .5);
      gaze.y += 9. * voicePitch;
      nod = glance * (dip - interest * (.023 + .112 * (1. - smoothstep(4., 16., distanceToCar))));
    }
    if (!supporter && articulatedEye) {
      float freeLook = 1. - smoothstep(.18,2.3,abs(gaze.x));
      gaze += freeLook * vec2(streetLookX,streetLookY);
      gaze.x = clamp(gaze.x,-3.65,3.65);
    }
    float rollHead = glance * (.20 * (bearing - .5) + (supporter ? .046 * gesture : 0.));
    vec2 neck = vec2(0.,1.485 + settle);
    posed.xy = neck + mat2(cos(rollHead),sin(rollHead),-sin(rollHead),cos(rollHead)) * (posed.xy - neck);
    if (watching && glance > 0.) {
      vec2 hinge = vec2(neck.y + .004 * breath, supporter ? .062 : .016);
      posed.yz = hinge + mat2(cos(nod), -sin(nod), sin(nod), cos(nod)) * (posed.yz - hinge);
      tilt += nod;
    }
    vec2 pivot = vec2(0., supporter ? .062 : .016);
    posed.xz = pivot + mat2(cos(twist), -sin(twist), sin(twist), cos(twist)) * (posed.xz - pivot);
    if (watching || joint == 4. || joint == 5.) {
      // Counterpoise the shoulders against the weight-bearing hip. A
      // slight lean follows the gaze. Keep the bag and umbrella in hand.
      float level = joint == 4. || joint == 5. ? 1.211 : position.y;
      float hips = smoothstep(.12,.87,level);
      float shoulders = smoothstep(.88,1.46,level);
      // Lift the collar as a bystander inhales, then let the weight
      // settle back onto the hip. The neck, eyes and hair all travel
      // together above the seam. Keep the larger wave out of the breath.
      if (watching && !supporter) {
        float inhale = clamp(gait.z,-.013,.013) * shoulders;
        posed.yz += vec2(.186,.24)*inhale;
      }
      posed.x += build * (.104 * hips - .153 * shoulders);
      // A single shoulder height keeps the grip and pole rigid.
      float reach = joint == 4. ? .318 : clamp(position.x,-.32,.32);
      posed.y += (.11 * build) * reach * shoulders;
      posed.z += shoulders * (.018 + .088 * (casting - .5));
    }
    posed.x += gait.z * smoothstep(.18, joint == 4. ? 1.44 : 1.54, position.y);
    if (leftHanded) posed.x = -posed.x;
    if (bobbed) posed.y -= .058 * smoothstep(.08,.76,position.y);
    // The frames rotate with the face, including the rims and temples.
    // Keep a consistent pair from either side of a lap, also for shadows.
    bool specs = mature || (casting < .78 && bearing > .84);
    if (garment.w == 14. && longLock && !bobbed ||
        garment.w == 34. && !specs ||
        (garment.w == 18. || garment.w == 23.) && !withCap ||
        (garment.w == 28. || garment.w == 29.) && !withBand) posed = vec3(0.,1.60,0.);
    ${CYCLE_POSE}
    ${WIND_POSE}`)
    .replace('#include <beginnormal_vertex>', /* glsl */ `#include <beginnormal_vertex>
    if (garment.w == 16.) objectNormal = flagNormal;
    if (garment.w >= 48.) {
      // A broader light response over the soft part of the cheek.
      // Preserve the sharper turns at the nose, jaw and orbital rim.
      float cheek = smoothstep(.017,.037,abs(position.x)) * smoothstep(.055,.086,position.z)
        * (1. - smoothstep(.014,.032,abs(position.y - 1.536)));
      objectNormal.y *= 1. - .54 * cheek;
      objectNormal.xy -= objectNormal.z * faceSlope;
      objectNormal = normalize(objectNormal);
    }
    ${JAW_NORMAL}
    if (joint == 4.) objectNormal.xz = pronation * objectNormal.xz;
    float roll = wave + rollHead;
    objectNormal.xy = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * objectNormal.xy;
    objectNormal.yz = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * objectNormal.yz;
    objectNormal.xz = mat2(cos(twist), -sin(twist), sin(twist), cos(twist)) * objectNormal.xz;
    if (leftHanded) objectNormal.x = -objectNormal.x;
    if (any(notEqual(windSlope,vec2(0.)))) {
      objectNormal.y -= dot(objectNormal.xz,windSlope);
      objectNormal = normalize(objectNormal);
    }`)
    .replace('#include <begin_vertex>', 'vec3 transformed = posed;');
}

function walkerMaterial(clock: { value: number }, view: { value: THREE.Vector2 }, wind: PedestrianWind, flag?: THREE.Texture) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.name = 'SORA pedestrian wool, leather and rain cloth';
  material.userData.warmTextures = [streetWardrobe().map, skinStudy().map, skinRelief().map, irisStudy().map];
  material.onBeforeCompile = shader => {
    shader.uniforms.walkNight = cityNight; shader.uniforms.walkPhoto = photoCourse;
    shader.uniforms.flagClock = clock;
    shader.uniforms.flagView = view;
    shader.uniforms.walkerWind = wind.displacement;
    shader.vertexShader = poseProgram(shader.vertexShader)
      .replace('#include <color_vertex>', '')
      .replace('void main() {', 'varying vec3 vWalk; uniform float walkPhoto;\n' + JACKET_LOTS + 'void main() {')
      .replace('#include <normal_vertex>', /* glsl */ `#include <normal_vertex>
      float shops = floor(gait.w / 8.), turn = mod(shops, 64.) * .09817477;
      vec3 nWorld = normalize(mat3(modelMatrix) * mat3(batchingMatrix) * objectNormal);
      // Mirroring reverses winding. Compensate only the interpolated
      // colour-pass normal, leaving shadow bias and shop spill outward.
      if (leftHanded) vNormal = -vNormal;
      // The district describes the whole row of shops. Aim the broad
      // return at the middle of the display, lower than the hairline
      // but higher than the cuffs. Nearby fixtures resolve per pixel.
      float height = (mat3(batchingMatrix) * posed).y;
      vec3 toShop = normalize(vec3(cos(turn), (1.67 - height) * .41, sin(turn)))
        * (mod(floor(shops / 64.), 4.) / 3.);
      float shopLight = dot(nWorld, toShop);
      vDistrictLight = mat3(viewMatrix) * toShop;
      float spill = max(0., shopLight);
      if (garment.w == 16.) vCut.z = max(0., -shopLight);
      // A broad source below the brow. The fraction of pavement seen
      // by the surface follows the posed normal, even as the head turns.
      vWalk = vec3(garment.y, spill, .5 - .5 * nWorld.y);
      if (garment.w >= 48. && garment.y < 0.) {
        // Unpack before interpolation. Keep the coarse hairline when
        // only the portrait has loaded, and through the distant cut.
        float samples = -1. - garment.y;
        vWalk.x = -1. - floor(samples / 262144.) / 63.;
        vWalk.x -= (2. + vWalk.x) * smileShadow;
        if (gait.w >= ${GROOM_BIT}.) {
          float divisor = bobbed ? 64. : mature ? 4096. : 1.;
          vCut.x = -1. - mod(floor(samples / divisor), 64.) / 63.;
        }
      }
      vColor = vec4(color.rgb, 1.);
      // The upper lip casts a fine shadow on the enamel as it closes.
      if (garment.w == 32.) vColor.rgb *= .12 + .93 * smoothstep(.015,.45,cheer);
      ${RAINWEAR_DYE}
      // A cooler or warmer bolt of cloth for each walker. Keep uniforms,
      // skin tones, accessories and the five tailored suit dyes separate.
      if (garment.w == 0. || garment.w == 3. || (garment.w == 8. && garment.z == 0.)) {
        float tone = fract(57.33 * length(batchingMatrix[1].xyz));
        vColor.rgb *= mix(vec3(.56, .69, .79), vec3(1.43, 1.28, 1.14), tone);
      }
      if (garment.w >= 12. && garment.w <= 15.) vColor.rgb *= 1.3 + build;
      if (mature && (garment.w == 14. || styled)) vColor.rgb *= mix(1., 3.8, smoothstep(.78,1.,casting));
      float dye = mod(gait.w, 8.);
      if (garment.z == -4. && dye > .5) {
        // Navy serge, charcoal or a faded blue-grey. Preserve the baked
        // shadows in the pleats and at the underarm on the original cloth.
        vColor.rgb *= dye < 1.5 ? vec3(.038,.054,.095) : dye < 2.5 ? vec3(.072,.078,.097) : vec3(.34,.42,.53);
      }
      if (dye == 5.) {
        if (garment.w == 3. || garment.w == 8.) vColor.rgb *= vec3(${dyeRatio('denim', 0)});
        if (garment.w == 9.) vColor.rgb *= vec3(${dyeRatio('denim', 1)});
      } else if (dye == 6.) {
        if (garment.w == 0. || garment.w == 8. || garment.w == 9.) vColor.rgb *= vec3(${dyeRatio('bosozoku-black', 0)});
      } else if (dye == 7.) {
        if (garment.w == 0. || garment.w == 8.) vColor.rgb *= vec3(${dyeRatio('fan', 0)});
        if (garment.w == 9.) vColor.rgb *= vec3(${dyeRatio('fan', 1)});
      }
      if (garment.z == 2. && (garment.w == 0. || garment.w == 8. || garment.w == 30.)) {
        float team = fract(45.2 * length(batchingMatrix[1].xyz));
        vec3 shirt = team < .24 ? vec3(.79,.72,.61) : team < .47 ? vec3(.047,.077,.119)
          : team < .8 ? vec3(.58,.044,.036) : vec3(.24,.29,.26);
        // Four team colours made a crowd in uniform. One supporter in seven keeps the club's red.
        if (walkPhoto > .5) shirt = fract(team * 29.3 + .4) > .14 ? jacketOf(fract(team * 13.7), fract(casting * 7.3 + bearing))
          : fract(team * 13.7) < .55 ? vec3(.36,.036,.031) : vec3(.16,.022,.03);
        vColor.rgb = shirt * coatShade(color.r / .31);
      }
      // The town's young men and its visitors own one red jacket between them. Their pattern is one mesh, so tell the
      // cloth by its paint: a dye times a baked shade keeps its hue. Hair, skin, denim and prints are other hues.
      if (walkPhoto > .5 && dye != 5. && garment.z != 2. && garment.w < 48. && color.r > .004) {
        vec2 hue = color.gb * vec2(1., .5) / color.r;
        if (min(distance(hue, vec2(${paintHue(clothes.youth![0]!)})), distance(hue, vec2(${paintHue(VISITOR_RED)}))) < .03) {
          float own = fract(31.7 * length(batchingMatrix[1].xyz) + .2);
          vColor.rgb = jacketOf(own, fract(own * 17.1)) * coatShade(color.r / .229);
        }
      }
      if (garment.w == 18. && bearing < .56 || garment.w == 23. && bearing < .24) {
        vColor.rgb *= bearing < .24 ? vec3(14.,.94,.38) : vec3(12.4,9.3,5.1);
      }
      if ((garment.w == 28. || garment.w == 29.) && bearing < .42) vColor.rgb *= vec3(.74,.042,.023);
      if (garment.z == 1. && dye > .5) {
        vec3 cloth = dye < 1.5 ? vec3(.95, .97, 1.12) : dye < 2.5 ? vec3(1.55, 1., .62) : dye < 3.5 ? vec3(2., 2., 2.2) : vec3(.95, 1.2, .78);
        vColor.rgb = cloth * dot(color.rgb, vec3(.2126, .7152, .0722)) * 1.4;
      }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'varying vec3 vWalk; uniform float walkNight;\nvoid main() {')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(vWalk.x > 0. ? vWalk.x : .68, .39, nail);')
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
      reflectedLight.indirectDiffuse += diffuseColor.rgb * walkNight * (vec3(.04, .044, .065) + vWalk.y * vec3(.48, .253, .122));`);
    finishWalkers(shader, flag);
  };
  material.customProgramCacheKey = () => 'sora-walkers-flags-37';
  // The same emitters that cast pools on the pavement reach the cloth
  // and skin, fading between pools as the walker passes each shop.
  decorateWorldGi(material, { fill: .64, shops: .56, lamps: .92, wrap: .15, floor: .012, key: 'pedestrian' });
  return material;
}

export class StreetWalkers {
  readonly wind = new PedestrianWind();
  readonly mesh: THREE.BatchedMesh;
  readonly ready: Promise<void>;
  /** One byte per original instance. Suppress its card only while a model occupies its place. */
  readonly covered: THREE.InstancedBufferAttribute;
  readonly feet: THREE.InstancedBufferAttribute;
  private readonly ids: number[];
  private readonly cheering = SPRITE_LADDER_ROWS.findIndex(row => row.layout === 'cheer');
  private readonly signalling = SPRITE_LADDER_ROWS.findIndex(row => row.layout === 'signal');
  private readonly tourist = SPRITE_LADDER_ROWS.findIndex(row => row.name === 'tourist');
  private readonly pace = SPRITE_LADDER_ROWS.map(row => /yukata|maiko|sukeban/.test(row.name) ? .63 : 1);
  private readonly matrix = new THREE.Matrix4();
  private readonly size = new THREE.Vector3();
  private readonly outfits = new CloseOutfits();
  private readonly portraits = new StreetPortraits();
  private readonly salon = new StreetSalon();
  private readonly fineHair = new FineHair();
  private readonly pose = new THREE.Vector4();
  private readonly shadowOnly = new Uint8Array(WALKER_SLOTS);
  private shadows = 0;
  private count = 0;

  private readonly flagClock = { value: 0 };
  private readonly flagView = { value: new THREE.Vector2() };

  constructor(capacity: number, flag?: THREE.Texture,
    jacket: typeof loadJacket | null = typeof window === 'undefined' ? null : loadJacket,
    face: typeof loadFace | null = typeof window === 'undefined' ? null : loadFace,
    outfit: typeof komichiModel | null = typeof window === 'undefined' ? null : komichiModel,
    groom: typeof loadGroom | null = typeof window === 'undefined' ? null : loadGroom,
    filaments: typeof loadFilaments | null = typeof window === 'undefined' ? null : loadFilaments,
    orbits: typeof loadOrbits | null = typeof window === 'undefined' ? null : loadOrbits) {
    this.feet = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.covered = new THREE.InstancedBufferAttribute(new Uint8Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
    // Repainted cards use the very same tailoring. Share their geometry
    // to leave the batch's 16-bit index budget for the close silhouettes.
    const variants = SPRITE_LADDER_ROWS.map((row, i) =>
      !DYES[i] && !row.name.endsWith('-painted') && ['walker', 'signal', 'cheer', 'rider'].includes(row.layout) ? wardrobe(row.name) : null);
    variants.push(wardrobe('tourist', 'camera'), wardrobe('tourist', 'none'));
    const extra = jacket ? SUPPORTER_RESERVE : { vertices: 0, indices: 0 };
    const indices = variants.reduce((n, g) => n + (g?.getIndex()?.count ?? 0), extra.indices);
    const mesh = this.mesh = walkerBatch('body', WALKER_SLOTS,
      variants.reduce((n, g) => n + (g?.getAttribute('position').count ?? 0), extra.vertices),
      indices, walkerMaterial(this.flagClock, this.flagView, this.wind, flag));
    mesh.name = 'SORA pedestrians (1986)';
    mesh.frustumCulled = false; // the batch moves every frame; three culls each walker individually
    mesh.sortObjects = false;
    mesh.receiveShadow = mesh.castShadow = true;
    const depth = mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = shader => {
      shader.uniforms.flagClock = this.flagClock;
      shader.uniforms.flagView = this.flagView;
      shader.uniforms.walkerWind = this.wind.displacement;
      shader.vertexShader = poseProgram(shader.vertexShader, true);
    };
    depth.customProgramCacheKey = () => 'sora-walker-depth-29';
    // Only the base batch casts. Restore each hidden commuter before
    // Three builds the light's draw list, then hide it again for the
    // camera. No copied geometry, extra draws or disconnected heads.
    const before = mesh.onBeforeShadow;
    mesh.onBeforeShadow = (renderer, scene, camera, light, geometry, material, group) => {
      for (let i = 0; i < this.shadows; i++) mesh.setVisibleAt(this.shadowOnly[i]!, true);
      before.call(mesh, renderer, scene, camera, light, geometry, material, group);
    };
    mesh.onAfterShadow = () => {
      for (let i = 0; i < this.shadows; i++) mesh.setVisibleAt(this.shadowOnly[i]!, false);
    };
    this.ids = variants.map((geometry, i) => {
      if (!geometry) return -1;
      const id = i === this.cheering ? mesh.addGeometry(geometry, geometry.getAttribute('position').count + extra.vertices,
        geometry.index!.count + extra.indices) : mesh.addGeometry(geometry);
      geometry.dispose();
      return id;
    });
    SPRITE_LADDER_ROWS.forEach(({ name }, i) => {
      if (!name.endsWith('-painted') && !DYES[i]) return;
      const original = RECOLOURS[name]?.[0] ?? name.replace(/-painted$/, '');
      this.ids[i] = this.ids[SPRITE_LADDER_ROWS.findIndex(row => row.name === original)]!;
    });
    // Allocate the pose texture before shader warmup, even on empty courses.
    mesh.setColorAt(mesh.addInstance(0), this.pose);
    mesh.setVisibleAt(0, false);
    const cloth = streetWardrobe().ready;
    this.ready = prepareWalkerDetail(mesh,Promise.all([cloth, skinStudy().ready, skinRelief().ready, irisStudy().ready, jacket && this.fit(jacket),
      outfit && this.outfits.prepare(mesh, this.ids, outfit, (name, parts, kit) =>
        wardrobe(name, kit === 1 ? 'camera' : kit === 2 ? 'none' : 'rucksack', undefined, parts)),
      face && this.portraits.prepare(mesh, variants, this.ids, face),
      face && groom && this.salon.prepare(mesh, variants, this.ids, groom),
      face && groom && filaments && this.fineHair.prepare(mesh, variants, this.ids, filaments, orbits)]));
  }

  /** Swap the one supporter pattern in place during preparation. If the
   * GLB is missing the original cut and all its gestures remain intact. */
  private async fit(load: typeof loadJacket) {
    const { mesh } = this;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    mesh.geometry.addEventListener('dispose', cancel);
    let shell: THREE.BufferGeometry | undefined, supporter: THREE.BufferGeometry | undefined;
    try {
      shell = await load(controller.signal);
      if (controller.signal.aborted) return;
      supporter = wardrobe('fan-cheer', 'rucksack', shell);
      mesh.setGeometryAt(this.ids[this.cheering]!, supporter);
    } catch (error) {
      if (!controller.signal.aborted) console.warn('Keeping the original jacket for the supporters', error);
    } finally {
      mesh.geometry.removeEventListener('dispose', cancel);
      supporter?.dispose();
      shell?.dispose();
    }
  }

  clear() {
    this.outfits.finish(0);
    this.portraits.finish(0);
    this.salon.finish(0);
    this.fineHair.finish(0);
    for (let i = 0; i < this.count; i++) this.mesh.setVisibleAt(i, false);
    this.count = 0;
    this.shadows = 0;
  }

  update(cards: THREE.InstancedMesh, a: THREE.InstancedBufferAttribute, b: THREE.InstancedBufferAttribute,
    origin: { x: number; z: number }, time: number, cellHeight: number, eye?: THREE.Vector3) {
    this.flagClock.value = time;
    this.flagView.value.set(origin.x, origin.z);
    const mesh = this.mesh, masks = this.covered.array, positions = cards.instanceMatrix.array;
    let n = 0, dressed = 0, heads = 0, styled = 0, fibres = 0, changed = false;
    for (let i = 0; i < cards.count; i++) {
      const row = a.getX(i), phase = a.getW(i);
      // Companions are half a stride apart. Distribute the three sets of
      // luggage by that persistent phase, even after a station is reloaded.
      const kit = row === this.tourist ? Math.floor((phase % 1) * 3) : 0;
      const id = this.ids[kit ? SPRITE_LADDER_ROWS.length + kit - 1 : row]!;
      const x = positions[16 * i + 12]!, z = positions[16 * i + 14]!;
      // Stagger the switch on the far pavement. At this distance the entire
      // figure is only around fifteen pixels tall in a normal chase camera.
      const distanceSq = (x - origin.x) ** 2 + (z - origin.z) ** 2;
      const near = id >= 0 && n < WALKER_SLOTS && distanceSq < (66 + 9 * (phase % 1)) ** 2;
      if (masks[i] !== +near) { masks[i] = +near; changed = true; }
      this.feet.setXYZW(i, 0, 0, 0, 0);
      if (!near) continue;
      const action = a.getZ(i), cycle = (phase + time * b.getY(i)) * Math.PI * 2;
      const cycling = SPRITE_LADDER_ROWS[row]!.layout === 'rider';
      const stride = action === 1 || cycling ? this.pace[row]! : 0;
      const swing = stride * Math.sin(cycle), rise = stride * Math.cos(cycle);
      const sway = row === this.cheering ? wavePhase(cycle, phase, time) : cycling ? .02 * swing
        : row === this.signalling ? .012 * Math.sin(cycle) : action === 2 ? .085 * Math.sin(cycle)
          : action === 1 ? .025 * rise : .012 * Math.sin(1.45 * time + cycle);
      const wind = this.wind.sample(n, x, positions[16 * i + 13]!, z, b.getX(i), distanceSq);
      this.pose.set(swing, rise, sway, b.getW(i) + wind);
      const scale = (b.getZ(i) / cellHeight) * (pedestrianHeight(row) / HEIGHT);
      if (!cycling && distanceSq < 25 * 25)
        this.feet.setXYZW(i, swing, rise, scale, pedestrianHeight(row) < HEIGHT ? .077 : .089);
      this.matrix.makeRotationY(b.getX(i)).scale(this.size.setScalar(scale));
      this.matrix.setPosition(x, positions[16 * i + 13]!, z);
      const close = distanceSq < (22 + 3 * (phase % 1)) ** 2;
      // Keep the normal streaming distances around the driver. Only
      // the fine portrait pass measures from the lens to the eye line.
      const macro = (eye ? (x-eye.x)**2 + (z-eye.z)**2 + (this.matrix.elements[13] + 1.578*scale-eye.y)**2
        : distanceSq) < 9 * 9;
      if ((close || macro) && this.portraits.has(id)) {
        const fine = macro && this.fineHair.has(id);
        const styledHead = this.salon.place(id, styled, this.matrix, this.pose, fine);
        if (styledHead) {
          if (fine) fibres = this.fineHair.place(id, fibres, this.matrix, this.pose);
          this.pose.w += GROOM_BIT;
          styled++;
        }
        if (styledHead && fine) this.pose.w += LASH_BIT;
        this.portraits.place(id, heads++, this.matrix, this.pose);
        if (styledHead && fine) this.pose.w -= LASH_BIT;
        this.pose.w += PORTRAIT_BIT;
      }
      const tailored = close && this.outfits.place(id, dressed, this.matrix, this.pose);
      if (tailored) this.shadowOnly[dressed++] = n;
      if (n >= mesh.instanceCount) mesh.addInstance(id);
      else mesh.setGeometryIdAt(n, id);
      mesh.setVisibleAt(n, !tailored);
      mesh.setMatrixAt(n, this.matrix);
      mesh.setColorAt(n++, this.pose);
    }
    for (let i = n; i < this.count; i++) mesh.setVisibleAt(i, false);
    this.outfits.finish(dressed);
    this.portraits.finish(heads);
    this.salon.finish(styled);
    this.fineHair.finish(fibres);
    this.count = n;
    this.shadows = dressed;
    if (cards.count) this.feet.needsUpdate = true;
    if (changed) this.covered.needsUpdate = true;
  }
}
