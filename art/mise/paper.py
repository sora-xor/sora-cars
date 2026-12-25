"""Print labels in the actual meshes. They carry the shop's baked light on the paper backing."""
from pathlib import Path
from math import atan2, sin, cos, radians
from mathutils import Vector
import bpy

SHEET = Path(__file__).resolve().parents[2]/'public/assets/models/mise/hinagata.webp'
MERCHANTS = ('books','tea','shashin','diner','yaoya','kissa')

def projection(p,m):
    i,x,y,z,w,h,r = m['imprint']
    u=(x-p[0])/w if not r else atan2(x-p[0],p[1]-y)*r/w
    v=(p[2]-z)/h
    row,col=divmod(int(i),8)
    return ((col*256+128+235*u)/2048, ((9-row)*256+128+235*v)/2560)


def imprint(w,cell,x,y,z,width,height,radius=0, *, segments=6):
    """Flat stock faces the pavement. Cylindrical stock wraps the front of a jar or tin."""
    m=w.paint('印刷 %02d'%cell,'fffcf7',.47,.01,.51)
    m['imprint']=[float(cell),float(x),float(y),float(z),float(width),float(height),float(radius)]
    n=segments if radius else 1
    def point(i,v):
        q=(.5-i/n)*width
        if radius:
            return x+radius*sin(q/radius),y+radius*cos(q/radius),z+v*.5*height
        return x+q,y,z+v*.5*height
    if n>6:
        bottom,top=[w.ring(point(i,v) for i in range(n+1)) for v in (-1,1)]
        for j in range(n):
            w.face(m,[bottom[j],bottom[j+1],top[j+1],top[j]])
        return
    for j in range(n):
        w.sheet(m,[point(j,-1),point(j+1,-1),point(j+1,1),point(j,1)],(0,1,0))


def dress(group,close=False):
    sheet=bpy.data.images.load(str(SHEET),check_existing=True)
    if not sheet.packed_file:
        sheet.pack()
    for ob in group.objects:
        data=ob.data
        prints=False
        for m in data.materials:
            if 'imprint' not in m:continue
            prints=True
            nt=m.node_tree
            tex=nt.nodes.new('ShaderNodeTexImage')
            tex.image=sheet
            tex.location=(-380,245)
            for key in ('Base Color','Emission Color'):
                nt.links.new(tex.outputs['Color'],nt.nodes['Principled BSDF'].inputs[key])
        if prints:
            uv=data.uv_layers.new().data
            for f in data.polygons:
                m=data.materials[f.material_index]
                if 'imprint' in m:
                    for i in f.loop_indices:
                        uv[i].uv=projection(data.vertices[data.loops[i].vertex_index].co,m)
        if close:
            # Smooth continuous turned profiles, with split normals at lips,
            # hardware edges and caps. Flat paper and joinery stay planar.
            data.shade_smooth()
            data.set_sharp_from_angle(angle=radians(49))
        else:
            for f in data.polygons:
                if data.materials[f.material_index].get('soft'): f.use_smooth=True
        data.update()


def soft(m):
    m['soft']=True
    return m


# (x, y, z, wattage, warm) just below the physical light source. The
# cooler shelf tubes are weighted separately from tungsten pendants.
LIGHTS={
    'books':[(x,-.36,1.946,.31,1) for x in (.054,1.003,-2.024)]
             +[(x,-1.33,2.28,.39,0) for x in (-1.548,.011,1.548)],
    'shashin':[(x,-.127,1.998,.47,0) for x in (2.02,.623)]+[(-2.06,-.349,2.01,.36,0)],
    'yaoya':[(x,y,2.22,.57,0) for x in (-1.42,1.42) for y in (-.34,-1.97)],
    'tea':[(x,-.55,1.246,.13,0) for x in (-1.82,-.67,.45)]
           +[(x,-.929,1.82,.27,1) for x in (-1.712,-.684,.459,1.869)],
    'diner':[(1.812,-.027,z-.096,.22,0) for z in (1.115,1.591,2.067)]
             +[(x,-1.176,1.97,.32,1) for x in (-1.29,-.08,1.127)],
    'kissa':[(x,-.93,1.79,.34,1) for x in (-1.341,.544,1.93)]
             +[(1.28,-1.98,1.76,.26,1)]
}

def surface(name,tree,positions,normals,materials):
    lamps=[(Vector((x,y,z)),power,warm) for x,y,z,power,warm in LIGHTS[name]]
    result=[]
    kinds={}
    for m in set(materials):
        label=m.name.lower()
        kinds[m]=1 if any(k in label for k in ('oak','cedar','wood','chestnut','cypress','sugi','burl','veneer','bamboo','grain')) else (
            2 if m.metallic>.5 else 3 if any(k in label for k in ('plaster','stone','brick')) else 4 if m.get('dye') else 0)
    for p,n,m in zip(positions,normals,materials):
        if 'imprint' in m:
            result.extend((*projection(p,m),5.))
            continue
        light=[0.,0.]
        if m.get('emit',0)<.8:
            start=p+n*.002
            for pt,power,warm in lamps:
                direction=pt-start
                facing=n.dot(direction)
                if facing<=0:continue
                length=direction.length
                flux=power*facing/(length*(length*length+.16))
                if flux>.005 and tree.ray_cast(start,direction,max(.001,length-.01))[0] is None:
                    light[0 if warm else 1]+=flux
        result.extend([round(128*min(1.25,c))/128 for c in light])
        result.append(kinds[m])
    return result
