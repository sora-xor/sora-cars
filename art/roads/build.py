"""Build the route studies in an empty Blender 5.3 scene, then bake the game meshes."""
from pathlib import Path
import runpy

import bpy
from mathutils import Vector


HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/roads'
SOURCE = HERE / 'Wayside.blend'
MODELS = {
    # Collection name, translation in the studio. Individual assets export at the origin.
    'sound': ('Kanda • Audio dealer', (14, 0, 0)),
    'kura': ('Aizu • Plaster storehouse', (5.5, 0, 0)),
    'machiya': ('Gion • Tsukikage', (-3, 0, 0)),
    'belfry': ('Yamato • Bell pavilion', (-11.17, -3.2, 0)),
    'chozuya': ('Ablution pavilion', (-18.08, -1.56, 0)),
    'coach': ('Route 12 • Mountain coach', (8.65, 12.17, -.14)),
    'shelter': ('Timber shelter', (.86, 4.12, 0)),
    'yatai': ('Evening noodles', (-4.66, 4.03, 0)),
    'recess': ('Call box and vending machines', (18.87, 3.17, 0)),
    'jizo': ('Mountain wayside shrine', (-19.76, 3.83, 0)),
    'outcrop': ('Andesite and fern bank', (-17.54, -7.98, 0)),
    'news': ('Platform newsstand', (-10.62, 3.96, 0)),
}
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']


def build(names=None, save=True):
    scene = bpy.context.scene
    view = bpy.context.view_layer
    if not scene.get('wayside') and scene.objects:
        raise ValueError('Start in a fresh, empty scene')
    scene['wayside'] = True
    scene.name = 'Wayside • Japan, 1986'
    scene.unit_settings.system = 'METRIC'
    DEST.mkdir(parents=True, exist_ok=True)
    for name in names or MODELS:
        label, shift = MODELS[name]
        group = scene.collection.children.get(label)
        if group is None:
            group = bpy.data.collections.new(label)
            scene.collection.children.link(group)
        for old in list(group.objects):
            bpy.data.objects.remove(old, do_unlink=True)
        view.active_layer_collection = view.layer_collection.children[label]
        runpy.run_path(str(HERE / (name+'.py')))
        for obj in group.objects:
            obj.location += Vector(shift)
        view.update()
        assert len(group.objects) > 0
        bake(name, group, shift, DEST)
    view.active_layer_collection = view.layer_collection
    if save:
        runpy.run_path(str(HERE / 'stage.py'))['stage'](scene)
        bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE), compress=True)


if __name__ == '__main__':
    build()
