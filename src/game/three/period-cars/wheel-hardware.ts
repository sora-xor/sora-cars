import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

interface BrakeAssembly { disc: THREE.BufferGeometry; caliper: THREE.BufferGeometry }
const assemblies = new Map<string, BrakeAssembly>();

// Keep all stationary parts in the caliper draw. The moving rotor has
// another material, but shares the same linear vertex colour convention.
function finish(geometry: THREE.BufferGeometry, palette: readonly number[]) {
  const colour = new THREE.Uint16BufferAttribute(new Uint16Array(geometry.getAttribute('position').count * 3), 3, true);
  const paints = palette.map(hex => new THREE.Color(hex));
  for (let i = 0; i < colour.count; ++i) {
    const c = paints[i % paints.length]!;
    colour.setXYZ(i, c.r, c.g, c.b);
  }
  geometry.setAttribute('color', colour);
  return geometry;
}

/** Turn a section about the X axle. Each row supplies the tone at that
 * radius, including darker recesses between the bright machined edges. */
function turned(section: [number, number, number][], steps: number) {
  const geometry = new THREE.LatheGeometry(section.map(([r,x]) => new THREE.Vector2(r,x)), steps);
  geometry.rotateZ(-Math.PI / 2);
  return finish(geometry, section.map(p => p[2]));
}

const toAxle = new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0,1,0), new THREE.Vector3(0,0,1), new THREE.Vector3(1,0,0),
);

/** The outer shoe follows a sector of the rotor, with a bridge around the
 * running edge to the inboard shoe. The jaw stays clear of the swept band. */
export function wheelHardware(rim: number, face: number, deep: boolean): BrakeAssembly {
  const key = `${rim}:${face}:${deep}`;
  const known = assemblies.get(key);
  if (known) return known;
  const front = face - (deep ? .112 : .081), outer = .82 * rim;
  const disc = turned([
    [outer, front-.020, 0x524a44],
    [outer, front-.013, 0x29282a], [outer-.003, front-.012, 0x100f10],
    [outer-.003, front-.008, 0x100f10], [outer, front-.007, 0x333133],
    [outer, front-.002, 0x473f37], [outer-.001, front, 0xa59b8e],
    [outer-.004, front, 0x554e48], [outer-.005, front-.0008, 0x8f8c85],
    [.082, front-.0008, 0x767572], [.079, front-.0013, 0x393635],
    [.071, front+.009, 0x3b3838],
    [.064, front+.009, 0x464440], [.052, face-(deep ? .055 : .014), 0x242326],
  ], 48);
  // No maps on the procedural brakes. Reuse U for the measured radius
  // so the swept band ends just inside the lip on every wheel size.
  const track = disc.getAttribute('uv');
  for (let i = 0; i < track.count; ++i) track.setX(i, outer);
  disc.name = 'Ventilated rotor and raised hat';

  // The inner barrel and pressed backing are rotationally symmetric.
  // Recess the backing beyond the inboard shoe, behind the visible rotor.
  const back = -face+.001;
  const fixed = [turned([
    [rim-.001, face-.004, 0x3c393b], [rim-.001, back, 0x17161a],
    [rim*.933, back+.006, 0x393536], [rim*.893, back+.002, 0x19181b],
    [rim*.69, back+.002, 0x111115],
  ], 32)];
  const angle = -1.05;
  function casting(start: number, end: number, colour: number, bevel: number, contour: [number,number][], cover = false) {
    const outline = contour.map(([a,r]) => new THREE.Vector2(rim*r*Math.cos(angle+a), rim*r*Math.sin(angle+a)));
    const shape = new THREE.ExtrudeGeometry(new THREE.Shape(outline), {
      depth: end-start, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1,
    });
    // Use the contour offset of each extruded vertex as its bevel
    // normal. Tangents turn continuously from the face into the wall
    // without putting a second ring on these millimetre-scale edges.
    const p = shape.getAttribute('position'), n = shape.getAttribute('normal');
    for (let i = 0; i < p.count; ++i) {
      const z = p.getZ(i);
      if (z < -.0001 || z > end-start+.0001) {
        n.setXYZ(i,0,0,z < 0 ? -1 : 1);
        continue;
      }
      const x = p.getX(i), y = p.getY(i);
      let nearest = Infinity;
      for (const corner of outline) {
        const dx = x-corner.x, dy = y-corner.y, d = dx*dx+dy*dy;
        if (d < nearest) {
          nearest = d;
          n.setXYZ(i,dx,dy,0);
        }
      }
    }
    shape.normalizeNormals();
    shape.applyMatrix4(toAxle);
    shape.translate(front+start, 0, 0);
    if (cover) {
      // A tangent frame on the raised boss. The Z axis runs to the
      // viewer's left. Both wheels rotate the assembly, never mirror it.
      // Centre (3,0) is outside the rest of the assembly's UV range.
      const uv = shape.getAttribute('uv');
      const c = Math.cos(angle), s = Math.sin(angle);
      for (let i = 0; i < p.count; ++i) {
        const y = p.getY(i), z = p.getZ(i);
        uv.setXY(i, 3 + s*y - c*z, c*y + s*z - .754 * rim);
      }
    }
    fixed.push(finish(mergeVertices(shape), [colour]));
    shape.dispose();
  }
  casting(-.036,-.023, 0x532326, .0015, [
    [-.35,.68], [-.28,.89], [0,.91], [.28,.89], [.35,.68], [0,.63],
  ]);
  casting(-.028,.009, 0x952126, .0018, [
    [-.33,.85], [-.28,.927], [0,.945], [.28,.927], [.33,.85], [0,.85],
  ]);
  casting(.003,.021, 0xb32329, .002, [
    [-.38,.72], [-.34,.855], [-.255,.904], [0,.914], [.255,.904], [.34,.855], [.38,.72],
    [.32,.616], [.19,.585], [.095,.62], [-.095,.62], [-.19,.585], [-.32,.616],
  ]);
  // Raised centre casting and the dark split under the pad retaining spring.
  casting(.021,.025, 0xcc3030, .0013, [
    [-.194,.701], [-.185,.838], [0,.858], [.185,.838], [.194,.701], [.125,.655], [-.125,.655],
  ], true);
  casting(.021,.022, 0x351f22, .0006, [
    [-.147,.87], [-.145,.90], [0,.91], [.145,.90], [.147,.87], [0,.88],
  ]);
  for (const sign of [-1,1]) {
    const a = angle + sign*.287, y = rim*.745*Math.cos(a), z = rim*.745*Math.sin(a);
    const seat = new THREE.CircleGeometry(.007,12).rotateY(Math.PI/2).translate(front+.0212,y,z);
    const pin = new THREE.CylinderGeometry(.0046,.005,.0035,6).rotateZ(-Math.PI/2).translate(front+.0228,y,z);
    fixed.push(finish(seat,[0x381e21]), finish(pin,[0xb6afa5]));
  }
  const caliper = mergeGeometries(fixed)!;
  for (const piece of fixed) piece.dispose();
  caliper.name = 'Cast caliper and inboard shield';
  for (const geometry of [disc,caliper]) {
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }
  const set = { disc, caliper };
  assemblies.set(key, set);
  return set;
}
