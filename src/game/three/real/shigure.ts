import * as THREE from 'three';
import { decodeModel } from '../period-city/baked-model';
import { realLight } from './light-state';

async function fetchAirship(signal: AbortSignal): Promise<THREE.BufferGeometry> {
  const response = await fetch(`${import.meta.env.BASE_URL}assets/models/shigure/shigure.glb`, { signal });
  if (!response.ok) throw Error('Missing broadcast airship');
  return decodeModel(await response.arrayBuffer());
}

// One draw for the two-sided print, spinning propellers, lit cabin and
// envelope. The axis runs through the hubs in art/shigure/ship.py.
const vertexShader = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec3 _finish;
  uniform vec3 flight;
  varying vec3 paint, surface, point, axis;
  void main() {
    point = position;
    axis = normal;
    if (_finish.y < 0.) {
      float side = sign(point.z);
      vec2 hub = vec2(-8.66, 3.24 * side);
      float a = flight.x * 14. * side;
      mat2 spin = mat2(cos(a), sin(a), -sin(a), cos(a));
      point.yz = hub + spin * (point.yz - hub);
      axis.yz = spin * axis.yz;
    }
    surface = _finish;
    paint = color.rgb;
    // The broadcast hull banks as it turns. Its bright flank stays
    // oriented towards the light over the valley, independent of camera.
    axis = normalize(mat3(modelMatrix) * axis);
    vec4 mvPosition = modelViewMatrix * vec4(point, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
    #ifdef USE_FOG
      // The hull is about a hundred metres above the wet streets.
      // At night the dense harbour air lies mainly below it. Integrate
      // a falling density along the sightline, keeping the full street
      // depth for level rays and the existing morning mist at sunrise.
      float rise = max(0., dot(mvPosition.xyz, viewMatrix[1].xyz));
      float h = rise / 52.;
      float column = h < .001 ? 1. - .5 * h : (1. - exp(-h)) / h;
      vFogDepth *= mix(1., column, smoothstep(.18,.94,flight.y));
    #endif
  }
`;

const fragmentShader = /* glsl */ `
  #include <fog_pars_fragment>
  uniform vec3 sunlight;
  uniform vec3 flight;
  uniform sampler2D transfer;
  varying vec3 paint, surface, point, axis;
  void main() {
    vec3 n = normalize(axis);
    float night = smoothstep(.18, .94, flight.y);
    float dawn = flight.z;
    float direct = dot(n, sunlight);
    float sky = smoothstep(-.74, .72, n.y + .17 * direct);
    vec3 indirect = mix(vec3(.12,.09,.18), vec3(.8,.74,.79), sky);
    vec3 key = mix(vec3(1.), vec3(.76,.77,1.08), night);
    key = mix(key, vec3(1.18,.79,.63), dawn);
    vec3 rgb = paint * indirect * key;
    if (surface.x < 0.) {
      // Keep both transfers on the curved silk. Face the lettering
      // outwards whichever side of the race the pilot banks towards.
      float arc = atan(point.y, abs(point.z) + .0001);
      vec2 uv = .5 + vec2((point.x - 1.76) * sign(point.z) / 30., (arc + .112) / 1.298);
      vec4 ink = texture2D(transfer, clamp(uv, 0., 1.));
      float gore = arc * (16. / 6.283185);
      float width = max(.02, fwidth(gore));
      float seam = (1. - smoothstep(0., width, abs(fract(gore + .5) - .5)))
                 * (1. - smoothstep(.16, .55, width));
      // The lamps on the keel backlight the silk, leaving the caps and
      // the underside in shadow. Give the crown a warm rim at sunrise.
      float wash = 1. - smoothstep(12., 29., abs(point.x - 2.));
      wash *= smoothstep(-1., -.14, n.y) * (1. - .52 * sky);
      rgb += paint * wash * vec3(1.17,.79,.47) * night * (1. - dawn);
      rgb += paint * vec3(.88,.43,.15) * dawn * smoothstep(.04, .86, direct);
      rgb = mix(rgb, ink.rgb * (.73 + .38 * sky + .28 * night), ink.a);
      rgb *= mix(1., .79 + .46 * max(0.,direct), dawn);
      rgb *= 1. - .11 * seam;
    } else {
      // Aircraft red beacon and offset white flash, independent of the
      // steady, differently lit panes of the camera car.
      float intensity = mix(.43, 1.36, night);
      if (surface.z > 4.) {
        float phase = fract(flight.x * .8 + step(8., surface.z) * .5);
        intensity = .04 + 1.85 * (1. - smoothstep(.045, .14, phase));
      }
      rgb += paint * (surface.z * intensity + .17 * night);
    }
    gl_FragColor = vec4(rgb, 1.);
    // Share the directional haze and thin ground mist with the distant
    // rooftops. The lamps, print and envelope all travel the same path.
    #include <fog_fragment>
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Keep the course's lightweight ship in flight while the GLB loads.
 * The course owns the print and the entire fallback, including its lamps. */
export class Shigure {
  readonly ready: Promise<void>;
  private readonly controller = new AbortController();
  private readonly flight = new THREE.Vector3();
  private model?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(parent: THREE.Group, transfer: THREE.Texture, load = fetchAirship) {
    const { signal } = this.controller;
    this.ready = load(signal).then(geometry => {
      if (signal.aborted) { geometry.dispose(); return; }
      const material = new THREE.ShaderMaterial({
        vertexColors: true, vertexShader, fragmentShader, fog: true,
        uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), sunlight: { value: realLight.key.direction },
          transfer: { value: transfer }, flight: { value: this.flight } },
      });
      const fallback = new THREE.Group();
      fallback.add(...parent.children.slice());
      fallback.visible = false;
      this.model = new THREE.Mesh(geometry, material);
      this.model.name = 'SORA airship / Shigure';
      parent.add(fallback, this.model);
    }, () => { /* The existing procedural airship is already airborne. */ });
  }

  update(time: number, night: number, dawn: boolean): void {
    this.flight.set(time, night, Number(dawn));
  }

  dispose(): void {
    this.controller.abort();
    if (!this.model) return;
    this.model.removeFromParent();
    this.model.geometry.dispose();
    this.model.material.dispose();
    this.model = undefined;
  }
}
