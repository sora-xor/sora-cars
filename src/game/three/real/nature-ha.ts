import * as THREE from 'three';
import leaves from './ha.json';
import nodes from './mebuki.json';
import tips from './mebae.json';
import blades from './konoha.json';
import flower from './hana.json';
import { haEye, haShell, shoots, SITE } from './ha-shoots';
import { Wakaba, wakabaReserve } from './nature-wakaba';
import { shootMaterials } from './ha-material';
import { shootWindow } from './ha-visibility';
import { forestTintShift, natureUniforms, type TreeKind } from './nature-trees';

type V = THREE.Vector3;
type Kind = keyof typeof leaves;
const twigs = {
  mapleTwig:tips.mapleStandard, shoot:tips.alternateStandard, keyakiTwig:tips.zelkovaStandard,
  cherryTwig:tips.cherryStandard, pineTwig:tips.pineStandard, sugiTwig:tips.cedarStandard,
};
type Twig = keyof typeof twigs;
type Part = Kind | keyof typeof nodes | Twig | 'pedicel' | 'carrier';
const twigOf = (species: TreeKind): Twig => species==='maple' ? 'mapleTwig' : species==='pine' ? 'pineTwig' :
  species==='sugi' ? 'sugiTwig' : species==='keyaki' ? 'keyakiTwig' : species==='sakura' ? 'cherryTwig' : 'shoot';
const isTwig = (part: Part): part is Twig => part in twigs;
type Form = { p: number[]; i: number[]; c: number[]; u?: number[]; n?: number[] };
const forms: Record<Part, Form> = { ...leaves, bloom:nodes.bloom, wood:tips.spur, carrier:tips.carrier, pedicel:tips.pedicel, ...twigs };
const fine: Partial<Record<Part, Form>> = {
  ...blades, ...flower, mapleTwig:tips.maple, shoot:tips.alternate, keyakiTwig:tips.zelkova,
  cherryTwig:tips.cherry, pineTwig:tips.pine, sugiTwig:tips.cedar,
};
const up = new THREE.Vector3(0,1,0), right = new THREE.Vector3(1,0,0);
const sizes: Record<Kind, number> = { maple:.105, oak:.155, ginkgo:.114, keyaki:.078, beech:.10, cherry:.107, plane:.174, pine:.109, sugi:.018 };
const summer: Record<Kind, number> = {
  maple:0xbe3322, oak:0x709039, ginkgo:0x91ac40, keyaki:0x608635, beech:0xb56426,
  cherry:0x74923a, plane:0x769348, pine:0x42613d, sugi:0x386b50,
};
const autumn: Partial<Record<Kind, number>> = { ginkgo:0xedb92a, keyaki:0xb25823, plane:0xb46a2c, cherry:0xce4822 };
const reds = [0xb21c10,0xd73213,0xe6540b,0xf99f12];
const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;
const TAU = 2*Math.PI;
export const HA_BUDGET = 246000;
// Enough upgrades to show all the stems on one complete spray.
const TWIG_ALLOWANCE = Math.max(
  5*(tips.pine.i.length-tips.pineStandard.i.length)/3,
  5*(tips.cedar.i.length-tips.cedarStandard.i.length)/3,
  3*(tips.zelkova.i.length-tips.zelkovaStandard.i.length)/3,
  3*(tips.maple.i.length-tips.mapleStandard.i.length)/3,
);

const REACH = 4.5;
const CARRIER_LIMIT = 9200; // inside the intermediate foliage allowance
const needlesPerStem = { pine:38, sugi:76 };
const bladesPerStem = (kind: Kind) => kind==='maple' ? 8 : kind==='keyaki' ? 11 : 7;
const flowerCount = 3;
const stems = (kind: TreeKind) => kind==='pine' || kind==='sugi' ? 5 : 3;

// Reserve an entire shoot before growing any of its stems. Read the
// triangle counts from the edited Blender meshes, including pedicels.
function shootCost(kind: TreeKind) {
  const tris = (part: Part) => forms[part].i.length / 3;
  const blades = kind==='pine' || kind==='sugi' ? needlesPerStem[kind] * tris(kind)
    : kind==='sakura' ? tris('cherry') + flowerCount * (tris('bloom') + tris('pedicel'))
    : bladesPerStem(kind) * tris(kind);
  return (kind==='pine'||kind==='sugi' ? 2 : 1) * tris('wood') + stems(kind) * (tris(twigOf(kind)) + blades);
}

function makeGeometry(kind: Part, data: Form, capacity: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(data.p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(data.c,3));
  const uv = new THREE.Float32BufferAttribute(data.u ?? new Float32Array(data.p.length/3*2),2);
  const code = kind === 'bloom' ? 2 : kind === 'wood' ? 3 : 4;
  if (!data.u || kind === 'pine' || kind === 'sugi') for (let i=0; i<uv.count; i++) uv.setX(i,code);
  else if (kind === 'ginkgo') for (let i=0; i<uv.count; i++) uv.setX(i,uv.getX(i)-3);
  // Positive Y on wood is spare in the leaf shader. Tag the two
  // ends of a growing fork. Bud scales keep negative Y throughout.
  if (kind==='wood' || isTwig(kind)) for(let i=0;i<uv.count;i++) {
    const y=uv.getY(i);
    if (y>=0) uv.setY(i,y+(kind==='wood'?6:3));
  }
  g.setAttribute('uv',uv);
  g.setAttribute('haMotion',new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(data.i);
  // The Blender study measures smooth normals on the control quads,
  // before choosing a diagonal or stretching a stem to its planted size.
  if (data.n) g.setAttribute('normal',new THREE.Int16BufferAttribute(data.n,3,true));
  else g.computeVertexNormals();
  return g;
}

class Batch extends THREE.InstancedMesh {
  private readonly remember = shootWindow(this);
  readonly cost: number;
  readonly motion: THREE.InstancedBufferAttribute;
  readonly promoted: Uint8Array;
  readonly detail?: Batch;
  constructor(kind: Part, materials: ReturnType<typeof shootMaterials>, macro = false) {
    const data = macro ? fine[kind]! : forms[kind];
    const cost = data.i.length/3, capacity = Math.floor((kind==='carrier' ? CARRIER_LIMIT : HA_BUDGET)/cost);
    super(makeGeometry(kind,data,capacity),materials.beauty,capacity);
    this.promoted = new Uint8Array(macro ? 0 : capacity);
    if (!macro && fine[kind]) this.detail = new Batch(kind,materials,true);
    this.cost = cost;
    this.name = isTwig(kind) ? 'Ha / wood / '+kind+(macro?' / close':'')
      : kind==='pedicel'||kind==='carrier' ? 'Ha / wood / '+kind : 'Ha / '+kind+(macro?' / macro':'');
    this.motion = this.geometry.getAttribute('haMotion') as THREE.InstancedBufferAttribute;
    this.customDepthMaterial = materials.depth;
    this.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3*capacity),3).setUsage(THREE.DynamicDrawUsage);
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.castShadow = this.receiveShadow = true;
    this.visible = false;
    this.count = 0;
    this.frustumCulled = false;
  }
  /** Keep the transform, wind and tint of each promoted blade. Move an
   * instance to the finer batch instead of drawing both silhouettes. */
  split() {
    const detail=this.detail;
    if (!detail) return;
    let next=0;
    for (let i=0; i<this.count; ++i) {
      const target: Batch=this.promoted[i] ? detail : this;
      const j=target===detail ? detail.count++ : next++;
      if (target===this && j===i) continue;
      target.instanceMatrix.copyAt(j,this.instanceMatrix,i);
      target.instanceColor!.copyAt(j,this.instanceColor!,i);
      target.motion.copyAt(j,this.motion,i);
      this.promoted[i]=0;
    }
    this.count=next;
  }
  publish() {
    this.remember();
    this.visible = this.count > 0;
    if (!this.visible) return;
    for (const a of [this.instanceMatrix,this.instanceColor!,this.motion]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0,this.count*a.itemSize);
      a.needsUpdate = true;
    }
  }
}

interface Tree {
  species: TreeKind;
  cost: number;
  frame: THREE.Matrix4;
  geometry: THREE.BufferGeometry;
  sites: Float32Array;
  tint: THREE.Color;
  shift: number;
}
interface Blade { batch: Batch; index: number; score: number }
interface Choice { tree: Tree; start: number; d2: number }

/** A fixed pool for the main camera. All instances are in world space and
 * use one of the measured forms. The distant forest keeps its original
 * draw calls and never creates a copy of a whole crown of individual leaves. */
export class NearbyFoliage {
  readonly group = new THREE.Group();
  private readonly wakaba: Wakaba;
  private readonly materials = shootMaterials();
  private readonly batches = new Map<Part,Batch>();
  private readonly blades: Blade[] = [];
  private readonly twigFrame = new THREE.Matrix4();
  private readonly twigPool: Blade[] = [];
  private readonly twigsNear: Blade[] = [];
  private readonly candidates: Blade[] = [];
  private readonly toBlade = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private readonly pool: Choice[] = [];
  private readonly choices: Choice[] = [];
  private readonly trees: Tree[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly eye = new THREE.Vector3();
  private readonly centre = new THREE.Vector3();
  private readonly motion = new THREE.Vector4();
  private readonly tint = new THREE.Color();
  private readonly white = new THREE.Color();
  private readonly color = new THREE.Color();
  private readonly stem = new THREE.Color();
  private readonly normal = new THREE.Vector3();
  private readonly tangent = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly start = new THREE.Vector3();
  private readonly end = new THREE.Vector3();
  private readonly node = new THREE.Vector3();
  private readonly tip = new THREE.Vector3();
  private readonly origin = new THREE.Vector3();
  private readonly direction = new THREE.Vector3();
  private readonly lateral = new THREE.Vector3();
  private readonly trunk = new THREE.Vector3();
  private readonly across = new THREE.Vector3();
  private readonly pedicel = new THREE.Vector3();
  private readonly heading = new THREE.Vector3();
  private readonly radial = new THREE.Vector3();
  private readonly plane = new THREE.Vector3();
  private readonly length = new THREE.Vector3();
  private treeCount = 0;
  private seed = 0;
  triangles = 0;

  constructor() {
    this.group.name = 'Ha / nearby foliage';
    this.group.userData.realMoving = true;
    for (const key of Object.keys(forms) as Part[]) {
      const mesh = new Batch(key,this.materials);
      this.group.add(mesh);
      if (mesh.detail) this.group.add(mesh.detail);
      this.batches.set(key,mesh);
    }
    this.wakaba=new Wakaba(this.group);
  }

  /** The period city holds meshes in visible chunks. TreeBatch also
   * supplies a shadow-only duplicate which must not grow a second shoot. */
  private scan(root: THREE.Object3D, chunks = false) {
    if (!root.visible) return;
    for (const child of root.children) {
      if (!child.visible) continue;
      if (chunks && child instanceof THREE.Group) { this.scan(child); continue; }
      if (!(child instanceof THREE.InstancedMesh) || !child.count || child.name.startsWith('Shadow instances:')) continue;
      const g = child.geometry, template = shoots.get(g);
      if (!template) continue;
      const { species, sites } = template;
      const bounds = g.boundingSphere!;
      const forest = g.getAttribute('forestTint');
      for (let k=0; k<child.count; k++) {
        child.getMatrixAt(k,this.matrix);
        this.matrix.premultiply(child.matrixWorld);
        this.centre.copy(bounds.center).applyMatrix4(this.matrix);
        const reach = bounds.radius*this.matrix.getMaxScaleOnAxis()+REACH;
        if (this.centre.distanceToSquared(this.eye) > reach*reach) continue;
        const tree = this.trees[this.treeCount++] ??= {
          species, sites, cost:0, frame:new THREE.Matrix4(), geometry:g, tint:new THREE.Color(), shift:0,
        };
        tree.geometry=g; tree.sites=sites; tree.species=species; tree.cost=shootCost(species);
        tree.frame.copy(this.matrix);
        tree.tint.setRGB(1,1,1); tree.shift=0;
        if (child.instanceColor) child.getColorAt(k,tree.tint);
        if (forest && species==='maple') tree.shift = forestTintShift(forest.getX(k),forest.getY(k));
        const m=tree.frame.elements;
        for(let i=0; i<sites.length; i+=SITE) {
          const x=sites[i+3], y=sites[i+4], z=sites[i+5];
          const dx=x*m[0]+y*m[4]+z*m[8]+m[12]-this.eye.x;
          const dy=x*m[1]+y*m[5]+z*m[9]+m[13]-this.eye.y;
          const dz=x*m[2]+y*m[6]+z*m[10]+m[14]-this.eye.z;
          const d2=dx*dx+dy*dy+dz*dz;
          if (d2>=REACH*REACH) continue;
          const choice=this.pool[this.choices.length] ??= {tree,start:i,d2};
          choice.tree=tree; choice.start=i; choice.d2=d2;
          this.choices.push(choice);
        }
      }
    }
  }

  private random() {
    this.seed = (Math.imul(1664525,this.seed)+1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /** Y runs from node to tip. Roll the blade about its own stalk rather
   * than a global axis, so the two halves retain their modelled fold. */
  private put(part: Part, at: V, dir: V, face: V, l: number, w: number, tint: THREE.Color) {
    const mesh=this.batches.get(part)!;
    const forward=this.axis.copy(dir).normalize();
    const across=this.tangent.crossVectors(forward,face);
    if (across.lengthSq()<1.e-7) across.crossVectors(forward,Math.abs(forward.y)<.95 ? up : right);
    across.normalize();
    const normal=this.normal.crossVectors(across,forward);
    this.matrix.makeBasis(across,forward,normal).scale(this.length.set(w,l,part==='wood'||part==='pedicel'||part==='carrier'||isTwig(part)?w:l)).setPosition(at);
    const j=mesh.count++;
    mesh.setMatrixAt(j,this.matrix);
    mesh.setColorAt(j,tint);
    const m=this.motion;
    mesh.motion.setXYZW(j,m.x,m.y,m.z,m.w);
    this.triangles+=mesh.cost;
    if (!mesh.detail) return;
    if (isTwig(part)) {
      // Keep the nearest part of the real stem eligible even if its
      // base is behind the lens. In a crowded fork the closest three
      // bases can all be outside the frame.
      this.twigFrame.copy(this.matrix);
      const offset=this.toBlade.subVectors(this.eye,at);
      const projection=offset.dot(forward);
      const along=clamp(projection,0,l);
      const distance2=offset.lengthSq()+along*(along-2*projection);
      if (distance2>.68*.68) return;
      // Find the point nearest the forward ray, allowing a softer
      // penalty along its length. The continuous weight favours visible
      // forks without a hard jump at the frustum edge. With no camera,
      // ahead is zero, preserving the distance-only selection.
      const facing=forward.dot(this.ahead), axial=offset.dot(this.ahead);
      const t=clamp((projection-.94*axial*facing)/(1-.94*facing*facing),0,l);
      const depth=Math.max(0,t*facing-axial);
      // The viewer may be looking directly into the fork at the
      // *start* of a long shoot, well away from its terminal bud.
      const range2=Math.max(1.e-9,offset.lengthSq()+t*(t-2*projection));
      const centred=clamp(depth*depth/range2,0,1);
      const score=(distance2+.36*(l-along)**2)*(1-.96*centred*centred);
      const twig=this.twigPool[this.twigsNear.length] ??= {batch:mesh,index:j,score};
      twig.batch=mesh; twig.index=j; twig.score=score;
      this.twigsNear.push(twig);
      return;
    }
    // Measure the middle of the leaf instead of the end of its twig. A
    // lens inside a branch can be nearest a leaf on the *next* shoot.
    const delta=this.toBlade.subVectors(at,this.eye);
    if (part!=='bloom') delta.addScaledVector(forward,.59*l);
    const distance2=delta.lengthSq();
    const reach=part==='sugi' ? .51 : part==='pine' ? .72 : part==='bloom' ? .85 : 1.04;
    if (distance2>reach*reach) return;
    const facing=this.ahead.dot(delta)/Math.sqrt(Math.max(distance2,1.e-9));
    // A gradual angular preference keeps the leaf under the lens sharp
    // when several large leaves lie just outside the camera's field.
    const priority=distance2*(1+7*(1-clamp(facing,-1,1)));
    const score=priority/(part==='bloom' ? .092 : Math.max(l,.012));
    const candidate=this.blades[this.candidates.length] ??= {batch:mesh,index:j,score};
    candidate.batch=mesh; candidate.index=j; candidate.score=score;
    this.candidates.push(candidate);
  }

  private wood(a: V, b: V, girth: number, part: 'wood'|'pedicel'='wood') {
    const dir=this.direction.subVectors(b,a), length=dir.length();
    if (length > .0001) this.put(part,a,dir,up,length,girth,this.stem);
  }

  private broadleaf(kind: Kind, bloom: boolean, side: number, direction: V, size: number, strength: number,
    axis: number[], azimuth: number) {
    const lateral=this.lateral;
    const count=bloom ? 1+flowerCount : bladesPerStem(kind);
    for (let j=0;j<count;j++) {
      const t=kind==='maple' ? (j>>1)/3 : j/(count-1);
      const f=.17+.81*t;
      // Each leaf is rooted at the sampled centre of a node. Opposite
      // leaves use a single cross-section on both versions of the twig.
      this.origin.fromArray(axis,(kind==='maple'?j>>1:j)*3).applyMatrix4(this.twigFrame);
      // Japanese maple is opposite, with the next pair rotating about the
      // stem. Zelkova and beech have two alternate ranks. The others turn.
      const turn=kind==='maple' ? (j>>1)*1.571+(j%2)*Math.PI : kind==='keyaki'||kind==='beech' ? j*Math.PI+.24*j : j*2.4;
      const a=azimuth+turn+.32*this.random();
      const face=this.plane.crossVectors(lateral,direction).normalize();
      this.radial.copy(lateral).multiplyScalar(Math.cos(a)).addScaledVector(face,Math.sin(a));
      const dir=this.heading.copy(direction).multiplyScalar(.22+.67*f).addScaledVector(this.radial,1.23-.44*t);
      dir.y=dir.y*.55+(this.random()-.55)*.68+.19*(side===0?1:0);
      dir.normalize();
      face.copy(up).addScaledVector(lateral, .92*(this.random()-.5)).addScaledVector(this.radial,.45);
      const l=size*(.79+.39*this.random())*(1-.21*t);
      const tint=this.color.copy(this.tint).multiplyScalar((.73+.46*this.random())*(.82+.34*t));
      tint.g*=.9+.2*this.random();
      if (bloom && j!==0) {
        // The receptacle at the back of a blossom meets a short pedicel.
        const pedicel=this.pedicel.copy(this.origin).addScaledVector(dir,.026*strength);
        this.wood(this.origin,pedicel,.00074*strength,'pedicel');
        const front=this.plane.copy(up).addScaledVector(dir,.25);
        const axis=this.radial.crossVectors(front,dir).normalize();
        this.put('bloom',pedicel,axis,dir,.04*strength,.04*strength,this.white);
      } else this.put(kind,this.origin,dir,face,l,l*(.86+.22*this.random()),tint);
    }
  }

  private needles(kind: 'pine'|'sugi', direction: V, size: number, axis:number[], phase:number) {
    const pine=kind==='pine', count=needlesPerStem[kind];
    const plane=this.plane.crossVectors(direction,this.lateral).normalize();
    for(let j=0;j<count;j++) {
      const n=pine ? j>>1 : j;
      const t=(n+.5)/(pine?count*.5:count);
      const angle=phase+n*2.4;
      const radial=this.radial.copy(this.lateral).multiplyScalar(Math.cos(angle)).addScaledVector(plane,Math.sin(angle));
      this.origin.fromArray(axis,3*n).applyMatrix4(this.twigFrame);
      const dir=this.heading.copy(direction).multiplyScalar(.42+1.23*t).addScaledVector(radial,1.06-.36*t);
      if (pine) dir.addScaledVector(plane,(j%2?1:-1)*.175);
      const l=size*(.74+.43*this.random())*(1-.28*t*t);
      this.color.copy(this.tint).multiplyScalar(.62+.53*t+.34*this.random());
      this.put(kind,this.origin,dir,radial,l,l,this.color);
    }
  }

  private grow(choice: Choice, fade: number) {
    const {tree,start:i} = choice, {sites,species,frame,geometry}=tree;
    const vertex=sites[i+6], m=frame.elements, v=geometry.getAttribute('color');
    const blossom=species==='sakura', needle=species==='sugi'||species==='pine';
    const kind=blossom ? 'cherry' : species;
    this.seed=Math.imul(1+vertex,0x9e3779b1)^Math.floor(m[12]*47+m[14]*113);
    const phase=m[12]*.37+m[14]*.61;
    const bend=clamp((sites[i+1]-1.8)/10.2,0,Math.sqrt(1.6));
    this.motion.set(phase,.8*m[0]+.6*m[8],.8*m[2]+.6*m[10],bend*bend);
    const parent=this.start.fromArray(sites,i).applyMatrix4(frame);
    const centre=this.end.fromArray(sites,i+3).applyMatrix4(frame);
    const distance=parent.distanceTo(centre);
    const scale=clamp(frame.getMaxScaleOnAxis()**.33,.75,1.25);
    const size=sizes[kind]*scale*fade;
    const tint=this.tint.setHex(summer[kind]);
    if (kind==='maple') {
      const tone=Math.floor(geometry.getAttribute('uv').getX(vertex)*4);
      tint.setHex(reds[Math.min(3,tone+tree.shift)]);
    } else if (autumn[kind] && !blossom) tint.lerp(this.color.setHex(autumn[kind]!),natureUniforms.natureStreetAutumn.value);
    const exposure=clamp(.36+.45*(v.getX(vertex)+v.getY(vertex)+v.getZ(vertex)),.46,1.22);
    tint.multiply(tree.tint).multiplyScalar(exposure*(.92+.21*this.random()));
    this.stem.setRGB(1.16,.94,.71).multiplyScalar(exposure * (needle ? .56 : 1));
    const direction=this.centre.subVectors(centre,parent);
    if (distance<.001) direction.set(1,.1,0);
    direction.normalize();
    const lateral=this.lateral.crossVectors(direction,Math.abs(direction.y)<.96?up:right).normalize();
    const stem=needle ? .13 : sizes[kind]*1.6;
    // A shallow elbow connects the tip back to the actual branch, then
    // several named shoots emerge either side of the terminal bud.
    this.node.copy(centre).addScaledVector(direction,-Math.min(distance*.62,stem*.74*scale));
    this.node.y-=.021*scale;
    if (needle && distance>.3) {
      // A long spray bends under its own weight before turning up into
      // the light. Short shoots attach straight to the branch.
      this.pedicel.lerpVectors(parent,this.node,.54).addScaledVector(lateral,.038*scale);
      this.pedicel.y-=.041*scale;
      this.wood(parent,this.pedicel,.009*scale*fade);
      this.wood(this.pedicel,this.node,.0056*scale*fade);
    } else this.wood(parent,this.node,.0042*scale*fade);
    const trunk=this.trunk.copy(direction);
    const across=this.across.copy(lateral);
    const count=stems(species);
    const inner = kind==='pine' && distance>.3;
    for(let j=0;j<count;j++) {
      // The two shorter pine sprays break from the older part of
      // the branch, leaving an open fork around the terminal brush.
      if (inner && j===3) this.node.lerp(this.pedicel,.47);
      if (inner && j===4) this.node.lerp(this.pedicel,.67);
      const side=j===0?0:j%2?1:-1;
      direction.copy(trunk).addScaledVector(across,side*(.74+.33*this.random()));
      direction.y+=(j>2 ? .83 : .36)*(this.random()-.51)+(j>2 && !inner ? -.57 : .08);
      direction.normalize();
      lateral.crossVectors(direction,Math.abs(direction.y)<.96?up:right).normalize();
      this.tip.copy(this.node).addScaledVector(direction,stem*scale*(.84+.41*this.random()));
      // Roll the model so its raised leaf cushions face the first
      // blade. Conifer needles wind in the other direction.
      const twig=twigOf(species), axis=twigs[twig].axis;
      const turn=this.random()*TAU, a=needle ? -turn : turn;
      const face=this.plane.crossVectors(lateral,direction).multiplyScalar(Math.cos(a)).addScaledVector(lateral,-Math.sin(a));
      this.put(twig,this.node,direction,face,this.tip.distanceTo(this.node),(needle ? .0017 : .0023)*scale*fade,this.stem);
      if (kind==='sugi'||kind==='pine') this.needles(kind,direction,size,axis,turn);
      else this.broadleaf(kind,blossom,side,direction,size,fade,axis,turn);
    }
  }

  /** At the outer edge of the modelled sprays the photographed clusters
   * are visible again. A light fork carries each one back to its parent.
   * Keep both sockets fixed and fade only the girth at either boundary. */
  private carriers(allowance: number) {
    const shell=haShell.value;
    if (!shell || !allowance) return;
    const mesh=this.batches.get('carrier')!;
    const enter=.79*shell, capacity=Math.floor(allowance/mesh.cost);
    if (!capacity) return;
    let first=0, last=0, count=0, end=REACH;
    while(first<this.choices.length && this.choices[first]!.d2<=enter*enter) first++;
    for (last=first;last<this.choices.length;last++) {
      const {tree,d2}=this.choices[last]!;
      if (tree.species==='pine'||tree.species==='sugi') continue;
      if (++count>capacity) { end=Math.sqrt(d2); break; }
    }
    const fall=Math.max(enter,.87*end);
    for (let n=first;n<last;n++) {
      const {tree,start:i,d2}=this.choices[n]!;
      const {frame,sites,species}=tree;
      if (species==='pine'||species==='sugi') continue;
      const d=Math.sqrt(d2);
      const fade=smooth(d,enter,shell)*(1-smooth(d,fall,end));
      if (fade<.06) continue;
      const a=this.start.fromArray(sites,i).applyMatrix4(frame);
      const b=this.end.fromArray(sites,i+3).applyMatrix4(frame);
      const dir=this.direction.subVectors(b,a), span=dir.length();
      if (span<.055) continue;
      dir.divideScalar(span);
      const m=frame.elements;
      const turn=sites[i+6]*2.39996 + m[12]*.37 + m[14]*.61;
      const face=this.plane.crossVectors(dir,Math.abs(dir.y)<.95 ? up : right).normalize().applyAxisAngle(dir,turn);
      const bend=clamp((sites[i+1]-1.8)/10.2,0,Math.sqrt(1.6));
      this.motion.set(m[12]*.37+m[14]*.61,.8*m[0]+.6*m[8],.8*m[2]+.6*m[10],bend*bend);
      this.stem.setRGB(1.1,.91,.78).multiplyScalar(.86+.14*Math.cos(turn));
      this.put('carrier',a,dir,face,span,Math.min(.0045,.0021+.0031*span)*fade,this.stem);
    }
  }

  update(eye: V, street: THREE.Object3D | undefined, forest?: THREE.Object3D, city?: THREE.Object3D, camera?: THREE.Camera) {
    this.eye.copy(eye);
    if (camera) this.ahead.setFromMatrixColumn(camera.matrixWorld,2).normalize().negate();
    else this.ahead.set(0,0,0);
    this.candidates.length=this.twigsNear.length=0;
    this.triangles=this.treeCount=this.choices.length=0;
    for (const mesh of this.batches.values()) {
      mesh.count=0;
      if (mesh.detail) mesh.detail.count=0;
    }
    if (street) this.scan(street);
    if (forest) this.scan(forest);
    if (city) this.scan(city,true);
    this.choices.sort((a,b)=>a.d2-b.d2);
    // Stop on a whole shoot. A receding ring of small leaves and the
    // matching spray in the tree shader soften the change in projection.
    // As the lens approaches a crown, reserve a portion of the *same*
    // triangle limit for resolving the closest silhouettes. Release it
    // well before the existing spray transition at driving distance.
    const first=this.choices[0];
    const sprays=wakabaReserve(first?.d2 ?? Infinity);
    const reserve=first ? 47000 * (1-smooth(first.d2,.56*.56,1.36*1.36)) : 0;
    let limit=REACH, count=0;
    let reserved=0;
    for(const choice of this.choices) {
      const cost=choice.tree.cost;
      if (reserved+cost>HA_BUDGET-reserve-sprays) { limit=Math.sqrt(choice.d2); break; }
      reserved+=cost;
      count++;
    }
    // A budget limit shouldn't enlarge an image patch or pull a leaf
    // off a twig. Fade just the last part of the range.
    haEye.value.set(eye.x,eye.y,eye.z,count ? Math.min(2.62,limit) : 0);
    for(let i=0;i<count;i++) {
      const choice=this.choices[i];
      const fade=1-smooth(Math.sqrt(choice.d2),.68*limit,limit);
      if(fade>.018) this.grow(choice,fade);
    }
    // Only broadleaf crowns need extra wood behind their last sprays.
    // No new reserve on sparse trees or beyond the normal release range.
    let broad=0;
    if (sprays) for (const {tree} of this.choices) {
      if (tree.species!=='sugi' && tree.species!=='pine') broad++;
    }
    const allowance=Math.min(CARRIER_LIMIT,Math.floor(.24*sprays),
      Math.max(0,broad-52)*this.batches.get('carrier')!.cost);
    this.triangles+=this.wakaba.fill(this.choices,limit,sprays-allowance);
    this.carriers(allowance);
    // Keep most of the close allowance for the larger leaf silhouettes.
    // Leave room for one entire pine brush (five stems), even in
    // an interleaved canopy. Every upgrade uses the same overall cap.
    this.promote(this.twigsNear,Math.min(HA_BUDGET,this.triangles+TWIG_ALLOWANCE));
    this.promote(this.candidates,HA_BUDGET);
    for (const mesh of this.batches.values()) {
      if (this.candidates.length || this.twigsNear.length) mesh.split();
      mesh.publish();
      mesh.detail?.publish();
    }
  }

  private promote(candidates: Blade[], limit: number) {
    candidates.sort((a,b)=>a.score-b.score);
    for (const {batch,index} of candidates) {
      const extra=batch.detail!.cost-batch.cost;
      if (this.triangles+extra>limit) continue;
      this.triangles+=extra;
      batch.promoted[index]=1;
    }
  }

  dispose() {
    for (const mesh of this.batches.values()) {
      mesh.dispose(); mesh.geometry.dispose();
      mesh.detail?.dispose(); mesh.detail?.geometry.dispose();
    }
    this.blades.length=this.candidates.length=0;
    this.twigPool.length=this.twigsNear.length=0;
    this.wakaba.dispose();
    this.batches.clear();
    this.group.clear();
    this.materials.beauty.dispose();
    this.materials.depth.dispose();
    this.trees.length=this.pool.length=this.choices.length=0;
    haEye.value.w=0;
  }
}
