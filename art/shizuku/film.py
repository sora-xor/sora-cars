"""Cycles close inspection material on the two high-density eye shells."""
from math import exp
from mathutils import Vector
import bpy


def smooth(x):
    t = min(1,max(0,x))
    return t*t*(3-2*t)


def shade(shell, skin, sitter):
    mesh = shell.data
    # Sample the same source as the skin around the very edge of the
    # socket. Transfer no photographed highlights to the open iris.
    cx,cy,span,nx,ny = [(405,1413,334,413,1664),(1179,383,302,1184,598)][sitter]
    coords = []
    paint = mesh.color_attributes.new(name='White and corners',type='FLOAT_COLOR',domain='POINT')
    for v in mesh.vertices:
        x,depth,height = 1000*v.co
        h = -height
        dx = abs(x)-32
        e = dx/16.5
        r = max(0,1-e*e)
        upper = h+1.2*e+5.22*r**.73*(1-.11*e)
        lower = -h-1.2*e+4.08*r**.8*(1+.1*e)
        a = min(upper,lower)
        edge = smooth((14.51-abs(dx))/3.61)*smooth((a+.12)/.56)
        gutter = (1-.54*exp(-max(0,upper)/1.54))*(1-.28*exp(-max(0,lower)/.61))
        corner = smooth((abs(dx)-5.5)/8.61)
        white = Vector((.235,.203,.177)).lerp(Vector((.072,.036,.025)),corner)
        pink = smooth((-dx-9.8)/3.1)
        white = white.lerp(Vector((.215,.068,.045)),pink)
        white *= gutter
        white += Vector((.048,.019,.012))*exp(-((lower-.22)/.23)**2)
        paint.data[v.index].color = (*white,edge)
        k = max(0,h/41)
        u = cx+(nx-cx)*k+x*span/64
        y = cy+(ny-cy)*k+min(0,h)*span/64
        coords.append((u/1536,1-y/2048))
    uv = mesh.uv_layers.new(name='Orbital edge')
    for loop in mesh.loops:
        uv.data[loop.index].uv = coords[loop.vertex_index]
    mesh.uv_layers.active_index = 0
    existing = mesh.materials[0].node_tree
    atlas = next(n.image for n in existing.nodes if n.type=='TEX_IMAGE')
    tone = next(n.image for n in skin.node_tree.nodes if n.type=='TEX_IMAGE' and n.image.name.startswith('skin'))
    mat = bpy.data.materials.new('Shizuku • limbus %s'%sitter)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    bsdf.location = (880,220)
    nt.nodes.get('Material Output').location = (1220,220)
    bsdf.inputs['Roughness'].default_value = .144
    bsdf.inputs['IOR'].default_value = 1.337
    bsdf.inputs['Specular IOR Level'].default_value = .34
    bsdf.inputs['Subsurface Weight'].default_value = .045
    bsdf.inputs['Subsurface Scale'].default_value = .00018
    def node(shader,name,x,y):
        n = nt.nodes.new('ShaderNode'+shader)
        n.location = x,y
        n.label = name
        return n
    def value(source,pin):
        if isinstance(source,bpy.types.NodeSocket):
            nt.links.new(source,pin)
        else:
            pin.default_value = source
    def mix(op,label,f,a,b,x,y):
        m = node('MixRGB',label,x,y)
        m.blend_type = op
        for i,g in enumerate((f,a,b)):
            value(g,m.inputs[i])
        return m.outputs[0]
    def ramp(label,socket,lo,hi,s,e,x,y):
        m = node('MapRange',label,x,y)
        m.interpolation_type = 'SMOOTHSTEP'
        for i,g in enumerate((socket,lo,hi,s,e)):
            value(g,m.inputs[i])
        return m.outputs[0]
    def tex(name,image,pos,x,y):
        t = node('TexImage',name,x,y)
        t.image = image
        t.interpolation = 'Cubic'
        t.extension = 'EXTEND'
        value(pos,t.inputs[0])
        return t.outputs[0]
    def mapping(name,x,y):
        m = node('UVMap',name,x,y)
        m.uv_map = name
        return m.outputs[0]
    at = mapping('Iris',-1720,610)
    measured = node('VectorMath','Distance from pupil',-1520,1170)
    measured.operation = 'DISTANCE'
    value(at,measured.inputs[0])
    measured.inputs[1].default_value = (.5,.5,0.)
    r = measured.outputs['Value']
    pupil = ramp('Pupil',r,.152,.164,0.,1.,-1020,1360)
    limbus = ramp('Outer ring',r,.342,.422,1.,.184,-1000,1070)
    outer = ramp('Corneal boundary',r,.409,.448,1.,0.,-830,1650)
    fibres = tex('Radial bundles',atlas,at,-1490,746)
    parts = node('SeparateColor','Stroma and pigment',-1160,743)
    value(fibres,parts.inputs[0])
    detail = mix('MIX','Amber flecks',.375,parts.outputs[0],parts.outputs[1],-938,695)
    # Neutral value at .48. Hold detail around the frill, suppress the
    # brighter flecks where the dark limbal ring occludes the fibres.
    ink = mix('MULTIPLY','Umber',1.,(.073,.032,.016,1.),detail,-655,746)
    brown = mix('MULTIPLY','Light through iris',1.,ink,limbus,-449,965)
    iris = mix('MIX','Pupillary frill',pupil,(.002,.0012,.0011,1.),brown,-211,1000)
    white = node('VertexColor','Canthi',-250,440)
    white.layer_name = 'White and corners'
    cap = node('VectorMath','Scleral projection',-1490,225)
    cap.operation = 'MULTIPLY_ADD'
    value(at,cap.inputs[0])
    cap.inputs[1].default_value = (.4375,.875,1.)
    cap.inputs[2].default_value = (.28125,.08125,0.)
    veins = tex('Capillaries',atlas,cap.outputs[0],-1165,245)
    branches = node('SeparateColor','Conjunctival branches',-830,154)
    value(veins,branches.inputs[0])
    red = mix('MULTIPLY','Fine vessels',branches.outputs[2],white.outputs[0],(.76,.31,.26,1.),-12,420)
    globe = mix('MIX','Iris and sclera',outer,red,iris,219,846)
    at = mapping('Orbital edge',-692,-306)
    original = tex('Adjacent lid colour',tone,at,-486,-275)
    result = mix('MIX','Lid contact',white.outputs[1],original,globe,575,364)
    value(result,bsdf.inputs['Base Color'])
    # Turn the meniscus into a nearly transparent film at the outer
    # boundary. At the corners the shell meets the actual lid at a
    # grazing angle and a fully opaque edge can cast a hard line.
    terminal = nt.nodes.get('Material Output')
    terminal.location = (1620,220)
    through = node('BsdfTransparent','Rim',892,525)
    coat = node('MixShader','Fade into the tear line',1402,304)
    weight = ramp('Coverage',white.outputs[1],.0,.90,.0,1.,604,-147)
    value(weight,coat.inputs[0])
    value(through.outputs[0],coat.inputs[1])
    value(bsdf.outputs[0],coat.inputs[2])
    value(coat.outputs[0],terminal.inputs['Surface'])
    mesh.materials[0] = mat
