"""芽生え • Shoots, leaf cushions and scaly buds. Run this in an empty Blender 5.3 file."""
from pathlib import Path
from math import sin,cos,pi,tau,exp
import bpy,json
from mathutils import Vector

HERE=Path(__file__).resolve().parent
TARGET=HERE.parents[1]/'src/game/three/real/mebae.json'
# Base coordinates along Y. X and Z are in units of stem radius.
TYPES=['maple','alternate','zelkova','cherry','pine','cedar']
LAYOUT={'maple':4,'alternate':7,'zelkova':11,'cherry':4,'pine':0,'cedar':0}

def mix(a,b,t):
    return tuple(x+(y-x)*t for x,y in zip(a,b))
def tint(c,s):
    return tuple(v*s for v in c)
def radial(a):
    return Vector((cos(a),0,sin(a)))

class Form:
    def __init__(self):
        self.p=[];self.c=[];self.faces=[];self.uv=[]
    def v(self,p,c,t,depth=0):
        self.p.append(tuple(p));self.c.append(tuple(c));self.uv.append((3+.38*depth,t))
        return len(self.p)-1
    def link(self,first,second,loop=True):
        # Rim goes from +X towards +Z. The longitudinal edges point up.
        for i in range(0 if loop else 1,len(second)):
            self.faces.append((first[i-1],second[i-1],second[i],first[i]))
    def cap(self,loop,p,c,t,top):
        i=self.v(p,c,t)
        for k in range(len(loop)):
            a,b=loop[k-1],loop[k]
            self.faces.append((i,b,a) if top else (i,a,b))
    def add(self,key,collection,centre,scale,nodes=()):
        geo=bpy.data.meshes.new(key)
        geo.from_pydata(self.p,[],self.faces)
        geo.update()
        assert not geo.validate()
        pigment=geo.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
        for i,c in enumerate(self.c):pigment.data[i].color=(*c,1)
        layer=geo.uv_layers.new(name='Growth')
        for loop in geo.loops:layer.data[loop.index].uv=self.uv[loop.vertex_index]
        geo.shade_smooth()
        obj=bpy.data.objects.new(key,geo)
        collection.objects.link(obj)
        obj['mebae']=key
        if len(nodes):obj['axis']=[i for node in nodes for i in node]
        obj.location=centre;obj.scale=scale
        geo.materials.append(bpy.data.materials['Cortex'])
        return obj

def axis(t,index):
    # A shallow elbow between nodes. Both ends remain fixed.
    phase=.93*index
    wave=sin(pi*min(1,max(0,t)))
    return Vector((wave*(.57*sin(4.3*t+phase)+.123*sin(3*pi*t)),t,
                   wave*(.34*cos(6*t+phase)+.19*sin(9.3*t+phase))))

def bud(f,base,angle,kind,size,coarse=False):
    """A solid terminal bud with overlapping curved bracts around the core."""
    pine=kind in ('pine','cedar')
    red=kind in ('maple','cherry')
    apex=kind=='cherry'
    r=(.79 if pine else .97 if apex else .8)*size
    h=(.062 if pine else .037 if apex else .049)*size
    old=(.19,.044,.021) if red else (.168,.072,.018) if kind!='cedar' else (.057,.103,.02)
    amber=(.39,.083,.031) if red else (.315,.146,.051) if kind!='cedar' else (.101,.168,.037)
    new=(.227,.292,.061) if not red else (.392,.142,.064)
    lateral=size<.9
    # The side buds turn outwards before resuming growth along the stem.
    def c(t):
        bend=.15*t*t + ((1.02*t+.11*sin(t*pi)) if lateral else .07*sin(t*pi))
        return base+Vector((0,h*t,0))+radial(angle)*r*bend
    def width(t):
        # Bury the flat basal cut. Only the rounded part of a side bud
        # can emerge through the stem, even on the thin distal nodes.
        seat=1-.69*max(0,1-t/.3)**2 if lateral else 1
        if apex:
            return seat * max(.016,(.58+.46*sin(pi*t))*max(0,1-t**3)**.51)
        return seat * max(.016, (.57+.51*sin(pi*t))*(1-t**2.16))
    prev=None
    n=8 if coarse else 14 if lateral else 26 if apex else 22
    steps=([0,.29,.55,.84,.975] if coarse else
           [0,.09,.19,.33,.53,.73,.87,.969] if lateral else
           [0,.08,.17,.29,.41,.54,.66,.77,.86,.926,.972,.993])
    for t in steps:
        ring=[]
        pigment=mix(old,new,t*t)
        for i in range(n):
            a=angle+i*tau/n
            k=1+sin(3*a+2*t)*.035+cos(5*a-t)*.017
            ring.append(f.v(c(t)+radial(a)*width(t)*r*k,tint(pigment,.85+.095*cos(a*3)+.065*t), -.1-t,sin(a)*.71))
        if prev:f.link(prev,ring)
        else:f.cap(ring,c(t),old,-.1,False)
        prev=ring
    f.cap(prev,c(1),new,-1.1,True)
    if coarse:return
    # Each scale turns underneath its neighbours along both flanks.
    # A domed keel continues to a fine, slightly asymmetric free lip.
    scales=3 if lateral else 10 if kind=='pine' else 9 if apex else 8
    for i in range(scales):
        a=angle+i*2.39996
        start=.014+(.65 if apex else .56)*i/scales
        rise=(.505+.049*sin(4.7*i)+(.108 if pine else .071 if apex else 0))*(1-.43*start)
        # The pale free edge rolls under into a dark inner face. Close
        # each scale individually, retaining the spaces between layers.
        # Both surfaces share the lip so no open edge catches the light.
        ts=[0,.32,.58,.83,1] if lateral else [0,.17,.36,.54,.695,.825,.928,1]
        qs=[-1,-.53,0,.53,1] if lateral else [-1,-.78,-.385,0,.385,.78,1]
        def vertex(t,q,inside):
            edge=abs(q)
            curve=.031*sin(i*1.83+q*2.1)+.017*sin(1.22*i+q*3.7)
            y=start+t*rise
            w=(.914 if not pine else .72)*(.7+.46*sin(pi*t))*(1-.61*t**3)
            u=a+q*w+.151*t+.058*sin(i*1.93+pi*t)+.091*q*sin(i*3.12+2.4*t)
            fold=(-.171*(1-t)**4+(.095+.071*t+curve*t*.45+.101*t**4)*(1-.37*edge**2)
                  +.051*cos(q*pi*.66)-.098*edge**6)
            ridge=.018*cos(q*10.3+.3*t+i)*sin(pi*t)
            layer=(.068+.043*sin(pi*t))*(1-.31*edge**5)
            # Give the two skins equal angular and vertical sampling.
            # The youngest basal corners still need room for the return.
            radius=max(.192,width(y)+fold+ridge)
            if inside:radius-=layer
            pt=c(y)+radial(u)*r*radius
            # Each scale is oldest and darkest where the next one seats.
            age=.38+.49*t+.08*cos(i*1.5)+.09*cos(q*pi)
            col=mix(old,amber,age*(1-.37*edge))
            lip=max(edge**6,t**9)
            col=mix(col,(.61,.368,.125),lip*(.67 if pine else .48))
            dye=tint(col,(.64+.33*t+.183*cos(4*q+t*.66))*(1-.31*(1-t)**3))
            if inside:dye=tint(dye,.49+.1*lip)
            return f.v(pt,dye,-.15-y,sin(u)*.84)
        upper=[]
        for t in ts:
            row=[vertex(t,q,False) for q in qs]
            if upper:
                last=upper[-1]
                for v0,v1,v2,v3 in zip(last,last[1:],row,row[1:]):
                    f.faces.extend(((v0,v2,v3),(v0,v3,v1)))
            upper.append(row)
        # Match both parameter grids so the inner skin follows the
        # curvature all the way to the lip. A chord across two samples
        # can otherwise cut through a curled bract.
        span=len(qs)-1
        lower=[]
        for t in ts:
            row=[vertex(t,q,True) for q in qs]
            if lower:
                last=lower[-1]
                for v0,v1,v2,v3 in zip(last,last[1:],row,row[1:]):
                    f.faces.extend(((v0,v3,v2),(v0,v1,v3)))
            lower.append(row)
        def border(grid):
            return ([row[0] for row in grid]+[grid[-1][k] for k in range(1,span)]
                    +[row[span] for row in reversed(grid)]+[grid[0][k] for k in range(span-1,0,-1)])
        f.link(border(upper),border(lower))

def twig(kind,coarse):
    f=Form()
    j=TYPES.index(kind)
    needle=kind in ('pine','cedar')
    nodes=LAYOUT[kind]
    sockets=[.17+.81*i/max(1,nodes-1) for i in range(nodes)]
    path=[axis(t,j) for t in sockets]
    if needle:path=[axis((i+.5)/(19 if kind=='pine' else 76),j) for i in range(19 if kind=='pine' else 76)]
    # Use the same centreline for both resolutions so the leaf bases stay put.
    stations=[-.008,.002,.019,.049,.16,.29,.455,.62,.78,.9,.96,.991,1.003]
    if not coarse:
        stations=[-.012,-.007,-.002,.004,.013,.023,.036,.05,.074,.11,.152,.205,.28,.34,.42,.51,.585,.673,.748,.811,.866,.914,.948,.97,.987,.995,1.005]
        for t in sockets:stations.extend((t-.026,t-.014,t-.006,t,t+.008,t+.018))
        if needle:stations.extend(.13+.043*i for i in range(20))
        stations=sorted(set(round(t,5) for t in stations))
    n=8 if coarse else 20 if kind=='zelkova' else 22
    start=(.091,.045,.021) if not needle else (.119,.061,.026)
    end=(.167,.101,.028) if not needle else (.13,.133,.029)
    if kind=='maple':end=(.195,.059,.027)
    if kind=='cedar':end=(.08,.144,.053)
    prev=None
    for t in stations:
        ring=[]
        colour=mix(start,end,t)
        # A broad fillet at the parent tapers smoothly into the twig.
        swell=.493*exp(-((t+.009)/.044)**2)
        taper=1-.415*t
        for k in range(n):
            a=tau*k/n
            flutes=1+.043*cos(a*3+t*4+j)+.036*sin(a*2-3*t)+.024*sin(a*5+t*7)
            cushion=0
            for i,y in enumerate(sockets):
                turn=i*(pi/2 if kind=='maple' else pi+.24 if kind=='zelkova' else 2.4)
                alignment=cos(a-turn)
                if kind=='maple':alignment=abs(alignment)
                cushion+=exp(-((y-t-.004)/.014)**2)*(.085+.21*max(0,alignment)**3)
            if needle:cushion=.032*sin(t*79-2*a)+.02*sin(140*t+3*a)
            # Fine furrows at the leaf cushion and a slightly darker
            # crease where the stem meets the basal bracts.
            band=t+.0015*cos(4*a+.41*j)+.0011*sin(3*a+t)
            scar=exp(-((band-.972)/.0052)**2)
            pad=exp(-((band-.982)/.009)**2)
            r=(swell+taper+cushion-.061*scar+.1*pad)*flutes
            if t<.002:r*=1-.52*max(0,(.002-t)/.015)**2
            if t>.99:r*=1-.43*((t-.99)/.016)**2
            c=tint(colour,(.95+.088*sin(a*4+3*t)+.063*sin(a*2-t))*(1-.32*swell))
            c=mix(c,(.269,.157,.066),min(.63,cushion*1.72))
            c=tint(mix(c,(.168,.056,.013),min(.91,.78*pad)),1-.42*scar)
            ring.append(f.v(axis(t,j)+radial(a)*r,c,t+.018,sin(a)))
        if prev:f.link(prev,ring)
        else:f.cap(ring,axis(t,j),start,t+.018,False)
        prev=ring
    f.cap(prev,axis(1.009,j),end,1.03,True)
    bud(f,Vector((0,.988,0)),j*1.17,kind,1,coarse)
    if not coarse and not needle:
        # Tucked axillary buds beside the last two stipule scars.
        for i in range(nodes-2,nodes):
            a=i*(pi/2 if kind=='maple' else pi+.24 if kind=='zelkova' else 2.4)
            for turn in ([a,a+pi] if kind=='maple' else [a]):
                foot=axis(sockets[i]-.012,j)+radial(turn)*.33
                bud(f,foot,turn,kind,.56)
    return f,path

def stalk(pedicel=False):
    f=Form()
    ochre=(.134,.061,.021)
    scars=(.087,.041,.016)
    pale=(.184,.178,.041)
    # On the main carrier a rounded boss hides the end of the three
    # narrower twigs where they splay. The pedicel opens into a calyx.
    profile=[(-.005,.74),(.004,1.14),(.058,.94),(.24,.84),(.52,.78),(.77,.708),(.857,.75),(.916,.863),(.956,.971),(.981,1.054),(.994,1.074),(1.002,.996),(1.009,.833),(1.014,.552),(1.017,.292)]
    if pedicel:profile=[(-.02,.81),(0,1.3),(.04,.96),(.21,.72),(.39,.69),(.57,.703),(.72,.74),(.83,.8),(.91,.96),(.961,1.36),(.981,1.67),(1,1.99)]
    count=12 if pedicel else 24
    def centre(y):
        return Vector((.44*sin(pi*y),y,.28*sin(tau*y))) if pedicel else Vector((0,y,0))
    prev=None
    for y,r in profile:
        loop=[]
        for i in range(count):
            a=tau*i/count
            c=mix(ochre,scars,y) if not pedicel else mix((.142,.055,.031),pale,y)
            k=.97+.049*sin(a*3-y*5)+.03*cos(a*4+2*y)
            if not pedicel:
                # Low folds run up into the wet bark beneath the fork.
                channel=exp(-((y-.972)/.064)**2)*(.053*sin(a*5-.3*y)+.026*sin(7*a+.4))
                k+=channel
                c=tint(c,1.+2.6*channel)
            loop.append(f.v(centre(y)+radial(a)*k*r,tint(c,k*k),y+.03,sin(a)))
        if prev:f.link(prev,loop)
        else:f.cap(loop,centre(y),c,y+.03,False)
        prev=loop
    f.cap(prev,centre(y+.002),c,y+.032,True)
    return f

def carrier():
    """The last exposed run under a distant leaf cluster.

    A shallow kink, a raised node and a lateral fork. At full size the
    socket and the growing end coincide with the centres of the cuts.
    """
    f=Form()
    wood=(.112,.052,.023)
    def tube(path,n):
        prev=None
        for x,y,z,r in path:
            loop=[]
            for i in range(n):
                a=i*tau/n
                loop.append(f.v(Vector((x,y,z))+radial(a)*r,tint(wood,1-.31*y+.12*cos(a)),y,sin(a)))
            if prev:f.link(prev,loop)
            else:f.cap(loop,(x,y,z),wood,y,False)
            prev=loop
        f.cap(prev,(x,y,z),wood,y,True)
    tube([(0,0,0,1.11),(-1.35,.33,.75,.86),(.89,.688,-.45,.77),
          (1.03,.747,-.53,.64),(0,1,0,.31)],4)
    tube([(.89,.688,-.45,.43),(4.23,.79,-2.3,.29),(7.35,.887,-2.05,.15)],3)
    return f

def normals(mesh,ratio):
    """Smooth across the original quads at their displayed proportions.
    Area weighting after triangulation favours the long segments and
    makes a hard ring across a tight change of curvature. Corner angles
    instead measure how much of each node belongs to a particular quad.
    """
    scale=Vector((ratio,1.,ratio))
    p=[v.co*scale for v in mesh.vertices]
    sums=[Vector() for _ in p]
    for face in mesh.polygons:
        loop=face.vertices[:]
        for j,v in enumerate(loop):
            a=p[loop[(j+1)%len(loop)]]-p[v]
            b=p[loop[j-1]]-p[v]
            sums[v]+=a.cross(b).normalized()*a.angle(b)
    # Convert back to local coordinates. Three applies the inverse
    # transpose of each individual instance to these normals.
    out=[]
    for normal in sums:
        assert normal.length>1.e-8
        out.extend(round(v*32767) for v in (normal*scale).normalized())
    return out

def sample(scene,out=TARGET):
    result={}
    for ob in sorted(scene.objects,key=lambda o:o.name):
        if 'mebae' not in ob:continue
        mesh=ob.data
        mesh.calc_loop_triangles()
        assert all(tri.area>1e-12 for tri in mesh.loop_triangles),ob.name
        col=mesh.color_attributes['Pigment'].data
        uv=mesh.uv_layers['Growth'].data
        table=[None]*len(mesh.vertices)
        for loop in mesh.loops:
            a=tuple(round(v,6) for v in uv[loop.index].uv)
            v=loop.vertex_index
            assert table[v] in (None,a)
            table[v]=a
        part={'p':[round(v,6) for p in mesh.vertices for v in p.co],
              'u':[x for pair in table for x in pair],
              'c':[round(v,5) for point in col for v in point.color[:3]],
              'i':[i for tri in mesh.loop_triangles for i in tri.vertices]}
        if ob['mebae']!='carrier':
            part['n']=normals(mesh,ob.scale.x/ob.scale.y)
        if 'axis' in ob:part['axis']=[round(x,6) for x in ob['axis']]
        print(ob.name,len(mesh.vertices),len(part['i'])//3)
        result[ob['mebae']]=part
    assert len(result)==15
    out.write_text(json.dumps(result,sort_keys=True,separators=(',',':'))+'\n')

def build():
    s=bpy.context.scene
    assert not s.objects
    s.name='芽生え • Young shoots'
    main=bpy.data.collections.new('新芽生え • Tip studies')
    lower=bpy.data.collections.new('通常 • Standard models')
    s.collection.children.link(main);s.collection.children.link(lower)
    lower.hide_render=True;lower.hide_viewport=True
    mat=bpy.data.materials.new('Cortex')
    mat.use_nodes=True
    tree=mat.node_tree
    bsdf=tree.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value=.57
    attr=tree.nodes.new('ShaderNodeVertexColor');attr.layer_name='Pigment';attr.location=(-670,240)
    # Detail in the Blender study is measured on the surface, after
    # correcting for each shoot's unequal radial/longitudinal units.
    def noise(label,scale,loc,freq):
        tex=tree.nodes.new('ShaderNodeTexNoise');tex.label=label
        tex.location=loc;tex.inputs['Scale'].default_value=freq
        tex.inputs['Detail'].default_value=3
        tex.inputs['Distortion'].default_value=.13
        mul=tree.nodes.new('ShaderNodeVectorMath');mul.operation='MULTIPLY'
        mul.inputs[1].default_value=scale
        mul.location=(loc[0]-234,loc[1])
        tree.links.new(uv.outputs['Generated'],mul.inputs[0])
        tree.links.new(mul.outputs[0],tex.inputs[0])
        return tex.outputs['Fac']
    uv=tree.nodes.new('ShaderNodeTexCoord');uv.location=(-1540,0)
    fibre=noise('Fine fibres',(1,9,1),(-968,-51),18.)
    cork=noise('Cork pores',(1,74,1),(-972,-437),8.)
    wash=tree.nodes.new('ShaderNodeMixRGB');wash.location=(-402,338);wash.blend_type='MULTIPLY'
    wash.inputs[0].default_value=.76
    tree.links.new(attr.outputs[0],wash.inputs[1]);tree.links.new(fibre,wash.inputs[2])
    ramp=tree.nodes.new('ShaderNodeValToRGB');ramp.location=(-701,-427)
    ramp.color_ramp.elements[0].position=.66;ramp.color_ramp.elements[1].position=.743
    tree.links.new(cork,ramp.inputs[0])
    colour=tree.nodes.new('ShaderNodeMixRGB');colour.location=(-212,329)
    tree.links.new(ramp.outputs[0],colour.inputs[0]);tree.links.new(wash.outputs[0],colour.inputs[1])
    colour.inputs[2].default_value=(.247,.139,.051,1.)
    tree.links.new(colour.outputs[0],bsdf.inputs['Base Color'])
    bump=tree.nodes.new('ShaderNodeBump');bump.location=(-355,-122)
    bump.inputs['Strength'].default_value=.46;bump.inputs['Distance'].default_value=.00068
    tree.links.new(fibre,bump.inputs['Height'])
    dots=tree.nodes.new('ShaderNodeBump');dots.location=(-143,-242)
    dots.inputs['Strength'].default_value=.45;dots.inputs['Distance'].default_value=.00033
    tree.links.new(ramp.outputs[0],dots.inputs['Height'])
    tree.links.new(bump.outputs['Normal'],dots.inputs['Normal']);tree.links.new(dots.outputs['Normal'],bsdf.inputs['Normal'])
    for j,name in enumerate(TYPES):
        width=[.014,.011,.017,.013,.013,.011][j]
        for small in [False,True]:
            surface,sites=twig(name,small)
            surface.add(name+('Standard' if small else ''),lower if small else main,((j-2.5)*.077,0,0),(width,1,width),sites)
    for j,ob in enumerate(main.objects):
        for frame,which in enumerate([None,0,4,3],1):
            ob.hide_render=which is not None and which!=j
            ob.keyframe_insert(data_path='hide_render',frame=frame)
    carrier().add('carrier',lower,(.42,0,0),(.014,1,.014))
    stalk().add('spur',lower,(.31,0,0),(.021,1,.021))
    stalk(True).add('pedicel',lower,(.36,0,0),(.025,1,.025))
    def place(o,pos,target):
        s.collection.objects.link(o)
        o.location=pos;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
    for frame,name,x,y,size in [(1,'Six shoots',0,.954,.507),(2,'Maple',-.1925,.984,.192),(3,'Pine',.1155,.999,.193),(4,'Cherry',.0385,.978,.171)]:
        d=bpy.data.cameras.new(name)
        d.type='ORTHO';d.ortho_scale=size;d.clip_start=.001
        o=bpy.data.objects.new(name,d)
        place(o,(x+.006,y-.019,.71),(x,y,0))
        s.timeline_markers.new(name,frame=frame).camera=o
        if frame==1:s.camera=o
    for name,pos,en,sz,tint in [('Day',(-.43,1.41,.49),12,.34,(1,.85,.68)),('Fill',(.5,.77,.49),3.2,.71,(.69,.82,1)),('Sun',(.06,1.27,-.24),10,.37,(1,.94,.81))]:
        d=bpy.data.lights.new(name,'AREA')
        d.energy=en;d.size=sz;d.color=tint
        place(bpy.data.objects.new(name,d),pos,(0,.947,0))
    s.world=bpy.data.worlds.new('Leaf shade')
    s.world.color=(.022,.037,.03)
    s.frame_end=4;s.frame_set(1)
    s.render.engine='CYCLES';s.cycles.samples=24;s.cycles.use_denoising=True
    s.render.resolution_x=1680;s.render.resolution_y=1000
    s.render.image_settings.file_format='PNG'
    bpy.data.texts.load(str(HERE/'model.py'),internal=True)
    bpy.context.view_layer.update()
    sample(s)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Mebae.blend'),compress=True)
if __name__=='__main__':build()
