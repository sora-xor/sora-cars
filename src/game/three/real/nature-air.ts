import * as THREE from 'three';
import { airLeafShare } from './nature-litter';
import { GINKGO, hash, LEAF_GINKGO, LEAF_MAPLE, LEAF_OVATE, LEAF_SHAPES_GLSL, leafDrift, leafFall, leafGold, MAPLE, OVATE, type LeafSite } from './nature-leaves';
import { NATURE_LAMPS, natureUniforms } from './nature-trees';

/**
 * Round 27, fifth pass (NATURE): leaves in the air on the autumn routes, real picture only. A few leaves falling under
 * the crowns, tumbling and swaying as they come down, lit by the key; and a short swirl of leaves lifted behind a car
 * that crosses a kerb's drift at speed, settling back within two seconds.
 *
 * Falling: the road is cut into cells of AIR_CELL metres; each cell has AIR_PER_CELL leaves that each fall once every
 * AIR_PERIOD seconds at their own phase, from 2.5 to 7.5 m (under the crowns) to the road, where they lie a moment and
 * shrink away. Where they fall, how fast, how they sway and turn, all come from the cell, the leaf and its fall's
 * number, so what is in the air depends only on the clock and where the camera stands (a rebuilt world shows the same
 * leaves). Fewer fall where little has (`leafFall`), more under a wood each side (the densest crowns).
 *
 * Lifted: each car's speed is taken from its progress over the clock; one crossing a drift (its outer wheels in the
 * gutter's band, the drift deep there) faster than SWIRL_SPEED throws up a few leaves behind its outer rear wheel every
 * SWIRL_EVERY seconds, which rise, are dragged after the car, turn quickly and fall back under the air's drag.
 *
 * One instanced draw; nothing allocated per frame (the road's poses are cached per cell as cells come into the window).
 * No leaf within AIR_CLEAR metres of the camera (the cabin camera's face). Time-based throughout.
 */
export const AIR_CELL = 3, AIR_PER_CELL = 10, AIR_PERIOD = 11, AIR_BEHIND = 4, AIR_AHEAD = 32;
/** Metres behind the player a car still throws leaves (the chase camera stands about 7 m back). */
export const SWIRL_BEHIND = 10;
/** Cells kept in the pose cache (the window's cells, the swirls' reach behind, and one over). */
const CELLS = Math.ceil((Math.max(AIR_BEHIND, SWIRL_BEHIND) + AIR_AHEAD) / AIR_CELL) + 3;
/** Falling leaves' slots (every cell's leaves at once, the most) and the swirls' ring. */
export const AIR_FALLING = CELLS * AIR_PER_CELL, AIR_SWIRLS = 48, AIR_SLOTS = AIR_FALLING + AIR_SWIRLS;
/** Metres round the camera no leaf comes into (it shrinks away from twice that). */
export const AIR_CLEAR = 2.4;
/** A swirl: the least speed (m/s), the seconds between a car's throws, leaves a throw, its life (s), the air's drag (1/s). */
export const SWIRL_SPEED = 15, SWIRL_EVERY = .12, SWIRL_LEAVES = 3, SWIRL_LIFE = 1.9, SWIRL_DRAG = 2.4;
/** How deep a drift must lie (leafFall times leafDrift) for a car to throw it up. */
export const SWIRL_DRIFT = .36;
/** A falling leaf's sinking speed (m/s, least and most) and a lifted one's settling speed. */
const SINK_FROM = .75, SINK_TO = 1.25, SETTLE = .9;
/** Seconds a fallen leaf lies before it has shrunk away. */
const REST = .7;
/** Floats a swirl leaf keeps: t0, x0, y0, z0, vx, vy, vz, ground, axis x, y, z, spin, size, r, g, b, kind, hash. */
const SWIRL_STRIDE = 18;
/** Cars followed for their speed. */
const CARS = 12;
/** Floats a cached cell keeps: x, y, z, heading, width, crowns. */
const POSE = 6;

/** What the frame tells the leaves of a car (world.ts's VisualCar). */
export interface AirCar { readonly p: number; readonly lateral: number; readonly retired?: boolean }

function airMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .72, metalness: 0, side: THREE.DoubleSide });
  material.name = 'r27-air-leaves';
  material.onBeforeCompile = shader => {
    const { natureWet, natureLamps, natureFloraLamp, natureLampCone, natureLampColour, natureTranslucency } = natureUniforms;
    Object.assign(shader.uniforms, { natureWet, natureLamps, natureFloraLamp, natureLampCone, natureLampColour, natureTranslucency });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 leafShape;\nvarying vec2 vLeafUv;\nvarying vec2 vLeafShape;\nvarying vec3 vLeafLamp;'
        + `\nuniform vec4 natureLamps[${NATURE_LAMPS}];\nuniform vec2 natureFloraLamp, natureLampCone;\nuniform float natureTranslucency;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
  vLeafUv = uv * 2. - 1.; vLeafShape = leafShape;
  // Round 28: the street lamps on a leaf in the air, as on the plants below it (nature-trees.ts). With the sky's light
  // alone it fell past lit maples as a black cut-out. A thin blade passes part of the light to its far face.
  vLeafLamp = vec3(0.);
  if (natureFloraLamp.x > 0.) {
    vec3 leafAt = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz, leafUp = normalize(mat3(instanceMatrix) * vec3(0., 1., 0.));
    for (int i = 0; i < ${NATURE_LAMPS}; i++) {
      vec4 lamp = natureLamps[i];
      vec3 to = lamp.xyz - leafAt;
      float d2 = max(dot(to, to), .25), edge = max(0., 1. - d2 / 900.);
      if (lamp.w <= 0. || edge <= 0.) continue;
      vec3 l = to * inversesqrt(d2);
      float facing = dot(leafUp, l) * sign(dot(leafUp, cameraPosition - leafAt));
      vLeafLamp += lamp.w / natureFloraLamp.y * smoothstep(natureLampCone.x, natureLampCone.y, l.y) * edge * edge / d2
        * (.12 + max(facing, 0.) + .45 * natureTranslucency * max(-facing, 0.) * vec3(1.1, .9, .5));
    }
    vLeafLamp *= natureFloraLamp.x;
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float natureWet;\nuniform vec3 natureLampColour;\nvarying vec2 vLeafUv;\nvarying vec2 vLeafShape;\nvarying vec3 vLeafLamp;\n${LEAF_SHAPES_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
  {
    // As the leaves on the road: lobes while a leaf spans a dozen pixels, an oval from a few down.
    float leafSpan = max(fwidth(vLeafUv.x), fwidth(vLeafUv.y));
    vec2 leafOutline = vLeafShape.x < .5 ? mapleLeaf(vLeafUv) : vLeafShape.x < 1.5 ? leafGinkgo(vLeafUv) : leafOvate(vLeafUv);
    float leafInside = mix(leafOutline.x, (1. - length(vLeafUv / vec2(.6, .8))) * .6, smoothstep(.22, .45, leafSpan));
    if (leafInside < 0.) discard;
    float leafFine = 1. - smoothstep(.06, .14, leafSpan);
    float leafRib = (1. - smoothstep(0., max(.035, leafSpan * .7), leafOutline.y)) * leafFine;
    // The underside paler, each leaf its own shade; wet, darker and deeper.
    diffuseColor.rgb *= (.84 + .3 * fract(vLeafShape.y * 37.1)) * (1. + .3 * leafRib) * (gl_FrontFacing ? 1. : 1.12);
    diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.)), vec3(1. + .3 * natureWet)) * (1. - .4 * natureWet);
  }`)
      .replace('#include <opaque_fragment>', 'outgoingLight += vLeafLamp * natureLampColour * BRDF_Lambert(diffuseColor.rgb);\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'r28-air-leaves-v2';
  return material;
}

/** The leaves in the air of a course's autumn stretches. */
export class AirLeaves {
  readonly group = new THREE.Group();
  private built: THREE.InstancedMesh | null = null;
  private shapes: THREE.InstancedBufferAttribute | null = null;
  private site: LeafSite | null = null;
  /**
   * The pose cache: per slot its cell (progress / AIR_CELL, wrapped on a circuit) and x, y, z, heading, width, and the
   * crowns over it (a wood each side .5, else .3).
   */
  private readonly cellOf = new Int32Array(CELLS).fill(-2147483648);
  private readonly cellPose = new Float64Array(CELLS * POSE);
  private readonly swirls = new Float32Array(AIR_SWIRLS * SWIRL_STRIDE).fill(-1e9);
  private swirlNext = 0;
  private readonly carP = new Float64Array(CARS).fill(NaN);
  private readonly carT = new Float64Array(CARS).fill(NaN);
  private readonly carSpeed = new Float64Array(CARS);
  private readonly carThrown = new Float64Array(CARS).fill(-1e9);
  private readonly matrix = new THREE.Matrix4();
  private readonly quaternion = new THREE.Quaternion();
  private readonly position = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly pose = new Float64Array(POSE);

  constructor() { this.group.name = 'Round 27 leaves in the air'; }

  /** The instanced mesh, once a course with leaves has made it. */
  get mesh(): THREE.InstancedMesh | null { return this.built; }
  /** The leaves in the air this frame: the mesh's first slots; the rest are folded to a point. */
  get leaves(): number { return this.live; }
  private live = 0;

  private build(): THREE.InstancedMesh {
    const card = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const shapes = this.shapes = new THREE.InstancedBufferAttribute(new Float32Array(AIR_SLOTS * 2), 2).setUsage(THREE.DynamicDrawUsage);
    card.setAttribute('leafShape', shapes);
    const mesh = this.built = new THREE.InstancedMesh(card, airMaterial(), AIR_SLOTS);
    mesh.name = 'Round 27 leaves in the air';
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(AIR_SLOTS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
    // Drawn from the start, so the course's warm-up compiles it as the race draws it, and always whole: every slot,
    // those with no leaf folded to a point, so a frame's draw is the same size whatever the clock (the switch proof
    // compares a fresh world's triangles with a rebuilt one's, drawn at another moment).
    mesh.instanceMatrix.array.fill(0);
    mesh.count = AIR_SLOTS;
    this.group.add(mesh);
    return mesh;
  }

  /** A course's autumn stretches (null: none). */
  setCourse(site: LeafSite | null): void {
    this.site = site && site.ranges.length ? site : null;
    this.cellOf.fill(-2147483648);
    this.swirls.fill(-1e9); this.swirlNext = 0;
    this.carP.fill(NaN); this.carT.fill(NaN); this.carSpeed.fill(0); this.carThrown.fill(-1e9);
    if (!this.site && !this.built) return;
    const mesh = this.built ?? this.build();
    this.fold(mesh, 0);
    mesh.visible = !!this.site;
  }

  /** The leaves in the air this frame: the player's progress, the camera, the clock (s) and the field. */
  update(progress: number, camera: THREE.Vector3, time: number, cars: readonly AirCar[] = []): void {
    const site = this.site, mesh = this.built;
    if (!mesh) return;
    mesh.visible = !!site && airLeafShare.value > 0;
    if (!site || !mesh.visible) { this.fold(mesh, 0); return; }
    const share = airLeafShare.value;
    let n = 0;
    // Falling, cell by cell through the window.
    const first = Math.floor((progress - AIR_BEHIND) / AIR_CELL), last = Math.floor((progress + AIR_AHEAD) / AIR_CELL);
    for (let k = first; k <= last && n < AIR_FALLING; k++) {
      const cell = this.cellIndex(k);
      if (cell === null) continue;
      for (let j = 0; j < AIR_PER_CELL; j++) n = this.falling(mesh, n, cell, j, time, camera, share);
    }
    // Lifted behind the cars crossing a drift.
    for (let c = 0; c < cars.length && c < CARS; c++) this.follow(c, cars[c]!, time, progress);
    for (let s = 0; s < AIR_SWIRLS; s++) n = this.swirling(mesh, n, s, time, camera);
    if (n) {
      mesh.instanceColor!.addUpdateRange(0, n * 3); mesh.instanceColor!.needsUpdate = true;
      this.shapes!.addUpdateRange(0, n * 2); this.shapes!.needsUpdate = true;
    }
    this.fold(mesh, n);
  }

  /** The first `n` slots hold this frame's leaves: those past them that held one last frame fold to a point. */
  private fold(mesh: THREE.InstancedMesh, n: number): void {
    const was = this.live, upto = Math.max(n, was);
    if (was > n) mesh.instanceMatrix.array.fill(0, n * 16, was * 16);
    if (upto) { mesh.instanceMatrix.addUpdateRange(0, upto * 16); mesh.instanceMatrix.needsUpdate = true; }
    this.live = n;
  }

  /** The cell at window index k (wrapped on a circuit; null past a road's ends), its pose cached. */
  private cellIndex(k: number): number | null {
    const site = this.site!, cells = site.circuit ? Math.max(1, Math.floor(site.length / AIR_CELL)) : 0;
    const cell = site.circuit ? ((k % cells) + cells) % cells : k;
    if (!site.circuit && (cell * AIR_CELL < site.from || cell * AIR_CELL > site.to)) return null;
    this.cached(cell);
    this.cached(site.circuit ? (cell + 1) % cells : cell + 1);
    return cell;
  }

  /** Fills the pose cache for `cell` if it is not there (allocates only as a cell comes in). */
  private cached(cell: number): number {
    const slot = ((cell % CELLS) + CELLS) % CELLS;
    if (this.cellOf[slot] !== cell) {
      const site = this.site!, at = site.pose(site.circuit ? cell * AIR_CELL : THREE.MathUtils.clamp(cell * AIR_CELL, site.from, site.to));
      this.cellOf[slot] = cell;
      const o = slot * POSE, p = cell * AIR_CELL;
      this.cellPose[o] = at.x; this.cellPose[o + 1] = at.y; this.cellPose[o + 2] = at.z; this.cellPose[o + 3] = at.heading; this.cellPose[o + 4] = at.width;
      this.cellPose[o + 5] = (site.cover?.(p, -1) === 'wood' ? .5 : .3) + (site.cover?.(p, 1) === 'wood' ? .5 : .3);
    }
    return slot;
  }

  /** The pose `f` (0-1) of the way through `cell` into this.pose (both cells cached). */
  private poseIn(cell: number, f: number): void {
    const site = this.site!, cells = site.circuit ? Math.max(1, Math.floor(site.length / AIR_CELL)) : 0;
    const a = this.cached(cell) * POSE, b = this.cached(site.circuit ? (cell + 1) % cells : cell + 1) * POSE, pose = this.cellPose;
    for (let i = 0; i < POSE; i++) {
      let to = pose[b + i]!;
      if (i === 3) to = pose[a + 3]! + Math.atan2(Math.sin(to - pose[a + 3]!), Math.cos(to - pose[a + 3]!));
      this.pose[i] = pose[a + i]! + (to - pose[a + i]!) * f;
    }
  }

  private onLeaves(p: number): boolean {
    const ranges = this.site!.ranges;
    for (let i = 0; i < ranges.length; i++) if (p >= ranges[i]![0] && p < ranges[i]![1]) return true;
    return false;
  }

  /** Falling leaf j of `cell`, if it is in the air (or just down) now; returns the next slot. */
  private falling(mesh: THREE.InstancedMesh, n: number, cell: number, j: number, time: number, camera: THREE.Vector3, share: number): number {
    const offset = hash(cell, j, 401) * AIR_PERIOD, round = Math.floor((time + offset) / AIR_PERIOD);
    const age = time + offset - round * AIR_PERIOD, key = cell * 8 + j;
    const f = hash(key, round, 403), p = (cell + f) * AIR_CELL;
    if (!this.onLeaves(p)) return n;
    // Fewer where little has fallen; most under a wood each side (the densest crowns).
    const crowns = this.cellPose[this.cached(cell) * POSE + 5]!;
    if (hash(key, round, 405) > share * crowns * (.3 + .7 * THREE.MathUtils.smoothstep(leafFall(p), .5, .9))) return n;
    const top = 2.5 + 5 * hash(key, round, 407), sink = SINK_FROM + (SINK_TO - SINK_FROM) * hash(key, round, 409), down = top / sink;
    if (age > down + REST) return n;
    this.poseIn(cell, f);
    const px = this.pose[0]!, py = this.pose[1]!, pz = this.pose[2]!, heading = this.pose[3]!, half = this.pose[4]!;
    const x0 = (hash(key, round, 411) * 2 - 1) * (half + 3), over = Math.abs(x0) < half + .2;
    // Swaying across and drifting on with the air, bobbing as it sinks; turning about its own axis.
    const a = Math.min(age, down), sway = .35 + .55 * hash(key, round, 413), rate = 1.2 + 1.1 * hash(key, round, 415), phase = hash(key, round, 417) * 6.283;
    const x = x0 + sway * Math.sin(rate * a + phase), along = .3 * a + .25 * Math.sin(.7 * rate * a + phase * 1.7);
    let y = py + top - sink * a + .12 * Math.sin(2.1 * rate * a + phase);
    const ground = py + (over ? .016 : .3);
    let grow = 1;
    if (age >= down || y < ground) {
      // Down: over the road it lies flat a moment and shrinks away; off it, it shrinks into the verge.
      y = ground; grow = 1 - THREE.MathUtils.smoothstep(age - down, 0, REST);
      this.quaternion.setFromAxisAngle(this.up, phase);
    } else {
      this.axis.set(hash(key, round, 419) - .5, .35 + hash(key, round, 421), hash(key, round, 423) - .5).normalize();
      this.quaternion.setFromAxisAngle(this.axis, (2.5 + 3.5 * hash(key, round, 425)) * a + phase);
    }
    const cos = Math.cos(heading), sin = Math.sin(heading);
    this.position.set(px + cos * x + sin * along, y, pz - sin * x + cos * along);
    const clear = THREE.MathUtils.smoothstep(this.position.distanceTo(camera), AIR_CLEAR, AIR_CLEAR * 2);
    const size = (.095 + .05 * hash(key, round, 427)) * grow * clear;
    if (size <= 1e-4) return n;
    return this.write(mesh, n, size, hash(key, round, 429), hash(key, round, 431), leafGold(p));
  }

  /** Writes leaf slot `n` (this.position and this.quaternion placed); its kind and colour from `kindPick` and `pick`. */
  private write(mesh: THREE.InstancedMesh, n: number, size: number, kindPick: number, pick: number, gold: number): number {
    mesh.setMatrixAt(n, this.matrix.compose(this.position, this.quaternion, this.scale.set(size, 1, size)));
    const kind = kindPick < .15 ? LEAF_OVATE : kindPick > .97 ? LEAF_GINKGO : LEAF_MAPLE;
    const colour = kind === LEAF_OVATE ? OVATE[Math.min(3, Math.floor(pick * 4))]! : kind === LEAF_GINKGO ? GINKGO[pick < .5 ? 0 : 1]!
      : MAPLE[THREE.MathUtils.clamp(Math.floor(pick * 6 + (gold - .5) * 2.4), 0, 5)]!;
    mesh.instanceColor!.setXYZ(n, colour[0]!, colour[1]!, colour[2]!);
    const shapes = this.shapes!.array as Float32Array;
    shapes[n * 2] = kind; shapes[n * 2 + 1] = pick;
    return n + 1;
  }

  /** Follows car c: its speed over the clock, and a throw of leaves when it crosses a drift fast enough. */
  private follow(c: number, car: AirCar, time: number, progress: number): void {
    const lastP = this.carP[c]!, lastT = this.carT[c]!;
    if (Number.isFinite(lastT) && time > lastT) {
      const speed = (car.p - lastP) / (time - lastT);
      this.carSpeed[c] = Math.abs(car.p - lastP) > 60 ? 0 : speed;
    } else if (!Number.isFinite(lastT) || time < lastT) this.carSpeed[c] = 0;
    if (time !== lastT) { this.carP[c] = car.p; this.carT[c] = time; }
    if (car.retired || this.carSpeed[c]! < SWIRL_SPEED || time - this.carThrown[c]! < SWIRL_EVERY) return;
    // Only within the window of cells round the camera.
    if (car.p < progress - SWIRL_BEHIND + 2 || car.p > progress + AIR_AHEAD - 2) return;
    const site = this.site!, rear = car.p - 1.5, cells = site.circuit ? Math.max(1, Math.floor(site.length / AIR_CELL)) : 0;
    const wrapped = site.circuit ? ((rear % site.length) + site.length) % site.length : rear;
    if (!this.onLeaves(wrapped)) return;
    const k = Math.floor(wrapped / AIR_CELL), cell = site.circuit ? ((k % cells) + cells) % cells : k;
    this.poseIn(cell, wrapped / AIR_CELL - k);
    const half = this.pose[4]!, side = car.lateral < 0 ? -1 : 1, wheel = Math.abs(car.lateral) + .7;
    // Its outer wheels in the drift's band (the gutter's 0.75 m), and the drift deep there.
    if (wheel < half - .6 || leafFall(wrapped) * leafDrift(wrapped, side) < SWIRL_DRIFT) return;
    this.carThrown[c] = time;
    const cos = Math.cos(this.pose[3]!), sin = Math.sin(this.pose[3]!), x = side * Math.min(wheel, half + .1), speed = this.carSpeed[c]!;
    for (let i = 0; i < SWIRL_LEAVES; i++) {
      const o = this.swirlNext * SWIRL_STRIDE, key = Math.floor(time * 977) + c * 131, h = (salt: number) => hash(key, i, salt);
      this.swirlNext = (this.swirlNext + 1) % AIR_SWIRLS;
      const across = side * (-.4 + 1.1 * h(501)), forward = speed * (.12 + .1 * h(503)), upward = 1.5 + 1.7 * h(505);
      const s = this.swirls;
      s[o] = time; s[o + 1] = this.pose[0]! + cos * (x - side * .25 * h(507)); s[o + 2] = this.pose[1]! + .05; s[o + 3] = this.pose[2]! - sin * (x - side * .25 * h(507));
      s[o + 4] = cos * across + sin * forward; s[o + 5] = upward; s[o + 6] = -sin * across + cos * forward;
      s[o + 7] = this.pose[1]! + .016;
      this.axis.set(h(509) - .5, h(511) - .5, h(513) - .5).normalize();
      s[o + 8] = this.axis.x; s[o + 9] = this.axis.y; s[o + 10] = this.axis.z; s[o + 11] = 7 + 7 * h(515);
      s[o + 12] = .08 + .045 * h(517);
      s[o + 16] = h(519); s[o + 17] = h(521); s[o + 13] = leafGold(wrapped);
    }
  }

  /** Swirl leaf s, if it is still up or settling; returns the next slot. */
  private swirling(mesh: THREE.InstancedMesh, n: number, s: number, time: number, camera: THREE.Vector3): number {
    const o = s * SWIRL_STRIDE, w = this.swirls, age = time - w[o]!;
    if (age < 0 || age > SWIRL_LIFE) return n;
    // Thrown up and after the car, slowed by the air's drag, settling at SETTLE m/s.
    const e = (1 - Math.exp(-SWIRL_DRAG * age)) / SWIRL_DRAG;
    let y = w[o + 2]! + w[o + 5]! * e - SETTLE * (age - e);
    const ground = w[o + 7]!, down = y <= ground;
    if (down) { y = ground; this.quaternion.setFromAxisAngle(this.up, w[o + 17]! * 6.283); }
    else this.quaternion.setFromAxisAngle(this.axis.set(w[o + 8]!, w[o + 9]!, w[o + 10]!), w[o + 11]! * e + w[o + 17]! * 6.283);
    this.position.set(w[o + 1]! + w[o + 4]! * e, y, w[o + 3]! + w[o + 6]! * e);
    const clear = THREE.MathUtils.smoothstep(this.position.distanceTo(camera), AIR_CLEAR, AIR_CLEAR * 2);
    const size = w[o + 12]! * clear * (1 - THREE.MathUtils.smoothstep(age, SWIRL_LIFE - .45, SWIRL_LIFE));
    if (size <= 1e-4) return n;
    return this.write(mesh, n, size, w[o + 16]!, w[o + 17]!, w[o + 13]!);
  }
}
