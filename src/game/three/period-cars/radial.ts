import * as THREE from 'three';
import { emblemMarkAt } from '../sora-emblem';

// One 195/60 radial, scaled onto each car's actual wheel dimensions. Keep
// these local coordinates in metres for the coupe's shared wet-rubber finish.
export const TYRE_RADIUS = .3075, TYRE_WIDTH = .195;
// At the lettering band a millimetre of rubber spans roughly one texel
// in either direction. Farther out, reserve 24 samples per shoulder block.
const width = 1536, height = 320;
let casing: THREE.BufferGeometry | undefined;
let roadCasing: THREE.BufferGeometry | undefined;
let compound: THREE.DataTexture | undefined;

/** From bead to crown. The last column is the radial component of the
 * smooth casing normal. Keeping the tangent independent of edge length
 * lets us spend more of the triangle budget around the rolling silhouette. */
const section = [
  [.184, -.084, 0, .87, -.31], [.215, -.093, 32, .75, -.205],
  [.249, -TYRE_WIDTH/2, 66, .68, 0], [.280, -.093, 96, .72, .335],
  [.298, -.079, 109, .78, .792], [.305, -.064, 118, .88, .981],
  [TYRE_RADIUS, 0, height/2, .91, 1],
] as const;

export function radialGeometry(): THREE.BufferGeometry {
  return casing ??= makeCasing(80);
}

function makeCasing(segments: number) {
  const profile = section.map(([r,x]) => new THREE.Vector2(r,x));
  for (let i = section.length - 2; i >= 0; i--) {
    const [r,x] = section[i]!;
    profile.push(new THREE.Vector2(r,-x));
  }
  const tyre = new THREE.LatheGeometry(profile, segments).rotateZ(-Math.PI/2);
  const uv = tyre.getAttribute('uv'), pos = tyre.getAttribute('position'), normal = tyre.getAttribute('normal');
  const coat = new THREE.Float32BufferAttribute(new Float32Array(3 * uv.count), 3);
  for (let i = 0; i < uv.count; i++) {
    const k = i % profile.length, other = profile.length - 1 - k;
    const [radius, , row, roughness, radial] = section[Math.min(k,other)]!;
    const axial = Math.sqrt(1 - radial*radial);
    normal.setXYZ(i, k < other ? -axial : axial, pos.getY(i)*radial/radius, pos.getZ(i)*radial/radius);
    // Along the top of the outward (+X) face, increasing U reads left
    // to right. Leave the seam unwrapped for correct mip selection.
    uv.setXY(i, .25 - uv.getX(i), (k < other ? row : height-row) / height);
    coat.setXYZ(i, .01, roughness, 0);
  }
  tyre.setAttribute('_finish', coat);
  tyre.computeBoundingBox();
  tyre.computeBoundingSphere();
  tyre.name = 'SORA radial';
  return tyre;
}

// Below 64 pixels in diameter the embossed type and individual tread
// blocks disappear. The replacement for the baked coupe wheel keeps
// the crown within a millimetre, including on its loaded lower shoulder.
// Match the mean linear colour of the original compound in each ring.
export function distantCoupeTyre(): THREE.BufferGeometry {
  if (roadCasing) return roadCasing;
  const tyre = makeCasing(40);
  const pos = tyre.getAttribute('position');
  const colour = new THREE.Uint16BufferAttribute(new Uint16Array(pos.count * 4), 4, true);
  const tone = [.0023,.012,.017,.0065,.0064,.009,.012];
  const rings = 2 * section.length - 1;
  for (let i = 0; i < pos.count; i++) {
    const k = i % rings;
    const r = tone[Math.min(k,rings-1-k)]!;
    colour.setXYZW(i,r,r*1.016,r+.0016,1);
  }
  tyre.setAttribute('color', colour);
  tyre.name = 'SORA distant coupe radial';
  return roadCasing = tyre;
}

// The mould lettering must work at startup without a canvas or a web font.
// Outline coordinates are mm from the upper left. Inner contours cut holes.
const lettering = [
  [[4,0, 26,0, 26,5, 7,5, 7,10, 22,10, 26,14, 26,22, 22,26, 0,26, 0,21, 19,21, 19,16, 4,16, 0,12, 0,4]],
  [[5,0, 21,0, 26,5, 26,21, 21,26, 5,26, 0,21, 0,5], [9,5, 17,5, 19,7, 19,19, 17,21, 9,21, 7,19, 7,7]],
  [[0,0, 22,0, 26,4, 26,13, 21,17, 27,26, 19,26, 13,17, 7,17, 7,26, 0,26], [7,5, 17,5, 19,7, 19,10, 17,12, 7,12]],
  [[10,0, 19,0, 29,26, 22,26, 20,21, 9,21, 7,26, 0,26], [11,16, 14.5,6, 18,16]],
];

// Narrow raised type beside the brand. The same mould is scaled onto
// several different tyres, so stamp the construction rather than a size.
const D = [[0,0, 19,0, 26,6, 26,20, 19,26, 0,26], [7,5, 16,5, 19,8, 19,18, 16,21, 7,21]];
const I = [[10,0, 17,0, 17,26, 10,26]];
const L = [[0,0, 7,0, 7,21, 25,21, 25,26, 0,26]];
const T = [[0,0, 27,0, 27,5, 17,5, 17,26, 10,26, 10,5, 0,5]];
const U = [[0,0, 7,0, 7,19, 9,21, 17,21, 19,19, 19,0, 26,0, 26,22, 21,26, 5,26, 0,22]];
const B = [[0,0, 22,0, 26,4, 26,10, 23,13, 26,16, 26,22, 22,26, 0,26],
  [7,5, 18,5, 19,6, 19,9, 18,10, 7,10], [7,16, 18,16, 19,17, 19,20, 18,21, 7,21]];
const E = [[0,0, 26,0, 26,5, 7,5, 7,10, 23,10, 23,16, 7,16, 7,21, 26,21, 26,26, 0,26]];
const [S,,R,A] = lettering;
const construction = [R,A,D,I,A,L,[],T,U,B,E,L,E,S,S];

function wordAt(word: number[][][], x: number, y: number) {
  if (y < 0 || y > 26) return false;
  x += .17 * (y-13);
  const glyph = word[Math.floor(x/32)];
  if (!glyph) return false;
  x %= 32;
  let inStroke = false;
  for (const path of glyph) {
    for (let k = 0, j = path.length-2; k < path.length; j = k, k += 2) {
      const y0 = path[j+1]!, y1 = path[k+1]!;
      if ((y0 > y) !== (y1 > y) && x < path[j]! + (path[k]!-path[j]!) * (y-y0)/(y1-y0)) inStroke = !inStroke;
    }
  }
  return inStroke;
}

function relief(x: number, y: number) {
  // 28.4 mm symbol, raised out of a smooth recessed well.
  const u = x + 65, d2 = u*u + y*y;
  if (d2 < 14.2*14.2) return emblemMarkAt(.5+u/28.4, .5-y/28.4) ? 122 : -36;
  if (d2 < 16.1*16.1) return 76;
  return wordAt(lettering,x+41,13-y) ? 102 : 0;
}

// Coordinates are millimetres along the sidewall at the section's
// widest point and millimetres above it. Both legends need a soft bevel
// in the height map, especially the counterforms in the smaller type.
const quarter = Math.PI * 249 / 2;
function sidewall(x: number, y: number) {
  if (y < -42) return 38 + 1.6*(y+66);
  let level = 78;
  const ay = Math.abs(y);
  if (ay < 17) {
    if (Math.abs(x) < 90) {
      level += .25 * (relief(x-.25,y-.25) + relief(x+.25,y-.25) + relief(x-.25,y+.25) + relief(x+.25,y+.25));
    } else if (Math.abs(x) > quarter-103 && ay < 10) {
      // Tuck the D and A closer to the narrow I. Leaving a full cell on
      // each side made the small stamp read as three separate words.
      const column = (x - Math.sign(x)*quarter)*2.32 + 230;
      const u = column < 92 ? column : column < 110 ? column+7 : column+14;
      const v = 13 - y*1.42;
      for (let k = 0; k < 4; k++) {
        if (wordAt(construction, u + (k&1 ? .58 : -.58), v + (k&2 ? .355 : -.355))) level += 16;
      }
    } else {
      // Taper the banks of oblique ribs into a fine parting line.
      const bank = Math.abs(x+.37*y)-188;
      if (ay < 14 - .18*Math.abs(bank)) {
        const phase = Math.abs(bank % 10);
        level += phase < 2 ? 36 : phase < 3 ? -13 : phase < 5 ? 12 : -4;
      }
    }
  }
  if (y === -36.5 || y === -22.5 || y === 17.5 || y === 22.5) level += 40;
  if (y === -35.5 || y === -21.5 || y === 18.5 || y === 23.5) level -= 14;
  // Raised triangles point to the wear bars every eighth tread block.
  if (y > 19 && y < 29 && Math.abs(Math.abs(x) % (quarter/2) - quarter/4) < (29-y)*.72) level += 56;
  return level;
}

/** 64 staggered blocks. Keep their outer slots in phase with the
 * wet-rubber grooves in wheelFinish even as the shoulder rolls inward. */
function tread(u: number, across: number) {
  // Follow the profile's physical width and the groove's angular phase
  // (12 cycles/metre). The three circumferential channels are deeper
  // than the raised wear bars that bridge them.
  const mm = across < 42 ? across*64/42 : across < 51 ? 64+(across-42)*15/9 : 79+(across-51)*14/13;
  const phase = u/24 - mm*.012;
  const channel = Math.min(across, Math.abs(across-23));
  if (channel < 2 && Math.abs(u%192-96) < 2) return 43;
  const shoulder = across > 23;
  const cut = phase + (shoulder ? 0 : .5 + .013*(across-12));
  const gap = Math.abs(cut - Math.floor(cut) - .5);
  // A shallow zigzag sipe splits each block without reaching either
  // wall of the rain channel. Higher edges catch narrow grazing light.
  const sipe = Math.abs(cut - Math.round(cut) + .024*(Math.abs(across%8-4)-2));
  let level = channel < 2 || gap < .067 ? 21 : channel < 3 || gap < .105 ? 55 :
    channel < 4 || gap < .14 ? 102 : channel > 5 && sipe < .029 ? 56 : 91;
  if (across > 53) level = 78 + (level-78)*(64-across)/11;
  return level;
}

function mould() {
  // A single linear texture supplies both charcoal colour and height.
  // The mip chain filters the ribs and lettering as the wheel recedes.
  const data = new Uint8Array(width * height * 4);
  let seed = 166;
  // Form one half turn on one side, then vary the rubber grain on
  // each repeat. This keeps the larger map cheap to build at startup.
  for (let j = 0; j < height/2; j++) {
    for (let i = 0; i < width/2; i++) {
      const u = i+.5, x = (u < width/4 ? u : u-width/2)*(4*quarter/width);
      const value = Math.round(j < 96 ? sidewall(x,j+.5-66) : tread(u,height/2-j-.5));
      for (let k = 0; k < 4; k++) {
        seed = Math.imul(seed,1664525) + 1013904223;
        const level = value + (seed >>> 28) - 8;
        const p = ((k & 2 ? height-1-j : j)*width + (k & 1 ? width/2 : 0) + i)*4;
        data[p] = data[p+1] = data[p+2] = level;
        data[p+3] = 255;
      }
    }
  }
  const texture = new THREE.DataTexture(data, width, height);
  texture.name = 'SORA sidewall and tread';
  texture.wrapS = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 2;
  texture.needsUpdate = true;
  return texture;
}

export function radialMaterial(detailed = true) {
  if (!detailed) return new THREE.MeshStandardMaterial({ name: 'TireMaterial', color: '#18191d', roughness: .93 });
  const map = compound ??= mould();
  return new THREE.MeshStandardMaterial({
    name: 'TireMaterial', color: '#444449', roughness: .74, map, bumpMap: map, bumpScale: .0037,
  });
}
