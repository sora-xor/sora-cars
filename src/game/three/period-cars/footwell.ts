import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { handwheelColumn } from './handwheel';
import { BODY_SPECS } from './bodies';
import { Buckets, box, circle, cover, grid, sweep, type V3 } from './shapes';
import { sideWindowTop, tube, type BodyTemplate } from './shell';

const linings = new WeakMap<BodyTemplate, THREE.BufferGeometry>();

// The short throw lever inclines back towards the driver's palm. Let
// the folds of the vinyl gaiter bunch up on that side of the tunnel.
function manualControls(parts: Buckets, y: number, z: number) {
  const x = -.016;
  box(parts, 'trim', [x-.076,y-.005,z-.089], [x+.076,y+.007,z+.089]);
  box(parts, 'shade', [x-.071,y+.006,z-.084], [x+.071,y+.009,z+.084]);
  const folds = [[.068,.008],[.061,.021],[.048,.026],[.054,.033],
    [.041,.04],[.028,.043],[.038,.05],[.024,.061],[.013,.071],[.009,.072]];
  grid(parts, folds.map(([r,h]) => Array.from({length:17}, (_, i): V3 => {
    const a = i * Math.PI / 8;
    const lift = Math.sin(3*a + 120*h) * .003 + .004*Math.cos(a);
    const t = Math.sin(Math.PI * (h-.008)/.064);
    return [x+r*Math.sin(a),y+h+lift*t,z+1.17*r*Math.cos(a)-.185*h];
  })), i => i === 2 || i === 5 ? 'dark' : i === 8 ? 'metal' : 'trim');
  sweep(parts,'metal',circle(.009,8),tube([[x,y+.065,z-.012],[x,y+.17,z-.031]]));
  parts.geometry('rubber', new THREE.SphereGeometry(1,12,7)
    .scale(.029,.038,.03).translate(x,y+.178,z-.033));
  // The parking brake is down, with its release button just below the knob.
  box(parts, 'trim', [.025,y-.002,z-.269], [.077,y+.044,z-.204]);
  const grip = (key: string, radius: number, from: number, to: number) =>
    sweep(parts,key,circle(radius,8),tube([from,to].map(t => [.051,y+.071+.18*t,z+t])));
  grip('dark', .012, -.232, -.127);
  grip('rubber', .018, -.141, -.031);
  grip('metal', .009, -.035, -.021);
}

/** Keep the small hardware in the existing double-sided cabin batch. The
 * parked shell and the shared damage meshes keep their original attributes. */
export function cabinLining(template: BodyTemplate, material: THREE.MeshStandardMaterial) {
  material.color.set(0xffffff);
  material.vertexColors = true;
  const cached = linings.get(template);
  if (cached) return cached;

  const { frame } = template, { hub } = handwheelColumn(frame);
  const floor = frame.sill + .12, bottom = frame.cowl - .038;
  const middle = (frame.cowl + frame.cabinTail) / 2;
  const side = frame.cabin(middle)!.baseHalf - .035;
  const top = frame.belt(middle) - .02;
  const parts = new Buckets();
  // Fold the toe board up into the dash. Close the ends behind the door
  // cards, including the cut-out for the front arch on short bonnets.
  const end = hub.z + .216;
  box(parts, 'shade', [-side, floor - .03, end], [side, hub.y - .075, bottom]);
  for (const sign of [-1, 1]) {
    const x = sign * (side - .025);
    box(parts, 'dark', [x - .033, floor - .025, hub.z + .136], [x + .033, top - .042, bottom + .01]);
    // The outside pillars are single-sided. Follow each windscreen edge
    // with a rolled inside return between the two rubber seals.
    const pillar = BODY_SPECS[template.id].cabin.pillar;
    grid(parts, Array.from({ length: 19 }, (_, i): V3[] => {
      const z = THREE.MathUtils.lerp(frame.roofFront, frame.cowl, i / 18);
      const section = frame.cabin(z)!;
      const { topHalf, top: y } = section;
      const [sealX, sealY] = sideWindowTop(section);
      // The door weatherstrip folds into a narrow shadow before the
      // rounded vinyl roll. The inner lip finishes against the screen.
      const pt = (inset: number, drop: number): V3 => [sign*(topHalf-inset),y-drop,z];
      return [[sign*sealX,sealY,z], [sign*(sealX-.007),sealY-.004,z],
        pt(.003,.044),pt(.005,.049),pt(.008,.051),pt(.011,.05),
        pt(.012,.047),pt(.014,.05),pt(.018,.051),pt(.023,.049),
        pt(pillar-.012,.037),pt(pillar-.006,.03),pt(pillar-.004,.025),
        pt(pillar-.005,.021),pt(pillar-.001,.019),pt(pillar,.016),pt(pillar,0)];
    }), (_, k) => k < 5 || k === 14 ? 'rubber' : k === 5 || k === 12 || k === 13 || k === 15 ? 'shade' : 'trim', sign === 1);
    const u = sign * (side - .01);
    // Padded door cap, pull handle and its recessed finger pocket.
    grid(parts, [-.48, .08, .159].map((dz): V3[] => {
      const z = hub.z + dz;
      return [[u,top,z], [u-sign*.007,top-.001,z], [u-sign*.012,top-.004,z],
        [u-sign*.014,top-.009,z], [u-sign*.015,top-.032,z], [u-sign*.014,top-.036,z],
        [u-sign*.012,top-.038,z], [u-sign*.014,top-.04,z], [u-sign*.014,top-.043,z],
        [u-sign*.011,top-.049,z], [u,top-.051,z]];
    }), (_, k) => k === 5 || k === 9 ? 'shade' : k === 6 ? 'bead' : k > 6 ? 'rubber' : 'trim', sign === 1);
    box(parts, 'shade', [u - .012, top - .148, hub.z - .26], [u + .012, top - .082, hub.z - .07]);
    const pull = u - sign * .027;
    box(parts, 'trim', [pull - .034, top - .177, hub.z - .37], [pull + .034, top - .145, hub.z - .018]);
    box(parts, 'metal', [u - .014, top - .115, hub.z - .189], [u + .014, top - .102, hub.z - .083]);
  }
  // Heel pad and tunnel under the console.
  box(parts, 'mat', [hub.x - .211, floor, hub.z - .22], [hub.x + .214, floor + .006, end]);
  box(parts, 'dark', [-.103, floor, hub.z - .395], [.103, floor + .102, end]);
  box(parts, 'shade', [-.112, floor + .09, hub.z + .11], [.112, hub.y - .103, end]);
  manualControls(parts, floor + .102, hub.z - .112);

  // Clutch and brake pads lie on the same arc, with the narrower throttle
  // set deeper and lower. Each pad is a rolled metal plate with rubber ribs.
  const pedals = new Buckets();
  for (const dx of [.112, .008, -.092]) {
    const throttle = dx < 0, w = throttle ? .041 : .068, h = throttle ? .102 : .063;
    const x = hub.x + dx, y = throttle ? -.016 : 0, z = throttle ? .028 : 0;
    box(pedals, 'dark', [x - .008,y,z + .008], [x + .008,.177,z + .021]);
    cover(pedals,'metal',[x,y,z],w,h,.012,.008,.003,1);
    const n = throttle ? 4 : 2;
    for (let i = -n; i <= n; ++i) {
      const v = y + i * .010;
      box(pedals,'rubber',[x - w*.39,v - .003,z - .003],[x + w*.39,v + .003,z + .001]);
    }
  }
  for (const [key, part] of pedals.build()) {
    part.rotateX(.28).translate(0, floor + .148, hub.z + .113);
    parts.geometry(key, part);
  }

  const colours: Record<string, number> = {
    shade: 0x101016, mat: 0x19171c, dark: 0x202027, trim: 0x333038, metal: 0x58575a, rubber: 0x202023, bead: 0x736f69,
  };
  const pieces = parts.build();
  pieces.set('lining', template.pieces.find(p => p.material === 'interior')!.geometry.clone());
  for (const [key, geometry] of pieces) {
    const positions = geometry.getAttribute('position');
    const colour = new THREE.Color(colours[key] ?? 0x1d1c22);
    const rgb = new THREE.BufferAttribute(new Float32Array(positions.count * 3), 3);
    for (let i = 0; i < positions.count; ++i) {
      // The dash shades the carpet, while the glass lights the door tops.
      const light = key === 'metal' ? .81 : .35 + .65 * THREE.MathUtils.smoothstep(positions.getY(i), floor, top);
      rgb.setXYZ(i, colour.r * light, colour.g * light, colour.b * light);
    }
    geometry.setAttribute('color', rgb);
  }
  const geometry = mergeGeometries([...pieces.values()]);
  for (const part of pieces.values()) part.dispose();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  linings.set(template, geometry);
  return geometry;
}
