import * as THREE from 'three';
import { decorateWorldGi } from '../world-gi';

export const pavement = ['ajisai', 'satsuki', 'nanten', 'kago', 'yubin'] as const;
export type Pavement = typeof pavement[number];
export const streetside: ReadonlySet<string> = new Set(pavement);

/** The paint at the bottom of a glazed jar, a waxy leaf and an iron lid
 * respond differently to the same shop window. Keep all three in one draw. */
export function gardenFinish(night: { value: number }) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.name = 'Kasumi / kerbside';
  mat.onBeforeCompile = shader => {
    shader.uniforms.kasumiNight = night;
    const vary = 'varying vec3 vKasumi, vRelief, vCeramic;\n';
    shader.vertexShader = vary + 'attribute vec3 _finish, _surface;\n' + shader.vertexShader
      .replace('#include <color_vertex>', `
        #include <color_vertex>
        vKasumi = position;
        vRelief = _surface;
        vCeramic = abs(_finish);
        vColor.rgb = color.rgb;
        #ifdef USE_INSTANCING_COLOR
          if (_finish.y < 0.) vColor.rgb = max(max(color.r, color.g), color.b) * instanceColor;
          if (_surface.x > 3.5) vColor.rgb *= mix(vec3(1.), instanceColor, .23);
        #endif
      `);
    shader.fragmentShader = vary + `
      uniform float kasumiNight;
      float kasumiGrain(vec3 p) {
        p = fract(p * vec3(.1031, .11369, .13787));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }
    ` + shader.fragmentShader
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vCeramic.x;')
      .replace('#include <roughnessmap_fragment>', `
        float foliage = step(3.5, vRelief.x);
        float pore = kasumiGrain(floor(vKasumi * 460.)) - .5;
        pore *= 1. - smoothstep(.35, 1.5, length(fwidth(vKasumi))*460.);
        float heel = 1. - smoothstep(.0, .088, vKasumi.y);
        float roughnessFactor = clamp(vCeramic.y + .12*pore + heel*.13, .14, 1.);
        diffuseColor.rgb *= (1. + .12*pore) * (1. - heel*vec3(.12,.18,.22));
      `)
      .replace('#include <emissivemap_fragment>', `
        vec3 fill = mix(vec3(.064,.081,.095), vec3(.19,.16,.14), kasumiNight);
        // Preserve the original sky-facing side when shading a folded leaf from underneath.
        float thin = foliage * (gl_FrontFacing ? .35 : 1.) * (.55 + .45*vRelief.y);
        vec3 transmitted = thin * vec3(.22,.28,.14) * mix(1.,.46,kasumiNight);
        totalEmissiveRadiance = diffuseColor.rgb * (fill + transmitted + vCeramic.z);
      `);
  };
  decorateWorldGi(mat, { fill: 2.2, shops: 1, lamps: 1, floor: .04, key: 'kasumi' });
  return mat;
}

/** Below about 24 px a plant keeps its outline and bloom colour, a case
 * keeps its handles, and the postbox its cap. Shared over the whole course. */
export function distantFitting(key: Pavement) {
  const pos: number[] = [], normals: number[] = [], paint: number[] = [], relief: number[] = [], finish: number[] = [];
  function part(g: THREE.BufferGeometry, x: number, y: number, z: number, hex: string, dye = false) {
    g.translate(x, y, z);
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), c = new THREE.Color(hex);
    for (let i = 0; i < (g.index?.count ?? p.count); i++) {
      const v = g.index?.getX(i) ?? i;
      pos.push(p.getX(v), p.getY(v), p.getZ(v));
      normals.push(n.getX(v), n.getY(v), n.getZ(v));
      paint.push(c.r, c.g, c.b);
      relief.push(0, n.getY(v), p.getY(v));
      finish.push(.02, dye ? -.6 : .7, 0);
    }
    g.dispose();
  }
  if (key === 'yubin') {
    part(new THREE.CylinderGeometry(.27, .27, .12, 10), 0, .06, 0, '#585453');
    part(new THREE.CylinderGeometry(.2, .2, 1.07, 10), 0, .65, 0, '#bd301f');
    part(new THREE.CylinderGeometry(.09, .254, .135, 10), 0, 1.246, 0, '#d8432a');
    part(new THREE.BoxGeometry(.17, .043, .02), 0, 1.037, -.197, '#1d1210');
    part(new THREE.BoxGeometry(.13, .134, .02), 0, .705, -.197, '#e4dfc9');
  } else if (key === 'kago') {
    part(new THREE.BoxGeometry(.46, .284, .34), 0, .144, 0, '#e9e9e9', true);
    part(new THREE.BoxGeometry(.17, .05, .345), 0, .213, 0, '#40332b');
    part(new THREE.BoxGeometry(.2, .032, .345), 0, .11, 0, '#fff6da');
  } else {
    const tree = key === 'nanten';
    if (tree) part(new THREE.CylinderGeometry(.154, .118, .306, 9), 0, .153, 0, '#495750');
    else part(new THREE.BoxGeometry(.94, .32, .41), 0, .16, 0, '#86604b');
    const crown = tree ? .866 : key === 'ajisai' ? .739 : .662;
    for (let i = -2; i <= 2; i++) {
      const x = i * (tree ? .08 : .181), y = crown - .106*Math.abs(i), z = .047*(i%2);
      part(new THREE.IcosahedronGeometry(.21).scale(1, tree ? 1.36 : 1.19, .88), x, y, z, i%2 ? '#466535' : '#355330');
      part(new THREE.IcosahedronGeometry(tree ? .048 : .099), x, y+.144, z-.08,
        tree ? '#ae2721' : key === 'ajisai' ? '#858ed1' : '#cf5480');
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries({ position: pos, normal: normals, color: paint, _finish: finish, _surface: relief }))
    g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
  return g;
}

/** A small contact shadow survives under awnings where the sun shadow cannot
 * reach. The outer lobe accounts for how much sky a raised object occludes. */
export function contactPaint() {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x160f0b, transparent: true, depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -1, polygonOffsetUnits: -1, forceSinglePass: true,
  });
  mat.name = 'Kasumi / soft contact';
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec3 falloff; varying vec3 vContact;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vContact = falloff;');
    shader.fragmentShader = 'varying vec3 vContact;\n' + shader.fragmentShader
      .replace('#include <alphamap_fragment>', `
        vec2 p = abs(vContact.xy);
        float dist = mix(length(p), length(max(p - vec2(.44,.33),0.)) + .38, vContact.z);
        diffuseColor.a *= .49*(1.-smoothstep(.44,.69,dist)) + .31*(1.-smoothstep(.47,.99,dist));
      `);
  };
  return mat;
}

const soles: Readonly<Record<string, readonly [number, number, number]>> = {
  yubin: [.451, .451, 0], nanten: [.215, .215, 0], kago: [.365, .31, 1],
  satsuki: [.764, .39, 1], ajisai: [.764, .39, 1],
};

export function contacts(group: THREE.Group, mat: THREE.Material,
  groups: ReadonlyMap<string, readonly { matrix: THREE.Matrix4; stacked?: boolean }[]>) {
  const pos: number[] = [], falloff: number[] = [], triangles: number[] = [];
  const point = new THREE.Vector3();
  for (const [key, entries] of groups) {
    const sole = soles[key];
    if (!sole) continue;
    const [w, d, rectangular] = sole;
    for (const item of entries) {
      if (item.stacked) continue;
      const base = pos.length / 3;
      for (const z of [-1, 1]) for (const x of [-1, 1]) {
        point.set(x*w, .002, z*d).applyMatrix4(item.matrix);
        pos.push(point.x, point.y, point.z);
        falloff.push(x, z, rectangular);
      }
      triangles.push(base, base+2, base+1, base+1, base+2, base+3);
    }
  }
  if (!triangles.length) return 0;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('falloff', new THREE.Float32BufferAttribute(falloff, 3));
  g.setIndex(triangles);
  const shadow = new THREE.Mesh(g, mat);
  shadow.name = 'Kasumi / contact shadows';
  group.add(shadow);
  return triangles.length / 3;
}
