import { photoCourse } from './photo-course';
import * as THREE from 'three';
import { assetUrl } from '../../../asset-url';
import { ManagedTextureLoader } from '../asset-texture-loader';
import { PASS_SUN } from './sunrise';
import { RANGE_CANOPY_GLSL, realCanopyTile, realTerrainUniforms } from './nature-terrain';
import { STANDS_GLSL, woodlandUniforms } from './nature-stands';
import { seeded } from '../period-city/layout';

type Valley = 'hakone' | 'nikko';

// Angles on the ridge run from -X towards +Z. The lower two slopes cross
// in front of the sunlit face of the third on the drive up from the station.
const SADDLE = Math.atan2(PASS_SUN.z, -PASS_SUN.x);
const APPROACH = [
  { rise: .115, grade: -.20 },
  { rise: .081, grade: .43 },
  { rise: .066, grade: -.42 },
] as const;

// Ridge line in pixels of the Nikkō painting (1672 × 941, top left origin).
// The inset keeps the sun and sky off the mesh. The lower slopes are separate ridges.
const NANTAI = [
  [1092, 164], [1121, 149], [1172, 123], [1205, 111], [1234, 98],
  [1267, 82], [1284, 80], [1296, 84], [1322, 75], [1345, 77],
  [1360, 75], [1382, 84], [1412, 98], [1452, 113], [1466, 117],
] as const;

function summit(x: number): number {
  for (let i = 1; i < NANTAI.length; i++) {
    const [left, a] = NANTAI[i - 1]!, [right, b] = NANTAI[i]!;
    if (x <= right) return a + (b - a) * (x - left) / (right - left);
  }
  return NANTAI.at(-1)![1];
}

/** The Hakone gorge uses the course painting. Nikkō has a dedicated material
 * with a snow line and stands of sugi. The untextured ranges also work offline. */
function loadMountain(material: THREE.ShaderMaterial, route: Valley) {
  if (typeof Image === 'undefined') return;
  const nikko = route === 'nikko';
  const path = nikko ? 'assets/r27/nature/nantai-spring-v1.webp' : 'assets/screens/course-hakone-v2.webp';
  const { map, ready } = new ManagedTextureLoader().loadOptional(assetUrl(path), image => {
    material.uniforms.mountainArt!.value = image;
    material.uniforms.hasMountainArt!.value = 1;
  });
  map.name = nikko ? 'Nantai snow, rock and treeline' : 'Hakone mountain brushwork';
  if (nikko) map.wrapS = THREE.MirroredRepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  material.addEventListener('dispose', () => {
    material.uniforms.mountainArt!.value = null;
    map.dispose();
  });
  return ready;
}

/**
 * Three wooded ridges in course metres. The eastern Kyoto hills taper into the basin.
 * The mountain stages climb through a valley, with crests visible around every hairpin.
 * Project only the final vertex so the folds pass one another as the car moves.
 */
export function paintedRidges(autumn: boolean, valley?: readonly { x: number; z: number }[], route: Valley = 'hakone') {
  const reach = valley?.reduce((r, p) => Math.max(r, Math.hypot(p.x, p.z)), 0) ?? 0;
  const random = seeded(19861023), positions: number[] = [], artwork: number[] = [], bands: number[] = [], indices: number[] = [];
  // From the southern end of Higashiyama, through the northern hills to
  // Nishiyama in the west. Leave the basin open in the south.
  const segments = valley ? 2048 : 1664;
  const nikko = valley && route === 'nikko';
  for (let layer = 0; layer < 3; layer++) {
    // Keep Higashiyama beyond the canal and the northern turn of the
    // circuit. A near strip through Okazaki hid the torii's upper beam.
    const radius = valley ? reach + [7500, 4200, 2200][layer]! : [7100, 5760, 4760][layer]!;
    const height = valley ? radius * [.127, .099, .077][layer]! : [650, 366, 177][layer]!;
    const first = positions.length / 3;
    for (let i = 0; i <= segments; i++) {
      // Concentrate a third more samples towards the climb (+Z to +X)
      // without changing the vertex budget or leaving a seam behind it.
      const turn = i / segments * 2 * Math.PI;
      const arc = nikko ? turn - .36 * (Math.sin(turn - 2.25) + Math.sin(2.25)) : turn;
      const a = valley ? arc : (i / 1200 - .38) * 3.66, phase = a + layer * 4.28;
      const shape = 1 + .12 * Math.sin(phase * 6) + .07 * Math.sin(phase * 18)
        + .03 * Math.sin(phase * 41) + .012 * Math.sin(phase * 83);
      // Lower shoulders in the west retain the glow down Marutamachi.
      const taper = valley ? 1 : Math.min(1, i / 120, (segments - i) / 147)
        * (1 - .62 * THREE.MathUtils.smoothstep(a, 1.89, 2.51));
      // The valley's nearer edges carry a stand of individual crowns in
      // the fragment shader. Vary the ground below them more slowly so
      // the coarse triangles do not become a second row of huge trees.
      // Keep the younger stand on the low spur below the taller middle
      // forest where the slopes overlap near the end of Sakura Pass.
      const crowns = valley && layer ? (layer === 1 ? 14 : 8) + 12 * random() : (valley ? 28 : 13) * random();
      let crest = (height * shape + crowns) * taper;
      // Each end of a vertical strip carries a point on the painting. Interpolation moves
      // the strokes with their own slope, even while a lower ridge passes in front of it.
      let x = 0, y = 0, weight = 0;
      if (nikko && !layer) {
        // Facing forward (+Z), toward the Shinkyō bridge. Match the double peak
        // and long western shoulder to the painted outline in the course illustration.
        const u = 1322 - (a - (a < 3.1 ? 1.294 : 4.452)) * 720;
        x = THREE.MathUtils.clamp(u, 1092, 1466);
        y = summit(x);
        weight = THREE.MathUtils.smoothstep(u, 1092, 1150) * (1 - THREE.MathUtils.smoothstep(u, 1420, 1466));
        crest = THREE.MathUtils.lerp(crest, radius * (.207 - (y - 75) / 895), weight);
      } else if (valley && route === 'hakone') {
        // Overlapping spurs on both sides of the gorge. Stagger the high points and
        // the saddle of each range, leaving clear sky further down the valley.
        const d = a - (a < 2.8 ? 1.48 : 4.65);
        const shoulder = 1 - THREE.MathUtils.smoothstep(Math.abs(d + .15 - .09 * layer), .08, .63);
        const fold = .023 * Math.sin(13 * phase) + .009 * Math.sin(28 * phase)
          + .005 * Math.sin(57 * phase) + .0017 * Math.sin(153 * phase);
        crest += radius * shoulder * ([.131, .117, .161][layer]! + fold - d * .055);
        // Looking out from Yumoto the two wooded spurs frame a lower
        // saddle just east of the river. Cut its silhouette into all
        // three ranges. The high road descends more gradually below it.
        const pass = Math.exp(-((d - .071 + .017 * layer) ** 2) / .049);
        crest -= radius * pass * [.082, .070, .081][layer]!;
        if (layer === 2) {
          // Metres along and up the face. The road climbs independently of the
          // uneven canopy, even at the sharp changes in the silhouette.
          x = d * radius;
          y = 35 + radius * (.113 - .048 * d + .006 * Math.sin(19 * d) + .002 * Math.sin(54 * d));
          weight = 1 - THREE.MathUtils.smoothstep(Math.abs(d), .135, .235);
        }
      }
      if (nikko) {
        // Each shoulder crosses the others on the climb. Keep the foreground
        // lower where the road draws close to the northern rim of the valley.
        const north = THREE.MathUtils.smoothstep(a, 1.76, 2.08) * (1 - THREE.MathUtils.smoothstep(a, 2.64, 3.16));
        const spur = .009 * Math.sin(phase * 13) + .005 * Math.sin(31 * phase)
          + .0026 * Math.sin(phase * 61) + .0016 * Math.sin(phase * 149);
        const east = a - SADDLE, shoulder = APPROACH[layer]!;
        const saddle = 1 - THREE.MathUtils.smoothstep(Math.abs(east), .061, .187);
        const rise = shoulder.rise + shoulder.grade * east
          + .003 * Math.sin(56 * east + layer) + .0017 * Math.sin(130 * east);
        const wooded = crest + radius * (spur - north * .007 * layer);
        const overlap = THREE.MathUtils.lerp(wooded, radius * rise + crowns, saddle);
        crest = THREE.MathUtils.lerp(overlap, crest, weight);
      }
      const r = radius + 120 * Math.sin(phase * 7) + 35 * Math.sin(phase * 33);
      for (const top of [0, 1]) {
        const distance = r - (1 - top) * height * .6;
        if (valley && i === segments) {
          // Close both ends exactly, down to the random jitter in the treetops.
          const k = (first + top) * 3;
          positions.push(positions[k]!, positions[k + 1]!, positions[k + 2]!);
        } else {
          positions.push((valley ? 0 : -1200) - distance * Math.cos(a), top ? 35 + crest : -60,
            (valley ? 0 : 1700) + distance * Math.sin(a));
        }
        bands.push(layer, top, a * radius);
        if (valley) artwork.push(x, y, weight, arc / (2 * Math.PI));
      }
      if (i) {
        const k = first + i * 2;
        indices.push(k - 2, k - 1, k, k - 1, k + 1, k);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('band', new THREE.Float32BufferAttribute(bands, 3));
  if (valley) geometry.setAttribute('artwork', new THREE.Float32BufferAttribute(artwork, 4));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    name: valley ? 'Mountain pass ridges' : 'Higashiyama ridges', side: THREE.DoubleSide, fog: false, toneMapped: false,
    defines: valley ? { VALLEY: 1, NIKKO: route === 'nikko' ? 1 : 0 } : {},
    uniforms: { ...woodlandUniforms(),
      natureRangeMap: { value: realCanopyTile(autumn) }, natureCanopyRelief: realTerrainUniforms.natureCanopyRelief,
      mountainArt: { value: null as THREE.Texture | null }, hasMountainArt: { value: 0 }, daylight: { value: .55 },
      openRoad: { value: 0 }, autumn: { value: autumn ? 1 : 0 }, photoCourse },
    vertexShader: /* glsl */ `
      attribute vec3 band;
      #ifdef VALLEY
      attribute vec4 artwork;
      varying vec4 paint;
      #endif
      varying vec2 ridge;
      varying vec2 land;
      varying vec3 hillside;
      void main() {
        #ifdef VALLEY
        paint = artwork;
        #endif
        land = vec2(band.z, position.y * 1.26);
        hillside = position;
        ridge = band.xy;
        vec3 ray = position - cameraPosition;
        vec3 projected = cameraPosition + normalize(ray) * (590. - 21. * band.x);
        gl_Position = projectionMatrix * viewMatrix * vec4(projected, 1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float daylight, autumn, photoCourse;
      ${RANGE_CANOPY_GLSL}
      ${STANDS_GLSL}
      #ifdef VALLEY
      varying vec4 paint;
      uniform sampler2D mountainArt;
      uniform float hasMountainArt;
      vec3 sampleSlope(vec2 pixel) {
        // Recover the small changes in the painted snow gullies and cedar
        // branches. Clamp the correction where a lamp meets a dark branch.
        vec2 uv = vec2(pixel.x / 1672., 1. - pixel.y / 941.);
        vec3 stroke = textureLod(mountainArt, uv, 0.).rgb;
        vec3 wash = textureLod(mountainArt, uv, 1.62).rgb;
        return stroke + .72 * clamp(stroke - wash, -.41 * stroke, .39 * stroke);
      }
      #endif
      varying vec2 ridge;
      varying vec2 land;
      varying vec3 hillside;
      float seed(vec2 p) {
        vec3 cell = fract(p.xyx * .1031);
        cell += dot(cell, cell.yzx + 33.33);
        return fract((cell.x + cell.y) * cell.z);
      }
      float grove(vec2 p) {
        vec2 cell = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(seed(cell), seed(cell+vec2(1.,0.)), f.x),
                   mix(seed(cell+vec2(0.,1.)), seed(cell+vec2(1.)), f.x), f.y);
      }
      void main() {
        float close = ridge.x * .5;
        // A continuous arc coordinate keeps the stands registered to the slope through turns.
        // Warp the crowns at two scales, then draw the catching edges as short, pale flecks.
        vec2 p = land + vec2(18., 31.) * grove(land / 54.);
        vec2 q = mat2(.8,.6,-.6,.8) * p;
        // Suppress subpixel foliage on the far ranges as the camera turns.
        vec2 footprint = fwidth(land);
        float detail = 1. - smoothstep(5., 15., length(footprint));
        float leaves = mix(.5, grove(q / 6.), detail);
        float crowns = grove(p / 17. + .52 * leaves);
        // Draped over the two wooded folds only. The highest, snowy
        // ridge receives no foliage, even in the spring dawn light.
        vec2 face = vec2(land.x, land.y * .78) + vec2(1.1, .64) * (p - land);
        float canopyRelief = natureRangeContrast(face, dFdx(face), dFdy(face))
          * smoothstep(.3, 1.9, ridge.x) * smoothstep(.14, .68, ridge.y);
        crowns = clamp(crowns + .52 * canopyRelief, 0., 1.);
        float stand = .33 * grove(q / 129.) + .22 * grove(p / 49.) + .30 * crowns + .15 * leaves;
        float flush = smoothstep(.47, .62, stand) * (.16 + .76 * close) * smoothstep(.2,.65,ridge.y);
        float lit = smoothstep(.53, .73, stand + .12 * (leaves - .5));
        vec4 site = forestSite(hillside);
        vec2 faceM = vec2(land.x, hillside.y) + forestShift(site);
        vec3 groveLight = forestSample(faceM, dFdx(faceM), dFdy(faceM));
        float range = length(hillside - cameraPosition);
        vec2 toward = normalize(cameraPosition.xz - hillside.xz);
        float sideLight = dot(vec2(-toward.y,toward.x), forestKey.xz);
        float direct = smoothstep(-.38,.82,dot(toward,forestKey.xz)) * smoothstep(.1,.73,daylight);
        float woods = smoothstep(.14,.74,ridge.y) * (.58 + .42 * close);
        #ifdef VALLEY
        woods *= smoothstep(.2,.97,ridge.x);
        #endif
        #ifdef VALLEY
        // Dawn lights the upper folds first. The valley floor holds cool mist under the trees.
        float mist = 1. - smoothstep(.24,.95,ridge.y);
        vec3 dawn = mix(vec3(.235,.086,.155), vec3(.044,.022,.076), close);
        dawn += vec3(.19,.084,.062) * mist + vec3(.062,.025,.012) * lit * (1. - close);
        vec3 night = mix(vec3(.023,.018,.087),vec3(.002,.004,.018), close);
        // Mist rests in horizontal pockets between the cedar slopes. It follows
        // the folds in world metres as the camera climbs and looks back.
        vec2 bank = vec2(land.x / 530., land.y / 98.);
        float vapour = grove(bank + .53 * stand) * .58 + .28 * grove(2.1 * bank) + .14 * crowns;
        float veil = smoothstep(.35,.76,vapour) * (1. - smoothstep(.8,1.,ridge.y));
        float sun = smoothstep(.12,.7,daylight);
        vec3 slope = mix(night, dawn, sun) * (.45 + .91 * stand + .16 * crowns);
        slope += mix(vec3(.036,.032,.093),vec3(.28,.15,.124),sun) * veil;
        #if NIKKO
        // Long ribs of cedar forest. Shade each fold in its own coordinates,
        // with a narrow sunlit lip above the hollow. Broken mist collects in
        // the sheltered faces rather than lifting the entire valley floor.
        vec2 rib = vec2(land.x + (.95 - ridge.x) * land.y, land.y * .62)
          + forestShift(site) * vec2(1.35,.78);
        float spur = grove(rib / 284. + .46 * stand);
        float hollow = grove((rib + vec2(land.y * .36,0.)) / 107. + .59 * spur);
        float flank = .42 * spur + .26 * hollow + .12 * stand + .20 * site.b;
        float edge = smoothstep(.54,.60,flank) * (1. - smoothstep(.60,.65,flank));
        float light = smoothstep(.38,.67,flank);
        float tips = smoothstep(.52,.69,crowns + .26 * (leaves - .5));
        float rim = smoothstep(.94,1.,ridge.y + .042 * (hollow - .5));
        vec3 wood = mix(vec3(.119,.044,.108),vec3(.023,.018,.047),close);
        wood *= .84 + .17 * light + .14 * stand;
        wood += vec3(.037,.015,.008) * (light + edge * tips) * (.72 - .53 * close);
        // A few exposed tips take direct light. The darker stand beneath
        // still reads through the mist. Keep the warm edge narrow enough
        // to avoid turning an entire grove white against the next ridge.
        wood += vec3(.037,.023,.012) * (.42 * rim + .31 * edge) * (.06 + .94 * tips);
        wood += vec3(.058,.042,.045) * (.47 * veil + .53 * mist) * (1. - .42 * close);
        slope = mix(slope, wood, sun);
        // A few clusters of inn lights trace the lower contours of the nearest fold.
        if (close > .4 && daylight < .5) {
          vec2 row = vec2(land.x / 19., land.y / 12. + 2.8 * sin(land.x / 195.));
          float hamlet = smoothstep(.48,.74,grove(land / 225.)) * smoothstep(.75,.93,seed(floor(row)));
          float pane = 1. - smoothstep(.04,.38,length(fract(row) - .5));
          pane *= 1. - smoothstep(.77, .96, ridge.y);
          slope += vec3(2.1,.65,.18) * hamlet * pane * (1. - 2. * daylight);
        }
        #endif
        if (hasMountainArt > .5) {
          float v = 1. - ridge.y;
          #if NIKKO
          // The upper snow line follows Nantai's paired summits. The lower
          // forest follows elevation in metres, independent of the jagged
          // silhouette, so a tall treetop cannot stretch a whole hillside.
          float alpine = smoothstep(.0, .98, paint.z);
          vec2 snowUV = vec2((paint.x - 1092.) / 374., .975 - .0057 * (paint.y - 75.) - 1.29 * v);
          snowUV.x += v * (.5 - snowUV.x) * .18;
          float heightScale = mix(${((reach + 7500) * .127).toFixed(2)}, ${((reach + 4200) * .099).toFixed(2)}, min(1., ridge.x));
          heightScale = mix(heightScale, ${((reach + 2200) * .077).toFixed(2)}, max(0., ridge.x - 1.));
          vec2 firUV = vec2(paint.w * (8. + 2. * ridge.x) + 1.34 * ridge.x,
            .064 + .208 * land.y / heightScale + .023 * sin(land.x / 237.));
          // Fold excess altitude back into the trees. Clamping a long strip
          // to one image row produces vertical streaks on high shoulders.
          firUV.y = .455 - abs(.455 - firUV.y);
          // Resolve the forest's individual crowns at racing speed. The
          // mirrored repeat has an even number of turns at the closing seam.
          vec3 firs = texture2D(mountainArt, firUV, -.53).rgb;
          vec3 snow = texture2D(mountainArt, snowUV, -.33).rgb;
          vec3 weights = vec3(.2126, .7152, .0722);
          float grain = clamp((dot(firs, weights) - .052) / .083, -.57, 1.46);
          float relief = (.09 + .36 * close) * (1. - .58 * mist);
          vec3 forestFace = slope * (1. + relief * grain);
          forestFace += (firs - vec3(dot(firs, weights))) * .42 * sun;
          slope = mix(slope, forestFace, .87 * sun);
          vec3 moon = snow * vec3(.055, .078, .25) + vec3(.006, .005, .019);
          // At first light the shaded snow sees the open morning sky.
          // Only the fluted ridges above the tree line catch the warm key.
          float crest = smoothstep(.54,.94,dot(snow,weights)) * smoothstep(.54,.90,ridge.y);
          vec3 sunrise = snow * vec3(.122,.136,.156) + vec3(.023,.037,.057) + wood * .15;
          sunrise += vec3(.155,.090,.037) * crest;
          slope = mix(slope, mix(moon, sunrise, sun), alpine * smoothstep(.04, .29, snowUV.y));
          #else
          // Use the illustration for the cedar brushwork only. Leave room for
          // aerial perspective through the wooded spurs in front of it.
          float arc = paint.w * (5. + 2. * ridge.x) + 1.36 * ridge.x;
          float u = 1. - abs(fract(arc) * 2. - 1.);
          vec2 forest = vec2(949. + 149. * u, 142. - 16. * u + 101. * min(1.,1.92 * v));
          vec3 cedar = sampleSlope(forest);
          vec3 vapourInk = cedar * vec3(.93,1.,1.04) * (1.27 - .29 * close);
          slope = mix(slope, vapourInk, .42 * (1. - sun) * (1. - smoothstep(.24,.71,v)));
          #endif
        }
        // Break the silhouette into clumps of cedars catching the last
        // light. Keep the snow on the highest peak clear of the foliage.
        float forest = smoothstep(.43,.77,crowns + .47 * (leaves - .5));
        float wooded = smoothstep(.4,1.6,ridge.x) * smoothstep(.32,.92,ridge.y);
        slope *= 1. + wooded * (.36 * forest - .16);
        slope += vec3(.008,.009,.018) * wooded * forest * (1. - sun);
        slope = mix(slope,forestLight(slope,groveLight,sideLight,direct,autumn,
          stand,range,mist,site,hillside), woods * (1. - smoothstep(.26,.62,slope.r)));
        #if NIKKO
        // Layers of backlit mist at the notch in the range. The far ridge
        // receives more of the stray sunlight than the forest at its foot.
        float flare = exp(-10. * abs(paint.w * 6.2831853 - ${SADDLE.toFixed(7)})) * sun;
        // Sky fill lifts the valleys. The closest stand retains a little
        // more of its foliage colour than the distant, hazier slopes.
        slope = mix(vec3(dot(slope, vec3(.2126,.7152,.0722))) * vec3(.93,1.,1.09), slope, .46 + .22 * close + .22 * sun);
        // A temperature inversion follows a common altitude across the
        // valley. The wind opens breaks between the sunlit fingers of mist.
        float height = land.y + 38. * (stand - .5) + 154. * (site.r - .5);
        float ribbon = smoothstep(.36,.69,vapour + .23 * (.5 - site.b))
          * (1. - smoothstep(11.,65. + 74. * site.g,abs(height - 375.)));
        slope = mix(slope, vec3(.255,.193,.164), .39 * sun * ribbon * (1. - .76 * close));
        slope += sun * vec3(.047,.045,.044) * (1. - .84 * close);
        slope += vec3(.45,.155,.061) * flare * (.48 - .42 * close) * (.47 + .53 * rim);
        #else
        // Cool moonlit folds recede into the mist, with the nearest stand in silhouette.
        float spur = grove(vec2(land.x + land.y * .62, land.y * .32) / 193. + .34 * stand);
        vec3 haze = vec3(.025,.032,.054) * (1. - close) + vec3(.008,.011,.029) * mist;
        slope += (1. - sun) * (haze + vec3(.009,.012,.032) * spur * spur * (.6 + stand));
        // Snow in moonlight picks up the cool overcast sky. Reserve the
        // warm lights of the switchback for the inhabited slopes below.
        float grey = dot(slope, vec3(.2126,.7152,.0722));
        // The moonlit rim is still blue at distance. Keep the darker
        // middle slope distinct from the more violet, hazy far ridge.
        float crest = smoothstep(.76,.99,ridge.y) * (.38 + .62*spur);
        vec3 basalt = grey * vec3(.133,.168,.235) + vec3(.004,.007,.013) * (1. - close);
        basalt += vec3(.005,.009,.015) * crest * lit * (1. - close);
        slope = mix(basalt, slope, sun);
        // The near cedars already receive the road's blue mist. The remote
        // slopes are drawn beyond that fog volume, so they need their own
        // airlight or the sky between the trees reads as hanging branches.
        // Pool it in hollows and keep the high crests dark against the moon.
        float hollow = 1. - smoothstep(.45, 1.02, ridge.y + .082 * (spur - .5));
        float vapourBand = (.56 + .44 * vapour) * hollow;
        // The lowered saddle exposes the near range through the cedar
        // tops. Use height in metres as well as fractional height so the
        // mist reaches the low notch without washing out the high spurs.
        float gapMist = 1. - smoothstep(385.,1170.,land.y + 126. * (spur - .5));
        vec3 airlight = vec3(.042,.022,.085) * vapourBand
          + vec3(.012,.005,.039) * (1. - close) + vec3(.003,.004,.013);
        airlight += vec3(.025,.022,.065) * gapMist * (.64 + .36 * vapour);
        // On a photographed course the mist is what a lens records on a wet night: cloud lit by a small town, a dim grey
        // blue (the grade warms it: a neutral mist turned the ridges olive). In the painting's violet it stood behind
        // the cedars at the start like a lit backcloth.
        float murk = dot(airlight, vec3(.2126,.7152,.0722));
        airlight = mix(airlight, murk * vec3(.46,.57,1.12), photoCourse);
        slope += airlight * (1. - sun);
        if (ridge.x > 1.5 && daylight < .59) {
          // The two arms of a switchback meet in a rounded bend at the shoulder.
          // A continuous distance field keeps the guardrail thin through the turn.
          float along = paint.x + 510.;
          float level = land.y / 1.26 - paint.y;
          float bend = 23. + (.054 + .013 * sin(along * .0048)) * max(0.,along);
          float edge = length(vec2(min(0.,along),level)) - bend;
          float px = max(1., .5 * length(fwidth(land)));
          float uphill = step(0.,level);
          float run = along + uphill * 24. + 7. * sin(along / 96.);
          float pole = (fract(run / 59.) - .5) * 59.;
          float lamp = length(vec2(pole,edge + (1. - 2. * uphill) * 10.));
          float visible = .13 + .87 * smoothstep(.35,.68,grove(vec2(run / 82.,uphill * 31.)) + .21 * stand);
          visible *= paint.z * smoothstep(.005,.069,1. - ridge.y) * (1. - smoothstep(.14,.59,daylight));
          float rail = 1. - smoothstep(1., 3. + px, abs(edge));
          float halo = exp(-lamp * .068) * smoothstep(-6.,15.,along);
          float core = (1. - smoothstep(1.,4. + px,lamp)) * smoothstep(0.,10.,along);
          slope += visible * (vec3(.28,.085,.021) * (rail + 1.3 * halo) +
            vec3(2.8,1.17,.32) * core * min(1.,4. / px));
          // Warm rows of shoji in small, separated inns below the pass.
          vec2 plot = land / vec2(149.,93.);
          vec2 room = fract(plot) * vec2(12.,8.);
          vec2 cell = floor(room);
          float inn = step(.77,seed(floor(plot))) * step(.2,ridge.y) * (1. - smoothstep(.48,.68,ridge.y));
          inn *= step(cell.x,5.) * step(cell.y,1.) * step(.27,seed(cell + floor(plot)));
          vec2 pane = 1. - smoothstep(vec2(.17,.04),vec2(.5,.39),abs(fract(room) - .5));
          slope += vec3(1.28,.48,.13) * inn * pane.x * pane.y * (1. - sun);
        }
        #endif
        slope *= 1. + canopyRelief * (.56 - .37 * veil);
        #else
        vec3 shade = mix(vec3(.084,.069,.112), vec3(.018,.023,.034), close);
        vec3 maple = mix(vec3(.178,.018,.046), vec3(.47,.049,.024), lit);
        vec3 green = mix(vec3(.028,.054,.072), vec3(.092,.129,.074), lit);
        vec3 slope = mix(shade, mix(green, maple, autumn), flush);
        slope *= (.72 + .42 * crowns + .22 * leaves) * (.72 + .40 * ridge.y);
        slope += mix(vec3(.07,.06,.02),vec3(.21,.036,.005),autumn) * flush * smoothstep(.71,.84,leaves);
        slope *= (1. + canopyRelief * .62) * mix(.055, .85, smoothstep(.18,.6,daylight));
        slope = mix(slope,forestLight(slope,groveLight,sideLight,direct,autumn,
          stand,range,1. - ridge.y,site,hillside), woods);
        #endif
        // The stand at the crest follows its own strip, including at
        // overlapping spurs. Preserve Nantai's snow and the high skyline.
        if (woods > .5 && ridge.y > .7) {
          float below = (hillside.y + 60.) * (1. - ridge.y) / ridge.y;
          if (below < 32.) {
            float clearance = forestCrest(land.x,footprint.x * .65,ridge.x + 3.,site,26. - below,groveLight);
            float resolved = 1. - smoothstep(7., 18., footprint.x);
            if (mix(below - 9., clearance, resolved) < 0.) discard;
            float rimLight = (1. - smoothstep(14.,32.,below)) * resolved;
            slope *= 1. + rimLight * (.72 * groveLight.r + .31 * sideLight * (groveLight.g - .5) - .44);
          }
        }
        gl_FragColor = vec4(slope, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = material.name;
  const artReady = valley ? loadMountain(material, route) : undefined;
  mesh.frustumCulled = false;
  return Object.assign(mesh, { artReady });
}
