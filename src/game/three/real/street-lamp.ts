import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STREET_LAMP } from '../world-gi';
import bowl from './rosen.json';

/**
 * A quadrant of the pressed-glass refractor. The Blender bake integrates
 * the tube onto the internal prism faces, in linear light. The lamp row
 * shares one geometry pair and one light material even on the route where
 * Kyoto swaps in its six panes. Their ordinary 0..1 UVs skip the effect.
 */
export function streetGlass(material: THREE.MeshStandardMaterial) {
  const pixels = Uint8Array.from(atob(bowl.red), c => c.charCodeAt(0));
  const glass = new THREE.DataTexture(pixels, bowl.width, bowl.height, THREE.RedFormat);
  glass.name = 'Pressed glass • internal prisms';
  glass.wrapS = THREE.MirroredRepeatWrapping;
  glass.magFilter = THREE.LinearFilter;
  glass.minFilter = THREE.LinearMipmapLinearFilter;
  glass.generateMipmaps = true;
  glass.needsUpdate = true;
  material.emissiveMap = glass;
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `
      vec2 bowlUv = vEmissiveMapUv - vec2(0., 2.);
      if (bowlUv.y >= -.5) {
        // Blend unresolved glass back into the calibrated distant lamp.
        // Mip filtering integrates the fine prisms before the bowl itself
        // falls below a few pixels. Leave the separate pool and halo alone.
        float detail = 1. - smoothstep(.12, .46, fwidth(bowlUv.y));
        float energy = texture2D(emissiveMap, bowlUv).r * (255. / ${bowl.unity}.);
        totalEmissiveRadiance *= mix(1., energy, detail);
        diffuseColor.rgb *= mix(1., .48 + .27 * energy, detail);
        roughnessFactor = mix(roughnessFactor, .21, detail);
      }
    `);
  };
}

/** A cast road luminaire on a swan-neck pole. The entire row shares these
 * two geometries. Different metal finishes ride in the housing vertex colours. */
export function streetLampGeometry(lantern = false) {
  const parts: THREE.BufferGeometry[] = [];
  function metal(part: THREE.BufferGeometry, finish: string) {
    const colour = new THREE.Color(finish), count = part.getAttribute('position').count;
    const colours = new THREE.Float32BufferAttribute(count * 3, 3);
    for (let i = 0; i < count; i++) colours.setXYZ(i, colour.r, colour.g, colour.b);
    part.setAttribute('color', colours);
    parts.push(part);
  }
  const turn = (segments: number, ...rings: [number, number][]) =>
    new THREE.LatheGeometry(rings.map(([radius, height]) => new THREE.Vector2(radius, height)), segments);
  const finish = (lens: THREE.BufferGeometry) => {
    const housing = mergeGeometries(parts)!;
    for (const part of parts) part.dispose();
    return { housing, lens };
  };
  if (lantern) {
    // Kyoto. An upright six-pane lantern on a cast bronze bracket. Keep
    // the glass centred on the axis used for light pools and reflections.
    const z = -STREET_LAMP.arm, h = STREET_LAMP.headHeight;
    const bronze = '#493934', brass = '#ce8d48', patina = '#363440';
    metal(turn(8, [.237, 0], [.237, .28], [.169, .36], [.14, 1.04], [.095, 1.16], [.078, h - .23]), patina);
    metal(turn(8, [.176, .96], [.176, 1.015], [.14, 1.06]), brass);
    metal(turn(8, [.11, h - .86], [.11, h - .75], [.08, h - .71]), brass);
    metal(turn(8, [.11, h - .51], [.125, h - .31], [.069, h - .18], [0, h - .06]), bronze);
    const brace = (y0: number, y1: number, end: number, thickness: number, colour: string) => {
      const span = Math.hypot(end, y1 - y0);
      metal(new THREE.BoxGeometry(thickness, thickness, span).rotateX(Math.atan2(y1 - y0, -end))
        .translate(0, h + (y0 + y1) / 2, end / 2), colour);
    };
    brace(-.467, -.467, z - .14, .125, bronze);
    brace(-.77, -.494, z * .73, .065, brass);
    // A turned seat, flared eaves and a brass finial.
    const hex = (...rings: [number, number][]) => turn(6, ...rings).translate(0, h, z);
    metal(hex([.04, -.65], [.15, -.52], [.13, -.46], [.33, -.366]), bronze);
    metal(hex([.31, -.374], [.34, -.346], [.34, -.303], [.25, -.29]), brass);
    metal(hex([.35, .3], [.49, .32], [.497, .364]), bronze);
    metal(hex([.497, .364], [.314, .394], [.09, .554], [0, .56]), patina);
    metal(hex([.088, .53], [.105, .61], [0, .74]), brass);
    // Tapered corner stiles separate the panes in silhouette, even from
    // the two oblique sides of the lantern seen along a curved avenue.
    for (let i = 0; i < 6; i++) {
      metal(new THREE.BoxGeometry(.055, .656, .061).rotateX(.093).translate(0, 0, .307)
        .rotateY(i * Math.PI / 3).translate(0, h, z), bronze);
    }
    return finish(new THREE.CylinderGeometry(.332, .272, .644, 6).translate(0, h, z));
  }
  // Cast foot and access hatch on the pavement side. A steel sleeve joins
  // the tapered shaft to its curved arm, with a second coupling at the head.
  metal(turn(8, [.19, 0], [.19, .28], [.144, .35], [.132, .86], [.086, .98], [.055, 6.28]), '#555b64');
  metal(new THREE.BoxGeometry(.126, .34, .032).translate(0, .605, -.134), '#31353c');
  metal(new THREE.BoxGeometry(.1, .302, .021).translate(0, .605, -.147), '#86867e');
  // Sleeves run over solid pipe. Spend their end caps and two segments
  // of the curved arm on the much larger silhouette of the drop glass.
  metal(new THREE.CylinderGeometry(.078, .084, .23, 6, 1, true).translate(0, 6.18, 0), '#868b8f');
  const v = (y: number, z: number) => new THREE.Vector3(0, y, z);
  const arm = new THREE.CatmullRomCurve3([v(6.2, 0), v(6.47, -.033), v(6.7, -.21), v(6.79, -.53), v(6.79, -.94)]);
  metal(new THREE.TubeGeometry(arm, 6, .058, 6), '#515762');
  metal(new THREE.CylinderGeometry(.084, .088, .35, 6, 1, true).rotateX(Math.PI / 2).translate(0, 6.79, -.862), '#7e858a');
  metal(new THREE.BoxGeometry(.145, .128, .26).translate(0, 6.748, -.948), '#383e49');

  // Spun elliptical shell, rolled silver edge and the dark gasket around
  // the drop glass. The optical centre stays on the existing reflection
  // and light-pool axis, at z = -1.28 m and roughly 6.6 m above the road.
  const oval = (...rings: [number, number][]) => {
    const shell = turn(24, ...rings);
    const pole = rings.findIndex(([radius]) => radius === 0);
    if (pole !== -1) {
      // Retain a UV for every azimuth at the pole but drop the collapsed
      // half of each quad there. All the pole normals share one tangent.
      const indices = shell.index!.array, faces: number[] = [];
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i]!, b = indices[i + 1]!, c = indices[i + 2]!;
        if (a % rings.length !== pole || b % rings.length !== pole) faces.push(a, b, c);
      }
      shell.setIndex(faces);
      const normals = shell.getAttribute('normal');
      for (let i = pole; i < normals.count; i += rings.length) normals.setXYZ(i, 0, pole === 0 ? -1 : 1, 0);
    }
    return shell.scale(1, 1, 1.89).translate(0, 0, -STREET_LAMP.arm);
  };
  metal(oval([.245, 6.68], [.204, 6.82], [0, 6.89]), '#737d86');
  metal(oval([.22, 6.638], [.245, 6.68]), '#a5a39a');
  metal(oval([.178, 6.635], [.22, 6.638]), '#252830');
  const lens = oval([0, 6.513], [.105, 6.532], [.164, 6.585], [.18, 6.637]);
  // Four mirrored quarters around the rim, once from base to lip. The
  // two-unit vertical offset reserves the unmodified Kyoto coordinates.
  const uv = lens.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 4 * uv.getX(i), 2 + uv.getY(i));
  return finish(lens);
}
