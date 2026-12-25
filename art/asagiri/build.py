"""Run in an empty Blender session. The street renderer supplies the sign faces."""
import runpy
from pathlib import Path
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parents[1]/'public/assets/models/asagiri'


def studio(scene, group, kit):
    w = kit['Workshop']('前庭')
    asphalt = w.paint('Wet ground','58545b',.34,.07)
    slab = w.paint('Kerb','838079',.63,.09)
    paint = w.paint('Guide face','1e4786',.36,.06)
    white = w.paint('Keyline','f8f6e8',.47,.08,.17)
    w.box(asphalt,2.1,0,-.20,38,34,.20)
    w.box(slab,-1.21,0,-.156,4.5,34,.315)
    w.box(paint,2.93,.417,6.10,4.734,.03,2.348)
    for x in (.685,5.175):
        w.box(white,x,.44,6.1,.045,.012,2.204)
    for h in (5.011,7.189):
        w.box(white,2.93,.44,h,4.488,.012,.046)
    for h in (5.57,6.63):
        w.box(white,1.155,.445,h,.101,.018,.67)
        for s in (-1,1):
            w.bar(white,(1.155+s*.236,.445,h+.079),(1.155,.445,h+.327),.016,.092)
    w.finish('Studio guide plate, kerb and street')

    def place(data, pos, aim=None):
        ob=bpy.data.objects.new(data.name,data)
        group.objects.link(ob)
        ob.location=pos
        if aim:
            ob.rotation_euler=(Vector(aim)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
        return ob
    jp=Path('/System/Library/Fonts/ヒラギノ角ゴシック W6.ttc')
    font=bpy.data.fonts.load(str(jp)) if jp.exists() else None
    for h,top,bottom in ((6.63,'中禅寺湖','Lake Chuzenji'),(5.57,'明智平','Akechidaira')):
        for word,z,height in [(top,h+.134,.513),(bottom,h-.284,.208)]:
            if not font and word==top:
                continue
            text=bpy.data.curves.new(word,type='FONT')
            text.body=word
            text.align_x='LEFT'
            text.align_y='CENTER'
            text.materials.append(white)
            if font: text.font=font
            ob=place(text,(4.98,.449,z),(4.98,-2,z))
            ob.rotation_euler=(1.570796327,0,3.141592654)
            bpy.context.view_layer.update()
            ob.scale=(min(height/max(.01,ob.dimensions.y),3.18/max(.01,ob.dimensions.x)),)*3
    for pos,target,color,watts,r in [
            ((4,4,11),(2,0,5),(.62,.78,1),1450,7),
            ((8,-6,7),(1,0,5),(1,.56,.28),2900,4),
            ((-6,5,6),(-1,0,4),(1,.82,.57),1850,6),
            *[((x,.98,7.225),(x,.45,6.41),(.72,.83,1),24,1.1) for x in (1.811,4.049)]]:
        light=bpy.data.lights.new('Studio',type='AREA')
        light.color,light.energy,light.size=color,watts,r
        place(light,pos,target)
    for name,pos,target,lens in [
            ('Rigging',(9,-8,3),(2,0,5.5),37),
            ('Street',(-3,16,1.36),(1.59,0,5.57),36),
            ('Approach',(4.48,10.64,2.27),(2.47,0,6.03),47)]:
        camera=bpy.data.cameras.new(name)
        camera.lens=lens
        scene.camera=place(camera,pos,target)
    scene.world=bpy.data.worlds.new('Daybreak')
    scene.world.color=(.223,.25,.377)
    scene.render.engine='CYCLES'
    scene.cycles.samples=12
    scene.cycles.use_denoising=True
    scene.render.resolution_x,scene.render.resolution_y=1600,900


def build():
    scene=bpy.context.scene
    if scene.objects:
        raise RuntimeError('Use an empty scene')
    PUBLIC.mkdir(parents=True,exist_ok=True)
    scene.name='朝霧 • 1986'
    scene.unit_settings.system='METRIC'
    view=bpy.context.view_layer
    kit=runpy.run_path(str(HERE/'hardware.py'))
    bake=runpy.run_path(str(HERE.parent/'bake.py'))['bake']

    def collection(name):
        col=bpy.data.collections.new(name)
        scene.collection.children.link(col)
        view.active_layer_collection=view.layer_collection.children[col.name]
        return col

    for part,x in [('gantry',0),('linepost',-2.39)]:
        col=collection(part)
        kit[part]()
        view.update()
        bake(part,col,(0,0,0),PUBLIC)
        for ob in col.objects:
            ob.location.x=x
    studio(scene,collection('Studio • Guide face and road'),kit)
    view.active_layer_collection=view.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Asagiri.blend'),compress=True)


if __name__=='__main__':
    build()
