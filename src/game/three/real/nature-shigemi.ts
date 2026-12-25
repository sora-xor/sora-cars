import * as THREE from 'three';
import sections from './shigemi.json';
import type { TreeKind } from './nature-trees';

type V = THREE.Vector3;

/** Depth, left/right bias, base/tip bias and total spread, measured on
 * seven interlocking Wakaba sprays per species in Shigemi.blend. */
export function sprayShape(kind: TreeKind, turn: number, height: number) {
  const [depth, bias, bend, spread] = sections[kind];
  // Vary the tilt independently of the crease. Without this, looking
  // along the shared diagonal makes both sides disappear together.
  const phase = turn*3.1 + height*2.67;
  const roll = Math.cos(phase), skew = Math.sin(phase*1.47);
  return {
    fold: depth! * (.79 + .15*roll) * (skew<0 ? -1 : 1),
    tilt: bias! + .24 * spread! * skew,
    droop: .56 * bend! + .15 * roll,
  };
}

/** Twist the root and the end of each hanging cedar fan oppositely.
 * The growing axis stays fixed, even for a fork which is several metres
 * off the trunk. Both levels share the very same terminal points. */
export function turnCedar(xyz: number[], normal: number[], start: number) {
  const at = start*3;
  const root = new THREE.Vector3().fromArray(xyz,at).lerp(new THREE.Vector3().fromArray(xyz,at+9),.5);
  const end = new THREE.Vector3().fromArray(xyz,at+3).lerp(new THREE.Vector3().fromArray(xyz,at+6),.5);
  const cross = new THREE.Vector3(end.z-root.z,0,root.x-end.x).normalize();
  const phase = end.x*3.21 + end.z*1.27 + end.y*5.21;
  const twist = sections.sugi[0]! * (Math.sin(phase)<0 ? -1 : 1);
  const tilt = sections.sugi[1]! * Math.cos(phase);
  const n = new THREE.Vector3();
  for (let i=0; i<4; ++i) {
    const j=at+i*3;
    const tip=i===1 || i===2;
    const sign=i<2 ? -1 : 1;
    const cant = sign*(tilt+(tip ? -1.35 : 1)*twist);
    const d = cant * Math.abs(xyz[j+1]!-(tip ? end : root).y);
    xyz[j]! += cross.x*d;
    xyz[j+2]! += cross.z*d;
    n.fromArray(normal,j).addScaledVector(cross,.39*cant).normalize().toArray(normal,j);
  }
}

/** The margins of a pruned pine, sampled at 16 azimuths. A slightly
 * different phase on each tier avoids a vertical seam in the outline. */
export function pineSection(angle: number, height: number, jitter: number, out: V) {
  const n=sections.matsu.length;
  const slot=THREE.MathUtils.euclideanModulo(angle*n/(2*Math.PI)+.47*height,n);
  const i=Math.floor(slot), f=slot-i;
  const lo=sections.matsu[i]!, hi=sections.matsu[(i+1)%n]!;
  const r=THREE.MathUtils.lerp(lo[0]!,hi[0]!,f);
  const lower=THREE.MathUtils.lerp(lo[1]!,hi[1]!,f);
  const upper=THREE.MathUtils.lerp(lo[2]!,hi[2]!,f);
  return out.set(.707+1.08*(r-.89)+.16*(jitter-.5), lower, upper);
}

/** Mirrored needle fans open the dense inner patch. Use the same branch
 * alpha in the colour and shadow programs. The sample reuses the pine
 * brushes in the conifer atlas, so it needs no new texture unit. */
export function pineBrushes(colour: boolean) {
  return /* glsl */ `
    vec2 brushDx=dFdx(vMapUv), brushDy=dFdy(vMapUv);
    // A near edge-on mip can bridge the gutter to the neighbouring
    // atlas cell. Thin only the outer margin when it can be resolved.
    vec2 edge = .5 - abs(fract(vMapUv*4.) - .5);
    float border = 1. - smoothstep(4.,7.,natureLod);
    natureAlpha *= mix(1.,smoothstep(.009,.042,min(edge.x,edge.y)),border);
    if (vMapUv.y < .5) {
      // A few long needles meet the edge of the photograph. Let the
      // lightest tips reach furthest, with no rectangular cut line.
      vec2 local = fract(vMapUv * 4.);
      vec2 tip = 2.*local-1.;
      float ragged = 1. - smoothstep(.012,.14,sampledDiffuseColor.g);
      float brushEnd = smoothstep(.72,1.12,length(tip)+.18*(ragged-.5));
      natureAlpha *= 1. - brushEnd*border;
    }
    if (vMapUv.y < .25 && vMapUv.x > .5 && vMapUv.x < .75) {
      vec2 local = fract(vMapUv * 4.);
      vec2 brush = (local-.5)*vec2(.95,.93)+.5;
      vec4 needles = textureGrad(map,brush*.25,brushDx*.95,brushDy*.93);
      float fine = 1. - smoothstep(6.2,9.5,natureLod);
      float open = smoothstep(.14,.72,needles.a);
      natureAlpha *= mix(.88,open,.84+.16*fine);
      ${colour ? `
      diffuseColor.rgb *= 1.21;
      diffuseColor.rgb = mix(diffuseColor.rgb, needles.rgb*vColor.rgb*1.36, .53*open);` : ''}
    }`;
}

/** A long, thin footprint can still span many texels in a telephoto
 * view. Resolve the better-facing half of a folded spray instead of
 * drawing the edge as a stripe. The determinant is independent of
 * screen rotation and of the camera's focal length. */
export const grazingSprays = /* glsl */ `
    vec2 leafDx = dFdx(natureTexel), leafDy = dFdy(natureTexel);
    float leafArea = abs(leafDx.x*leafDy.y - leafDx.y*leafDy.x);
    float leafAspect = leafArea / max(1e-9, dot(leafDx,leafDx) + dot(leafDy,leafDy));
    float leafEdge = (1. - smoothstep(.044,.215,leafAspect))
      * (1. - smoothstep(5.4,7.6,natureLod));
    natureCut = mix(natureCut,1.01,leafEdge);
`;
