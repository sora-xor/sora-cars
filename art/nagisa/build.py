"""Load from an empty Blender file to generate the Nagisa barber's study."""
from mathutils import Vector
from pathlib import Path
import bpy
import runpy

HERE=Path(__file__).resolve().parent
DEST=HERE.parents[1]/'public/assets/models/nagisa'
OUTPUT=HERE/'Nagisa.blend'
scene=bpy.context.scene
salon=runpy.run_path(str(HERE/'combs.py'))


def studio():
    group=bpy.data.collections.new('Studio')
    scene.collection.children.link(group)
    for name,pos,aim,power,tint in [
            ('Hair studies', (.76,-1.94,.42), (.0,.0,-.015), 0, None),
            ('Morning', (.45,-.54,.87), (0.,0.,.07), 57, (1,.87,.76)),
            ('Open door',(-.54,-.42,.15), (-.27,0.,0.), 24, (.73,.81,1.)),
            ('Frosted glass',(.04,.55,.29),(.21,0.,-.06),39,(1,.95,.89))]:
        if power:
            data=bpy.data.lights.new(name,type='AREA')
            data.color,data.energy,data.size=tint,power,.55
        else:
            data=bpy.data.cameras.new(name)
            data.lens=54
        ob=bpy.data.objects.new(name,data)
        group.objects.link(ob)
        ob.location=pos
        ob.rotation_euler=(Vector(aim)-ob.location).to_track_quat('-Z','Y').to_euler()
        if not power:
            scene.camera=ob
    scene.render.resolution_x,scene.render.resolution_y=1440,570
    scene.render.resolution_percentage=100
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.overlay.show_overlays=False
                space.shading.color_type='MATERIAL'
                space.shading.show_cavity=True
                space.shading.cavity_type='BOTH'
                space.clip_start=.001
                space.region_3d.view_perspective='CAMERA'


def swatch(name,colour,gloss):
    material=bpy.data.materials.new(name)
    material.diffuse_color=(*colour,1.)
    material.roughness=gloss
    material.use_nodes=True
    graph=material.node_tree
    shader=next(node for node in graph.nodes if node.type=='BSDF_PRINCIPLED')
    paint=graph.nodes.new('ShaderNodeVertexColor')
    paint.layer_name='Colour'
    paint.location=(shader.location.x-240,shader.location.y)
    graph.links.new(paint.outputs['Color'],shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value=gloss
    return material


def build():
    assert not len(bpy.data.objects), 'Use an empty scene'
    scene.name='渚 • Nagisa'
    scene.unit_settings.system='METRIC'
    scene.unit_settings.length_unit='MILLIMETERS'
    groups=[]
    for label in salon['CUTS']:
        group=bpy.data.collections.new(label)
        scene.collection.children.link(group)
        groups.append(group)
    skin=swatch('Skin',(.58,.26,.19),.68)
    dark=swatch('Lacquer black',(.088,.075,.068),.54)
    grey=swatch('Pewter',(.34,.31,.29),.6)
    vertices,normals,faces,colour,channels,pattern=[],[],[],[],[],[]
    meshes=[]
    for panel in salon['panels']():
        mesh=bpy.data.meshes.new(panel.name)
        local=[Vector((x,-z,y-1578))*.001 for x,y,z in panel.xyz]
        mesh.from_pydata(local,[],panel.faces)
        assert not mesh.validate()
        mesh.update()
        mesh.polygons.foreach_set('use_smooth',[True]*len(panel.faces))
        rgb=[value for ink in panel.colour for value in (*ink,1.)]
        meshes.append((mesh,len(colour)))
        mesh.materials.append(skin if panel.style==5 else grey if panel.style==4 else dark)
        for i,group in enumerate(groups):
            if panel.style not in (5,i):
                continue
            ob=bpy.data.objects.new(panel.name,mesh)
            ob.location.x=(i-2)*.263
            group.objects.link(ob)
        mesh.calc_loop_triangles()
        base=len(vertices)
        faces.extend(tuple(v+base for v in tri.vertices) for tri in mesh.loop_triangles)
        for v,uv in zip(mesh.vertices,panel.pattern):
            vertices.append(v.co.copy())
            normals.append(v.normal.copy())
            channels.extend((panel.style,0,0))
            pattern.extend(uv)
        colour.extend(rgb)
    runpy.run_path(str(HERE.parent/'portrait_light.py'))['lock_light'](
        vertices,normals,faces,channels,colour)
    for mesh,start in meshes:
        paint=mesh.color_attributes.new(name='Colour',type='FLOAT_COLOR',domain='POINT')
        paint.data.foreach_set('color',colour[start:start+4*len(mesh.vertices)])
    DEST.mkdir(parents=True,exist_ok=True)
    print(len(vertices),'source vertices')
    runpy.run_path(str(HERE.parent/'bake.py'))['write_model'](
        'groom',DEST,vertices,normals,faces,colour,channels,pattern)
    studio()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT))


if __name__=='__main__':
    build()
