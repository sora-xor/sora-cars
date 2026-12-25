"""枝分かれ · a young lateral emerging from a secondary bough."""
import bpy,json
from math import cos,sin,tau
from mathutils import Vector as V
from pathlib import Path
OUTPUT=Path(__file__).resolve().parents[2]/'src/game/three/real/edawake.json'
NAME='枝分かれ · Fork'
Y=V((0,1,0))

def build():
    scene=bpy.data.scenes.new('枝分かれ · Lateral study')
    bpy.context.window.scene=scene
    points=[];quads=[]
    def ring(c,axis,r,sides,phase):
        row=[]
        v=axis.cross(Y).normalized()
        for j in range(sides):
            a=(phase+j)*tau/sides
            row.append(len(points)); points.append(c+r*(cos(a)*Y+sin(a)*v))
        return row
    def span(a,b,omit=()):
        for j in range(len(a)):
            if j not in omit:
                k=(j+1)%len(a)
                quads.append((a[j],a[k],b[k],b[j]))
    # Two quads leave an elongated, six-edge window around the bough.
    centreline=[(.015,-.31,.137),(.0,-.13,.124),(.0,.15,.115),
      (-.027,.25,.107),(-.11,.44,.091),(-.21,.66,.074),(-.25,.77,.052)]
    rows=[]
    for j,(x,z,r) in enumerate(centreline):
        a=centreline[max(0,j-1)];b=centreline[min(j+1,len(centreline)-1)]
        rows.append(ring(V((x,0,z)),V((b[0]-a[0],0,b[1]-a[1])).normalized(),r,8,-3))
        if j:span(rows[-2],rows[-1],(0,1) if j==2 else ())
    opening=rows[1][:3]+rows[2][2::-1]
    end=V((.34,0,.192));radius=.061
    arm=ring(end,V((.85,0,.53)).normalized(),radius,6,-2.5)
    stations=[opening]
    # Swollen lower lip, followed by a small concavity on the sunward side.
    for ts,swells in [
        ([.156,.128,.149,.196,.207,.181],[.177,.22,.16,.071,.042,.075]),
        ([.439,.405,.451,.53,.579,.54],[.193,.235,.199,.064,.021,.077]),
        ([.742,.708,.733,.784,.818,.781],[.089,.097,.1,.031,.01,.047])]:
        row=[]
        for i,(a,b) in enumerate(zip(opening,arm)):
            row.append(len(points))
            points.append(points[a].lerp(points[b],ts[i])+(points[b]-end)*swells[i])
        span(stations[-1],row)
        stations.append(row)
    span(stations[-1],arm)
    prev=arm
    for x,h,tilt,r in ((.465,.277,.634,.053),(.594,.391,.892,.043),(.679,.548,1.12,.026),
                       (.733,.694,1.102,.016)):
        curr=ring(V((x,0,h)),V((cos(tilt),0,sin(tilt))),r,6,-2.5)
        span(prev,curr);prev=curr
    mesh=bpy.data.meshes.new(NAME)
    mesh.from_pydata(points,[],quads);mesh.update()
    assert not mesh.validate()
    ob=bpy.data.objects.new(NAME,mesh)
    scene.collection.objects.link(ob)
    ob['arm']=arm
    for i,row in enumerate(stations):ob['row'+str(i)]=row
    mesh.shade_smooth()
    sub=ob.modifiers.new('Shoulder smoothing','SUBSURF')
    sub.levels=2; sub.render_levels=3
    m=bpy.data.materials.new('Young basalt brown bark');m.diffuse_color=(.18,.092,.058,1)
    m.use_nodes=True
    nodes=m.node_tree.nodes; w=m.node_tree.links
    tree=nodes['Principled BSDF'];tree.inputs['Base Color'].default_value=(.18,.092,.058,1)
    tex=nodes.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=80.
    tex.location=(-610,-60)
    bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.27;bump.inputs['Distance'].default_value=.006
    bump.location=(-300,-100)
    w.new(tex.outputs['Fac'],bump.inputs['Height']);w.new(bump.outputs['Normal'],tree.inputs['Normal'])
    mesh.materials.append(m)
    def mount(data,pos):
        ob=bpy.data.objects.new(data.name,data);scene.collection.objects.link(ob)
        ob.location=pos
        ob.rotation_euler=(V((.205,0,.221))-ob.location).to_track_quat('-Z','Y').to_euler()
        return ob
    scene.camera=mount(bpy.data.cameras.new('Shoulder'),(1.54,-4,1))
    scene.camera.data.type='ORTHO';scene.camera.data.ortho_scale=1.355
    scene.world=bpy.data.worlds.new('Silk');scene.world.color=(.41,.415,.42)
    for pt,power,col in [((1.77,-1.07,1.82),104,(1,.91,.78)),((-.98,.77,1.34),53,(.84,.91,1))]:
        lamp=bpy.data.lights.new('Softbox','AREA');lamp.energy=power;lamp.size=1.43;lamp.color=col
        mount(lamp,pt)
    scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=True
    scene.render.resolution_x=1024;scene.render.resolution_y=960
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.region_3d.view_perspective='CAMERA';view.region_3d.view_camera_zoom=8
            view.shading.color_type='MATERIAL';view.overlay.show_overlays=False
    return scene

def sample(scene,target=OUTPUT):
    ob=scene.objects[NAME]; verts=ob.data.vertices
    p=lambda i:verts[i].co
    end=sum((p(i) for i in ob['arm']),V())/6
    rows=[]
    for idx in range(1,4):
        row=[]
        for a,b,c in zip(ob['row0'],ob['arm'],ob['row'+str(idx)]):
            d=p(b)-p(a);u=p(b)-end;offset=p(c)-p(a);n=d.cross(u)
            t=offset.cross(u).dot(n)/n.length_squared
            swell=d.cross(offset).dot(n)/n.length_squared
            assert 0<t<1 and -.1<swell<.5
            row.append([round(t,4),round(swell,4)])
        rows.append(row)
    Path(target).write_text(json.dumps({'stations':rows},separators=(',',':'))+'\n')
    print(NAME,len(verts),'vertices',len(ob.data.polygons),'quads')
if __name__=='__main__':sample(build())
