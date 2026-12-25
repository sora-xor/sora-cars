"""雫 • fitted wet eye surfaces for Hitomi's blink. All design units are mm."""
from math import exp, hypot, sin, pi
from pathlib import Path
from runpy import run_path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1]/'public/assets/models/shizuku'
sculpt = run_path(str(HERE.parent/'hitomi/sculpt.py'))
scene = bpy.context.scene


def smooth(a, b, x):
    t = min(1, max(0, (x-a)/(b-a)))
    return t*t*(3-2*t)


def fit():
    with bpy.data.libraries.load(str(HERE.parent/'hitomi/Hitomi.blend')) as (_, data):
        data.objects = ['Portrait']
    head = data.objects[0]
    mesh = head.data
    mesh.calc_loop_triangles()
    triangles = [tuple(t.vertices) for t in mesh.loop_triangles if not t.material_index]
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices],triangles,all_triangles=True)
    def sample(x, y):
        hit,_,_,_ = tree.ray_cast(Vector((x,-160,y))*.001,Vector((0,1,0)),.09)
        assert hit is not None
        return -hit.y*1000
    return sample


def eye(sign, depth):
    # Concentrate the stations at the tear line. The canthi lie just
    # inside the last articulated columns, avoiding a pinched pole.
    cols, rows = 89, 29
    points, faces, finish, paint, uv = [],[],[],[],[]
    for i in range(cols):
        x = -15.28 + i*30.56/(cols-1)
        a = x+32
        e, span, top, bottom = sculpt['orbital'](a)
        aperture = top-bottom
        squeeze = min(.94,1.-.5/aperture)
        centre = (top+bottom)*.5-1578
        equator = .5*(depth(a-.26,centre)+depth(a+.26,centre))
        # A convex dome breaks through the sclera and rolls under the
        # margins. Match the depth of each side of the original socket.
        for j in range(rows):
            v = j/(rows-1)
            t = v-.098*sin(2*pi*v)
            y = bottom-1578+t*aperture
            lower, upper = aperture*t, aperture*(1-t)
            r = hypot(x,y-.3)
            gap = min(lower,upper)
            # Broad spherical centre with a faster turn at the
            # limbus and a shallower scleral curve beyond it.
            ball = 1.82*max(0,1-(x/9.3)**2)**2 + .43*max(0,1-(x/14.4)**2)
            ball -= .14*exp(-((r-6.41)/.74)**2)
            dome = equator + ball - .059*(y-.32)**2
            # A narrow, doubly curved lower meniscus and a shallower
            # return on the upper edge. Form the inner pink mound and
            # the crescent fold beside it separately from the globe.
            # The wet line collects under the lower lid. Its ridge
            # broadens near the inner corner and fades at the temple.
            pool = .5+.5*smooth(12.1,-10.5,x)
            roll = (.16+.07*pool)*exp(-((lower-.34)/(.19+.12*pool))**2)
            roll += .091*exp(-((upper-.26)/.19)**2)
            duct = exp(-((x+13.16)/1.19)**2-((y-centre+.21)/.91)**2)
            fold = exp(-((x+11.55+.18*(y-centre)**2)/.39)**2)
            lay = smooth(15.28,14.41,abs(x))*smooth(.0,.22,gap)
            bed = depth(a,y)
            # A smooth maximum prevents a break in the profile as the
            # refracting dome blends into the rolled margins.
            delta = dome-bed
            loft = .117 + .5*(delta+hypot(delta,.26)) + .74*duct + .34*fold + roll
            # Keep the outer row buried under the moving margin. Even
            # a grazing view should meet skin before the cut edge.
            z = bed + lay*loft-.18*(1-lay)
            motion = (1.46*span - squeeze*lower)*.001
            cavity = .16*exp(-upper/1.42)+.065*exp(-lower/.87)+.07*abs(e)**3
            finish.extend([loft*.001, motion, cavity])
            uv.extend([x, y, t])
            points.append(Vector((a*sign,-z,y))*.001)
            base = Vector((.37,.318,.28)).lerp(Vector((.34,.112,.096)),smooth(-10.6,-13.24,x))
            iris = Vector((.095,.041,.018)).lerp(Vector((.008,.004,.003)),smooth(4.8,5.95,r))
            iris *= .055+.945*smooth(2.18,2.32,r)
            base = base.lerp(iris,smooth(6.36,5.83,r))
            paint.extend([*(base*(.38+.62*smooth(0,3.9,upper))),1.])
            if i and j:
                k = i*rows+j
                quad = (k-rows-1,k-1,k,k-rows)
                faces.append(quad if sign>0 else quad[::-1])
    return points,faces,finish,paint,uv


def material(image):
    # A neutral inspection material. The game adds refraction, separate
    # scleral UVs, changing pupil diameter and reflected shop windows.
    m = bpy.data.materials.new('Tear film')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = .134
    bsdf.inputs['IOR'].default_value = 1.36
    paint = nt.nodes.new('ShaderNodeVertexColor')
    paint.layer_name = 'Pigment'
    paint.location = -620,440
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tex.location = -930,140
    tex.extension = 'CLIP'
    red = nt.nodes.new('ShaderNodeSeparateColor')
    red.location = -583,65
    nt.links.new(tex.outputs[0],red.inputs[0])
    scale = nt.nodes.new('ShaderNodeMath')
    scale.operation = 'MULTIPLY_ADD'
    scale.location = -383,105
    scale.inputs[1].default_value = 1.88
    scale.inputs[2].default_value = .11
    nt.links.new(red.outputs[0],scale.inputs[0])
    ink = nt.nodes.new('ShaderNodeMixRGB')
    ink.blend_type = 'MULTIPLY'
    ink.location = -180,310
    nt.links.new(paint.outputs[1],ink.inputs[0])
    nt.links.new(paint.outputs[0],ink.inputs[1])
    nt.links.new(scale.outputs[0],ink.inputs[2])
    nt.links.new(ink.outputs[0],bsdf.inputs['Base Color'])
    return m


def build():
    assert not len(bpy.data.objects), 'Start with an empty Blender scene'
    scene.name = '雫 • Shizuku'
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.length_unit = 'MILLIMETERS'
    DEST.mkdir(exist_ok=True,parents=True)
    image = run_path(str(HERE/'stroma.py'))['bake'](DEST)
    film = material(image)
    depth = fit()
    points, norms, triangles, rgb, keys, coords = [],[],[],[],[],[]
    for sign,name in [(-1,'Window side'),(1,'Street side')]:
        p,f,finish,ink,uv = eye(sign,depth)
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(p,[],f)
        assert not mesh.validate()
        mesh.update()
        mesh.polygons.foreach_set('use_smooth',[True]*len(f))
        mesh.materials.append(film)
        pigment = mesh.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
        pigment.data.foreach_set('color',ink)
        tex = mesh.uv_layers.new(name='Iris')
        for loop in mesh.loops:
            k = loop.vertex_index
            x,y = uv[3*k:3*k+2]
            tex.data[loop.index].uv = (.5+x/14,.5+(y-.3)/14)
            pigment.data[k].color[3] = smooth(6.,5.3,hypot(x,y-.3))
        ob = bpy.data.objects.new(name,mesh)
        scene.collection.objects.link(ob)
        ob.shape_key_add(name='Rest')
        shut = ob.shape_key_add(name='Blink',from_mix=False)
        shut.value = 0.
        for k,v in enumerate(shut.data):
            v.co.z += finish[3*k+1]
            v.co.y += finish[3*k]+.00055
        mesh.calc_loop_triangles()
        triangles.extend(tuple(a+len(points) for a in t.vertices) for t in mesh.loop_triangles)
        points.extend(p)
        norms.extend(v.normal.copy() for v in mesh.vertices)
        rgb.extend(ink)
        keys.extend(finish)
        coords.extend(uv)
    from io_scene_gltf2.io.exp import meshopt
    previous = meshopt.EXP_FILTER_BITS
    try:
        meshopt.EXP_FILTER_BITS = 17
        run_path(str(HERE.parent/'bake.py'))['write_model'](
            'orbits',DEST,points,norms,triangles,rgb,keys,coords)
    finally:
        meshopt.EXP_FILTER_BITS = previous
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                v = area.spaces.active
                v.overlay.show_overlays = False
                v.clip_start = .0001
                v.shading.color_type = 'VERTEX'
                v.region_3d.view_rotation = (.70710678,.70710678,0.,0.)
                v.region_3d.view_location = (0,-.093,-.005)
                v.region_3d.view_perspective = 'ORTHO'
                v.region_3d.view_distance = .089
    bpy.data.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Shizuku.blend'),compress=True)


if __name__=='__main__':
    build()
