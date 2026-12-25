"""Shinkō freight siding. Build an interchangeable 20-foot dry box or its four-axle rail wagon."""
import math
from math import sin, cos, tau, pi
import bpy
from mathutils import Vector

def finish(name, tint, metallic=.24, rough=.52):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = [((int(tint[k:k+2],16)/255+.055)/1.055)**2.4 for k in (0,2,4)] + [1]
    mat.roughness, mat.metallic = rough, metallic
    mat.use_nodes = True
    shader = mat.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = mat.diffuse_color
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = rough
    return mat

iron = finish('Oiled iron', '403739', .62)
rail = finish('Wheel tread', '867d74', .71, .27)
rubber = finish('Gasket', '1c2129', .04)
slate = finish('Box frame', '71362c')
paint = finish('Burnt orange enamel','be4924')
paint['tint'] = slate['tint'] = 1
zinc = finish('Zinc fittings', 'a4a7a2', .65, .33)
rust = finish('Oxide primer', '935439', .36)
buff = finish('Safety yellow', 'f7be54')
cream = finish('Lettering','f6ecce',.05)
deck = finish('Wagon undercoat', '45575e',.38)
mats = [iron,rail,rubber,slate,paint,zinc,rust,buff,cream,deck]
vertices, faces, ids = [], [], []

def flush(name):
    m=bpy.data.meshes.new(name)
    m.from_pydata(vertices,[],faces)
    for mat in mats: m.materials.append(mat)
    m.polygons.foreach_set('material_index',ids)
    m.update()
    o=bpy.data.objects.new(name,m)
    bpy.context.collection.objects.link(o)
    vertices.clear()
    faces.clear()
    ids.clear()

def poly(mat, points):
    faces.append(list(range(len(vertices),len(vertices)+len(points))))
    vertices.extend(points)
    ids.append(mats.index(mat))

def connect(mat, p, q, caps=True):
    if caps:
        poly(mat,p[::-1])
        poly(mat,q)
    for i in range(len(p)):
        poly(mat,[p[i-1],p[i],q[i],q[i-1]])

def box(mat,x,y,z,l,w,h):
    u,v,t=l/2,w/2,h/2
    ring=[(x-u,y-v),(x+u,y-v),(x+u,y+v),(x-u,y+v)]
    connect(mat,*[[(a,b,z+k) for a,b in ring] for k in [-t,t]])

def rod(mat,a,b,r,n=8):
    a,b=Vector(a),Vector(b)
    d=(b-a).normalized()
    u=d.orthogonal().normalized()*r
    v=d.cross(u)
    circle=[u*cos(tau*i/n)+v*sin(tau*i/n) for i in range(n)]
    connect(mat,*[[k+offset for offset in circle] for k in [a,b]])

def nameplate(text, x,y,z, s, height):
    c=bpy.data.curves.new(text,'FONT')
    c.body=text
    c.shear=.18
    c.resolution_u=1
    c.size=height
    c.align_x='CENTER'
    c.align_y='CENTER'
    c.materials.append(cream)
    o=bpy.data.objects.new(text,c)
    bpy.context.collection.objects.link(o)
    o.rotation_euler=(pi/2,0,pi if s>0 else 0)
    o.location=(x,y,z)
    bpy.context.view_layer.update()
    mesh=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    letters=bpy.data.objects.new('Paint • '+text,mesh)
    letters.matrix_world=o.matrix_world.copy()
    bpy.context.collection.objects.link(letters)
    bpy.data.objects.remove(o,do_unlink=True)
    bpy.data.curves.remove(c)

def container():
    # Pressed wall profiles. The folds are actual geometry all the way up to the upper rail.
    for s in [-1,1]:
        for z in [.077,2.513]:
            box(slate,0,s*1.153,z,5.98,.12,.15)
            box(paint,0,s*1.211,z+.026,5.84,.033,.085)
            box(paint,s*2.97,0,z,.11,2.3,.15)
        for a in [-1,1]:
            box(paint,a*2.963,s*1.15,1.295,.128,.133,2.54)
            for z in [.066,2.524]:
                box(zinc,a*2.952,s*1.153,z,.155,.132,.132)
                box(iron,a*2.951,s*1.221,z,.072,.009,.051)
        for j in range(21):
            step=5.8/21
            u=-2.9+step*j
            line=[(u+f*step,s*(1.158+.045*h)) for f,h in [(0,0),(.42,0),(.57,1),(.89,1),(1,0)]]
            for (x0,y0),(x1,y1) in zip(line,line[1:]):
                poly(paint,[(x0,y0,.14),(x0,y0,2.45),(x1,y1,2.45),(x1,y1,.14)][::s])
        if s < 0:
            # The opposite side carries a small fleet stencil and safety bands.
            box(slate,1.71,-1.204,1.988,1.98,.015,.53)
            nameplate('KAIU  2518',1.71,-1.215,1.99,s,.33)
            for y in [1.32,1.44,1.56]:
                box(cream,2.38,-1.209,y,.54,.012,.043)
            for i in range(3):
                x = -2.81+i*.31
                poly(buff, [(x,-1.213,.31),(x+.15,-1.213,.31),
                            (x+.45,-1.213,1.12),(x+.3,-1.213,1.12)])
            for y in [.19,2.35]:
                box(slate,0,-1.21,y,5.89,.017,.092)
            continue
        # Screen-printed sail emblem and line name, with a shaded backing.
        box(slate,s*1.16,s*1.204,1.65,2.78,.016,1.09)
        for j in range(3):
            a=1.68+.22*j
            poly(cream,[(s*x,s*1.219,z) for x,z in [(a,1.29),(a+.17,1.29),(a+.17,1.65+j*.21)]][::-1])
        for j in range(4):
            box(buff,-s*2.44,s*1.212,2.03-j*.105,.52-(j%3)*.08,.014,.056)
        nameplate('KAI',s*.79,s*1.217,1.66,s,1.12)
    box(paint,0,0,2.49,5.93,2.31,.11)
    box(slate,0,0,.08,5.92,2.31,.15)
    for j in range(12): box(paint,-2.64+j*.48,0,2.554,.13,2.19,.04)
    flush('01 • Corrugations, rails & corner castings')
    for s in [-1,1]:
        box(slate,s*2.87,0,1.294,.1,2.18,2.37)
        for a in [-1,1]:
            box(paint,s*2.929,a*.538,1.295,.066,1.047,2.21)
            for z in [.4,.88,1.37,1.87,2.25]:
                box(slate,s*2.969,a*.52,z,.024,.944,.053)
            for u in [.246,.82]:
                y=a*u
                rod(zinc,(s*3.007,y,.097),(s*3.007,y,2.482),.022,6)
                box(zinc,s*3.01,y-a*.136,.77,.044,.307,.056)
                for z in [.203,1.31,2.36]: box(iron,s*2.986,y,z,.08,.089,.105)
            box(buff,s*2.986,a*.525,1.69,.02,.244,.146)
        if s<0: flush('02 • Outer doors')
        else: flush('03 • Inboard doors')

def wagon():
    # Fish-belly centre sill, twist locks on the deck, open brake linkage below.
    box(deck,0,0,1.016,12.47,2.43,.144)
    for s in [-1,1]:
        box(deck,0,s*1.159,.88,12.48,.136,.26)
        for z in [.75,.995]: box(rail,0,s*1.157,z,12.49,.213,.037)
        for x in [-5.93,-.17,.17,5.93]:
            box(buff,x,s*1.153,1.088,.195,.18,.07)
            box(iron,x,s*1.153,1.14,.087,.08,.05)
        for j in range(-8,9): box(deck,j*.72,s*1.23,.88,.037,.045,.218)
        for x in [-5.5,-3,-2.5,1.55,5.4]:
            box(cream,x,s*1.235,.89,.32,.017,.12)
        for j in range(3): box(buff,s*5.83,s*1.276,.6-j*.14,.49,.142,.034)
        for d in [-.2,.2]: rod(iron,(s*5.83+d,s*1.28,.3),(s*5.83+d,s*1.28,.8),.024)
        box(deck,s*6.17,0,.888,.17,2.5,.32)
        box(iron,s*6.33,0,.83,.34,.24,.15)
        box(rust,s*6.46,0,.83,.13,.35,.205)
        box(deck,0,s*.62,.696,5.2,.12,.41)
        for x in [-2.44,2.44]: box(rail,x,s*.91,.792,.12,.51,.23)
        rod(iron,(-1.24,s*.86,.59),(1.24,s*.86,.59),.144,12)
        rod(rust,(-4.33,s*.42,.37),(4.33,s*.42,.37),.036,6)
    flush('01 • Welded platform and brake rigging')
    for sign in [-1,1]:
        xc=sign*4.24
        for j in [-1,1]:
            x=xc+j*.815
            rod(iron,(x,-1,.379),(x,1,.379),.072)
            for s in [-1,1]:
                def hub(mat,y0,y1,r,n=14):
                    rod(mat,(x,s*y0,.379),(x,s*y1,.379),r,n)
                hub(rail,.471,.595,.379,18)
                hub(iron,.462,.486,.405,18)
                hub(rubber,.595,.625,.313)
                hub(iron,.625,.694,.147)
                hub(rust,.915,1.042,.097,8)
                box(iron,x,s*.825,.406,.32,.22,.237)
                box(deck,x,s*.825,.577,.427,.238,.098)
        for s in [-1,1]:
            box(iron,xc,s*.828,.57,2.16,.13,.14)
            box(iron,xc,s*.828,.307,1.113,.157,.109)
            for j in [-1,1]:
                rod(deck,(xc+j*.45,s*.844,.28),(xc+j*.8,s*.844,.61),.072,6)
                for z in [.377,.435,.493]: rod(rail,(xc+j*.15,s*.823,z),(xc+j*.15,s*.823,z+.026),.11)
        flush('02 • Bogie and suspension '+str(sign))

if MODEL == 'wagon':
    wagon()
else:
    container()
