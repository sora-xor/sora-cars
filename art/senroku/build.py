"""Rain after dusk • two kinds of inn signs and a coupe's lower rear panel."""
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
MODELS = {
    'onsen': ('01  温泉 • Roof cabinet', (0, 0, 0)),
    'ryokan': ('02  旅館 • Projecting sign', (0, 2.26, 0)),
    'valance': ('03  車体 • Lower rear panel', (0, 0, -1.25)),
}
DEST = HERE.parents[1] / 'public/assets/models/senroku'
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']


def build(names=None, save=True):
    scene = bpy.context.scene
    if scene.objects and not scene.get('after_rain'):
        raise ValueError('Start from an empty scene')
    scene['after_rain'] = True
    scene.name = 'After rain • 昭和六十一年'
    scene.unit_settings.system = 'METRIC'
    view = bpy.context.view_layer
    DEST.mkdir(parents=True, exist_ok=True)
    for model in names or MODELS:
        name, shift = MODELS[model]
        group = scene.collection.children.get(name)
        if group is None:
            group = bpy.data.collections.new(name)
            scene.collection.children.link(group)
        for ob in list(group.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        view.active_layer_collection = view.layer_collection.children[name]
        try:
            runpy.run_path(str(HERE / (model + '.py')))
            for ob in group.objects:
                ob.location += Vector(shift)
            view.update()
            bake(model, group, shift, DEST)
        finally:
            view.active_layer_collection = view.layer_collection
    if save:
        save_scene()


def save_scene():
    scene = bpy.context.scene
    assert all(scene.collection.children.get(label) for label, _ in MODELS.values())
    runpy.run_path(str(HERE / 'studio.py'))['stage'](scene)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'After rain.blend'), compress=True)


if __name__ == '__main__':
    build()
