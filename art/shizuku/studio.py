"""Standalone lighting rig for the assembled eyes, lashes and hair tips."""
from pathlib import Path
from runpy import run_path
import bpy
import bmesh
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ART = HERE.parent
OUT = ART.parent/'output/realism/twentyfifth'
scene = bpy.context.scene
studio = run_path(str(ART/'kinu/studio.py'))


def load(source, names):
    with bpy.data.libraries.load(str(ART/source)) as (_,data):
        data.objects = names.copy()
    assert all(data.objects), names
    return data.objects


def remove_coarse(mesh, head):
    edit = bmesh.new()
    edit.from_mesh(mesh)
    if head:
        # Remove the fallback lashes so there is just one lash line.
        old = [face for face in edit.faces if face.material_index==1]
        bmesh.ops.delete(edit,geom=old,context='FACES')
    else:
        # Replace the disconnected six-point tufts at the hem. Leave
        # the main cap and the larger arcs over the crown untouched.
        remaining = set(edit.verts)
        trim = []
        while remaining:
            pending = [remaining.pop()]
            island = []
            while pending:
                point = pending.pop()
                island.append(point)
                for edge in point.link_edges:
                    near = edge.other_vert(point)
                    if near in remaining:
                        remaining.remove(near)
                        pending.append(near)
            if len(island)==6:
                trim.extend(island)
        bmesh.ops.delete(edit,geom=trim,context='VERTS')
    edit.to_mesh(mesh)
    edit.free()
    mesh.update()


def assemble():
    assert not len(bpy.data.objects), 'Start with an empty file'
    scene.name = '雫 • Window light'
    scene.timeline_markers.clear()
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.length_unit = 'MILLIMETERS'
    eyes = load('shizuku/Shizuku.blend',['Window side','Street side'])
    base, = load('hitomi/Hitomi.blend',['Portrait'])
    remove_coarse(base.data,True)
    skin = studio['dermis']()
    shade = run_path(str(HERE/'film.py'))['shade']
    names = ['Pageboy','Silver temples']
    # Match the two Suhada colour projections, whose arches are about
    # 20 mm above the pupil line. Use the lower arch for the silver cut.
    brushes = load('kinu/Kinu.blend', names+[name+' • wave' for name in names]+['Brow 58','Brow 51','Curled lashes'])
    caps = load('nagisa/Nagisa.blend',[name+' · foundation' for name in names])
    stage = bpy.data.collections.new('Street lighting')
    scene.collection.children.link(stage)
    for i,name in enumerate(names):
        group = bpy.data.collections.new(name)
        scene.collection.children.link(group)
        offset = .37*i
        def place(ob):
            ob.location = (offset,0,0)
            group.objects.link(ob)
        portrait = base.copy()
        portrait.name = 'Portrait • '+name
        portrait.data = base.data.copy()
        portrait.data.materials[0] = skin
        studio['surface_uv'](portrait.data,i)
        place(portrait)
        for ob in eyes:
            shell = ob.copy()
            shell.data = ob.data.copy()
            place(shell)
            shade(shell,skin,i)
            mod = shell.modifiers.new('Wet surface','SUBSURF')
            mod.render_levels = mod.levels = 1
        cap = caps[i]
        remove_coarse(cap.data,False)
        place(cap)
        mod = cap.modifiers.new('Turned hem','SUBSURF')
        mod.render_levels = 2
        dark = (.012,.007,.005) if not i else (.076,.064,.059)
        hair = studio['material'](name+' • oil',dark,.42)[0]
        for ob in (brushes[i],brushes[2+i],brushes[4+i],brushes[-1] if not i else brushes[-1].copy()):
            place(ob)
            if ob is brushes[i] or ob is brushes[2+i]:
                ob.data.materials[0] = hair
            elif ob is brushes[4+i] or not i:
                ob.data.materials[0] = studio['material'](ob.name,(.023,.013,.008),.49)[0]
            if ob.type=='CURVE':
                ob.data.bevel_resolution = 2
                for spline in ob.data.splines:
                    spline.use_smooth = True
        aim = (offset-.032,-.110,.001 if not i else .005)
        data = bpy.data.cameras.new(name)
        data.clip_start = .002
        data.lens = 115 if not i else 95
        data.dof.use_dof = True
        data.dof.aperture_fstop = 35
        data.dof.aperture_blades = 8
        point = (offset-.106,-.302,.011) if not i else (offset-.138,-.398,.026)
        camera = studio['look_at'](stage,name,point,aim,data)
        data.dof.focus_distance = (camera.location-Vector(aim)).length
        marker = scene.timeline_markers.new(name,frame=1+i*24)
        marker.camera = camera
        if not i:
            scene.camera = camera
            target = portrait
    lamp = studio['lightbox']
    lamp(stage,'Paper screen',(-.32,-.54,.40),(.05,0,0),8.7,(1.,.86,.73),.42)
    lamp(stage,'Cloud fill',(.45,-.66,.13),(.24,0,0),4.2,(.68,.80,1.),.48)
    lamp(stage,'Door',(-.06,-.51,.118),(.0,0,0),.29,(.79,.91,1.),.065)
    lamp(stage,'Room',(.27,.15,.29),(.24,0,0),6.7,(1.,.76,.51),.26)
    world = bpy.data.worlds.new('Blue grey')
    world.use_nodes = True
    world.node_tree.nodes.get('Background').inputs['Color'].default_value = (.12,.14,.19,1.)
    scene.world = world
    scene.frame_end = 48
    scene.frame_set(1)
    scene.render.engine = 'CYCLES'
    scene.render.resolution_x,scene.render.resolution_y = 1520,1012
    scene.render.resolution_percentage = 100
    scene.cycles.samples = 24
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = '//Shizuku'
    bpy.context.view_layer.update()
    bpy.context.view_layer.objects.active = target
    target.select_set(True)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                view = area.spaces.active
                view.region_3d.view_perspective = 'CAMERA'
                view.clip_start = .0003
                view.overlay.show_overlays = False
                view.shading.color_type = 'MATERIAL'
                view.shading.show_cavity = True
                view.shading.cavity_type = 'BOTH'
    bpy.data.orphans_purge(do_recursive=True)
    print('Packed',[(image.name,tuple(image.size)) for image in bpy.data.images if image.packed_file])
    OUT.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'ShizukuStudio.blend'),compress=True)


if __name__=='__main__':
    assemble()
