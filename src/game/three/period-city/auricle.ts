import * as THREE from 'three';

const { smoothstep } = THREE.MathUtils;

/** Fit the two Nagisa ears once before the salon makes its copies.
 * The original radial sections run across the bowl, up over the rolled
 * helix and back into the head. U points towards the cheek, V upwards. */
export function fitAuricles(model: THREE.BufferGeometry, earId: number) {
  const p = model.getAttribute('position'), n = model.getAttribute('normal');
  const ink = model.getAttribute('color'), bank = model.getAttribute('_finish'), uv = model.getAttribute('_surface');
  const ears: number[] = [];
  for (let i = 0; i < p.count; i++) {
    if (bank.getX(i) !== earId) continue;
    ears.push(i);
    const u = (uv.getX(i) - .5) / .468, v = (.5 - uv.getY(i)) / .49;
    const r = Math.hypot(u, v), reach = uv.getZ(i) * 14.4;
    const lobe = smoothstep(-v, .34, .98);
    const rim = smoothstep(r, .68, .90) * (1 - smoothstep(u, .17, .76));
    const root = smoothstep(u, .46, .88) * (1 - smoothstep(v, .31, .73));
    const outward = smoothstep(reach, 0, 7);
    const side = Math.sign(p.getX(i)), x = Math.abs(p.getX(i)) * 1000;
    // Keep the deep concha clear of the unbroken cheek underneath it.
    // Fade this offset before the rim, leaving room for the helix.
    const shellLift = 3.14 * (1 - smoothstep(r, .215, .47 + .18 * smoothstep(u, .16, .39)))
      + 1.73 * smoothstep(v, -.10, .22) * (1 - smoothstep(r, .49, .8));
    // Seat the root inside the side plane of the face and soften the
    // angular break between the lower helix and the free lobe. The
    // thickest part of the lobe hangs below and behind the antitragus.
    const pad = Math.exp(-(((u + .23) / .37) ** 2 + ((v + .825) / .245) ** 2));
    // The temple of the glasses passes behind the upper roll. Ease
    // the lower turn of the helix inward before it reaches the lobe.
    const roll = smoothstep(v, .23, .68) * (1 - smoothstep(u, .17, .67));
    const turn = Math.exp(-(((v + .41) / .19) ** 2)) * smoothstep(-u, .4, .75);
    // Keep the strengthened antihelix below the lip of the rim and
    // ease the lower third of the shell out into the softer lobe.
    const lip = rim * outward * smoothstep(v,-.51,-.24);
    const width = 79.75 + .78 * (x - 82) - 3.67 * u - 1.65 * smoothstep(-u, .51, .94)
      - 6.81 * lobe - 2.17 * root + 1.62 * pad + shellLift + 1.92 * roll - .94 * turn + .84 * lip;
    p.setXYZ(i, side * width * .001,
      p.getY(i) + .001 * (2.67 * lobe + 1.18 * lobe * u * u + .76 * pad),
      p.getZ(i) + .001 * (1.21 + .31 * (reach - 7) + 1.13 * lobe - .93 * rim + 2.81 * u * lobe));

    // Broad occlusion at the attachment, a smaller deep pocket at
    // the canal and a narrow shadow immediately inside the helix.
    const canal = Math.exp(-(((u - .12) / .22) ** 2 + ((v + .13) / .23) ** 2));
    const bowl = Math.exp(-(((u + .075) / .35) ** 2 + (v / .34) ** 2));
    const fold = Math.exp(-(((r - .67) / .11) ** 2)) * smoothstep(-u, -.23, .39) * (1 - lobe);
    const shade = (1 - .28 * canal - .21 * bowl - .23 * fold) * (1 - .11 * root) * (.79 + .21 * outward);
    ink.setXYZ(i, ink.getX(i) * .977 * shade, ink.getY(i) * 1.14 * shade, ink.getZ(i) * 1.18 * shade);
    // The shader uses the third coordinate for light passing through
    // thin cartilage. The canal and attachment are backed by the skull.
    uv.setZ(i, outward * (1 - root) * (rim * (1 - lobe) + .35 * lobe));
  }

  // Recalculate only the deformed ears. The combed normals on the
  // five cuts in the same asset must keep their authored directions.
  const index = model.index!, triangles: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    if (bank.getX(a) === earId) triangles.push(a, index.getX(i + 1), index.getX(i + 2));
  }
  const shell = new THREE.BufferGeometry().setAttribute('position', p).setIndex(triangles);
  shell.computeVertexNormals();
  const smooth = shell.getAttribute('normal');
  for (const i of ears) n.setXYZ(i, smooth.getX(i), smooth.getY(i), smooth.getZ(i));
  shell.dispose();
}
