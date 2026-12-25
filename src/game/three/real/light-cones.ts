import * as THREE from 'three';
import { MIST_HEIGHT, MIST_LATTICE_GLSL, type RealFog, worldToMist } from './light-fog';
import { ADD_LIGHT_KEEP_ALPHA, MAX_HALOS } from './light-halos';

/**
 * The street lamps' light in the wet air under them (round 27, LIGHT): the rain and mist a lamp's cone passes through
 * scatter a little of its light toward the camera, so each lamp stands in a soft cone of lit air, brightest under the
 * lens and fading toward the road (the target's rainy night; the lit streaks inside it are rain.ts's).
 *
 * Analytic, not marched: a camera-facing upright quad through each lamp's axis, and per pixel the single-scattering
 * integral along the view ray through the lamp's light, taken across the ray at that pixel's place beside the axis.
 * A point light of intensity I seen along a line at distance D from it gives I times the integral of ds / (D^2 + s^2),
 * 2 atan(s1 / D) / D over the chord the cone cuts (|s| < s1 = sqrt((h tan a)^2 - x^2) at depth h under the lens, x off
 * the axis). The lamp's distribution is real/light.ts's: the pool's cone (its soft edge the mean of a narrower and a
 * wider cone) over the flat skirt at its share. Times the wet air's scattering over 4 pi (isotropic), dimmed by the haze
 * between the lamp and the camera as the halos are, and faded out past CONE_FAR (a far row stacks into a band).
 *
 * Cost: one draw of up to MAX_HALOS quads, additive into the HDR world before the tone map, depth tested; a sqrt and two
 * atans per covered pixel (a near lamp's quad covers much of the frame).
 */
export const CONE_LENGTH = 10, CONE_WIDTH = 7, CONE_FAR = 140;
/**
 * The wet air's scattering per metre at the mood's halo share 1 (rain's 1.4): drizzle and mist over a wet street, a
 * steady rain's (a 25 mm/h downpour scatters about 2e-3 per metre in its drops alone, rain.ts). Round 27 rain2: .004
 * lit the hero's street like smoke, .0014 hardly showed; .0024 wraps the near lamps in warm air.
 */
export const CONE_SIGMA = 0.0024;
/**
 * The skirt's share in the air, of its share on the road: the wide skirt (to 75 degrees from nadir) lit a ball of air
 * round every lamp, and a street's overlapping balls filled it with an amber smoke (round 27 rain1).
 */
export const CONE_SKIRT_AIR = 0.25;

export class RealLampCones {
  private readonly at = new Float32Array(MAX_HALOS * 4);
  private readonly attribute = new THREE.InstancedBufferAttribute(this.at, 4);
  private readonly geometry = new THREE.InstancedBufferGeometry();
  readonly uniforms = {
    coneColour: { value: new THREE.Color() },
    coneGain: { value: 0 },
    coneTan: { value: Math.tan(34 * Math.PI / 180) },
    coneSkirtTan: { value: Math.tan(75 * Math.PI / 180) },
    coneSkirt: { value: 0.3 },
    coneFog: { value: 0 },
    coneMist: { value: 0 },
    mistLattice: { value: null as THREE.Data3DTexture | null },
    mistSpace: { value: new THREE.Matrix4() },
    mistLevel: { value: 0 },
  };
  readonly mesh: THREE.Mesh;

  constructor() {
    const quad = new THREE.PlaneGeometry(2, 2);
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.getAttribute('position'));
    this.attribute.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('coneAt', this.attribute);
    this.geometry.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name: 'Real lamp cones', uniforms: this.uniforms,
      transparent: true, depthWrite: false, depthTest: true, ...ADD_LIGHT_KEEP_ALPHA, fog: false, toneMapped: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 coneAt;
        uniform float coneFog, coneMist;
        uniform mat4 mistSpace;
        varying vec2 vLocal;
        varying vec3 vMist;
        varying float vThrough;
        void main() {
          vec3 head = coneAt.xyz;
          vec2 toCamera = cameraPosition.xz - head.xz;
          float across = length(toCamera);
          vec2 side = across > 1e-3 ? vec2(-toCamera.y, toCamera.x) / across : vec2(1., 0.);
          float x = position.x * ${CONE_WIDTH.toFixed(1)};
          // y = 1 a little over the lens (nothing is lit there), y = -1 the cone's foot.
          float h = mix(-.2, ${CONE_LENGTH.toFixed(1)}, .5 - .5 * position.y);
          vec3 world = head + vec3(side.x * x, -h, side.y * x);
          vMist = (mistSpace * vec4(world, 1.)).xyz;
          // Drawn a little in front of the lamp's axis, so its own post never cuts the cone.
          if (across > 1e-3) world.xz += toCamera / across * .4;
          vLocal = vec2(x, h);
          float distance = length(cameraPosition - head);
          // The same air as the fog between the lamp and the camera: the haze and the ground mist (real/light-fog.ts).
          float rise = max((head.y - cameraPosition.y) / ${MIST_HEIGHT.toFixed(1)}, -3.);
          float path = abs(rise) > 1e-3 ? (1. - exp(-rise)) / rise : 1. - .5 * rise;
          vThrough = exp(-pow(coneFog * distance, 2.) - coneMist * distance * path) * coneAt.w
            * (1. - smoothstep(${(CONE_FAR * 0.55).toFixed(1)}, ${CONE_FAR.toFixed(1)}, distance));
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
        }`,
      fragmentShader: /* glsl */ `
        ${MIST_LATTICE_GLSL}
        uniform vec3 coneColour;
        uniform float mistLevel;
        uniform float coneGain, coneTan, coneSkirtTan, coneSkirt;
        varying vec2 vLocal;
        varying vec3 vMist;
        varying float vThrough;
        // The integral of 1 / (D^2 + s^2) over the chord a cone of half-angle tangent t cuts at depth h, x^2 off the axis.
        float chord(float h, float x2, float t, float d) {
          float r = h * t;
          return 2. * atan(sqrt(max(r * r - x2, 0.)) / d) / d;
        }
        void main() {
          float h = vLocal.y;
          if (h <= 0. || vThrough <= 0.) discard;
          float x2 = vLocal.x * vLocal.x;
          float d = sqrt(x2 + h * h + .04);
          float core = .5 * (chord(h, x2, coneTan * .8, d) + chord(h, x2, coneTan * 1.2, d));
          // Let the wind open gaps in the cone. A soft edge hides the
          // two analytic chord boundaries without blurring the lamp head.
          if (mistLevel > 0. && core > 0.) {
            float density = mistDensity(vMist);
            float r = abs(vLocal.x) / max(.001, h * coneTan);
            float veil = (.76 + .91 * smoothstep(.57, 1.43, density))
              * (1. - smoothstep(.45, 1.2, r));
            core *= mix(1., veil, mistLevel);
          }
          float field = mix(core, chord(h, x2, coneSkirtTan, d), coneSkirt);
          field *= (1. - smoothstep(${(CONE_WIDTH * 0.6).toFixed(2)}, ${CONE_WIDTH.toFixed(1)}, abs(vLocal.x)))
            * (1. - smoothstep(${(CONE_LENGTH * 0.7).toFixed(1)}, ${CONE_LENGTH.toFixed(1)}, h));
          gl_FragColor = vec4(coneColour * (coneGain * field * vThrough), 1.);
        }`,
    });
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.name = 'Real lamp cones';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    this.mesh.visible = false;
  }

  /**
   * This frame's lamps: their lens centres (nearest first), the lamp colour at unit luminance, the lamps' intensity
   * (cd), the wet air's scattering per metre, the pool's half-angle (rad), the skirt's share and its reach (cos from
   * nadir), the fog density and the mist along the camera's own height. No allocation.
   */
  update(heads: readonly THREE.Vector3[], colour: THREE.Color, intensity: number, sigma: number, cone: number,
    skirt: number, skirtCos: number, fogDensity: number, mistAtCamera: number): void {
    const count = Math.min(heads.length, MAX_HALOS);
    for (let i = 0; i < count; i++) {
      const head = heads[i]!;
      this.at[i * 4] = head.x; this.at[i * 4 + 1] = head.y; this.at[i * 4 + 2] = head.z; this.at[i * 4 + 3] = 1;
    }
    this.geometry.instanceCount = count;
    this.attribute.needsUpdate = true;
    this.attribute.clearUpdateRanges(); this.attribute.addUpdateRange(0, count * 4);
    const u = this.uniforms;
    u.coneColour.value.copy(colour);
    u.coneGain.value = Math.max(sigma, 0) / (4 * Math.PI) * Math.max(intensity, 0);
    u.coneTan.value = Math.tan(THREE.MathUtils.clamp(cone, 0.05, 1.4));
    u.coneSkirt.value = THREE.MathUtils.clamp(skirt, 0, 1) * CONE_SKIRT_AIR;
    u.coneSkirtTan.value = Math.tan(Math.acos(THREE.MathUtils.clamp(skirtCos, 0.05, 0.99)));
    u.coneFog.value = fogDensity;
    u.coneMist.value = mistAtCamera;
  }

  placeMist(fog: RealFog, time: number, night: number): void {
    const u = this.uniforms;
    u.mistLattice.value = fog.lattice;
    u.mistLevel.value = fog.lattice ? THREE.MathUtils.smoothstep(fog.mist, 0, .003) * night : 0;
    worldToMist(u.mistSpace.value, time, fog.wind);
  }

  dispose(): void { this.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
