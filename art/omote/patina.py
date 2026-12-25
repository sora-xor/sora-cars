"""Physical surface treatments for the Cycles set. Distances are in metres."""
from math import cos, pi, sin
from random import Random
import bpy


def finish(scene):
    # This is the view for the artist. The realtime material has its own
    # footprint-filtered grain and takes metal and roughness from the GLB.
    materials = {m for ob in scene.objects if ob.type=='MESH' for m in ob.data.materials if m}
    for m in materials:
        if not m.use_nodes or m.get('textured') or m.get('emit',0)>=.8:
            continue
        name = m.name.lower()
        tree = m.node_tree
        new, link = tree.nodes.new, tree.links.new
        bsdf = tree.nodes.get('Principled BSDF')
        if not bsdf or bsdf.inputs['Normal'].is_linked:
            continue
        def matches(*names):
            return any(k in name for k in names)
        brushed=m.metallic>.36
        ceramic=matches('porcelain','glaze','tea bowl','china','celadon','lacquer','glass','vitreous')
        if 'press' in m:
            stretch, relief, rough = (540,540,540),.000048,.075
        elif matches('polished display glass'):
            stretch, relief, rough = (66,44,4),.000072,.027
        elif brushed:
            stretch, relief, rough = (9,11,505),.000039,.19
        elif ceramic:
            stretch, relief, rough = (88,88,58),.000061,.079
        elif matches('wood','pine','oak','cedar','chestnut','walnut','veneer','timber','teak','elm','mahogany','sapele','cypress','rosewood','beech','lauan'):
            stretch, relief, rough = (169,143,4),.00044,.126
        elif matches('tile','mortar','terra','concrete','stone','aggregate','granite','plaster','marble','stucco','slate'):
            stretch, relief, rough = (54,54,54),.0017,.135
        elif matches('crepe','silk','cloth','linen','paper','brocade','cotton','woven','fabric','velvet','wool'):
            stretch, relief, rough = (643,644,610),.000109,.082
        else:
            continue
        tex = new('ShaderNodeTexCoord')
        tex.location=(-1340,210)
        scale = new('ShaderNodeVectorMath')
        scale.operation='MULTIPLY'
        scale.location=(-1130,210)
        link(tex.outputs['Object'],scale.inputs[0])
        scale.inputs[1].default_value=stretch
        grain=new('ShaderNodeTexNoise')
        grain.location=(-904,219)
        grain.inputs['Scale'].default_value=1
        grain.inputs['Roughness'].default_value=.63
        grain.inputs['Detail'].default_value=3.2
        grain.inputs['Distortion'].default_value=.193
        link(scale.outputs[0],grain.inputs['Vector'])
        bump=new('ShaderNodeBump')
        bump.location=(-371,-206)
        bump.inputs['Strength'].default_value=.38
        bump.inputs['Distance'].default_value=relief
        link(grain.outputs[0],bump.inputs['Height'])
        link(bump.outputs[0],bsdf.inputs['Normal'])
        coat=new('ShaderNodeMapRange')
        coat.location=(-602,5)
        for i,f in enumerate((.285,.725,max(.024,m.roughness-rough),min(.98,m.roughness+rough)),1):
            coat.inputs[i].default_value=f
        link(grain.outputs[0],coat.inputs[0])
        link(coat.outputs[0],bsdf.inputs['Roughness'])
        if not bsdf.inputs['Base Color'].is_linked:
            v=.087 if ceramic else .166 if brushed else .38
            base=m.diffuse_color[:3]
            colour=new('ShaderNodeMixRGB')
            colour.location=(-410,392)
            colour.inputs[1].default_value=tuple(x*(1.-v) for x in base)+(1.,)
            colour.inputs[2].default_value=tuple(x*(1.+v) for x in base)+(1.,)
            link(grain.outputs[0],colour.inputs[0])
            link(colour.outputs[0],bsdf.inputs['Base Color'])
        m['textured']=True


def leaves(h):
    # Small fans washed into the kerb or blown up against the wall. A central
    # pleat, side lobes and bent stem lift the autumn litter off the wet ground.
    rng=Random(81126)
    colours=[h.paint('Ginkgo '+str(i),c,.293,.018) for i,c in enumerate(
        ['995125','b07a27','c69230','a06231','6f482a','68412e','e2b943'])]
    for i in range(168):
        x=rng.uniform(-19.2,15.47)
        gully=i<124
        y=1.883+abs(rng.gauss(0,.147)) if gully else rng.uniform(.067,.96)
        if gully and any(abs(t-x)<.428 for t in (-13.88,-7.3,-.84,5.84,12.05)):continue
        z=-.121 if gully else .002
        a=rng.random()*pi*2
        length=rng.uniform(.037,.086)
        def at(u,v,w):
            return x+length*(u*cos(a)-v*sin(a)),y+length*(u*sin(a)+v*cos(a)),z+w*length
        m=rng.choice(colours)
        h.rod(colours[4],at(-.35,0,.04),at(.22,0,.015),.00069,4)
        for d in (-1,1):
            for j in range(4):
                def point(k):
                    theta=.296*k
                    radius=(.839 if k==0 else 1)*rng.uniform(.91,1.04)
                    return at(radius*cos(theta),d*radius*sin(theta)*.82,.057+.039*k)
                h.sheet(m,[at(0,0,0),point(j),point(j+1)],(0,0,1))
    h.finish('12 • Fallen ginkgo leaves')
