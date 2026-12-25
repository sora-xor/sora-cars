"""木径 • Planting, street tree maintenance, commuters. Blender +Z up, metres.
Run in an empty file with Blender 5.3. Exports are local to each collection.
"""
from pathlib import Path
import bpy, runpy, math
from mathutils import Vector

HERE=Path(__file__).resolve().parent
DEST=HERE.parents[1]/'public/assets/models/komichi'
BAKE=runpy.run_path(str(HERE.parent/'bake.py'))
MODELS={
    'tsutsuji':('ground', '躑躅 • Azalea', (-.72,.52,0)),
    'susuki':('ground', '薄 • Silvergrass', (1.44,.48,0)),
    'michikusa':('ground', '道草 • Wayside', (1.23,-.13,0)),
    'shichu':('arbor', '支柱 • Tree braces', (-1.24,.66,0)),
    'nebari':('arbor', '根張り • Root collar', (1.8,-.11,0)),
    'kasa':('kasa','洋傘 • Eight gores',(-.49,3,0)),
    'grip':('grip','雨傘 • Grip',(-.49,3,0)),
    'relaxed':('grip','右手 • Relaxed', (1.64,3,0)),
    'carrying':('grip','左手 • Carrying', (1.87,3,0)),
    'slacks':('leather','折り目 • Pressed wool',(-.49,0,0)),
    'oxford':('leather','内羽根 • Oxfords', (-.49,0,0)),
    'pumps':('leather','婦人靴 • Pumps', (.18,.055,0)),
    'kaban':('leather','鞄 • Briefcase', (-.49,0,0)),
    'handbag':('leather','手提げ • Handbag', (.18,.055,0)),
    'salaryman':('tailor','背広 • Two piece', (-.49,0,0)),
    'office':('tailor','事務服 • Office', (.18,.055,0)),
    'trench':('tailor','外套 • Trench coat', (.81,.18,0)),
}
for key in ('salaryman','office','trench'):
    src,name,(x,y,z)=MODELS[key]
    MODELS[key+'-rain']=(src,name+' • Rain',(x,y+3,z))

def collection(label):
    scene=bpy.context.scene
    if scene.objects and not scene.get('komichi'):
        raise RuntimeError('Start with an empty scene or open Komichi.blend')
    scene['komichi']=True
    scene.name='木径 • Komichi'
    scene.unit_settings.system='METRIC'
    group=scene.collection.children.get(label)
    if group is None:
        group=bpy.data.collections.new(label)
        scene.collection.children.link(group)
    for ob in list(group.objects): bpy.data.objects.remove(ob,do_unlink=True)
    layer=bpy.context.view_layer
    layer.active_layer_collection=layer.layer_collection.children[label]
    return group

def hemisphere(count):
    for i in range(count):
        a=2.3999632297*i
        t=(i+.5)/count
        yield math.sqrt(t)*math.cos(a),math.sqrt(t)*math.sin(a),math.sqrt(1-t)

RAYS=tuple(hemisphere(40))
SKY=tuple(Vector(v) for v in hemisphere(20))

def cavity(tree,p,n,radius,offset):
    # Rotate a cosine-weighted disk continuously about the surface. An
    # arbitrary orthogonal axis would switch abruptly on a curved sleeve.
    turn=Vector((0,0,1)).rotation_difference(n)
    u,v=turn @ Vector((1,0,0)),turn @ Vector((0,1,0))
    origin=p+n*offset
    shade=0.
    for a,b,c in RAYS:
        d=tree.ray_cast(origin, u*a+v*b+n*c, radius)[3]
        if d is not None:
            # Short-range contact along welt stitches and rolled edges,
            # with a softer term where the sky is hidden by a whole limb.
            t=d/radius
            shade+=(1-t)*(.59+.41*max(0.,1-6*t))
    return shade/len(RAYS)

def light(tree,key,outfit,positions,normals,colors,finish,samples):
    hand=MODELS[key][0]=='grip'
    radius=.047 if hand else .11 if outfit else .39
    offset=.00027 if hand else .00052 if outfit else .00085
    rgb=[]
    for i,(p,n,c) in enumerate(zip(positions,normals,colors)):
        thin=not outfit and finish[3*i+2] in (1,2)
        shade=cavity(tree,p,n,radius,offset)
        if thin:
            # The same vertex is seen on both faces. Store the fraction
            # of open sky separately for light transmitted through it.
            shade=.5*(shade+cavity(tree,p,-n,radius,offset))
            open_sky=0.
            for ray in SKY:
                origin=p+n*(offset if ray.dot(n)>0 else -offset)
                d=tree.ray_cast(origin,ray,.72)[3]
                open_sky+=1 if d is None else d/.72
            samples[3*i+2]=open_sky/len(SKY)
        ao=(1-.60*shade)**2 if not thin else 1-.69*shade
        if not outfit: ao*=.60+.40*min(1,max(0,p.z*4))
        rgb.extend([v*ao for v in c]+[1.])
    return rgb

def soften_cloth(positions,normals,faces,finish,rgb):
    """Filter short-range occlusion over one fold, in the rest pose.

    Material splits already duplicate the boundary vertices. Walk only
    connected faces so thread, fasteners and the two sides of an armhole
    cannot bleed into the cloth. Leave long skirt panels untouched.
    """
    neighbours={}
    for tri in faces:
        if finish[3*tri[0]+2]//8 not in (0,1,2,8,25):
            continue
        for a,b in zip(tri,(tri[1],tri[2],tri[0])):
            if (positions[a]-positions[b]).length_squared > .045**2:
                continue
            neighbours.setdefault(a,set()).add(b)
            neighbours.setdefault(b,set()).add(a)
    # A wider filter on the low-frequency sky occlusion than on the
    # normals preserves the ridge of each bias fold in raking light.
    light={i:Vector(rgb[4*i:4*i+3]) for i in neighbours}
    for _ in range(2):
        light={i:light[i].lerp(sum((light[j] for j in adj),Vector())/len(adj),
                              .32 if finish[3*i+2]//8==8 else .56)
               for i,adj in neighbours.items()}
    src=normals[:]
    for i,adj in neighbours.items():
        rgb[4*i:4*i+3]=light[i]
        n=sum((src[j] for j in adj),Vector()).normalized()
        if src[i].dot(n)>.75:
            # The short folds of a sleeve need a narrower filter than
            # the smoothly stretched panels beneath a shirt pocket.
            normals[i]=src[i].lerp(n,.23 if finish[3*i+2]//8==8 else .44).normalized()

def export(key):
    """Keep the walker's pattern in material space (unaffected by glTF up-axis conversion)."""
    from mathutils.bvhtree import BVHTree
    src,label,offset=MODELS[key]
    outfit=src in ('tailor','leather','grip','kasa')
    g=bpy.context.scene.collection.children[label]
    bpy.context.view_layer.update()
    DEST.mkdir(parents=True,exist_ok=True)
    positions,normals,colors,finish,samples,faces=[],[],[],[],[],[]
    for ob in g.objects:
        mesh=ob.data
        mesh.calc_loop_triangles()
        cuts=mesh.attributes['Pattern'].data if outfit else mesh.uv_layers.active.data
        inv=ob.matrix_world.to_3x3().inverted().transposed()
        ids={}
        for tri in mesh.loop_triangles:
            mat=mesh.materials[tri.material_index]
            face=[]
            for vi,li in zip(tri.vertices,tri.loops):
                n=(inv @ mesh.corner_normals[li].vector).normalized()
                uv=cuts[vi].vector if outfit else cuts[li].uv
                index=vi,n.to_tuple(4),mat.name,uv.to_tuple(5)
                if index not in ids:
                    ids[index]=len(positions)
                    positions.append(ob.matrix_world @ mesh.vertices[vi].co - Vector(offset))
                    normals.append(n)
                    colors.append(mat.diffuse_color[:3])
                    if outfit:
                        assert -2 <= mat['dye'] < 6
                        finish.extend((mat['joint'],mat.roughness,8*mat['patch']+mat['dye']+2))
                        samples.extend(uv)
                    else:
                        finish.extend((mat.metallic,mat.roughness,mat.get('leaf',0)))
                        samples.extend((uv.x,uv.y,round(127*n.z)/127))
                face.append(ids[index])
            if len(set(face))==3: faces.append(face)
    tree=BVHTree.FromPolygons(positions,faces,all_triangles=True)
    rgb=light(tree,key,outfit,positions,normals,colors,finish,samples)
    if src=='tailor':
        soften_cloth(positions,normals,faces,finish,rgb)
    BAKE['write_model'](key,DEST,positions,normals,faces,rgb,finish,samples)

def generate(key):
    src,label,offset=MODELS[key]
    g=collection(label)
    runpy.run_path(str(HERE/(src+'.py')))['build'](g,key)
    for ob in g.objects: ob.location+=Vector(offset)
    export(key)

def save():
    runpy.run_path(str(HERE/'stage.py'))['build'](collection('並木道 • Avenue'),MODELS)
    bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Komichi.blend'),compress=True)

if __name__=='__main__':
    for key in MODELS: generate(key)
    save()
