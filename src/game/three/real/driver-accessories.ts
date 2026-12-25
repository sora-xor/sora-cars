import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ACTORS } from '../driver-actors';

type Point = [number, number, number];
const library = new Map<number,THREE.BufferGeometry>();
const { cos, sin, PI } = Math;
let lenses: THREE.BufferGeometry | undefined;

// The asymmetry, pantoscopic tilt and wrap are shared by the gold
// rims and the front surface of each lens. Measurements are in mm.
function rimPoint(side: number, t: number, r=1): Point {
  return [side*(33.5+r*24.6*cos(t)),1084.1+r*(21.4*sin(t)-1.1*cos(2*t)+1.25*cos(t)),
    -94.5+r*(-4.9*cos(t)+1.55*sin(t))+3.1*(1-r*r)];
}

export function spectacleLenses() {
  if (lenses) return lenses;
  const position: number[] = [], coords: number[] = [], index: number[] = [];
  const steps=80, rings=6;
  for (const side of [-1,1]) {
    const centre=position.length/3;
    const point=(k:number,j:number) => k===0 ? centre : centre+1+steps*(k-1)+j%steps;
    for (let k=0;k<=rings;k++) {
      const r=k/rings;
      for (let j=0;j<(k ? steps:1);j++) {
        position.push(...rimPoint(side,j*2*PI/steps,r));
        // A separate UV range lets these share the fittings shader.
        coords.push(2+r,j/steps);
        if (k===0) continue;
        const a=point(k-1,j), b=point(k,j), c=point(k,j+1), d=point(k-1,j+1);
        if (side>0) {
          index.push(a,b,c);
          if (k>1) index.push(a,c,d);
        } else {
          index.push(a,c,b);
          if (k>1) index.push(a,d,c);
        }
      }
    }
  }
  lenses=new THREE.BufferGeometry();
  lenses.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  lenses.setAttribute('uv',new THREE.Float32BufferAttribute(coords,2));
  lenses.setIndex(index);
  lenses.scale(.001,.001,.001).translate(-.3528,0,0);
  lenses.computeVertexNormals();
  return lenses;
}

/** The coordinates below are millimetres about the seated centreline.
 * Fit the bridge in front of the nose and the temples above the ears.
 * Ring profiles are asymmetric at the hinge and a little flatter on top. */
export function driverAccessories(actor: number) {
  const { mei, daichi, yui, rei } = ACTORS;
  if (actor !== mei && actor !== daichi && actor !== yui && actor !== rei) return;
  if (library.has(actor)) return library.get(actor);
  const parts: THREE.BufferGeometry[] = [];
  function finish(g: THREE.BufferGeometry, colour: string) {
    const rgb = new THREE.Color(colour);
    const count = g.getAttribute('position').count;
    const ink = new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3);
    for (let i=0; i<count; i++) ink.setXYZ(i,rgb.r,rgb.g,rgb.b);
    g.setAttribute('color', ink);
    parts.push(g);
  }
  const metal = actor === mei ? '#d3dbe1' : '#bd9160';
  function bead([x,y,z]: Point, a: number, b=a, c=a, colour=metal) {
    finish(new THREE.SphereGeometry(1,10,7).scale(a,b,c).translate(x,y,z), colour);
  }
  function wire(line: Point[], radius: number, loop=false, colour=metal) {
    const path = new THREE.CatmullRomCurve3(line.map(p => new THREE.Vector3(...p)),loop);
    finish(new THREE.TubeGeometry(path, Math.max(6,2*line.length),radius,loop ? 8 : 6,loop), colour);
  }
  if (actor === daichi) {
    // A wrapped hachimaki. The two free tails begin inside the knot.
    // Small transverse corrugations and a rolled selvage catch the light.
    const cloth = '#ca1f24';
    for (let strip=0; strip<3; strip++) {
      const cols = strip ? 24 : 88, rows = 12;
      const g = new THREE.PlaneGeometry(1,1,cols,rows);
      const p = g.getAttribute('position');
      for (let j=0; j<=rows; j++) for (let i=0; i<=cols; i++) {
        const u = i/cols, v = j/rows, across = v-.5;
        const r = 1.15*cos(14*v+1.2*sin(12*u)) + .61*sin(24*v+23*u) + (j===0 || j===rows ? 1.6 : 0);
        const k = j*(cols+1)+i;
        if (!strip) {
          const t = 2*PI*(u-.5), front = cos(t);
          const y = 1124 + 4*sin(t-.3) + 2*sin(5*t) + across*(33+3*sin(6*t)) + 6*front;
          const depth = 111 + r - 8*across*Math.max(0,front);
          p.setXYZ(k,(86+r)*sin(t), y, -218 + depth*front);
        } else {
          const wide = strip===1 ? 1 : -1;
          const width = 23 + 4*sin(11*u);
          p.setXYZ(k, 25+u*(wide>0?105:65)+r+across*width*sin(5*u),
            1117-u*(wide>0?39:103)+10*sin(6*u)+across*width*cos(5*u),
            -325-62*u+wide*12*sin(4*u)+across*width*.53);
        }
      }
      g.computeVertexNormals();
      finish(g,cloth);
    }
    bead([25,1118,-324],17,17,14,'#a7111d');
  } else {
    for (const side of [-1,1]) {
      const s = (x: number,y: number,z: number):Point => [side*x,y,z];
      const ring = (fn:(t:number)=>Point) => Array.from({length:28},(_,i)=>fn(i*PI/14));
      if (actor === rei) {
        wire(Array.from({length:48},(_,i)=>rimPoint(side,i*PI/24)),.79,true);
        wire([s(56,1088,-99),s(64,1089,-102),s(72,1087,-132),s(78,1086,-197),s(79,1081,-219)],1.07);
        wire([s(78,1086,-192),s(79,1083,-217),s(78,1071,-237)],1.68,false,'#54352c');
        bead(s(61,1088,-101),2.7,1.65,1.6);
        wire([s(9,1083,-90),s(11,1081,-97),s(10,1078,-106)],.76);
        bead(s(10,1078,-107),1.7,4.6,2,'#b99576');
      }
      // Jewellery follows the lobe, not the moving ends of the haircut.
      bead(s(80,1039,-196),1.9,2.0,2);
      if (actor === mei) {
        wire([s(80,1039,-196),s(81,1033,-195),s(81,1028,-195)],.65);
        bead(s(81,1027,-195),1.9,3.1,2);
      } else {
        const r = actor === rei ? 5.5 : 8;
        wire(ring(t=>s(80+3*cos(t),1039-r+r*sin(t),-197+r*cos(t))),.94,true);
      }
    }
    if (actor === rei) wire([[-10,1087,-90],[-5,1091,-89],[0,1092,-88],[5,1091,-89],[10,1087,-90]],1.18);
  }
  const geometry = mergeGeometries(parts)!;
  geometry.scale(.001,.001,.001).translate(-.3528,0,0);
  for (const g of parts) g.dispose();
  library.set(actor, geometry);
  return geometry;
}

export const ACCESSORY = /* glsl */ `
  vec3 eye = normalize(vViewPosition) * mat3(viewMatrix) * mat3(soraCabinFrame);
  float halfLight = max(0.,dot(n,normalize(eye+vec3(-.78,.65,.42))));
  vec3 colour = diffuseColor.rgb;
  if (soraActor == ${ACTORS.daichi}.) {
    float fringe = min(soraComb.y,1.-soraComb.y);
    float hem = 1.-smoothstep(.021,.067,fringe);
    float aa = 1.-smoothstep(.003,.016,fwidth(soraComb.y));
    float cotton = aa*(.046*sin(540.*soraComb.y)+.033*cos(931.*soraComb.x));
    float tension = sin(soraComb.x*46.+2.3*soraComb.y);
    float fold = soraComb.y+.087*tension+.025*sin(116.*soraComb.x);
    float wrinkle = .07*sin(27.*fold)+.044*sin(45.*fold+3.*tension);
    colour *= (.91-.32*hem+cotton+wrinkle)*(incident+.074+dash);
    colour += (.022*rim+.035*pow(halfLight,14.))*incident;
  } else if (soraComb.x>1.5) {
    vec3 ray = reflect(-eye,n);
    vec2 windscreen = ray.xy/max(.25,ray.z);
    float y = windscreen.y+.09*windscreen.x+.16*windscreen.x*windscreen.x;
    float skylight = smoothstep(.095,.23,y)*(1.-smoothstep(.52,.69,y));
    float pane = (1.-smoothstep(.69,.91,abs(windscreen.x)))*smoothstep(.1,.46,ray.z);
    float pillar = smoothstep(.012,.042,abs(windscreen.x+.43-.21*y));
    float bevel = smoothstep(2.92,2.995,soraComb.x);
    float strip = exp(-32.*abs(y-.17));
    float sky = pane*pillar*(skylight+.3*strip);
    float grazing = pow(1.-abs(dot(eye,n)),4.);
    gl_FragColor.a = .029+.078*sky+.12*bevel+.16*grazing;
    colour = mix(vec3(.103,.083,.068),vec3(.54,.69,.86),sky)
      * (1.-.68*night) + .47*street + vec3(.29,.23,.17)*bevel;
  } else {
    vec3 reflected = reflect(-eye,n);
    float skyBand = smoothstep(.05,.22,reflected.y);
    colour *= (.27+1.62*skyBand)*incident + street + .083;
    colour += (.07*rim+2.9*pow(halfLight,76.))*(incident+street);
  }
  gl_FragColor.rgb = (colour + .15*bounce) / soraEnamel.x;
`;
