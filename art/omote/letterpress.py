"""Window advertising in metres. Packed colour maps share the opaque draw of each shop."""
from math import cos, sin, pi
from pathlib import Path
import runpy

import bpy
from mathutils import Vector, Euler

HERE = Path(__file__).resolve().parent
Workshop = runpy.run_path(str(HERE.parent/'roads/coachworks.py'))['Workshop']
ATLAS = HERE.parents[1]/'public/assets/models/omote/printshop.webp'
PRINTS = {'barber', 'records', 'electronics', 'ceramics', 'kimono', 'inn', 'lobby', 'counter', 'atelier', 'tenant',
          'yakitori','soba','sushi','kanban', 'clocks', 'pharmacy', 'bunko', 'lounge'}


def atlas(index):
    path = ATLAS if index < 16 else ATLAS.with_name('sleeves.webp')
    if index >= 36:
        path = ATLAS.with_name('yokocho.webp')
    image = bpy.data.images.load(str(path), check_existing=True)
    if not image.packed_file:
        image.pack()
    return image


def uv(material, p):
    # Project along the paper normal so that a curled corner doesn't skew
    # the typography. The same mapping is evaluated at new bake samples.
    d = p - Vector(material['press_origin'])
    u = .5 + d.dot(Vector(material['press_right']))
    v = .5 - d.dot(Vector(material['press_up']))
    index = material['press']
    if index >= 36:
        y,x = divmod(index-36,4)
        return ((512*x+16.5+479*u)/2048, 1-(512*y+16.5+479*v)/2048)
    if index >= 16:
        y,x = divmod(index-16,4)
        return ((448*x+12.5+423*u)/1792, 1-(448*y+12.5+423*v)/2240)
    y, x = divmod(index, 4)
    return ((768*x+16.5+735*u)/3072, 1-(768*y+16.5+735*v)/3072)


def dress(name, covers=()):
    if name not in PRINTS:
        return
    h = Workshop('店頭広告')
    b, r, p = h.box, h.rod, h.paint
    bronze = p('Dull brass', '9c7641',.34,.59)
    oak = p('Stained oak', '67372a',.58,.09)
    bone = p('Ivory card', 'ded6bb',.76,.01,.105)
    dark = p('Worn black enamel', '2a2627',.48,.18)
    gum = p('Cellophane tape', 'c9bd98',.22,.17,.13)
    thread = p('Braided string', '635744',.79,.01)

    def sheet(index, x,y,z, width, height=None, *, yaw=0, lean=0, twist=0,
              curl=.002, glow=.45, tape=False):
        height = height or width*1.4142
        origin = Vector((x,y,z))
        rot = Euler((lean,twist,yaw),'XYZ').to_matrix()
        right, up = rot @ Vector((-1,0,0)), rot @ Vector((0,0,1))
        normal = right.cross(up)
        m = p('Coated paper %02d'%index,'fffaf0',.38 if index>=12 else .68,.015,glow)
        m['press'] = index
        m['press_origin'] = origin
        m['press_right'] = right/width
        m['press_up'] = up/height
        tree = m.node_tree
        colour = tree.nodes.new('ShaderNodeTexImage')
        colour.image = atlas(index)
        colour.location=(-420,230)
        for port in ('Base Color','Emission Color'):
            tree.links.new(colour.outputs['Color'],tree.nodes['Principled BSDF'].inputs[port])
        def point(u,v):
            bow = curl*((2*u)**4 + (2*v)**4*(1.16-u) + .28*sin(4*pi*u+.7)*cos(pi*v))
            return origin+right*(u*width)+up*(v*height)+normal*bow
        n = 5 if curl else 1
        for j in range(n):
            for i in range(n):
                h.sheet(m,[point((i+a)/n-.5,(j+c)/n-.5) for a,c in
                            ((0,0),(1,0),(1,1),(0,1))],normal)
        if tape:
            for i in (-1,1):
                u=.416*i
                a=point(u-.038,.453)+normal*.002
                c=point(u+.014,.547)+normal*.002
                h.sheet(gum,[a-right*.009,a+right*.009,c+right*.009,c-right*.009],normal)

    def hanging(index, x,y,z, width, hook, height=None):
        height=height or width*1.4142
        a = z+height*.5
        b(oak,x,y-.016,z,width+.036,.025,height+.046,.006)
        b(bone,x,y-.004,z,width+.007,.006,height+.009)
        sheet(index,x,y,z,width,height,curl=.0005)
        for k in (-1,1):
            u=x+k*width*.375
            r(bronze,(u,y-.019,a+.009),(u,y+.005,a+.009),.008,7)
            r(thread,(u,y-.011,a+.011),(x,y-.011,hook),.0028,5)
        r(bronze,(x,y-.03,hook),(x,y+.004,hook),.009,8)

    def rack(index, x,y,z, width, height):
        # Rolled aluminium poster rails and chromed spring clips.
        sheet(index,x,y,z,width,height,curl=.003,glow=.52)
        for side in (-1,1):
            v=z+side*height*.5
            r(bronze,(x-width*.518,y+.004,v),(x+width*.518,y+.004,v),.009,7)
            u=x+side*width*.38
            b(dark,u,y+.005,z+height*.5,.037,.024,.031,.003)
            r(thread,(u,y,z+height*.5),(u,y,2.118),.0025,5)

    if name=='soba':
        sheet(48,-2.018,-.064,1.52,.445,tape=True,curl=.0013,glow=.36)
    elif name=='yakitori':
        rack(49,2.294,-.125,1.48,.442,.625)
    elif name=='sushi':
        sheet(50,1.827,-.095,1.49,.38,tape=True,twist=-.012,glow=.35)
    elif name=='kanban':
        sheet(51,0,.159,.598,.438,lean=.235,curl=.0011,glow=.21)
    elif name=='bunko':
        for i,x in enumerate((.655,.125,-.405,-.935,-1.465,-1.995)):
            sheet((16,28,24,25,26,29)[i],x,-.271,1.184,.386,.386,curl=0)
    elif name=='lounge':
        for i,x in enumerate((.085,-1.445)):
            sheet(30+i,x,-2.302,1.896,1.182,1.182,curl=0,glow=.31)
    elif name=='clocks':
        rack(32,-2.256,-.092,1.596,.521,.737)
        hanging(8,-1.724,-.101,1.606,.17,2.113)
    elif name=='pharmacy':
        rack(33,-2.214,-.092,1.546,.557,.788)
        hanging(8,1.094,-.101,1.59,.17,2.113)
    elif name=='electronics':
        # A blue sales poster against the end of the stereo cabinet.
        rack(35,-2.31,-.082,1.674,.46,.646)
        sheet(0,-1.445,-.005,.343,.162,tape=True,twist=.019)
        sheet(9,-.366,-.094,.926,.121,.141,curl=0)
        sheet(4,.738,-.079,1.922,.208,tape=True)
    elif name=='barber':
        sheet(11,-2.185,-.105,1.207,.443,.606,curl=0)
        rack(2,.875,-.092,.946,.48,.68)
        sheet(9,1.423,-.097,.926,.116,.141,curl=0)
    elif name=='records':
        rack(34,-2.314,-.085,1.646,.431,.607)
        sheet(1,-.244,-.063,.416,.195,tape=True,twist=-.01)
        hanging(8,-1.277,-.096,1.608,.164,2.113)
        # Printed jackets over the two large front display discs and the
        # feature album. The real vinyl rim remains visible on one side.
        for j,x in enumerate((.374,1.849)):
            sheet((18,16)[j],x+.084,-.067,.459,.47,.47,curl=0)
        for index,x,y,z,d,angle,turn in covers:
            # The overprinted obi strips on the underlying sleeve stand
            # about 8 mm proud. Offset along its own normal, even at a tilt.
            n=Euler((angle,0,turn),'XYZ').to_matrix() @ Vector((0,.011,0))
            sheet(index,x+n.x,y+n.y,z+n.z,d,d,lean=angle,yaw=turn,curl=0)
        sheet(27,-2.026,-1.065,1.603,.644,.644,lean=.092,curl=0)
    elif name=='inn':
        hanging(5,1.391,.037,1.245,.284,1.776)
    elif name=='ceramics':
        sheet(6,-2.291,-.079,.795,.303,tape=True,twist=.027)
        hanging(8,.998,-.04,1.683,.162,2.09)
    elif name=='kimono':
        sheet(7,2.305,-.079,.81,.31,tape=True,twist=-.029)
    elif name=='tenant':
        sheet(10,.097,-.641,1.609,.23,tape=True,twist=.02,glow=.28)
    elif name=='lobby':
        sheet(10,-.622,-.094,1.78,.233,tape=True,glow=.22)
    elif name=='counter':
        sheet(3,-2.035,-.116,1.196,.546,tape=True,twist=.006)
        sheet(4,1.387,-.095,1.705,.238,tape=True)
    elif name=='atelier':
        sheet(4,2.125,-.097,1.667,.217,tape=True,glow=.27)
    group=bpy.context.collection
    before=set(group.objects)
    h.finish('印刷 • Posters, hanging boards and labels')
    ob,=set(group.objects)-before
    mesh=ob.data
    coords=mesh.uv_layers.new(name='Paper')
    for face in mesh.polygons:
        mat=mesh.materials[face.material_index]
        if 'press' in mat:
            for i in face.loop_indices:
                coords.data[i].uv=uv(mat,mesh.vertices[mesh.loops[i].vertex_index].co)
