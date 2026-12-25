import * as THREE from 'three';
import { realThinWire } from '../real/thin-wires';

/** Immutable launch positions, travel in XZ, initial vertical velocity, and
 * flight times. The shared city clock advances all drops in one draw call. */
export function fallingSpray(name: string, bounds: THREE.Sphere, starts: number[], motion: number[], timing: number[],
  clock: { value: number }, night: { value: number }) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(starts, 3));
  geometry.setAttribute('motion', new THREE.Float32BufferAttribute(motion, 4));
  geometry.setAttribute('timing', new THREE.Float32BufferAttribute(timing, 3));
  geometry.boundingSphere = bounds;
  const material = new THREE.ShaderMaterial({
    name, uniforms: { clock, night, worldHeight: realThinWire.height },
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */ `
      attribute vec4 motion;
      attribute vec3 timing;
      uniform float clock;
      uniform float worldHeight;
      varying float glint;
      void main() {
        float t = fract(clock / motion.w + timing.x);
        float seconds = motion.w * t;
        vec3 p = position;
        p.xz += motion.xz * t;
        p.y += seconds * (motion.y - 4.905 * seconds);
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * eye;
        float diameter = (worldHeight / 720.) * (25. + 21. * timing.y) / max(1., -eye.z);
        gl_PointSize = clamp(diameter, 1., 8.);
        glint = timing.y * timing.z * min(1., diameter * diameter)
          * smoothstep(0., .13, t) * (1. - smoothstep(.85, 1., t));
      }`,
    fragmentShader: /* glsl */ `
      uniform float night;
      varying float glint;
      void main() {
        float alpha = 1. - smoothstep(.035, .5, length(gl_PointCoord - .5));
        vec3 light = mix(vec3(.9,.97,1.), vec3(.57,.74,.81), night);
        gl_FragColor = vec4(light, glint * alpha);
      }`,
  });
  geometry.addEventListener('dispose', () => material.dispose());
  const spray = new THREE.Points(geometry, material);
  spray.name = name;
  return spray;
}
