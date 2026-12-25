import * as THREE from 'three';
import loft from './driver-loft.generated.json';
import { fineLashes } from './driver-strands';

// One strip per lock, repeated on the GPU. Only the continuous frame
// along its spine lives in memory. Each repetition follows a different
// path across that frame, with a shared bend for small groups of hairs.
const copies = 36;
const steps = 28;
const reach = 1.55;
const curves = new WeakMap<THREE.BufferGeometry,THREE.InstancedBufferGeometry>();

// Heights from the linked Blender heads. The two ends of the raised
// path stay on the guide. Interpolate without adding a kink at a sample.
function liftAt(row: readonly number[], t: number) {
  const x = t * (row.length + 1), k = Math.min(row.length, Math.floor(x)), u = x - k;
  const a = row[k-2] ?? 0, b = row[k-1] ?? 0, c = row[k] ?? 0, d = row[k+1] ?? 0;
  const height = b + .5*u*(c-a + u*(2*a-5*b+4*c-d + u*(3*(b-c)+d-a)));
  return THREE.MathUtils.clamp(height, 0, 64);
}

function comb(source: THREE.BufferGeometry) {
  const cached = curves.get(source);
  if (cached) return cached;
  const p = source.getAttribute('position'), rails = source.getAttribute('soraLash');
  const colour = source.getAttribute('color');
  const centres: number[] = [], axes: number[] = [], spread: number[] = [], normals: number[] = [];
  const tints: number[] = [], uv: number[] = [], arch: number[] = [], travel: number[] = [], index: number[] = [];
  const path = new THREE.CatmullRomCurve3();
  const rows = [0,1,2].map(() => Array.from({length:steps+1},()=>new THREE.Vector3()));
  const tangent = new THREE.Vector3(), across = new THREE.Vector3(), normal = new THREE.Vector3();
  const ridge = new THREE.Vector3(), spanChange = new THREE.Vector3();
  // Keep the one-based light tiles and strand seeds even for a cut
  // that has not yet been fitted with a Blender lift profile.
  const profiles = loft[source.userData.actor] ?? [];
  const bends: number[] = [];
  const signed = (x: number) => Math.round(32767*THREE.MathUtils.clamp(x,-1,1));
  let lock = 0;
  for (let start=0;start<rails.count && rails.getW(start)>0;) {
    // Only the three-column section at the front of the source buffer
    // has stations. Never sweep the tie, the mouth or the eyelashes.
    let end=start+3;
    while (end<rails.count && rails.getZ(end)>0) end+=3;
    const knots = (end-start)/3;
    path.points.length = knots;
    for (let j=0;j<3;j++) {
      for (let k=0;k<knots;k++) {
        const point = path.points[k] ??= new THREE.Vector3();
        point.fromBufferAttribute(p,start+3*k+j);
      }
      for (let i=0;i<=steps;i++) path.getPoint(i/steps,rows[j]![i]);
    }
    const spine = rows[1]!;
    const dye = start+3*Math.floor(knots/2)+1;
    const profile = profiles[lock++];
    for (let i=0;i<=steps;i++) {
      const t = i/steps, centre = spine[i]!, left = rows[0]![i]!, right = rows[2]![i]!;
      const hi = Math.min(steps,i+1), lo = Math.max(0,i-1);
      tangent.subVectors(spine[hi]!,spine[lo]!);
      // A ribbon twists and narrows. The paths on its two edges have
      // different tangents from the centre, especially near the temple.
      spanChange.subVectors(rows[2]![hi]!,rows[0]![hi]!)
        .sub(rows[2]![lo]!).add(rows[0]![lo]!).multiplyScalar(.5/Math.max(.0001,tangent.length()));
      tangent.normalize();
      const height = profile ? liftAt(profile,t) : 0;
      across.subVectors(right,left).multiplyScalar(.5);
      normal.set((centre.x+.3528)*1.66,centre.y-1.088,centre.z+.22).normalize();
      // Signed camber preserves the rolled edges on a raised lock.
      const drop = ridge.addVectors(left,right).multiplyScalar(.5).sub(centre).dot(normal);
      const a = travel.length;
      for (const sign of [-1,1]) {
        centres.push(centre.x,centre.y,centre.z);
        normals.push(normal.x,normal.y,normal.z);
        tints.push(colour.getX(dye),colour.getY(dye),colour.getZ(dye));
        axes.push(tangent.x,tangent.y,tangent.z,3.625);
        spread.push(across.x,across.y,across.z,lock);
        bends.push(signed(spanChange.x/2),signed(spanChange.y/2),signed(spanChange.z/2),signed(height/64));
        arch.push(drop);
        uv.push(t,sign);
        travel.push(Math.round(255*t));
      }
      if (i) index.push(a-2,a-1,a,a,a-1,a+1);
    }
    start=end;
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.instanceCount = copies;
  geo.setIndex(index);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(centres,3));
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('soraLay',new THREE.Float32BufferAttribute(axes,4));
  geo.setAttribute('soraLash',new THREE.Float32BufferAttribute(spread,4));
  geo.setAttribute('soraBend',new THREE.Int16BufferAttribute(bends,4,true));
  geo.setAttribute('soraRadius',new THREE.Float32BufferAttribute(arch,1));
  geo.setAttribute('soraTravel',new THREE.Uint8BufferAttribute(travel,1,true));
  geo.boundingBox = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute).expandByScalar(.015);
  geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
  curves.set(source,geo);
  return geo;
}

/** A second cut inside the existing detailed LOD. Keep the eye-line
 * origin for the distance test, and the seat frame for the material.
 * Avoid building the comb for a rival who never gets this close. */
export function closeHair(near: THREE.Mesh, material: THREE.Material) {
  const lod = new THREE.LOD();
  lod.position.copy(near.position).negate();
  const mesh = new THREE.Mesh(near.geometry,material);
  mesh.name = 'Driver close hair';
  mesh.position.copy(near.position);
  mesh.visible = false;
  lod.add(mesh);
  const lashes = new THREE.Mesh(near.geometry,material);
  lashes.name = 'Driver fine lashes';
  lashes.position.copy(mesh.position);
  lashes.visible = false;
  lod.add(lashes);
  const eye = new THREE.Vector3(), lens = new THREE.Vector3();
  lod.update = camera => {
    // Match the shader fade in world metres, independent of zoom.
    // Three updates the LOD before queuing any of its children.
    eye.setFromMatrixPosition(lod.matrixWorld);
    lens.setFromMatrixPosition(camera.matrixWorld);
    mesh.visible = lens.distanceToSquared(eye)<reach*reach;
    if (mesh.visible) mesh.geometry = comb(near.geometry);
    // Resolve the secondary fan only on a named face close enough
    // to see it. The shader fades this row out before the LOD cut.
    lashes.visible = mesh.visible && lens.distanceToSquared(eye)<1.1*1.1;
    if (lashes.visible) lashes.geometry = fineLashes(near.geometry.userData.actor);
  };
  near.add(lod);
  return lod;
}

// These vertices reuse the fine shaft material, head pose and lock
// travel. The two sides of a shaft MUST get the same seed. Use the
// strip ID, never screen position, triangle number or the frame clock.
export const FOLLOW_LOCK = /* glsl */ `
  if (soraFibre.w == 3.625) {
    float t = uv.x;
    float id = float(gl_InstanceID);
    float key = soraLash.w+129.*soraActor;
    vec4 hash = fract((key*37.+id)*vec4(.1031,.11369,.13787,.09987));
    hash += dot(hash,hash.wzxy+31.32);
    hash = fract((hash.xwyz+hash.yzwx)*hash.zywx);
    float family = fract(.75487766*floor(id*.25)+.56984029*key);
    float phase = 6.283185*family;
    float arch = 4.*t*(1.-t);
    float offset = 2.*(id+hash.x)/${copies}. - 1.;
    offset += arch*(.19*sin(phase+4.8*t)+.21*(hash.y-.5));
    vec3 axis = soraLash.xyz;
    vec3 across = axis*inversesqrt(max(1.e-10,dot(axis,axis)));
    float tip = smoothstep(.57+.2*family,1.,t);
    // The tips keep a small absolute separation even as the guide
    // itself vanishes. Peel away in little families, then split again.
    float split = (.0046*(family-.5)+.0027*(hash.y-.5))*tip;
    float turn = phase+hash.x+4.2*t;
    float slip = .0023*arch*sin(turn) + .00064*sin(10.7*t+phase+4.8*hash.z)*arch;
    // Short offshoots share their parent's bend. The most exposed
    // shafts follow the raised Blender path and separate at its crest.
    float high = smoothstep(.69,.99,hash.w);
    float free = .0064*soraBend.w*(.12+.38*hash.z+.54*high);
    float lift = (.00024+.0011*hash.z*hash.z)*arch + .00038*tip
      + free - .001*(1.-smoothstep(.0,.16,t));
    slip += free*(.52*sin(6.2*t+phase)+.23*sin(12.3*t+5.1*hash.z));
    vec3 shift = axis*offset + across*(split+slip)
      + normal*(lift+soraRadius*offset*offset) + soraFibre.xyz*(.005*(hash.x-.5)*tip);
    // Hold the brow opening and the edge of Daichi's hachimaki.
    float brow = (1.-smoothstep(.052,.069,abs(position.x+.3528))) * smoothstep(-.154,-.13,position.z)
      * smoothstep(1.03,1.069,position.y) * (1.-smoothstep(1.101,1.114,position.y));
    shift.y = mix(shift.y,max(shift.y,min(0.,position.y-1.096)),brow);
    if (soraActor==3.) shift *= smoothstep(1.146,1.165,position.y);
    transformed += shift;
    transformed.y += seatStretch*shift.y;
    soraPart += shift;
    vec3 change = 2.*offset*soraBend.xyz;
    // A rail may fold at the very end. Keep its tangent pointing
    // forward as it turns edge-on to the camera.
    change -= soraFibre.xyz*min(0.,dot(change,soraFibre.xyz)+.62);
    soraFibre.xyz = normalize(soraFibre.xyz+change + across*(.082*arch*cos(turn)
      + .048*arch*cos(10.7*t+phase+4.8*hash.z)+.34*(family-.5)*tip
      + 23.*free*cos(6.2*t+phase)) + normal*(.13*(hash.z-.5)));
    float radius = mix(.000032,.000061,hash.x)*(1.-.69*smoothstep(.61,.99,t));
    float pixel = abs((modelViewMatrix*vec4(transformed,1.)).z)/(projectionMatrix[1][1]*soraHairHeight);
    float width = max(radius,min(.00046,max(2.45*pixel,radius+1.24*pixel)));
    strandEdge = uv.y*width;
    soraCoverage = sqrt(radius/width);
    float fade = 1.-smoothstep(.93,${reach},length((modelViewMatrix*vec4(-.3528,1.0858,-.122,1.)).xyz));
    fade *= smoothstep(.0,.11,t)*(1.-smoothstep(.76+.18*hash.y,.86+.14*hash.y,t));
    soraCurve = vec4(clamp(.5+.5*offset,.0,1.),hash.w,fade,soraLash.w);
  } else
`;
