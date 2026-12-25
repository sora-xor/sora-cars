import * as THREE from 'three';
import { decorateWorldGi } from '../world-gi';
import { photoCourse } from './photo-course';
import { hashInts, type PeriodDistrict } from '../period-city/layout';

// One club banner on each open verge in about 90 m. Stagger the two sides
// and derive the site from the wrapped rail station so it survives a lap.
const OPEN = new Set<PeriodDistrict>(['forest', 'rural', 'park', 'ravine', 'harbour', 'freight-yard', 'quay']);
export function clubSite(station: number, side: number, district?: PeriodDistrict): boolean {
  if (!district || !OPEN.has(district)) return false;
  const group = Math.floor(station / 18), seed = hashInts(group, 1986);
  // A banner every 90 m reads as wallpaper in a photograph. The two photographed courses hang half as many.
  if (photoCourse.value > .5 && (seed >>> 5) & 1) return false;
  const first = side === (seed & 1 ? -1 : 1);
  return station - group * 18 === (first ? 1 + (seed >>> 1) % 6 : 10 + (seed >>> 8) % 6);
}

/** Short lengths of dyed bunting for shopping streets. Each verge has one
 * prospective bay in twelve, always offset from the opposite pavement. */
const SHOPPING = new Set<PeriodDistrict>(['kanda', 'town', 'nikko', 'onsen', 'office']);
export function pipeClubSite(index: number, side: number, district?: PeriodDistrict): boolean {
  return !!district && SHOPPING.has(district) && index >= 0 && index % 12 === (side > 0 ? 2 : 8);
}

function cotton(strip: THREE.Texture, clock: THREE.IUniform<number>) {
  const mat = new THREE.MeshStandardMaterial({
    map: strip, vertexColors: true, roughness: .92, envMapIntensity: .58,
    emissiveMap: strip, emissive: 0xffffff, emissiveIntensity: .063,
  });
  mat.onBeforeCompile = shader => {
    shader.uniforms.clubTime = clock;
    const varying = 'varying float vClubInk;\n';
    shader.vertexShader = varying + `
      uniform float clubTime;
      attribute float clubInk;
      attribute float cotton;
    ` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        vClubInk = cotton > .5 ? clubInk : -1.;
        float phase = dot(instanceMatrix[3].xz, vec2(.26,.47)) - clubTime * 2.85;
        float a = 22. * uv.x + 3.6 * uv.y + phase;
        float b = 39. * uv.x - 5. * uv.y + phase * 1.43;
        float wave = .7 * sin(a) + .3 * sin(b);
        // The wind pulls at the free hem, never at the straps.
        float freeEdge = cotton * (1. - smoothstep(.02,.90,uv.y));
        float billow = freeEdge * (.012 + .017 * wave);
        objectNormal.z += .017 * freeEdge * (15.4 * cos(a) + 11.7 * cos(b)) / 3.72;
        objectNormal.y -= .017 * freeEdge * (2.52 * cos(a) - 1.5 * cos(b)) / .58125;`)
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        transformed.x += billow;
        transformed.y += .28 * billow;`);
    shader.fragmentShader = varying + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 printColour = texture2D(map, vMapUv).rgb;
        vec2 mm = vMapUv * vec2(3720.,581.25);
        vec2 span = fwidth(mm);
        float grain = 1. - smoothstep(2., 6., max(span.x,span.y));
        // Overprint the two street colours using the car strip as a
        // stencil. Keep the central white keyline and original red disc.
        float radius = length(mm - vec2(1860.,290.625));
        float blur = clamp(.5 * (span.x + span.y), 2., 40.);
        if (vClubInk > .5) {
          vec3 dye = vClubInk > 1.5 ? vec3(.028,.075,.153) : vec3(.59,.018,.028);
          vec3 reverse = mix(vec3(.98,.93,.79), dye, smoothstep(.02,.89,printColour.g));
          printColour = mix(printColour, reverse, smoothstep(238.-blur,238.+blur,radius));
        }
        if (vClubInk >= 0.) {
          vec2 edge = min(mm,vec2(3720.,581.25)-mm);
          float seam = min(abs(edge.x-18.), abs(edge.y-14.));
          float thread = 1. - smoothstep(.75,1.6 + blur * .35,seam);
          float grainShade = .041 * sin(mm.x*1.55) + .023 * cos(mm.y*1.84);
          // Pull lines fan out from the four eyelets. Filter the fine
          // puckering out before it aliases in a moving chase camera.
          float run = min(abs(edge.x - 44.), abs(edge.x - 1593.));
          float down = 581.25 - mm.y;
          float crease = length(vec2(run, .34 * down)) * .061 - .045 * down;
          float pull = (1. - smoothstep(60.,550.,run + .35 * down))
            * (1. - smoothstep(13.,40.,span.x));
          float ribs = .12 * sin(crease) + .075 * sin(1.64 * crease);
          printColour *= 1. + ribs * pull + grain * (grainShade - thread * (.41 + .28 * sin(.83 * (mm.x+mm.y))));
        }
        diffuseColor.rgb *= printColour;`)
      .replace('#include <emissivemap_fragment>', `
        totalEmissiveRadiance *= diffuseColor.rgb * (vClubInk > .5 ? 1.95 : 1.);`);
  };
  decorateWorldGi(mat, { fill: .68, shops: .34, lamps: .24, wrap: .67, key: 'club-cotton' });
  return mat;
}

/** In the rolled beam's local frame, +X always faces traffic. The eyelets
 * hold the upper hem tight against the steel. Between them the cotton
 * sags, with a little road spray and the deepest creases at the free hem. */
function cloth(): THREE.BufferGeometry {
  const position: number[] = [], colour: number[] = [], uv: number[] = [], index: number[] = [];
  const width = 3.72, height = width * 160 / 1024, top = .132;
  function vertex(x: number, y: number, z: number, shade: number, u = .018, v = .5) {
    position.push(x, y, z); colour.push(shade, shade, shade); uv.push(u, v);
  }
  const rows = [0, .026, .055, .24, .48, .72, .94, .977, 1];
  const n = 48;
  for (const [j, v] of rows.entries()) for (let i = 0; i <= n; ++i) {
    const u = i / n, wave = Math.sin(2 * Math.PI * u);
    const fold = Math.sin(71 * u + v * 3) + .75 * Math.sin(26 * u - v * 4);
    const seam = i === 0 || i === n || v === 0 || v === 1;
    // Equal slack between side and centre ties. Flat immediately under
    // the fasteners, with the greatest depth at the free edge.
    const span = Math.min(1, Math.max(0, (Math.abs(u - .5) * width - .267) / 1.549));
    const slack = 4 * span * (1 - span);
    const lift = .012 * (1 - v) * fold + slack * (.012 + .019 * wave * wave);
    const shade = (seam ? .58 : .84) - .16 * (1 - v) ** 3 + .052 * fold;
    vertex(.082 + lift + .012 * Math.exp(-700 * (u - .5) ** 2), top - height * (1 - v) - .027 * slack, (.5 - u) * width, shade, u, v);
    const a = j * (n + 1) + i;
    if (j && i) index.push(a - n - 2, a - n - 1, a, a, a - 1, a - n - 2);
  }
  // Two centre ties straddle the pipe rail's big cast post. All four
  // straps fit the top pipe as well as the high fold of the W-beam.
  const fabricCount = position.length / 3;
  // Sample the blank end of the strip, so hardware needs no second material.
  for (const z of [-width * .5 + .044, -.267, .267, width * .5 - .044]) {
    const centre = position.length / 3;
    vertex(.088, .089, z, .04);
    for (let i = 0; i <= 10; i++) {
      const angle = i * Math.PI / 5, y = Math.sin(angle), s = -Math.cos(angle);
      vertex(.092, .089 + y * .013, z + s * .013, .53);
      vertex(.087, .089 + y * .024, z + s * .024, .11);
      const a = centre + i * 2 + 1;
      if (i) index.push(centre, a - 2, a, a - 2, a - 1, a + 1, a + 1, a, a - 2);
    }
    const strap = [[.095, .085], [.094, .138], [.076, .154], [-.02, .154], [-.03, .138], [-.037, .058]];
    for (const [i, [x, y]] of strap.entries()) {
      const a = position.length / 3;
      vertex(x, y, z + .009, .072); vertex(x, y, z - .009, .072);
      if (i) index.push(a - 2, a - 1, a + 1, a + 1, a, a - 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('cotton', new THREE.BufferAttribute(new Float32Array(position.length / 3).fill(1, 0, fabricCount), 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** One draw for the entire moving rail window. Share the car's strip,
 * including its exact master emblem and delayed image upload. */
export class ClubBanners extends THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  private readonly mount = new THREE.Matrix4();

  private readonly centre = new THREE.Vector3();
  private readonly ink: THREE.InstancedBufferAttribute;

  constructor(strip: THREE.Texture, clock: THREE.IUniform<number> = { value: 0 }) {
    // 98 full bays either side. At most one in six of the pipe bays and
    // two in eighteen of the open ones, plus partial groups at a lap seam.
    super(cloth(), cotton(strip, clock), 40);
    this.ink = new THREE.InstancedBufferAttribute(new Float32Array(this.instanceMatrix.count), 1);
    this.geometry.setAttribute('clubInk', this.ink.setUsage(THREE.DynamicDrawUsage));
    this.name = 'SORA Motor Club • roadside banners';
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.count = 0; this.receiveShadow = true; this.frustumCulled = false;
  }

  /** Take the exact pitch and heading of the installed beam. Keep the
   * roundel circular on the outside of a bend and leave short bays bare. */
  hang(beam: THREE.Matrix4): void {
    const m = beam.elements;
    if (m[8] ** 2 + m[9] ** 2 + m[10] ** 2 < 4 * 4) return;
    this.mount.extractRotation(beam).copyPosition(beam);
    this.ink.setX(this.count, 0);
    this.setMatrixAt(this.count++, this.mount);
  }

  hangPipe(start: THREE.Vector3, end: THREE.Vector3, side: number, station: number): void {
    if (start.distanceToSquared(end) < 4 ** 2) return;
    this.centre.lerpVectors(start, end, .5);
    this.mount.lookAt(side > 0 ? start : end, this.centre, this.up).setPosition(this.centre);
    this.ink.setX(this.count, 1 + (hashInts(station, 1986) & 1));
    this.setMatrixAt(this.count++, this.mount);
  }

  upload(): void {
    if (!this.count) return;
    this.instanceMatrix.needsUpdate = this.ink.needsUpdate = true;
  }
}
