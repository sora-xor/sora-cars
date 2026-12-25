"""Counter-height studies of the in-game mesh. Configure after export."""
import bpy
from mathutils import Vector

# Targets are in the shop's local frame, Z up, +Y facing the street.
# The third vector gives the offset from the focus to the camera.
FRAMING=[
    ('Pickles', (1.68,-.67,1.10),(-.32,.76,.58)),
    ('Incense', (1.28,-.99,.992),(-.479,1.197,.46)),
    ('Bristles', (-.9,-.68,1.098),(.4,.48,.14)),
    ('Fried tofu', (-1.50,-.78,1.07),(.35,.639,.46)),
    ('Rush mats', (1.47,-1.68,1.27),(-.31,.985,.19)),
    ('Dango', (1.79,-.989,.595),(-.178,.484,.284)),
    ('Sea bream', (.408,-1.013,1.108),(.363,.768,.318)),
    ('Coin slot', (1.225,-1.05,1.031),(-.18,.39,.16)),
    ('Dial', (.09,-.376,1.218),(.34,.815,.16)),
    ('Coffee jelly', (1.55,-.977,.979),(-.253,.49,.178)),
    ('Noodles', (-1.39,-1.35,1.043),(-.26,.433,.32)),
    ('Manju', (1.152,-.8,1.113),(-.242,.41,.471)),
]


def install(scene,rooms):
    collection=bpy.data.collections.new('03 • Display lights and close-up cameras')
    scene.collection.children.link(collection)

    def aim(data,point,at):
        ob=bpy.data.objects.new(data.name,data)
        collection.objects.link(ob)
        ob.location=point
        ob.rotation_euler=(at-point).to_track_quat('-Z','Y').to_euler()
        return ob

    # Retain the overview camera and make each bay selectable with its
    # own timeline marker. Long strip highlights pick out the rolled rims.
    end=scene.timeline_markers.new('All shops',frame=13)
    end.camera=scene.camera
    for i,((name,p,offset),(key,*_)) in enumerate(zip(FRAMING,rooms)):
        origin=bpy.data.collections[key].objects[0].location
        at=origin+Vector(p)
        eye=at+Vector(offset)
        data=bpy.data.cameras.new('%02d • %s'%(i+1,name))
        data.lens=49
        data.clip_start=.013
        data.dof.use_dof=True
        data.dof.focus_distance=(eye-at).length
        data.dof.aperture_fstop=9 if key in ('manju','jun','engawa','men') else 6.3
        data.dof.aperture_blades=7
        marker=scene.timeline_markers.new(name,frame=i+1)
        marker.camera=aim(data,eye,at)
        cool=key in ('tofu','sentaku','uoya','game')
        lamp=bpy.data.lights.new('Showcase • '+name,'AREA')
        lamp.shape='RECTANGLE'
        lamp.size=1.48
        lamp.size_y=.145
        lamp.color=(.86,.95,1.) if cool else (1.,.81,.59)
        lamp.energy=41 if cool else 29
        aim(lamp,origin+Vector((p[0]-.256,p[1]-.227,2.128)),at)

    # Use the same artwork for reflectance and fine displacement that
    # supplies game shading. These nodes do not alter the exported maps.
    for m in bpy.data.materials:
        if not m.get('organic'): continue
        nodes=m.node_tree.nodes
        shader=nodes['Principled BSDF']
        tex=next(n for n in nodes if n.type=='TEX_IMAGE')
        tex.location=(-610,220)
        bump=nodes.new('ShaderNodeBump')
        bump.location=(-270,-140)
        bump.inputs['Distance'].default_value=.00048
        bump.inputs['Strength'].default_value=.62
        m.node_tree.links.new(tex.outputs['Color'],bump.inputs['Height'])
        m.node_tree.links.new(bump.outputs['Normal'],shader.inputs['Normal'])
        shader.inputs['Emission Strength'].default_value=.025
        moist=m.roughness<.35
        shader.inputs['Coat Weight'].default_value=.34 if moist else .045
        shader.inputs['Coat Roughness'].default_value=.15 if moist else .49
    scene.render.resolution_x=1920
    scene.render.resolution_y=1080
    scene.render.resolution_percentage=100
    scene.cycles.samples=24
    scene.frame_end=13
    scene.frame_set(7)
    scene.camera=scene.timeline_markers['Sea bream'].camera
