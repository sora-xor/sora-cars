import * as THREE from 'three';
import { STANDS_GLSL } from './nature-stands';

/** Extract the convex folds of the actual elevation survey. Each has
 * forest at both ends and two measured slopes. At draw time only a fold
 * on the skyline carries an exposed treeline. The underlying map, its
 * foot elevations, and the detailed upper volcano all stay intact. */
export function surveyCrests(terrain: THREE.BufferGeometry): THREE.BufferGeometry | null {
  const p = terrain.getAttribute('position'), wood = terrain.getAttribute('landWood');
  const volcano = terrain.getAttribute('nantai'), index = terrain.index?.array;
  if (!index || !wood) return null;
  // Same inner skirt as the survey's vertex shader on the Daiya route.
  const y = new Float32Array(p.count);
  const allowed = new Uint8Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), height = p.getY(i);
    const skirt = volcano ? 1 - THREE.MathUtils.smoothstep(Math.hypot(x - 130, z + 820), 1230, 2970) : 0;
    y[i] = height - skirt * Math.max(0, height - 815) * .37;
    if (wood.getX(i) > .48 && height < 1900 && (!volcano || volcano.getX(i) < .2)
        && x * x + z * z < 10_000 ** 2) allowed[i] = 1;
  }
  const xyz: number[] = [], gradient: number[] = [], contour: number[] = [], triangles: number[] = [];
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone(), d = a.clone(), edge = a.clone();
  const n1 = a.clone(), n2 = a.clone();
  const read = (out: THREE.Vector3, i: number) => out.set(p.getX(i), y[i]!, p.getZ(i));
  const sides = new Map<number, number>();
  function fold(i: number, j: number, k: number) {
    if (!allowed[i] || !allowed[j]) return;
    const key = Math.min(i,j) * p.count + Math.max(i,j);
    const other = sides.get(key);
    if (other === undefined) { sides.set(key, k); return; }
    sides.delete(key);
    read(a,i); read(b,j);
    edge.subVectors(b,a);
    // The surface has upward winding. The opposite vertex must lie
    // below the first face for a crest, above for a gully.
    read(c,k).sub(a); read(d,other).sub(a);
    n1.crossVectors(edge,c).normalize();
    if (n1.dot(d) >= -5) return;
    n2.crossVectors(d,edge).normalize();
    const span = Math.hypot(edge.x,edge.z);
    if (n1.y < .35 || n2.y < .35 || span < 25 || n1.dot(n2) > .9985) return;
    const start = xyz.length / 3;
    for (const v of [a,b]) for (const h of [0,26]) {
      xyz.push(v.x,v.y,v.z);
      gradient.push(n1.x/n1.y,n1.z/n1.y,n2.x/n2.y,n2.z/n2.y);
      // Signed metres along the fold, zero at its midpoint. This lets
      // the stand thin towards the edge of an opening on either side.
      contour.push(h, (v === a ? 0 : span) + key % 971, key % 8, (v === a ? -.5 : .5) * span);
    }
    triangles.push(start,start+1,start+2,start+1,start+3,start+2);
  }
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]!, b = index[i+1]!, c = index[i+2]!;
    fold(a,b,c); fold(b,c,a); fold(c,a,b);
  }
  if (!xyz.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('gradient', new THREE.Float32BufferAttribute(gradient,4));
  geometry.setAttribute('contour', new THREE.Float32BufferAttribute(contour,4));
  geometry.setIndex(triangles);
  return geometry;
}

/** One narrow band over the visible rims, using the land's compressed
 * clip depth. The little overlap at each root prevents pinholes above
 * steep slopes. The parent owns both GPU resources. */
export function addSurveyTreelines(terrain: THREE.BufferGeometry, parent: THREE.Mesh, source: THREE.ShaderMaterial) {
  const geometry = surveyCrests(terrain);
  if (!geometry) return;
  const u = source.uniforms;
  const material = new THREE.ShaderMaterial({
    name: 'Survey treelines', side: THREE.DoubleSide, fog: false, toneMapped: false,
    uniforms: {
      farShell: u.farShell!, farDepth: u.farDepth!, natureFarAutumn: u.natureFarAutumn!,
      forestFringe: u.forestFringe!, forestProfiles: u.forestProfiles!, forestField: u.forestField!, forestKey: u.forestKey!, forestAir: u.forestAir!,
      forestCloud: u.forestCloud!, forestRain: u.forestRain!,
    },
    vertexShader: /* glsl */ `
      uniform float farShell, farDepth;
      attribute vec4 gradient;
      attribute vec4 contour;
      varying vec2 endDistance;
      varying vec3 crown;
      varying vec3 world;
      void main() {
        vec3 view = cameraPosition - position;
        float distanceM = max(length(view),1.);
        // Each pair of plane equations evaluates to the same value at
        // either end of the shared edge. Opposite signs expose the rim.
        float front = view.y + dot(view.xz,gradient.xy);
        float back = view.y + dot(view.xz,gradient.zw);
        float grazing = min(max(front,back), -min(front,back));
        float visibility = smoothstep(-.009,.014,grazing / distanceM)
          * smoothstep(490., 1160.,distanceM) * (1. - smoothstep(5200.,8400.,distanceM));
        // Collapse an invisible end onto the ground. Moving it offscreen
        // would stretch a fold crossing the visibility limit to the sky.
        crown = contour.xyz;
        endDistance = vec2(abs(contour.w) + contour.w, abs(contour.w) - contour.w);
        world = position + vec3(0.,(contour.x - 2.) * visibility,0.);
        float depth = farShell + farDepth * distanceM / (distanceM + 4000.) - .12;
        vec4 band = projectionMatrix * vec4(0.,0.,-depth,1.);
        vec4 clip = projectionMatrix * viewMatrix * vec4(world,1.);
        clip.z = clip.w * band.z / band.w;
        gl_Position = clip;
      }`,
    fragmentShader: /* glsl */ `
      ${STANDS_GLSL}
      uniform float natureFarAutumn;
      varying vec2 endDistance;
      varying vec3 crown;
      varying vec3 world;
      void main() {
        vec4 site = forestSite(world);
        vec2 face = vec2(crown.y, world.y) + forestShift(site);
        vec3 tree = forestSample(face,dFdx(face),dFdy(face));
        float opening = min(endDistance.x,endDistance.y);
        float taper = .1 + .9 * smoothstep(0.,7. + 6. * site.a,opening);
        float below = forestCrest(crown.y,.66 * fwidth(crown.y),crown.z,site,crown.x/taper,tree) * taper;
        if (below < 0.) discard;
        float distanceM = length(world - cameraPosition);
        vec2 normal = normalize(cameraPosition.xz - world.xz);
        vec3 base = min(forestAir,vec3(.32)) * vec3(.10,.115,.14) + vec3(.004,.006,.009);
        float sun = smoothstep(-.35,.75,dot(normal,forestKey.xz));
        vec3 wood = forestLight(base,tree,dot(vec2(-normal.y,normal.x),forestKey.xz),sun,
          min(1., natureFarAutumn * 1.62),tree.b,distanceM,0.,site,world);
        float needles = 1. - smoothstep(.8, 5.5, below);
        vec3 reflected = vec3(.30,.23,.13) * sun * needles * (1. - .72 * forestCloud);
        gl_FragColor = vec4(wood * (.78 + .3 * smoothstep(4.,21.,crown.x) + reflected),1.);
      }`,
  });
  const belt = new THREE.Mesh(geometry, material);
  belt.name = material.name;
  belt.frustumCulled = false;
  parent.add(belt);
  function dispose() {
    source.removeEventListener('dispose', dispose);
    parent.remove(belt);
    belt.geometry.dispose();
    material.dispose();
  }
  source.addEventListener('dispose', dispose);
}
