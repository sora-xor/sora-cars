"""Weathered andesite cutting. The buried skirts close the bank on a grade."""
import runpy
import bpy
from math import sin, cos, pi, tau
from pathlib import Path
from random import Random
from mathutils import Vector, noise

kit = runpy.run_path(str(Path(__file__).with_name('machiya.py')),
                     init_globals={'CART_KIT': True, 'PREFIX': 'Pass / '})
Assembly, finish = kit['Assembly'], kit['finish']
rand = Random(47)
pick = rand.uniform
basalt = [finish('Joint face', c, .88) for c in ('625d59','545154','575759','767069','6a6861','4b4948')]
bryophytes = [finish('Moss',c,.87) for c in ('606a32','53572c','737737','485032')]
bracken = [finish('Bracken',c,.78) for c in ('78852f','515e29','9a9132','968338','58642c')]
fawn = finish('Dry culm','8a6734')
tan = finish('Seed head','b59a70')
shade = finish('Fissure','302e2b')
twig = finish('Exposed root','503323')


# Carry the course's andesite detail into a standalone Blender file. Both
# maps are packed once, with box projection in metres across separate rocks.
def mineral_surface():
    maps = {}
    for channel in ['color', 'normal']:
        path = Path(__file__).resolve().parents[2]/'public/assets/r26/nature'/('rock-bank-'+channel+'.webp')
        pic = bpy.data.images.load(str(path), check_existing=True)
        if channel=='normal':
            pic.colorspace_settings.name = 'Non-Color'
        pic.pack()
        maps[channel] = pic
    for surface in basalt + bryophytes:
        tree = surface.node_tree
        nodes, link = tree.nodes, tree.links.new
        bsdf = nodes.get('Principled BSDF')
        coords = nodes.new('ShaderNodeTexCoord')
        coords.location = (-1100, 140)
        scale = nodes.new('ShaderNodeVectorMath')
        scale.operation = 'SCALE'
        scale.inputs['Scale'].default_value = .25
        scale.location = (-900, 140)
        link(coords.outputs['Object'],scale.inputs[0])
        for channel, image in maps.items():
            tex = nodes.new('ShaderNodeTexImage')
            tex.image = image
            tex.projection = 'BOX'
            tex.projection_blend = .18
            tex.location = (-680, 280 if channel=='color' else -40)
            link(scale.outputs[0],tex.inputs['Vector'])
            if channel=='color':
                mix = nodes.new('ShaderNodeMixRGB')
                mix.location = (-330,280)
                mix.inputs[0].default_value = .67
                mix.inputs[1].default_value = surface.diffuse_color
                link(tex.outputs['Color'],mix.inputs[2])
                link(mix.outputs[0],bsdf.inputs['Base Color'])
            else:
                bump = nodes.new('ShaderNodeBump')
                bump.location = (-330,-40)
                bump.inputs['Strength'].default_value = .53
                bump.inputs['Distance'].default_value = .024
                link(tex.outputs['Color'],bump.inputs['Height'])
                link(bump.outputs['Normal'],bsdf.inputs['Normal'])


mineral_surface()


def fract(x,y,z):
    p = Vector((x,y,z))
    return noise.noise(p, noise_basis='PERLIN_NEW') + .51*noise.noise(p*3.83, noise_basis='PERLIN_NEW')


def block(a, x,y,z, u,v,h, mineral, moss=True, large=True):
    # Successive planes break along the same vertical joints. Glacially
    # rounded cap above a narrow, dark undercut and a sheared basal slab.
    n=21 if large else 8
    cross=[]
    for i in range(n):
        t = tau*(i+pick(-.19,.19))/n
        def edge(d):
            return (1 if d>0 else -1)*abs(d)**.71*pick(.89,1.08)
        cross.append((edge(cos(t)),edge(sin(t))))
    if large:
        # Weathered lips at bedding planes. Keep adjacent ledges independent
        # and carry their mineral tint across the joints.
        profile=[(-1,.82),(-.46,.92),(-.19,.964),(-.06,1),(.04,.967),
                 (.115,1.011),(.175,1.021),(.205,.958),(.268,.932),(.312,.972),
                 (.457,.953),(.53,.88),(.57,.911),(.655,.904),(.69,.871),
                 (.734,.882),(.802,.827),(.837,.722),(.89,.68),(.943,.55),
                 (.96,.459),(.985,.34),(1,.174)]
    else:
        profile=[(-1,.81),(-.25,1),(.65,.866),(.96,.529),(1,.21)]
    lean = pick(-.204,.164)
    tilt = pick(-.21,.16)
    rear = pick(.04,.22)
    prev=[]
    for i,(height,scale) in enumerate(profile):
        ring=[]
        for dx,dy in cross:
            w=x+(scale*dx+lean*height)*u
            d=y+(scale*dy-rear*height)*v
            g=z+h*height+dx*tilt*h
            detail=fract(w*1.84,d*1.84,g*1.35)
            disp=(.198 if large else .078)*detail
            if large:
                disp += .065*fract(w*5,d*6,g*4.75)
                g += .082*fract(w*1.17,d*1.17,g*.53)
            point=Vector((w+disp*dx,d+disp*dy,g+.38*disp))
            ring.append(len(a.points))
            a.points.append(point)
        if prev:
            for j in range(n):
                one,two,three,four=prev[j-1],prev[j],ring[j],ring[j-1]
                for ids in ([one,two,three],[one,three,four]):
                    p,q,r=[a.points[k] for k in ids]
                    normal=(q-p).cross(r-p).normalized()
                    m=mineral
                    if normal.z < -.44: m=shade
                    elif moss and normal.z+fract(p.x*2.5,p.y,p.z*2)*.42>.47:
                        m=bryophytes[min(3,round(1.55+1.35*sin(p.x*2+p.y)))]
                    elif normal.z > .28 and rand.random()<.23: m=basalt[3]
                    a.face(m,ids,large and abs(normal.z)<.68)
        else:
            a.face(shade,list(reversed(ring)))
        prev=ring
    a.face(bryophytes[1] if moss else mineral,prev)


def bank():
    # Offset beds expose wedges of quartz and deeply recessed vertical seams.
    main = Assembly('A   •   Fractured ledges')
    for i, shape in enumerate([
        (-2.81,-.12,.13,1.49,1.13,1.75),(-1.19,-.49,.19,1.34,1.38,2.62),
        (.83,-.26,.31,1.14,1.16,3.22),(2.48,-.43,.25,1.21,1.12,2.35),
        (3.64,-.24,-.15,.87,1.21,1.42),(-3.91,.35,-.26,.89,.846,1.176),
        (-1.978,.574,.19,.99,.72,1.21),(-.544,.497,.048,1.109,.791,1.92),
        (1.73,.685,.19,.873,.77,1.14),(2.83,.46,.038,.85,.804,1.64),
        (.88,.66,-.032,.827,.6,.76),(-3.06,.723,-.143,.746,.57,.919),
    ]):
        block(main,*shape,basalt[(2*i+1)%len(basalt)],i%4!=3)
    main.build()
    # Keep the major fracture lines sharp while blending smaller chips.
    data = bpy.context.collection.objects[-1].data
    data.set_sharp_from_angle(angle=.69)
    scree=Assembly('B   •   Scree and talus')
    for _ in range(43):
        x=pick(-4.28,4.28)
        u=pick(.135,.556)
        block(scree,x,pick(.79,1.55),.03,u,u*.69,u*pick(.6,1.45),rand.choice(basalt),True,False)
    scree.build()
    roots=Assembly('C   •   Root channels')
    for x,y,z,d in [(-2.81,.521,1.36,1),(-1.15,.286,2.521,-1),(.53,.41,2.963,1),(2.88,.411,1.892,1)]:
        p=Vector((x,y,z))
        for i in range(10):
            q=p+Vector((pick(-.19,.19)+d*.055,pick(-.031,.21),-.185))
            roots.tube(twig,p,q,(10-i)*.006+.009,6)
            if i==4 or i==7: roots.tube(twig,q,q+Vector((-.23*d,-.26,-.311)),.018,5)
            p=q
    roots.build()


def fern(a,x,y,z,scale):
    root=Vector((x,y,z))
    for k in range(6):
        angle=k*tau/6+pick(-.14,.14)
        bearing=Vector((cos(angle),sin(angle),0))
        across=Vector((-sin(angle),cos(angle),0))
        l=scale*pick(.67,1.11)
        arc=pick(.68,1.42)
        def point(t):
            return root + l*(bearing*t**1.33 + Vector((0,0,arc*(1.59*t-t*t))))
        for j in range(7):
            t=j/7
            p=point(t)
            q=point(t+1/7)
            a.sheet(bracken[1],[p-across*.008,p+across*.008,q+across*.006,q-across*.006],(0,0,1))
            if j==0: continue
            # Paired, slightly cupped pinnae.
            for s in [-1,1]:
                b=l*across*s*(1-t*.69)*.29
                u=bearing*l*.137
                m=rand.choice(bracken)
                e=p+b+u - Vector((0,0,.053))
                f=p+b*.66+u*.12
                g=p+b*.57+u*.79
                for tri in [[p,f,e],[p,e,g]]:
                    a.sheet(m,tri,(0,0,1))
                    a.sheet(m,tri,(0,0,-1))


def vegetation():
    a=Assembly('D   •   Bracken')
    for x in [-3.64,-2.37,-1.78,.154,.65,1.53,3.64]:
        fern(a,x,pick(1.2,1.54),-.048,pick(.64,.857))
    a.build()
    a=Assembly('E   •   Sedge clumps')
    for x,y,z in [(-3.36,.917,.26),(-1.754,.72,1.06),(-.45,.351,1.88),(.744,.244,3.32),
                  (1.52,1.23,.7),(2.42,.89,1.16),(3.16,.829,.83),(-2.41,1.47,-.03),(.03,1.55,-.06)]:
        for k in range(36):
            p=Vector((x+pick(-.26,.26),y+pick(-.16,.16),z))
            angle=pick(0,tau)
            sideways=Vector((cos(angle),sin(angle),0))*pick(.005,.011)
            lean=Vector((-sin(angle),cos(angle),0))*pick(.176,.591)
            h=pick(.29,.808)
            if k%9==0:
                # A slender stem reaching through the curved leaf blades.
                q=p+lean*.136+Vector((0,0,h*.71))
                end=p+lean*.46+Vector((0,0,h*1.03))
                a.tube(fawn,p,q,.004,4,False)
                a.tube(fawn,q,end,.003,4,False)
                rise=(end-q).normalized()
                a.tube(tan,end,end+rise*pick(.06,.116),.007,5)
                continue
            m=rand.choice(bracken+[fawn])
            p0,p1=p-sideways,p+sideways
            droop=pick(.46,1.22)
            for t in (.34,.63,.83,1.):
                q=p+lean*(t*t)+Vector((0,0,h*(1.73*t-droop*t*t)))
                span=sideways*(1.-t**2)
                panel=[p0,p1,q+span,q-span] if t<1 else [p0,p1,q]
                a.sheet(m,panel,(0,1,0))
                a.sheet(m,panel,(0,-1,0))
                p0,p1=q-span,q+span
    a.build()


bank()
vegetation()
