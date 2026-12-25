import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Same paper stencil and lacquer as art/omote/chochin.py. At distance the
 * shader carries the rib shadows on a smooth envelope of the bamboo hoops. */
export function distantChochin(): THREE.BufferGeometry {
  // From the pavement, +X is left and −Z faces the viewer. Duplicate the
  // half-shell so each side can read left to right without a UV discontinuity.
  const profile = [-.28, -.21, 0, .21, .28].map(y => {
    const t = y / .28;
    return new THREE.Vector2(.196 - .016 * t ** 2 - .069 * t ** 8, y);
  });
  const front = new THREE.LatheGeometry(profile, 4, Math.PI / 2, Math.PI);
  front.normalizeNormals();
  const skin = 2 * front.getAttribute('position').count;
  const band = new THREE.CylinderGeometry(.127, .127, .053, 8);
  const parts = [
    front, front.clone().rotateY(Math.PI),
    band.clone().translate(0, -.2995, 0), band.translate(0, .2995, 0),
    new THREE.CylinderGeometry(.0065, .0065, .08, 4).translate(0, .365, 0),
  ];
  const geometry = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
  const color = new THREE.BufferAttribute(new Float32Array(position.count * 4), 4);
  const finish = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
  const surface = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
  const paper = new THREE.Color(0xfff4df), lacquer = new THREE.Color(0x261c19);
  for (let i = 0; i < position.count; i++) {
    const tint = i < skin ? paper : lacquer;
    color.setXYZW(i, tint.r, tint.g, tint.b, 1);
    if (i < skin) {
      finish.setXYZ(i, .008, .75, 1.22);
      // The profile heights are unevenly spaced, unlike the lathe's default V.
      surface.setXYZ(i, uv.getX(i), THREE.MathUtils.clamp(.5 + position.getY(i) / .56, 0, 1), 7);
    } else finish.setXYZ(i, .37, .285, 0);
  }
  geometry.deleteAttribute('uv');
  geometry.setAttribute('color', color);
  geometry.setAttribute('_finish', finish);
  geometry.setAttribute('_surface', surface);
  return geometry;
}
