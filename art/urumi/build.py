"""潤み. Lacrimal lake, plica and wet lower meniscus. Coordinates in mm."""
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/urumi'
SIZE = 512


def lake(x, y):
    # The fold forks above a small cushion of flesh, receding under
    # the upper lid. Wet relief is measured off the existing eye.
    b = y+.58
    a = x+9.27-.18*b
    rim = x+8.31+.16*(b-.25)**2+.037*np.sin(4.3*b)
    lobe = .36*np.exp(-1.25*a*a-2.13*(b+.13*np.sin(4*a))**2)
    lobe += .112*np.exp(-5*(a-.33)**2-6*(b-.54)**2)
    hood = np.exp(-.56*(b-.4)**2)
    plica = hood*(.109*np.exp(-rim**2/.038)-.045*np.exp(-(rim+.26)**2/.033))
    plica += .059*np.exp(-36*(rim-.20-.19*b)**2-1.13*(b-1.2)**2)
    plica += .067*np.exp(-3*(a-.54)**2-32*(b+.37-.13*a)**2)
    ripple = np.sin(14*a+np.sin(11*b))*np.sin(17*b-.98*np.sin(7*a))
    return (lobe+plica)*(1+.031*ripple+.014*np.sin(39*b-7*a))


def meniscus(x, y):
    # y is measured from the lower margin towards the open eye.
    # The curved film gathers at the pink corner and drains away
    # toward the temple. Short ripples break up its specular line.
    r = np.exp(-.32*(x+8.16)**2)
    g = .015*np.sin(2.72*x+.7*np.sin(1.73*x))+.006*np.sin(7.8*x)
    crest = .09+.032*r+.012*np.sin(1.17*x)+g
    width = .083+.042*r+.006*np.sin(3.1*x)
    inner = np.exp(-((y-crest)/width)**2)
    foot = np.exp(-((y+.052)/.147)**2)
    fall = .79+.13*np.sin(1.4*x)+.064*np.cos(4.07*x+1.27*np.sin(x))
    return (.037*inner+.065*foot)*fall*(1+.49*r)


def samples(fn, x0, y0, dx, dy, n):
    j, i = np.indices((n,SIZE),dtype='f')
    sx,sy=dx/SIZE,dy/n
    x, y = x0+(i+.5)*sx,y0+(j+.5)*sy
    relief=fn(x,y)
    gy,gx=np.gradient(relief,sy,sx)
    scale=.57 if fn==lake else .12
    rgb = np.stack([.5-.55*gx,.5-.55*gy,.125+.84*relief/scale],axis=2)
    return x,y,relief,np.clip(rgb,0,1)


def mesh(name, positions, n, m, colour):
    faces=[(i,i+1,i+m+1,i+m) for j in range(n-1) for i in range(j*m,j*m+m-1)]
    data=bpy.data.meshes.new(name)
    data.from_pydata(positions,[],faces)
    data.polygons.foreach_set('use_smooth',np.ones(len(faces),dtype=bool))
    obj=bpy.data.objects.new(name,data)
    bpy.context.scene.collection.objects.link(obj)
    dye=bpy.data.materials.new(name)
    dye.diffuse_color=(*colour,1)
    dye.use_nodes=True
    bs=dye.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*colour,1)
    bs.inputs['Roughness'].default_value=.17
    data.materials.append(dye)
    return obj


def sculpt(scene, plate, strip):
    with bpy.data.libraries.load(str(HERE.parent/'suiren/Suiren.blend')) as (src,dst):
        dst.objects=[s for s in src.objects if s.startswith(('Cornea','Seat','R ','L '))]
    for obj in dst.objects:
        scene.collection.objects.link(obj)
    eye=next(o for o in dst.objects if o.name.startswith('Cornea'))
    bvh=BVHTree.FromPolygons([v.co*1000 for v in eye.data.vertices],[p.vertices[:] for p in eye.data.polygons])
    def xyz(x,y,z):
        return (.001*x,-.001*z,.001*y)
    for side in [-1,1]:
        key='L ' if side<0 else 'R '
        x,y,h=[a[::2,::2] for a in plate[:3]]
        def point(a,b,r):
            u=.03+side*(31.52+a)
            hit=bvh.ray_cast((u,62.,b),(0,1,0),90)[0]
            assert hit
            return xyz(u,b,-hit.y+r+.007)
        points=[point(a,b,r) for a,b,r in zip(x.flat,y.flat,h.flat)]
        mesh(key+'Lacrimal caruncle & plica',points,*x.shape,(.44,.116,.087))
        # The film shares the lower Suiren margin and its movement.
        edge=bpy.data.objects[key+'Lower fold'].data.shape_keys.key_blocks
        a,b,r=[a[::4,19:495] for a in strip[:3]]
        columns=np.clip((a[0,:]+10.12)*64/22.32,0.,64.)
        def ring(title):
            rail=np.array([edge[title].data[j*9].co[:] for j in range(65)])*1000
            rail=np.stack([np.interp(columns,range(65),v) for v in rail.T],axis=1)
            return [(u*.001,(v-f)*.001,(w+d)*.001) for row,top in zip(b,r) for (u,v,w),d,f in zip(rail,row,top)]
        ob=mesh(key+'Meniscus',ring('Open'),*a.shape,(.46,.245,.176))
        ob.shape_key_add(name='Open')
        for title in ('Close','Roll'):
            follow=ob.shape_key_add(name=title)
            follow.data.foreach_set('co',np.array(ring(title),dtype='f').ravel())
            drv=follow.driver_add('value').driver
            link=drv.variables.new()
            link.name='motion'
            link.targets[0].id_type='KEY'
            link.targets[0].id=edge.id_data
            link.targets[0].data_path=edge[title].path_from_id('value')
            drv.expression='motion'


def build():
    scene=bpy.context.scene
    assert not scene.objects
    scene.name='Urumi • 潤み'
    scene.unit_settings.system='METRIC'
    scene.unit_settings.length_unit='MILLIMETERS'
    plate=samples(lake,-11.7,-2.5,6,4.5,384)
    strip=samples(meniscus,-11,-.48,24,.96,128)
    sculpt(scene,plate,strip)
    data=np.ones((SIZE,SIZE,4),dtype='f')
    data[:384,:,:3]=plate[-1]
    data[384:,:,:3]=strip[-1]
    im=bpy.data.images.new('Urumi • slopes and relief',width=SIZE,height=SIZE,alpha=False)
    im.colorspace_settings.name='Non-Color'
    im.pixels.foreach_set(data[::-1].ravel())
    im.update()
    DEST.mkdir(exist_ok=True)
    im.filepath_raw=str(DEST/'lake.png')
    im.file_format='PNG'
    im.save()
    im.pack()
    im.use_fake_user=True
    scene.render.fps=60
    scene.frame_start,scene.frame_end=8,22
    for t,title in [(8,'Open'),(13,'Contact'),(22,'Rest')]:
        scene.timeline_markers.new(title,frame=t)
    scene.frame_set(8)
    if bpy.context.screen:
        for area in bpy.context.screen.areas:
            if area.type!='VIEW_3D':continue
            v=area.spaces.active
            v.clip_start=.0001
            v.overlay.show_overlays=False
            v.shading.show_cavity=True
            v.shading.color_type='MATERIAL'
            v.region_3d.view_distance=.023
            v.region_3d.view_location=(-.024,.120,0.)
            v.region_3d.view_rotation=Vector((-.18,1.,.17)).to_track_quat('-Z','Y')
    scene['relief_range_mm']=[float(a[2].max()) for a in [plate,strip]]
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Urumi.blend'),compress=True)


if __name__=='__main__':
    build()
