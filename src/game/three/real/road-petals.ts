import * as THREE from 'three';
import { NIKKO_BLOSSOM } from '../period-city/yasukawa-plan';
import { hashInts, seeded, type PeriodCityCourse } from '../period-city/layout';

/** Blossom in the spring Arcade scene. */
export function hasRoadBlossom(course: PeriodCityCourse & { readonly key?: unknown }): boolean {
  return course.key === 2 && !course.storySummer;
}

// The two station gardens, isolated yard trees and hillside stands
// shed petals locally. Leave the intervening streets clear.
export function petalSite(course: PeriodCityCourse, p: number) {
  return !('periodWidths' in course && course.periodWidths) || p <= 390 || NIKKO_BLOSSOM.some(([a, b]) => p >= a && p < b);
}

const CELL = 8, REACH = 6, PER_BANK = 108;
const CAPACITY = (2 * REACH + 1) * 2 * PER_BANK;

/** A cupped petal. The two rolled shoulders meet in a notch, the base is pinched
 * and a deeper rose, and the thin edges pass cream-coloured light. */
export function petalGeometry(): THREE.BufferGeometry {
  const points = [
    [0, .01, -.08, 0xfba3c4],
    [0, .021, -.5, 0xa52257], [-.19, .076, -.29, 0xe76b98],
    [-.32, .125, .052, 0xffb4d1], [-.29, .15, .36, 0xffd3e4],
    [-.14, .11, .5, 0xfff1e7], [0, .037, .32, 0xffacc3],
    [.12, .099, .47, 0xffe7db], [.288, .156, .31, 0xffc4d1],
    [.32, .089, -.015, 0xff93b8], [.17, .033, -.29, 0xe54f7f],
  ] as const;
  const vertices: number[] = [], colours: number[] = [], indices: number[] = [];
  const pigment = new THREE.Color();
  for (const [x, y, z, colour] of points) {
    vertices.push(x, y, z);
    pigment.set(colour);
    colours.push(pigment.r, pigment.g, pigment.b);
  }
  for (let i = 1; i < points.length; i++) indices.push(0, i, i === points.length - 1 ? 1 : i + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/**
 * One instanced draw around the camera. Each verge gets independent, reproducible
 * drifts in road metres. Only rebuild on crossing a cell or changing cameras.
 * The outer cells are far enough away for the petals to be subpixel there.
 */
export class RoadPetals {
  readonly mesh: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly tint = new THREE.Color();
  private readonly eye = new THREE.Vector3(Infinity, Infinity, Infinity);
  private cell = Infinity;

  constructor(private readonly course: PeriodCityCourse) {
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true, side: THREE.DoubleSide, roughness: .64, emissive: 0x662039,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    const mesh = this.mesh = new THREE.InstancedMesh(petalGeometry(), material, CAPACITY);
    mesh.name = material.name = 'Fallen cherry blossom';
    mesh.geometry.addEventListener('dispose', () => mesh.dispose());
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, this.tint);
    mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.count = 0;
  }

  update(eye: THREE.Vector3): void {
    if (this.eye.distanceToSquared(eye) < 4) return;
    this.eye.copy(eye);
    let nearest = Infinity, p = 0;
    for (const pose of this.course.poses) {
      const d = (eye.x - pose.x) ** 2 + (eye.y - pose.y) ** 2 + (eye.z - pose.z) ** 2;
      if (d < nearest) { nearest = d; p = pose.p; }
    }
    const cell = Math.floor(p / CELL);
    if (cell === this.cell) return;
    this.cell = cell;
    this.mesh.count = 0;
    for (let i = cell - REACH; i <= cell + REACH; i++) {
      this.bank(i, -1);
      this.bank(i, 1);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }

  private bank(cell: number, side: -1 | 1): void {
    const rand = seeded(hashInts(cell, side, 855));
    const centre = CELL * (cell + .18 + .64 * rand());
    const bend = (rand() - .5) * 2.2, phase = 6.28 * rand();
    const inset = .31 + .96 * rand(), span = 2.8 + 4.6 * rand();
    const count = 28 + Math.floor(rand() * (PER_BANK - 57));
    for (let i = 0; i < count; i++) {
      // A crescent of blossoms against the kerb, then little streams drawn across
      // the edge line by the traffic, with an occasional whole five-petalled flower.
      const t = rand() - .5, p = centre + t * span;
      const wave = Math.sin(phase + t * 5.6);
      const loose = rand() < .23;
      const reach = loose ? 1.2 + rand() * 2.9 : rand() * rand() * (1.35 + wave);
      const fromEdge = .09 + reach * Math.max(.2, inset + t * bend + .36 * wave);
      const yaw = 1.5 + t * bend + wave + (rand() - .5) * (loose ? 6.28 : 2.4);
      const bright = .61 + rand() * .78;
      this.tint.setRGB(bright, bright * (.5 + rand() * .61), bright * (.61 + rand() * .54));
      if (i === 0 && rand() < .69) {
        for (let j = 0; j < 5; j++) {
          const a = yaw + 1.257 * j;
          this.place(p + .054 * Math.cos(a), side, fromEdge - side * .054 * Math.sin(a), a, .127, 1.05, .9);
        }
      } else {
        const size = .059 + .093 * rand() + (loose ? .039 : 0);
        this.place(p, side, fromEdge, yaw, size, .8 + .43 * rand(), .57 + rand() * 1.37);
      }
    }
    // The wind pulls small groups clear of the gutters. Each group fans out
    // from a common tip, thinning to just one or two large petals in the lane.
    for (let j = 0; j < 2; j++) {
      const head = CELL * (cell + (j + rand()) * .5);
      const trail = (rand() < .5 ? 1 : -1) * (.92 + 2.29 * rand());
      const sweep = 1.6 + 1.84 * rand(), petals = 5 + Math.floor(rand() * 8);
      for (let i = 0; i < petals; i++) {
        const t = i / (petals - 1);
        const p = head + t * trail + (rand() - .5) * (.25 + t * .66);
        const fromEdge = .58 + sweep * t * t + rand() * .6;
        const yaw = Math.atan2(-side * 2 * sweep * t, trail) + (rand() - .5) * 2.5;
        this.tint.setRGB(1.19, .71 + .57 * rand(), .89 + .29 * rand());
        this.place(p, side, fromEdge, yaw, .085 + rand() * .09 + .03 * t, .87 + rand() * .45, .7 + rand());
      }
    }
  }

  /** Reconstruct the same two triangles as the asphalt ribbon in world.ts. A
   * centre-line offset alone sinks into the road on the steep hairpins. */
  private place(p: number, side: number, fromEdge: number, yaw: number, size: number, width: number, curl: number): void {
    const poses = this.course.poses;
    if (p < poses[0]!.p || p >= poses.at(-1)!.p || !petalSite(this.course, p)) return;
    let lo = 0, hi = poses.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1;
      if (poses[mid]!.p <= p) lo = mid; else hi = mid;
    }
    const a = poses[lo]!, b = poses[hi]!, t = (p - a.p) / (b.p - a.p);
    const half = a.width + t * (b.width - a.width);
    const u = .5 + side * .5 * (1 - Math.min(.94, Math.max(.085, fromEdge) / half));
    const ax = Math.cos(a.heading) * a.width, az = -Math.sin(a.heading) * a.width;
    const bx = Math.cos(b.heading) * b.width, bz = -Math.sin(b.heading) * b.width;
    const left = Math.min(t, u), right = u - left;
    const x = a.x + t * (b.x - a.x) + ax * (2 * right + t - 1) + bx * (2 * left - t);
    const z = a.z + t * (b.z - a.z) + az * (2 * right + t - 1) + bz * (2 * left - t);
    const y = a.y + t * (b.y - a.y);
    const heading = u < t ? b.heading : a.heading;
    const boundary = u < t ? -1 : 1;
    const run = (b.x - a.x + boundary * (bx - ax)) * Math.sin(heading)
      + (b.z - a.z + boundary * (bz - az)) * Math.cos(heading);
    const rise = (b.y - a.y) / Math.max(.1, run);
    const c = Math.cos(heading + yaw), s = Math.sin(heading + yaw);
    this.matrix.set(c * size * width, 0, s * size, x,
      -Math.sin(yaw) * size * width * rise, size * curl, Math.cos(yaw) * size * rise, y + .003,
      -s * size * width, 0, c * size, z,
      0, 0, 0, 1);
    this.mesh.setMatrixAt(this.mesh.count, this.matrix);
    this.mesh.setColorAt(this.mesh.count++, this.tint);
  }
}
