"""Macro material study using the same heads, hair curves and skin maps.
Run on its own in a clean Blender session after skin.py and build.py.
"""
from pathlib import Path
import math
import bpy
from mathutils import Vector

HERE=Path(__file__).resolve().parent
ART=HERE.parent
ASSETS=ART.parent/'public/assets/models'
OUT=ART.parent/'output/realism/twentyfourth'
scene=bpy.context.scene


def lightbox(group,name,point,aim,watts,colour,size):
    data=bpy.data.lights.new(name,type='AREA')
    data.shape='DISK'
    data.color=colour
    data.energy=watts
    data.size=size
    return look_at(group,name,point,aim,data)


def look_at(group,name,point,aim,data):
    ob=bpy.data.objects.new(name,data)
    group.objects.link(ob)
    ob.location=point
    ob.rotation_euler=(Vector(aim)-ob.location).to_track_quat('-Z','Y').to_euler()
    return ob


def material(name,base,rough):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*base,1)
    m.roughness=rough
    m.use_nodes=True
    surf=m.node_tree.nodes.get('Principled BSDF')
    surf.inputs['Base Color'].default_value=(*base,1)
    surf.inputs['Roughness'].default_value=rough
    surf.inputs['IOR'].default_value=1.46
    return m,surf


def dermis():
    mat,s=material('Kinu • skin',(.54,.29,.19),.53)
    nt=mat.node_tree
    def node(kind,name,x,y):
        n=nt.nodes.new('ShaderNode'+kind)
        n.label=name
        n.location=(x,y)
        return n
    link=nt.links.new
    tone=node('TexImage','Suhada • studio colour',-950,570)
    tone.image=bpy.data.images.load(str(ASSETS/'suhada/skin.webp'))
    tone.image.pack()
    tone.interpolation='Cubic'
    uv=node('UVMap','Features',-1230,570)
    uv.uv_map='Face'
    link(uv.outputs[0],tone.inputs[0])
    sampler=node('TexImage','Kinu • 48 mm',-950,20)
    sampler.image=bpy.data.images.load(str(ASSETS/'kinu/dermis.png'))
    sampler.image.colorspace_settings.name='Non-Color'
    sampler.image.pack()
    surface=node('UVMap','Millimetres',-1230,20)
    surface.uv_map='Surface'
    link(surface.outputs[0],sampler.inputs[0])
    rgb=node('SeparateColor','Height, pigment, oil',-630,10)
    link(sampler.outputs[0],rgb.inputs[0])
    multiply=node('Math','Freckles',-430,210)
    multiply.operation='MULTIPLY_ADD'
    multiply.inputs[1].default_value=.44
    multiply.inputs[2].default_value=.77
    link(rgb.outputs[1],multiply.inputs[0])
    tint=node('MixRGB','Pigmentation',-230,550)
    tint.blend_type='MULTIPLY'
    tint.inputs[0].default_value=1
    link(tone.outputs[0],tint.inputs[1])
    link(multiply.outputs[0],tint.inputs[2])
    link(tint.outputs[0],s.inputs['Base Color'])
    relief=node('Bump','Pores • 66 µm',-310,-250)
    relief.inputs['Strength'].default_value=.64
    relief.inputs['Distance'].default_value=.000066
    link(rgb.outputs[0],relief.inputs['Height'])
    link(relief.outputs[0],s.inputs['Normal'])
    slick=node('Math','Surface film',-240,5)
    slick.operation='MULTIPLY_ADD'
    slick.inputs[1].default_value=-.32
    slick.inputs[2].default_value=.69
    link(rgb.outputs[2],slick.inputs[0])
    link(slick.outputs[0],s.inputs['Roughness'])
    s.inputs['Subsurface Weight'].default_value=.14
    s.inputs['Subsurface Scale'].default_value=.00125
    # Reduce diffuse scatter over the globe and remove the skin bump
    # before the eyelid margin. A soft wet reflection fills the slit.
    globe=node('Attribute','Lid opening',150,760)
    globe.attribute_name='Cornea'
    wet=node('BsdfPrincipled','Tear film',160,1140)
    wet.inputs['IOR'].default_value=1.336
    wet.inputs['Roughness'].default_value=.205
    wet.inputs['Specular IOR Level'].default_value=.22
    link(tone.outputs[0],wet.inputs['Base Color'])
    blend=node('MixShader','Eyelid boundary',500,530)
    link(globe.outputs['Fac'],blend.inputs[0])
    link(s.outputs[0],blend.inputs[1])
    link(wet.outputs[0],blend.inputs[2])
    output=nt.nodes.get('Material Output')
    output.location=(740,500)
    link(blend.outputs[0],output.inputs[0])
    return mat


def surface_uv(mesh,i):
    # Suhada eyes, nose and mouth in sheet coordinates. Lock the eye
    # line. Continue the fine relief around the cheek in millimetres.
    cx,cy,pupil_span,nx,ny,lx,ly=[(405,1413,334,413,1664,417,1804),
                           (1179,383,302,1184,598,1180,742)][i]
    def impact(x,y,z):
        k=min(1,max(0,y/41.))
        t=min(1,max(0,(y-41.)/27))
        u=cx+(nx-cx)*k+(lx-nx)*t
        scale=pupil_span/64
        v=cy+(ny-cy)*k+(ly-ny)*t+(min(0,y)+max(0,y-68))*scale
        return (u+x*scale)/1536,1-v/2048
    coords=[]
    mask=mesh.attributes.new(name='Cornea',type='FLOAT',domain='POINT')
    for vert in mesh.vertices:
        x,d,h=1000*vert.co
        y,z=-h,-d
        u=(abs(x)-32)/16.5
        span=max(0,1-u*u)
        top=-1.2*u-5.22*span**.73*(1-.11*u)
        bottom=-1.2*u+4.08*span**.80*(1+.10*u)
        mask.data[vert.index].value=min(1,max(0,(min(y-top,bottom-y)+.22)/1.15)) if z>60 else 0
        a,b=impact(x,y,z)
        side=min(1,max(0,(abs(x)-35)/34))
        x+=.8*math.copysign(side*max(0,94-z),x)
        u,v=.96*x-.28*y,.28*x+.96*y
        coords.append(((a,b),((u+2.4*math.sin(y*.097))/48,1-(v+2.4*math.sin(x*.071))/48)))
    anchors=[a for (a,b),_ in coords]
    assert max(anchors)-min(anchors)>.39, 'Portrait must span the face'
    for channel,title in enumerate(['Face','Surface']):
        uv=mesh.uv_layers.new(name=title)
        for loop in mesh.loops:
            uv.data[loop.index].uv=coords[loop.vertex_index][channel]
    mesh.uv_layers.active_index=0


def build():
    assert len(bpy.data.objects)==0
    scene.name='絹 • Skin and hair'
    scene.unit_settings.system='METRIC'
    scene.unit_settings.length_unit='MILLIMETERS'
    with bpy.data.libraries.load(str(ART/'hitomi/Hitomi.blend')) as (_,data):
        data.objects=['Portrait']
    base=data.objects[0]
    styles=['Pageboy','Silver temples']
    with bpy.data.libraries.load(str(ART/'nagisa/Nagisa.blend')) as (_,data):
        data.collections=styles.copy()
    heads=data.collections
    with bpy.data.libraries.load(str(HERE/'Kinu.blend')) as (_,data):
        data.objects=styles+['Brow 58','Brow 54','Curled lashes']
    fibres=data.objects
    skin=dermis()
    sable=material('Lash',(.018,.009,.006),.46)[0]
    target=None
    stage=bpy.data.collections.new('Atelier')
    scene.collection.children.link(stage)
    for i,group in enumerate(heads):
        scene.collection.children.link(group)
        offset=.38*i
        for ob in list(group.objects):
            ob.location=(offset,0,0)
            if not ob.name.startswith('Auricle'):
                mod=ob.modifiers.new('Rounded comb','SUBSURF')
                mod.levels=1
                mod.render_levels=2
        for ob in (fibres[i],fibres[2+i],fibres[4] if not i else fibres[4].copy()):
            ob.location=(offset,0,0)
            group.objects.link(ob)
            m=ob.data.materials[0]
            if i==0 or ob.data is not fibres[4].data:
                ob.data.materials[0]=material(ob.name,tuple(.61*v for v in m.diffuse_color[:3]),.42)[0]
            ob.data.bevel_resolution=2
            for spline in ob.data.splines:
                spline.use_smooth=True
        ob=base.copy()
        ob.data=base.data.copy()
        ob.location=(offset,0,0)
        ob.name='Suhada • '+group.name
        group.objects.link(ob)
        ob.data.materials[0]=skin
        ob.data.materials[1]=sable
        surface_uv(ob.data,i)
        if i==0: target=ob
        # Inspect in a narrow field of view with restrained focus falloff.
        name='Window seat' if not i else 'Silver'
        aim=(offset-.031,-.105,.004)
        data=bpy.data.cameras.new(name)
        data.lens=117
        data.clip_start=.004
        data.dof.use_dof=True
        data.dof.aperture_fstop=22
        data.dof.aperture_blades=7
        camera=look_at(stage,name,(offset-.122,-.384,.023),aim,data)
        data.dof.focus_distance=(camera.location-Vector(aim)).length
        frame=scene.timeline_markers.new(name,frame=1+24*i)
        frame.camera=camera
        if i==0:scene.camera=camera
    lightbox(stage,'Paper screen',(-.31,-.46,.42),(.09,0,0),6.8,(1.,.88,.76),.41)
    lightbox(stage,'Overcast street',(.47,-.61,.08),(.2,0,.01),4.6,(.70,.83,1.),.5)
    lightbox(stage,'Warm rim',(.19,.15,.35),(.24,0,0),6.4,(1.,.76,.54),.26)
    world=bpy.data.worlds.new('Indigo')
    world.use_nodes=True
    world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.14,.157,.19,1)
    scene.world=world
    scene.frame_end=48
    scene.frame_set(1)
    scene.render.engine='CYCLES'
    scene.render.resolution_x=1480
    scene.render.resolution_y=924
    scene.render.resolution_percentage=100
    scene.cycles.samples=24
    scene.cycles.max_bounces=4
    scene.cycles.use_denoising=True
    scene.render.image_settings.file_format='PNG'
    scene.render.filepath='//Study'
    bpy.context.view_layer.update()
    bpy.context.view_layer.objects.active=target
    target.select_set(True)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active
                view.region_3d.view_perspective='CAMERA'
                view.clip_start=.001
                view.overlay.show_overlays=False
                view.shading.color_type='MATERIAL'
                view.shading.show_cavity=True
                view.shading.cavity_type='BOTH'
    OUT.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'KinuStudio.blend'),compress=True)

if __name__=='__main__':
    build()
