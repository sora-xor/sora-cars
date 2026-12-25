"""Ribbed chōchin. The body is centred on the origin, suspension at 405 mm."""
from pathlib import Path
from math import sin,cos,pi,tau
import runpy,bpy

HERE=Path(__file__).resolve().parent
Workshop=runpy.run_path(str(HERE.parent/'roads/coachworks.py'))['Workshop']
half_wrap=runpy.run_path(str(HERE/'washi.py'))['half_wrap']
h=Workshop('赤提灯')
p,r=h.paint,h.rod
black=p('Black urushi','261c19',.285,.37,.055)
brass=p('Rivets','b7813c',.23,.68,.18)
red=p('Cinnabar','a52c17',.4,.29,.14)
wire=p('Oxide wire','3b302b',.42,.57)
light=p('Light below the ferrule','ffba69',.32,.09,1.12)
lace=p('Cane lacing','83391d',.63,.02,.21)
image=runpy.run_path(str(HERE/'letterpress.py'))['atlas'](36)
# Each pair of rings defines one stave of split bamboo and the skin
# pulled in between staves. The ends tuck under lacquered wood bands.
n=20
M=24
def profile(z):
    return .196-.016*(z/.28)**2-.069*(z/.28)**8
for side in (1,-1):
    shade=p('Stencilled washi','fff4df',.75,.008,1.22)
    shade['washi']=side
    tree=shade.node_tree
    tex=tree.nodes.new('ShaderNodeTexImage')
    tex.image=image
    tex.location=(-720,420)
    bsdf=tree.nodes['Principled BSDF']
    # Keep the transmitted band shadows locked to the real hoops, even
    # when the street places a smaller lantern or swaps the stencil.
    def node(kind,x,y):
        nd=tree.nodes.new('ShaderNode'+kind)
        nd.location=(x,y)
        return nd
    def math_node(op,x,y,*values):
        nd=node('Math',x,y)
        nd.operation=op
        for socket,value in zip(nd.inputs,values):
            if isinstance(value,(int,float)): socket.default_value=value
            else: tree.links.new(value,socket)
        return nd.outputs[0]
    xyz=node('SeparateXYZ',-1840,70)
    tree.links.new(node('TexCoord',-2050,70).outputs['Object'],xyz.inputs[0])
    height=xyz.outputs['Z']
    phase=math_node('MULTIPLY',-1630,80,height,M*tau/.56)
    wave=math_node('COSINE',-1440,80,phase)
    cane=math_node('MULTIPLY_ADD',-1250,80,wave,.5,.5)
    edge=math_node('POWER',-1060,80,cane,4)
    ribs=math_node('MULTIPLY_ADD',-870,80,edge,-.42,1)
    ends=math_node('ABSOLUTE',-1060,-180,height)
    fade=math_node('MULTIPLY_ADD',-870,-180,ends,-1.55,1.12)
    shade_factor=math_node('MULTIPLY',-680,80,ribs,fade)
    tint=node('VectorMath',-390,290)
    tint.operation='SCALE'
    tree.links.new(tex.outputs['Color'],tint.inputs[0])
    tree.links.new(shade_factor,tint.inputs['Scale'])
    for port in ['Base Color','Emission Color']:
        tree.links.new(tint.outputs['Vector'],bsdf.inputs[port])
    previous=None
    for j in range(2*M+1):
        z=(j/M-1)*.28
        radius=profile(z)-.0027*(j%2)
        cycle=h.ring([(side*radius*cos(a),side*radius*sin(a),z) for a in [pi*i/(n//2) for i in range(n//2+1)]])
        if previous:
            for i in range(n//2):
                h.face(shade,[previous[i],previous[i+1],cycle[i+1],cycle[i]])
        previous=cycle
h.finish('01 • Split bamboo and washi')
mesh=bpy.context.collection.objects[-1].data
coords=mesh.uv_layers.new(name='Stencil')
for face in mesh.polygons:
    side=mesh.materials[face.material_index]['washi']
    face.use_smooth=True
    for i in face.loop_indices:
        u,v=half_wrap(mesh.vertices[mesh.loops[i].vertex_index].co,side)
        coords.data[i].uv=((16.5+479*u)/2048,1-(16.5+479*(1-v))/2048)
for s in (-1,1):
    # The coil is tied off at the two mould seams.
    h.tube(lace,[(s*(profile(z)+.0004),0,z) for z in ((j*2/M-1)*.28 for j in range(M+1))],.0022,4)
    def band(m,z1,z2,radius):
        r(m,(0,0,s*z1),(0,0,s*z2),radius,n)
    band(black,.273,.322,.127)
    band(red,.285,.289,.128)
    band(brass,.31,.313,.1278)
    band(black,.32,.326,.116)
    for i in range(6):
        a=tau*i/6
        r(brass,(.124*cos(a),.124*sin(a),s*.299),(.13*cos(a),.13*sin(a),s*.299),.0046,6)
r(light,(0,0,-.329),(0,0,-.325),.085,n)
r(black,(0,0,.318),(0,0,.35),.032,10)
h.finish('02 • Lacquer bands, lacing and studs')
for s in [-1,1]:
    r(brass,(.121*s,0,.303),(.14*s,0,.303),.012,8)
# Folded bail and cable loop over a pressed ferrule.
h.tube(wire,[(.136*cos(a),0,.302+.086*sin(a)) for a in [pi*i/12 for i in range(13)]],.0045,6)
h.tube(brass,[(0,.014*cos(a),.39+.014*sin(a)) for a in [tau*i/10 for i in range(10)]],.0034,5,True)
r(black,(0,0,.347),(0,0,.405),.0065,6)
h.finish('03 • Bail, eyelet and flex')
