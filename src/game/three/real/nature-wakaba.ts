import * as THREE from 'three';
import forms from './wakaba.json';
import { shootMaterials } from './ha-material';
import { shootWindow } from './ha-visibility';
import { haShell } from './ha-shoots';
import { natureUniforms, type TreeKind } from './nature-trees';

interface Choice {
  tree: {
    species: TreeKind; sites: Float32Array; geometry: THREE.BufferGeometry;
    frame: THREE.Matrix4; tint: THREE.Color; shift: number;
  };
  start: number;
  d2: number;
}

export const WAKABA_BUDGET = 43000;
const smooth = THREE.MathUtils.smoothstep;
const clamp = THREE.MathUtils.clamp;
const up = new THREE.Vector3(0,1,0), right = new THREE.Vector3(1,0,0);

// Release the reserve before the near layer switches off. The main
// shoots can use any spare triangles for extra detail in the same frame.
export function wakabaReserve(d2: number) {
  return Math.floor(WAKABA_BUDGET*(1-smooth(d2,2.76**2,4.26**2)));
}

const summer: Record<TreeKind, number> = {
  maple:0xbe3322, oak:0x709039, ginkgo:0x91ac40, keyaki:0x608635, beech:0xb56426,
  cherry:0x74923a, plane:0x769348, pine:0x42613d, sugi:0x386b50, sakura:0xffffff,
};
const autumn: Partial<Record<TreeKind, number>> = { ginkgo:0xedb92a, keyaki:0xb25823, plane:0xb46a2c, cherry:0xce4822 };
const reds = [0xb21c10,0xd73213,0xe6540b,0xf99f12];

function materials() {
  const pair=shootMaterials();
  for (const mat of [pair.beauty,pair.depth]) {
    const before=mat.onBeforeCompile.bind(mat);
    const key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+'-wakaba-1';
    mat.onBeforeCompile=(shader,renderer)=>{
      before(shader,renderer);
      // Lengthen only the bare internode. The five vertices of the cut
      // stay centred on the actual parent even when the foliage recedes.
      // Both passes perform this operation before applying tree sway.
      shader.vertexShader='attribute vec2 wakabaRoot;\n'+shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          if (position.y < -.15) transformed.y = -wakabaRoot.x;`)
        // A branchlet bends as one piece. Only the bare socket below
        // the first fork stays fixed to the parent.
        .replace('if (vein.x < 1.5) {', 'if (p.y > 0.) {')
        .replace('vHaLeaf = vec3(position.xy, seed);','vHaLeaf = vec3(position.xy * 8., seed);')
        .replace('#include <color_vertex>',`#include <color_vertex>
          #ifdef USE_INSTANCING_COLOR
            if (uv.x > 2.5 && uv.x < 3.5) vColor.rgb = color.rgb * wakabaRoot.y;
          #endif`);
    };
  }
  return pair;
}

class Spray extends THREE.InstancedMesh {
  private readonly remember: () => void;
  readonly motion: THREE.InstancedBufferAttribute;
  readonly root: THREE.InstancedBufferAttribute;
  readonly cost: number;
  constructor(kind: TreeKind, pair: ReturnType<typeof materials>) {
    const form=forms[kind], g=new THREE.BufferGeometry();
    const cost=form.i.length/3, capacity=Math.floor(WAKABA_BUDGET/cost);
    g.setAttribute('position',new THREE.Float32BufferAttribute(form.p,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(form.c,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(form.u,2));
    g.setIndex(form.i);
    g.computeVertexNormals();
    super(g,pair.beauty,capacity);
    this.name='Ha / spray / '+kind;
    this.userData.blades=form.blades;
    this.userData.flowers=form.flowers;
    this.cost=cost;
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const buffer=(size:number)=>new THREE.InstancedBufferAttribute(new Float32Array(capacity*size),size).setUsage(THREE.DynamicDrawUsage);
    this.instanceColor=buffer(3);
    this.motion=buffer(4); this.root=buffer(2);
    g.setAttribute('haMotion',this.motion);
    g.setAttribute('wakabaRoot',this.root);
    this.remember = shootWindow(this);
    this.visible=false;
    this.count=0;
    this.frustumCulled=false;
    this.castShadow=this.receiveShadow=true;
    this.customDepthMaterial=pair.depth;
  }

  publish() {
    this.remember();
    this.visible=this.count>0;
    if(!this.visible)return;
    for(const a of [this.instanceMatrix,this.instanceColor!,this.motion,this.root]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0,this.count*a.itemSize);
      a.needsUpdate=true;
    }
  }
}

/** A ring of small modelled sprays surrounding the individual leaves.
 * The sockets here are exactly the ones already gathered by NearbyFoliage.
 * Each Blender specimen is one instanced draw per visible species, not
 * a separate draw for each leaf. Background trees have no extra draws. */
export class Wakaba {
  private readonly batches=new Map<TreeKind,Spray>();
  private readonly pair=materials();
  private readonly matrix=new THREE.Matrix4();
  private readonly parent=new THREE.Vector3();
  private readonly origin=new THREE.Vector3();
  private readonly axis=new THREE.Vector3();
  private readonly cross=new THREE.Vector3();
  private readonly normal=new THREE.Vector3();
  private readonly size=new THREE.Vector3();
  private readonly tint=new THREE.Color();
  private readonly seasonal=new THREE.Color();

  constructor(group:THREE.Group) {
    for (const kind of Object.keys(forms) as TreeKind[]) {
      const mesh=new Spray(kind,this.pair);
      this.batches.set(kind,mesh);
      group.add(mesh);
    }
  }

  private place({tree,start:i}:Choice, fade:number) {
    const {species,frame,geometry,sites}=tree;
    const mesh=this.batches.get(species)!, j=mesh.count++;
    const vertex=sites[i+6], m=frame.elements;
    const parent=this.parent.fromArray(sites,i).applyMatrix4(frame);
    const origin=this.origin.fromArray(sites,i+3).applyMatrix4(frame);
    const axis=this.axis.subVectors(origin,parent);
    const span=axis.length();
    if(span<1e-6)axis.set(0,1,0);else axis.multiplyScalar(1/span);

    // Roll about the wood and vary the spread of the side branch.
    // The same site always keeps its own roll, regardless of draw order.
    const seed=(Math.imul(1+vertex,0x9e3779b1)^Math.floor(m[12]*47+m[14]*113))>>>0;
    const roll=(seed&65535)*Math.PI/32768;
    const scale=clamp(frame.getMaxScaleOnAxis()**.33,.75,1.25)*(.93+.34*(seed>>>16)/65535);
    const length=scale*fade;
    const reach=Math.max(0,span-.155*length,span*.39);
    origin.copy(parent).addScaledVector(axis,reach);
    const cross=this.cross.crossVectors(axis,Math.abs(axis.y)<.96?up:right).normalize().applyAxisAngle(axis,roll);
    const normal=this.normal.crossVectors(cross,axis);
    this.size.set((.87+.27*((seed>>>8)&255)/255)*length,length,(.79+.49*((seed>>>18)&255)/255)*length);
    mesh.setMatrixAt(j,this.matrix.makeBasis(cross,axis,normal).scale(this.size).setPosition(origin));

    const c=geometry.getAttribute('color');
    const exposure=clamp(.36+.45*(c.getX(vertex)+c.getY(vertex)+c.getZ(vertex)),.46,1.22);
    const tint=this.tint.setHex(summer[species]);
    if(species==='maple') {
      const tone=Math.floor(geometry.getAttribute('uv').getX(vertex)*4);
      tint.setHex(reds[Math.min(3,tone+tree.shift)]);
    } else if (autumn[species]) {
      tint.lerp(this.seasonal.setHex(autumn[species]!),natureUniforms.natureStreetAutumn.value);
    }
    mesh.setColorAt(j,tint.multiply(tree.tint).multiplyScalar(exposure));
    const bend=clamp((sites[i+1]-1.8)/10.2,0,Math.sqrt(1.6));
    mesh.motion.setXYZW(j,m[12]*.37+m[14]*.61,.8*m[0]+.6*m[8],.8*m[2]+.6*m[10],bend*bend);
    mesh.root.setXY(j,reach/length,exposure);
    return mesh.cost;
  }

  fill(choices:readonly Choice[],limit:number,available:number) {
    for(const mesh of this.batches.values())mesh.count=0;
    const enter=.68*limit, cutoff=enter*enter;
    // The full geometry starts receding at enter. Continue with a light
    // spray at each following site. Stop on a complete spray to let both
    // shader passes use a single world-space cut for the whole crown.
    let first=0;
    while(first<choices.length && choices[first].d2<=cutoff)first++;
    let last=first,end=4.5,left=Math.min(available,WAKABA_BUDGET);
    for(;last<choices.length;last++) {
      const site=choices[last],cost=this.batches.get(site.tree.species)!.cost;
      if(cost>left){end=Math.sqrt(site.d2);break;}
      left-=cost;
    }
    let used=0;
    const fall=Math.max(enter,.76*end);
    for(let i=first;i<last;i++) {
      const d=Math.sqrt(choices[i].d2);
      const fade=smooth(d,enter,limit)*(1-smooth(d,fall,end));
      if(fade>.035) used+=this.place(choices[i],fade);
    }
    haShell.value=used>0?end:0;
    for(const mesh of this.batches.values())mesh.publish();
    return used;
  }

  dispose() {
    for(const mesh of this.batches.values()) {
      mesh.removeFromParent();
      mesh.dispose();
      mesh.geometry.dispose();
    }
    this.batches.clear();
    this.pair.beauty.dispose();
    this.pair.depth.dispose();
    haShell.value=0;
  }
}
