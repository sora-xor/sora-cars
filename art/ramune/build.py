"""Ramune • coin machine made for a one-metre bay on a shopping street."""
from pathlib import Path
import runpy
import bpy

HERE = Path(__file__).resolve().parent
TARGET = HERE.parents[1] / 'public/assets/models/ramune'


def build(display=True):
    scene = bpy.context.scene
    if scene.objects and not scene.get('ramune'):
        raise RuntimeError('Start with an empty scene')
    scene['ramune'] = True
    scene.name = 'Ramune • 昭和61年'
    scene.unit_settings.system = 'METRIC'
    view = bpy.context.view_layer
    label = '01 • ラムネ'
    g = scene.collection.children.get(label)
    if not g:
        g = bpy.data.collections.new(label)
        scene.collection.children.link(g)
    for ob in list(g.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    view.active_layer_collection = view.layer_collection.children[label]
    try:
        runpy.run_path(str(HERE / 'machine.py'))
        view.update()
        bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']
        TARGET.mkdir(parents=True, exist_ok=True)
        bake('ramune', g, (0,0,0), TARGET)
    finally:
        view.active_layer_collection = view.layer_collection
    if display:
        studio()


def studio():
    scene = bpy.context.scene
    runpy.run_path(str(HERE / 'studio.py'))['stage'](scene)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'Ramune.blend'), compress=True)


if __name__ == '__main__':
    build()
