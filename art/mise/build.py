"""店先 • Shopping streets. Generate in a clean Blender scene, each shop in its own collection."""
from pathlib import Path
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).parent.resolve()
DEST = HERE.parents[1]/'public/assets/models/mise'
SOURCE = HERE/'Shōtengai.blend'
# Positive Y faces the pavement. A store's datum is its central threshold at floor level.
MODELS = {
    'books': ('古本 • Secondhand books', (8.40, 0, .02)),
    'shashin': ('写真 • Cameras and film', (2.8, 0, .02)),
    'diner': ('食堂 • Noodle counter', (-2.8, 0, .02)),
    'yaoya': ('八百屋 • Produce market', (-8.40, 0, .02)),
    'sakaya': ('酒店 • Bottle shop', (8.40, 10, .02)),
    'tea': ('和菓子 • Tea and sweets', (2.8, 10, .02)),
    'shutter': ('閉店 • Shutter and meters', (-2.8, 10, .02)),
    'kissa': ('純喫茶 • Siphon coffee', (8.40, 0, 3.24)),
    'unit': ('室外機 • Condenser', (-10.10, 0, 3.6)),
    'light': ('庇灯 • Awning light', (-8.4, .15, 2.61)),
    'blind': ('事務所 • Venetian blinds', (-7.252, .18, 3.90)),
    'koshi': ('格子 • Timber windows', (-2.8, 0, 3.24)),
    'sash': ('物干し • Balcony', (2.8, 0, 3.24)),
    'chaya': ('峠の茶屋 • Pass teahouse', (-8.4, 10, 0)),
}
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']

paper = runpy.run_path(str(HERE/'paper.py'))

def collection(label):
    s=bpy.context.scene
    if not s.get('mise') and s.objects:
        raise ValueError('Start from an empty scene')
    s['mise']=True
    s.name='店先 • 1986'
    s.unit_settings.system='METRIC'
    group=s.collection.children.get(label)
    if group is None:
        group=bpy.data.collections.new(label)
        s.collection.children.link(group)
    for obj in list(group.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    view=bpy.context.view_layer
    view.active_layer_collection=view.layer_collection.children[label]
    return group

def make(name, *, close=False):
    label, offset=MODELS[name]
    group=collection(label)
    group['turned']=False
    group['close']=close and name in paper['MERCHANTS']
    runpy.run_path(str(HERE/(name+'.py')),init_globals={'CLOSE':group['close']})
    assert len(group.objects)>0
    if name in paper['MERCHANTS']:
        paper['dress'](group, group['close'])
    for obj in group.objects:
        obj.location += Vector(offset)
    bpy.context.view_layer.update()
    bounds=[obj.matrix_world @ Vector(p) - Vector(offset) for obj in group.objects for p in obj.bound_box]
    print(name,len(group.objects),'meshes',[(round(min(p[i] for p in bounds),3),round(max(p[i] for p in bounds),3)) for i in range(3)])

def export(name, *, close=None):
    label,offset=MODELS[name]
    group=bpy.context.scene.collection.children[label]
    if close is None:
        close=bool(group.get('close'))
    if close != bool(group.get('close')):
        raise ValueError('Use the matching collection for this level of detail.')
    dest=DEST.with_name('close') if close else DEST
    dest.mkdir(exist_ok=True,parents=True)
    if group.get('turned'):
        raise ValueError('Call turn_row(False) before exporting the far side of the street.')
    printed = name in paper['MERCHANTS']
    # The fine ribs on the tips of the prawn tails are under 1 mm.
    bits = 18 if close and name == 'diner' else 16
    bake(name,group,offset,dest,surface=paper['surface'] if printed else None,
         precision_bits=bits if printed else None)

def turn_row(display):
    # The second side of the lane is opposite the default +Y frontage.
    from mathutils import Matrix
    from math import pi
    for name, (label, offset) in MODELS.items():
        if offset[1] != 10: continue
        group=bpy.context.scene.collection.children[label]
        if bool(group.get('turned')) == display: continue
        pivot=Matrix.Translation(Vector(offset))
        transform=pivot @ Matrix.Rotation(pi if display else -pi,4,'Z') @ pivot.inverted()
        for obj in group.objects:
            obj.matrix_world=transform @ obj.matrix_world
        group['turned']=display
    bpy.context.view_layer.update()

def save(*, close=False):
    turn_row(True)
    runpy.run_path(str(HERE/'stage.py'))['stage'](collection('Studio'),close=close)
    bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection
    source=SOURCE.with_stem(SOURCE.stem+' Close') if close else SOURCE
    bpy.ops.wm.save_as_mainfile(filepath=str(source),compress=True)

if __name__=='__main__':
    import sys
    close='--close' in sys.argv
    for name in MODELS:
        make(name, close=close)
        if not close or name in paper['MERCHANTS']:
            export(name, close=close)
    save(close=close)
