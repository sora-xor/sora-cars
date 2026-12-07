import * as THREE from 'three';
import { ADD_LIGHT_KEEP_ALPHA } from './light-halos';

/**
 * Stars and the moon of a clear night as a photograph shows them (round 26, LIGHT): exposed for the street lamps, a
 * clear sky keeps only its brightest stars as fine points (a power-law handful, faint, never a painted field) and the
 * moon as a small white disc with a little glow in the air. Drawn per pixel (the equirect sky is too coarse for a point)
 * over the uncovered sky only: a background triangle at the far plane, depth tested, added to the real sky. Cloud and
 * haze hide them: their strength is the clear share times the night.
 *
 * Cost: one fullscreen-triangle draw over the sky pixels (early depth rejects the rest), a hash and up to 8 cell visits.
 */
export class RealStars {
  readonly uniforms = {
    starsInverseProjection: { value: new THREE.Matrix4() },
    starsCameraWorld: { value: new THREE.Matrix4() },
    starsStrength: { value: 0 },
    starsMoon: { value: new THREE.Vector3(0, 1, 0) },
    starsMoonRadiance: { value: 0 },
    starsAir: { value: 0 },
  };
  readonly mesh: THREE.Mesh;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const material = new THREE.ShaderMaterial({
      name: 'Real stars and moon', uniforms: this.uniforms,
      depthWrite: false, depthTest: true, transparent: true, ...ADD_LIGHT_KEEP_ALPHA, fog: false, toneMapped: false,
      // The ray from the triangle's own clip position (the viewport bound, whatever the world's scale on the ladder or
      // the output's size: gl_FragCoord over the output's size drew one quadrant of the sky at a scaled world).
      vertexShader: 'varying vec2 vStarsNdc; void main() { vStarsNdc = position.xy; gl_Position = vec4(position.xy, 1., 1.); }',
      fragmentShader: /* glsl */ `
        uniform mat4 starsInverseProjection, starsCameraWorld;
        uniform float starsStrength, starsMoonRadiance, starsAir;
        uniform vec3 starsMoon;
        varying vec2 vStarsNdc;
        float starHash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        vec3 starHash3(vec3 p) { return vec3(starHash(p), starHash(p + 17.1), starHash(p + 41.7)); }
        void main() {
          vec4 view = starsInverseProjection * vec4(vStarsNdc, 1., 1.);
          vec3 dir = normalize((starsCameraWorld * vec4(view.xyz / view.w, 0.)).xyz);
          // A pixel's angle in the viewport actually drawn (before any discard: derivatives need every neighbour).
          float starsPixel = max(length(dFdy(dir)), 1e-6);
          if (dir.y < 0.) discard;
          // The air near the horizon hides them (extinction through the long path), the haze more.
          float air = exp(-starsAir / max(dir.y + .03, .03));
          vec3 light = vec3(0.);
          if (starsStrength > 0.) {
            // Stars: one candidate per cell of a 3-D grid on the sphere; a fine gaussian point (about a pixel) each.
            const float N = 90.;
            vec3 p = dir * N, base = floor(p - .5);
            for (int i = 0; i < 8; i++) {
              vec3 cell = base + vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1));
              vec3 h = starHash3(cell);
              // Magnitudes: most cells empty; a power law of brightness for the rest.
              if (h.x > .16) continue;
              vec3 star = normalize(cell + .2 + .6 * starHash3(cell + 5.3));
              float angle = acos(clamp(dot(dir, star), -1., 1.));
              float spot = exp(-.5 * pow(angle / (starsPixel * .55), 2.));
              float magnitude = pow(h.y, 6.);
              // A slight colour by temperature (red giants to blue-white).
              vec3 tint = mix(vec3(1., .82, .66), vec3(.8, .88, 1.), h.z);
              light += tint * spot * magnitude;
            }
            light *= starsStrength;
          }
          // The moon: a 0.52 degree disc and a small aureole in the air.
          float c = dot(dir, starsMoon);
          float moonAngle = acos(clamp(c, -1., 1.));
          light += vec3(1., .97, .92) * starsMoonRadiance * (1. - smoothstep(.0043, .0048, moonAngle) + .004 * exp(-moonAngle / .02));
          gl_FragColor = vec4(light * air, 1.);
        }`,
    });
    // Drawn after the opaque world, only where nothing stands (depth at the far plane), never culled.
    material.depthFunc = THREE.LessEqualDepth;
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = 'Real stars and moon';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1e6;
    this.mesh.visible = false;
  }

  /**
   * Places them for the frame (after the camera): `strength` the stars' radiance (0 hides), `moon` the moon's
   * direction and disc radiance, `air` the extinction at the zenith (the haze's). The ray and a pixel's angle come from the
   * viewport drawn, so no output size is needed.
   */
  update(camera: THREE.PerspectiveCamera, strength: number, moon: THREE.Vector3, moonRadiance: number, air: number): void {
    this.mesh.visible = strength > 0 || moonRadiance > 0;
    if (!this.mesh.visible) return;
    const u = this.uniforms;
    u.starsInverseProjection.value.copy(camera.projectionMatrixInverse);
    u.starsCameraWorld.value.copy(camera.matrixWorld);
    u.starsStrength.value = strength;
    u.starsMoon.value.copy(moon).normalize();
    u.starsMoonRadiance.value = moonRadiance;
    u.starsAir.value = air;
  }

  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
