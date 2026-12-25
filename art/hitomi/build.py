"""Create the shared portrait and export the two facial blend shapes."""
import bpy
import runpy
from math import sin, pi
from random import Random
from pathlib import Path
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1]/'public/assets/models/hitomi'
OUTPUT = HERE/'Hitomi.blend'
scene = bpy.context.scene
sculpt = runpy.run_path(str(HERE/'sculpt.py'))


def studio():
    for name, pos, watts, tint in [('Portrait', (.245,-.74,.053), 0, None),
                                   ('Window', (.46,-.56,.29), 9, (1,.89,.8)),
                                   ('Sky', (-.68,-.37,.15), 5, (.72,.84,1)),
                                   ('Rim', (.26,.4,.19), 11, (1,.65,.38))]:
        if watts:
            data=bpy.data.lights.new(name,type='AREA')
            data.color,data.energy,data.size=tint,watts,.28
        else:
            data=bpy.data.cameras.new(name)
            data.lens=75
        ob=bpy.data.objects.new(name,data)
        scene.collection.objects.link(ob)
        ob.location=pos
        ob.rotation_euler=(Vector((0,-.032,-.012))-ob.location).to_track_quat('-Z','Y').to_euler()
        if not watts:
            scene.camera=ob
    scene.render.resolution_x,scene.render.resolution_y=900,800
    scene.render.resolution_percentage=100
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                v=area.spaces.active
                v.overlay.show_overlays=False
                v.shading.show_cavity=True
                v.region_3d.view_perspective='CAMERA'


def eyelashes(points,faces,colour,channels):
    """Two tapered rows on each eye. The upper tips rotate down in a blink."""
    rng = Random(1986)
    for side in (-1,1):
        for upper, count in ((True,32),(False,16)):
            for i in range(count):
                t = (i+rng.uniform(.18,.82))/count
                (x,y,z),jaw,lid = sculpt['eyelid'](side*(19+26*t),upper)
                length = (.48+.52*sin(pi*t)**.55)*rng.uniform(.8,1.09)*(6.8 if upper else 3.7)
                fan = side*(.67*t-.15+rng.uniform(-.12,.12))
                slope = rng.uniform(-.39,-.14) if upper else rng.uniform(-.63,-.4)
                width = rng.uniform(.115,.20) if upper else rng.uniform(.084,.14)
                base = len(points)
                def sprout(u,w):
                    # Sink the root just into the interpolated lid margin.
                    xx = x + w*width + u*length*fan
                    yy = y + length*u*(slope + (.39*u if upper else .12*u))
                    zz = z - .09 + length*u*(1.-.09*u)
                    points.append(Vector((xx,-zz,yy-1578))*.001)
                    fall = .55*u*length if upper else 0
                    channels.extend((.001*jaw,.001*(lid-fall),-1.))
                    colour.extend((.023,.013,.012,1.))
                sprout(0,-1)
                sprout(0,1)
                if upper:
                    sprout(.51,-.66)
                    sprout(.51,.66)
                    faces.append((base,base+1,base+3,base+2))
                    base += 2
                sprout(1,0)
                faces.append((base,base+1,base+2))


def complexion(x,y,z):
    """Continue the face print across the exposed jaw and temple.
    A soft transition under the chin replaces flat bands of paint."""
    bell,smooth=sculpt['bell'],sculpt['smooth']
    side=abs(x)
    depth=smooth(18,68,z)
    # Keep the reflective cheek above a softer, curved undercut.
    # Cant the jaw angle with the sculpt rather than painting a
    # second straight line from the earlobe towards the chin.
    underside=1460+29*bell(z-17,38)*smooth(18,58,side)
    under=smooth(-6,23,y-underside)
    shade=(.736+.226*depth)*(.68+.32*under)
    # The masseter turns down into the back of the jaw. Keep a cooler
    # hollow below the cheek pad and warmth on the narrow skin at the ear.
    roll=bell(side-66,10.2)*bell(y-1518-.16*(z-42),12.87)
    flush=bell(y-1545-.19*(side-50),19.2)*bell(side-61,14.19)
    # The pinna and cropped hair shade the narrow strip of skull
    # above the neck. Blend down to the throat colour behind the ear.
    shade*=1-.31*smooth(39,4,z)*smooth(1456,1492,y)*smooth(1557,1527,y)
    shade*=1-.096*roll-.12*bell(y-1556,18.7)*bell(z-21,16.1)
    shade*=1+.021*sin(.33*x+.21*z)*sin(.486*y-.28*x)+.016*sin(.67*x+.46*z+.35*y)
    return (.552*shade*(1+.064*flush),.27*shade*(1-.065*flush),
            .191*shade*(1+.083*roll-.073*flush))


def build():
    assert not len(bpy.data.objects), 'Use a new empty file'
    scene.name='瞳 • Hitomi'
    scene.unit_settings.system='METRIC'
    points,faces,colour,channels = [],[],[],[]
    previous = []
    previous_row = ()
    for h in sculpt['HEIGHTS']:
        ring,upper = [],[]
        for (x,y,z),jaw,lid,(gap,lift) in sculpt['section'](h):
            ring.append(len(points))
            def point(v, delta):
                points.append(Vector((x,-z,v-1578))*.001)
                channels.extend((.001*delta,.001*lid,0.))
                colour.extend((*complexion(x,v,z),1.))
            point(y-gap,jaw)
            if gap>0:
                upper.append(len(points))
                point(y+gap,lift)
            else:
                upper.append(ring[-1])
        row = sculpt['meridians'](h)
        if previous:
            faces.extend(sculpt['join'](previous,ring,previous_row,row))
        else:
            faces.append(tuple(reversed(ring)))
        previous,previous_row=upper,row
    faces.append(tuple(previous))
    first_lash=len(faces)
    eyelashes(points,faces,colour,channels)
    data=bpy.data.meshes.new('Orbital rims, lids, cheekbones and parted lips')
    data.from_pydata(points,[],faces)
    data.update()
    data.polygons.foreach_set('use_smooth',[True]*len(faces))
    for name,ink,rough in [('Clay',(.57,.32,.22),.65),('Lashes',(.023,.013,.012),.56)]:
        material=bpy.data.materials.new(name)
        material.diffuse_color=(*ink,1.)
        material.roughness=rough
        data.materials.append(material)
    for polygon in data.polygons:
        if polygon.index>=first_lash:
            polygon.material_index=1
    ob=bpy.data.objects.new('Portrait',data)
    scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active=ob
    ob.select_set(True)
    ob.shape_key_add(name='Rest')
    for c,label in enumerate(('Call','Blink')):
        # Each key starts at rest regardless of the previous key's
        # influence or the Blender version's default for a new key.
        key=ob.shape_key_add(name=label,from_mix=False)
        key.value=0.
        for i,target in enumerate(key.data):
            target.co.z+=channels[3*i+c]
    rest,call,blink=data.shape_keys.key_blocks
    assert all(abs(blink.data[i].co.z-v.co.z-channels[3*i+1])<1e-7
               and abs(call.data[i].co.z-v.co.z-channels[3*i])<1e-7
               for i,v in enumerate(rest.data))
    data.calc_loop_triangles()
    triangles=[tuple(t.vertices) for t in data.loop_triangles]
    normals=[v.normal.copy() for v in data.vertices]
    salon=runpy.run_path(str(HERE.parent/'nagisa'/'combs.py'))
    cuts=[*salon['panels'](),*(salon['outer_locks'](i) for i in range(5))]
    surface=runpy.run_path(str(HERE.parent/'portrait_light.py'))['face_light'](
        cuts,points,normals,triangles,channels)
    data.color_attributes.new(name='Complexion',type='FLOAT_COLOR',domain='POINT').data.foreach_set(
        'color',colour)
    data.attributes.new(name='Cavity',type='FLOAT',domain='POINT').data.foreach_set(
        'value',[max(0,c) for c in channels[2::3]])
    for i,label in enumerate(('Crop','Part','Bob','Wave','Silver')):
        values=[(int(v) >> (6*(i%2)) & 63)/63 for v in surface[i//2::3]]
        data.attributes.new(name='Cover '+label,type='FLOAT',domain='POINT').data.foreach_set('value',values)
    DEST.mkdir(parents=True,exist_ok=True)
    runpy.run_path(str(HERE.parent/'bake.py'))['write_model'](
        'face',DEST,points,normals,triangles,colour,channels,surface)
    studio()
    ob.select_set(True)
    bpy.context.view_layer.objects.active=ob
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT))


if __name__=='__main__':
    build()
