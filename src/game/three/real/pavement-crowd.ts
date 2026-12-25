import * as THREE from 'three';
import { SPRITE_LADDER_ROWS } from '../period-city/street-sprites';
import { cityNight } from '../period-city/materials';
import { streetPortraits } from './street-portraits';

// Fronts on the first two rows, rear views on the third. Preserve the
// particular mix of inhabitants at each station, including their companions.
// Deliberately omit fan-cheer so its distant sprite keeps waving the SORA flag.
const front: Record<string, number[]> = {
  salaryman: [6, 6, 10], trench: [4, 10], drunk: [1, 6], 'office-lady': [7, 11, 3],
  police: [17], schoolgirl: [0, 3, 5], sukeban: [0, 3], schoolboy: [2, 15],
  bosozoku: [2, 15], 'bosozoku-black': [2], fan: [12, 13, 16], crew: [12, 15, 14],
  obaachan: [9, 11], 'obaachan-painted': [9], housewife: [0, 5, 9], youth: [2, 12, 15], denim: [2, 15],
  tourist: [1, 8, 14], 'old-man': [4, 10], shopper: [0, 7, 9, 11], dock: [10, 2],
};
const roles = SPRITE_LADDER_ROWS.map(({ name }) => ({
  choices: front[name],
  woman: /woman|lady|schoolgirl|sukeban|shopper|obaachan|housewife|maiko/.test(name),
}));

// Both representations use the same shoe-to-crown height at the handoff.
export const pedestrianHeight = (row: number) => roles[row]!.woman ? 1.59 : 1.71;

/** Keep the same clothes and photograph for the whole walk, regardless
 * of which instance slot the station occupies after streaming. */
export function pavementCell(row: number, phase: number, action: number) {
  const role = roles[row], choices = role?.choices;
  if (!role || !choices) return -1;
  if (action === 1) return role.woman ? 32 : 24;
  return choices[Math.floor((phase - Math.floor(phase)) * choices.length)]!;
}

const VERTEX = /* glsl */ `
attribute vec4 portrait;
attribute vec4 spriteA;
attribute vec4 spriteB;
uniform float streetClock;
varying vec2 vStreetLight;
varying vec2 vStreetUV;
varying vec2 vStreetLocal;
`;

const PLACE = /* glsl */ `
vec3 centre = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
vec2 toEye = cameraPosition.xz - centre.xz;
toEye /= max(.001, length(toEye));
vec2 right = vec2(toEye.y, -toEye.x);
vec2 face = vec2(sin(spriteB.x), cos(spriteB.x));
float headOn = dot(face, toEye);
float cell = portrait.x;
bool mirror = fract(spriteA.w) > .5;
if (cell >= 24.) {
  // A full gait consists of two opposite contacts and two passing poses.
  // Mirror the passing pose for the other half of the step.
  float phase = floor(fract(streetClock * spriteB.y + spriteA.w) * 4.);
  if (abs(headOn) < .55) {
    cell = (cell < 32. ? 40. : 44.) + phase;
    mirror = dot(face, right) < 0.;
  } else {
    mirror = phase > 2.5;
    cell += (headOn < 0. ? 4. : 0.) + (mirror ? 1. : phase);
  }
} else if (headOn < -.54) {
  cell = 18. + (portrait.z > .5 ? 1. : 0.) + 2. * floor(fract(spriteA.w) * 3.);
}
vec2 local = vec2(mirror ? 1. - uv.x : uv.x, 1. - uv.y);
vStreetUV = (vec2(mod(cell,8.), floor(cell / 8.)) + local) / 8.;
vStreetLocal = uv;
float h = portrait.y / .9;
vec3 transformed = vec3(right.x * position.x * .666667, position.y + .45, right.y * position.x * .666667) * h;
if (portrait.x < -.5) transformed = vec3(0.);
float packedShops = floor(spriteB.w / 8.);
float turn = mod(packedShops, 64.) * .09817477;
float level = mod(floor(packedShops / 64.), 4.) / 3.;
vStreetLight = vec2(level, dot(right,vec2(cos(turn), sin(turn))));
`;

const TEXTURE = /* glsl */ `
// A small negative bias retains the silhouette of a head at 70–140 m.
// Clamp the mip tail inside each pose's transparent guard band.
vec2 footprint = fwidth(vStreetUV) * vec2(2048., 3072.);
float lod = clamp(log2(max(max(footprint.x,footprint.y), 1.)) - .45, 0., 4.65);
vec4 print = textureLod(map, vStreetUV, lod);
diffuseColor *= print;
diffuseColor.rgb *= .78 + .24 * smoothstep(.05, .32, vStreetLocal.y);
`;

/** Distant pedestrians and the spectators by the flags. One world draw
 * shares the placement and clock of the articulated walkers. The original
 * cards stay available for specialist actions, animals and atlas failures. */
export class PavementCrowd {
  readonly mesh: THREE.InstancedMesh;
  readonly poses: THREE.InstancedBufferAttribute;
  private readonly atlas: ReturnType<typeof streetPortraits>;
  private readonly clock = { value: 0 };
  readonly ready: Promise<void>;

  constructor(capacity: number, a: THREE.InstancedBufferAttribute, b: THREE.InstancedBufferAttribute, atlas = streetPortraits()) {
    this.atlas = atlas;
    this.ready = atlas.ready;
    this.poses = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const geometry = new THREE.PlaneGeometry(1, 1);
    geometry.setAttribute('portrait', this.poses);
    geometry.setAttribute('spriteA', a);
    geometry.setAttribute('spriteB', b);
    const material = new THREE.MeshStandardMaterial({ map: this.atlas.map, alphaTest: .36, roughness: .9 });
    material.name = 'Pavement spectators and distant pedestrians';
    material.onBeforeCompile = shader => {
      shader.uniforms.streetClock = this.clock;
      shader.uniforms.streetNight = cityNight;
      shader.vertexShader = VERTEX + shader.vertexShader
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vec3 toward = cameraPosition - (modelMatrix * instanceMatrix)[3].xyz;
        objectNormal = normalize(vec3(toward.x, .31 * length(toward.xz), toward.z));`)
        .replace('#include <begin_vertex>', PLACE);
      shader.fragmentShader = 'uniform float streetNight; varying vec2 vStreetLight; varying vec2 vStreetUV; varying vec2 vStreetLocal;\n' + shader.fragmentShader
        .replace('#include <map_fragment>', TEXTURE)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float shop = vStreetLight.x * (.6 + .8 * vStreetLight.y * (vStreetLocal.x - .5));
        reflectedLight.indirectDiffuse += diffuseColor.rgb * streetNight * (vec3(.053, .057, .086) + shop * vec3(.5, .28, .14));`);
    };
    material.customProgramCacheKey = () => 'street-portraits-v1';
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.name = 'SORA pavement spectators';
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.count = 0;
  }

  update(cards: THREE.InstancedMesh, covered: THREE.InstancedBufferAttribute, time: number, cellHeight: number) {
    this.mesh.instanceMatrix = cards.instanceMatrix;
    this.clock.value = time;
    const a = this.mesh.geometry.getAttribute('spriteA'), b = this.mesh.geometry.getAttribute('spriteB');
    let changed = false, any = false;
    for (let i = 0; i < cards.count; i++) {
      const row = a.getX(i);
      const cell = this.atlas.loaded.value && !covered.getX(i) ? pavementCell(row, a.getW(i), a.getZ(i)) : -1;
      const role = roles[row]!;
      const height = cell < 0 ? 0 : b.getZ(i) / cellHeight * pedestrianHeight(row);
      any ||= cell >= 0;
      if (this.poses.getX(i) === cell && this.poses.getY(i) === Math.fround(height)
        && this.poses.getZ(i) === +role.woman) continue;
      this.poses.setXYZW(i, cell, height, +role.woman, 0);
      changed = true;
    }
    this.mesh.count = any ? cards.count : 0;
    if (changed) this.poses.needsUpdate = true;
  }
}
