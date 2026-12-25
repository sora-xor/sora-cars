"""Build and bake the end wall kitchen in an empty Blender studio."""
from pathlib import Path
import runpy
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1]/'public/assets/models/hotaru'
# Source, linear RGB radiant power, radius of its diffuse core in metres.
LIGHTS = [((-.89,.537,2.336), (1.64,.937,.374),.29), ((.89,.537,2.336),(1.62,.94,.401),.29),
          ((-1.95,.824,1.876),(.819,.119,.027),.376),((1.95,.824,1.98),(.88,.417,.102),.376),
          ((0,1.466,1.849),(.427,.286,.184),.682)]


def irradiance(name, tree, positions, normals, materials):
    """Finite-area lights, with visibility from the actual counter and the lattice."""
    result=[]
    for p,n,m in zip(positions,normals,materials):
        rgb=Vector()
        if m.get('emit',0) < .8:
            for j,(loc,power,r) in enumerate(LIGHTS):
                l=Vector(loc)-p
                d=l.length
                if d>2.68 or d<.001: continue
                l.normalize()
                cosine=n.dot(l)
                if cosine<=0: continue
                # The last ray represents daylight reflected from the square.
                hit=tree.ray_cast(p+n*.008,l,max(.01,d-r))[0]
                visibility=.18 if hit else 1.
                rgb+=Vector(power)*(visibility*cosine/(r*r+d*d)*min(1,(2.68-d)*1.3))
        result.extend(rgb)
    return result


def studio(scene):
    col=bpy.data.collections.new('02 • Studio')
    scene.collection.children.link(col)
    for label,loc,target,lens in [
        ('02 • Open kitchen',(-1.45,3.5,1.66),(-.282,.5,1.71),38),
        ('03 • Red lantern',(-3.08,3.02,2.02),(-1.35,.5,1.87),49),
        ('01 • Hakone square',(-.41,7.56,2.28),(0,.38,1.48),39)]:
        camera=bpy.data.objects.new(label,bpy.data.cameras.new(label))
        camera.location=loc
        camera.rotation_euler=(Vector(target)-camera.location).to_track_quat('-Z','Y').to_euler()
        camera.data.lens=lens
        col.objects.link(camera)
        scene.camera=camera
    for i,(loc,rgb,r) in enumerate(LIGHTS):
        data=bpy.data.lights.new('Shop bounce',type='POINT')
        data.energy=[52,52,19,21,38][i]
        data.color=Vector(rgb)/max(rgb)
        data.shadow_soft_size=r
        light=bpy.data.objects.new('Kitchen',data)
        light.location=loc
        col.objects.link(light)
    data=bpy.data.lights.new('Sky',type='AREA')
    data.color=(.467,.578,1)
    data.energy=282
    data.size=4.36
    sky=bpy.data.objects.new('Skylight',data)
    sky.location=(2.64,4.47,4.08)
    sky.rotation_euler=(Vector((0,.6,1.63))-sky.location).to_track_quat('-Z','Y').to_euler()
    col.objects.link(sky)
    scene.world=bpy.data.worlds.new('Blue hour')
    scene.world.color=(.012,.013,.03)
    scene.render.engine='CYCLES'
    scene.cycles.samples=32
    scene.cycles.use_denoising=True
    scene.view_settings.view_transform='AgX'
    scene.render.resolution_x,scene.render.resolution_y=1920,1080
    scene.render.resolution_percentage=100


def build():
    scene=bpy.context.scene
    if scene.objects and not scene.get('hotaru'):
        raise RuntimeError('Use an empty Blender scene')
    scene['hotaru']=True
    scene.name='蛍 • そば処 1986'
    for group in list(scene.collection.children):
        for obj in list(group.objects):
            bpy.data.objects.remove(obj,do_unlink=True)
        bpy.data.collections.remove(group)
    scene.unit_settings.system='METRIC'
    group=bpy.data.collections.new('01 • そば処 蛍')
    scene.collection.children.link(group)
    view=bpy.context.view_layer
    view.active_layer_collection=view.layer_collection.children[group.name]
    runpy.run_path(str(HERE/'counter.py'))['build']()
    view.update()
    DEST.mkdir(parents=True,exist_ok=True)
    runpy.run_path(str(HERE.parent/'bake.py'))['bake']('hotaru',group,(0,0,0),DEST,surface=irradiance)
    studio(scene)
    view.active_layer_collection=view.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Hotaru.blend'),compress=True)


if __name__=='__main__':
    build()
