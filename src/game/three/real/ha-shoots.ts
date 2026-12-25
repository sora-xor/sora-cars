import * as THREE from 'three';
import type { TreeKind } from './nature-trees';

/** Twig sockets are recorded while growing the tree, before neighbouring
 * shoots have been combined into a single mesh. They stay in local metres. */
export const shoots = new WeakMap<THREE.BufferGeometry, { species: TreeKind; sites: Float32Array }>();
export const SITE = 7; // parent point, growing end, first vertex in the spray
export const haEye = { value: new THREE.Vector4(0, 0, 0, 0) };

// The outer range is found from the same sorted sites as the full
// blades. It can be smaller on a dense crown than on a lone branch.
export const haShell = { value: 0 };

export class ShootSites {
  private readonly points: number[] = [];
  private readonly bowed = new Set<number>();
  private readonly pads: {first:number; last:number; centre:THREE.Vector3; radius:number}[] = [];
  pad(first: number, last: number, centre: THREE.Vector3, radius: number) {
    this.pads.push({first,last,centre,radius});
  }
  constructor(private readonly species: TreeKind) {}
  add(heart: THREE.Vector3, end: THREE.Vector3, first: number, bow = false) {
    if (bow) this.bowed.add(first);
    this.points.push(heart.x, heart.y, heart.z, end.x, end.y, end.z, first);
  }
  attach(geometry: THREE.BufferGeometry) {
    if (!this.points.length) return;
    const sites = new Float32Array(this.points);
    const attrib = new THREE.Int16BufferAttribute(new Int16Array(4 * geometry.getAttribute('position').count), 4, true);
    // Conifers keep their interior needles, cherries keep a few flowers.
    // The centre is constant over a spray, including the cedar's bent edge.
    const share = this.species === 'sugi' ? .54 : this.species === 'pine' ? .77 : this.species === 'sakura' ? .88 : 1;
    for (let i = 0; i < sites.length; i += SITE) {
      const first = sites[i+6]!;
      const count = this.bowed.has(first) ? 6 : 4;
      for (let j = first; j < first + count; j++) {
        attrib.setXYZW(j, sites[i+3]! / 32, sites[i+4]! / 32, sites[i+5]! / 32, -share);
      }
    }
    // Recess each solid pine pad as a whole. Its rim brushes can then
    // open out around the individual needles, even in an edge-on view.
    for (const {first,last,centre,radius} of this.pads) {
      // Reserve the last tenth of the signed range for the pad radius.
      // Rim sprays are coded separately, at -.77.
      const extent = -.9 - .05*Math.min(2,radius);
      for (let j=first; j<last; j++) attrib.setXYZW(j,centre.x/32,centre.y/32,centre.z/32,extent);
    }
    // Sugi has extra crossed whorl cards behind the hanging tips.
    // Record their own centres for retraction, without assigning extra
    // shoots to the same branch. The spindle has shared edges, so only
    // the two-triangle, four-consecutive-vertex cards match here.
    if (this.species==='sugi' && geometry.index) {
      const index=geometry.index, p=geometry.getAttribute('position');
      const centre=new THREE.Vector3(), vertex=new THREE.Vector3();
      for(let i=0;i+5<index.count;i+=6) {
        const a=index.getX(i);
        if(attrib.getW(a)!==0 || index.getX(i+1)!==a+1 || index.getX(i+2)!==a+2
            || index.getX(i+3)!==a || index.getX(i+4)!==a+2 || index.getX(i+5)!==a+3) continue;
        centre.set(0,0,0);
        for(let k=a;k<a+4;k++)centre.add(vertex.fromBufferAttribute(p,k));
        centre.multiplyScalar(1/(4*32));
        for(let k=a;k<a+4;k++)attrib.setXYZW(k,centre.x,centre.y,centre.z,-.38);
      }
    }
    geometry.setAttribute('haSite', attrib);
    shoots.set(geometry, { species: this.species, sites });
  }
}

/** Use the main camera for both the shadow and colour passes. Unmarked
 * vertices (distant crowns, inner spindles and shrubs) are unchanged. */
export function closeSprays(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.haEye = haEye;
  shader.uniforms.haShell = haShell;
  shader.vertexShader = 'attribute vec4 haSite;\nuniform vec4 haEye;\nuniform float haShell;\n' + shader.vertexShader;
}

// Fold a whole spray after its per-vertex habit adjustment. Mixing before
// that adjustment would leave long thin slivers at the edge of a crown.
export const retractSpray = /* glsl */ `
    float haShare = 0.;
    bool haActive = haEye.w > .001;
    #ifdef NATURE_NEEDLES
      haActive = haActive || haSite.w < -.89;
    #endif
    if (haSite.w < 0. && haActive) {
      vec3 site = 32. * haSite.xyz;
      vec4 focus = vec4(site, 1.);
      #ifdef USE_INSTANCING
        focus = instanceMatrix * focus;
      #endif
      float d = distance((modelMatrix * focus).xyz, haEye.xyz);
      float haRange = max(.001,haEye.w);
      haShare = -haSite.w * (1. - smoothstep(.23 * haRange, .72 * haRange, d));
      // Open the flat clusters behind the nearest blades while a
      // modelled branchlet is present. Bring back the whole patch in
      // the outer part of the range so sparse crowns retain their mass.
      if (haShell > .001) {
        float relief = 1. - smoothstep(.23 * haShell, .97 * haShell, d);
        float cover = smoothstep(.36, .81, -haSite.w);
        haShare = max(haShare, relief * mix(.67, .975, cover));
        #ifdef NATURE_PETALS
          // Isolated petals in the blossom atlas have no physical stalk.
          // Uncover the modelled flowers before the cropped fragments
          // become legible. Keep the outer flowering mass on sparse trees.
          float twigBand = min(haShell, 2.95);
          haShare = max(haShare, 1. - smoothstep(.72 * twigBand, twigBand, d));
        #endif
      }
      #ifdef NATURE_NEEDLES
        // A solid black pine core is as wide as the whole pad. Recess
        // it before the individual terminal shoots come into focus.
        if (haSite.w < -.89) {
          vec4 span = vec4((-haSite.w - .9)*20.,0.,0.,0.);
          #ifdef USE_INSTANCING
            span = instanceMatrix * span;
          #endif
          haShare = 1. - smoothstep(2.3, 4.46, d - .68*length((modelMatrix*span).xyz));
        }
      #endif
      transformed = mix(transformed, site, haShare);
    }`;
