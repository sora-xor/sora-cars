import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CABIN_ALPHA, lightCabin } from '../real/car-cabin';
import { enamelLight, lensLighting } from '../real/car-enamel';
import type { ProceduralBody } from './bodies';
import { DASH_TRIM } from './trim';
import { handwheelColumn } from './handwheel';
import { Buckets, box, cap, circle, cover, grid, roundedRect, type V3 } from './shapes';
import type { BodyFrame } from './shell';

// Coordinates are in metres from the steering boss, +X to the driver's left.
// Two deep instruments under one brow, flanked by smaller fuel and water gauges.
const clocks = [
  { key: 'rev', x: .063, radius: .054, atlas: [200, 200, 196] },
  { key: 'speed', x: -.063, radius: .054, atlas: [600, 200, 196] },
  { key: 'fuel', x: .155, radius: .026, atlas: [912, 108, 103] },
  { key: 'temp', x: -.155, radius: .026, atlas: [912, 324, 103] },
];
const swing = 4 * Math.PI / 3;
const geometries = new WeakMap<BodyFrame, THREE.BufferGeometry>();
let print: THREE.Texture | undefined;

// Print once for the fleet. Red, green and blue are coverage of separate
// lamps under the smoked glass. The needles move independently of the map.
function printClocks() {
  const sheet = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1024, 512)
    : typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!sheet) return new THREE.Texture();
  sheet.width = 1024; sheet.height = 512;
  const ctx = sheet.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  function label(text: string, x: number, y: number, size: number, ink = '#0f0') {
    ctx.fillStyle = ink; ctx.font = `600 ${size}px Arial, sans-serif`;
    ctx.fillText(text, x, y);
  }
  for (const { key, atlas: [x, y, r] } of clocks) {
    const small = r < 150, rpm = key === 'rev';
    const steps = small ? 8 : rpm ? 45 : 60;
    const angle = small ? 2.5 : swing;
    for (let j = 0; j <= steps; j++) {
      const a = angle * (j / steps - .5), sn = Math.sin(a), cs = -Math.cos(a);
      const major = j % (small ? 4 : 5) === 0;
      const red = rpm ? j >= 36 : key === 'temp' ? j >= 7 : key === 'fuel' && j <= 1;
      const ink = red ? '#f00' : '#0f0';
      ctx.strokeStyle = ink; ctx.lineWidth = major ? 5.8 : 3;
      ctx.beginPath();
      ctx.moveTo(x + sn * r * .94, y + cs * r * .94);
      ctx.lineTo(x + sn * r * (major ? .79 : .865), y + cs * r * (major ? .79 : .865));
      ctx.stroke();
      if (major && !small) label(String(j * (rpm ? .2 : 4)), x + sn * r * .662, y + cs * r * .662, rpm ? 34 : 25, ink);
    }
    if (small) {
      label(key === 'fuel' ? 'E' : 'C', x - 61, y + 5, 25);
      label(key === 'fuel' ? 'F' : 'H', x + 61, y + 5, 25);
      label(key === 'fuel' ? 'FUEL' : 'TEMP', x, y + 48, 22);
    } else {
      label(rpm ? '×1000 r/min' : 'km/h', x, y + 82, 21);
      if (rpm) {
        label('S O R A', x, y - 63, 22);
        ctx.beginPath(); ctx.arc(x, y, r * .96, .3 * swing - Math.PI / 2, swing / 2 - Math.PI / 2);
        ctx.strokeStyle = '#f00'; ctx.lineWidth = 9; ctx.stroke();
      } else {
        ctx.fillStyle = '#003';
        ctx.fillRect(x - 64, y + 106, 128, 32);
        label('0 1 9 8 6', x, y + 123, 24, '#00f');
      }
    }
  }
  // The two slider legends occupy the unused strip below the auxiliary
  // dials. The separate acetate print stays behind the moving tabs.
  for (let i = 0; i < 19; i++) {
    ctx.fillStyle = i < 8 ? '#00f' : i > 10 ? '#e00' : '#0a0';
    ctx.fillRect(827 + i * 5, 440, 4, 4 + Math.abs(i - 9) * .44);
  }
  label('C', 818, 444, 11, '#00f');
  label('H', 929, 444, 11, '#f00');
  for (let i = 0; i < 4; i++) label(String(i), 951 + i*20, 444, 11);
  label('FM   80.0', 142, 457, 52, '#00f');
  label('STEREO', 339, 441, 23, '#00f');
  label('MHz', 339, 473, 21, '#00a');
  for (let i = 0; i < 6; i++) label(String(i+1),816+i*36,472,26);
  for (let row = 0; row < 2; row++) for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i < 10 ? '#00a' : i < 12 - row ? '#b00' : '#300';
    ctx.fillRect(443 + i * 23, 428 + row * 35, 17, 22);
  }
  const map = new THREE.CanvasTexture(sheet);
  map.name = 'SORA instrument printing';
  map.anisotropy = 4;
  return map;
}

function makePanel(frame: BodyFrame, vinyl: number) {
  const parts = new Buckets();
  const { hub } = handwheelColumn(frame);
  const end = frame.cowl - hub.z - .003;
  const half = frame.cabin(hub.z + .14)!.topHalf - .01;
  const top = Math.min(.103, frame.cabin(frame.cowl)!.base - hub.y + .053);
  const x = hub.x;
  // The dash pad slopes into the base of the windscreen. Its brow sits
  // clear of the rotating rim even at the top of the wheel's rake.
  const sections: V3[][] = [.132, .136, .152, .184, end].map((z, index) => {
    const cabin = frame.cabin(hub.z + z)!;
    const y = Math.min(top + [-.022, -.009, 0, .001, 0][index], cabin.top - hub.y - .007);
    const edge = index === 4 ? cabin.topHalf - .007 : half;
    return [-edge,x-.196,x+.196,edge].map((u): V3 => [u,y,z]);
  });
  grid(parts, sections, (i,k) => k === 1 && i < 2 ? null : 'pad', true);
  box(parts, 'dash', [-half, -.163, .164], [half, Math.min(top - .024, sections[4][0][1]), end]);
  box(parts, 'pad', [-half, -.057, .132], [x-.196, top - .022, .165]);
  box(parts, 'pad', [x+.196, -.057, .132], [half, top - .022, .165]);
  box(parts, 'pad', [x-.196, -.057, .132], [x+.196,-.011,.165]);
  // The windscreen seal and side returns close the gap between the
  // top of the crash pad and its mounting points under the A-pillars.
  // Meet the underside of the curved 12 mm screen seal. A straight
  // strip at the height of the two corners lets light through at centre.
  const lip = sections[4][0][1], sealZ = frame.cowl - .012;
  const span = frame.cabin(sealZ)!.topHalf - .023;
  grid(parts,Array.from({ length: 19 },(_,i): V3[] => {
    const u = span * (i/9-1);
    const y = frame.top(sealZ,u) - hub.y - .008;
    return [[u,lip-.032,end-.045],[u,y-.01,end-.027],[u,y,end-.009]];
  }),() => 'rubber');
  for (const side of [-1,1]) {
    const edge = sections.map(row => row[side === 1 ? 3 : 0]);
    const lower = edge.map(([u,,z]): V3 => [u,-.057,z]);
    grid(parts,[edge,lower],() => 'dash',side < 0);
  }
  const hood = (w: number, h: number, z: number) => {
    // Bias the opening 1 mm above the dial axes so a high seating
    // position still sees the upper graduations under the shroud.
    const points = roundedRect(w, h, .026).map(([u,v]): V3 => [x + u, .057 + v, z]);
    return [...points, points[0]];
  };
  // The padded brow turns in on itself over a separate black shroud.
  // Drop the join below the roll so the light can catch both lips.
  grid(parts, [hood(.385,.129,.146),hood(.385,.129,.105),hood(.389,.133,.103),
    hood(.391,.135,.106),hood(.394,.138,.101),hood(.398,.142,.099),
    hood(.404,.148,.101),hood(.407,.151,.109),hood(.406,.149,.14),hood(.386,.09,.181)],
    i => i < 2 ? 'liner' : i === 2 ? 'shade' : 'pad');
  cap(parts, 'shade', hood(.387,.13,.145).slice(1), [0,0,-1]);
  for (const { key, x: offset, radius: r } of clocks) {
    const points = circle(1, r > .04 ? 48 : 24);
    const cx = x + offset, cy = .056;
    const ring = (dr: number, z: number): V3[] => [...points, points[0]].map(([u,v]) => [cx + u*(r + dr), cy + v*(r + dr), z]);
    // The retaining lip sits 9 mm above the print. Auxiliary dials have
    // shallower sockets so the rim doesn't hide their upper scale marks.
    const depth = r > .04 ? .134 : .138;
    grid(parts, [ring(-.0004,.144), ring(.001,depth), ring(.004,depth-.0015), ring(.0065,.146)],
      i => i === 1 ? 'bezel' : 'liner');
    const face = ring(0,.143);
    const n: V3 = [0,0,-1];
    for (let j = 0; j < points.length; j++) {
      const [a,b] = points[j], [c,d] = points[(j+1)%points.length];
      parts.triangle(key, [cx,cy,.143], face[j+1], face[j], n,n,n, [0,0], [-c,d], [-a,b]);
    }
  }
  // The hub hides the centre of the column. The stalks and the knurled
  // ends of the light and wiper controls remain visible through the rim.
  cover(parts, 'rubber', [x,-.042,.091], .116,.101,.083,.034,.011);
  for (const side of [-1,1]) {
    const stalk = (a: number, b: number, r: number, key: string, open = false) => {
      const cylinder = new THREE.CylinderGeometry(r,r,b-a,8,1,open).rotateZ(-Math.PI/2);
      cylinder.translate(x + side*(a+b)*.5, -.018, .108);
      parts.geometry(key, cylinder);
    };
    stalk(.045,.122,.007,'rubber',true);
    stalk(.115,.174,.013,'dash');
    stalk(.151,.153,.0135,'nickel',true);
    stalk(.16,.177,.014,'pad');
  }
  // The vent vanes curve into the recess. Only the rolled lip is
  // polished. The deepest part of each opening stays in shade.
  const ventY = top - .054;
  function vent(centre: number, width: number) {
    const lip = (inset: number, z: number) => {
      const rim = roundedRect(width-2*inset,.051-2*inset,.007-inset,1)
        .map(([u,v]): V3 => [centre+u,ventY+v,z]);
      return [...rim,rim[0]];
    };
    // Clear the console face at .125 on the two central outlets.
    const inner = lip(.005,.1245);
    grid(parts,[inner,lip(.004,.115),lip(.002,.113),lip(.0006,.114),lip(0,.12),lip(0,.134)],
      i => i === 0 ? 'shade' : i === 1 ? 'edge' : 'rubber');
    cap(parts,'liner',inner.slice(1),[0,0,-1]);
    const half = width/2-.004;
    // The air guides sit behind the horizontal blades. Their narrow
    // leading edges break the slots into individual dark cavities.
    for (let i = 1; i <= 4; i++) {
      const u = centre + half * (.4*i-1);
      const rib = (dx: number, z: number): V3[] => [[u+dx,ventY-.02,z],[u+dx,ventY+.02,z]];
      grid(parts,[rib(-.0009,.1245),rib(0,.1233),rib(.0009,.1245)],() => 'rubber');
    }
    for (let i = -2; i <= 2; i++) {
      const h = ventY + i*.008;
      const strip = (dy: number, z: number): V3[] => [[centre-half,h+dy,z],[centre+half,h+dy,z]];
      // Leave a view between adjacent vanes at the seated eye's angle.
      // UV.y runs from the dark recess over the nose to the underside.
      grid(parts,[strip(.001,.124),strip(.001,.117),strip(.00055,.1155),strip(-.0008,.116),strip(-.001,.124)],
        () => 'vane');
    }
    cover(parts,'dash',[centre,ventY,.109],.024,.008,.011,.002,.001,1);
    box(parts,'nickel',[centre-.009,ventY-.0007,.108],[centre+.009,ventY+.0007,.11]);
  }
  cover(parts,'rubber',[0,top-.12,.125],.248,.196,.044,.012,.004,2);
  for (const side of [-1,1]) {
    const width = side < 0 ? Math.min(.077,half+x-.214) : .077;
    vent(side*(half-width/2-.006),width);
    vent(side*.066,.099);
  }
  cover(parts,'red',[0,ventY,.111],.025,.039,.018,.005,.003,2);
  const warning = (r: number, z: number): V3[] => [[-r,ventY-.005,z],[r,ventY-.005,z],[0,ventY-.005+r*1.72,z]];
  cap(parts,'ivory',warning(.008,.1108),[0,0,-1]);
  cap(parts,'red',warning(.005,.1106).map(([u,v,z]): V3 => [u,v+.0017,z]),[0,0,-1]);

  // Bowden-cable heater and blower sliders. The legends sit just above
  // the slots, with rolled thumb pieces and separate white index lines.
  const heater = top - .092;
  cover(parts,'dash',[0,heater,.118],.231,.022,.012,.004,.002,1);
  const legend = new THREE.PlaneGeometry(.218,.012).rotateY(Math.PI).translate(0,heater+.004,.1177);
  const printUV = legend.attributes.uv;
  for (let i = 0; i < printUV.count; i++) printUV.setXY(i,(805 + 218*printUV.getX(i))/1024,(62 + 12*printUV.getY(i))/512);
  parts.geometry('climate',legend);
  for (const [lo,hi,u] of [[-.104,-.03,-.065],[.001,.104,.068]]) {
    box(parts,'shade',[lo,heater-.007,.117],[hi,heater-.003,.119]);
    cover(parts,'edge',[u,heater-.005,.109],.014,.007,.01,.002,.0015,1);
    box(parts,'ivory',[u-.001,heater-.007,.1088],[u+.001,heater-.003,.1092]);
  }

  const radio = top - .157;
  cover(parts,'dash',[0,radio,.116],.236,.102,.052,.008,.004,1);
  cover(parts,'shade',[0,radio+.012,.113],.133,.032,.005,.004,.002,1);
  for (const side of [-1,1]) {
    const u = side*.092, h = radio+.011;
    const knob = (r: number, z: number) => {
      const rim = circle(r,16).map(([a,b]): V3 => [u+a,h+b,z]);
      return [...rim,rim[0]];
    };
    const front = knob(.012,.089);
    grid(parts,[front,knob(.015,.09),knob(.016,.093),knob(.016,.111),knob(.019,.114),knob(.02,.118)],
      i => i === 0 || i === 3 ? 'nickel' : i === 2 ? 'grip' : 'rubber');
    cap(parts,'pad',front.slice(1),[0,0,-1]);
    box(parts,'ivory',[u-.001,h+.006,.0888],[u+.001,h+.011,.0894]);
  }
  parts.geometry('radio',new THREE.PlaneGeometry(.128,.025).rotateY(Math.PI).translate(0,radio+.0125,.1127));
  for (let j = 0; j < 6; j++) {
    const u = (2.5 - j)*.031;
    cover(parts,'rubber',[u,radio-.023,.105],.029,.019,.014,.003,.0015,1);
    const preset = new THREE.PlaneGeometry(.011,.011).rotateY(Math.PI).translate(u,radio-.023,.1048);
    const uv = preset.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i,(800 + 36*j + 32*uv.getX(i))/1024,(24 + 32*uv.getY(i))/512);
    parts.geometry('preset',preset);
  }
  // The inlaid reveal between the padded upper rail and the lower
  // fascia stops at the raised bezel of each air outlet.
  for (const [a,b] of [[-half+.084, x-.204], [x+.204,-.125], [.125,half-.084]]) {
    if (b-a < .006) continue;
    const h = top - .037;
    grid(parts,[h+.0016,h,h-.0015,h-.0024].map((y,i): V3[] => {
      const z = [.1319,.1307,.1307,.132][i];
      return [[a,y,z],[b,y,z]];
    }), i => i === 0 ? 'edge' : 'shade');
  }
  cover(parts,'dash',[.342,top-.142,.129], .427,.137,.044,.017,.005,1);
  cover(parts,'rubber',[.342,top-.112,.12], .091,.029,.013,.006,.003,1);

  // One material and one draw. Each pair of instruments has its own
  // normalised face coordinates, independent of the width of the car.
  const colours: Record<string, number> = { pad:vinyl, dash:0x292a2e, nickel:0x85888a, rubber:0x19191d,
    bezel:0x838487, vane:0x34353a, liner:0x141415,
    shade:0x09090d, red:0xa42223, ivory:0xfff6d9, preset:0x19191d, climate:0x292a2e, edge:0x42424a, grip:0x34343b };
  const surfaces: Record<string, number> = { nickel:-1, grip:-2, ivory:-3, vane:-4, bezel:-5, liner:-6,
    radio:5, preset:6, climate:7 };
  const pieces = Array.from(parts.build(), ([key, geometry]) => {
    const count = geometry.attributes.position.count;
    const id = surfaces[key] ?? clocks.findIndex(clock => clock.key === key) + 1;
    const pigment = new THREE.Color(colours[key] ?? 0x101214);
    const colour = new Float32Array(count*3);
    for (let i = 0; i < count; i++) pigment.toArray(colour, i*3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colour,3));
    geometry.setAttribute('_dial', new THREE.BufferAttribute(new Float32Array(count).fill(id),1));
    if (key === 'grip') {
      const p = geometry.attributes.position;
      for (let i = 0; i < count; i++) geometry.attributes.uv.setXY(i,Math.abs(p.getX(i))-.092,p.getY(i)-radio-.011);
    }
    if (key === 'radio') {
      const p = geometry.attributes.position;
      for (let i = 0; i < count; i++) geometry.attributes.uv.setXY(i,-p.getX(i)/.064,(p.getY(i)-radio)/.0125-1);
    }
    return geometry;
  });
  const result = mergeGeometries(pieces);
  for (const part of pieces) part.dispose();
  result.translate(0,hub.y,hub.z);
  result.computeBoundingBox(); result.computeBoundingSphere();
  return result;
}

// A small air gap between the printing and the indicator casts a shadow
// and moves the pointer over its scale as the driver leans across the dash.
const gaugeLight = /* glsl */ `
  uniform vec2 dashExposure, dashAngles;
  uniform vec3 dashLamp;
  uniform sampler2D dashPrint;
  varying vec3 vDial;
  varying vec3 vDash;
  // A shallow embossing in the pad. The same four samples give both
  // height and a continuous slope for the moving highlight.
  vec3 dashGrain(vec2 p) {
    vec2 cell = floor(p), t = fract(p);
    vec4 x = fract((cell.x + vec4(0.,1.,0.,1.)) * .1031);
    vec4 y = fract((cell.y + vec4(0.,0.,1.,1.)) * .11369);
    vec4 h = fract((x+y) * (33.33 + x*y) * (1. + x)) - .5;
    vec2 f = t*t*(3. - 2.*t);
    vec2 rows = mix(h.xz,h.yw,f.x);
    vec2 slope = vec2(mix(h.y-h.x,h.w-h.z,f.y),rows.y-rows.x);
    return vec3(mix(rows.x,rows.y,f.y),6.*t*(1.-t)*slope);
  }
  vec3 panelLight(vec3 view, out float lens) {
    lens = 0.;
    vec2 q = vDial.xy;
    if (vDial.z > 5.5) {
      vec3 silk = texture2D(dashPrint,q).rgb;
      return .46 * (dashLamp*silk.g + vec3(1.,.055,.015)*silk.r + vec3(.075,.53,1.)*silk.b);
    }
    bool radio = vDial.z > 4.5;
    bool smallDial = vDial.z > 2.5;
    vec2 at;
    if (radio) at = vec2(400.,457.) + q*vec2(395.,-50.);
    else if (smallDial) at = vec2(912.,vDial.z > 3.5 ? 324. : 108.) + q*vec2(103.,-103.);
    else at = vec2(vDial.z > 1.5 ? 600. : 200.,200.) + q*vec2(196.,-196.);
    vec3 ink = texture2D(dashPrint,vec2(at.x/1024.,1.-at.y/512.)).rgb;
    vec3 paint = ink.r*vec3(1.,.043,.013) + ink.g*dashLamp + ink.b*vec3(.09,.74,.68);
    if (radio) {
      float edge = smoothstep(.72,1.,max(abs(q.x),abs(q.y)));
      float stripe = q.y - .31*q.x + 2.*(.45-view.y);
      lens = (.09 + .28*smoothstep(-.78,.34,stripe) + .22*exp2(-12.*abs(stripe+.44))) * (1.-edge);
      return paint * (1.-.65*edge);
    }
    float a = smallDial ? (vDial.z > 3.5 ? -.135 : .49) : (vDial.z > 1.5 ? dashAngles.y : dashAngles.x);
    float w = max(.003,max(fwidth(q.x),fwidth(q.y)));
    // Trace back from the printed card towards the eye to meet the
    // raised pointer. Its soft shadow stays on the card as the eye moves.
    vec2 p = q + vec2(-view.x,view.y) * ((smallDial ? .077 : .056) / max(.36,-view.z));
    vec2 axis = vec2(sin(a),cos(a));
    float along = dot(p,axis), across = dot(p,vec2(axis.y,-axis.x));
    float halfWidth = (smallDial ? .046 : .029) - .019 * along;
    float edge = max(abs(across)-halfWidth,max(along-.895,-.19-along));
    float cap = length(p)-.094;
    float needle = (1.-smoothstep(-w*.55,w*.55,edge)) * min(1.,1.9*halfWidth/w);
    vec2 shadow = q + vec2(.018,.039);
    float shaft = length(shadow - axis*clamp(dot(shadow,axis),-.18,.88)) - halfWidth;
    float shade = smoothstep(-.025,.05+w,min(length(shadow)-.106,shaft));
    float r = length(q);
    float cove = 1.-.72*smoothstep(.82,.995,r+.027*q.y);
    vec3 back = (paint*(.76+.29*smoothstep(.53,.95,r)) + vec3(.006,.007,.009))
              * cove * (.26+.74*shade);
    vec3 pointer = vec3(1.56,.087,.012)*(needle+.2*exp(-39.*max(edge,.0)));
    pointer += vec3(.24,.18,.058)*needle*(1.-smoothstep(.0,.014+w,abs(across+.008)));
    // Reflections move over the slightly convex cover and sink into
    // the shadow of the black retaining ring at its perimeter.
    vec2 glass = q + 3.2*vec2(view.x,.34-view.y);
    float arc = glass.y + .17*glass.x + .24*glass.x*glass.x;
    float streak = exp2(-34.*abs(arc-.59)) + .28*exp2(-8.*abs(arc-.73));
    lens = (.075 + .73*smoothstep(.35,1.,arc) + .48*streak) * (1.-smoothstep(.86,1.,r));
    float shine = exp2(-1200.*(cap+.018)*(cap+.018))*smoothstep(-.07,.07,p.y);
    vec3 pivot = vec3(.014 + .054*shine);
    return mix(pivot,back+pointer,smoothstep(-w,w,cap));
  }
`;

// Match the sound engine's six ratios. Use its steady-load curve here
// since replays and distant rivals only supply road speed to the renderer.
const shifts = [490, 900, 1410, 1980, 2550], ratios = [12.1,7,4.7,3.5,2.75,2.27];
export function instrumentPanel(frame: BodyFrame, matrix: THREE.Matrix4, body: ProceduralBody) {
  let geometry = geometries.get(frame);
  const trim = DASH_TRIM[body];
  if (!geometry) geometries.set(frame, geometry = makePanel(frame,trim.pad));
  const material = new THREE.MeshStandardMaterial({ name: 'Instrument panel', vertexColors: true });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'SORA instrument panel';
  const angles = new THREE.Vector2();
  function setSpeed(metersPerSecond: number) {
    const speed = Number.isFinite(metersPerSecond) ? Math.abs(metersPerSecond) : 0;
    const velocity = speed / .03;
    let gear = 0;
    while (gear < shifts.length && velocity > shifts[gear]) gear++;
    const rpm = Math.min(8100,950 + velocity*ratios[gear]);
    angles.set((rpm/9000-.5)*swing,(Math.min(1,speed*3.6/240)-.5)*swing);
  }
  setSpeed(0);
  const finish = {
    key: 'period-instrument-panel-v3',
    compile(shader: THREE.WebGLProgramParametersWithUniforms) {
      lightCabin(shader, matrix, lensLighting);
      shader.uniforms.dashExposure = enamelLight;
      shader.uniforms.dashAngles = { value: angles };
      shader.uniforms.dashHub = { value: handwheelColumn(frame).hub };
      shader.uniforms.dashLamp = { value: new THREE.Color(trim.light) };
      shader.uniforms.dashPrint = { value: print ??= printClocks() };
      shader.vertexShader = 'attribute float _dial; uniform vec3 dashHub; varying vec3 vDial, vDash;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvDial = vec3(uv,_dial); vDash = position - dashHub;');
      shader.fragmentShader = gaugeLight + shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', /* glsl */ `
          float pixel = max(length(dFdx(vDash)),length(dFdy(vDash)));
          float pebble = .0;
          vec3 emboss = vec3(0.);
          const vec2 rake = vec2(.26,.92);
          if (pixel < .0024 && abs(vDial.z) < .5) {
            vec3 grain = dashGrain((vDash.xy + rake*vDash.z) * vec2(472.,536.));
            grain *= 1.-smoothstep(.00042,.0024,pixel);
            pebble = grain.x;
            emboss = .108*vec3(grain.yz,dot(grain.yz,rake));
            diffuseColor.rgb *= 1. + .41*pebble;
          }
          // Fine longitudinal knurling. Use the shaft's actual polar
          // angle so its grooves meet at the back, even on the taper.
          if (abs(vDial.z+2.) < .5 && pixel < .0025) {
            float angle = atan(vDial.y,vDial.x);
            float ridge = cos(34.*angle)*(1.-smoothstep(.0008,.0025,pixel));
            diffuseColor.rgb *= 1. + .55*ridge;
            pebble = -.43 * ridge;
          }
          bool bezel = abs(vDial.z+5.) < .5;
          bool brightwork = bezel || abs(vDial.z+1.) < .5;
          // The narrow crown of the pressed ring polishes along its
          // circumference. The inside and outside edges stay oxidised.
          float polish = bezel ? 1.-smoothstep(.05,.48,abs(3.*vDial.y-1.59)) : 0.;
          float roughnessFactor = brightwork ? .39-.18*polish : (vDial.z > .5 && vDial.z < 5.5 ? .19 : .65+.30*pebble);`)
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = brightwork ? .73 : .0;')
        .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
          normal = normalize(normal - mat3(viewMatrix)*mat3(soraCabinFrame)*emboss);`)
        .replace('#include <opaque_fragment>', /* glsl */ `#include <opaque_fragment>
          bool face = vDial.z > .5 && vDial.z < 5.5;
          vec3 view = normalize(vViewPosition) * mat3(viewMatrix) * mat3(soraCabinFrame);
          float lens = 0.;
          vec3 dial = vDial.z > .5 ? panelLight(view,lens) : vec3(.0);
          if (abs(vDial.z+3.) < .5) dial += vec3(.18,.113,.077);
          float occlusion = .29 + .71*smoothstep(-.155,.062,vDash.y);
          float brow = smoothstep(.096,.141,vDash.z)*(1.-smoothstep(.17,.24,abs(vDash.x)));
          occlusion *= 1. - .51*brow*(1.-smoothstep(.106,.145,vDash.y));
          if (bezel) occlusion *= .52 + .69*polish;
          if (vDial.z < -5.5) occlusion *= .27 + .52*(1.-smoothstep(.104,.14,vDash.z));
          if (abs(vDial.z+4.) < .5) {
            float lip = smoothstep(.08,.38,vDial.y)*(1.-smoothstep(.57,.88,vDial.y));
            float sides = smoothstep(.0,.126,min(vDial.x,1.-vDial.x));
            occlusion *= (.16+.84*lip) * (.47+.53*sides);
          }
          if (dashExposure.x > .0) {
            vec3 local, facing;
            vec3 passing = cabinLight(vViewPosition,normal,local,facing);
            vec3 ambient = mix(vec3(.94,.97,1.),vec3(.39,.52,.76),dashExposure.y);
            vec3 reflected = max(vec3(.0),outgoingLight * dashExposure.x);
            vec3 dash = reflected / (1. + 1.16*reflected);
            // A glancing reflection rolls over the vinyl brow and the
            // top lip of each blade. Retain the shadow below it.
            float lift = max(.0,facing.y);
            float edge = 1. - clamp(dot(view,facing),.0,1.);
            float gloss = pow(edge,3.) * (.023 + .042*lift);
            dash += diffuseColor.rgb * (ambient*(.25+.29*lift) + .63*passing);
            dash += (ambient + .72*passing) * (gloss + .013*lift) * (1.+.32*pebble);
            dash += cabinShine * (.54 + .68*metalnessFactor) * (1.+.19*pebble);
            // The smoked covers pick up the light outside. The lettering
            // and needles are behind them and retain their own backlight.
            dash = (face ? .25 : occlusion)*dash + lens*(.067*ambient + .048*passing + .63*cabinShine);
            gl_FragColor = vec4((dash*cabinVisibility + .78*dial)/dashExposure.x,${CABIN_ALPHA});
          } else {
            gl_FragColor.rgb = (face ? .24 : occlusion)*gl_FragColor.rgb + vec3(.056,.074,.092)*lens + dial;
          }`);
    },
  };
  return { mesh, finish, setSpeed };
}
