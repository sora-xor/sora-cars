"""Street architecture, late Shōwa. Blender 5.3, metres, pavement along +Y."""
from pathlib import Path
import bpy
import runpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1]/'public/assets/models/omote'
bake = runpy.run_path(str(HERE.parent/'bake.py'))['bake']
letterpress = runpy.run_path(str(HERE/'letterpress.py'))
plants = ('azalea', 'aspidistra', 'bonsai')
MODELS = {
    'ceramics': ('陶器店 • Kiln', (-16.8,0,0)),
    'kimono': ('呉服屋 • Draper', (-11.2,0,0)),
    'inn': ('旅館 • Inn', (-5.6,0,0)),
    'barber': ('理髪店 • Barber', (0,0,0)),
    'records': ('レコード • Music', (5.6,0,0)),
    'electronics': ('電器店 • Radio', (11.2,0,0)),
    'tenant': ('雑居ビル • Vestibule', (14.71,0,0)),
    'lobby': ('玄関ホール • Lobby', (8.25,0,3.35)),
    'counter': ('窓口 • Service desk', (2.65,0,3.35)),
    'atelier': ('洋品店 • Boutique', (-2.95,0,3.35)),
    'genkan': ('住宅 • Porch', (-8.1,0,3.35)),
    'kawara': ('軒先 • Pantiles', (-8.1,.63,6.13)),
    'azalea': ('皐月 • Satsuki', (8.225,.406,0)),
    'aspidistra': ('葉蘭 • Haran', (2.447,.439,0)),
    'bonsai': ('黒松 • Kuromatsu', (-8.165,.429,0)),
    'bunko': ('東光書店 • Bookshop', (-8.4,30,0)),
    'lounge': ('談話室 • Hotel lounge', (-2.8,30,0)),
    'clocks': ('時計店 • Watchmaker', (2.8,30,0)),
    'pharmacy': ('薬局 • Pharmacy', (8.4,30,0)),
    'soba': ('手打そば • Buckwheat', (-5.6,60,0)),
    'yakitori': ('やきとり • Grill', (0,60,0)),
    'sushi': ('寿司 • Sushi', (5.6,60,0)),
    'denwa': ('公衆電話 • Telephone', (8.88,61.663,0)),
    'chochin': ('提灯 • Washi lantern', (-2.13,60.406,2.132)),
    'kanban': ('高原牛乳 • Milk stand', (-8.81,60.53,0)),
    'jitensha': ('自転車 • Utility bicycle', (9.905,.612,0)),
}

def collection(label):
    scene=bpy.context.scene
    if scene.objects and not scene.get('omote'):
        raise RuntimeError('Use an empty scene')
    scene['omote']=True
    scene.unit_settings.system='METRIC'
    group=scene.collection.children.get(label)
    if not group:
        group=bpy.data.collections.new(label)
        scene.collection.children.link(group)
    for ob in list(group.objects):
        bpy.data.objects.remove(ob,do_unlink=True)
    layer=bpy.context.view_layer
    layer.active_layer_collection=layer.layer_collection.children[label]
    return group

def make(name):
    label,base=MODELS[name]
    group=collection(label)
    if name in plants:
        runpy.run_path(str(HERE/'hachi.py'))['build'](name)
    else:
        parts=runpy.run_path(str(HERE/(name+'.py')))
        letterpress['dress'](name,parts.get('covers',()))
    for ob in group.objects:
        ob.location+=Vector(base)
    bpy.context.view_layer.update()
    bounds=[ob.matrix_world@Vector(co)-Vector(base) for ob in group.objects for co in ob.bound_box]
    print(name,len(group.objects),'pieces',[(round(min(v[i] for v in bounds),4),round(max(v[i] for v in bounds),4))for i in range(3)])

def surface(name,tree,positions,normals,materials):
    # Integrate the direct light from the display and ceiling strips. Keep
    # warm and cool exposures independent of the camera and the time of day.
    tall=name in ('atelier','counter','lobby','bunko','lounge')
    height=3.6 if tall else 2.6
    warm=name in ('inn','kimono','ceramics','atelier','lobby','tenant','clocks','lounge','soba','sushi','yakitori','kanban','chochin')
    points=[]
    if name=='denwa':
        points=[(x,-.39,2.042,.44,False) for x in (-.18,.18)]
    elif name=='chochin':
        points=[]
    elif name in plants or name=='jitensha':
        points=[(.3,-.66,2.23,.68,True),(-.62,.44,2.43,.24,False)]
    elif name=='genkan':
        points=[(.0,.248,2.265,.235,True)]
    elif name=='tenant':
        points=[(.0,-.31,2.29,.59,True)]
    elif name!='kawara':
        for u in (-1.74,0,1.74):
            points.append((u,-1.27,height-.29,.93 if tall else .73,warm))
            for du in (-.37,.37):
                points.append((u+du,-.235,height-.24,.41 if tall else .25,warm))
    if name in ('ceramics','kimono'):
        for side in (-1,1):
            for dx in (-.38,.38):
                points.append((1.64*side+dx,-.59,2.095,.22,True))
    sources=[(Vector((x,y,z)),weight,tungsten) for x,y,z,weight,tungsten in points]
    finish={}
    for mat in set(materials):
        tag=mat.name.lower()
        if mat.metallic>.38: kind=2
        elif any(w in tag for w in ('walnut','wood','grain','cypress','oak','teak','cedar','timber','mahogany','chestnut','lacquer','frame','bamboo','maple','veneer','elm','pine','joinery')): kind=1
        elif any(w in tag for w in ('stone','granite','tile','plaster','floor','marble','wall','mortar','aggregate','cement','slate','terrazzo')):kind=3
        elif any(w in tag for w in ('cotton','linen','silk','fabric','paper','canvas','wool','drape')):kind=4
        else:kind=0
        finish[mat]=kind
    if name=='chochin':
        parts_uv=runpy.run_path(str(HERE/'washi.py'))['half_wrap']
    data=[]
    for p,n,mat in zip(positions,normals,materials):
        # Printed sheets use their two light channels for paper coordinates.
        # They keep baked contact shadows and share the single opaque draw.
        if 'washi' in mat:
            data.extend((*parts_uv(p,mat['washi']),7))
            continue
        if 'press' in mat:
            data.extend((*letterpress['uv'](mat,p),6 if 16<=mat['press']<36 else 5))
            continue
        soft=fluoro=0.
        if mat.get('emit',0)<1.:
            origin=p+n*.004
            for lamp,watts,tungsten in sources:
                delta=lamp-origin
                cos=n.dot(delta)
                if cos<=0:continue
                distance=delta.length
                intensity=watts*cos/(distance*(.42+distance**2))
                if intensity<.004:continue
                if tree.ray_cast(origin,delta,max(.001,distance-.044))[0] is not None:
                    intensity*=.055
                if tungsten:soft+=intensity
                else:fluoro+=intensity
        # Quantise before compression. Only smooth energy varies over a face.
        data.extend((round(min(1.85,soft)*128)/128,round(min(1.85,fluoro)*128)/128,finish[mat]))
    return data

def samples(positions,normals,materials,faces):
    """Add light samples on the broad faces that receive shadows from stock.
    Split in the export copy only, sharing edge midpoints between triangles.
    The unsplit BVH remains exact because the inserted points are coplanar.
    """
    midpoints={}
    triangles=[]
    def cut(a,b,c):
        va,vb,vc=positions[a],positions[b],positions[c]
        ab,bc,ca=vb-va,vc-vb,va-vc
        area=ab.cross(bc).length*.5
        if area>.015:
            lengths=[ab.length_squared,bc.length_squared,ca.length_squared]
            k=lengths.index(max(lengths))
            if lengths[k]>.365**2 or area>.041:
                if k==1: a,b,c=b,c,a
                if k==2: a,b,c=c,a,b
                key=min(a,b),max(a,b)
                if key not in midpoints:
                    midpoints[key]=len(positions)
                    positions.append((positions[a]+positions[b])*.5)
                    normals.append((normals[a]+normals[b]).normalized())
                    materials.append(materials[a])
                m=midpoints[key]
                cut(a,m,c)
                cut(m,b,c)
                return
        triangles.append((a,b,c))
    for a,b,c in faces:
        p,n=positions[a],normals[a]
        # Leave the shell's outside and the strips of light as single faces.
        if materials[a].get('emit',0)>=.8 or (abs(p.x)>2.66 and p.x*n.x>2.6) or (p.y<-2.45 and n.y<-.99) or (p.z<.06 and n.z<-.99) or (p.z>=2.57 and n.z>.99):
            triangles.append((a,b,c))
        else:
            cut(a,b,c)
    return triangles

def export(name):
    DEST.mkdir(exist_ok=True,parents=True)
    label,base=MODELS[name]
    refine=None if name in ('kawara','genkan','jitensha','chochin',*plants) else samples
    bake(name,bpy.context.scene.collection.children[label],base,DEST,surface,refine)

def save():
    scene=bpy.context.scene
    scene.name='表通り • 1986'
    runpy.run_path(str(HERE/'street.py'))['build'](collection('Street'),MODELS)
    bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Omotedori.blend'),compress=True)

if __name__=='__main__':
    for name in MODELS:
        make(name)
        export(name)
    save()
