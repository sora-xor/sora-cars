import * as THREE from 'three';
import { emblemMarkAt } from '../sora-emblem';
import { pieceKey } from './shell';
import { Buckets } from './shapes';

// The lathed silver and enamel share a draw. Unwrapped chrome uses UV (0,0).
// Keep a gutter so the mip chain can filter the tiny spinning mark at speed.
const inset = 1 / 8;
const key = pieceKey('wheelTrim');
let artwork: THREE.DataTexture | undefined, finish: THREE.DataTexture | undefined;

function wheelArtwork() {
  const size = 512, pixels = new Uint8Array(size * size * 4);
  const silver = [201,204,208,255], well = [29,27,29,255], red = [199,21,31,255], white = [255,253,247,255];
  for (let j = 0; j < size; ++j) for (let i = 0; i < size; ++i) {
    // The master uses a top-left origin. DataTexture starts at the bottom.
    const x = ((i + .5) / size - inset) / (1 - 2 * inset);
    const y = 1 - ((j + .5) / size - inset) / (1 - 2 * inset);
    const gutter = x < 0 || x > 1 || y < 0 || y > 1;
    const metal = x < 0 && y < 0 ? well : silver;
    const at = (j * size + i) * 4;
    if (gutter) pixels.set(metal, at);
    else {
      // Resolve the steep legs and straight bars before the mip chain.
      const step = .25 / (size * (1 - 2*inset));
      const coverage = .25 * (Number(emblemMarkAt(x-step,y-step)) + Number(emblemMarkAt(x+step,y-step))
        + Number(emblemMarkAt(x-step,y+step)) + Number(emblemMarkAt(x+step,y+step)));
      for (let k = 0; k < 3; k++) pixels[at+k] = Math.round(THREE.MathUtils.lerp(red[k]!,white[k]!,coverage));
      pixels[at+3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.name = 'SORA hub enamel';
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

export function wheelTrimMaterial() {
  artwork ??= wheelArtwork();
  if (!finish) {
    // Roughness (G), metalness (B). The first texel carries the machined
    // lip's finish while the full face has the gloss of coloured enamel.
    const data = new Uint8Array(8 * 4);
    for (let i = 0; i < 8; i++) data.set(i ? [0,68,20,255] : [0,41,230,255], i * 4);
    finish = new THREE.DataTexture(data, 8, 1);
    finish.needsUpdate = true;
  }
  return new THREE.MeshStandardMaterial({
    name: 'SORA wheel trim', map: artwork, roughness: 1, metalness: 1, roughnessMap: finish, metalnessMap: finish,
    emissive: 0xffffff, emissiveMap: artwork, emissiveIntensity: .025,
  });
}

export function silverTrim(spin: Buckets, geometry: THREE.BufferGeometry, recessed = false) {
  if (recessed) {
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0, 1);
  } else geometry.deleteAttribute('uv');
  spin.geometry(key, geometry);
}

/** Inset the enamel slightly below a rolled silver bead on the outer face of each hub. */
export function wheelRoundel(spin: Buckets, outer: number, face: number, segments = 48) {
  const inner = outer - .0028;
  const bead = new THREE.LatheGeometry([
    new THREE.Vector2(outer, -.0003), new THREE.Vector2(outer, .0012),
    new THREE.Vector2(outer - .0009, .0022), new THREE.Vector2(inner + .0004, .0022),
    new THREE.Vector2(inner, .0014),
  ], segments);
  silverTrim(spin, bead.rotateZ(-Math.PI / 2).translate(face, 0, 0));
  // The hub lens follows a parabola. Its two rings share the same
  // projection so the polished enamel catches light across their seam.
  const radius = inner + .0003, centre = segments > 32 ? .54*radius : radius;
  function lens(enamel: THREE.BufferGeometry) {
    const uv = enamel.getAttribute('uv'), normal = enamel.getAttribute('normal'), position = enamel.getAttribute('position');
    const k = .0024 / (inner*inner), scale = (.5-inset) / radius;
    for (let i = 0; i < uv.count; i++) {
      const x = position.getX(i), y = position.getY(i);
      position.setZ(i, Math.max(0,.0012 - .5*k*(x*x + y*y)));
      const length = Math.hypot(x*k, y*k, 1);
      normal.setXYZ(i, x*k/length, y*k/length, 1/length);
      uv.setXY(i, .5 + x*scale, .5 + y*scale);
    }
    spin.geometry(key, enamel.rotateY(Math.PI / 2).translate(face + .0015, 0, 0));
  }
  lens(new THREE.CircleGeometry(centre,segments));
  if (centre < radius) lens(new THREE.RingGeometry(centre,radius,segments));
}

const studSteps = 20, seatRadius = .0123;

/** Build the face with real holes in it. The polygon of each bore starts
 * on +Z just like its turned chamfer so the two meet along the same edges
 * when the wheel is turned away from the camera. */
export function wheelHub(spin: Buckets, flange: number, badge: number, face: number, material: 'chrome' | 'rim') {
  // Leave a machined land around each counterbore before the crown
  // turns down to the spokes, even with the smallest wheel fitted.
  const steps = 60, flat = flange - .0019;
  function add(part: THREE.BufferGeometry) {
    if (material === 'chrome') silverTrim(spin, part);
    else spin.geometry(pieceKey('rim'), part);
  }
  function ring(radius: number, count: number, y = 0, z = 0) {
    // Shape XY becomes -Z,Y when the face is turned onto the axle.
    return Array.from({ length: count }, (_, i) => {
      const a = i * 2 * Math.PI / count;
      return new THREE.Vector2(-z - radius*Math.cos(a), y - radius*Math.sin(a));
    });
  }
  function turned(rows: [number,number][], count: number, y = 0, z = 0) {
    const part = new THREE.LatheGeometry(rows.map(([r,x]) => new THREE.Vector2(r,x)), count);
    return part.rotateZ(-Math.PI/2).translate(face,y,z);
  }
  const lip = turned([
    [flange+.003,-.030], [flange+.0016,-.005], [flange+.0005,-.0015],
    [flange-.0005,-.0004], [flat,0],
  ], steps);
  const n = lip.getAttribute('normal');
  for (let i = 4; i < n.count; i += 5) n.setXYZ(i, 1, 0, 0);
  add(lip);
  const plate = new THREE.Shape(ring(flat,steps));
  plate.holes.push(new THREE.Path(ring(badge-.0015,48)));
  for (let i = 0; i < 4; ++i) {
    const a = Math.PI * (.5*i + .125), y = .0525*Math.cos(a), z = .0525*Math.sin(a);
    plate.holes.push(new THREE.Path(ring(seatRadius, studSteps, y, z)));
    add(turned([[seatRadius,0],[.0112,-.0009]], studSteps, y, z));
    // A dark counterbore, and the shoulder of the washer resting inside.
    silverTrim(spin, turned([[.0112,-.0009],[.011,-.0038],[.008,-.0038]], studSteps, y, z), true);
    silverTrim(spin, turned([[.0106,-.0038],[.0102,-.0015],[.008,-.0015]], studSteps, y, z));
    wheelStud(spin, face, y, z, a + i*.47);
  }
  add(new THREE.ShapeGeometry(plate).rotateY(Math.PI/2).translate(face,0,0));
  wheelRoundel(spin, badge, face);
}

/** Each nut has six broad flats with narrow chamfered corners. The top of
 * the chamfer becomes round to meet the dome on a common 12-sided edge. */
function wheelStud(spin: Buckets, face: number, y: number, z: number, turn: number) {
  const nut = new THREE.LatheGeometry([
    new THREE.Vector2(.0095,-.0015), new THREE.Vector2(.0095,.006),
    new THREE.Vector2(.0074,.0079),
  ], 12);
  const p = nut.getAttribute('position');
  for (let i = 0; i <= 12; ++i) {
    const angle = (Math.floor(i/2) + .25) * Math.PI/3 + (i%2 ? .055 : -.055);
    for (const j of [3*i,3*i+1]) {
      p.setXYZ(j, .0095*Math.sin(angle), p.getY(j), .0095*Math.cos(angle));
    }
  }
  function attach(part: THREE.BufferGeometry) {
    silverTrim(spin, part.rotateX(turn).translate(face,y,z));
  }
  const flats = nut.toNonIndexed();
  nut.dispose();
  flats.computeVertexNormals();
  attach(flats.rotateZ(-Math.PI/2));
  const crown = new THREE.LatheGeometry([
    new THREE.Vector2(.0074,.0079), new THREE.Vector2(.006,.009),
  ], 12);
  attach(crown.rotateZ(-Math.PI/2));
  const tip = new THREE.CircleGeometry(.006,12).rotateY(Math.PI/2);
  tip.translate(.009,0,0);
  tip.getAttribute('position').setX(0, .0104);
  const n = tip.getAttribute('normal'), v = tip.getAttribute('position');
  for (let i = 1; i < n.count; ++i) n.setXYZ(i, 1, 85*v.getY(i), 85*v.getZ(i));
  tip.normalizeNormals();
  attach(tip);
}

// The original coupe has the hub recessed behind its axle pivot. The
// outer bead seats just inside the cast lip on the spinning wheel.
let stock: THREE.BufferGeometry | undefined;
export function stockWheelCap() {
  if (!stock) {
    const spin = new Buckets();
    wheelRoundel(spin, .041, -.009);
    stock = spin.build().get(key)!;
  }
  return stock;
}
