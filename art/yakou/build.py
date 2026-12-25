"""夜光 • Night shift at Yumoto, Shōwa 61. Build in a clean Blender 5.3 scene."""
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
EXPORT = HERE.parents[1] / 'public/assets/models/yakou'
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']
PARTS = {
    'yoru': ('01 • 夜勤  Evening cab', (0, -1.86, 0)),
    'denwa': ('02 • 電話  Public telephone', (2.36, 1.08, .135)),
}


def build(names=None, save=True):
    scene = bpy.context.scene
    if scene.objects and not scene.get('night_shift'):
        raise RuntimeError('Use a fresh Blender scene')
    scene['night_shift'] = True
    scene.name = 'Night shift • 湯本'
    scene.unit_settings.system = 'METRIC'
    EXPORT.mkdir(parents=True, exist_ok=True)
    view = bpy.context.view_layer
    for model in names or PARTS:
        label, shift = PARTS[model]
        group = scene.collection.children.get(label)
        if not group:
            group = bpy.data.collections.new(label)
            scene.collection.children.link(group)
        for ob in list(group.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        view.active_layer_collection = view.layer_collection.children[label]
        try:
            runpy.run_path(str(HERE / (model + '.py')))
            for ob in group.objects:
                ob.location += Vector(shift)
            view.update()
            bake(model, group, shift, EXPORT)
        finally:
            view.active_layer_collection = view.layer_collection
    if save:
        studio()


def studio():
    scene = bpy.context.scene
    assert all(scene.collection.children.get(label) for label, _ in PARTS.values())
    runpy.run_path(str(HERE / 'studio.py'))['stage'](scene)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'Night shift.blend'), compress=True)


if __name__ == '__main__':
    build()
