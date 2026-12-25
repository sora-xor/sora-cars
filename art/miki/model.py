"""Build the near tree profiles in Blender, or sample the edited Miki scene."""
from pathlib import Path
from math import sin, cos, tau, exp
import json
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1]/'src/game/three/real/miki.json'
WOOD = '幹 · Buttress'
SEEDLING = '葉 · Broadleaf'
NEEDLES = '杉 · Cedar'
HEIGHTS = (0, .21, .48, .86, 1.4, 2.2)

def mesh(scene, name, points, faces, tint, pos, subdivisions):
    data = bpy.data.meshes.new(name)
    data.from_pydata(points,[],faces)
    data.update()
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*tint, 1.)
    data.materials.append(mat)
    for face in data.polygons:
        face.use_smooth = True
    tree = bpy.data.objects.new(name, data)
    scene.collection.objects.link(tree)
    tree.location = pos
    if subdivisions:
        sub = tree.modifiers.new('Soften shoulder','SUBSURF')
        sub.levels = sub.render_levels = subdivisions
    return tree

def shaft(scene):
    # Distinct buttresses run along the grain then disperse into the shaft.
    # Their spreading footprints leave narrow recesses between them.
    roots = [(.08,.22,.29,1.14),(.93,.15,.22,.85),(2.35,.24,.39,1.32),
             (3.52,.19,.19,1.26),(4.24,.2,.29,.96),(5.36,.26,.35,1.16)]
    rings = (-.36,-.075,.06,.24,.51,.92,1.58,2.18,2.6)
    points,faces=[],[]
    sides = 36
    for j,z in enumerate(rings):
        h=max(0,z)
        for i in range(sides):
            a=tau*i/sides
            r = 1+.095*exp(-h/.44)+.024*sin(3*a-.48*h)+.017*sin(7*a+.82*h)
            for origin,spread,size,reach in roots:
                d = (a-origin-.13*h+.5*tau)%tau-.5*tau
                r += size*exp(-h/(.47*reach)-(d/(spread+.047*h))**2)
            points.append((.36*r*cos(a), .36*r*sin(a),z))
            if j:
                n=(i+1)%sides
                faces.append(((j-1)*sides+i,(j-1)*sides+n,j*sides+n,j*sides+i))
    shaft = mesh(scene,WOOD,points,faces,(.15,.075,.032),(-1.57,.14,0),2)
    shaft['reference_radius']=.36

def blades(scene,cedar):
    # The broadleaf bunch cups around the petiole. The cedar section arches
    # lengthwise then tips downward, with the two edges at different depths.
    points,faces=[],[]
    for j in range(9):
        y=j/4-1
        for i in range(9):
            x=i/4-1
            if cedar:
                q = (x,(1+.16*(1-x*x))*y,.24*(1-x*x)-.081*y*y+.21*y*(1-x*x))
            else:
                q = (x*(1-.125*y),y+.045*x*y,.18*(1-x*x)+.145*(1-y*y)+.092*x*y)
            points.append(q)
            if i and j:
                b=j*9+i
                faces.append((b-10,b-9,b,b-1))
    obj = mesh(scene,NEEDLES if cedar else SEEDLING,points,faces,
               (.034,.123,.051) if cedar else (.155,.204,.047),
               (1.4 if cedar else -.14,0,1.15),0)
    obj.rotation_euler.x = 1.23
    obj.scale = (.69,.69,.69)

def sample(scene, target=OUTPUT):
    # Ray-cast through the evaluated Catmull-Clark surface rather than
    # shipping a mesh for every bend, size and variant of the underlying stem.
    bpy.context.view_layer.update()
    shaft = scene.objects[WOOD]
    tree = BVHTree.FromObject(shaft,bpy.context.evaluated_depsgraph_get())
    rings=[]
    for h in HEIGHTS:
        row=[]
        for i in range(32):
            axis=Vector((cos(tau*i/32),sin(tau*i/32),0))
            p = tree.ray_cast(axis+Vector((0,0,h)),-axis)[0]
            assert p is not None, 'Open stem at height %s'%h
            row.append(round(1000*p.xy.length/shaft['reference_radius']))
        assert min(row)>600 and max(row)<1700
        rings.append(row)
    corners=scene.objects[SEEDLING].data.vertices
    panel = [[round(float(x),4) for x in (*corners[i].co,*corners[i].normal)]
             for i in (0,8,80,72)]
    cedar=scene.objects[NEEDLES].data.vertices
    # Along each outer edge, record the waist relative to the chord.
    waist=[]
    for i in (4,76):
        delta=cedar[i].co-(cedar[i-4].co+cedar[i+4].co)*.5
        waist.append([round(float(x),4) for x in delta])
    values = dict(heights=HEIGHTS, rings=rings, panel=panel, waist=waist)
    Path(target).write_text(json.dumps(values,separators=(',',':'))+'\n')
    print('Sampled',len(rings),'sections,',len(panel),'petiole corners,',len(waist),'spray margins')

def build():
    # Use a separate scene. No edits to existing meshes in an open workshop.
    scene=bpy.data.scenes.new('幹 · Miki')
    bpy.context.window.scene=scene
    shaft(scene)
    blades(scene,False)
    blades(scene,True)
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            v=area.spaces.active
            v.shading.color_type='MATERIAL'
            v.region_3d.view_location=(0,0,1.12)
            v.region_3d.view_distance=6
            v.region_3d.view_rotation=(.804,.59,-.045,-.08)
            v.overlay.show_overlays=False
    sample(scene)
    return scene

def studio(scene):
    """Give the three modelling forms an orthographic inspection view."""
    collection=bpy.data.collections.new('Inspection')
    scene.collection.children.link(collection)
    def mount(data, pos):
        ob=bpy.data.objects.new(data.name,data)
        collection.objects.link(ob)
        ob.location=pos
        ob.rotation_euler=(Vector((0,0,1.11))-ob.location).to_track_quat('-Z','Y').to_euler()
        return ob
    camera=mount(bpy.data.cameras.new('Study camera'),(1.12,-7.9,3.15))
    camera.data.type='ORTHO'
    camera.data.ortho_scale=5.22
    scene.camera=camera
    for name,pos,colour,energy,diameter in (
        ('Window',(-3.2,-3.9,5.6),(1,.90,.77),595,3.1),
        ('Bounce',(3.5,-1.3,3.6),(.88,.92,1),260,3.5)):
        light=bpy.data.lights.new(name,'AREA')
        light.color=colour
        light.energy=energy
        light.shape='DISK'
        light.size=diameter
        mount(light,pos)
    scene.world=bpy.data.worlds.new('Cloudy sky')
    scene.world.color=(.36,.403,.451)
    scene.render.engine='CYCLES'
    scene.cycles.samples=16
    scene.cycles.use_denoising=True
    scene.render.resolution_x=1840
    scene.render.resolution_y=1220
    scene.render.filepath='//../../output/realism/thirtysecond/trees/Miki.png'
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.region_3d.view_perspective='CAMERA'
            view.region_3d.view_camera_zoom=6
            view.shading.color_type='MATERIAL'
            view.overlay.show_overlays=False


if __name__ == '__main__':
    studio(build())
