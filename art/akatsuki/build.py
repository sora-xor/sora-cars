"""Build via Blender MCP in a fresh scene, then bake the four fittings as one mesh."""
from pathlib import Path
import bpy
import runpy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]


def build():
    scene = bpy.context.scene
    if scene.objects:
        raise RuntimeError('Use an empty Blender scene')
    scene.name = '暁 • 横断歩道橋 1986'
    scene.unit_settings.system = 'METRIC'
    view = bpy.context.view_layer
    def group(name):
        col = bpy.data.collections.new(name)
        scene.collection.children.link(col)
        view.active_layer_collection = view.layer_collection.children[col.name]
        return col
    kit = runpy.run_path(str(HERE / 'crossing.py'))
    col = group('01 • Akatsuki')
    kit['assembly']()
    view.update()
    dest = ROOT / 'public/assets/models/akatsuki'
    dest.mkdir(parents=True, exist_ok=True)
    bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']
    bake('akatsuki', col, (0,0,0), dest)
    runpy.run_path(str(HERE / 'studio.py'))['stage'](scene, group('02 • Street and lighting'), kit)
    view.active_layer_collection = view.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'Akatsuki.blend'), compress=True)


if __name__ == '__main__':
    build()
