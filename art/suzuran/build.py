"""Paired opal street lantern. Dimensions in metres, flag on the -X side."""
from math import cos, sin, tau
from pathlib import Path
from runpy import run_path
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
Workshop = run_path(str(HERE.parent/'roads/coachworks.py'))['Workshop']


def fixture():
    w = Workshop('Suzuran')
    enamel = w.paint('Baked enamel', '59655e', .38, .28)
    enamel['dye'] = True
    bronze = w.paint('Spun bronze', 'b89659', .34, .62)
    dark = w.paint('Gasket', '221d1c', .77, .02)
    rim = w.paint('Nickel', 'b7b6a9', .29, .73)
    iron = w.paint('Cast foot', '393737', .54, .36)
    glass = w.paint('Opal', 'ffe8c5', .23, .02, 2.85)
    glaze = w.paint('Opal return', 'dfc59d', .32, .02, 1.41)

    def spun(x, profile, n=12):
        # Profile starts at the bottom. The next finish is the face
        # leading up to that station. Roll the rim back into the seal.
        first = None
        for z, radius, material in profile:
            row = w.ring([(x+radius*cos(i*tau/n), radius*sin(i*tau/n), z) for i in range(n)])
            if first is None:
                first = row
                w.face(material, row[::-1])
            else:
                w.bridge(material, prev, row)
            prev = row
        w.face(material, prev)

    def part(title):
        w.finish(title)
        mesh = list(bpy.context.collection.objects)[-1].data
        # Split the bearing surfaces from the turned sections. The bake
        # transports these corner normals to the indexed game mesh.
        mesh.set_sharp_from_angle(angle=.94)
        for f in mesh.polygons:
            f.use_smooth = True

    # A ballast compartment at ankle height. A double bead sheds rain
    # above its access plate. The lowest course buries in a sloping walk.
    spun(0,[(-.09,.144,iron),(.205,.144,iron),(.215,.135,iron),(.236,.135,bronze),
            (.25,.117,iron),(.665,.109,enamel),(.691,.12,enamel),(.704,.12,bronze),
            (.722,.113,iron),(.78,.073,enamel),(.80,.073,bronze),(3.84,.057,enamel),
            (3.91,.081,iron),(4.067,.081,enamel),(4.093,.092,bronze),
            (4.117,.063,enamel),(4.208,.024,bronze)])
    for s in (-1,1):
        w.box(dark,0,.105*s,.458,.105,.02,.317,.008)
        w.box(enamel,0,.114*s,.458,.095,.014,.304)
        for z in (.338,.579):
            w.rod(rim,(0,.118*s,z),(0,.129*s,z),.009,6)
    for z in (1.8,3.42):
        w.rod(iron,(0,0,z-.04),(0,0,z+.04),.082,10)
        w.rod(bronze,(0,0,z+.027),(0,0,z+.037),.085,10)
        w.rod(enamel,(-.052,0,z),(-.572,0,z),.02,8)
        w.rod(bronze,(-.556,0,z),(-.581,0,z),.026,8)
    part('01 • Cast plinth, mast and banner arms')

    for s in (-1,1):
        # Formed tube with a separate gusset arch inside the bend.
        w.tube(enamel,[(x*s,0,z) for x,z in [
            (.045,3.952),(.183,4.019),(.286,4.053),(.384,4.062),
            (.454,4.05),(.49,4.019),(.5,3.972)]],.033,8)
        w.tube(bronze,[(x*s,0,z) for x,z in [
            (.029,3.745),(.123,3.761),(.188,3.798),(.224,3.846),(.237,3.925),(.215,4.027)]],.014,5)
        w.rod(bronze,(.5*s,0,3.941),(.5*s,0,4.004),.054,10)
    # Double-sided cast boss, a small flower in relief.
    for s in (-1,1):
        w.rod(bronze,(0,.049*s,3.977),(0,.083*s,3.977),.099,12)
        w.rod(iron,(0,.08*s,3.977),(0,.09*s,3.977),.084,12)
        for i in range(6):
            a = tau*i/6
            w.sheet(bronze, [(r*cos(a+d),.091*s,3.977+r*sin(a+d)) for r,d in
                              [(.009,0),(.042,.41),(.073,0),(.042,-.41)]],(0,s,0))
    part('02 • Bowed arms and flower bosses')
    for x in (-.5,.5):
        spun(x,[(3.489,.032,bronze),(3.506,.064,bronze),(3.522,.078,iron),
                (3.543,.08,glaze),(3.576,.138,glaze),(3.637,.185,glass),
                (3.698,.21,glass),(3.784,.22,glass),(3.843,.208,glass),
                (3.895,.176,glass),(3.91,.174,glaze)],24)
        spun(x,[(3.887,.185,dark),(3.898,.205,bronze),(3.908,.219,iron),
                (3.922,.219,bronze),(3.94,.185,enamel),(3.971,.106,enamel),
                (3.979,.052,iron)],24)
        # Thin basket stays cross the hinge plane. Leave the visible
        # faces of the white globe uninterrupted.
        for s in (-1,1):
            w.tube(bronze,[(x+s*r,0,z) for z,r in [
                (3.511,.049),(3.576,.154),(3.674,.216),(3.795,.231),(3.915,.205)]],.008,5)
            w.rod(rim,(x+s*.191,-.026,3.915),(x+s*.191,.026,3.915),.016,6)
    part('03 • Opal globes, cages and hinged caps')


def detail(kit):
    # Cycles study only, after export. Round the curves between control
    # points, but hold the returns, bearing faces and silhouette of the crest.
    for ob in kit.objects:
        mesh = ob.data
        crease = mesh.attributes.new('crease_edge', 'FLOAT', 'EDGE')
        sharp = mesh.attributes.get('sharp_edge')
        for edge in mesh.edges:
            if edge.is_loose or (sharp and sharp.data[edge.index].value):
                crease.data[edge.index].value = 1.
        curve = ob.modifiers.new('Turned surfaces', 'SUBSURF')
        curve.levels, curve.render_levels = 1, 2
        bevel = ob.modifiers.new('Rolled edge', 'BEVEL')
        bevel.width, bevel.segments, bevel.angle_limit = .0016, 3, .74
        bevel.harden_normals = True
    for mat in {m for ob in kit.objects for m in ob.data.materials}:
        nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
        inputs = nodes['Principled BSDF'].inputs
        def node(kind,x,y):
            result = nodes.new('ShaderNode'+kind)
            result.location = (x,y)
            return result
        position = node('NewGeometry',-1350,260).outputs['Position']
        if 'emit' in mat:
            # Circumferential pressed flutes match the close-range shader.
            height = node('SeparateXYZ',-1140,260)
            link(position,height.inputs[0])
            def op(operation,a,b,x,y):
                n = node('Math',x,y)
                n.operation = operation
                link(a,n.inputs[0])
                if isinstance(b,float):
                    n.inputs[1].default_value = b
                else:
                    link(b,n.inputs[1])
                return n.outputs[0]
            rad = op('MULTIPLY',height.outputs['Z'],425.,-960,260)
            flute = op('COSINE',rad,0.,-780,260)
            rib = op('MULTIPLY',flute,.066,-605,260)
            gain = op('ADD',rib,1.,-420,260)
            eye = node('LayerWeight',-1320,-170)
            centre = op('SUBTRACT',height.outputs['Z'],3.74,-1140,-150)
            radius = op('MULTIPLY',centre,centre,-960,-150)
            dim = op('MULTIPLY',radius,23.,-780,-150)
            falloff = op('ADD',dim,eye.outputs['Facing'],-605,-150)
            glow = op('SUBTRACT',falloff,1.52,-420,-150)
            lumens = op('MULTIPLY',glow,-float(mat['emit']),-220,-150)
            strength = op('MULTIPLY',lumens,gain,-40,-150)
            strength.node.use_clamp = False
            link(strength,inputs['Emission Strength'])
            texture = flute
        else:
            grain = node('TexNoise',-840,0)
            link(position,grain.inputs['Vector'])
            grain.inputs['Scale'].default_value = 345.
            grain.inputs['Detail'].default_value = 2.
            texture = grain.outputs['Fac']
        bump = node('Bump',-360,-480)
        bump.inputs['Distance'].default_value = .00025 if 'emit' in mat else .00014
        bump.inputs['Strength'].default_value = .38
        link(texture,bump.inputs['Height'])
        link(bump.outputs[0],inputs['Normal'])


def studio(scene):
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.render.resolution_x,scene.render.resolution_y = 1440,900
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new('Twilight')
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.012,.021,.044,1)
    def aim(data,point,at):
        ob = bpy.data.objects.new(data.name,data)
        bpy.context.collection.objects.link(ob)
        ob.location = point
        ob.rotation_euler = (Vector(at)-Vector(point)).to_track_quat('-Z','Y').to_euler()
        return ob
    for name,point,light,rgb in [
        ('Sky',(-1.2,1.8,6),135,(.65,.79,1)),('Window',(1.9,-.84,3.2),92,(1,.59,.32))]:
        lamp = bpy.data.lights.new(name,'AREA')
        lamp.energy,lamp.color,lamp.size = light,rgb,1.69
        aim(lamp,point,(0,0,3.6))
    data = bpy.data.cameras.new('From the road')
    data.lens = 72
    scene.camera = aim(data,(-1.32,3.25,2.94),(0,0,3.755))
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                view = area.spaces.active
                view.region_3d.view_perspective = 'CAMERA'
                view.shading.color_type = 'MATERIAL'
                view.overlay.show_overlays = False


def build():
    scene = bpy.context.scene
    if len(scene.objects):
        raise ValueError('Begin in an empty scene')
    scene.name = 'すずらん • 商店街'
    scene.unit_settings.system = 'METRIC'
    def group(name):
        collection = bpy.data.collections.new(name)
        scene.collection.children.link(collection)
        view = bpy.context.view_layer
        view.active_layer_collection = view.layer_collection.children[collection.name]
        return collection
    kit = group('01 • Suzuran')
    fixture()
    bpy.context.view_layer.update()
    dest = HERE.parents[1]/'public/assets/models/suzuran'
    dest.mkdir(exist_ok=True,parents=True)
    run_path(str(HERE.parent/'bake.py'))['bake']('suzuran',kit,(0,0,0),dest)
    detail(kit)
    group('02 • Studio')
    studio(scene)
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Suzuran.blend'),compress=True)


if __name__ == '__main__':
    build()
