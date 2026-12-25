/**
 * Round 27 (ROAD, fourth pass), the real picture only: the period road furniture road-marks.ts plans, as one static mesh
 * per course (one draw, a static shadow caster) and one atlas drawn once per course. Visual only: no collision.
 *
 * - The bus stop: a round sign on a pole in its concrete foot, the timetable board below it (1986's 標柱).
 * - Delineators (視線誘導標) on the guard rail's posts: a 10 cm round reflector on a short stalk, white, orange on the
 *   right of a one-way road.
 * - Chevron boards (矢印板) behind the rail round the outside of the mountain bends, white on the charcoal of the
 *   period city's lettered curve boards (period-city/street.ts curveBoard), on the same grey posts.
 * - Curve mirrors (カーブミラー), as the period city stands them, where it stands none.
 * - Kilometre posts: a white concrete post with its figure plate, every 100 m.
 */
import * as THREE from 'three';
import { poseAt, type PeriodCityCourse } from '../period-city/layout';
import type { RoadFurniture, RoadPlan } from './road-marks';
import { markStaticCaster } from './shadows';
import { hasRoadBlossom, RoadPetals } from './road-petals';

/** The walkway's top above the road (infrastructure.ts's kerb section), where the furniture stands. */
const WALKWAY = .18;
const ATLAS = 1024, KM_CELL = [128, 48] as const, KM_COLUMNS = 8, KM_ROWS = 16;
const FONT = '"Hiragino Kaku Gothic ProN", SoraJP, "Noto Sans JP", sans-serif';

let shown = true;
let current: THREE.Object3D | null = null;
let atlas: THREE.Texture | null = null;
let petals: RoadPetals | null = null;

export function updateRoadPetals(eye: THREE.Vector3): void {
  petals?.update(eye);
}
/** Option periodPaint (road.ts): the furniture shown or hidden with the period paint. */
export function setRealFurnitureShown(on: boolean): void {
  shown = on;
  if (current) current.visible = on;
}

type Rect = readonly [number, number, number, number];
/** Atlas regions in texture space (u0, v0, u1, v1), the canvas drawn with y down and uploaded flipped. */
const region = (x: number, y: number, w: number, h: number): Rect => [x / ATLAS, 1 - (y + h) / ATLAS, (x + w) / ATLAS, 1 - y / ATLAS];
const WHITE = region(96, 96, 64, 64), BUS_SIGN = region(256, 0, 256, 256), TIMETABLE = region(512, 0, 256, 256), CHEVRON = region(768, 0, 256, 256);
const CLEAR_LENS = region(8, 8, 80, 80), AMBER_LENS = region(168, 8, 80, 80);
const kmCell = (i: number) => region((i % KM_COLUMNS) * KM_CELL[0], 256 + Math.floor(i / KM_COLUMNS) * KM_CELL[1], KM_CELL[0], KM_CELL[1]);

/** The course's atlas: the bus-stop sign, its timetable, the chevron and the kilometre figures. */
function drawAtlas(labels: readonly string[]): THREE.Texture {
  const context = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!context) { const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true; return blank; }
  const c = context, canvas = c.canvas; canvas.width = canvas.height = ATLAS;
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, ATLAS, ATLAS);
  // The reflector's steel bezel, rubber seal and inset lens share the white tile's unused corners.
  for (const x of [48, 208]) {
    for (const [radius, colour] of [[42, '#a6aaac'], [36, '#393735'], [32, x === 48 ? '#fffef4' : '#ff7916']] as const) {
      c.fillStyle = colour; c.beginPath(); c.arc(x, 48, radius, 0, Math.PI * 2); c.fill();
    }
    c.strokeStyle = '#ffffffb0'; c.lineWidth = 4;
    c.beginPath(); c.arc(x, 48, 26, Math.PI * 1.12, Math.PI * 1.6); c.stroke();
  }
  // The bus-stop sign: a white disc in a red ring, バス above, のりば below.
  c.fillStyle = '#c23b2a'; c.beginPath(); c.arc(384, 128, 126, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#f4f1e8'; c.beginPath(); c.arc(384, 128, 100, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#1b2a6b'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `800 74px ${FONT}`; c.fillText('バス', 384, 108);
  c.font = `700 34px ${FONT}`; c.fillText('のりば', 384, 170);
  // The timetable: a header and ruled columns of hours.
  c.fillStyle = '#ece9df'; c.fillRect(512, 0, 256, 256);
  c.fillStyle = '#1b2a6b'; c.fillRect(512, 0, 256, 44);
  c.fillStyle = '#ffffff'; c.font = `700 30px ${FONT}`; c.fillText('時刻表', 640, 23);
  c.fillStyle = '#4a4a48';
  for (let row = 0; row < 12; row++) {
    c.fillRect(520, 52 + row * 17, 26, 10);
    for (let k = 0; k < 6; k++) if ((row * 7 + k * 3) % 5 < 3) c.fillRect(556 + k * 34, 53 + row * 17, 20, 8);
  }
  // The chevron: white on charcoal, pointing toward +u.
  c.fillStyle = '#3a3d42'; c.fillRect(768, 0, 256, 256);
  c.strokeStyle = '#a8a59d'; c.lineWidth = 4; c.strokeRect(776, 6, 240, 244);
  c.fillStyle = '#f2f2ee'; c.beginPath();
  c.moveTo(800, 36); c.lineTo(870, 36); c.lineTo(990, 128); c.lineTo(870, 220); c.lineTo(800, 220); c.lineTo(920, 128); c.closePath(); c.fill();
  // The kilometre figures, black on the plate's white.
  c.fillStyle = '#16181a'; c.font = `700 38px ${FONT}`;
  labels.slice(0, KM_COLUMNS * KM_ROWS).forEach((label, i) => {
    c.fillText(label, (i % KM_COLUMNS) * KM_CELL[0] + KM_CELL[0] / 2, 256 + Math.floor(i / KM_COLUMNS) * KM_CELL[1] + KM_CELL[1] / 2 + 2, KM_CELL[0] - 14);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = 'Real road furniture'; texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return texture;
}

/** Positions, normals, uvs and colours of the course's furniture, in world space (one mesh). */
class Builder {
  readonly position: number[] = []; readonly normal: number[] = []; readonly uv: number[] = []; readonly colour: number[] = [];
  private ox = 0; private oy = 0; private oz = 0; private rx = 1; private rz = 0; private fx = 0; private fz = 1;
  /** The frame at progress p, `lateral` m left of the centre line, `up` m above the road; local x across (toward
   * +lateral), y up, z along the course, turned `yaw` about the vertical. */
  frame(course: PeriodCityCourse, p: number, lateral: number, up: number, yaw = 0): void {
    const pose = poseAt(course, p), h = pose.heading;
    const rx = Math.cos(h), rz = -Math.sin(h), fx = Math.sin(h), fz = Math.cos(h);
    this.ox = pose.x + rx * lateral; this.oy = pose.y + up; this.oz = pose.z + rz * lateral;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    this.rx = rx * c + fx * s; this.rz = rz * c + fz * s; this.fx = fx * c - rx * s; this.fz = fz * c - rz * s;
  }
  private world(x: number, y: number, z: number): [number, number, number] {
    return [this.ox + this.rx * x + this.fx * z, this.oy + y, this.oz + this.rz * x + this.fz * z];
  }
  /** A quad a-b-c-d (local, counter-clockwise seen from its normal's side), its uv rect laid u along a-b, v along a-d. */
  quad(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], n: readonly number[], colour: THREE.Color, rect: Rect = WHITE): void {
    const corners = [a, b, c, a, c, d], uvs = [[rect[0], rect[1]], [rect[2], rect[1]], [rect[2], rect[3]], [rect[0], rect[1]], [rect[2], rect[3]], [rect[0], rect[3]]];
    const nx = this.rx * n[0]! + this.fx * n[2]!, nz = this.rz * n[0]! + this.fz * n[2]!;
    for (let i = 0; i < 6; i++) {
      const v = corners[i]!;
      this.position.push(...this.world(v[0]!, v[1]!, v[2]!)); this.normal.push(nx, n[1]!, nz);
      this.uv.push(uvs[i]![0]!, uvs[i]![1]!); this.colour.push(colour.r, colour.g, colour.b);
    }
  }
  /** A box; `front` (the face toward -z, or +z with `back`) printed with `rect`. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, colour: THREE.Color, front?: Rect, back?: Rect): void {
    // The atlas carries the full print colour. Tinting it with the housing would turn the white arrows charcoal.
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], front ? PRINT : colour, front);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], back ? PRINT : colour, back);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], colour);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], colour);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], colour);
  }
  /** A disc with a solid rim, facing -z (and its back, +z), centred (x, y, z); `rect` printed on both faces. */
  disc(x: number, y: number, z: number, r: number, colour: THREE.Color, rect: Rect, segments: number, depth: number, rim = colour): void {
    const u = (a: number) => rect[0] + (rect[2] - rect[0]) * (.5 + .5 * Math.cos(a)), v = (a: number) => rect[1] + (rect[3] - rect[1]) * (.5 + .5 * Math.sin(a));
    const um = (rect[0] + rect[2]) / 2, vm = (rect[1] + rect[3]) / 2;
    for (const side of [-1, 1]) for (let i = 0; i < segments; i++) {
      const a0 = i / segments * Math.PI * 2, a1 = (i + 1) / segments * Math.PI * 2;
      // Seen from -z the disc's +x runs to the viewer's left: mirror u so the print reads from its own side.
      const p0 = [x + side * r * Math.cos(a0), y + r * Math.sin(a0)], p1 = [x + side * r * Math.cos(a1), y + r * Math.sin(a1)];
      const verts = [[x, y], p0, p1], uvs = [[um, vm], [u(a0), v(a0)], [u(a1), v(a1)]];
      const nx = this.fx * side, nz = this.fz * side;
      for (let k = 0; k < 3; k++) {
        this.position.push(...this.world(verts[k]![0]!, verts[k]![1]!, z + side * depth / 2)); this.normal.push(nx, 0, nz);
        this.uv.push(uvs[k]![0]!, uvs[k]![1]!); this.colour.push(colour.r, colour.g, colour.b);
      }
      if (side > 0) {
        const mid = (a0 + a1) / 2;
        this.quad([...p0, z - depth / 2], [...p1, z - depth / 2], [...p1, z + depth / 2], [...p0, z + depth / 2],
          [Math.cos(mid), Math.sin(mid), 0], rim);
      }
    }
  }
}

const GREY_POST = new THREE.Color('#8e9396'), CHARCOAL = new THREE.Color('#3a3d42'), WHITE_PAINT = new THREE.Color('#e9e7e0');
const CONCRETE = new THREE.Color('#9b988f'), ORANGE = new THREE.Color('#e0601c'), MIRROR = new THREE.Color('#c4ccd4');
const PRINT = new THREE.Color('#ffffff');

/** Fit whole five-metre runs around a closed circuit so every delineator can sit on a rail post. */
export function railStationCount(length: number): number {
  return Math.max(1, Math.ceil(length / 5));
}

function place(b: Builder, course: PeriodCityCourse, item: RoadFurniture, km: Map<number, number>): void {
  const step = course.circuit ? course.length / railStationCount(course.length) : 5;
  const p = item.kind === 'delineator' ? Math.round(item.p / step) * step : item.p;
  const width = poseAt(course, p).width, s = item.side;
  switch (item.kind) {
    case 'bus-stop': {
      b.frame(course, item.p, s * (width + 1.05), WALKWAY);
      for (let k = 0; k < 8; k++) {
        const a0 = k / 8 * Math.PI * 2, a1 = (k + 1) / 8 * Math.PI * 2, r = .26;
        b.quad([r * Math.cos(a1), 0, r * Math.sin(a1)], [r * Math.cos(a0), 0, r * Math.sin(a0)], [r * Math.cos(a0), .12, r * Math.sin(a0)], [r * Math.cos(a1), .12, r * Math.sin(a1)],
          [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)], CONCRETE);
        b.quad([0, .12, 0], [r * Math.cos(a1), .12, r * Math.sin(a1)], [r * Math.cos(a0), .12, r * Math.sin(a0)], [0, .12, 0], [0, 1, 0], CONCRETE);
      }
      b.box(-.025, .025, .12, 2.42, -.025, .025, WHITE_PAINT);
      b.disc(0, 2.2, 0, .25, PRINT, BUS_SIGN, 16, .06, GREY_POST);
      b.box(-.17, .17, 1.18, 1.62, -.042, -.026, PRINT, TIMETABLE);
      b.box(-.17, .17, 1.18, 1.62, .026, .042, PRINT, undefined, TIMETABLE);
      break;
    }
    case 'delineator': {
      // On the guard rail's post (world.ts: 0.85 m tall, 0.6 m beyond the road edge).
      b.frame(course, p, s * (width + .6), 0, -s * .18);
      b.box(-.035, .035, .85, .882, -.035, .035, CHARCOAL);
      b.box(-.014, .014, .88, .94, -.014, .014, GREY_POST);
      b.disc(0, .98, 0, .063, PRINT, item.orange ? AMBER_LENS : CLEAR_LENS, 10, .04, GREY_POST);
      break;
    }
    case 'chevron': {
      // Behind the rail, the board facing the road and turned 30 degrees toward its traffic; unmirrored, the chevron
      // points along +progress on the left side and -progress on the right, so it is mirrored where that is not its way.
      const half = item.compact ? .19 : .28, top = item.compact ? 1.46 : 1.7;
      b.frame(course, item.p, s * (width + (item.compact ? 1.06 : .72)), 0, -s * Math.PI / 2 + s * item.travel * .52);
      b.box(-.04, .04, item.compact ? .17 : .3, top, -.04, .04, GREY_POST);
      b.box(-half, half, .95, top, -.07, -.045, CHARCOAL, s === item.travel ? CHEVRON : [CHEVRON[2], CHEVRON[1], CHEVRON[0], CHEVRON[3]]);
      break;
    }
    case 'mirror': {
      b.frame(course, item.p, s * (width + 1.3), 0, -s * .5);
      b.box(-.04, .04, 0, 2.95, -.04, .04, ORANGE);
      b.disc(0, 2.72, -.06, .42, ORANGE, WHITE, 16, .044);
      b.disc(0, 2.72, -.085, .38, MIRROR, WHITE, 16, .012);
      break;
    }
    case 'km-post': {
      b.frame(course, item.p, s * (width + 1.12), WALKWAY);
      b.box(-.06, .06, 0, .72, -.06, .06, WHITE_PAINT);
      const cell = km.get(item.p);
      b.box(-.16, .16, .72, .92, -.025, .025, PRINT, cell === undefined ? WHITE : kmCell(cell), cell === undefined ? WHITE : kmCell(cell));
      break;
    }
  }
}

/**
 * The course's furniture as one static mesh (built once per course; the previous course's atlas is released). The
 * caller adds it to the road group, whose meshes the world disposes on the next course.
 */
export function buildRealRoadFurniture(plan: RoadPlan, course: PeriodCityCourse): THREE.Mesh | null {
  atlas?.dispose(); atlas = null; current = null;
  petals = null;
  if (!plan.furniture.length) return null;
  const km = new Map<number, number>(), labels: string[] = [];
  for (const item of plan.furniture) if (item.kind === 'km-post' && item.label && labels.length < KM_COLUMNS * KM_ROWS) { km.set(item.p, labels.length); labels.push(item.label); }
  const b = new Builder();
  for (const item of plan.furniture) place(b, course, item, km);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(b.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(b.normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(b.colour, 3));
  geometry.computeBoundingSphere();
  atlas = drawAtlas(labels);
  const material = new THREE.MeshStandardMaterial({ map: atlas, vertexColors: true, roughness: .55, metalness: 0, side: THREE.DoubleSide });
  material.name = 'Real road furniture';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Real road furniture';
  mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
  markStaticCaster(mesh);
  if (hasRoadBlossom(course)) {
    petals = new RoadPetals(course);
    mesh.add(petals.mesh);
  }
  mesh.visible = shown;
  current = mesh;
  return mesh;
}
