"""Window seats above the station square. Run from an empty Blender scene."""
from pathlib import Path
import runpy
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/engawa'


def build():
    scene = bpy.context.scene
    if scene.objects and not scene.get('engawa'):
        raise RuntimeError('Build Engawa in an empty scene')
    scene['engawa'] = True
    scene.name = '湯本 • Window seats, 1986'
    scene.unit_settings.system = 'METRIC'
    for group in list(scene.collection.children):
        for ob in list(group.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.collections.remove(group)
    view = bpy.context.view_layer
    make = runpy.run_path(str(HERE / 'room.py'))['make']
    bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']
    DEST.mkdir(parents=True, exist_ok=True)
    for name, label, offset in [('tsukimi','01 • 月見の間',1.245),('tsubaki','02 • 椿の間',-1.245)]:
        group = bpy.data.collections.new(label)
        scene.collection.children.link(group)
        view.active_layer_collection = view.layer_collection.children[label]
        make(name == 'tsukimi')
        for ob in group.objects:
            ob.location.x = offset
        view.update()
        bake(name,group,(offset,0,0),DEST)
    studio(scene)
    view.active_layer_collection = view.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'Engawa.blend'), compress=True)


def studio(scene):
    collection = bpy.data.collections.new('03 • Studio')
    scene.collection.children.link(collection)
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children[collection.name]
    def place(name, data, loc, target=None):
        ob = bpy.data.objects.new(name, data)
        collection.objects.link(ob)
        ob.location = loc
        if target:
            ob.rotation_euler = (Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
        return ob

    def light(name, pos, power, radius, colour, target=None):
        lamp = bpy.data.lights.new(name, 'AREA' if target else 'POINT')
        lamp.color = colour
        lamp.energy = power
        if target:
            lamp.shape = 'DISK'
            lamp.size = radius
        else:
            lamp.shadow_soft_size = radius
        place(name,lamp,pos,target)

    for name, offset, pos, lens in [
            ('03 • Tea service',(1.244,.38,.948),(.33,3.84,1.21),46),
            ('02 • Camellia',(-1.26,.47,.942),(-.94,3.826,1.29),45),
            ('01 • Across the square',(0,.43,.955),(.92,7.12,1.19),42)]:
        scene.camera = place(name,bpy.data.cameras.new(name),pos,offset)
        scene.camera.data.lens = lens
    light('Paper shade', (1.04,.435,.955),19,.24,(1,.524,.18))
    light('Screen return',(-.615,.264,1.21),17,.35,(1,.481,.149))
    light('Tatami',(1.54,.28,1.74),18,.21,(1,.494,.176))
    light('Street',(-3,3.14,4.87),236,3.2,(1,.55,.27),(0,.71,1))
    light('Twilight',(3.13,3.18,2.94),130,3.6,(.29,.54,1),(0,.72,.45))
    scene.world = bpy.data.worlds.new('Evening')
    scene.world.color = (.013,.016,.035)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'AgX'
    scene.render.resolution_x, scene.render.resolution_y = 2048,918
    scene.render.resolution_percentage = 100


if __name__ == '__main__':
    build()
