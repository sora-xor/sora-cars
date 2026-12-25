import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { SORA_INLAY_GLSL } from '../real/car-badge';
import { CABIN_ALPHA, lightCabin } from '../real/car-cabin';
import { enamelLight, lensLighting } from '../real/car-enamel';
import type { BodyFrame } from './shell';

// Match the driver's authored grip relative to the hip, including the
// setback used to seat the detailed driver in these five bodies.
const RAKE = .326, RADIUS = .155;
export function handwheelColumn(frame: BodyFrame) {
  return {
    hub: new THREE.Vector3(...frame.seat).add(new THREE.Vector3(-.00949, .39162, .46839)),
    axis: new THREE.Vector3(0, Math.sin(RAKE), -Math.cos(RAKE)),
  };
}

const LEATHER = 0, SPOKE = 1, STEEL = 2, RUBBER = 3, ENAMEL = 4, BOSS = 5;
const fitted = new WeakMap<BodyFrame, THREE.BufferGeometry>();
let casting: THREE.BufferGeometry | undefined;

// The palm rests against a broad oval. Both thumb shelves push the
// centre of that oval inwards, with scallops only on the finger side.
function gripPoint(a: number, b: number, point: THREE.Vector3) {
  const s = Math.sin(a), c = Math.cos(a), u = Math.cos(b), v = Math.sin(b);
  const thumb = Math.exp(-53 * (s - .23) ** 2);
  const heel = Math.exp(-41 * (s + .20) ** 2);
  const swell = .0067 * thumb + .0031 * heel;
  const rear = Math.min(v,0);
  const r = RADIUS + .0155 * u - .25 * swell * (1-u) ** 2;
  const front = (.0169 + .28 * swell) * v * (1 + .13 * u*u);
  return point.set(r*c, r*s, front - .00128 * Math.cos(30*a) * rear*rear);
}

// Build looking at the wheel from the seat, with +Z towards the driver.
// UVs stay in this frame even after the rake and steering are applied.
function buildWheel() {
  const parts: THREE.BufferGeometry[] = [];
  function add(g: THREE.BufferGeometry, kind: number, colours: number[]) {
    const count = g.getAttribute('position').count;
    const dyes = colours.map(hex => new THREE.Color(hex));
    const colour = new THREE.Uint16BufferAttribute(new Uint16Array(count * 3), 3, true);
    for (let i = 0; i < count; i++) {
      const dye = dyes[i % dyes.length]!;
      colour.setXYZ(i, dye.r, dye.g, dye.b);
    }
    g.setAttribute('color', colour);
    g.setAttribute('_grip', new THREE.Uint8BufferAttribute(new Uint8Array(count).fill(kind), 1));
    parts.push(g);
    return g;
  }
  // Each profile runs from the shaft towards the button, then inwards
  // across its face. The recesses are in shadow under the polished lips.
  function lathe(kind: number, steps: number, profile: [number, number, number][]) {
    const path = profile.map(([radius, height]) => new THREE.Vector2(radius, height));
    return add(new THREE.LatheGeometry(path, steps).rotateX(Math.PI / 2), kind, profile.map(p => p[2]));
  }

  // Padded grips above both side spokes, with shallow scallops behind
  // the leather. The cut line and stitching wrap the continuous UV strip.
  const rim = new THREE.TorusGeometry(RADIUS, .0155, 12, 96);
  const p = rim.getAttribute('position'), uv = rim.getAttribute('uv');
  const normals = rim.getAttribute('normal');
  const q = new THREE.Vector3(), da = new THREE.Vector3(), db = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const a = uv.getX(i) * Math.PI * 2, b = uv.getY(i) * Math.PI * 2;
    gripPoint(a,b,q);
    p.setXYZ(i,q.x,q.y,q.z);
    // Differentiate the padded profile through both UV seams. Averaging
    // triangle normals leaves a visible line across the top of each grip.
    gripPoint(a+.001,b,da).sub(gripPoint(a-.001,b,q));
    gripPoint(a,b+.001,db).sub(gripPoint(a,b-.001,q));
    q.crossVectors(da,db).normalize();
    normals.setXYZ(i,q.x,q.y,q.z);
  }
  add(rim, LEATHER, [0x29272a]);

  // Slightly dished alloy spokes. Cut right through so the instruments
  // show through each pair of chamfered holes as the rim turns.
  const outline = new THREE.Shape();
  outline.moveTo(.027,-.022);
  outline.quadraticCurveTo(.119,-.005, .15,-.026);
  outline.lineTo(.15,.026);
  outline.quadraticCurveTo(.119,.005, .027,.022);
  for (const x of [.071, .106]) {
    const hole = new THREE.Path();
    hole.absarc(x, 0, x < .1 ? .009 : .007, 0, Math.PI * 2, true);
    outline.holes.push(hole);
  }
  const blank = new THREE.ExtrudeGeometry(outline, {
    depth: .004, bevelSize: .001, bevelThickness: .001, bevelSegments: 1, curveSegments: 8,
  });
  const spoke = mergeVertices(blank);
  blank.dispose();
  const arm = spoke.getAttribute('position'), grain = spoke.getAttribute('uv'), cut = spoke.getAttribute('normal');
  for (let i = 0; i < arm.count; i++) {
    const x = arm.getX(i), y = arm.getY(i);
    grain.setXY(i,x,y);
    // A stamped web with a lengthwise dish and a shallow transverse
    // crown. Carry the same slopes through the bevels and hole walls.
    const t = (x - .09) / .06;
    const rise = .0026 * (t*t - 1) - 4 * y*y;
    arm.setZ(i,arm.getZ(i) + rise);
    q.fromBufferAttribute(cut,i);
    q.x -= .0052/.06 * t * q.z;
    q.y += 8 * y * q.z;
    q.normalize();
    cut.setXYZ(i,q.x,q.y,q.z);
  }
  spoke.rotateY(-.135).translate(0, 0, -.022);
  for (const angle of [-.105, Math.PI + .105, -Math.PI/2]) {
    add(spoke.clone().rotateZ(angle), SPOKE, [0x68676a]);
  }
  spoke.dispose();

  // Bellows and boss, six counterbored socket heads on a 70 mm circle,
  // raised rubber collar and a bright turned bezel around the enamel.
  lathe(RUBBER, 16, [
    [.031,-.135,0x252327], [.031,-.067,0x232125], [.036,-.061,0x332f30], [.034,-.057,0x161518],
    [.039,-.051,0x363334], [.036,-.047,0x151317], [.042,-.039,0x332f30], [.042,-.021,0x1c1a1c],
  ]);
  const boss = lathe(BOSS, 48, [
    [.041,-.024,0x252528], [.044,-.022,0x4b494a], [.044,-.011,0x363539],
    [.042,-.009,0x929294], [.041,-.009,0x38373b], [.025,-.009,0x232326],
  ]);
  const flange = boss.getAttribute('position'), plate = boss.getAttribute('uv');
  for (let i = 0; i < flange.count; i++) plate.setXY(i, flange.getX(i), flange.getY(i));
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (i + .5) / 3;
    const x = .035 * Math.cos(a), y = .035 * Math.sin(a);
    lathe(STEEL, 12, [
      [.0058,-.0095,0x0a090a], [.0054,-.0085,0x161518], [.0048,-.0083,0x1b191b],
      [.0048,-.007,0x817b70], [.004,-.0062,0xe1d9c7], [.0023,-.0062,0xa9a197],
    ]).translate(x, y, 0);
    lathe(STEEL, 6, [[.0026,-.0063,0x575456], [.0021,-.006,0x17151a], [.0021,-.0088,0x0a090a]]).translate(x,y,0);
  }
  lathe(RUBBER, 48, [
    [.029,-.011,0x131214], [.0285,-.004,0x383639], [.027,.001,0x29282b], [.025,.001,0x111013],
  ]);
  lathe(STEEL, 48, [
    [.0255,-.002,0x454342], [.0255,.002,0xa39c92], [.0245,.003,0xf0e3d0],
    [.023,.003,0xa29d9a], [.022,.001,0x4c494a],
  ]);
  const dome = .107;
  const face = new THREE.SphereGeometry(dome, 48, 4, 0, Math.PI * 2, 0, Math.asin(.023 / dome));
  face.rotateX(Math.PI / 2).translate(0, 0, .0021 - Math.sqrt(dome*dome - .023*.023));
  const cap = face.getAttribute('position'), art = face.getAttribute('uv');
  for (let i = 0; i < cap.count; i++) art.setXY(i, .5 + cap.getX(i) / .046, .5 - cap.getY(i) / .046);
  add(face, ENAMEL, [0xffffff]);

  const wheel = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  wheel.normalizeNormals();
  return wheel.rotateY(Math.PI).rotateX(RAKE);
}

// Interpolate the grain in the hide, wrapping at both joins of its UVs.
const grainField = /* glsl */ `
  float gripGrain(vec2 uv) {
    const vec2 pitch = vec2(640.,64.);
    vec2 p = uv*pitch, f = fract(p);
    vec4 cell = mod(floor(p).xyxy + vec4(0.,0.,1.,1.),pitch.xyxy);
    vec4 a = fract(cell.xzxz*.1031), b = fract(cell.yyww*.11369);
    vec4 h = (a + b)*(.23 + a*b)*45.19;
    vec4 dye = fract(h*(a + .4*b));
    f = f*f*(3.-2.*f);
    return mix(mix(dye.x,dye.y,f.x),mix(dye.z,dye.w,f.x),f.y) - .5;
  }
`;

// The drum, leather and horn share a draw and keep their own reflections.
// Filter the repeated features by projected size before they reach one pixel.
const surface = /* glsl */ `
  vec2 st = vGrip.xy;
  vec2 area = max(fwidth(st), vec2(.00001));
  int part = int(vGrip.z + .5);
  float gripOcclusion = 1.;
  float relief = 0.;
  if (part == ${LEATHER}) {
    // A hand-stitched butt seam on the inside of the rim. The UVs wrap
    // once around the wheel and once around its padded cross section.
    float u = st.x * 190.;
    float v = (st.y - .38) * 18.;
    float pixel = max(area.x * 190., area.y * 18.);
    float detail = 1. - smoothstep(.25,.95,pixel);
    float panel = abs(cos(6.2831853*st.x)) - .76;
    float worn = smoothstep(-.18,.17,panel);
    roughnessFactor = mix(.53,.394,worn);
    if (detail > .0) {
      float grain = gripGrain(st) * (1. - smoothstep(.09,.34,pixel));
      diffuseColor.rgb *= 1. + grain*.33;
      roughnessFactor += grain*.16;
      float seam = 1. - smoothstep(.0,.36,abs(v));
      float thread = abs(fract(u - .63*abs(v)) - .5);
      float aa = .48*pixel;
      float stitch = (1. - smoothstep(.086-aa,.086+aa,thread)) * (1. - smoothstep(.32,.53,abs(v)));
      float crimp = .5 + .5*cos(6.2831853*(u-.28));
      float fold = 1. - smoothstep(.0,.011,abs(panel));
      relief = .00017*grain + detail*(.00056*stitch - .00058*seam - .00061*fold);
      gripOcclusion = 1. - .78 * seam * (1. - .65*stitch) * detail;
      diffuseColor.rgb += vec3(.44,.048,.023) * stitch * (.66 + .34*crimp) * detail;
      // Recessed perforations only on the two grip panels.
      gripOcclusion *= 1. - .67*fold*detail;
      if (panel > .0 && abs(v) > .68) {
        vec2 holes = vec2(u + .5 * mod(floor(v),2.),v);
        float d = length(fract(holes) - .5);
        float punched = (1. - smoothstep(.145-aa,.145+aa,d)) * detail;
        gripOcclusion *= 1. - .89*punched;
        relief -= .00044*punched;
      }
    }
    float stripe = abs(st.x - .25);
    float band = 1. - smoothstep(.008 - area.x*.5,.008 + area.x*.5,stripe);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.49,.011,.016), band*min(1.,.016/area.x));
    relief += .00048 * band * detail;
    gripOcclusion *= 1. - .48 * detail * (1. - smoothstep(.0001,.0016,abs(stripe-.0088)));
  } else if (part == ${SPOKE}) {
    // The rim overhangs the outer ends. The hub and the two bore lips
    // cast narrow contact shadows on the brushed face.
    float r = length(st);
    float bore = min(length(st - vec2(.071,.0)) - .009, length(st - vec2(.106,.0)) - .007);
    gripOcclusion = .47 + .53 * smoothstep(.042,.061,r) * (1. - smoothstep(.119,.142,r));
    gripOcclusion *= .64 + .36*smoothstep(.0,.0025,bore);
    float score = sin(st.y*3890. + 1.3*cos(st.y*2810. + 33.*st.x)) * (1. - smoothstep(.00024,.00071,area.y));
    score += .58*cos(st.y*2070. + 28.*st.x) * (1. - smoothstep(.00048,.00144,area.y));
    metalnessFactor = .72;
    roughnessFactor = .335 + .058*score;
    diffuseColor.rgb *= 1. + .106*score;
    relief = .000025*score;
  } else if (part == ${BOSS}) {
    // Fold the bolt circle into a single socket for the washer shadows.
    float r = length(st);
    float a = mod(atan(st.y,st.x),1.04719755) - .52359878;
    float screw = length(vec2(r*cos(a) - .035,r*sin(a)));
    gripOcclusion = .12 + .88*smoothstep(.0039,.0081,screw)*smoothstep(.027,.032,r);
    metalnessFactor = .68;
    roughnessFactor = .31;
    relief = .00002*sin(r*3110.) * (1. - smoothstep(.00037,.001,max(area.x,area.y)));
  } else if (part == ${STEEL}) {
    metalnessFactor = .81;
    roughnessFactor = .235;
    // The socket walls and undercuts stay dark under a passing bulb.
    gripOcclusion = .22 + .78*smoothstep(.007,.12,diffuseColor.r);
  } else if (part == ${ENAMEL}) {
    float aa = max(.001,.5*max(area.x,area.y));
    float white = 1. - smoothstep(-aa,aa,soraMarkDistance(st));
    white = mix(white,.25,smoothstep(.067,.22,aa));
    diffuseColor.rgb = mix(vec3(.7,.006,.013),vec3(.99,.951,.86),white);
    roughnessFactor = .21;
    soraInlay(st,-vViewPosition,normal,diffuseColor.rgb,roughnessFactor);
    gripOcclusion = 1. - .39*smoothstep(.416,.5,length(st-.5));
  }
  // Relief is measured in metres. Differentiate it once after the
  // material branches so every thread and cut affects all light lobes.
  vec3 gripU = cross(dFdy(-vViewPosition),normal);
  vec3 gripV = cross(normal,dFdx(-vViewPosition));
  float projected = dot(gripU,dFdx(-vViewPosition));
  vec3 gradient = (gripU*dFdx(relief) + gripV*dFdy(relief))*sign(projected) / max(1.e-11,abs(projected));
  normal = normalize(normal - gradient * inversesqrt(1. + 4.*dot(gradient,gradient)));
`;

export function handwheel(frame: BodyFrame, matrix: THREE.Matrix4) {
  const column = handwheelColumn(frame);
  let geometry = fitted.get(frame);
  if (!geometry) {
    casting ??= buildWheel();
    const { x, y, z } = column.hub;
    geometry = casting.clone().translate(x,y,z);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    fitted.set(frame, geometry);
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .54, metalness: 0 });
  material.name = 'SteeringWheel';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'SteeringWheel';
  const finish = {
    key: 'period-handwheel-v2',
    compile(shader: THREE.WebGLProgramParametersWithUniforms) {
      lightCabin(shader, matrix, lensLighting);
      shader.uniforms.gripExposure = enamelLight;
      shader.vertexShader = 'attribute float _grip;\nvarying vec3 vGrip;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvGrip = vec3(uv,_grip);');
      shader.fragmentShader = 'uniform vec2 gripExposure;\nvarying vec3 vGrip;\n' + SORA_INLAY_GLSL + grainField + shader.fragmentShader
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + surface)
        .replace('#include <opaque_fragment>', /* glsl */ `
          outgoingLight *= gripOcclusion;
          #include <opaque_fragment>
          if (gripExposure.x > .0) {
            vec3 local, facing;
            vec3 passing = cabinLight(vViewPosition,normal,local,facing);
            vec3 sky = mix(vec3(.94,.97,1.),vec3(.39,.52,.76),gripExposure.y);
            vec3 fill = sky * (.18 + .34*max(.0,facing.y) + .14*abs(facing.x));
            vec3 reflection = max(vec3(.0),outgoingLight * gripExposure.x);
            float peak = max(reflection.r,max(reflection.g,reflection.b));
            vec3 finish = reflection / (1. + peak);
            float polish = (1. - roughnessFactor)*(1. - roughnessFactor);
            // The glass openings appear as soft, cool ribbons across the
            // shoulder of the rim and the turned edges of the hardware.
            // Keep a metal surface reflecting the seat comparatively dark.
            if (cabinOwner.w > .0 && distance(soraCabinFrame[3].xyz,cabinOwner.xyz) < .2) {
              vec3 eye = normalize(vViewPosition) * mat3(viewMatrix) * mat3(soraCabinFrame);
              vec3 ray = reflect(-eye,facing);
              float bounce;
              float open = paneTransmission(local,ray,bounce) * cabinOwner.w * cabinAperture(ray);
              float grazing = 1. - clamp(dot(eye,facing),.0,1.);
              float fresnel = grazing*grazing*grazing;
              float edge = (.062 + .21*fresnel + .33*metalnessFactor)*polish;
              finish *= 1. - .47*metalnessFactor*(1.-open);
              finish += sky * gripOcclusion * edge * open;
            }
            vec3 pigment = diffuseColor.rgb * (fill + .65*passing) * (1. - .61*metalnessFactor);
            vec3 gloss = cabinShine * (.14 + polish*(1.24 + 2.03*metalnessFactor));
            finish += gripOcclusion * (pigment + gloss);
            finish *= cabinVisibility;
            gl_FragColor = vec4(finish / gripExposure.x, ${CABIN_ALPHA});
          }`);
    },
  };
  return { mesh, column, finish };
}
