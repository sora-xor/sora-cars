"""雨上がり • Nara on a spring morning.

Set the tableau 20 metres past the model collections. A second, low sun key
slips under the eaves from the lane. All the displayed models are linked
copies, so editing a source mesh changes it here as well.
"""
from math import sin, cos, pi
from pathlib import Path
from random import Random
import runpy

import bpy
from mathutils import Vector, Matrix

HERE = Path(__file__).resolve().parent
Workshop = runpy.run_path(str(HERE.parent / 'roads/coachworks.py'))['Workshop']
ZERO = Vector((0,20,0))
UP = Vector((0,0,1))


def stone(mat):
    """Damp basalt with granular highlights and broader patches of water."""
    nodes = mat.node_tree.nodes
    link = mat.node_tree.links.new
    def add(kind,x,y):
        n = nodes.new('ShaderNode'+kind)
        n.location = x,y
        return n
    def noise(position,scale,y,detail):
        n = add('TexNoise',-1100,y)
        link(position,n.inputs['Vector'])
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = .609
        n.inputs['Distortion'].default_value = .28
        return n.outputs['Fac']
    def remap(value,x,y,a,b,lo,hi):
        n = add('MapRange',x,y)
        link(value,n.inputs[0])
        for p,v in enumerate((a,b,lo,hi),1):
            n.inputs[p].default_value = v
        return n.outputs[0]
    pos = add('TexCoord',-1360,0).outputs['Object']
    aggregate = noise(pos,244,545,3)
    stony = noise(pos,22,175,5)
    wet = noise(pos,2,-200,5)
    bsdf = nodes['Principled BSDF']
    ramp = add('ValToRGB',-517,583)
    a,b = ramp.color_ramp.elements
    a.position, b.position = .26,.715
    for elem,scale in ((a,.45),(b,1.51)):
        elem.color = tuple(v*scale for v in mat.diffuse_color[:3]) + (1,)
    link(aggregate,ramp.inputs[0])
    color = add('MixRGB',-165,585)
    color.blend_type = 'MULTIPLY'
    color.inputs[2].default_value = (.59,.64,.71,1)
    link(remap(wet,-596,-40,.375,.525,0,1),color.inputs[0])
    link(ramp.outputs['Color'],color.inputs[1])
    link(color.outputs[0],bsdf.inputs['Base Color'])
    link(remap(wet,-783,-370,.341,.588,.52,.093),bsdf.inputs['Roughness'])
    bump = add('Bump',-548,186)
    bump.inputs['Distance'].default_value = .004
    bump.inputs['Strength'].default_value = .31
    link(stony,bump.inputs['Height'])
    grain = add('Bump',-217,168)
    grain.inputs['Distance'].default_value = .0007
    link(remap(wet,-825,83,.36,.563,.85,.11),grain.inputs['Strength'])
    link(aggregate,grain.inputs['Height'])
    link(bump.outputs[0],grain.inputs['Normal'])
    link(grain.outputs[0],bsdf.inputs['Normal'])


def floor():
    h = Workshop('石畳')
    rng = Random(660612)
    slabs = [h.paint('Andesite',c,.38,.04) for c in
             ('514d4b','595451','5a5654','544f4b','5b5553','565150','625955')]
    for mat in slabs:
        stone(mat)
    joint = h.paint('Old mortar','25211f',.74,.037)
    seam = h.paint('Water channel','201e20',.24,.082)
    grille = h.paint('Iron drain','403933',.26,.74)
    lip = h.paint('High spots','75655b',.31,.74)
    h.box(joint,0,1,-.069,14,4,.124)
    for row in range(7):
        for col in range(-8,9):
            x = col*.564 - .282*(row%2)
            y = row*.328+.163
            w = .559+rng.uniform(-.002,.002)
            d = .323+rng.uniform(-.002,.002)
            z = rng.uniform(-.00087,.00009)
            r = rng.uniform(.006,.013)
            loops = [[(a,b,z-k) for a,b in h.rect(x,y,w-e,d-e,r,2)]
                     for e,k in ((0,.036),(0,.004),(.008,0))]
            h.loft(rng.choice(slabs),loops)
    for i in range(-7,8):
        x = i*.667
        h.box(seam,x,2.381,-.004,.666,.162,.004)
        for side in (-1,1):
            h.box(grille,x,2.381+side*.071,.0005,.664,.016,.007)
        for j in range(20):
            xx = x+(j-9.5)*.0332
            h.box(grille,xx,2.381,.0005,.013,.136,.007)
            h.box(lip,xx+.004,2.381,.004,.002,.121,.001)
        h.box(rng.choice(slabs),x,2.549,-.072,.661,.168,.143,.007)
    h.box(slabs[2],0,4.285,-.213,14,3.34,.18)
    h.finish('01 • Dark stone flags, wet curb and catch drain')

    # A few freshly shed petals from the planter and strands of grass
    # growing in the joints along the house.
    pink = [h.paint('Fallen blossom',c,.46,.01) for c in ('eb8182','cc7970','c9a099','b39c86')]
    green = [h.paint('Grass',c,.54,.01) for c in ('48551e','707337','364f27')]
    for i in range(47):
        p = Vector((rng.gauss(1.05 if i < 31 else -.74,.366),
                    rng.uniform(.495,1.916),.001))
        a = i*2.39996
        u = Vector((cos(a),sin(a),0))*rng.uniform(.016,.036)
        v = UP.cross(u)
        colour = rng.choice(pink)
        for side in (-1,1):
            h.sheet(colour,[p+u*x + v*(y*side) + UP*z for x,y,z in (
                (0,0,0),(.32,.28,.001),(.86,.31,.003),(1,.12,.005),(.93,0,.003))],UP)
    for i in range(15):
        foot = Vector((rng.uniform(-2.65,2.65),.081,0))
        for k in range(8):
            a = i + k*2.39996
            u = Vector((cos(a),sin(a),0))
            v = UP.cross(u)*.003
            m = foot + UP*.028 + u*.007
            top = foot + UP*rng.uniform(.03,.089) + u*rng.uniform(.014,.042)
            h.sheet(rng.choice(green),[foot,m-v,top,m+v],UP)
    h.finish('02 • Scattered petals and blades of grass')


def inn(group):
    """Re-use the indigo entrance, paper lights and tokonoma from Omotedōri."""
    runpy.run_path(str(HERE.parent / 'omote/inn.py'))
    # Pull the hanging scroll clear of the stag's antlers.
    for ob in group.objects:
        if 'Lacquered alcove' in ob.name:
            for vert in ob.data.vertices:
                x,y,z = vert.co
                if y < -2.299 and abs(x) < .9 and z > .67:
                    vert.co.x -= .469
                elif -2.211 < y < -1.76 and z >= .47598:
                    vert.co.x += .298
            ob.data.update()
        if 'Indigo shop curtain' in ob.name:
            ob.location.z += .043
    h = Workshop('雨宿り')
    timber = h.paint('Smoked cedar','432920',.46,.023)
    iron = h.paint('Worn iron','36302a',.39,.57)
    slate = h.paint('Roof tile','3b3a39',.41,.055)
    white = h.paint('Lime plaster','aa9781',.77,.01)
    h.box(white,0,-.726,3.7,9.86,1,2.38)
    h.box(slate,0,.013,2.644,8,.96,.114)
    h.box(timber,0,.475,2.612,8,.127,.142)
    for j in range(-16,17):
        h.box(timber,.231*j,.237,2.545,.061,.614,.084)
    for s in (-1,1):
        x = s*2.751
        h.box(timber,x,-.166,1.298,.11,.401,2.596)
        h.box(white,s*3.837,-.263,1.311,2.11,.422,2.619)
        h.rod(iron,(x,.084,.005),(x,.084,2.451),.044,12)
        for z in (.236,.933,1.788,2.342):
            h.rod(iron,(x,.084,z),(x,.084,z+.042),.049,12)
        h.tube(iron,[(x,.084,2.439),(x,.12,2.493),(x,.382,2.522),(x,.427,2.623)],.044,10)
        for j in range(20):
            h.box(timber,x+s*(j+1)*.096,-.023,.627,.092,.081,1.251)
        h.box(timber,s*3.694,-.013,1.247,1.89,.093,.077)
        h.box(timber,s*3.694,-.013,.073,1.89,.093,.146)
    h.finish('03 • Timber facade, tiled eaves and downpipes')

    # The perspective cameras see bright sky mirrored in some panes, but
    # the interior is lit almost entirely by the practicals and the alcove.
    for mat in {mat for ob in group.objects for mat in ob.data.materials if mat}:
        if 0 < mat.get('emit',0) < 1:
            practical = 'Shaded washi' in mat.name or 'Quiet room' in mat.name
            mat.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value *= .55 if practical else .21


def botany(collection):
    """Editable petal washes and cooler leaf bases over the common game palette."""
    for ob in collection.objects:
        mesh = ob.data
        if mesh.color_attributes.get('Bloom'):
            continue
        paints = {i:m for i,m in enumerate(mesh.materials) if m.get('hana') in (4,5)}
        if not paints:
            continue
        colors = []
        for face in mesh.polygons:
            if face.material_index not in paints:
                colors.extend([1,1,1,1]*face.loop_total)
                continue
            m = paints[face.material_index]
            r,g,b,_ = m.diffuse_color
            for j,vi in enumerate(face.vertices):
                x,y,z = mesh.vertices[vi].co
                if m['hana'] == 4:
                    sun = .61 + .533*z + .097*sin(62*x + 19*y - 51*z)
                    colors.extend((r*sun, g*sun, b*(.27+.76*sun), 1))
                elif face.loop_total == 8:
                    # Eight corners from the shared eye out around each sepal.
                    t = (.36,.65,1.09,1.19,1.21,1.13,.96,.72)[j]
                    colors.extend((r*t, g*t, b*(.28+.72*t), 1))
                elif face.loop_total == 3 and any(k in m.name for k in ('Coral','Peony','Shell pink')):
                    # The final corner of these fans lies towards the flower throat.
                    t = .67 if j == 2 else 1.1
                    colors.extend((r*(.49+.51*t), g*t, b*t, 1))
                else:
                    colors.extend((r,g,b,1))
        layer = mesh.color_attributes.new(name='Bloom',type='FLOAT_COLOR',domain='CORNER')
        layer.data.foreach_set('color',colors)
        for mat in paints.values():
            tree = mat.node_tree
            if tree.nodes.get('Bloom'):
                continue
            paint = tree.nodes.new('ShaderNodeVertexColor')
            paint.name = paint.layer_name = 'Bloom'
            paint.location = (-435,227)
            surface = tree.nodes['Principled BSDF']
            for port in ('Base Color','Emission Color'):
                tree.links.new(paint.outputs['Color'],surface.inputs[port])


def build(group,models):
    s = bpy.context.scene
    view = bpy.context.view_layer
    view.active_layer_collection = view.layer_collection.children[group.name]
    inn(group)
    floor()
    # The backdrop is isolated in this collection. No source object is
    # repositioned or hidden when the set is rebuilt.
    for ob in group.objects:
        ob.location += ZERO
    runpy.run_path(str(HERE.parent / 'omote/patina.py'))['finish'](group)
    for key in ('satsuki','ajisai','nanten'):
        botany(s.collection.children[models[key][0]])
    def place(key,x,y,angle=0,z=0,scale=1):
        label, origin = models[key]
        xf = (Matrix.Translation(ZERO + Vector((x,y,z))) @ Matrix.Rotation(angle,4,'Z')
              @ Matrix.Scale(scale,4) @ Matrix.Translation(-Vector(origin)))
        for source in s.collection.children[label].objects:
            ob = source.copy()
            ob.matrix_world = xf @ source.matrix_world
            group.objects.link(ob)
    place('shika',-.057,1.32,.414)
    place('satsuki',1.098,.382,.015)
    place('ajisai',-1.25,.365,-.064)
    place('yubin',1.405,1.035,.065)
    place('nanten',-1.969,.683,-.235)
    place('nanten',1.98,.495,.92,scale=1.18)
    place('kago',-1.159,.984,-.116)
    place('kago',-1.16,.983,pi-.112,.29)

    def look(ob,eye,target):
        ob.location = ZERO + Vector(eye)
        ob.rotation_euler = (Vector(target)-Vector(eye)).to_track_quat('-Z','Y').to_euler()

    def area(name,eye,target,power,size,tint,height=None):
        data = bpy.data.lights.new(name,'AREA')
        data.color = tint
        data.energy = power
        data.size = size
        if height:
            data.shape = 'RECTANGLE'
            data.size_y = height
        ob = bpy.data.objects.new(name,data)
        group.objects.link(ob)
        look(ob,eye,target)
    area('切れ間 • Warm break in the clouds',(4.22,1.622,3.145),(.52,1.21,.52),
         544,.92,(1,.846,.686))
    area('西空 • Open sky',(-2.62,3.63,4.45),(.23,1.32,.59),
         185,4.9,(.511,.71,1))
    area('朝 • Reflected light on the face',(2.924,3.041,1.525),(.45,1.47,1.01),
         46,1.6,(.938,.957,1),.552)
    area('縁側 • Light beneath the eaves',(-.922,.418,2.105),(.363,1.749,.648),
         133,.749,(1,.675,.345),.194)
    area('床の間 • Scroll',(.13,-1.329,2.028),(-.27,-2.451,1.5),
         14,.832,(1,.618,.294),.16)
    area('行灯 • Entry lamp',(-.64,-.37,.641),(-.572,.318,-.26),
         4,.314,(1,.571,.208),.27)
    area('路地 • Sky between houses',(-4.396,-.03,1.253),(-1.27,1.085,.826),
         138,.945,(.548,.634,1),1.918)
    s.world = bpy.data.worlds.new('薄曇り • Bright after rain')
    s.world.use_nodes = True
    bg = s.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (.149,.195,.284,1)
    bg.inputs[1].default_value = .64
    s.render.engine = 'CYCLES'
    s.cycles.samples = 40
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 5
    s.render.resolution_x, s.render.resolution_y = 2400,1350
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = 'PNG'
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.view_settings.exposure = -.033
    for name,eye,focus,lens,fstop in (
        ('01 • 雨上がり',(.699,5.406,1.193),(.045,1.352,.805),40.8,2.6),
        ('02 • 鹿',(1.72,2.991,1.359),(.539,1.595,1.087),69,3.25),
        ('03 • 紫陽花',(-.513,1.36,1.084),(-1.216,.367,.715),41,5.5),
        ('04 • 皐月',(.215,1.127,1.133),(1.135,.36,.653),44,5.75),
        ('05 • 通り土間',(-.662,7.575,1.457),(0,.63,1.126),43,6.3),
        ('06 • ソラビール',(-.661,2.612,1.102),(-1.162,.98,.321),46,6.2),
        ('07 • 郵便',(2.34,3.697,1.053),(1.489,1.056,.681),35,4.5),
        ('08 • 南天',(-2.844,2.54,1.153),(-1.87,.685,.516),31,4.8),
    ):
        data = bpy.data.cameras.new(name)
        data.lens = lens
        data.clip_start = .025
        data.clip_end = 85
        data.dof.use_dof = True
        data.dof.aperture_fstop = fstop
        data.dof.aperture_blades = 9
        data.dof.focus_distance = (Vector(focus)-Vector(eye)).length
        ob = bpy.data.objects.new(name,data)
        group.objects.link(ob)
        look(ob,eye,focus)
        if name.startswith('01'):
            s.camera = ob
    view.update()
    for screen in bpy.data.screens:
        for area3d in screen.areas:
            if area3d.type == 'VIEW_3D':
                space = area3d.spaces.active
                space.overlay.show_overlays = False
                space.shading.color_type = 'MATERIAL'
                space.shading.show_cavity = True
                space.region_3d.view_perspective = 'CAMERA'
                space.region_3d.view_camera_zoom = 7
