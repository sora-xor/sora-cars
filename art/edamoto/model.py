"""枝元 · A continuous scaffold from the foot into a fork and a lateral limb."""
from math import sin,cos,tau
from pathlib import Path
import bpy,json
from mathutils import Vector as V

HERE=Path(__file__).resolve().parent
OUTPUT=HERE.parents[1]/'src/game/three/real/edamoto.json'
NAME='枝元 · Acer'
Y=V((0,1,0))
Z=V((0,0,1))

def build():
    scene=bpy.data.scenes.new('枝元 · Graft study')
    bpy.context.window.scene=scene
    points,quads=[],[]
    def ring(centre,axis,r,n,offset):
        start=len(points)
        top=axis.cross(Y).normalized()
        for j in range(n):
            theta=(j+offset)*tau/n
            points.append(centre+(cos(theta)*Y+sin(theta)*top)*r)
        return list(range(start,start+n))
    def span(left,right,omit=()):
        for i in range(len(left)):
            if i in omit: continue
            j=(i+1)%len(left)
            quads.append((left[i],left[j],right[j],right[i]))
    # One shaft all the way to the leading twig. Sweep through the crotch
    # over seven stations with the bark following the outside of the turn.
    path=[(-.03,-.22,.34),(-.012,.06,.302),(0,.32,.266),
          (0,.506,.26),(0,.893,.25),(-.02,1.08,.225),
          (-.04,1.25,.206),(-.09,1.46,.185),(-.195,1.639,.159),
          (-.319,1.779,.146),(-.48,1.91,.135),(-.65,2.044,.113),
          (-.89,2.17,.095),(-1.26,2.41,.061),(-1.49,2.54,.039)]
    centres=[V((x,0,z)) for x,z,r in path]
    sections=[]
    for i,centre in enumerate(centres):
        axis=(centres[min(i+1,len(path)-1)]-centres[max(i-1,0)]).normalized()
        sections.append(ring(centre,axis,path[i][2],20,-6.5))
        if i:
            span(sections[i-1],sections[i],(0,1,2) if i==4 else ())
    # Replace three trunk faces with an eight-sided collar. Its first
    # loop is the trunk boundary itself, with no hidden intersections.
    opening=sections[3][:4]+sections[4][3::-1]
    axis=V((.88,0,.475)).normalized()
    end=ring(V((.583,0,.922)),axis,.134,8,-3.5)
    shoulder=[]
    for j,(a,b) in enumerate(zip(opening,end)):
        normal=(points[b]-V((.583,0,.922))).normalized()
        shoulder.append(len(points))
        f=(.42,.34,.34,.42,.48,.55,.55,.48)[j]
        swell=(.142,.19,.19,.142,.079,.064,.064,.079)[j]
        points.append(points[a].lerp(points[b],f)+normal*(.134*swell))
    span(opening,shoulder)
    span(shoulder,end)
    here=end
    for x,h,tilt,r in ((.84,1.066,.65,.112),(1.08,1.25,.81,.096),
                       (1.29,1.48,.94,.078),(1.42,1.77,1.04,.056),(1.53,2.11,1.17,.039)):
        there=ring(V((x,0,h)),V((cos(tilt),0,sin(tilt))),r,8,-3.5)
        span(here,there)
        here=there
    geo=bpy.data.meshes.new(NAME)
    geo.from_pydata(points,[],quads)
    geo.update()
    ob=bpy.data.objects.new(NAME,geo)
    scene.collection.objects.link(ob)
    ob['rim']=opening
    ob['shoulder']=shoulder
    ob['arm']=end
    for face in geo.polygons:
        face.use_smooth=True
    sub=ob.modifiers.new('Cambium','SUBSURF')
    sub.levels=2
    sub.render_levels=3
    mat=bpy.data.materials.new('Acer bark')
    mat.diffuse_color=(.158,.076,.044,1.)
    geo.materials.append(mat)
    def mount(data,x,y,z):
        ob=bpy.data.objects.new(data.name,data)
        scene.collection.objects.link(ob)
        ob.location=(x,y,z)
        ob.rotation_euler=(V((0,0,1.14))-ob.location).to_track_quat('-Z','Y').to_euler()
        return ob
    scene.camera=mount(bpy.data.cameras.new('Fork inspection'),2.51,-7.8,2.8)
    scene.camera.data.type='ORTHO'
    scene.camera.data.ortho_scale=3.94
    scene.world=bpy.data.worlds.new('Studio')
    scene.world.color=(.46,.49,.56)
    for name,pose,power,colour in [('Window',(-2,-3,5),510,(1,.93,.82)),('Fill',(3,.5,4),230,(.75,.86,1))]:
        light=bpy.data.lights.new(name,'AREA')
        light.energy=power
        light.size=3.6
        light.color=colour
        mount(light,*pose)
    scene.render.engine='CYCLES'
    scene.cycles.samples=12
    scene.render.resolution_x=1400
    scene.render.resolution_y=1200
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.region_3d.view_perspective='CAMERA'
            view.region_3d.view_camera_zoom=5
            view.shading.color_type='MATERIAL'
            view.overlay.show_overlays=False
    return scene

def sample(scene,target=OUTPUT):
    ob=scene.objects[NAME]
    p=ob.data.vertices
    def centre(ids):
        return sum((p[i].co for i in ids),V())/len(ids)
    end=centre(ob['arm'])
    profile=[]
    for a,b,c in zip(ob['rim'],ob['shoulder'],ob['arm']):
        # Recover the editable intermediate control loop in the local
        # basis of each arm. This is independent of its radius and angle.
        d=p[c].co-p[a].co
        u=p[c].co-end
        q=p[b].co-p[a].co
        n=d.cross(u)
        f=q.cross(u).dot(n)/n.length_squared
        swell=d.cross(q).dot(n)/n.length_squared
        assert .1<f<.9 and 0<swell<.4
        profile.append([round(f,4),round(swell,4)])
    # Heights and radii of the transition out of the upright leader.
    start=centre(range(120,140))
    top=centre(range(220,240))
    elbow=[]
    for i in (7,8,9,10):
        point=centre(range(i*20,i*20+20))
        elbow.append([round((point.z-start.z)/(top.z-start.z),4),
                      round((point.x-start.x)/(top.x-start.x),4)])
    Path(target).write_text(json.dumps(dict(shoulder=profile,elbow=elbow),separators=(',',':'))+'\n')
    print(NAME,len(p),'vertices',len(ob.data.polygons),'joined quads')

if __name__=='__main__':
    sample(build())
