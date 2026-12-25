"""梢 · sharing the bark between a pair of young side shoots."""
import bpy,json
from math import cos,sin,tau
from mathutils import Vector as V
from pathlib import Path

OUTPUT=Path(__file__).resolve().parents[2]/'src/game/three/real/kozue.json'
NAME='梢 · Young forks'
Z=V((0,0,1))

def build():
    scene=bpy.data.scenes.new('梢 · Young forks')
    bpy.context.window.scene=scene
    vertices=[];faces=[];labels={}
    def add(v):
        vertices.append(v)
        return len(vertices)-1
    def ring(c,x,y,r,phase=0):
        return [add(c+r*(x*cos((i+phase)*tau/6)+y*sin((i+phase)*tau/6))) for i in range(6)]
    def span(a,b,omit=()):
        for i in range(6):
            if i not in omit:
                faces.append((a[i],a[(i+1)%6],b[(i+1)%6],b[i]))
    def end(row,pt):
        j=add(pt)
        for i in range(6):faces.append((row[i],row[(i+1)%6],j))
        return j
    # Shortened internodes leave intact wood between the exits.
    rows=[]
    for k,(z,r) in enumerate([(-.55,.155),(-.255,.149),(-.146,.144),(.106,.136),
            (.139,.135),(.357,.13),(.45,.114),(.82,.087),(1.03,.031)]):
        row=ring(V((max(z-.42,0)*.24,0,z)),V((1,0,0)),V((0,1,0)),r)
        if rows:span(rows[-1],row,{3:(5,0),5:(2,3)}.get(k,()))
        rows.append(row)
    end(rows[-1],V((.15,0,1.055)))
    end(rows[0][::-1],V((0,0,-.56)))
    for j,row in enumerate((2,4)):
        a=3*j
        opening=[rows[row][(a+k)%6] for k in [-1,0,1]]+[rows[row+1][(a+k)%6] for k in [1,0,-1]]
        c=sum((vertices[i] for i in opening),V())/6
        side=V((1-2*j,0,0))
        normal=V((0,1-2*j,0))
        reach=(side*.79+Z*.61).normalized()
        w=.072
        if not j:labels['wall']=opening
        # The lower lip holds more wood. The top of the opening draws
        # in further where the bark folds towards the growing tip.
        prev=opening
        for n,(scales,heights) in enumerate([
                ([.738,.787,.753,.664,.617,.677],[.183,.267,.175,.148,.133,.164]),
                ([.52,.571,.531,.42,.38,.44],[1.041,1.208,1.093,1.145,1.298,1.129])]):
            loop=[add(c+(vertices[i]-c)*scales[k]+side*(heights[k]*w)+Z*(.037*n)) for k,i in enumerate(opening)]
            span(prev,loop);prev=loop
            if not j:labels['lip'+str(n)]=loop
        # A short growing tip, with a broad base and an inclined cap.
        origin=c+side*.26+Z*.158
        for k,(t,radius) in enumerate([(0,.066),(.144,.052),(.269,.043),(.345,.032),(.388,.018)]):
            pt=origin+reach*t
            loop=ring(pt,normal,reach.cross(normal),radius,-1.5)
            span(prev,loop);prev=loop
            if not j and k>=3:labels['apex'+str(k-3)]=loop
        tip=end(prev,pt+reach*.0144)
        if not j:labels['pole']=tip
    mesh=bpy.data.meshes.new(NAME)
    mesh.from_pydata(vertices,[],faces);mesh.update()
    assert not mesh.validate()
    ob=bpy.data.objects.new(NAME,mesh);scene.collection.objects.link(ob)
    for name,data in labels.items():ob[name]=data
    mesh.shade_smooth()
    sub=ob.modifiers.new('Young bark','SUBSURF')
    sub.levels=2;sub.render_levels=3
    mat=bpy.data.materials.new('Glossy chestnut');mat.use_nodes=True
    mat.diffuse_color=(.25,.104,.048,1)
    mesh.materials.append(mat)
    nodes=mat.node_tree.nodes;link=mat.node_tree.links.new
    shader=nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value=(.193,.067,.031,1)
    shader.inputs['Roughness'].default_value=.53
    coords=nodes.new('ShaderNodeTexCoord');coords.location=(-1040,80)
    scale=nodes.new('ShaderNodeVectorMath');scale.operation='MULTIPLY';scale.inputs[1].default_value=(6,6,1.6);scale.location=(-805,80)
    tex=nodes.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=21;tex.location=(-598,80)
    bump=nodes.new('ShaderNodeBump');bump.inputs['Distance'].default_value=.007;bump.inputs['Strength'].default_value=.28;bump.location=(-298,-30)
    link(coords.outputs['Object'],scale.inputs[0]);link(scale.outputs[0],tex.inputs['Vector'])
    link(tex.outputs['Fac'],bump.inputs['Height']);link(bump.outputs['Normal'],shader.inputs['Normal'])
    ramp=nodes.new('ShaderNodeValToRGB');ramp.location=(-340,270)
    lo,hi=ramp.color_ramp.elements;lo.position=.259;lo.color=(.075,.019,.006,1)
    hi.position=.69;hi.color=(.315,.13,.057,1)
    link(tex.outputs['Fac'],ramp.inputs['Fac']);link(ramp.outputs[0],shader.inputs['Base Color'])
    def mount(data,pos):
        ob=bpy.data.objects.new(data.name,data);scene.collection.objects.link(ob)
        ob.location=pos
        ob.rotation_euler=(V((0,0,.253))-ob.location).to_track_quat('-Z','Y').to_euler()
        return ob
    scene.camera=mount(bpy.data.cameras.new('Neighbouring laterals'),(1.54,-5.8,1.37))
    scene.camera.data.type='ORTHO';scene.camera.data.ortho_scale=1.61
    scene.world=bpy.data.worlds.new('Linen');scene.world.color=(.53,.55,.51)
    for pt,power,col in [((-1.11,-1.07,1.82),92,(1,.91,.78)),((1.19,.61,1.33),82,(.82,.92,1))]:
        lamp=bpy.data.lights.new('Softbox','AREA');lamp.energy=power;lamp.size=1.43;lamp.color=col
        mount(lamp,pt)
    scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=True
    scene.render.resolution_x=1096;scene.render.resolution_y=920
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.region_3d.view_perspective='CAMERA';view.region_3d.view_camera_zoom=8
            view.shading.color_type='MATERIAL';view.overlay.show_overlays=False
    return scene

def sample(scene,target=OUTPUT):
    ob=scene.objects[NAME]; verts=ob.data.vertices
    pts=lambda k:[verts[i].co.copy() for i in ob[k]]
    avg=lambda q:sum(q,V())/len(q)
    wall=pts('wall'); c=avg(wall)
    result={}
    for n in [0,1]:
        pairs=[]
        for p,q in zip(wall,pts('lip'+str(n))):
            u=(p-c).yz;v=(q-c-Z*(.037*n)).yz
            scale=u.dot(v)/u.length_squared
            lift=(q.x-c.x-(p.x-c.x)*scale)/.072
            assert .23<scale<1 and 0<lift<2
            pairs.append([round(scale,4),round(lift,4)])
        result['lip'+str(n)]=pairs
    a,b=pts('apex0'),pts('apex1')
    radius=lambda q:sum((v-avg(q)).length for v in q)/6
    result['tip']=[round(radius(b)/radius(a),5),round((verts[ob['pole']].co-avg(b)).length/radius(b),5)]
    Path(target).write_text(json.dumps(result,separators=(',',':'))+'\n')
    print(NAME,len(verts),'vertices',len(ob.data.polygons),'faces')
if __name__=='__main__':sample(build())
