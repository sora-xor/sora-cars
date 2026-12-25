import * as THREE from 'three';
import { REAL_LATE_LAYER } from './late';
import { ADD_LIGHT_KEEP_ALPHA } from './light-halos';
import { WET_LIGHT_GLSL, wetLightUniforms } from './wet-lights';

// Give the small, fast-dispersing spray a separate sequence. It can fade
// below resolution without changing the distribution of the larger drops.
const BEADS = 19, FINE = 31;
export const SPRAY_INTERVAL = .045;
// Six front packets per wheel fit in the 96 spare slots at full rate.
export const FRONT_SPRAY = { seed: -3000, life: .235 } as const;

/** The fine spray above the rolling mist. Each plume slot supplies one short
 * sequence of ejections from a moving contact patch. No per-drop CPU state. */
export function tyreDroplets(puffs: THREE.InstancedBufferGeometry, light: Record<string, THREE.IUniform>, seed: number) {
  const geometry = new THREE.InstancedBufferGeometry();
  for (const name of ['origin', 'motion', 'particleBirth', 'sprayRoad']) geometry.setAttribute(name, puffs.getAttribute(name));
  geometry.instanceCount = puffs.getAttribute('particleBirth').count;
  const corners = [], indices = [];
  for (let i = 0; i < BEADS + FINE; i++) {
    const a = i * 4;
    corners.push(-1, -1, i, 1, -1, i, 1, 1, i, -1, 1, i);
    indices.push(a, a+1, a+2, a, a+2, a+3);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    name: 'Real tyre droplets',
    uniforms: { ...wetLightUniforms(light), time: light.time!, sprayLight: light.sprayLight!, sprayDensity: light.sprayDensity!,
      sprayLamps: light.sprayLamps!, sprayLampTint: light.sprayLampTint! },
    defines: { LAMP_COUNT: light.sprayLamps!.value.length },
    transparent: true, depthWrite: false, depthTest: true, ...ADD_LIGHT_KEEP_ALPHA, toneMapped: false,
    vertexShader: /* glsl */ `
      attribute vec3 origin;
      attribute vec4 motion;
      attribute vec4 sprayRoad;
      attribute float particleBirth;
      uniform float time, sprayDensity;
      uniform vec4 sprayLight, sprayLamps[LAMP_COUNT];
      uniform vec3 sprayLampTint[LAMP_COUNT];
      #define WET_RAIN_SHUTTER
      float rainElapsed;
      ${WET_LIGHT_GLSL}
      varying vec3 stroke, glint, focus, transmitted;
      void main() {
        float age = time - particleBirth;
        gl_Position = vec4(2.,2.,2.,1.);
        if (motion.w >= ${seed.toFixed(1)} || age < 0. || age >= .55 || sprayRoad.y < 1.) return;
        bool front = motion.w < ${FRONT_SPRAY.seed.toFixed(1)};
        if (front && age >= ${FRONT_SPRAY.life}) return;

        // Spread releases along the wheel's path between particle births.
        // The ring seed and bead index reproduce the same arcs on a seek.
        bool fine = position.z >= ${BEADS.toFixed(1)};
        if (fine && age > .39) return;
        vec4 r = fract(vec4(.7732,.3458,.1357,.5211) * (motion.w + position.z * 4.521));
        r = fract((r + dot(r,r.yzwx+13.83)) * (r.zxyw + 4.));
        float release = fine ? (position.z - ${BEADS.toFixed(1)} + r.w) / ${FINE.toFixed(1)}
          : (position.z + r.w) / ${BEADS.toFixed(1)};
        float delay = release * ${SPRAY_INTERVAL};
        float t = age - delay;
        if (t <= 0.) return;
        float pace = smoothstep(12., 46., sprayRoad.y);
        // Read the same contact pressure as the mist. Spread the fine
        // beads more than the heavy ones without changing the ring count.
        float squeeze = motion.y == 0. ? 0. : abs(motion.y) - 1.;
        // The loaded shoulder squeezes a low sheet out along the road.
        // Its outer edge carries the heavy beads. Finer droplets separate
        // from the sheet more readily and climb into the mist.
        float sheet = smoothstep(.42, .96, r.z) * smoothstep(.06, .63, squeeze);
        float lift = (fine ? .82 + 3.16 * r.y : .72 + 2.14 * r.y) * (.72 + .51 * pace);
        lift *= 1. + (fine ? .25 : .14) * squeeze;
        lift *= 1. - (fine ? .17 : .37) * sheet;
        if (front) lift *= .63;

        // Before ejection the bead travels with the contact patch. The
        // outward fan only acts once it has left the tyre.
        vec2 along = sprayRoad.zw;
        vec2 side = vec2(along.y, -along.x) * sign(motion.y) * (1. + (fine ? .57 : .35) * squeeze + .27 * sheet);
        vec2 initial = motion.xz * (fine ? .55 + .66 * r.x : .79 + .68 * r.x)
          + side * ((fine ? -.64 + 5.2 * r.z : .24 + 2.65 * r.z) * (.61 + .69 * pace));
        // Exposed area per unit mass scales as the inverse radius. Use
        // the same bead size for drag and projected area. With drag rate
        // 2k/(1+kt), the launch velocity decays as d² and gravity adds
        // -g*t*(1+d+d²)/3. Both integrate directly from the birth time.
        float metres = fine ? .00046 + .00078 * r.w : .00091 + .00166 * r.w * r.w;
        float k = (.00059 + .000039 * length(initial)) / metres;
        float drag = 1. / (1. + k * t);
        // The contact origin shared with the mist is 10 cm above the road.
        float height = -.067 + t * (lift * drag - 1.635 * t * (1. + 2. * drag));
        if (height < -.09) return;
        vec2 travel = along * (delay * sprayRoad.y) + initial * (t * drag);
        float rise = dot(travel, along) * sprayRoad.x;
        vec3 world = origin + vec3(travel.x, height + rise, travel.y);
        vec4 eye = viewMatrix * vec4(world, 1.);
        float z = -eye.z;
        if (z < .35 || z > (fine ? 17. : 38.)) return;

        // Project the shutter interval relative to the camera. Keep the
        // radius resolved, distributing the drop's energy along the streak.
        vec2 flow = initial * (drag * drag);
        float vertical = lift * drag * drag - 3.27 * t * (1. + drag + drag * drag) + dot(flow, along) * sprayRoad.x;
        vec3 velocity = vec3(flow.x, vertical, flow.y);
        vec3 turn = cross(wetCameraTurn, world - cameraPosition);
        vec3 relative = velocity - wetCameraVelocity - turn;
        vec3 v = mat3(viewMatrix) * relative;
        vec2 tangent = v.xy - eye.xy * (v.z / eye.z);
        float speed = length(tangent);
        vec2 axis = speed > .0001 ? tangent / speed : vec2(0., 1.);
        float pixels = .5 * max(wetViewport.y, 1.) * projectionMatrix[1][1] / z;
        // Filter the bright part of each drop. Close drops pass out of
        // focus and spread their energy over a soft, wider footprint.
        float radius = metres * pixels;
        float defocus = min(.006 * wetViewport.y, .0024 * pixels * max(0., 1. - z / 3.6));
        float width = sqrt(1.26 + .92 * radius * radius + defocus * defocus);
        float exposure = .0022 + .0012 * r.z;
        float maxTrail = .019 * max(wetViewport.y, 1.);
        float sweep = exposure * speed * pixels / maxTrail;
        float duration = min(t, exposure * inversesqrt(1. + sweep * sweep));
        float halfTrail = duration * speed * pixels;
        float reach = halfTrail + width;
        vec2 offset = axis * position.y * reach + vec2(axis.y, -axis.x) * position.x * width;
        // Keep the two ends at their actual depths. A streak crossing
        // the tyre silhouette can disappear behind it halfway along.
        float depth = v.z * duration * position.y;
        eye.xy += eye.xy * (depth / eye.z) + offset / pixels * (1. - depth / z);
        eye.z += depth;
        gl_Position = projectionMatrix * eye;
        stroke = vec3(position.x, position.y * reach / width, halfTrail / width);
        float sharp = 1. - defocus / width;
        focus = vec3(.86 * (r.z - .5), smoothstep(1., 5., stroke.z), sharp * smoothstep(.29, 1.45, radius));

        // In shadow the smallest beads almost disappear. Crossing a beam
        // exposes a line of moving highlights with the colour of the bulbs.
        // Let light and water move independently through the shutter.
        rainElapsed = -.57735 * duration * position.y;
        vec3 sampleAt = world - velocity * rainElapsed;
        vec3 view = normalize(world - cameraPosition - relative * rainElapsed);
        vec3 tint = sprayLight.rgb * vec3(1.02, 1.1, 1.2);
        for (int i = 0; i < LAMP_COUNT; i++) {
          vec3 gap = sprayLamps[i].xyz - sampleAt;
          float d2 = dot(gap,gap);
          float backlit = max(0., dot(view, gap) * inversesqrt(.04 + d2));
          vec3 lamp = sprayLampTint[i];
          vec3 reflected = mix(lamp, vec3(dot(lamp, vec3(.2126,.7152,.0722))), .71);
          tint += reflected * ((.046 + .21 * pow(backlit, 6.)) * sprayLamps[i].w) / (1. + .075 * d2);
        }
        vec3 bulb = 3.2 * sprayLight.a * tailOnWater(sampleAt, view) + 2.2 * beamOnWater(sampleAt, view);
        float fade = smoothstep(0., .022, t) * smoothstep(-.09, -.025, height) * smoothstep(.35, 1., z);
        fade *= fine ? (1. - smoothstep(.14, .34, t)) * (1. - smoothstep(7., 17., z))
                     : (1. - smoothstep(.30, .50, t)) * (1. - smoothstep(16., 38., z));
        if (front) fade *= .71 * (1. - smoothstep(.075, ${FRONT_SPRAY.life}, age));
        float coverage = (fine ? 22. : 11.) * radius * radius / (reach * width);
        float weight = fade * coverage * sprayDensity * (1. + .67 * squeeze);
        vec3 energy = (tint + bulb) * weight;
        float gain = 1. / (1. + 1.65 * max(energy.r, max(energy.g, energy.b)));
        glint = energy * gain;
        transmitted = bulb * (weight * gain * sharp * (fine ? .49 : .84));
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 stroke, glint, focus, transmitted;
      void main() {
        // Broad fill across the whole drop. A resolved bead also focuses
        // some of the actual bulb colour into a tighter core. Squaring
        // the profile halves its area for a point and scales the width
        // by about 1/sqrt(2) for a long streak, so compensate accordingly.
        vec2 cap = vec2(stroke.x, max(0., abs(stroke.y) - stroke.z));
        float u = stroke.y / (1. + stroke.z);
        float profile = max(0., exp2(-5. * dot(cap, cap)) - .03125);
        float shutter = 1. - focus.y * smoothstep(.42, 1., abs(u));
        float peak = 1. - smoothstep(0., .39, abs(u - focus.x));
        float core = mix(1., profile * mix(2., 1.42, min(1., stroke.z)), focus.z);
        core *= mix(1., .61 + 1.42 * peak, focus.y);
        gl_FragColor = vec4((glint + transmitted * (core - 1.)) * (profile * shutter), 1.);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Rear tyre droplets';
  mesh.layers.set(REAL_LATE_LAYER);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 3;
  return mesh;
}
