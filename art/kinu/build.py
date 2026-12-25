"""絹 • fine hairs for the street portraits, including editable Blender paths."""
from pathlib import Path
from random import Random
from math import pi, sin, cos
import runpy
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform
from io_scene_gltf2.io.exp import meshopt

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1]/'public/assets/models/kinu'
OUTPUT = HERE/'Kinu.blend'
strands = runpy.run_path(str(HERE/'filaments.py'))['strands']
brows = runpy.run_path(str(HERE/'brows.py'))['brows']
eyelid = runpy.run_path(str(HERE.parent/'hitomi'/'sculpt.py'))['eyelid']
cuts = runpy.run_path(str(HERE.parent/'nagisa'/'combs.py'))['CUTS']
scene = bpy.context.scene


def xyz(x,y,z):
    return Vector((x,-z,y-1578))*.001


def socket():
    # Intersect the fitted mesh, not an ellipsoid. Transfer the actual
    # blend shape travel, including at the low inner ends of the brows.
    with bpy.data.libraries.load(str(HERE.parent/'hitomi'/'Hitomi.blend')) as (_,dest):
        dest.objects=['Portrait']
    head=dest.objects[0]
    mesh=head.data
    mesh.calc_loop_triangles()
    faces=[tuple(t.vertices) for t in mesh.loop_triangles if t.material_index==0]
    p=[v.co.copy() for v in mesh.vertices]
    blink=mesh.shape_keys.key_blocks['Blink']
    raised=[v.co.copy() for v in blink.data]
    tree=BVHTree.FromPolygons(p, faces, all_triangles=True)
    def fit(x,y):
        hit,normal,k,_=tree.ray_cast(xyz(x,y,167),Vector((0,1,0)),.16)
        assert hit is not None and normal.y<0, (x,y)
        a,b,c=faces[k]
        travel=barycentric_transform(hit,p[a],p[b],p[c],raised[a],raised[b],raised[c]).z-hit.z
        return hit,normal,travel
    def temple(y,z,side):
        # Seat the sideburns on the actual triangulated cheek and the
        # short hairs behind the ear on the turn of the mastoid.
        hit,normal,_,_=tree.ray_cast(xyz(110*side,y,z),Vector((-side,0,0)),.103)
        assert hit is not None and side*normal.x>0, (y,z,side)
        return hit.x*1000
    return fit,temple


def eyebrow_guides(index,fit):
    for path,width,tone in brows(index):
        points=[]
        for j,(x,y) in enumerate(path):
            hit,n,lid=fit(x,y)
            # Seat the root and raise the arch of the shaft a fraction
            # of a millimetre. Let the tips settle against the skin.
            t=j/(len(path)-1)
            rise=-.00005+.00034*t+.00044*sin(pi*t)*tone
            points.append((hit+n*rise,n,lid))
        yield points,width,tone


def eyelash_guides():
    # The front row catches the light at full length. A second, shorter
    # row emerges along the roll of the lid, each root a little further
    # from the wet edge. Both move with Hitomi's actual margins.
    rng=Random(6129)
    for sign in (-1,1):
        for top,short,count in [(True,False,61),(True,True,38),
                                (False,False,29),(False,True,15)]:
            for i in range(count):
                # Small fans grow together, leaving gaps between groups.
                u=(i+rng.uniform(.12,.88)+.28*sin(1.86*i))/count
                u=min(.998,max(.002,u))
                (x,y,z),_,lid=eyelid(sign*(18.8+26.5*u),top)
                size=(.33+.67*sin(pi*u**1.28)**.52)*rng.uniform(.72,1.09)
                # Lashes fan into small clusters over the curved lid
                # margin. Rotate the outer group away from the pupil.
                cluster=sin(i*1.29+.73*sign)
                length=(8.32 if top else 4.41)*size*(rng.uniform(.46,.79) if short else 1)
                length*=1+.064*cluster
                fan=sign*(.82*u-.17+.091*cluster+rng.uniform(-.063,.063))
                curl=rng.uniform(.44,.86) if top else rng.uniform(.22,.43)
                slope=rng.uniform(-.22,-.08) if top else rng.uniform(-.88,-.59)
                bank=rng.uniform(.12,.24) if short else rng.uniform(-.03,.09)
                width=rng.uniform(.111,.169) if top else rng.uniform(.084,.115)
                bend=rng.uniform(-.12,.12) if top else sign*rng.uniform(-.23,.11)
                entries=[]
                steps=10 if top and not short else 7
                for j in range(steps+1):
                    t=j/steps
                    tip=t*length
                    xx=x+tip*(fan+bend*(1-t)+.12*cluster*t*(1-t))
                    yy=y+(bank if top else -.48*bank)+tip*(slope+curl*t*.83)
                    zz=z-.19+tip*(1.-.21*t*t) if top else z-.11+tip*(1.24-.28*t)
                    move=lid-(.29+.51*curl)*tip if top else lid
                    entries.append((xyz(xx,yy,zz),Vector((0,-.28,1 if top else -1)).normalized(),move*.001))
                yield entries,width*(.87 if short else 1),rng.uniform(.61,1.25)


def head_guides(cut,temple):
    for path,width,tone in strands(cut,temple):
        points=[]
        for x,y,z in path:
            n=Vector((x,10-z,max(0,y-1598)*1.24)).normalized()
            points.append((xyz(x,y,z),n,0.))
        yield points,width,tone


def swatch(name,ink):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*ink,1.)
    m.roughness=.45
    return m


class Fibres:
    def __init__(self):
        self.points,self.normals,self.faces=[],[],[]
        self.paint,self.finish,self.uv=[],[],[]
        self.objects=[]

    def bundle(self,bank,name,material,guides):
        # Preserve the centrelines and their radii for editing. Export
        # tapered strips with a stable normal to hold a moving highlight.
        curve=bpy.data.curves.new(name,'CURVE')
        curve.dimensions='3D'
        curve.bevel_depth=.00010
        curve.bevel_resolution=0
        curve.materials.append(material)
        ob=bpy.data.objects.new(name,curve)
        self.objects.append(ob)
        for seq,(points,width,tone) in enumerate(guides):
            line=curve.splines.new('POLY')
            line.points.add(len(points)-1)
            previous=None
            cross=None
            # Stable phase offset across neighbouring strands.
            seed=.1+.8*(seq*.61803398875%1)
            for j,(p,n,travel) in enumerate(points):
                t=j/(len(points)-1)
                tangent=points[min(j+1,len(points)-1)][0]-points[max(j-1,0)][0]
                across=n.cross(tangent).normalized()
                if cross is not None and cross.dot(across)<0:
                    across.negate()
                cross=across
                # Keep a dark core in the first third. Gradually draw
                # it out into a finer point ahead of the last triangle.
                radius=.0005*width*(.88+.14*sin(t*pi))*(1-.96*t**3)
                line.points[j].co=(*p,1.)
                line.points[j].radius=radius/.0001
                start=len(self.points)
                single=j in (0,len(points)-1)
                brightness=tone*(.66+.34*sin(t*pi))
                for lane in ((0,) if single else (-1,1)):
                    span=max(.000030,radius)
                    self.points.append(p+across*lane*span)
                    self.normals.append((n+.17*lane*across).normalized())
                    self.paint.extend([v*brightness for v in material.diffuse_color[:3]]+[1.])
                    self.finish.extend((bank,travel,0.))
                    self.uv.extend((seed+lane*span*3.5,t,float(lane)))
                if j==1:
                    self.faces.append((previous,start,start+1))
                elif j:
                    self.faces.append((previous,start,previous+1))
                    if not single:
                        self.faces.append((previous+1,start,start+1))
                previous=start
        print(name,len(curve.splines),'splines')


def build():
    assert not len(bpy.data.objects),'Start with an empty file'
    scene.name='絹 • Kinu'
    scene.unit_settings.system='METRIC'
    scene.unit_settings.length_unit='MILLIMETERS'
    fit,temple=socket()
    dark=swatch('Camellia oil',(.026,.017,.014))
    grey=swatch('Silver',(.169,.154,.144))
    brow=swatch('Soft black',(.063,.040,.033))
    pewter=swatch('Salt and pepper',(.121,.089,.074))
    lash=swatch('Sable',(.039,.024,.020))
    kit=Fibres()
    for i in range(5):
        kit.bundle(i,cuts[i],grey if i==4 else dark,head_guides(i,temple))
    for i in range(16):
        kit.bundle(i+5,'Brow %02d'%(i+48),pewter if i%8>=6 else brow,eyebrow_guides(i,fit))
    kit.bundle(21,'Curled lashes',lash,eyelash_guides())
    sculpt=runpy.run_path(str(HERE/'waves.py'))['sculpt']
    waves=bpy.data.collections.new('Combed waves')
    scene.collection.children.link(waves)
    for i in range(5):
        waves.objects.link(sculpt(kit,i))
    DEST.mkdir(parents=True,exist_ok=True)
    print(len(kit.points),'samples')
    # Blender 5.3's default 12-bit exponential filter rounds a position
    # by up to 61 µm on this head, enough to weld the two sides of a
    # lash. Scope the finer grid strictly to this export.
    write_model=runpy.run_path(str(HERE.parent/'bake.py'))['write_model']
    previous=meshopt.EXP_FILTER_BITS
    try:
        meshopt.EXP_FILTER_BITS=max(previous,17)
        write_model('filaments',DEST,kit.points,kit.normals,kit.faces,kit.paint,kit.finish,kit.uv)
    finally:
        meshopt.EXP_FILTER_BITS=previous
    for i,ob in enumerate(kit.objects):
        scene.collection.objects.link(ob)
        if i<5: ob.location.x=(i-2)*.29
        elif i==21: ob.location.z=-.65
        else: ob.location=(((i-5)%4-1.5)*.21,0,-.355-.082*((i-5)//4))
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                v=area.spaces.active
                v.clip_start=.0005
                v.shading.color_type='MATERIAL'
                v.overlay.show_overlays=False
                v.region_3d.view_perspective='ORTHO'
                v.region_3d.view_rotation=(.70710678,.70710678,0.,0.)
                v.region_3d.view_distance=1.12
                v.region_3d.view_location=(0.,0.,-.21)
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT),compress=True)


if __name__=='__main__':
    build()
