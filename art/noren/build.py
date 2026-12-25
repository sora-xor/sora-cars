"""A pair of hand-dyed soba shop curtains. Run in an empty Blender scene."""
from math import sin, cos, pi, exp, tau
from pathlib import Path
import json
import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
GAME = HERE.parents[1] / "src/game/three/period-city/generated/noren.json"
S = bpy.context.scene
W, H = .55, .72
NX, NY = 216, 240


def cloth_point(k, u, d):
    """Undeformed weave coordinates, increasing across the cloth and down."""
    a = u if k == 0 else 1-u
    p = 1 if k == 0 else -1
    # Each half was pressed differently. There is more slack near the parting.
    x = W*(u - .5 + k-.5) - p*(.0025 + d*d*(.002 + .019*a*a))
    x += .007*d*sin(k*3.6 + d*4.2 + a*1.4)
    sag = (1-d)*(.005*(sin(pi*a)**2) + .0018*cos(a*tau*2))
    curl = d*d*(.013*a**4 + .005*(1-a)**3 + .003*sin(a*9 + k + d*1.2))
    z = -H*d - sag + curl + k*.004*d
    # Two broad pleats, the pull of the loops near the rod, then two small
    # creases springing up from the mitred corners of the hem.
    wave = sin(tau*(1.56*a + .29 + .12*k + .15*d) + .18*sin(d*5.4))
    depth = (.011+.012*d)*wave + (.006+.008*d)*cos(4.6*pi*a - d*1.7 + k)
    depth += .007*sin(21*a+d*2.1)*exp(-d*4)
    depth += .009*cos(25*a + d*2.4 + k)*d**5
    depth += (.055-.033*k)*d*d*(.43 + a*a)
    y = -.032 - (1-exp(-8*d))*depth - .0013*sin(19*a+d*6)
    y += .00053*sin(76*a+3.8*d)*sin(6*d+k) + .00064*cos(125*d+12*a)*exp(-7*(1-d))
    return x, y, z


def export(panels):
    # Read the same positions seen by Cycles. Each sample encodes three
    # displacements in millimetres relative to the original flat cloth.
    data = []
    for k, ob in enumerate(panels):
        rows = []
        for j in (0, 52, 146, NY):
            row = []
            for i in range(0, NX+1, NX//6):
                x, y, z = ob.data.vertices[j*(NX+1)+i].co
                base_x = W * (i/NX - .5 + k-.5)
                row.append([round(v*1000) for v in (x-base_x, z+H*j/NY, -.032-y)])
            rows.append(row)
        data.append(rows)
    GAME.write_text(json.dumps(dict(width=W, height=H, drop=[0, 52/NY, 146/NY, 1],
                                    panels=data), separators=(',', ':'))+'\n')


def mesh(name, verts, faces, paint):
    m = bpy.data.meshes.new(name)
    m.from_pydata(verts, [], faces)
    m.update()
    obj = bpy.data.objects.new(name, m)
    S.collection.objects.link(obj)
    m.materials.append(paint)
    for f in m.polygons:
        f.use_smooth = True
    return obj


def material(name, rgb, rough=.7, metallic=0., glow=0., texture=None):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1.)
    mat.use_nodes = True
    tree = mat.node_tree
    add, link = tree.nodes.new, tree.links.new
    bsdf = tree.nodes.get('Principled BSDF')
    port = bsdf.inputs
    port['Base Color'].default_value = mat.diffuse_color
    port['Roughness'].default_value = rough
    port['Metallic'].default_value = metallic
    if glow:
        port['Emission Color'].default_value = mat.diffuse_color
        port['Emission Strength'].default_value = glow
    if texture:
        tex = add('ShaderNodeTexCoord')
        tex.location = (-1200,50)
        scale = add('ShaderNodeVectorMath')
        scale.operation = 'MULTIPLY'
        scale.location = (-980, 0)
        scale.inputs[1].default_value = texture
        link(tex.outputs['Object'], scale.inputs[0])
        noise = add('ShaderNodeTexNoise')
        noise.location = (-765,0)
        link(scale.outputs[0],noise.inputs['Vector'])
        noise.inputs['Scale'].default_value = 1
        noise.inputs['Detail'].default_value = 4
        bump = add('ShaderNodeBump')
        bump.location = (-282,-290)
        link(noise.outputs[0], bump.inputs['Height'])
        bump.inputs['Strength'].default_value = .58
        bump.inputs['Distance'].default_value = .00048
        link(bump.outputs[0],port['Normal'])
        ramp = add('ShaderNodeValToRGB')
        ramp.location = (-500,50)
        stops = ramp.color_ramp.elements
        stops[0].color, stops[1].color = (*[v*.28 for v in rgb],1), (*[v*1.6 for v in rgb],1)
        stops[0].position = .23
        stops[1].position = .77
        link(noise.outputs[0],ramp.inputs['Fac'])
        colour = ramp.outputs[0]
        if name == 'Indigo':
            port['Sheen Weight'].default_value = .21
            port['Sheen Tint'].default_value = (.58,.68,.9,1)
            attr = add('ShaderNodeAttribute')
            attr.attribute_name = 'Rice paste'
            attr.location = (-530,360)
            mix = add('ShaderNodeMixRGB')
            mix.location = (-190,200)
            link(attr.outputs['Fac'],mix.inputs[0])
            link(colour,mix.inputs[1])
            mix.inputs[2].default_value = (.69,.61,.49,1)
            cloud = add('ShaderNodeTexNoise')
            cloud.location = (-760,640)
            cloud.inputs['Scale'].default_value = 17
            cloud.inputs['Detail'].default_value = 6
            link(tex.outputs['Object'],cloud.inputs['Vector'])
            weather = add('ShaderNodeMixRGB')
            weather.location = (-10,430)
            weather.blend_type = 'MULTIPLY'
            weather.inputs[0].default_value = .61
            link(mix.outputs[0],weather.inputs[1])
            link(cloud.outputs[0],weather.inputs[2])
            colour = weather.outputs[0]
        link(colour,port['Base Color'])
    return mat


def stencil(k):
    # Original brush paths. Width at each control point follows brush pressure.
    glyphs = [
        [[(21,16,1),(27,25,8),(43,18,2.5),(71,15,5)],
         [(71,15,5.1),(61,21,6.2),(46,36,1.2),(13,52,3.9)],
         [(13,52,4.4),(36,49,2.5),(73,37,7.2),(91,43,2)],
         [(69,43,1.5),(24,54,1.2),(35,84,7.1),(68,86,6.1)]],
        [[(18,12,1.1),(30,22,8),(6,57,5),(18,83,3.6)],
         [(18,83,4.5),(18,77,3),(21,68,1.5),(27,62,.6)],
         [(34,37,.8),(47,44,6.4),(68,35,2.4),(83,31,4.3)],
         [(54,13,1.2),(74,12,8.3),(62,21,2.3),(67,68,5.7)],
         [(67,68,5.7),(68,95,5.2),(32,85,5.3),(40,73,3.5)],
         [(40,73,3.5),(46,63,1.4),(73,66,6.6),(87,79,4.7)],
         [(76,11,1.1),(80,13,2.1),(83,19,3.2),(85,21,2.6)],
         [(84,6,1.1),(89,8,2.1),(92,13,3.1),(93,15,2.3)]]]
    x, y = np.meshgrid(np.linspace(-8,108,NX+1), np.linspace(-27,118,NY+1))
    m = np.full_like(x, 100.)
    for stroke in glyphs[k]:
        for t in np.linspace(0,1,96):
            a,b,w = np.array([(1-t)**3,3*t*(1-t)**2,3*t*t*(1-t),t**3]) @ stroke
            m = np.minimum(m, (x-a)**2+(y-b)**2-w*w)
    return np.clip(.5 - m/6.,0.,1.).astype('f').reshape(-1)


def seam(name, path, r, paint):
    c = bpy.data.curves.new(name,'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution = '3D', r, 2
    spline = c.splines.new('POLY')
    spline.points.add(len(path)-1)
    for p, xyz in zip(spline.points,path):
        p.co = (*xyz,1)
    obj = bpy.data.objects.new(name,c)
    S.collection.objects.link(obj)
    c.materials.append(paint)


def panel(k, cotton, thread):
    point = lambda u,d: cloth_point(k,u,d)
    verts = [point(i/NX,j/NY) for j in range(NY+1) for i in range(NX+1)]
    faces = [(a,a+NX+1,a+NX+2,a+1) for a in range(len(verts)-NX-1) if a%(NX+1)<NX]
    ob = mesh('そば'[k]+' • Resist dye',verts,faces,cotton)
    dye = ob.data.attributes.new('Rice paste','FLOAT','POINT')
    dye.data.foreach_set('value',stencil(k))
    solid = ob.modifiers.new(name='Cotton', type='SOLIDIFY')
    solid.thickness = .001
    # Top: three small cloth loops wrapped around the bamboo rail.
    for anchor in (.105,.5,.895):
        rail = [(0.064, -.039), (.005,-.037),(-.012,-.03)]
        rail += [(-.012-.021*sin(t),-.009-.021*cos(t)) for t in np.linspace(0,pi,24)]
        rail += [(.005,.011),(.064,-.019)]
        vertices = [(point(anchor,0)[0]+dx,y,-z) for z,y in rail for dx in (-.023,.023)]
        quads = [(i,i+2,i+3,i+1) for i in range(0,len(vertices)-2,2)]
        loop = mesh('Folded tie',vertices,quads,cotton)
        loop.modifiers.new(name='Double cloth',type='SOLIDIFY').thickness=.0014
    for v, r, label in ((.006,.0019,'Heading'), (.067,.00075,'Heading stitch'),
                        (.958,.00090,'Hem stitch'), (.997,.0015,'Hem')):
        seam(label,[point(i/NX,v) for i in range(NX+1)],r,thread)
    # Visible running stitch along the double-thickness bottom hem.
    for i in range(0,NX,2):
        stitch = [Vector(point((i+q)/NX,.965))+Vector((0,-.00042,0)) for q in (0,.5,1.12)]
        seam('Top stitch',stitch,.00041,thread)
    for u in (.003,.997,.025,.975):
        seam('Selvedge',[point(u,j/NY) for j in range(NY+1)],.00156 if u<.01 or u>.99 else .00073,thread)
    return ob


def box(name, p, size, paint, bevel=.004):
    w,d,h = [x/2 for x in size]
    corners = [(a,b,c) for c in (-h,h) for a,b in ((w,d),(-w,d),(-w,-d),(w,-d))]
    faces = [(0,3,2,1),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)]
    ob = mesh(name,corners,faces,paint)
    for f in ob.data.polygons:
        f.use_smooth = False
    ob.location = p
    mod = ob.modifiers.new(name='Soft corners',type='BEVEL')
    mod.width = bevel
    mod.segments = 3
    return ob


def rail(name, x, width, r, paint):
    bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=r,depth=width,location=(x,-.009,.012),rotation=(0,pi/2,0))
    ob=bpy.context.object
    ob.name=name
    ob.data.materials.append(paint)
    mod=ob.modifiers.new(name='Worn edge', type='BEVEL')
    mod.width=.00095
    mod.segments=3


def doorway():
    bamboo = material('Seasoned bamboo',(.34,.153,.064),.46,texture=(6,82,116))
    brass = material('Patinated brass',(.345,.234,.094),.34,.72)
    cedar = material('Cryptomeria',(.089,.024,.009),.49,texture=(128,124,5))
    lintel = material('Oiled keyaki',(.093,.034,.012),.44,texture=(5,128,123))
    rail('Bamboo rod', 0,1.58,.017,bamboo)
    for x in (-.69,-.415,-.11,.24,.575,.765):
        rail('Node',x,.007,.0194,bamboo)
    for side in (-1,1):
        x = .656*side
        rail('Keeper',x,.037,.024,brass)
        box('Lug',(x,.045,.02),(.037,.108,.018),brass)
        box('Socket',(x,.091,.02),(.065,.012,.101),brass)
        box('Cedar post',(x,.175,-.53),(.129,.16,1.95),cedar)
        for dz in (-.032,.033):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=.0055,location=(x,.086,dz+.02))
            bpy.context.object.data.materials.append(brass)
        for j in range(7):
            box('Lattice',(x+side*(.088+j*.041),.24,-.51),(.021,.045,1.96),cedar,.001)
    box('Lintel',(0,.17,.128),(2.58,.189,.18),lintel)
    box('Top rail',(0,.08,.141),(2.58,.028,.027),lintel)
    box('Bead',(0,.077,.074),(2.58,.03,.037),lintel)
    washi = material('Washi',(1,.54,.16),.9,glow=3.4)
    box('Screen',(0,1.8,-.58),(4,.06,2.42),washi)
    for i in range(22):
        box('Upright',((i-11)*.167,1.74,-.49),(.018,.034,2.78),cedar)
    for i in range(12):
        box('Transom',(0,1.735,(i-9)*.19),(4,.038,.021),cedar)
    box('Counter',(0,.76,-1.022),(3,.43,.13),lintel)
    box('Door',(.61,.49,-.53),(.62,.075,1.95),washi)
    for i in range(13):
        box('Grille',(.321+i*.048,.424,-.53),(.026,.063,1.96),cedar)
    for i in range(6):
        box('Bead',(.605,.411,-1.38+i*.284),(.61,.04,.035),lintel)


def studio():
    target = Vector((0,-.053,-.326))
    bpy.ops.object.camera_add(location=(1.035,-2.58,-.612))
    camera = S.camera = bpy.context.object
    camera.data.lens = 67
    camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.dof.use_dof=True
    camera.data.dof.focus_distance=(target-camera.location).length
    camera.data.dof.aperture_fstop=5.
    for xyz,power,rgb,size in [((-1.15,-.46,.47),43,(1,.68,.4),.51),
                               ((.63,-1.49,.67),24,(.68,.78,1.),.9),
                               ((-.34,.31,-.12),12,(1.,.46,.14),.38)]:
        bpy.ops.object.light_add(type='AREA',location=xyz)
        ob=bpy.context.object
        ob.data.energy,ob.data.size,ob.data.color=power,size,rgb
        ob.rotation_euler=(target-ob.location).to_track_quat('-Z','Y').to_euler()
    S.world = bpy.data.worlds.new('Blue hour')
    S.world.use_nodes = True
    S.world.node_tree.nodes['Background'].inputs[0].default_value=(.058,.079,.11,1)
    S.render.engine = 'CYCLES'
    S.render.resolution_x, S.render.resolution_y = 1350, 900
    S.render.image_settings.file_format='PNG'
    S.cycles.samples = 32
    S.cycles.max_bounces=5
    S.cycles.use_denoising=True
    S.unit_settings.system='METRIC'


if __name__ == '__main__':
    if S.objects:
        raise RuntimeError('Build the noren in an empty scene.')
    indigo = material('Indigo',(.015,.035,.082),.87,texture=(490,560,360))
    thread = material('Indigo stitch',(.041,.068,.12),.86)
    panels = [panel(k,indigo,thread) for k in (0,1)]
    export(panels)
    doorway()
    studio()
    files=bpy.context.preferences.filepaths
    save=files.save_version
    try:
        files.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Noren.blend'),compress=True)
    finally:
        files.save_version=save
