"""商店街 • street-facing Blender collections, in metres. Shop fronts face +Y."""
from pathlib import Path
from math import sin, cos, pi, tau, sqrt
from mathutils import Vector
from runpy import run_path
from random import Random
import bpy

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1]/'public/assets/models/shoten'
kit = run_path(str(HERE.parent/'machikado/build.py'))
Workshop, bake = kit['Workshop'], kit['bake']
closeup=False
curves=run_path(str(HERE/'curves.py'))
Counter=curves['counter_workshop'](Workshop)
strip, tag = kit['strip'], kit['tag']


def turned(m,x,y,z,profile,n=10,caps=True):
    if closeup and w.stock:
        w.spin(m,x,y,z,profile,n,caps)
    else:
        kit['turned'](m,x,y,z,profile,n,caps)

# Entrance centres, sill, face setback. Same coordinates as shoten.ts.
ROOMS = [
    ('tsukemono', .03, .68, .21), ('ko',-1.35,.41,.095),
    ('fude',1.32,.28,.13), ('tofu',1.74,.79,.28),
    ('tatami',-.41,.16,.46), ('engawa',.28,.21,.56),
    ('uoya',-1.82,.72,.36), ('game',.02,.11,.25),
    ('sentaku',1.48,.52,.11), ('jun',-1.52,.68,.17),
    ('men',1.37,.81,.29), ('manju',-.85,.59,.14),
]

def palette():
    global brass,ink,cord,steel,ash,soot,ivory,celadon,denim,glass,berry,felt,cane,sea,pork
    # Share the display light sampler and surface families with the adjoining shops.
    state=kit['palette'].__globals__
    state['w'],state['box']=w,box
    state['sources'].clear()
    kit['palette']()
    for key,value in state.items():
        if isinstance(value,bpy.types.Material):
            globals()[key]=value
    def paint(name,tint,rough=.5,metal=.03,power=.22):
        return w.paint(name,tint,rough,metal,power)
    ink=paint('Sumi','201e25',.69)
    cord=paint('Hemp','e8b975',.74)
    steel=paint('Nickel','a2acaf',.21,.74)
    ash=paint('Weathered timber','6a4e40',.63)
    soot=paint('Lacquered post','382b24',.36)
    ivory=paint('Ivory enamel','f4e2c1',.28,.14,.39)
    celadon=paint('Glazed tile','6caba0',.24,.22)
    denim=paint('Indigo','253e5a',.72)
    glass=paint('Cold water','70aeb7',.13,.44,.28)
    berry=paint('Vinyl','972c32',.38)
    felt=paint('Sage','879355',.71)
    cane=paint('Woven rush','c2af74',.87)
    sea=paint('Marine enamel','15647a',.26,.18,.35)
    pork=paint('Salmon','f48068',.58,.04,.44)

# The top seven rows of the sheet are full-width shop signs. The lower
# cells each describe one packet, handwritten ticket or piece of food.
def uv(p,m):
    if 'across' in m:
        local = Vector(p) - Vector(m['centre'])
        u = .5 + local.dot(Vector(m['across']))
        v = .5 + local.dot(Vector(m['up']))
    else:
        u = .5-(p[0]-m['x'])/m['width']
        v = .5+(p[2]-m['z'])/m['height']
    if m['label'] < 42:
        row,col = divmod(m['label'],6)
        x,y,span = col*320,3680-(row+1)*320,303
    else:
        row,col = divmod(m['label']-42,8)
        x,y,span = col*240,(5-row)*240,223
    return ((x+8.5+span*max(0,min(1,u)))/1920, (y+8.5+span*max(0,min(1,v)))/3680)


def paper(m,index):
    m['label']=index
    nodes=m.node_tree.nodes
    tex=nodes.new('ShaderNodeTexImage')
    tex.image=labels
    tex.location=(-380,245)
    for key in ('Base Color','Emission Color'):
        m.node_tree.links.new(tex.outputs['Color'],nodes['Principled BSDF'].inputs[key])
    return m


def wrap(index,x,y,z,width,height,rough=.45,glow=.33,metal=.01,tilt=0.,yaw=0.,organic=True):
    """A physical projection shared by all the loops of a modelled article.
    Tilt runs from a vertical print to a horizontal lid facing the street."""
    m=paper(w.paint('Stock %02d'%index,'fffaf0',rough,metal,glow),index)
    m['centre']=(x,y,z)
    m['across']=(-cos(yaw)/width,-sin(yaw)/width,0.)
    m['up']=(sin(yaw)*sin(tilt)/height,-cos(yaw)*sin(tilt)/height,cos(tilt)/height)
    m['organic']=organic
    return m


def label(index,x,y,z,width,height,slant=0.,tilt=0.,glow=.52):
    m=wrap(index,x,y,z,width,height,.54,glow,.02,tilt,organic=False)
    # Rotate the paper and its two projection axes as one piece.
    axis=Vector((1.,0.,0.))
    face=Vector((0,cos(tilt),sin(tilt)))
    up=Vector((0,-sin(tilt),cos(tilt)))
    a=axis*cos(slant)+up*sin(slant)
    b=up*cos(slant)-axis*sin(slant)
    m['across']=tuple(-a/width)
    m['up']=tuple(b/height)
    mid=Vector((x,y,z))
    w.sheet(m,[mid+a*i*width*.5+b*j*height*.5 for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))],face)


def ticket(index,x,y,z,width=.198,tilt=.09):
    # Enamel clips along the upper edge secure the cards to the counter.
    h=width*.614
    box(steel,x,y-.006,z+.027,.023,.018,.157)
    label(index,x,y+.013,z,width,h,.035*sin(index*1.4),tilt)
    box(iron,x,y+.018-h*.5*sin(tilt),z+.47*h,.042,.013,.014)


def leaf_sprig(x,y,z,r,yaw):
    m=wrap(55,x,y,z,2*r,.74*r,.53,.28,tilt=pi/2,yaw=yaw)
    def at(a,b,h):
        return (x+r*(a*cos(yaw)-b*sin(yaw)),y+r*(a*sin(yaw)+b*cos(yaw)),z+h*r)
    edge=[(-1,0,.05),(-.42,-.33,.049),(.51,-.26,.1),(1,0,.25),(.32,.29,.096),(-.66,.23,.082)]
    for i in range(6):
        w.sheet(m,[at(*edge[i-1]),at(*edge[i]),at(0,0,0)],(0,0,1))


def oval(m,x,y,z,a,b,c,n=8,rise=0.,seam=.05):
    # Late steamed dough and pickled plums both flatten where they rest.
    phase=rand.random()*tau
    if closeup:
        return w.dough(m,x,y,z,a,b,c,rise,seam,phase)
    def ring(t,h):
        out=[]
        for i in range(n):
            p=(i+.06*sin(i+phase))*tau/n
            r=t*(1+seam*cos(3*p+phase)+.031*sin(5*p+1.8*phase))
            out.append((x+a*r*cos(p),y+b*r*sin(p),z+c*(h+.023*sin(3*p+phase))+r*rise*sin(p)))
        return out
    w.loft(m,[ring(t,h) for t,h in ((.76,0),(1,.35),(.83,.83),(.52,.98))],False)
    # Close the exposed face with a convex cap. The underside rests on the tray.
    w.face(m,list(range(len(w.verts)-n,len(w.verts))))

def bill(index,x,y,z,width,height,glow=.46,folds=0):
    if 12<=index<24:
        # Printed placards clip onto two wires dropped from the head rail.
        box(ash,x,y-.014,z,width+.023,.021,height+.026)
        for sign in (-1,1):
            u=x+sign*width*.379
            w.rod(iron,(u,y-.014,z+height*.5),(u,y-.014,2.265),.0045,5)
            box(brass,u,y-.001,z+height*.5,.037,.023,.036)
    m=w.paint('Printed matter %02d'%index,'fffaf0',.68 if folds else .41,.03,glow)
    m['x'],m['z'],m['width'],m['height']=x,z,width,height
    paper(m,index)
    def pt(i,v):
        t=i/n
        offset=(.014*sin(t*4*pi+.26)+.018*(t-.5))*(1.2-.75*v) if folds else 0.
        return x+width*(t-.5),y+offset,z+height*(v-.5)
    n=12 if folds else 1
    for i in range(n):
        w.sheet(m,[pt(i,0),pt(i+1,0),pt(i+1,1),pt(i,1)],(0,1,0))

def surface(name,tree,positions,normals,materials):
    data=kit['surface'](name,tree,positions,normals,materials)
    for i,(p,m) in enumerate(zip(positions,materials)):
        if 'label' in m:data[3*i:3*i+3]=[*uv(p,m),5.25 if m.get('organic') else 5.]
        elif m in (ash,soot):data[i*3+2]=1
        elif m==steel:data[i*3+2]=2
        elif m in (cord,felt,cane,denim):data[i*3+2]=4
    return data

def finish(part):
    w.finish(part)
    mesh=bpy.data.objects[w.label+" / "+part].data
    layer=mesh.uv_layers.new(name='Shop printing')
    for face in mesh.polygons:
        m=mesh.materials[face.material_index]
        if 'label' in m:
            for i in face.loop_indices:
                layer.data[i].uv=uv(mesh.vertices[mesh.loops[i].vertex_index].co,m)

def cabinet(x,y,z,a,d,h,paint):
    box(paint,x,y,z+h*.5,a,d,h)
    box(ink,x,y,z+.042,a+.01,d+.016,.069)
    box(cedar if paint in (ash,soot,wood) else ivory,x,y,z+h,a+.025,d+.033,.038)
    for dx in [-1,1]:
        box(lip,x+dx*(a*.5-.025),y+d*.5,z+h*.5,.026,.021,h)

def fluorescent(x,y,z,length,lit):
    shell=wood if lit==honey else lip
    box(shell,x,y,z+.055,length+.085,.145,.067)
    for dy in [-.037,.037]:
        w.rod(lit,(x-length*.5,y+dy,z),(x+length*.5,y+dy,z),.021,7)
    for s in [-1,1]:
        box(shell,x+length*.5*s,y,z+.021,.044,.138,.093)
    strip(lit,x,y,z-.042,length,.49)

def pendant(x,y,z,tint,r=.15):
    w.rod(ink,(x,y,z+r),(x,y,2.55),.007,5)
    turned(brass,x,y,z,[(r,.055),(r+.091,.047)],9)
    turned(tint,x,y,z,[(-.064,r*.84),(.0,r),(.09,r*.73),(.16,.042)],12)
    turned(honey,x,y,z,[(-.091,.054),(-.056,r*.75)],10)
    strip(honey,x,y,z-.108,.2,.16)

def curtain(x,y,width,n,h,emblem=True):
    w.rod(wood,(x-width*.5-.062,y,2.204),(x+width*.5+.062,y,2.204),.019)
    for j in range(n):
        u=x+width*((j+.5)/n-.5)
        a=width/n-.014
        for f in [-.351,.351]:
            box(mat,u+f*a,y,2.182,.054,.038,.087)
        if emblem and (n==2 or j==n//2):
            bill(24+idx,u,y,2.144-h*.5,a,h,.35,True)
        else:
            for k in range(9):
                def corner(t,b):
                    return (u+a*(t/9-.5),y+.021*sin(t*1.48+j)*(b+.55),2.144-b*(h+.019*cos(t*.72+j)))
                w.sheet(mat,[corner(k,0),corner(k+1,0),corner(k+1,1),corner(k,1)],(0,1,0))

def splashback(name):
    # Seven courses of 170 mm tiles with a fired border and an exposed
    # cement bed. Each arris slopes down into the joint on all four sides.
    # Keep the stock and its lighting independent of the tile sequence.
    mixes = {
        'uoya': ('639994','639792','64948f','658e8b','437370','cbe0d5'),
        'tofu': ('eee6cf','eae2ce','ede6d6','e6ddcb','77a39c','578581'),
        'sentaku': ('c6dacf','cadbd1','c5d6cb','c7d9cf','578387','dde0c7'),
    }
    tiles = [w.paint('Kiln '+str(i), col, .21+i*.018, .018, .19)
             for i,col in enumerate(mixes[name])]
    grout = w.paint('Cement bed','a59e8c',.89,0,.09)
    box(grout,0,-2.503,1.554,5.25,.026,1.226)
    local = Random(6186+idx)
    for row in range(7):
        for col in range(30):
            m = tiles[4 + int(col%5 == 1)] if row==5 else tiles[local.randrange(4)]
            x = (col-14.5)*.175 + local.uniform(-.0008,.0008)
            z = .9415 + (row+.5)*.175 + local.uniform(-.0007,.0007)
            pitch, roll = local.uniform(-.001,.001),local.uniform(-.001,.001)
            face_y = -2.482 + local.uniform(-.001,.001)
            def loop(r,y):
                return w.ring([(x+dx*r, y+pitch*dx+roll*dz, z+dz*r)
                               for dx,dz in [(-1,1),(1,1),(1,-1),(-1,-1)]])
            rim = loop(.085,-2.490)
            top = loop(.081,face_y)
            w.bridge(m,rim,top)
            w.face(m,top)

def shell(name,door,sill,d):
    timber=idx<6 or name in ('men','manju')
    jamb=soot if timber else (denim if name=='game' else lip)
    trim=cedar if timber else steel
    fill=[ash,soot,wood,celadon,cane,ash,sea,denim,celadon,soot,berry,wood][idx]
    lining=[sand,wall,ecru,ivory,wood,sand,celadon,ink,ecru,ash,ivory,sand][idx]
    warm=timber and name not in ('tofu','tatami') or name=='jun'
    light=honey if warm else frost
    # A recessed vestibule between the posts, with a continuous cap and sill.
    box(stone,0,-1.29,.029,5.4,2.58,.058)
    box(lining,0,-2.548,1.31,5.4,.064,2.53)
    box(ash if timber else lining,0,-1.29,2.565,5.4,2.58,.07)
    for side in [-1,1]:
        box(lining,2.66*side,-1.29,1.3,.08,2.58,2.6)
        box(jamb,side*2.637,-d*.5-.048,1.3,.109,d+.068,2.6)
        box(trim,side*2.612,-.012,1.32,.023,.021,2.475)
        box(jamb,door+side*.579,-d,1.173,.078,.125,2.25)
        box(trim,door+side*.574,.068-d,1.167,.029,.014,2.17)
        a,b=(-2.59,door-.615) if side<0 else (door+.615,2.59)
        width=b-a
        if width<.09:continue
        box(fill,(a+b)*.5,-d-.022,(sill+.05)/2,width,.104,sill-.05)
        box(trim,(a+b)*.5,-d,sill,width,.154,.045)
        if sill>.35:
            for j in range(round(width*5)):
                u=a+(j+.5)*width/round(width*5)
                box(jamb,u,.04-d,sill*.52,.021,.024,sill-.12)
        if width>1.6 and name not in ('engawa','tatami','uoya','tsukemono','tofu'):
            for j in range(1,round(width/1.26)):
                box(jamb,a+width*j/round(width/1.26),-d,(2.19+sill)*.5,.041,.068,2.19-sill)
    box(jamb,0,-d,2.362,5.24,.122,.372)
    box(trim,0,-d+.055,2.185,5.24,.044,.034)
    box(fill,0,-.106,2.536,5.23,.19,.104)
    # Break up the head rail with timber muntins, louvres, or a run of
    # enamel panels between riveted aluminium strips. The name plate
    # mounts in front of these.
    if name in ('sentaku','uoya','tofu'):
        for j in range(13):
            u=(j-6)*.397
            box(white if j%3 else celadon,u,.07-d,2.351,.377,.011,.251)
    elif name in ('game','jun'):
        for j in range(3):
            box([brass,brass,amber][j] if name=='jun' else [blue,red,amber][j],0,.077-d,2.246+.083*j,5.17,.027,.028)
    else:
        for j in range(27):
            u=(j-13)*.191
            box(wood if idx%2 else cedar,u,.069-d,2.353,.029,.029,.267)
    if timber:
        for j in range(8+idx%4):
            box(wood,(j-(7+idx%4)*.5)*.43,-d*.5-.102,2.498,.074,d+.168,.142)
    # Shop name strip over the entrance, with a different treatment on
    # the open market stalls. The wide game room gets a backlit marquee.
    a=1.34 if timber else 1.69
    if name in ('game','jun','sentaku','manju'):a=2.06
    s=min(2.54-a/2,max(-2.54+a/2,door))
    if name in ('tofu','uoya','men','tsukemono'):s=-.43*door
    box(trim,s,.077-max(.13,d),2.347,a+.091,.071,.337)
    bill(idx,s,.118-max(.13,d),2.347,a,.301,1.02 if name=='game' else .606)
    for x in [-1.32,1.32]:
        fluorescent(x,-1.59,2.373,1.487,light)
    box(fill,0,-2.459,.478,5.24,.078,.845)
    box(trim,0,-2.39,.913,5.24,.116,.051)
    if timber:
        for j in range(6):
            box(wood,(j-2.5)*.88,-2.446,1.724,.044,.084,1.566)
    if name in ('uoya','tofu','sentaku'):
        splashback(name)
    if name not in ('uoya','engawa','game','tatami'):
        # Stile of the sliding leaf parked at the side of the opening.
        x=door-.665
        for h in [.24,1.136,2.09]:
            box(jamb,x,-d-.104,h,.412,.052,.048)
        box(fill,x,-d-.104,.661,.398,.044,.799)
        for k in [-1,1]:box(trim,x+k*.182,-d-.104,1.151,.035,.063,1.911)
        w.rod(brass,(x+.177,-d-.041,.912),(x+.177,-d-.041,1.25),.016)
    for f in [-.02,.02]:box(trim,door,-d+f,.069,1.092,.012,.014)
    finish('01 • Posts, transom and fittings')

def ware(x,y,z,r,h,p=None):
    if p is None: p=ivory
    if closeup:
        # The enamel lip turns back into the inside of the bowl.
        turned(p,x,y,z,[(0,r*.46),(.012,r*.51),(.018,r*.49),(h*.27,r*.65),
                        (h*.5,r*.85),(h*.80,r*.965),(h*.95,r),(h+.006,r*.99),
                        (h+.008,r*.956),(h+.003,r*.93),(h*.85,r*.893),(h*.65,r*.79)],40)
        turned(brass,x,y,z+h,[(-.002,r*1.002),(.004,r*.997)],40,False)
        return
    turned(p,x,y,z,[(0,r*.49),(.025,r*.55),(h*.58,r),(h,r*.83)],10)
    turned(brass,x,y,z+h,[(0,.829*r),(.012,.855*r)],10,False)

def tsukemono():
    # Coopered vats set into a stepped platform, with iron hoops and
    # persimmon-coloured and green pickles in the uncovered tubs.
    for s in [-1,1]:
        x=s*1.607+.03
        for row in range(2):
            h=.687+.269*row
            y=-.634-.718*row
            cabinet(x,y,.06,1.904,.693,h-.081,ash)
            for j in range(3):
                u=x+(j-1)*.62
                turned(wood,u,y,h,[(0,.228),(.072,.237),(.35,.281),(.359,.256),(.32,.252)],12)
                for z,r in [(.085,.245),(.286,.277)]:
                    turned(iron,u,y,h+z,[(0,r),(.023,r+.002)],12,False)
                # Exposed seams between individual staves. Only the outside
                # face of the seam is visible beyond the cooper's hoop.
                for i in range(12):
                    a=i*tau/12
                    at=lambda r,k,t:(u+r*cos(t),y+r*sin(t),h+k)
                    w.sheet(ash,[at(r,k,a+q) for r,k,q in ((.242,.101,-.014),(.242,.101,.014),
                            (.274,.284,.014),(.274,.284,-.014))],(cos(a),sin(a),0))
                flavor=(j+(2 if s>0 else 0)+row)%4
                if not (row and (j==1 or j==2 and s==1)):
                    brine=wrap(60+flavor,u,y,h+.337,.47,.47,.21,.26,tilt=pi/2)
                    if closeup:
                        turned(brine,u,y,h+.331,[(0,.253),(.006,.253)],60)
                    else:
                        w.sheet(brine,[(u+.25*cos(a*tau/12),y+.25*sin(a*tau/12),h+.336) for a in range(12)],(0,0,1))
                    for k in range([6,14,7,7][flavor]):
                        a=k*2.4+.62*j
                        radius=.179*((k+.13)/[6,14,7,7][flavor])**.5
                        x0=u+radius*cos(a)
                        y0=y+radius*sin(a)
                        h0=h+.318+rand.uniform(0,.02)+.061*(1-radius/.18)
                        size=rand.uniform(.85,1.07)
                        if flavor in (0,3):
                            # Slender cucumbers and pear-shaped eggplants.
                            tilt=a+1.2
                            v=.052 if not flavor else .065
                            peel=wrap(60+flavor,x0,y0,h0+.06,.196,.096,.27,.43,tilt=1.,yaw=tilt)
                            if closeup:
                                w.pickle(peel,x0,y0,h0,tilt,v,size,flavor)
                                continue
                            rings=[]
                            for f,r in [(-1,.42 if flavor else .69),(-.57,.69),(.54,1.),(1,.54)]:
                                px=f*.106*size
                                loop=[]
                                for q in range(6):
                                    py=r*v*cos(q*tau/6)+f*f*.014
                                    loop.append((x0+px*cos(tilt)-py*sin(tilt),y0+px*sin(tilt)+py*cos(tilt),
                                                 h0+.037-f*.019+v*r*sin(q*tau/6)))
                                rings.append(loop)
                            w.loft(peel,rings)
                        else:
                            size*=.051 if flavor==1 else .074
                            oval(wrap(60+flavor,x0,y0,h0+.048,size*2,size*2,.27,.39,tilt=1.2),x0,y0,h0,
                                 size,size*.94,size*1.67,6,.018,.081)
                    leaf_sprig(u-.13,y+.08,h+.414,.117,1.08)
                else:
                    turned(cedar,u,y,h+.347,[(0,.288),(.023,.288)],12)
                    box(wood,u,y,h+.39,.452,.05,.04)
                ticket(56+flavor,u,y+.266,h+.187,.184)
        pendant(x,-.575,1.91,honey)
        for j in range(7):
            u=x+(j-3)*.253
            # Lidded preserve jars on a raised sill
            turned(water,u,-2.12,.953,[(0,.093),(.19,.099),(.222,.067)],9)
            turned(iron,u,-2.12,1.175,[(0,.071),(.039,.071)],9)
            label(56+(j+1)%4,u,-2.018,1.068,.117,.076)
    curtain(.03,-.127,1.477,3,.43)
    bill(idx+12,-2.026,-.121,1.656,.391,.475)

def ko():
    # Incense drawers with brass label pulls and a display of long
    # paulownia boxes. A low stand carries the celadon incense burner.
    cabinet(1.075,-1,.06,2.952,1.326,.677,soot)
    cabinet(-2.263,-.81,.06,.543,.88,.851,wood)
    for j in range(3):
        for i in range(7):
            x=.005+i*.364
            h=.765+j*.159
            y=-.561-j*.396
            box(ash,x,y,(h+.74)/2,.341,.397,max(.015,h-.74))
            box([rose,denim,cane,water,berry][(i+j)%5],x,y,h+.063,.276,.364,.117,.016)
            # Patterned paper on the lid turns over the front edge.
            label(72+(i+j)%3,x,y,h+.124,.273,.357,tilt=pi/2)
            label(72+(i+j)%3,x,y+.184,h+.064,.248,.113)
            box(brass,x,y+.19,h+.013,.234,.009,.009)
    for s in [-1,1]:
        x=1.424*s
        cabinet(x,-2.17,.06,2.161,.56,.901,soot)
        for i in range(5):
            for j in range(6):
                u=x+(i-2)*.416
                h=1.088+j*.168
                box(wood,u,-2.162,h,.404,.523,.156)
                box(brass,u,-1.89,h,.128,.024,.058,.011)
                box(linen,u,-1.871,h,.078,.018,.032)
        pendant(x,-.957,1.864,cord,.185)
    ware(-2.258,-.639,.935,.186,.168,celadon)
    for j in range(9):
        a=j*2.4
        w.rod(oxide,(-2.258,-.639,1.1),(-2.258+.05*cos(a),-.639+.06*sin(a),1.42+.07*sin(a)),.006,5)
    for j in range(11):box(soot,-.607+j*.028,-.166,1.292,.013,.034,1.742)
    bill(13,-2.264,-.091,1.84,.438,.52)
    bill(25,0,-2.359,1.671,.577,.577)

def fude():
    # Six rows of hanging brushes graded from fine script to large block
    # lettering, ferrules, hanging loops, handles and tapered bristle tips.
    cabinet(-1.026,-1.286,.059,2.96,1.51,.588,wood)
    for j in range(3):
        h=1.279+j*.338
        y=-.552-j*.336
        for s in [-1,1]:
            box(soot,-1.02+s*1.325,y,(h+.638)*.5,.04,.054,h-.628)
        w.rod(ash,(-2.41,y,h),(.37,y,h),.024)
        for k in range(16):
            u=-2.302+k*.17
            length=.278+.087*((k//4+j)%3)
            z=h-length-.049
            radius=.019+.005*(k//4)
            w.rod(ink,(u,y+.038,h+.021),(u,y+.038,h-.066),.006,4)
            w.rod(cedar if (k+j)%3 else black,(u,y+.038,z),(u,y+.038,h-.049),radius)
            w.rod(brass,(u,y+.038,z+.016),(u,y+.038,z+.051),radius+.004,6)
            turned(linen if j%2 else soot,u,y+.038,z-.14,[(-.004,.002),(.062,radius*1.04),(.14,radius)],7)
    for j in range(6):
        u=-2.13+j*.434
        box(mat,u,-1.86,.832,.288,.73,.203)
        for k in range(5):
            box(linen,u,-1.86,.963+k*.062,.277,.611,.053)
            label(87,u,-1.552,.963+k*.062,.152,.051)
        label(87,u,-1.86,1.24,.248,.453,tilt=pi/2)
    cabinet(2.282,-.891,.062,.496,1.123,1.039,ash)
    for i in range(5):ware(2.267,-.484-i*.21,1.127,.09,.233,ink)
    bill(14,2.258,-.109,1.759,.425,.575)
    bill(26,-1.056,-2.387,1.74,.74,.74)
    fluorescent(-1.025,-.467,2.294,2.546,honey)

def tofu():
    for i in range(3):
        u=-1.656+i*.875
        box(steel,u,-2.02,1.734,.803,.213,.024)
        for j in range(4):
            x=u+(j-1.5)*.155
            turned(water,x,-2.02,1.745,[(0,.049),(.194,.053),(.231,.023),(.273,.023)],8)
            turned(white,x,-2.02,1.797,[(0,.054),(.103,.054)],8,False)
            turned(berry if i%2 else sea,x,-2.02,2.014,[(0,.028),(.017,.028)],8)
            label(75,x,-1.965,1.849,.067,.101)
    # A water trough and a draining grid. Steel lips turn around each
    # corner. Bowed plumbing is attached to the back edge of the tank.
    cabinet(-.736,-.974,.063,3.475,1.217,.725,celadon)
    for s in [-1,1]:
        x=-.736+s*.841
        box(steel,x,-.956,.881,1.645,1.154,.163,.06)
        box(glass if s>0 else ash,x,-.951,.96,1.564,1.076,.042,.039)
        for j in range(12):
            if s<0:box(cedar,x+(j-5.5)*.123,-.951,.989,.057,1.05,.019)
        for i in range(5):
            for j in range(3):
                # Cloth-set blocks under a film of water, fried pockets
                # irregularly stacked on cypress drain boards.
                u=x+(i-2)*.291+rand.uniform(-.011,.011)
                v=-.958+(j-1)*.307+rand.uniform(-.009,.009)
                if s>0:
                    if j==2 and i==2: continue
                    wet=wrap(76,u,v,1.018,.215,.254,.241,.552,tilt=1.22)
                    box(wet,u,v,1.01,.214,.218,.094,.009)
                else:
                    for k in range(1+(i+j)%2):
                        h=1.022+.047*k
                        t=rand.uniform(-.13,.13)
                        crust=wrap(77,u,v,h,.225,.217,.642,.564,tilt=1.13,yaw=t)
                        if closeup:
                            samples=[rand.uniform(-.009,.009) for _ in range(16)]
                            w.aburaage(crust,u,v,h,t,samples)
                            continue
                        ring=w.rect(0,0,.227,.206,.032)
                        w.loft(crust,[[(u+a*cos(t)-b*sin(t),v+b*cos(t)+a*sin(t),h+q+rand.uniform(-.009,.009)) for a,b in ring] for q in [-.021,.021]])
        ticket(78 if s>0 else 79,x-.378,-.354,.917,.234)
        w.tube(chrome,[(x,-1.521,.95),(x,-1.521,1.341),(x,-1.484,1.422),(x,-1.29,1.431),(x,-1.231,1.385),(x,-1.231,1.304)],.018)
        w.rod(lip,(x-.093,-1.521,1.127),(x+.093,-1.521,1.127),.02)
    for u in [-1.824,-.9,.024]:
        turned(steel,u,-1.985,.064,[(0,.311),(.921,.347),(1.,.389),(1.043,.389)],14)
        for j in range(3):box(cedar,u,-1.985,1.13+j*.092,.769,.73,.081)
    bill(40,-1.978,-.211,1.625,.576,.685)
    curtain(1.716,-.161,1.397,3,.455)
    for i in range(15):box(white,-2.38+i*.222,-.196,.612,.209,.027,.229)

def tatami():
    # A work surface in front of a stack of cut mats. Return the patterned
    # edging over both ends. Bundles of igusa are tied in two places.
    for i in range(6):
        h=.116+i*.095
        x=1.417+rand.uniform(-.026,.026)
        box(cane,x,-1.125,h,1.885,.866,.088,.013)
        for s in [-1,1]:
            box(denim if i<4 else water,x,-1.125+s*.421,h,1.889,.054,.094)
        for j in range(4):
            label(88,x+(j-1.5)*.471,-.672,h,.471,.09)
    for k in range(4):
        x=-2.379+k*.325
        for i in range(18):
            a=i*2.4
            r=.027*(i**.5)
            w.rod(cane if i%3 else felt,(x+r*cos(a),-1.269+r*sin(a),.111),
                  (x+1.16*r*cos(a),-1.509+1.19*r*sin(a),1.738+rand.random()*.26),.026,5)
        for h in [.43,1.445]:
            w.rod(cord,(x,-1.263-h*.134,h),(x,-1.269-h*.134,h+.071),.157,10)
    cabinet(1.31,-2.089,.06,2.296,.614,.722,wood)
    for j in range(4):
        u=.579+j*.507
        for i in range(3):
            h=.992+i*.333
            w.rod([water,denim,berry][i],(u,-2.31,h),(u,-1.664,h),.149,12)
            w.rod(cane,(u,-1.663,h),(u,-1.648,h),.114,12)
            w.rod(wood,(u,-1.646,h),(u,-1.638,h),.038,10)
            band=wrap(88,u,-1.839,h,.29,.201,.71,.4,organic=False)
            turned_band=[[(u+.15*cos(q*tau/14),v,h-.15*sin(q*tau/14)) for q in range(14)] for v in [-1.897,-1.816]]
            w.loft(band,turned_band,False)
    for j in range(19):box(wood,.273+j*.125,-.43,1.281,.033,.067,1.756)
    bill(16,1.556,-.37,1.449,.493,.576)
    bill(28,-1.597,-2.379,1.762,.536,.536)

def engawa():
    # Recessed tea stop, open across the street, with removable cushions,
    # a paper parasol and a wall of timber lattice over lit shoji panels.
    for s in [-1,1]:
        x=s*1.591+.19
        a=1.461 if s>0 else 2.067
        for k in [-1,1]:
            box(soot,x+k*(a*.5-.15),-1.147,.237,.105,.63,.356)
        for k in range(5):box(cedar,x,-.787-k*.174,.448,a,.161,.08)
        for j in [-1,1]:
            # Leave 73 cm of bench clear for the tray between the seats.
            width=min(.571,a*.5-.39)
            u=x+j*(.365+width*.5)
            box(berry,u,-1.108,.539,width,.566,.116,.085,3)
            box(oxide,u,-1.108,.578,width-.042,.534,.082,.082,3)
        box(linen,x,-2.339,1.345,a,.069,1.946)
        for j in range(12):box(ash,x+a*(j/11-.5),-2.28,1.36,.019,.056,1.976)
        for j in range(7):box(ash,x,-2.277,.389+.314*j,a,.056,.023)
    x,y=-1.433,-1.335
    w.rod(wood,(x,y,.462),(x,y,2.345),.031)
    for j in range(24):
        a=j*tau/24
        def rib(j,r,z):
            return (x+r*sin(j*tau/24),y+r*cos(j*tau/24),z)
        A,B,C,D=rib(j,.221,2.211),rib(j+1,.221,2.211),rib(j+1,1.063,1.777),rib(j,1.063,1.777)
        w.sheet(berry if j%3 else red,[A,B,C,D],(0,0,1))
        w.sheet(oxide,[A,B,C,D],(0,0,-1))
        w.rod(cedar,(x,y,2.258),D,.011,5)
        w.rod(wood,(x,y,1.926),rib(j,.52,2.038),.009,4)
    turned(ink,x,y,2.204,[(0,.229),(.089,.067)],24)
    # Two lacquer trays of skewered dumplings, with individual glaze.
    for x in [-1.411,1.791]:
        box(black,x,-.989,.518,.68,.415,.053,.067)
        if closeup:
            # Fine vermilion stripe below the lacquer lip and raised sides.
            box(oxide,x,-.989,.519,.682,.417,.008,.066)
            for s in (-1,1):
                box(black,x+s*.332,-.989,.552,.016,.324,.023,.006)
                box(oxide,x+s*.332,-.989,.564,.012,.321,.002,.004)
        for i in range(4):
            u=x+(i-1.5)*.154
            w.rod(cedar,(u,-1.16,.588),(u,-.752,.588),.008,6)
            for j in range(3):
                oval(amber if i%2 else ivory,u,-.872-.109*j,.545,.057,.058,.096,7)
        ticket(86,x,-.752,.561,.238)
    pendant(1.774,-1,1.671,honey,.243)
    bill(17,1.789,-2.17,1.292,.622,.752)
    curtain(.29,-.361,1.347,3,.412)

def fish(x,y,z,length,kind,yaw):
    # Japanese horse mackerel, chub mackerel and sea bream. Heads face
    # left as viewed from the street. Taper to a narrow caudal peduncle.
    a=length
    b=a*[.117,.109,.181][kind]
    bend=rand.uniform(-.047,.047)
    def at(s,t,h):
        u=a*s
        v=b*t+a*bend*s*s*3.9
        return (x+u*cos(yaw)-v*sin(yaw), y+u*sin(yaw)+v*cos(yaw), z+h*b)
    m=wrap(48+kind,x,y,z,a*.815,b*2.13,.221,.44,.22,yaw=yaw)
    if closeup:
        return curves['fish_body'](w,m,[reed,mackerel,coral][kind],(iris,retina,glint),at,a,b,kind)
    rings=[]
    for s,t,g in [(-.418,.11,.014),(-.322,.35,0.),(-.13,.79,0.),(.052,1,0.),(.214,.96,.049),
                  (.313,.66,.036),(.394,.287,-.023),(.409,.073,-.075)]:
        rings.append([at(s,.64*t*cos(j*tau/9),g+t*sin(j*tau/9)) for j in range(9)])
    w.loft(m,rings)
    # Fork cut through both caudal lobes, a dorsal fin and a folded pectoral.
    fin=[reed,mackerel,coral][kind]
    for k in [-1,1]:
        w.sheet(fin,[at(-.366,0,.08*k),at(-.587,.045,k*1.04),at(-.516,.09,.155*k),at(-.431,0,-.065*k)],(0,1,.02))
    w.sheet(fin,[at(-.19,.018,.53),at(-.062,-.016,1.404),at(.126,.016,.89)],(0,1,0))
    w.sheet(fin,[at(.198,.59,.055),at(.087,.685,.045),at(-.026,.716,-.437),at(.107,.691,-.238)],(0,1,.05))
    # The eye is proud of the cheek. Slightly dished limbus, blue-black
    # pupil and a separate corneal reflection under the glass diffuser.
    def lens(s,t,h,r,p,n):
        w.sheet(p,[at(s+r*sin(j*tau/n),t,h+a*r*cos(j*tau/n)/b) for j in range(n)],(-sin(yaw),cos(yaw),0))
    lens(.298,.502,.157,.039,iris,11)
    lens(.298,.531,.157,.029,retina,10)
    lens(.305,.549,.212,.009,glint,5)


def portion(x,y,z,red_meat,k):
    # Bias cuts show both the marbled cross section and the band of skin.
    a,b=rand.uniform(.099,.119),rand.uniform(.249,.283)
    m=wrap(52 if red_meat else 51,x,y,z,a,b,.348,.53,tilt=1.39)
    if closeup:
        return curves['sashimi'](w,m,m if red_meat else mackerel,x,y,z,a,b,k)
    def rim(u,v,t):
        return [(x+u*a*s + .012*t,y+v*b*r,z+.069*t+.023*(.5-r))
                for s,r in ((-.47,-.43),(.416,-.5),(.5,-.331),(.437,.43),(-.218,.5),(-.49,.192))]
    foot=w.ring(rim(.94,.99,0))
    cut=w.ring(rim(1,1,.78))
    lid=w.ring(rim(.94,.97,1))
    w.bridge(m if red_meat else mackerel,foot,cut)
    w.bridge(m,cut,lid)
    w.face(m,lid)


def uoya():
    global reed,mackerel,coral,iris,retina,glint
    reed=w.paint('Amber fin','927847',.32,.14,.32)
    mackerel=w.paint('Indigo scales','304654',.243,.24,.26)
    coral=w.paint('Sea bream fins','c35b4e',.36,.05,.36)
    iris=w.paint('Gold limbus','f8ce74',.25,.21,.35)
    retina=w.paint('Dark pupil','141b21',.14,.15,.08)
    glint=w.paint('Corneal reflection','cef2ff',.12,.25,1.06)
    cabinet(.699,-1.041,.069,3.672,1.263,.682,sea)
    for i in range(6):
        u=-.804+i*.596
        for j in range(3):
            h=.799+j*.149
            y=-.628-j*.397
            box(chalk,u,y,h,.58,.388,.087,.007)
            for s in [-1,1]:box(ivory,u+s*.275,y,h+.066,.036,.377,.091)
            # Broken ice banked to the rear of the tray.
            ice=wrap(53,u,y,h,.539,.38,.223,.385,tilt=pi/2)
            def chip(k,r):
                return (u+.258*k,y+.19*r,h+.072-.026*r+rand.uniform(-.009,.009))
            if closeup:
                # Retain the original sequence for the stock above the ice.
                for _ in range(8):rand.random()
                curves['ice_bed'](w,ice,u,y,h,Random(8640+i*13+j))
            else:
                for k in [-1,0]:w.sheet(ice,[chip(k,-1),chip(k+1,-1),chip(k+1,1),chip(k,1)],(0,0,1))
            leaf_sprig(u+.097,y-.069,h+.102,.165,-.28+.37*sin(i+j))
            kind=(i+j*2)%6
            if kind in (2,5):
                for k in range(4):portion(u+(k-1.5)*.117,y,h+.073,kind==5,k)
            elif kind==3:
                for side in [-1,1]:
                    fish(u+.025+side*.027,y+.077*side,h+.11-.014*side,.341+rand.uniform(-.023,.028),0,.174*side)
            else:
                typ={0:0,1:1,4:2}[kind]
                length=rand.uniform(.436,.476)
                fish(u+.035,y+rand.uniform(-.033,.044),h+.059+length*[.117,.109,.181][typ],length,typ,rand.uniform(-.19,.26))
        ticket(42+i,u,-.419,.817,.209)
    # Suspended dial scale with a three-wire pan alongside the fish trays.
    x,y=-.88,-.807
    w.rod(steel,(x,y,2.123),(x,y,2.522),.011)
    w.rod(sea,(x,y-.11,1.929),(x,y+.02,1.929),.201,20)
    w.rod(white,(x,y+.02,1.929),(x,y+.038,1.929),.178,20)
    dial=wrap(54,x,y+.04,1.929,.353,.353,.39,.61,organic=False)
    count=60 if closeup else 24
    w.sheet(dial,[(x+.176*sin(q*tau/count),y+.042,1.929+.176*cos(q*tau/count)) for q in range(count)],(0,1,0))
    w.rod(brass,(x,y+.047,1.929),(x,y+.065,1.929),.017,9)
    w.rod(red,(x,y+.05,1.927),(x-.09,y+.05,2.018),.009)
    for j in range(3):
        a=j*tau/3
        w.rod(chrome,(x,y,1.742),(x+.216*sin(a),y+.216*cos(a),1.491),.006,4)
    turned(steel,x,y,1.437,[(0,.141),(.045,.229),(.068,.237)],12)
    for i in range(7):
        u=-.879+i*.504
        box(blue,u,-1.928,.588,.479,.515,1.041)
        for h in [.235,.541,.836,1.127]:box(sea,u,-1.923,h,.495,.588,.044)
    fluorescent(.622,-.531,2.284,3.297,frost)
    bill(18,2.194,-.328,1.676,.448,.581)
    curtain(-1.795,-.173,1.341,3,.45)

def game():
    # Folded arcade cabinets. Recess the tube behind the masking bezel.
    # A projecting control deck carries a coin door, joysticks and buttons.
    def machine(u,y,i):
        p=[sea,berry,blue,ink][i%4]
        box(iron,u,y,.481,.759,.728,.841)
        box(p,u,y+.362,.427,.696,.029,.677)
        box(steel,u,y+.392,.534,.21,.029,.299)
        for x in [-.039,.039]:box(ink,u+x,y+.411,.605,.019,.015,.074)
        box(p,u,y-.062,1.374,.726,.678,1.102)
        box(black,u,y+.28,1.358,.656,.093,.573,.042)
        bill(36+i%3,u,y+.331,1.358,.571,.459,1.43)
        for s in [-1,1]:
            x=u+s*.359
            box(iron,x,y-.02,1.398,.047,.709,1.047)
            w.bar(p,(x,y+.445,.859),(x,y+.301,1.717),.037,.048)
        box(ink,u,y+.228,1.813,.753,.316,.212)
        bill(80+i%3,u,y+.391,1.818,.672,.159,1.14)
        label(83,u,y+.414,.452,.155,.091,glow=.68)
        # Coin returns, lock bezel, rectangular speakers and top trim.
        for dx in [-.044,.044]:
            box(black,u+dx,y+.413,.539,.047,.014,.026)
            box(red,u+dx,y+.422,.542,.028,.009,.016)
        w.rod(chrome,(u,y+.412,.318),(u,y+.429,.318),.018,9)
        for n in range(8):
            for dx in [-.235,.235]:
                box(iron,u+dx+(n-3.5)*.015,y+.335,1.676,.008,.009,.047)
        for dx in [-.301,.301]:
            box(steel,u+dx,y+.423,.945,.063,.038,.015)
        box(p,u,y+.307,.893,.778,.413,.127,.046)
        box(black,u,y+.338,.964,.745,.312,.02)
        for j in range(3):
            x=u-.131+j*.079
            w.rod(chrome,(x,y+.371,.972),(x,y+.371,.981),.034,12)
            if closeup:
                turned([red,blue,amber][j],x,y+.371,.981,[(0,.028),(.011,.028),(.016,.024),(.016,.017),(.013,.01)],28)
            else:
                w.rod([red,blue,amber][j],(x,y+.371,.981),(x,y+.371,.997),.028,12)
        w.rod(chrome,(u+.206,y+.37,.971),(u+.206,y+.37,1.067),.008)
        if closeup:
            turned(red,u+.206,y+.37,1.073,[(.032*sin(t),.032*cos(t)) for t in
                   [(i-7)*pi/16 for i in range(15)]],32)
        else:
            turned(red,u+.206,y+.37,1.041,[(0,.011),(.007,.022),(.027,.032),(.047,.029),(.059,.017),(.063,.007)],12)
        w.rod(iron,(u+.206,y+.37,.971),(u+.206,y+.37,.982),.051,12)
        turned(berry,u,y+.833,.451,[(0,.172),(.064,.179),(.095,.151)],10)
        for k in [-1,1]:
            w.rod(steel,(u+k*.141,y+.863,.061),(u+k*.107,y+.863,.456),.018)
    for i,x in enumerate([-2.061,-1.115,1.112,2.066]):machine(x,-1.399,i)
    for j in range(5):
        x=(j-2)*1.032
        w.rod(blue if j%2 else red,(x-.506,-.713,2.063),(x+.506,-.713,2.063),.023)
    for u in [-2.436,2.441]:bill(31,u,-.176,1.631,.238,.238,.93)
    bill(19,.019,-2.373,1.331,.787,.865,.876)

def sentaku():
    # Racked garments on wire hangers. Each shoulder, sleeve, collar and
    # cuff belongs to a shirt on the rail. One large weighing scale.
    w.rod(steel,(-2.502,-1.28,1.995),(.682,-1.28,1.995),.023)
    for i in range(11):
        x=-2.268+i*.274
        y=-1.36+(i%3)*.118
        w.tube(steel,[(x+.05,-1.32,2.016),(x,-1.28,2.034),(x,y,1.895),
                      (x-.162,y,1.797),(x+.162,y,1.797),(x,y,1.892)],.007,5)
        col=[blue,ecru,berry,chalk,denim,water][(i*5+2)%6]
        w.loft(col,[[(x+u,y+v,z) for u,v in w.rect(0,0,a,b,.016)] for z,a,b in
                    [(.992,.238,.173),(1.69,.231,.145),(1.798,.296,.126),(1.878,.109,.075)]])
        for s in [-1,1]:
            w.bar(col,(x+s*.116,y,1.74),(x+s*.132,y-.067,1.282),.074,.079)
            w.bar(ivory,(x+s*.058,y+.048,1.884),(x+s*.026,y+.092,1.828),.024,.023)
        box(white,x,y+.092,1.648,.043,.01,.081)
        label(89,x,y+.1,1.648,.043,.082,.04)
        box(ecru,x+.018,y+.08,1.394,.011,.013,.639)
        for j in range(4):
            w.rod(ivory,(x+.018,y+.088,1.177+.114*j),(x+.018,y+.096,1.177+.114*j),.007,5)
    cabinet(-.979,-.571,.056,3.104,.638,.761,tile)
    for j in range(6):
        x=-2.216+j*.457
        box(ivory,x,-.249,.554,.404,.014,.186)
        box(chrome,x,-.234,.568,.148,.022,.026)
    for k in range(3):box(white,-1.921,-.551,.899+k*.091,.637,.374,.072,.028)
    for j in range(18):
        x=-2.539+j*.276
        box(steel,x,-2.183,.709,.036,.271,1.294)
        for k in range(4):
            box([ivory,linen,rose,ecru][(j+k)%4],x+.128,-2.174,.184+k*.291,.219,.399,.145,.017)
    box(sea,.091,-.546,1.004,.372,.259,.31,.044)
    w.rod(steel,(.091,-.562,1.218),(.091,-.393,1.218),.192,16)
    w.rod(linen,(.091,-.382,1.218),(.091,-.369,1.218),.166,16)
    dial=wrap(54,.091,-.364,1.218,.327,.327,.53,.51,organic=False)
    count=60 if closeup else 20
    w.sheet(dial,[(.091+.161*sin(j*tau/count),-.365,1.218+.161*cos(j*tau/count)) for j in range(count)],(0,1,0))
    w.rod(oxide,(.091,-.356,1.218),(.027,-.365,1.353),.007)
    box(steel,.091,-.55,1.44,.449,.36,.041,.059)
    bill(20,2.326,-.093,1.524,.394,.496)
    fluorescent(-.915,-.49,2.179,2.84,frost)

def jun():
    # Leatherette banquettes, tables, coffee service and leaded top lights.
    for k in range(2):
        x=-.012+1.721*k
        box(soot,x,-1.819,.279,1.446,.635,.411,.056)
        box(berry,x,-1.769,.517,1.446,.63,.166,.073)
        for j in range(8):
            box(berry,x+(j-3.5)*.177,-2.05,.876,.17,.17,.808,.06,2)
        turned(steel,x,-.993,.063,[(0,.253),(.026,.252),(.082,.052),(.684,.031)],12)
        box(wood,x,-.973,.81,1.21,.597,.075,.071,3)
        for j in [-1,1]:
            u=x+j*.373
            turned(chalk,u,-.883,.85,[(0,.108),(.021,.122)],12)
            ware(u,-.88,.88,.077,.113)
            if closeup:
                # A shallow meniscus reflects the shop window near the lip.
                turned(black,u,-.88,.988,[(0,.069),(.007,.071),(.005,.066),(.004,.063)],44)
            else:
                w.rod(black,(u,-.88,.993),(u,-.88,.997),.061,10)
            w.tube(chalk,[(u+.063,-.89,.969),(u+.114,-.89,.965),(u+.117,-.89,.917),(u+.063,-.89,.914)],.009,5)
        # The cake display uses footed glasses and three layers of
        # cream, coffee jelly and a cherry with a visible curved stem.
        for i in [-1,1]:
            px=x+i*.216
            py=-1.054
            turned(steel,px,py,.85,[(0,.067),(.012,.061),(.033,.017),(.089,.017),(.093,.071)],12)
            turned(black,px,py,.943,[(0,.069),(.086,.082)],12)
            turned(chalk,px,py,1.029,[(0,.082),(.021,.071),(.033,.039),(.054,.032),(.062,.013)],12)
            oval(rose,px+.024,py,1.081,.024,.025,.041)
            w.rod(leaf,(px+.024,py,1.111),(px+.047,py,1.161),.003,4)
        ware(x,-1.084,.849,.077,.199,water)
        for j in range(4):
            u=x+rand.uniform(-.098,.098)
            h=1.246+rand.random()*.127
            w.rod(leaf,(x,-1.084,1.024),(u,-1.084,h),.005,4)
            turned(rose,u,-1.084,h,[(0,.023),(.055,.063),(.08,.038)],6)
        pendant(x,-1.076,1.756,amber,.226)
    for k in range(12):
        u=-.729+k*.277
        box(brass,u,-.19,2.003,.275,.03,.319)
        box([honey,berry,water,ecru][k%4],u,-.167,2.004,.236,.022,.276)
        for h in [.822,1.699]:box(brass,u,-.125,h,.276,.042,.029)
        # A scalloped lace half-curtain.
        w.sheet(linen,[(u-.135,-.15,1.714),(u+.135,-.15,1.714),(u+.135,-.147,1.588),
                       (u,-.169,1.493),(u-.135,-.147,1.588)],(0,1,0))
    for x in [-.012,1.709]:
        label(85,x,-.65,.808,.276,.069)
    bill(41,-2.301,-.112,1.52,.465,.697)
    bill(21,2.298,-.129,1.238,.436,.509)
    for x in [-.196,.688,1.572]:bill(33,x,-2.422,1.626,.515,.515)

def men():
    # Open noodle kitchen. Counter stools have a foot ring, a central
    # steel pedestal and a stitched seat. Hang the order slips separately.
    cabinet(-.974,-1.409,.062,3.004,.651,.819,berry)
    for i in range(4):
        u=-2.129+i*.742
        turned(steel,u,-.691,.062,[(0,.181),(.037,.155),(.068,.046),(.483,.039)],10)
        turned(berry,u,-.691,.513,[(0,.169),(.082,.192),(.109,.167)],12)
        w.tube(chrome,[(u+.149*cos(t*tau/10),-.691+.149*sin(t*tau/10),.271) for t in range(10)],.013,5,True)
        for j in range(2):w.rod(chrome,(u,-.691,.271),(u+.145*cos(j*pi),-.691,.271),.009,5)
        ware(u,-1.343,.913,.144,.139)
        soup=wrap(84,u,-1.343,1.053,.232,.232,.22,.54,tilt=pi/2)
        w.rod(soup,(u,-1.343,1.048),(u,-1.343,1.054),.118,17)
        for j in [0,1]:
            oval(pork,u-.052+j*.057,-1.392,1.054,.04,.036,.012,7)
        oval(chalk,u+.055,-1.317,1.051,.037,.029,.021)
        oval(amber,u+.055,-1.317,1.069,.017,.016,.009)
        for k in range(2):
            x0=u+.245+k*.099
            turned(water if k else black,x0,-1.512,.902,[(0,.04),(.115,.042),(.164,.023)],9)
            turned(red,x0,-1.512,1.065,[(0,.03),(.017,.036)],9)
        for j in [-1,1]:w.rod(cedar,(u-.159,-1.344+j*.013,1.077),(u+.149,-1.344+j*.013,1.077),.006,5)
    for x in [-2.28,-1.519,-.773,.05]:
        turned(steel,x,-2.052,.096,[(0,.256),(.893,.295),(1.206,.302)],12)
        turned(iron,x,-2.052,1.309,[(0,.342),(.076,.146),(.115,.064)],10)
    box(steel,-1.035,-2.087,2.211,3.021,.68,.334)
    for k in range(3):bill(39,-2.053+k*1.015,-1.717,1.876,.561,.582)
    curtain(-.93,-.185,2.976,5,.501,False)
    bill(22,2.295,-.221,1.581,.399,.603)
    pendant(2.261,-.812,1.683,red,.191)
    bill(34,1.631,-2.3,1.556,.625,.625)

def manju():
    # Round stacked bamboo steamers with slatted lids. Wrapped boxes of
    # sweets back the trays, alternating the folds of the paper bands.
    cabinet(1.15,-.845,.059,2.745,1.028,.597,ash)
    cabinet(-2.055,-.802,.059,.924,1.037,.594,wood)
    for k,x in enumerate([-2.031,.29,1.156,2.026]):
        n=[3,1,2,1][k]
        for j in range(n):
            h=.686+j*.201
            turned(cane,x,-.804,h,[(0,.367),(.189,.374),(.193,.335),(.135,.328)],16)
            for z in [h+.038,h+.159]:
                turned(wood,x,-.804,z,[(0,.378),(.019,.378)],16,False)
            box(ash,x,-.426,h+.093,.096,.019,.102)
        if k!=0:
            if closeup:
                # A slatted floor under the buns fits inside the steam
                # basket. Small paper slips catch each flattened foot.
                for i in range(-7,8):
                    width=2*sqrt(.329**2-(i*.043)**2)
                    box(cane if i%2 else ivory,x+i*.043,-.804,h+.151,.042,width,.033)
            for j in range(8):
                a=j*tau/7+.17*k+rand.uniform(-.035,.035)
                u=x+.224*sin(a)*(j<7)
                v=-.804+.224*cos(a)*(j<7)
                r=rand.uniform(.081,.092)
                stamp=wrap(63+k,u,v,h+.256,r*1.79,r*1.91,.641,.552,tilt=pi/2,yaw=rand.uniform(-.29,.28))
                if closeup:
                    box(linen,u,v,h+.17,.124,.121,.006,.007)
                oval(stamp,u,v,h+.173,r,r*.94,rand.uniform(.093,.113),11,seam=.028)
                if j in [0,4]:
                    leaf_sprig(u-.03,v+.032,h+.171,r*1.35,.38+j)
        else:
            for i in range(-5,6):box(cedar,x+i*.059,-.804,h+.208,.053,2*(.366**2-(i*.059)**2)**.5,.033)
            w.tube(cord,[(x-.08,-.804,h+.225),(x-.038,-.804,h+.305),(x+.079,-.804,h+.219)],.015)
        ticket(71 if k==2 else 70,x,-.367,.782,.245)
    for j in range(4):
        for i in range(6):
            u=.063+i*.407
            y=-1.752
            z=1.031+j*.167
            box([berry,mat,straw][(i+j)%3],u,y,z,.39,.438,.154)
            label(67+(i+j)%3,u,y+.222,z,.389,.149)
            box(cane,u,y+.224,z+.044,.392,.009,.008)
            if j==3:label(67+(i+j)%3,u,y,z+.079,.388,.434,tilt=pi/2)
    for x in [-1.949,.377,1.929]:pendant(x,-.683,1.794,honey,.156)
    curtain(-.844,-.079,1.319,3,.441)
    bill(23,1.183,-.293,1.691,.437,.552)

def build(close=False, export_keys=None):
    global w,box,rand,idx,labels,closeup
    closeup=close
    destination=DEST.parent/'close' if close else DEST
    destination.mkdir(exist_ok=True,parents=True)
    scene=bpy.context.scene
    assert not scene.objects, 'Build in an empty Blender scene'
    view=bpy.context.view_layer
    scene.name='商店街 • Twelve storefronts'
    scene.unit_settings.system='METRIC'
    labels=bpy.data.images.load(str(DEST/'labels.webp'))
    labels.pack()
    for idx,(key,door,sill,setback) in enumerate(ROOMS):
        group=bpy.data.collections.new(key)
        scene.collection.children.link(group)
        view.active_layer_collection=view.layer_collection.children[key]
        w=Counter(key) if close else Workshop(key)
        box=w.box
        rand=Random(198609+idx)
        palette()
        # Preserve the print ink, food, brass and light sources. Vary the
        # shopkeepers' choice of enamel, upholstery or awning cloth instead.
        [mat,water,mat,celadon,denim,berry,sea,sea,tile,berry,mat,mat][idx]['dye']=True
        shell(key,door,sill,setback)
        if close:w.stock=True
        globals()[key]()
        finish('02 • Stock, furnishings and signs')
        origin=((1.5-idx%4)*5.707,0,3.04*(2-idx//4))
        for ob in group.objects:
            ob.location=origin
            for f in ob.data.polygons:
                f.use_smooth=True
            ob.data.set_sharp_from_angle(angle=.78)
        view.update()
        if export_keys is None or key in export_keys:
            bake(key,group,origin,destination,surface,kit['samples'],precision_bits=18 if close else 16)
        for ob in group.objects:
            bevel=ob.modifiers.new('Edge rounding','BEVEL')
            bevel.width=.004
            bevel.segments=2
            bevel.harden_normals=True
    view.active_layer_collection=view.layer_collection
    kit['studio'](scene)
    for ob in scene.objects:
        if ob.type in ('CAMERA','LIGHT'):ob.location.z+=1.52
    scene.render.resolution_y=1032
    scene.cycles.samples=10
    if close:run_path(str(HERE/'cameras.py'))['install'](scene,ROOMS)
    filename='Shoten-close.blend' if close else 'Shoten.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/filename),compress=True)

if __name__=='__main__':
    import sys
    build('--close' in sys.argv)
