"""Run with Blender MCP from an empty session."""
from pathlib import Path
import bpy
import runpy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]


def build():
    scene = bpy.context.scene
    if scene.objects and not scene.get('mikage'):
        raise RuntimeError('Use an empty Blender session')
    scene['mikage'] = True
    scene.name = '海運会館 • 横浜 1986'
    for collection in list(scene.collection.children):
        for obj in list(collection.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.collections.remove(collection)
    scene.unit_settings.system = 'METRIC'
    view = bpy.context.view_layer
    def group(name):
        col = bpy.data.collections.new(name)
        scene.collection.children.link(col)
        view.active_layer_collection = view.layer_collection.children[name]
        return col
    kit = runpy.run_path(str(HERE / 'hall.py'))
    col = group('01 • Mikage')
    kit['hall']()
    view.update()
    dest = ROOT / 'public/assets/models/mikage'
    dest.mkdir(parents=True, exist_ok=True)
    bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']
    bake('mikage', col, (0,0,0), dest)
    studio = HERE / 'studio.py'
    if studio.exists():
        runpy.run_path(str(studio))['stage'](scene, group('02 • Quay and lighting'), kit)
    view.active_layer_collection = view.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'Mikage.blend'), compress=True)


if __name__ == '__main__':
    build()
