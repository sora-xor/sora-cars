"""Generate the editable shopping street study and bake its independent game meshes."""
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/showa'
SOURCE = HERE / 'Evening service.blend'
MODELS = {
    # Translations in the display street, removed on export.
    'shop': ('01  喫茶店 • Coffee house', (0, 0, 0)),
    'taxi': ('02  駅前 • Station taxi', (.64, 4.09, -.13)),
    'lantern': ('03  街路灯 • Cast lanterns', (3.18, 2.06, -.13)),
    'pole': ('04  電柱 • Distribution pole', (-3.35, 1.99, -.13)),
    'hatch': ('05  後部 • Coupe trim', (-8.13, 3.01, .22)),
}
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']


def build(names=None, save=True):
    scene = bpy.context.scene
    view = bpy.context.view_layer
    if not scene.get('evening_service') and scene.objects:
        raise ValueError('Begin in a new empty scene')
    scene['evening_service'] = True
    scene.name = 'Evening service • 昭和六十一年'
    scene.unit_settings.system = 'METRIC'
    DEST.mkdir(parents=True, exist_ok=True)
    for name in names or MODELS:
        label, offset = MODELS[name]
        group = scene.collection.children.get(label)
        if group is None:
            group = bpy.data.collections.new(label)
            scene.collection.children.link(group)
        for ob in list(group.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        view.active_layer_collection = view.layer_collection.children[label]
        try:
            runpy.run_path(str(HERE / (name + '.py')))
            for ob in group.objects:
                ob.location += Vector(offset)
            view.update()
            assert len(group.objects)
            bake(name, group, offset, DEST)
        finally:
            view.active_layer_collection = view.layer_collection
    if save:
        save_scene()


def save_scene():
    scene = bpy.context.scene
    assert all(scene.collection.children.get(label) for label, _ in MODELS.values())
    runpy.run_path(str(HERE / 'display.py'))['stage'](scene)
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE), compress=True)


if __name__ == '__main__':
    build()
