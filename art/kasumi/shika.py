"""鹿 · Sika

A resting skeleton in metres. X runs noseward, Z up, L is +Y. The separate
muscle groups overlap at the shoulder, hip, poll, atlas and tail root. The
game deforms these volumes together, then articulates the joints below them.
All painted values on the point attribute Coat are linear RGB.
"""

from math import cos, exp, pi, sin, sqrt, tau
from functools import lru_cache
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

X, Y, Z = (Vector(a) for a in ((1,0,0), (0,1,0), (0,0,1)))
POLL = Vector((.562, 0, 1.14))
ROOT = Vector((.302, 0, .696))
A = Vector((.846,0,-.533)).normalized()
B = A.cross(Y)
SIDES = ((1,'L'), (-1,'R'))


@lru_cache(None)
def rgb(code):
    def linear(c):
        v = int(c, 16) / 255
        return ((v+.055)/1.055)**2.4 if v > .04045 else v/12.92
    return tuple(linear(code[i:i+2]) for i in (0,2,4))


def mix(a,b,t):
    if isinstance(a,str): a = rgb(a)
    if isinstance(b,str): b = rgb(b)
    f = max(0., min(1., t))
    return tuple(u+(v-u)*f for u,v in zip(a,b))


def gate(a,b,x):
    t = max(0., min(1., (x-a)/(b-a)))
    return t*t*(3-2*t)


def spot(x,r):
    return exp(-(x/r)**2)


def sample(curve,x):
    """Shape-preserving cubic between unevenly spaced muscle sections."""
    n=len(curve)
    if x<=curve[0][0]: return curve[0][1:]
    if x>=curve[-1][0]: return curve[-1][1:]
    k=1
    while curve[k][0]<x: k+=1
    lo,hi=curve[k-1],curve[k]
    dt=hi[0]-lo[0]
    t=(x-lo[0])/dt
    vals=[]
    for i in range(1,len(lo)):
        def slope(a,b):
            return (b[i]-a[i])/(b[0]-a[0])
        def tangent(u,v):
            return 2*u*v/(u+v) if u*v>0 else 0.
        m=slope(lo,hi)
        a=tangent(slope(curve[k-2],lo),m) if k>1 else m
        b=tangent(m,slope(hi,curve[k+1])) if k<n-1 else m
        vals.append(lo[i]+(hi[i]-lo[i])*t*t*(3-2*t)
                    +dt*t*(1-t)*(a*(1-t)-b*t))
    return vals


def stations(curve,steps=2):
    for a,b in zip(curve,curve[1:]):
        for i in range(steps):
            yield a[0]+(b[0]-a[0])*i/steps
    yield curve[-1][0]


def mantle(tree,paint,bsdf):
    """Raised guard hairs over a broken pattern of cream summer markings.

    The coordinate at each vertex stays fixed in the animal's rest frame.
    This also lets an upper leg inherit the adjacent spot across a muscle seam.
    """
    nodes=tree.nodes
    links=tree.links
    def put(socket,v):
        if isinstance(v,bpy.types.NodeSocket):
            links.new(v,socket)
        else:
            socket.default_value=v
    def op(name,*args):
        n=nodes.new('ShaderNodeMath')
        n.operation=name
        for slot,v in zip(n.inputs,args):
            put(slot,v)
        return n.outputs[0]
    def scale(a,b):
        return op('MULTIPLY',a,b)
    def plus(a,b):
        return op('ADD',a,b)
    def sub(a,b):
        return op('SUBTRACT',a,b)
    def smooth(x,lo,hi):
        n=nodes.new('ShaderNodeMapRange')
        n.interpolation_type='SMOOTHSTEP'
        for slot,v in zip(n.inputs,(x,lo,hi)):
            put(slot,v)
        return n.outputs[0]
    p=nodes.new('ShaderNodeTexCoord').outputs['Object']
    warp=nodes.new('ShaderNodeVectorMath')
    warp.operation='MULTIPLY'
    put(warp.inputs[0],p)
    put(warp.inputs[1],(102.,415.,670.))
    grain=nodes.new('ShaderNodeTexNoise')
    grain.label='Short fawn guard coat'
    put(grain.inputs[0],warp.outputs[0])
    put(grain.inputs['Scale'],1.)
    put(grain.inputs['Detail'],2.)
    bump=nodes.new('ShaderNodeBump')
    put(bump.inputs['Height'],grain.outputs[0])
    put(bump.inputs['Strength'],.38)
    put(bump.inputs['Distance'],.00155)
    put(bsdf.inputs['Normal'],bump.outputs[0])

    xyz=nodes.new('ShaderNodeSeparateXYZ')
    put(xyz.inputs[0],p)
    x,y,z=xyz.outputs
    h=sub(z,scale(.24,scale(x,x)))
    def sine(rate,value):
        return op('SINE',scale(rate,value))
    outer=smooth(op('ABSOLUTE',y),.025,.085)
    ends=sub(1,smooth(op('ABSOLUTE',x),.328,.41))
    flank=scale(smooth(h,.447,.568),sub(1,smooth(h,.77,.826)))
    v=plus(scale(19,h),scale(.13,op('SINE',plus(scale(21,x),scale(2,h)))))
    row=op('FLOOR',v)
    u=plus(plus(scale(13.5,x),scale(.092,op('SINE',plus(scale(38,h),scale(4,x))))),
           scale(.5,op('MODULO',row,2)))
    r=plus(plus(scale(1.127,op('FLOOR',u)),scale(3.739,row)),
           scale(2.342,op('GREATER_THAN',y,0)))
    a=scale(1.28,sub(op('FRACT',u),plus(.5,scale(.21,sine(19.7,r)))))
    b=sub(op('FRACT',v),plus(.5,scale(.171,sine(35.7,r))))
    dist=op('SQRT',plus(scale(a,a),scale(b,b)))
    rad=plus(.223,scale(.067,sine(7.1,r)))
    fuzz=scale(.121,sub(grain.outputs[0],.5))
    inside=sub(1,smooth(plus(dist,fuzz),sub(rad,.07),plus(rad,.04)))
    keep=smooth(sine(17.03,r),-.995,-.738)
    mask=scale(scale(outer,ends),scale(flank,scale(keep,inside)))
    summer=nodes.new('ShaderNodeMixRGB')
    summer.label='Summer coat'
    put(summer.inputs[0],scale(mask,.95))
    put(summer.inputs[1],paint.outputs[0])
    put(summer.inputs[2],(.875,.697,.472,1))
    overlay=nodes.new('ShaderNodeVectorMath')
    overlay.operation='SCALE'
    overlay.label='Fine hair variation'
    put(overlay.inputs[0],summer.outputs[0])
    put(overlay.inputs['Scale'],plus(.55,scale(.9,grain.outputs[0])))
    put(bsdf.inputs['Base Color'],overlay.outputs[0])

    # Keep the editable material readable in the node editor.
    rank={}
    def distance(n):
        if n not in rank:
            rank[n]=1+max((distance(link.from_node) for slot in n.inputs
                          for link in slot.links),default=-1)
        return rank[n]
    columns={}
    for n in nodes:
        columns.setdefault(distance(n),[]).append(n)
    for i,column in columns.items():
        for j,n in enumerate(column):
            n.location=((i-rank[bsdf])*236,320-j*452)
            if n.type=='MATH':
                n.hide=True


def palette():
    mats={}
    for name,base,rough in (
        ('Coat','ae6237',.70), ('Hoof','382e27',.36), ('Antler','84522b',.58),
        ('Eye','2e1b11',.18), ('Glint','fff6dc',.14), ('Nose','2c211f',.30),
        ('Lash','301e17',.74)):
        label='Kasumi • '+name
        mat=bpy.data.materials.new(label)
        # The material name can acquire a .001 suffix after a rebuild.
        mat['shika']=name
        mat.diffuse_color=(*rgb(base),1)
        mat.roughness=rough
        mat.use_nodes=True
        tree=mat.node_tree
        bsdf=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
        paint=tree.nodes.new('ShaderNodeVertexColor')
        paint.layer_name='Coat'
        paint.location=(-470,180)
        tree.links.new(paint.outputs['Color'],bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value=rough
        if name=='Glint':
            bsdf.inputs['Emission Color'].default_value=(1,.98,.87,1)
            bsdf.inputs['Emission Strength'].default_value=1.7
        if name=='Coat':
            bsdf.inputs['Sheen Weight'].default_value=.135
            bsdf.inputs['Sheen Tint'].default_value=(.57,.33,.17,1)
            bsdf.inputs['Specular IOR Level'].default_value=.29
            mantle(tree,paint,bsdf)
        if name in ('Nose','Hoof','Antler'):
            coords=tree.nodes.new('ShaderNodeTexCoord')
            coords.location=(-930,-250)
            noise=tree.nodes.new('ShaderNodeTexNoise')
            noise.location=(-650,-210)
            noise.inputs['Scale'].default_value=560 if name=='Nose' else 310
            noise.inputs['Detail'].default_value=1.8
            bump=tree.nodes.new('ShaderNodeBump')
            bump.location=(-370,-210)
            bump.inputs['Distance'].default_value=.00057
            bump.inputs['Strength'].default_value=.54
            tree.links.new(coords.outputs['Object'],noise.inputs[0])
            tree.links.new(noise.outputs[0],bump.inputs['Height'])
            tree.links.new(bump.outputs[0],bsdf.inputs['Normal'])
        mats[name]=mat
    return mats


class Skin:
    """Profile lofts with common winding and point colour, no operators."""
    def __init__(self,group,mats):
        self.group=group
        self.mats=mats
        self.clear()

    def clear(self):
        self.v=[]
        self.colors=[]
        self.faces=[]
        self.index=[]
        self.used={}

    def vtx(self,pos,tint):
        i=len(self.v)
        self.v.append(tuple(pos))
        self.colors.append(rgb(tint) if isinstance(tint,str) else tint)
        return i

    def face(self,f,mat='Coat',reverse=False):
        self.faces.append(tuple(reversed(f)) if reverse else tuple(f))
        self.index.append(self.used.setdefault(mat,len(self.used)))

    def band(self,a,b,mat='Coat',reverse=False):
        assert len(a)==len(b)
        for i in range(len(a)):
            self.face((a[i-1],a[i],b[i],b[i-1]),mat,reverse)

    def close(self,ring,mat='Coat',reverse=False):
        self.face(ring,mat,reverse)

    def loft(self,rings,mat='Coat',reverse=False):
        r=rings[0]
        self.close(r,mat,not reverse)
        for s in rings[1:]:
            self.band(r,s,mat,reverse)
            r=s
        self.close(r,mat,reverse)

    def tube(self,centers,radii,colors,mat='Coat',n=7,ref=Y,relief=0.):
        points=[Vector(p) for p in centers]
        rings=[]
        across=ref
        for i,p in enumerate(points):
            axis=(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
            if abs(axis.dot(across))>.98:
                across=Z if abs(axis.z)<.92 else X
            up=axis.cross(across).normalized()
            across=up.cross(axis)
            tint=colors[i] if isinstance(colors,list) else colors
            ring=[]
            for j in range(n):
                a=tau*j/n
                r=radii[i]*(1+relief*sin(a*4+.13*i))
                c=mix(tint,'2e1b12',relief*(1+cos(a*4+.13*i))*1.3)
                ring.append(self.vtx(p+r*(across*cos(a)+up*sin(a)),c))
            rings.append(ring)
        self.loft(rings,mat)

    def finish(self,name):
        m=bpy.data.meshes.new(name)
        m.from_pydata(self.v,[],self.faces)
        for key in self.used:
            m.materials.append(self.mats[key])
        m.polygons.foreach_set('material_index',self.index)
        m.polygons.foreach_set('use_smooth',[True]*len(self.index))
        color=m.color_attributes.new(name='Coat',type='FLOAT_COLOR',domain='POINT')
        color.data.foreach_set('color',[v for c in self.colors for v in (*c,1.)])
        m.color_attributes.active_color=color
        m.update()
        obj=bpy.data.objects.new(name,m)
        self.group.objects.link(obj)
        self.clear()
        return obj


def trunk(s):
    # Stations along the spine. Upper contour, brisket, and rib width.
    shape=[
        (-.509,.685,.64,.029),(-.498,.738,.576,.073),
        (-.479,.77,.538,.091),(-.454,.792,.517,.113),
        (-.399,.817,.494,.138),(-.337,.82,.483,.15),
        (-.246,.811,.47,.142),(-.174,.803,.468,.139),
        (-.088,.799,.449,.155),(.026,.808,.433,.169),
        (.105,.821,.421,.164),(.177,.842,.426,.152),
        (.249,.859,.436,.14),(.313,.868,.452,.127),
        (.365,.864,.48,.115),(.417,.83,.527,.093),
        (.449,.769,.579,.059),(.456,.718,.613,.021)]
    out=[]
    for x in stations(shape):
        high,low,width=sample(shape,x)
        ring=[]
        for j in range(44):
            a=tau*j/44
            q=sin(a)
            # Broad upper ribs approaching the narrow breastbone.
            y=cos(a)*width*(1+.097*q-.055*spot(q-.83,.17))
            z=(low+high+(high-low)*q)*.5
            u=x+.004*sin(2*a)*spot(x+.118,.14)
            # Chestnut saddling over the flanks, pale belly hair and rump.
            c=hide(u,z)
            c=mix(c,'733921',.74*gate(.54,.99,q))
            c=mix(c,'4a2c22',.86*spot(y,.016)*gate(.85,.98,q))
            c=mix(c,'e1ad75',.52*gate(-.18,-.69,q))
            c=mix(c,'f4e4c8',gate(-.57,-.93,q)*gate(.37,.17,abs(x)))
            # The curved black crescent outlines the contrasting caudal mirror.
            rim=mirror(u,z)
            c=mix(c,'30211e',gate(.024,.002,rim))
            c=mix(c,'f5e8d0',gate(-.001,-.021,rim))
            ring.append(s.vtx((u,y,z),c))
        out.append(ring)
    s.loft(out)
    s.finish('Body • barrel, withers and rump')


def hide(x,z):
    c=mix('874727','b06430',.53+.41*spot(x+.015,.337))
    c=mix(c,'724222',.69*gate(.19,.47,x))
    c=mix(c,'572f1c',.49*gate(.697,.865,z))
    return c


def mirror(x,z):
    return x+.421+2.52*(z-.579)**2


def neck(s):
    # Coordinates along the cervical axis. Negative t faces the chest.
    axis=(POLL-ROOT).normalized()
    back=axis.cross(Y)
    shape=[
        (-.097,.098,-.082,.077),(-.032,.147,-.124,.111),
        (.024,.156,-.137,.119),(.097,.152,-.134,.115),
        (.192,.124,-.114,.103),(.273,.104,-.102,.086),
        (.354,.093,-.086,.074),(.418,.08,-.082,.065),
        (.471,.072,-.096,.064),(.516,.059,-.069,.057),
        (.548,.024,-.029,.032)]
    out=[]
    for u in stations(shape):
        hi,lo,w=sample(shape,u)
        ring=[]
        for j in range(28):
            a=tau*j/28
            q=sin(a)
            t=(hi+lo+(hi-lo)*q)*.5
            v=w*cos(a)*(1+.096*q)
            # Throat bib, clipped nape, and a shallow groove above the breast.
            t+=.012*gate(.87,1,q)*spot(u-.19,.145)
            t-=.009*gate(-.81,-1,q)*spot(u-.175,.139)
            c=mix('9d5630','805338',gate(.025,.29,u))
            c=mix(c,'ce9560',.73*gate(-.05,-.82,q))
            c=mix(c,'f7e6c9',gate(-.38,-.91,q)*gate(.257,.449,u))
            c=mix(c,'553221',.76*gate(.27,1,q))
            c=mix(c,'3f2b22',.66*gate(.83,.98,q))
            c=mix(c,'503321',.28*spot(q+.39,.155)*spot(u-.21,.16))
            p=ROOT+u*axis+t*back+v*Y
            c=mix(hide(p.x,p.z),c,gate(.089,.234,u))
            ring.append(s.vtx(p,c))
        out.append(ring)
    s.loft(out)
    s.finish('Neck • throat and mane')


def tail(s):
    path=[
        ((-.445,0,.746),.031,.029),((-.478,0,.749),.038,.034),
        ((-.51,.001,.726),.043,.031),((-.533,.002,.691),.045,.028),
        ((-.548,.004,.655),.047,.023),((-.556,.007,.619),.042,.017),
        ((-.565,.009,.596),.031,.012),((-.574,.01,.58),.015,.007),
        ((-.579,.012,.575),.003,.002)]
    rings=[]
    for i,(p,w,d) in enumerate(path):
        h=Vector(path[min(i+1,len(path)-1)][0])-Vector(path[max(i-1,0)][0])
        inside=h.cross(Y).normalized()
        ring=[]
        for j in range(18):
            a=tau*j/18
            c=mix('f5ecda','4c3224',gate(-.48,-.88,sin(a))*(1-gate(4,8,i)))
            c=mix(c,'241917',.72*gate(-.79,-1,sin(a))*(1-gate(4,8,i)))
            ring.append(s.vtx(Vector(p)+w*cos(a)*Y+d*sin(a)*inside,c))
        rings.append(ring)
    s.loft(rings)
    s.finish('Tail • dark dorsal stripe')


def legs(s):
    # Z, X, lateral offset, half breadth fore-aft, half breadth across.
    fore=[
        (.038,.337,.09,.019,.016),(.057,.333,.09,.024,.022),
        (.081,.323,.09,.022,.021),(.103,.321,.09,.024,.021),
        (.134,.323,.09,.017,.015),(.219,.324,.09,.017,.015),
        (.259,.324,.09,.019,.017),(.291,.322,.09,.024,.021),
        (.314,.313,.09,.025,.02),(.345,.313,.09,.022,.018),
        (.419,.304,.091,.033,.026),(.47,.287,.09,.055,.04),
        (.511,.284,.088,.068,.047),(.556,.297,.083,.074,.051),
        (.627,.305,.07,.086,.064),(.684,.309,.067,.082,.069),
        (.747,.289,.059,.072,.061),(.796,.252,.05,.062,.043),
        (.822,.24,.046,.023,.016)]
    hind=[
        (.038,-.334,.09,.017,.017),(.058,-.336,.09,.024,.02),
        (.078,-.343,.09,.021,.019),(.102,-.346,.09,.023,.021),
        (.131,-.358,.09,.019,.016),(.221,-.393,.09,.017,.015),
        (.271,-.409,.09,.022,.019),(.299,-.414,.09,.031,.023),
        (.329,-.399,.09,.034,.026),(.364,-.361,.089,.039,.032),
        (.418,-.324,.089,.062,.048),(.477,-.297,.088,.092,.061),
        (.528,-.309,.081,.121,.073),(.574,-.337,.08,.128,.075),
        (.651,-.349,.076,.14,.081),(.713,-.344,.063,.125,.083),
        (.758,-.348,.047,.103,.071),(.787,-.366,.034,.068,.045),
        (.805,-.351,.043,.029,.023)]
    for name,shape,is_front in [('Fore',fore,True),('Hind',hind,False)]:
        for side,lr in SIDES:
            rings=[]
            for z in stations(shape):
                x,y,w,d=sample(shape,z)
                ring=[]
                for j in range(18):
                    a=tau*j/18
                    q=side*sin(a)
                    outer=gate(-.6,.52,q)
                    c=mix('e5ccab','98613d',.19+.81*outer)
                    c=mix(c,'86492a' if is_front else 'ab6033',gate(.338,.6,z)*(.24+.76*outer))
                    c=mix(c,'5a3828',.45*gate(.39,.11,z))
                    c=mix(c,'312520',.63*gate(.083,.049,z))
                    c=mix(c,'533421',spot(z-.294,.035)*.29*outer)
                    c=mix(c,'eed6b8',gate(-.17,-.69,q)*gate(.08,.28,z))
                    c=mix(c,hide(x+w*cos(a),z),gate(.486,.624,z))
                    if not is_front:
                        c=mix(c,'fff0d3',gate(.28,-.72,q)*gate(.33,.59,z)*gate(.1,-.81,cos(a)))
                        rim=mirror(x+w*cos(a),z)
                        c=mix(c,'30211e',gate(.024,.002,rim))
                        c=mix(c,'f5e8d0',gate(-.001,-.021,rim))
                    muscle=.004*spot(z-.513,.095)*cos(3*a)
                    ring.append(s.vtx((x+w*cos(a),side*y+(d+muscle)*sin(a),z),c))
                rings.append(ring)
            s.loft(rings)
            # Horn walls curl around paired, slightly splayed toes. The rear
            # dewclaws sit just below the fetlock, above the bearing surface.
            center=.34 if is_front else -.33
            for split in (-1,1):
                rings=[]
                for z,x,length,width,gap in ((0,.001,.036,.012,.013),(.006,.002,.039,.013,.014),
                   (.019,.001,.036,.012,.0135),(.035,-.001,.03,.012,.012),
                   (.046,-.005,.026,.011,.011),(.055,-.009,.018,.01,.01)):
                    ring=[]
                    for j in range(12):
                        a=tau*j/12
                        q=cos(a)
                        c=mix('251f1e','574737',.36+.31*cos(3*a)+.21*sin(111*z))
                        c=mix(c,'1c1716',gate(.005,-.006,sin(a)*split*.01))
                        ring.append(s.vtx((center+x+length*q,.09*side+split*(gap+.002*q)
                                     +width*sin(a)*(1-.38*q),z+.003*gate(.6,1,q)),c))
                    rings.append(ring)
                s.loft(rings,'Hoof')
                y=side*.09+split*.012
                s.tube([(center-.032,y,.089),(center-.037,y,.073),(center-.04,y,.063)],
                       [.006,.005,.001],'332820','Hoof',6)
            s.finish(name+'.'+lr+' • cannon, fetlock and cloven hoof')


# Skull, antorbital fossa, muzzle and the angle of the lower jaw, measured
# along the slightly downward axis of the face. The same profile supports
# eyelids, tear duct, lip line and raised bridge. Coordinates are metres.
SKULL=[
    (-.058,.023,-.02,.019),(-.044,.053,-.052,.04),(-.012,.075,-.087,.067),
    (.019,.08,-.10,.073),(.058,.076,-.119,.079),(.086,.072,-.119,.081),
    (.113,.064,-.109,.075),(.138,.055,-.104,.066),(.159,.045,-.097,.053),
    (.19,.036,-.09,.044),(.232,.034,-.081,.039),(.263,.036,-.073,.039),
    (.282,.03,-.071,.04),(.299,.014,-.065,.037),(.313,-.003,-.055,.03),
    (.317,-.022,-.047,.015)]


def head_pt(u,v,t):
    return POLL+u*A+v*Y+t*B


def breadth(u,t):
    high,low,r=sample(SKULL,u)
    q=(2*t-high-low)/(high-low)
    socket=spot(u-.113,.022)*spot(t-.014,.017)
    brow=spot(u-.096,.028)*spot(t-.036,.012)
    cheek=spot(u-.089,.042)*spot(t+.037,.026)
    ridge=spot(u-.166,.047)*spot(t+.028,.024)
    return max(.002,r*sqrt(max(0.,1-q*q))*(1+.048*q)
               +(.005*brow-.008*socket+.004*cheek-.003*ridge)*gate(.985,.53,abs(q)))


def head_color(u,t,v,q):
    c=mix('875536','b47241',.56*spot(u-.098,.058))
    c=mix(c,'62412e',.68*gate(.24,.86,q))
    c=mix(c,'5a3930',.75*spot(v,.029)*gate(.32,.72,q))
    c=mix(c,'6f4125',.48*spot(u-.245,.055)*spot(t-.006,.02))
    # The cheek is paler below the orbit, the jaw and throat nearly cream.
    c=mix(c,'dba76e',.69*spot(t+.052,.028)*spot(u-.093,.07))
    c=mix(c,'edd1a4',gate(-.60,-1,q)*gate(.16,.078,u))
    c=mix(c,'f9ecd7',gate(-.29,-.83,q)*gate(.186,.248,u))
    c=mix(c,'edd4ae',gate(.212,.278,u)*gate(.005,-.027,t))
    c=mix(c,'633519',.37*spot(t+.019,.008)*spot(u-.166,.026))
    c=mix(c,'e8c590',.85*spot(t-.009,.014)*spot(u-.154,.028))
    c=mix(c,'c89767',.62*spot(t-.028,.022)*spot(u-.093,.046))
    c=mix(c,'654536',.66*gate(.28,.315,u)*gate(-.045,-.015,t))
    return c


def skull(s):
    rings=[]
    for u in stations(SKULL):
        hi,lo,_=sample(SKULL,u)
        ring=[]
        for j in range(40):
            a=j*tau/40
            q=sin(a)
            t=(hi+lo+(hi-lo)*q)*.5
            v=0. if abs(cos(a))<.00001 else (1 if cos(a)>0 else -1)*breadth(u,t)
            ring.append(s.vtx(head_pt(u,v,t),head_color(u,t,v,q)))
        rings.append(ring)
    s.loft(rings)


def eyes(s):
    # The globe sits on the side of the skull. Lids climb the corneal dome
    # and curl back into the light fur underneath the orbit.
    for side,lr in SIDES:
        def local(u,t,p=0):
            return head_pt(u,side*(breadth(u,t)+p),t)
        def cornea(u,t):
            # The iris, duct and lashes share this tangent plane.
            return head_pt(u,side*(.085-.31*(u-.113)-.30*(t-.014)),t)
        def lid(a,r):
            x=cos(a)
            d=sin(a)
            # Nose-side canthus slopes down toward the tear gland.
            u=.113+.023*r*x
            t=.014+(.0157 if d>=0 else .012)*d*(1-.15*x*x)*r-.003*r*x
            return u,t

        n=28
        rows=[]
        for r in (.09,.23,.40,.54,.69,.79,.89,1.,1.08,1.17,1.27,1.47,1.82,2.2):
            ring=[]
            for i in range(n):
                a=tau*i/n
                x,d=cos(a),sin(a)
                u,t=lid(a,r)
                if r<=1.:
                    # Subtle horizontal pupil in a warm umber iris.
                    iris=sqrt((r*x*.85)**2+(r*d*1.47)**2)
                    tint=mix('0d0d10','764422',gate(.48,.63,iris))
                    tint=mix(tint,'130e0e',gate(.63,.98,r))
                    tint=mix(tint,'291719',.69*gate(-.04,.61,d))
                    tint=mix(tint,'473e39',.45*spot(r*x+.22,.72)*spot(r*d-.31,.15))
                    pt=cornea(u,t)-side*Y*.009*r*r
                else:
                    edge=cornea(u,t)-side*Y*(.0084 if r<1.12 else .0078)
                    pt=edge.lerp(local(u,t,.001 if r<=1.82 else -.004),gate(1.15,1.64,r))
                    ivory=mix('f7dfbd','c49766',gate(-.28,.23,d))
                    tint=mix('291b19',ivory,gate(1.12,1.42,r))
                    hi,lo,_=sample(SKULL,u)
                    tint=mix(tint,head_color(u,t,.07,(2*t-hi-lo)/(hi-lo)),gate(1.34,1.94,r))
                    if d>.42 and r<=1.27:
                        tint=mix(tint,'39231d',.78)
                ring.append(s.vtx(pt,tint))
            if not rows:
                s.close(ring,'Eye',side==1)
            else:
                s.band(rows[-1],ring,'Eye' if r<=1. else 'Lash' if r<=1.17 else 'Coat',side==-1)
            rows.append(ring)
        # Crescent tear track, fine hairs along the top lid and catchlights.
        s.tube([local(.133,.009,.007),local(.138,.006,.006),
                local(.144,.003,.004),local(.152,.000,.002),
                local(.16,-.002,0)],[.0027,.0035,.004,.0024,.0002],
               ['211a18','241611','4c2b1a','855637','906146'],'Lash')
        for j in range(9):
            a=.92+j*.215
            u,t=lid(a,1.07)
            p=cornea(u,t)-Y*side*.0084
            s.tube([p,p+Y*side*.004+Z*.001,p+Y*side*.007+Z*.003-X*(.001+.00038*j)],
                   [.00073,.00055,.00006],'211916','Lash',4,ref=X)
        for u,t,size in ((.111,.019,.0023),(.118,.017,.00085)):
            p=cornea(u,t)
            s.tube([p-side*Y*.003,p,p+side*.0016*Y],
                   [size*.8,size,size*.52],'fff7e8','Glint',8,ref=Z)


def muzzle(s):
    # Bare nose leather, a faint central groove and two turned nostril rims.
    leather=[(.275,.019,-.008,.019),(.286,.031,-.014,.032),
             (.301,.03,-.023,.037),(.314,.024,-.026,.036),
             (.322,.014,-.024,.029),(.326,.007,-.021,.018),
             (.328,-.001,-.016,.009)]
    rings=[]
    for u in stations(leather):
        hi,lo,w=sample(leather,u)
        ring=[]
        for j in range(28):
            a=tau*j/28
            q=sin(a)
            v=w*cos(a)*(1+.141*q)
            t=(hi+lo+(hi-lo)*q)*.5
            c=mix('1c181a','403530',.78*gate(-.12,.92,q))
            c=mix(c,'0c0909',.72*spot(v,.005)*gate(.017,-.016,t))
            ring.append(s.vtx(head_pt(u-.0022*spot(v,.005),v,t),c))
        rings.append(ring)
    s.loft(rings,'Nose')
    for side,_ in SIDES:
        rings=[]
        for r in (.3,.63,.81,.94,1.06,1.3):
            ring=[]
            for j in range(18):
                a=tau*j/18
                x=cos(a)*r
                q=sin(a)*r
                delta=.001+.0031*spot(r-.99,.21)-.002*gate(1,1.3,r)
                u=.315+.0088*x-.0027*q-.002*x*x
                t=.004+.0075*q-.004*x*x-.003*x
                hi,lo,w=sample(leather,u)
                level=(2*t-hi-lo)/(hi-lo)
                v=w*sqrt(max(0,1-level*level))*(1+.141*level)+delta
                c=mix('050506','51443e',gate(.74,1.04,r))
                c=mix(c,'261f1e',gate(1.,1.22,r))
                ring.append(s.vtx(head_pt(u,v*side,t),c))
            if not rings: s.close(ring,'Nose',side==-1)
            else: s.band(rings[-1],ring,'Nose',side==1)
            rings.append(ring)
        # Lip line descends at the corner and curves back to the nose.
        path=[]
        for u,t in [(.213,-.033),(.219,-.036),(.234,-.037),(.26,-.036),
                    (.288,-.036),(.304,-.036),(.313,-.034),(.317,-.032)]:
            path.append(head_pt(u,side*breadth(u,t),t))
        path[-1]=head_pt(.318,.014*side,-.032)
        path.append(head_pt(.319,.001*side,-.032))
        s.tube(path,[.0004,.0011,.0016,.0019,.002,.0023,.0024,.0027,.0028],
               ['98613f','5f3b2c','37211c','39251f','38261f','221918','211919','241d18','201918'],'Lash',6)
        for i in range(6):
            u=.241+.008*i+.0021*cos(9*i)
            t=-.023+.003*(i%3)+.0016*sin(7*i)
            p=head_pt(u,side*breadth(u,t),t)
            s.tube([p,p+.0015*Y*side,p+.021*Y*side+A*(.004*i)-B*(.007+.003*(i%2))],
                   [.00068,.00026,.00004],['8a6548','b29173','d2b092'],'Lash',4,ref=X)
    s.tube([head_pt(.322,0,-.022),head_pt(.319,0,-.027),head_pt(.319,0,-.033)],
           [.0024,.0016,.0022],'161212','Nose',7)


def ears(s):
    # A shell with a pale concave pinna, darker rim, rolled root and tufted
    # inner edge. The ears are asymmetrical so the alert pose has a direction.
    shell=[(0.,.018,.016,.0),(.15,.025,.022,.014),(.34,.036,.024,.022),
           (.54,.039,.019,.024),(.72,.033,.016,.018),(.9,.016,.008,.008),
           (1.,.002,.001,.0)]
    for side,lr in SIDES:
        origin=Vector((.54,side*.049,1.164))
        tip=Vector((.483 if side==1 else .456,side*.199,1.274 if side==1 else 1.29))
        axis=(tip-origin).normalized()
        front=Vector((1.,.34*side,-.137 if side==1 else -.296))
        across=front.cross(axis).normalized()
        inner=axis.cross(across)
        def pt(u,a):
            w,d,notch=sample(shell,u)
            q=sin(a)
            t=cos(a)
            fold=d*q-notch*gate(.0,.67,q)*spot(t,.66)
            center=origin.lerp(tip,u)+Z*(.007*sin(pi*u))-.014*X*sin(pi*u)
            return center+across*(w*t)+inner*fold
        rings=[]
        for u in stations(shell,3):
            ring=[]
            for j in range(32):
                a=tau*j/32
                q=sin(a)
                t=cos(a)
                c=mix('945935','845536',.57+.4*t*side)
                c=mix(c,'37241c',gate(-.47,.13,q))
                c=mix(c,'eddbbb',gate(.21,.53,q))
                c=mix(c,'826553',.92*spot(u-.343,.304)*gate(.44,.93,q))
                c=mix(c,'46362b',.68*spot(u-.194,.185)*spot(t,.249))
                c=mix(c,'37231d',gate(.814,.99,u))
                ring.append(s.vtx(pt(u,a),c))
            rings.append(ring)
        s.loft(rings)
        # Guard hairs lean into the bowl from the longer edges.
        for j in range(14):
            u=.18+j*.042
            a=.47+.16*sin(j*2.1) if j%2 else pi-.48-.16*cos(j*2.1)
            start=pt(u,a)
            direction=1 if j%2 else -1
            end=start+.007*inner+.01*axis-direction*across*(.008+.006*sin(1.72*j))
            s.tube([start-.004*inner,start,(start+end)*.5,end],
                   [.001,.00084,.00051,.00004],['94745d','c8a37f','e9cfa5','f1dab8'],'Coat',4)
        s.finish('Head.Ear.'+lr+' • pinna')


def antlers(s):
    for side,lr in SIDES:
        def tine(path,n=10):
            points=[]
            widths=[]
            colors=[]
            for i,(x,v,z,r) in enumerate(path):
                t=i/(len(path)-1)
                p=Vector((x,v*side,z))
                p+=Vector((-.013,.014*side,-.009))*gate(1.195,1.54,z)*(1 if side<0 else -.5)
                points.append(p)
                widths.append(r)
                c=mix('714428','aa7448',gate(.02,.74,t))
                c=mix(c,'e4caa4',gate(.59,1,t))
                colors.append(c)
            s.tube(points,widths,colors,'Antler',n,relief=.081)
        # Pedicle, coronet, sweep and terminal tine.
        tine([(.571,.037,1.159,.024),(.576,.042,1.191,.026),
              (.578,.046,1.206,.021),(.577,.048,1.209,.026),
              (.576,.049,1.216,.027),(.575,.05,1.221,.021),
              (.572,.052,1.235,.021),(.568,.056,1.251,.023),
              (.558,.063,1.269,.021),(.548,.074,1.287,.017),
              (.532,.09,1.31,.016),(.503,.113,1.337,.0155),
              (.477,.13,1.365,.016),(.457,.142,1.391,.013),
              (.439,.153,1.418,.012),(.427,.164,1.441,.013),
              (.405,.173,1.473,.0097),(.39,.181,1.5,.0078),
              (.38,.186,1.527,.005),(.377,.187,1.548,.001)],12)
        # Brow, second point, and the smaller forward projection at the fork.
        tine([(.562,.055,1.245,.017),(.577,.062,1.255,.016),
              (.594,.067,1.27,.012),(.611,.069,1.293,.0095),
              (.627,.072,1.318,.007),(.633,.073,1.339,.002),
              (.634,.073,1.342,.0008)])
        tine([(.477,.128,1.359,.014),(.477,.135,1.377,.013),
              (.477,.14,1.401,.0105),(.484,.142,1.426,.009),
              (.497,.141,1.451,.007),(.511,.138,1.477,.0035),
              (.516,.136,1.483,.001)])
        tine([(.427,.161,1.438,.012),(.427,.168,1.454,.011),
              (.432,.17,1.476,.008),(.44,.17,1.495,.005),
              (.452,.168,1.516,.001)],8)
        for j in range(9):
            a=j*tau/9
            pos=Vector((.577,.049*side,1.212))+.024*(X*cos(a)+Y*sin(a))
            s.tube([pos-.004*Z,pos,pos+.006*Z],[.003,.004,.002],'815b3d','Antler',5)
        s.finish('Antler.'+lr+' • coronet and four points')


def soften_joints(group):
    """Continue the contour normals across the moving shoulder seams.

    Interpolate the opposing surface's vertex normals within a narrow
    strip on each side. This preserves the rounded silhouette when the
    animal is still while leaving separate meshes for skinning.
    """
    meshes={ob.name.split(' • ')[0]:ob.data for ob in group.objects
            if ob.type=='MESH' and ob.name.startswith(('Body','Neck','Fore','Hind','Head •'))}
    samples={}
    for name,mesh in meshes.items():
        vertices=[v.co.copy() for v in mesh.vertices]
        normals=[v.normal.copy() for v in mesh.vertices]
        triangles=[list(tri.vertices) for tri in mesh.loop_triangles]
        tree=BVHTree.FromPolygons(vertices,triangles,all_triangles=True)
        samples[name]=(tree,triangles,vertices,normals)
    joints=[('Body',k,.061) for k in meshes if k.startswith(('Fore','Hind'))]
    joints.extend([('Neck','Body',.075),('Head','Neck',.033)])
    for name,mesh in meshes.items():
        _,_,pts,normals=samples[name]
        result=[n.copy() for n in normals]
        for a,b,r in joints:
            if name not in (a,b): continue
            tree,tris,v,n=samples[b if name==a else a]
            for i,p in enumerate(pts):
                hit,_,j,gap=tree.find_nearest(p,r)
                if hit is None: continue
                # Barycentric interpolation of the coat direction.
                u,w,k=tris[j]
                wu=(v[w]-hit).cross(v[k]-hit).length
                ww=(v[k]-hit).cross(v[u]-hit).length
                wk=(v[u]-hit).cross(v[w]-hit).length
                neighbor=(wu*n[u]+ww*n[w]+wk*n[k]).normalized()
                amount=.5*gate(r,0,gap)*gate(-.48,.31,normals[i].dot(neighbor))
                result[i]=result[i].lerp(neighbor,amount).normalized()
        mesh.normals_split_custom_set_from_vertices(result)
        mesh.update()


def build(group):
    s=Skin(group,palette())
    trunk(s)
    neck(s)
    legs(s)
    tail(s)
    skull(s)
    eyes(s)
    muzzle(s)
    s.finish('Head • skull, jaw and eyes')
    ears(s)
    antlers(s)
    soften_joints(group)
    return group
