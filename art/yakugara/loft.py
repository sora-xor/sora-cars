"""Fit the loose upper hairs to the actual cuts and accessories in Utsushi.

Execute in an empty Blender scene after shade.py. The editable study keeps
the heads linked. The game only needs seven heights per lock in tenths of
a millimetre. The ends remain attached to the two original guide points.
"""
import json
import math
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUTPUT = ROOT/'src/game/three/real/driver-loft.generated.json'
# The bob can lift at the crown. Rei's pins and Yui's elastic hold the
# hair close, and the spiked cut already stands up above the hachimaki.
LOFT = (5.4, 6.9, 4.9, 3.5, 4.3, 5.0, 4.1, 5.9)


def clamp(x):
    return min(1.,max(0.,x))


def radial(p):
    return Vector((1.66*p.x,p.y-.22,p.z-.0022)).normalized()


def swept_height(centre, shield, fitted, slot, number):
    """Measure headroom above a section and how exposed its crest is.

    The central ray limits how far a strand can rise into another lock.
    The off-axis rays leave volume in the valleys between lifted sections.
    """
    phase = (number*.618033989+slot*.37297)%1
    strength = LOFT[slot]*(.60+.40*phase)
    heights = [0.]
    for k in range(2,16,2):
        base = centre[k]
        normal = radial(base)
        tangent = (centre[k+1]-centre[k-1]).normalized()
        side = tangent.cross(normal).normalized()
        origin = base+normal*.00018
        height = strength*math.sin(math.pi*k/16)**.82
        height *= .88+.12*math.sin(k*.61+phase*math.tau)
        # Guard the fine hairs over the brows and along the headband.
        if base.y<.16 and abs(base.x)<.067:
            height *= .19+.81*clamp((base.z+.004)/.034)
        if slot==3:
            height *= clamp((base.z-.062)/.023)
        hit = shield.ray_cast(origin,normal,.012)[3]
        if hit is not None:
            height = min(height,hit*880.)
        open_sky = sum(shield.ray_cast(origin,(normal+axis*.73).normalized(),.026)[0] is None
                       for axis in (side,-side,tangent,-tangent))
        height *= .28+.18*open_sky
        if fitted:
            distance = fitted.find_nearest(base,.009)[3]
            if distance is not None:
                height *= clamp((distance-.0003)/.007)
        heights.append(height)
    heights.append(0.)
    # Soften a single blocked ray without extending across a contact.
    return [round(10*min(b,.2*a+.6*b+.2*c)) for a,b,c in zip(heights,heights[1:],heights[2:])]


def profile(samples,t):
    heights = [0,*samples,0]
    i = min(int(t*8),7)
    u = t*8-i
    b,c = heights[i:i+2]
    a,d = heights[max(0,i-1)],heights[min(8,i+2)]
    return .0001*max(0,b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a))))


def fit(scan,part,trim,material):
    slot = scan['slot']
    pts = [v.co.copy() for v in part.data.vertices]
    shield = BVHTree.FromPolygons(pts,[poly.vertices[:] for poly in part.data.polygons],all_triangles=True)
    fitted = BVHTree.FromPolygons([v.co for v in trim.data.vertices],
                                  [f.vertices[:] for f in trim.data.polygons]) if trim else None
    curves = bpy.data.curves.new(scan.name+' loose strands','CURVE')
    curves.dimensions = '3D'
    curves.resolution_u = 3
    curves.bevel_depth = .000047
    curves.bevel_resolution = 0
    curves.materials.append(material)
    ob = bpy.data.objects.new(curves.name,curves)
    ob.location = scan.location
    bpy.context.scene.collection.objects.link(ob)
    # The 17 stations of a three-rail lock precede any accessory geometry.
    starts = GUIDE[slot]['hair']['starts']
    assert len(starts) <= 129
    result = []
    for number,(first,end) in enumerate(zip(starts,starts[1:])):
        assert end-first==51
        centre = pts[first+1:end:3]
        assert all((p-Vector(GUIDE[slot]['hair']['points'][first+1+3*i])).length<1e-6
                   for i,p in enumerate(centre)), 'Rebuild Utsushi before fitting the loose hairs'
        offsets = swept_height(centre,shield,fitted,slot,number)
        result.append(offsets)
        # The outermost path of each lifted group. The game scatters
        # individual shafts on both sides, using the same height profile.
        curve = curves.splines.new('BEZIER')
        curve.bezier_points.add(16)
        for i,point in enumerate(curve.bezier_points):
            point.co = centre[i]+radial(centre[i])*profile(offsets,i/16)
            point.radius = 1.-.68*clamp((i-10)/6)
            point.handle_left_type = point.handle_right_type = 'AUTO'
    return result


if __name__=='__main__':
    GUIDE = json.loads((ROOT/'output/real-utsushi/heads.json').read_text())
    scene = bpy.context.scene
    scene.name = 'A loose layer • 1986'
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.length_unit = 'MILLIMETERS'
    with bpy.data.libraries.load(str(HERE/'Utsushi.blend'),link=True,relative=True) as (src, dst):
        dst.objects = list(src.objects)
    for ob in dst.objects:
        scene.collection.objects.link(ob)
    heads = sorted([ob for ob in dst.objects if 'slot' in ob],key=lambda ob: ob['slot'])
    assert len(heads)==8
    material = bpy.data.materials.new('Hair • raised tips')
    material.diffuse_color = (.095,.062,.045,1.)
    profiles = []
    for head in heads:
        parts = {o.name.split(' • ')[-1]:o for o in dst.objects if o.parent==head}
        profiles.append(fit(head,parts['hair'],parts.get('trim'),material))
        print(head.name,len(profiles[-1]),flush=True)
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.clip_start=.0001
            view = area.spaces.active.region_3d
            view.view_rotation=(.7071068,.7071068,0.,0.)
            view.view_location=(0,.18,0)
            view.view_distance=1.13
            view.view_perspective='ORTHO'
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Loft.blend'),compress=True,relative_remap=True)
    OUTPUT.write_text('[\n'+',\n'.join(json.dumps(x,separators=(',',':')) for x in profiles)+'\n]\n')
