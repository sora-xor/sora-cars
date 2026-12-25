"""Run inside a fresh Blender 5.3 session. Keep the source assemblies in the .blend
and export one occlusion-baked, meshopt-compressed GLB per reusable prop.
"""
from pathlib import Path
import runpy

import bpy
from mathutils import Vector


HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/yokohama'
SOURCE = HERE / 'Night Shift.blend'
SCENE = bpy.context.scene
VIEW = bpy.context.view_layer
ROOT = VIEW.layer_collection
MODELS = {
    'coaster': ('01   /   Shiokaze Maru', (0, -12, -2.2)),
    'switcher': ('02   /   D58', (12.2, 3, 0)),
    'wagon': ('03   /   Flat wagon', (0, 3, 0)),
    'container': ('04   /   KAI dry freight', (3.075, 3, 1.125)),
    'carrier': ('05   /   K-26', (-14, 6, 0)),
    'truck': ('06   /   Quayside transport', (-2.5, 9.25, -.06)),
}


def collection(name):
    group = bpy.data.collections.new(name)
    SCENE.collection.children.link(group)
    VIEW.active_layer_collection = ROOT.children[group.name]
    return group


def assemble(name):
    label, offset = MODELS[name]
    group = collection(label)
    filename = name if name not in ('wagon', 'container') else 'freight'
    runpy.run_path(str(HERE / (filename + '.py')), init_globals={'MODEL': name})
    VIEW.update()
    if not group.objects:
        raise ValueError('Empty collection ' + label)
    for ob in group.objects:
        ob.location += Vector(offset)
    VIEW.update()
    return group


def build():
    if len(SCENE.objects) and SCENE.get('port_studio') != 1:
        raise ValueError('Start in an empty Blender scene')
    if SCENE.get('port_studio') == 1:
        for group in list(SCENE.collection.children):
            if group.name in [label for label, _ in MODELS.values()] + ['Studio']:
                for ob in list(group.objects):
                    bpy.data.objects.remove(ob, do_unlink=True)
                bpy.data.collections.remove(group)
    SCENE['port_studio'] = 1
    SCENE.name = 'Yokohama • Night shift, 1986'
    SCENE.unit_settings.system = 'METRIC'
    DEST.mkdir(parents=True, exist_ok=True)
    bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']
    for name in MODELS:
        group = assemble(name)
        bake(name, group, MODELS[name][1], DEST)
    VIEW.active_layer_collection = ROOT
    runpy.run_path(str(HERE / 'studio.py'))['stage'](SCENE, collection, SOURCE)


if __name__ == '__main__':
    build()
