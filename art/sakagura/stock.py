"""Retail stock for the neighbourhood sake merchant. Blender metres, +Y to street."""
from math import cos, sin, pi, tau
from random import Random

import bpy
from mathutils import Vector


class Stock:
    def __init__(self, study, atlas):
        self.study = study
        self.atlas = atlas
        self.plates = {}
        self.rng = Random(610214)

    def prepare(self, h):
        self.h = h
        self.image = bpy.data.images.load(str(self.atlas), check_existing=True)
        self.curved = set()

        def paint(title, rgb, rough, metal=0, emit=.12, kind=0, smooth=False):
            m = h.paint(title, rgb, rough, metal, emit)
            m['kind'] = kind
            if smooth:
                self.curved.add(m.name)
            return m

        for m in [h.wood,h.brown,*h.meranti]:
            m['kind'] = 1
        self.glass = [paint('Blown glass '+str(i),rgb,.125,.035,.08,-1,True)
                      for i,rgb in enumerate(('124332','562614','233319','291816','323432'))]
        self.cap = [paint('Rolled foil '+str(i),rgb,.29,.66,.19,-2,True)
                    for i,rgb in enumerate(('d5b275','912d20','b6bcb4','d3aa54'))]
        self.carton = [paint('Dyed carton '+str(i),rgb,.66,.02,.14,4)
                       for i,rgb in enumerate(('374c3f','26324a','afad95','6f2a1e',
                                               'ba7c3d','ab8b68','29423c','4d6071'))]
        self.cord = paint('Bleached rice cord','d6b37d',.83,0,.13,-4,True)
        self.reed = paint('Toasted rushes','b5824d',.79,0,.14,-3,True)
        self.rush = paint('Flax stitches','eac486',.85,0,.12,-4)
        self.band = paint('Neck seal','f6e7bd',.52,.09,.18,4,True)
        self.cotton = paint('Dyed indigo','192e48',.91,0,.12,4)
        self.paper = paint('Brewery lithographs','fffdf9',.63,0,.22,5,True)
        self.dye = paint('Rice paste resist','fdf9f5',.89,0,.13,5,True)
        if self.study:
            for m in self.glass:
                inputs = m.node_tree.nodes['Principled BSDF'].inputs
                inputs['Transmission Weight'].default_value = .43
                inputs['Coat Weight'].default_value = .26
                inputs['IOR'].default_value = 1.51
            for m in self.paper, self.dye:
                n = m.node_tree
                bsdf = n.nodes['Principled BSDF']
                image = n.nodes.new('ShaderNodeTexImage')
                image.image = self.image
                image.location = (-610,280)
                n.links.new(image.outputs['Color'],bsdf.inputs['Base Color'])
                n.links.new(image.outputs['Color'],bsdf.inputs['Emission Color'])
            for m in bpy.data.materials:
                if m.name.endswith(' • Rice straw'):
                    m['kind'] = 1
            for m in (self.paper,self.dye,self.reed,self.cord,*self.carton,
                      *(m for m in bpy.data.materials if m.get('kind')==1)):
                self.tooth(m)

    def tooth(self, m):
        """Microrelief in metres. Long fibres run along the wood or straw."""
        n = m.node_tree
        bsdf = n.nodes['Principled BSDF']
        coord = n.nodes.new('ShaderNodeTexCoord')
        coord.location = (-1110,-120)
        scale = n.nodes.new('ShaderNodeVectorMath')
        scale.operation = 'MULTIPLY'
        scale.location = (-924,-120)
        grain = (186,56,6) if 'Vertical grain' in m.name else (7,58,175)
        scale.inputs[1].default_value = {1:grain,-3:(320,320,13),-4:(95,95,560)}.get(m['kind'],(500,570,570))
        noise = n.nodes.new('ShaderNodeTexNoise')
        noise.location = (-710,-120)
        noise.inputs['Scale'].default_value = 1
        bump = n.nodes.new('ShaderNodeBump')
        bump.location = (-441,-120)
        bump.inputs['Strength'].default_value = .42
        bump.inputs['Distance'].default_value = .0017 if m['kind'] in (-3,-4) else .00034
        n.links.new(coord.outputs['Object'],scale.inputs[0])
        n.links.new(scale.outputs[0],noise.inputs['Vector'])
        n.links.new(noise.outputs['Fac'],bump.inputs['Height'])
        n.links.new(bump.outputs[0],bsdf.inputs['Normal'])
        if m['kind'] in (1,-3,-4):
            ramp = n.nodes.new('ShaderNodeValToRGB')
            ramp.location = (-474,230)
            for elem, pos, gain in zip(ramp.color_ramp.elements,(.28,.72),(.29,1.39)):
                elem.position = pos
                elem.color = tuple(x*gain for x in m.diffuse_color[:3])+(1.,)
            n.links.new(noise.outputs['Fac'],ramp.inputs['Fac'])
            n.links.new(ramp.outputs[0],bsdf.inputs['Base Color'])

    def print(self, plate, point, nx=1, nz=1, fabric=False):
        """Projection shared by the packed Blender file and the meshopt bake.
        u grows to the viewer's right (-X), v upwards, across the actual folds."""
        m = self.dye if fabric else self.paper
        previous = None
        for j in range(nz+1):
            row = []
            for i in range(nx+1):
                u, v = i/nx, j/nz
                p = Vector(point(u,v))
                self.plates[p.to_tuple(5)] = ((plate%4*256+8.5+239*u)/1024,
                                              ((3-plate//4)*256+8.5+239*v)/1024)
                row.append(p)
            now = self.h.ring(row)
            if previous:
                for i in range(nx):
                    self.h.face(m,[previous[i],previous[i+1],now[i+1],now[i]])
            previous = now

    def card(self, plate, x, y, z, w, d, yaw=0, tilt=0):
        self.print(plate, lambda u,v: (x+w*(.5-u)*cos(yaw),y+w*(.5-u)*sin(yaw)+tilt*(.5-v),z+d*(v-.5)))

    def bottle(self, x, y, z, k, j, near=True):
        h, rng = self.h, self.rng
        beer = y > -1
        index = 5 if beer else j%8
        m = self.glass[1 if beer else (index*3)%5]
        cap = self.cap[0 if beer else index%4]
        n = (44 if near else 24) if self.study else (12 if near else 8)
        x += rng.uniform(-.008,.008)
        y += rng.uniform(-.014,.014)
        k *= 1 if beer else (.89,1,.96,.93,.995,.86,.988,.957)[index]
        angle = rng.uniform(-.42,.42)
        width = k*(1.04 if index%3==0 else 1)
        # Small heel, tangent shoulder, taper and an overhanging pressed cap.
        profile = [(m,.055,0),(m,.057,.219),(m,.047,.270),(m,.022,.298),
                   (m,.018,.376),(cap,.021,.378),(cap,.021,.405)]
        if self.study:
            profile = [(m,.043,.0004),(m,.051,0),(m,.055,.003),(m,.057,.009),
                       (m,.057,.018),(m,.056,.022),(m,.056,.205),(m,.057,.211),
                       (m,.057,.221),(m,.056,.236),(m,.053,.249),(m,.048,.261),
                       (m,.038,.276),(m,.028,.289),(m,.023,.300),(m,.020,.313),
                       (m,.018,.363),(m,.019,.369),(m,.021,.370),(m,.021,.374),
                       (m,.018,.375),(cap,.021,.377),(cap,.021,.380),(cap,.020,.381),
                       (cap,.020,.385),(cap,.021,.386),(cap,.021,.401),
                       (cap,.020,.404),(cap,.018,.405)]
        h.turned(x,y,z,[(a,b*width,c*k) for a,b,c in profile],n)
        # Share the body's meridians on the low-poly mesh so that the curved
        # paper cannot cut across the silhouette even in the narrowest view.
        steps = round(n*.40)
        start = round(angle*n/tau+steps*.5)
        def wrap(r, low, high, u, v):
            t = tau*(start-u*steps)/n
            return (x+r*width*sin(t), y+r*width*cos(t), z+k*(low+v*(high-low)))
        self.print(15 if beer else index,lambda u,v: wrap(.058,.062,.199,u,v),steps)
        if self.study or near:
            for a,b in ((.314,.343),(.345,.35)) if self.study else ((.315,.345),):
                h.turned(x,y,z,[(self.band if b<.35 else cap,r*width,d*k)
                                for r,d in ((.022,a),(.021,b))],n)
        if self.study:
            for i in range(36):
                t = tau*i/36
                u, v = x+.021*width*cos(t), y+.021*width*sin(t)
                h.rod(cap,(u,v,z+.388*k),(u,v,z+.400*k),.00042*k,4)

    def shelf(self, level, z):
        h, rng = self.h, self.rng
        # Stock bays end at the inside faces of the uprights. Allow finger
        # space for each carton, and leave a few gaps where stock has sold.
        for bay,(a,b) in enumerate(((-2.46,-.899),(-.813,.803),(.889,1.639),(1.725,2.473))):
            x = a+.011
            lot = (5*level+2*bay)%8
            j = 0
            while x+.14 < b:
                if j and rng.random()<.45:
                    lot = (lot+rng.randrange(1,7))%8
                w = (.172,.157,.186,.15,.19,.163,.182,.175)[lot]
                if x+w > b-.004:
                    break
                limit = .25 if level==4 else .365
                height = min(limit,(.33,.36,.314,.279,.322,.357,.292,.33)[lot])
                if (j+3*level+2*bay)%7==0 and bay and level>0:
                    self.bottle(x+w/2,-2.065,z,limit/.411,lot,False)
                elif not (j==2 and (level+bay)%4==3):
                    self.carton_box(lot,x+w/2,-2.084-rng.uniform(0,.085),z,w,height,rng.uniform(-.054,.054))
                x += w+rng.uniform(.016,.029)
                j += 1
        if level in (1,3,4):
            x = {1:.43,3:-.56,4:.288}[level]
            h.box(h.iron,x,-1.885,z-.023,.181,.012,.072)
            self.card(14,x,-1.873,z-.032,.166,.091,tilt=.012)

    def carton_box(self, i, x, y, z, w, d, yaw):
        h = self.h
        side = self.carton[i]
        depth = .208 if i%3 else .227
        def local(u,v):
            return x+u*cos(yaw)-v*sin(yaw),y+u*sin(yaw)+v*cos(yaw)
        def folded(m, width, t, lo, hi):
            section = [local(u,v) for u,v in h.rect(0,0,width,t,.003 if self.study else 0,2)]
            h.loft(m,[[(a,b,z+k) for a,b in section] for k in (lo,hi)])
        folded(side,w,depth,0,d)
        if self.study or i in (0,3,7):
            folded(side,w+.003,depth+.003,d-.021,d+.0008)
        # Distinct outer wraps on the boxes. The label lies on the turned
        # carton, with a little foil-stamped rule against the top or foot.
        u,v = local(0,depth*.5+.0012)
        self.card(i,u,v,z+d*.48,w*(.86 if i%2 else .78),d*(.64 if i%3 else .76),yaw)
        t = z+d*(.902 if i%2 else .07)
        a,b = local(-w*.47,depth*.5+.0014)
        c,e = local(w*.47,depth*.5+.0014)
        h.sheet(self.cap[0],[(a,b,t),(c,e,t),(c,e,t+.004),(a,b,t+.004)],(0,1,0))

    def case(self, x, y, z, m):
        h = self.h
        h.box(m,x,y+.201,z+.174,.30,.019,.127,.006)
        self.card(11,x,y+.212,z+.174,.285,.114)
        for side in (-1,1):
            for a in (.064,.308):
                h.box(m,x,y+side*.199,z+a,.682,.027,.011,.004)
            h.box(m,x+side*.33,y,z+.232,.016,.404,.024,.004)
            for t in (-1,1):
                h.box(m,x+side*.321,y+t*.188,z+.165,.048,.054,.288,.012)
                if self.study:
                    for k in range(4):
                        h.box(m,x+side*(.165+k*.039),y+t*.207,z+.155,.005,.009,.149,.001)

    def cask(self, x, y, z, j):
        h, reed, cord = self.h, self.reed, self.cord
        n = 76 if self.study else 24
        profile = [(.284,0),(.307,.039),(.338,.144),(.347,.25),
                   (.348,.394),(.335,.466),(.311,.556),(.286,.593)]
        h.turned(x,y,z,[(reed,r,t) for r,t in profile],n)
        for level,r in ((.072,.326),(.111,.338),(.485,.341),(.524,.331)):
            h.turned(x,y,z,[(m,r+dr,level+dt) for m,dr,dt in
                ((reed,-.005,-.017),(cord,.005,-.008),(cord,.005,.008),(reed,-.004,.017))],n)
            if self.study:
                for p in (-1,1):
                    points = [(x+(r+.005+.003*p*cos(106*t))*sin(t),
                               y+(r+.005+.003*p*cos(106*t))*cos(t),
                               z+level+.009*p*sin(106*t)) for t in [k*tau/740 for k in range(740)]]
                    h.tube(cord,points,.0055,5,True)
        for i in range(20):
            t = tau*(i+.5)/20
            if cos(t)>.68:
                continue
            h.tube(cord,[(x+q*sin(t),y+q*cos(t),z+v) for q,v in
                         ((.315,.01),(.35,.126),(.356,.452),(.301,.585))],.010,7 if self.study else 4)
        # Curved woven panel follows the bulge under tension between the hoops.
        def point(u,v):
            angle = 1.52*(.5-u)
            rad = .348+.009*sin(pi*v)+.002*cos(u*21)*sin(v*6)
            return x+sin(angle)*rad, y+cos(angle)*rad, z+.135+v*.325
        self.print(8+j,point,32 if self.study else 10,9 if self.study else 3,True)
        for u in (0,1):
            h.tube(cord,[point(u,t/4) for t in range(5)],.005,5)
            if self.study:
                for k in range(23):
                    h.rod(self.rush,point(u,.017+k*.042),point(.017+.966*u,.032+k*.042),.0018,5)
        if self.study:
            for i in range(260):
                t = tau*(i+.5)/260
                h.tube(self.rush if i%6==0 else reed,
                       [(x+r*sin(t),y+r*cos(t),z+v) for r,v in profile],.0022,4)

    def counter(self):
        h = self.h
        h.box(h.wood,.533,-1.56,.955,.16,.12,.028,.01)
        h.box(h.tag,.536,-1.56,.971,.142,.106,.009,.002)
        for j in range(4):
            h.box(h.iron,-.34,-1.50,1.02+.009*j,.277,.046,.004)
        # Offset keypad, paper roll and tear strip on the older till.
        h.rod(self.band,(-.456,-1.743,1.224),(-.356,-1.743,1.224),.038,16)
        h.box(h.black,-.406,-1.688,1.218,.138,.014,.014)
        h.sheet(self.band,[(-.445,-1.742,1.262),(-.367,-1.742,1.262),
                           (-.367,-1.681,1.224),(-.445,-1.681,1.224)],(0,0,1))

    def curtain(self, i, x, y, z):
        h = self.h
        for s in (-1,1):
            h.box(self.cotton,x+s*.189,y-.012,2.304,.057,.072,.119,.011)
        def point(u,v):
            t = u*4.6*pi+i*.88+v*.61
            return (x+.536*(.5-u)+.008*(1-v)*sin(3*t),
                    y+.015*sin(t)+.006*cos(2*t)+.012*(1-v)*sin(4*u+i*2),
                    z+(2.273-z)*v+.009*(1-v)*cos(t))
        n = 64 if self.study else 18
        self.print(13 if i==1 else 12,point,n,14 if self.study else 4,True)
        for u in (0,1):
            h.tube(self.cotton,[point(u,k/8) for k in range(9)],.004,5)
        h.tube(self.cotton,[point(k/n,0) for k in range(n+1)],.004,5)
