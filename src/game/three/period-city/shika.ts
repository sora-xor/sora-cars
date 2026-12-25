import * as THREE from 'three';
import { decorateWorldGi } from '../world-gi';
import { decodeModel } from './baked-model';
import { SIKA_BONES, SikaPose } from './shika-pose';
import { SPRITE_LAYOUT, spriteRow } from './street-sprites';

const CAPACITY = 32;
const STAG = spriteRow('deer-stag');

const skin = `
  uniform highp sampler2D sikaJoints;
  attribute vec3 _finish;
  mat4 sikaTransform(float index) {
    ivec2 tc = ivec2(int(index + .5)*3, gl_InstanceID);
    return transpose(mat4(
      texelFetch(sikaJoints, tc, 0),
      texelFetch(sikaJoints, tc + ivec2(1,0), 0),
      texelFetch(sikaJoints, tc + ivec2(2,0), 0),
      vec4(0.,0.,0.,1.)));
  }
`;
const pose = `
  mat4 joint = sikaTransform(_finish.x)*(1.-_finish.z) + sikaTransform(_finish.y)*_finish.z;
`;
const vary = 'varying vec3 vHide, vFur;\n';
const flecks = `
float summerCoat(vec3 p, float hashPhase) {
    // Rows follow the arch of the barrel and sweep over the shoulder.
    float y = abs(p.y), x = p.x, h = p.z - .24*x*x;
    float zones = smoothstep(.025,.085,y) *
       (1.-smoothstep(.328,.41,abs(x))) *
       smoothstep(.447,.568,h) * (1.-smoothstep(.77,.826,h));
    vec2 uv = vec2(13.5*x + .092*sin(38.*h + 4.*x),
                   19.*h + .13*sin(21.*x + 2.*h));
    uv.x += .5*mod(floor(uv.y),2.);
    vec2 tile = floor(uv);
    float r = 1.127*tile.x + 3.739*tile.y + hashPhase + step(0.,p.y)*2.342;
    vec2 center = .5 + vec2(.21*sin(19.7*r),.171*sin(35.7*r));
    vec2 d = (fract(uv) - center)*vec2(1.28,1.);
    float radius = .223+.067*sin(7.1*r);
    float keep = smoothstep(-.995,-.738,sin(17.03*r));
    return zones*keep*(1.-smoothstep(radius-.07,radius+.04,length(d)));
}
`;

function sikaMaterials(palette: THREE.DataTexture, weather: { value: THREE.Vector2 }) {
  const coat = new THREE.MeshStandardMaterial({ vertexColors: true });
  coat.name = 'Kasuga / spotted coat';
  coat.onBeforeCompile = shader => {
    shader.uniforms.sikaJoints = { value: palette };
    shader.uniforms.sikaWeather = weather;
    shader.vertexShader = skin + vary + 'attribute vec3 _surface;\n' + shader.vertexShader
      .replace('#include <beginnormal_vertex>', pose + `
        vec3 objectNormal = mat3(joint) * normal;
        vHide = vec3(position.x, -position.z, position.y);
        vFur = vec3(_surface.xy, instanceColor.r);
      `)
      .replace('#include <begin_vertex>', 'vec3 transformed = (joint * vec4(position,1.)).xyz;');
    shader.fragmentShader = 'uniform vec2 sikaWeather;\n' + vary + flecks + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        // Both patches and guard hairs stay attached to the rest surface.
        // Remove one frequency band at a time as the car draws away.
        float kind = floor(vFur.y + .5);
        float strand = (kind == 1. || kind == 5.) ? 1. : 0.;
        vec3 footprint = fwidth(vHide);
        float focus = 1. - smoothstep(.16,.58,max(footprint.x*13.5, footprint.z*19.));
        float spot = kind == 1. ? summerCoat(vHide,vFur.z*37.) * focus : 0.;
        float autumn = sikaWeather.x, rain = sikaWeather.y;
        // The winter guard hairs darken the flanks and conceal the summer
        // pattern. Keep the throat, rump patch and inner ears lighter.
        float russet = smoothstep(.038,.25,diffuseColor.r-diffuseColor.b);
        vec3 winter = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb,vec3(.29,.60,.11))),.36);
        diffuseColor.rgb = mix(diffuseColor.rgb, winter*.76, autumn*strand*russet);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.875,.697,.472), mix(.86,.16,autumn)*spot);
        diffuseColor.rgb *= 1. - .23*strand*rain;
        vec3 seed = fract(floor(vec3(vHide.x*143.,vHide.y*711.,(vHide.z-.23*vHide.x)*756.))*.1031);
        seed += dot(seed,seed.yzx+19.19);
        float fibre = (fract((seed.x+seed.y)*seed.z)-.5)*strand*(1.-smoothstep(.0006,.003,length(footprint)));
        // Coarser locks lie along the flank and remain visible after the
        // individual hairs have fallen below a pixel.
        vec2 locks = vec2(vHide.x*48., (vHide.z-.14*vHide.x+.28*vHide.y)*238.);
        float tuft = sin(locks.y*2.8 + 1.4*sin(locks.x) + .8*sin(locks.y*3.81));
        tuft *= strand * (1.-smoothstep(.002,.009,length(footprint)));
        diffuseColor.rgb *= 1. + .37*fibre + (.045+.041*rain)*tuft;
        float roughnessFactor = clamp(vFur.x + fibre*.18 + tuft*.048 - strand*rain*.27, .12, 1.);
      `)
      .replace('#include <emissivemap_fragment>', `
        float rim = pow(1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.), 3.);
        totalEmissiveRadiance = diffuseColor.rgb * (vec3(.11,.124,.126) + .22*strand*rim + (kind == 4. ? 1.6 : 0.));
      `);
  };
  decorateWorldGi(coat, { fill: 1.7, shops: 0, lamps: .7, floor: .04, key: 'sika' });
  const shadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  shadow.onBeforeCompile = shader => {
    shader.uniforms.sikaJoints = { value: palette };
    shader.vertexShader = skin + shader.vertexShader.replace('#include <begin_vertex>', pose +
      'vec3 transformed = (joint * vec4(position,1.)).xyz;');
  };
  return { coat, shadow };
}

async function load(signal: AbortSignal) {
  const response = await fetch(import.meta.env.BASE_URL + 'assets/models/kasumi/shika.glb', { signal });
  if (!response.ok) throw new Error(response.statusText);
  return decodeModel(await response.arrayBuffer());
}

/** Preserve Nara's seeded positions, pacing paths, slope heights and original
 * sprites at distance. One palette and one instance batch for the entire herd. */
export class SikaHerd {
  readonly group = new THREE.Group();
  readonly ready: Promise<void>;
  private readonly controller = new AbortController();
  private readonly rig = new SikaPose();
  private readonly rows = new Float32Array(CAPACITY * SIKA_BONES * 12);
  private readonly palette = new THREE.DataTexture(this.rows, SIKA_BONES * 3, CAPACITY, THREE.RGBAFormat, THREE.FloatType);
  private readonly matrix = new THREE.Matrix4();
  private readonly size = new THREE.Vector3();
  private readonly dye = new THREE.Color();
  private readonly weather = { value: new THREE.Vector2() };
  private readonly sole = new THREE.Vector3();
  private readonly footprint = new THREE.Matrix4();
  private readonly shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(.24, .20).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({ color: 0x110c08, transparent: true, depthWrite: false, polygonOffset: true,
      polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), CAPACITY * 4);
  private mesh?: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

  constructor(read = load) {
    const { signal } = this.controller;
    this.group.name = 'Kasuga / herd';
    this.ready = read(signal).then(g => {
      if (signal.aborted) { g.dispose(); return; }
      if (!g.hasAttribute('_surface') || !g.hasAttribute('_finish')) {
        g.dispose();
        throw new Error('Missing sika skin weights');
      }
      const { coat, shadow } = sikaMaterials(this.palette, this.weather);
      const mesh = this.mesh = new THREE.InstancedMesh(g, coat, CAPACITY);
      mesh.name = 'Kasuga / sika';
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.customDepthMaterial = shadow;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, this.dye);
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      const shade = this.shade;
      shade.name = 'Kasuga / hoof contact';
      shade.count = 0; shade.frustumCulled = false;
      shade.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      shade.material.onBeforeCompile = shader => {
        shader.vertexShader = 'varying vec2 vHoof;\n' + shader.vertexShader
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n vHoof = uv*2.-1.;');
        shader.fragmentShader = 'varying vec2 vHoof;\n' + shader.fragmentShader
          .replace('#include <alphamap_fragment>', 'diffuseColor.a *= .74*(1.-smoothstep(.04,.87,dot(vHoof,vHoof)));');
      };
      this.group.add(mesh, shade);
    }).catch(error => { if (!signal.aborted) console.warn('Using Nara deer sprites', error); });
  }

  update(cards: THREE.InstancedMesh, a: THREE.InstancedBufferAttribute, b: THREE.InstancedBufferAttribute,
    covered: THREE.InstancedBufferAttribute, origin: { x: number; z: number }, time: number, cellHeight: number, autumn = false, wetness = 0) {
    const mesh = this.mesh;
    if (!mesh) return;
    this.weather.value.set(autumn ? 1 : 0, THREE.MathUtils.clamp(wetness, 0, 1));
    this.shade.count = 0;
    const positions = cards.instanceMatrix.array;
    let count = 0;
    for (let i = 0; i < cards.count && count < CAPACITY; i++) {
      if (a.getY(i) !== SPRITE_LAYOUT.deer) continue;
      const x = positions[i*16+12], y = positions[i*16+13], z = positions[i*16+14], phase = a.getW(i);
      if ((x-origin.x)**2 + (z-origin.z)**2 > (51+phase*9)**2) continue;
      const stag = a.getX(i) === STAG, scale = b.getZ(i)/cellHeight * (stag ? 1 : .91);
      this.rig.pose(a.getZ(i), stag, phase, time, scale);
      this.rig.write(this.rows, count);
      this.matrix.makeRotationY(b.getX(i) - Math.PI/2).scale(this.size.setScalar(scale)).setPosition(x, y, z);
      mesh.setMatrixAt(count, this.matrix);
      // The existing broad shadow stays under the belly. At each step the
      // contact patch travels with its own toe and vanishes as it lifts.
      if (a.getZ(i) !== 4) for (let k = 10; k < SIKA_BONES; k += 4) {
        this.sole.set(k < 15 ? .355 : -.313, 0, k % 8 === 2 ? -.09 : .09).applyMatrix4(this.rig.joints[k]);
        const radius = Math.max(0, 1 - 22*this.sole.y);
        if (!radius) continue;
        this.sole.y = .009;
        this.sole.applyMatrix4(this.matrix);
        this.footprint.copy(this.matrix).scale(this.size.setScalar(radius)).setPosition(this.sole);
        this.shade.setMatrixAt(this.shade.count++, this.footprint);
      }
      mesh.setColorAt(count++, this.dye.setRGB(.81 + .3*phase, .84 + .23*phase, .84 + .17*phase));
      covered.setX(i, 1);
    }
    mesh.count = count;
    if (this.shade.count) this.shade.instanceMatrix.needsUpdate = true;
    if (count) {
      this.palette.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = covered.needsUpdate = true;
    }
  }

  clear() { this.shade.count = 0; if (this.mesh) this.mesh.count = 0; }

  dispose() {
    this.controller.abort();
    this.palette.dispose();
    this.shade.geometry.dispose();
    this.shade.material.dispose();
    this.shade.dispose();
    if (this.mesh) {
      this.mesh.geometry.dispose();
      this.mesh.material.dispose();
      this.mesh.customDepthMaterial?.dispose();
      this.mesh.dispose();
      this.mesh = undefined;
    }
    this.group.clear();
  }
}
