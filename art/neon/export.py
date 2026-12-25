"""Pack the live sign curves and hardware into a single, reusable mesh library."""
import bpy
import struct
import zlib
import numpy as np


def projection(group, tall):
    # Street-facing irradiance. Sample the very same splines the mesher uses.
    # RGB stores a square-root encoded colour field. Alpha stores lit coverage.
    w,h=(200,800) if tall else (400,200)
    rgb=np.zeros((h,w,3),dtype=np.float32)
    core=np.zeros((h,w),dtype=np.float32)
    pitch=(.009 if tall else .008)/2
    for ob in group.objects:
        if ob.type!='CURVE':
            continue
        colour=np.array(ob.data.materials[0].diffuse_color[:3],dtype=np.float32)
        for spline in ob.data.splines:
            pts=[(w*.5-p.co.x/pitch,h*.5-p.co.z/pitch) for p in spline.points]
            distance=np.full((h,w),2500,dtype=np.float32)
            for (x,y),(u,v) in zip(pts,pts[1:]):
                left=max(0,int(min(x,u))-42)
                top=max(0,int(min(y,v))-42)
                right=min(w,int(max(x,u))+43)
                bottom=min(h,int(max(y,v))+43)
                dx,dy=u-x,v-y
                a=np.arange(left,right,dtype=np.float32)+.5-x
                b=np.arange(top,bottom,dtype=np.float32)[:,None]+.5-y
                along=np.clip((a*dx+b*dy)/max(.01,dx*dx+dy*dy),0,1)
                d=(a-dx*along)**2+(b-dy*along)**2
                part=distance[top:bottom,left:right]
                np.minimum(part,d,out=part)
            coverage=np.clip(2.65-np.sqrt(distance),0,1)
            np.maximum(coverage,core,out=core)
            light=.55*np.exp(-distance/38)+.19*np.exp(-distance/247)+.066*np.exp(-distance/682)
            rgb += light[:,:,None]*colour
    # A quarter-scale alpha floor keeps hidden RGB through premultiplying
    # image decoders. Mipmaps average the coverage as the glass recedes.
    samples=np.dstack((np.sqrt(np.minimum(rgb,1)),.25+.75*core))
    return (4*np.rint(samples*63)).astype(np.uint8)


def save_png(pixels, file):
    def chunk(tag,data):
        return struct.pack('!I',len(data))+tag+data+struct.pack('!I',zlib.crc32(tag+data))
    height,width,_=pixels.shape
    # PNG Sub filter decorrelates adjacent samples of the spill.
    data=b''.join(b'\x01'+r[0].tobytes()+np.diff(r,axis=0).tobytes() for r in pixels)
    file.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!IIBBBBB',width,height,8,6,0,0,0))
                     +chunk(b'IDAT',zlib.compress(data,6))+chunk(b'IEND',b''))


def combine(group,i,name,graph):
    points,normals,finish,colours,tris=[],[],[],[],[]
    lookup={}
    origin=next(iter(group.objects)).location.copy()
    for obj in group.objects:
        evaluated=obj.evaluated_get(graph)
        mesh=evaluated.to_mesh()
        try:
            mesh.calc_loop_triangles()
            matrix=evaluated.matrix_world
            directions=matrix.to_3x3().inverted().transposed()
            vertices=mesh.vertices
            corners=mesh.corner_normals
            materials=mesh.materials
            for tri in mesh.loop_triangles:
                m=materials[tri.material_index]
                indices=[]
                for vi,li in zip(tri.vertices,tri.loops):
                    p=matrix@vertices[vi].co-origin
                    n=(directions@corners[li].vector).normalized()
                    key=(p.to_tuple(5),n.to_tuple(3),m.name)
                    index=lookup.get(key)
                    if index is None:
                        index=lookup[key]=len(points)
                        points.append(p)
                        normals.append(n)
                        colours.extend(m.diffuse_color)
                        finish.extend((m['part'],m['bank'],i))
                    indices.append(index)
                if len(set(indices))==3:
                    tris.append(indices)
        finally:
            evaluated.to_mesh_clear()
    data=bpy.data.meshes.new(name)
    data.from_pydata(points,[],tris)
    data.update()
    data.polygons.foreach_set('use_smooth',[True]*len(tris))
    data.normals_split_custom_set_from_vertices(normals)
    data.color_attributes.new(name='Paint',type='FLOAT_COLOR',domain='POINT').data.foreach_set('color',colours)
    data.attributes.new(name='_tube',type='FLOAT_VECTOR',domain='POINT').data.foreach_set('vector',finish)
    obj=bpy.data.objects.new(name,data)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def write(names,destination):
    view=bpy.context.view_layer
    view.update()
    graph=bpy.context.evaluated_depsgraph_get()
    parts=[]
    field=np.zeros((2400,1600,4),dtype=np.uint8)
    try:
        bpy.ops.object.select_all(action='DESELECT')
        for i,name in enumerate(names):
            group=bpy.context.scene.collection.children[name]
            x,y=(400*(i%4),200*(i//4)) if i<16 else (200*(i%8),800+(i-16)//8*800)
            face=projection(group,i>=16)
            field[y:y+len(face),x:x+face.shape[1]]=face
            obj=combine(group,i,name,graph)
            assert obj.name==name
            parts.append(obj)
            obj.select_set(True)
        view.objects.active=parts[-1]
        view.update()
        save_png(field,destination/'spill.png')
        glb=destination/'signs.glb'
        result=bpy.ops.export_scene.gltf(filepath=str(glb),use_selection=True,export_materials='NONE',
            export_attributes=True,export_vertex_color='ACTIVE',export_meshopt_compression_enable=True,
            export_meshopt_extension='EXT_meshopt_compression',export_yup=True,export_extras=False)
        assert result=={'FINISHED'}
        print(len(parts),'signs',sum(len(p.data.polygons) for p in parts),'triangles',glb.stat().st_size,'bytes')
    finally:
        for obj in parts:
            data=obj.data
            bpy.data.objects.remove(obj,do_unlink=True)
            bpy.data.meshes.remove(data)
