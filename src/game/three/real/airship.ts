import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EMBLEM_CIRCLE } from '../sora-emblem';

/** A transparent transfer. Light falls across the surrounding cloth all
 * the way up to the ink, even when the ship turns across the lamps. */
export function broadcastTransfer(url: string) {
  const board = document.createElement('canvas');
  board.width = 768; board.height = 256;
  const texture = new THREE.CanvasTexture(board);
  texture.name = 'SORA • broadcast hull';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const emblem = new Image();
  const draw = () => {
    const pen = board.getContext('2d')!;
    pen.clearRect(0, 0, 768, 256);
    pen.fillStyle = '#211529';
    pen.font = '900 189px Arial, sans-serif';
    pen.textBaseline = 'middle';
    pen.fillText('SORA', 226, 142, 530);
    if (!emblem.naturalWidth) return;
    pen.save();
    pen.beginPath(); pen.arc(111, 128, 105, 0, 2 * Math.PI); pen.clip();
    const { x, y, size } = EMBLEM_CIRCLE;
    pen.drawImage(emblem, x, y, size, size, 6, 23, 210, 210);
    pen.restore();
    texture.needsUpdate = true;
  };
  draw();
  emblem.onload = draw;
  emblem.src = url;
  return texture;
}

/** The hull narrows over a longer distance at the tail than at the nose. */
export const hullRadius = (x: number) => 7.4 * Math.sqrt(Math.max(0, 1 - ((x - 3) / (x > 3 ? 28 : 34)) ** 2));

/** Longitudinal fabric panels with seams on both sides of the roundel.
 * The seam and its sunlit lip share the hull mesh, so they stay attached
 * when the airship rolls. The reflected colour falls into violet below. */
export function silkEnvelope() {
  const rings = 48, panels = 16, steps = 4;
  const profile = Array.from({ length: rings + 1 }, (_, j) => {
    const x = -31 * Math.cos(Math.PI * j / rings);
    return new THREE.Vector2(hullRadius(x), x);
  });
  const mesh = new THREE.LatheGeometry(profile, panels * steps);
  mesh.rotateZ(-Math.PI / 2);
  const positions = mesh.getAttribute('position');
  const colours = new Float32Array(positions.count * 3);
  const crown = new THREE.Color('#ffebcd'), side = new THREE.Color('#efc79b');
  const shadow = new THREE.Color('#614958'), tail = new THREE.Color('#d9291b');
  const colour = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const around = Math.floor(i / profile.length), along = i % profile.length;
    const seam = around % steps;
    // Closely spaced rings at the tips retain a rounded silhouette.
    const x = positions.getX(i), r = profile[along]!.x;
    const angle = (Math.floor(around / steps) + [0, .111, .31, .89][seam]!) * Math.PI * 2 / panels;
    const h = -Math.sin(angle);
    const radius = seam === 0 ? r * .993 : r;
    positions.setXYZ(i, x, h * radius, Math.cos(angle) * radius);
    const light = THREE.MathUtils.smoothstep(h, -.93, -.02);
    colour.copy(shadow).lerp(side, light).lerp(crown, THREE.MathUtils.smoothstep(h, -.25, .7));
    // Lamps inside the envelope stop short of the mooring cap and tail.
    const glow = 1 - THREE.MathUtils.smoothstep(Math.abs(x - 2), 11, 29);
    colour.multiplyScalar(.39 + .61 * glow);
    if (x < -24) colour.lerp(tail, .95);
    // Stitches darken less at the poles where the seams crowd together.
    const rib = along % 8 === 0 ? .87 : 1;
    const fabric = [ .5, 1.09, 1, .96 ][seam]!;
    colour.multiplyScalar(rib * (1 + (fabric - 1) * r / 7.4));
    colours.set([colour.r, colour.g, colour.b], i * 3);
  }
  mesh.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  mesh.computeVertexNormals();
  return mesh;
}

/** The broadcast cabin, keel and engine pods are one painted mesh. The
 * companion mesh holds the separated ports so they can light up at dusk. */
export function broadcastCabin() {
  const parts: THREE.BufferGeometry[] = [], panes: THREE.BufferGeometry[] = [];
  const paint = (part: THREE.BufferGeometry, hex: string) => {
    const c = new THREE.Color(hex);
    const colour = new THREE.BufferAttribute(new Float32Array(3 * part.getAttribute('position').count), 3);
    for (let i = 0; i < colour.count; i++) colour.setXYZ(i, c.r, c.g, c.b);
    part.setAttribute('color', colour);
    parts.push(part);
  };
  const box = (x: number, y: number, z: number, w: number, h: number, d: number) =>
    new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  paint(box(1.4,-7.49,0,13.9,.47,3.3), '#523043');
  paint(box(1.4,-8.47,0,10.5,2.19,3.04), '#252338');
  paint(box(1.4,-9.22,0,10.6,.55,3.13), '#c3835b');
  paint(box(.95,-9.67,0,8.6,.56,2.79), '#30233c');
  paint(box(1.05,-10.3,0,1.36,.94,1.65), '#18152f');
  for (let n = 0; n < 5; n++) panes.push(box(-2.56 + 1.98 * n,-8.31,0,1.49,.84,3.12));
  for (const side of [-1, 1]) {
    const pod = new THREE.CylinderGeometry(.64, .79, 3.1, 10);
    paint(pod.rotateZ(-Math.PI / 2).translate(-4.63,-8.66,side * 2.25), '#443047');
    paint(box(-6.32,-8.63,side * 2.25,.33,2.34,.45), '#231b33');
  }
  return { body: mergeGeometries(parts), windows: mergeGeometries(panes) };
}
