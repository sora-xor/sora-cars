"""Komichi's native Blender display window. No geometry here is exported.

The brass-mounted display sits in front of the source collections. Mesh
datablocks are linked, letting one edit either a garment or its fitting.
Scene coordinates below are local to the shop window, in metres. Tailoring
and wooden forms share the walker's millimetre pattern coordinates.
"""
from math import cos, sin, tau, exp
from pathlib import Path
from random import Random
import runpy

import bpy
from mathutils import Matrix, Vector

TOOLS = runpy.run_path(str(Path(__file__).with_name('tailor.py')))
Cut, P, rgb = (TOOLS[k] for k in ('Cut','point','rgb'))
ORIGIN = Vector((0, -5.0, 0))
DECK = .098


def texture(mat, low, high, scale, grain=(1,1,1), bump=.001, strength=.3):
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    principled = nodes.get('Principled BSDF')
    def node(typ,x,y):
        n = nodes.new(typ)
        n.location = (x,y)
        return n
    coord = node('ShaderNodeTexCoord',-1340,220)
    mapping = node('ShaderNodeVectorMath',-1120,220)
    mapping.operation = 'MULTIPLY'
    mapping.inputs[1].default_value = grain
    noise = node('ShaderNodeTexNoise',-900,220)
    noise.inputs['Scale'].default_value = scale
    noise.inputs['Detail'].default_value = 3.6
    noise.inputs['Roughness'].default_value = .65
    ramp = node('ShaderNodeValToRGB',-650,250)
    for el,col,x in zip(ramp.color_ramp.elements,(low,high),(.22,.78)):
        el.position = x
        el.color = rgb(col)
    normal = node('ShaderNodeBump',-540,-50)
    normal.inputs['Distance'].default_value = bump
    normal.inputs['Strength'].default_value = strength
    links.new(coord.outputs['Object'],mapping.inputs[0])
    links.new(mapping.outputs[0],noise.inputs[0])
    links.new(noise.outputs['Fac'],ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'],principled.inputs['Base Color'])
    links.new(noise.outputs['Fac'],normal.inputs['Height'])
    links.new(normal.outputs[0],principled.inputs['Normal'])


def paint(label, code, rough=.5, metal=0, light=0):
    mat = bpy.data.materials.new(label)
    mat.diffuse_color = rgb(code)
    mat.roughness, mat.metallic = rough, metal
    shader = mat.node_tree.nodes.get('Principled BSDF')
    for key,v in [('Base Color',rgb(code)),('Roughness',rough),('Metallic',metal)]:
        shader.inputs[key].default_value = v
    if light:
        shader.inputs['Emission Color'].default_value = rgb(code)
        shader.inputs['Emission Strength'].default_value = light
    return mat


def dummy(group, style, yaw):
    """Jointed beech shop form with carved face, turned wrists and thumbs."""
    c = Cut(group,style,'木型 • Form')
    wood = c.cloth('Beech',0xCE9B68,.39)
    texture(wood,0xA9774C,0xEDC492,25,(3.4,3.4,.36),.00024)
    end = c.cloth('End grain',0x8B5735,.51)
    brass = c.cloth('Joint pins',0x926732,.28)
    brass.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=.8
    seam = c.cloth('Joint reveal',0x39261C,.65)
    def lathe(mat, rings, n=24, offset=0):
        c.sweep(mat,[[P(offset+x+w*sin(a*tau/n),h,z+d*cos(a*tau/n))
                      for a in range(n)] for h,x,z,w,d in rings])
    def pivot(x,h,z,ray,rad):
        c.button(brass,P(x,h,z),rad,P(ray,0,0))
    lathe(wood,[(1382,0,5,61,66),(1428,0,9,58,59),
                (1468,0,12,52,55),(1516,0,19,56,58)])
    lathe(seam,[(1442,0,10,56,57),(1446,0,10,56,57)])
    lathe(brass,[(1446,0,10,56,58),(1450,0,10,56,58)])

    # A polished continuous face. The planes turn at the cheeks, brow,
    # bridge and chin without making a painted imitation of a person.
    skull = []
    for h,w,d,f,nose in [
            (1465,21,25,69,0),(1470,34,43,56,0),(1481,46,66,39,0),
            (1496,58,79,28,1),(1506,63,85,22,4),(1514,66,88,20,5),
            (1525,72,94,13,4),(1531,74,97,10,12),(1537,76,98,9,21),
            (1544,79,100,7,19),(1554,83,102,4,14),(1567,87,103,2,8),
            (1578,89,104,4,4),(1589,90,105,4,2),(1602,90,106,2,0),
            (1620,90,103,-1,0),(1637,85,98,-3,0),(1653,77,90,-4,0),
            (1668,65,78,-6,0),(1682,48,58,-7,0),(1691,27,35,-9,0),
            (1694,8,12,-9,0)]:
        row = []
        for i in range(64):
            a = tau*i/64
            x, z = w*sin(a),f+d*cos(a)
            if cos(a)>0:
                z += nose*exp(-(x/15)**2)
                z -= 9*exp(-((abs(x)-32)/23)**2-((h-1569)/13)**2)
                z += 5*exp(-((abs(x)-45)/18)**2-((h-1547)/23)**2)
            row.append(P(x*cos(yaw)+z*sin(yaw),h,17-x*sin(yaw)+z*cos(yaw)))
        skull.append(row)
    c.sweep(wood,skull)
    for side in (-1,1):
        lathe(wood,[(h,side*82*cos(yaw),18-side*82*sin(yaw),w,d)
            for h,w,d in [(1525,4,6),(1533,9,12),(1558,12,18),(1574,7,12),(1578,3,7)]],18)
        # Curled fingers on the handle side, relaxed fingers opposite.
        grip = side<0 and style!='trench'
        base = side*(172 if style=='office' else 194)
        lathe(wood,[(778,0,102,18,36),(789,0,100,23,41),(812,0,92,25,35),
                    (834,0,77,24,28),(861,0,69,23,28)],20,base)
        lathe(seam,[(819,0,87,25,33),(822,0,86,25,33)],20,base)
        pivot(base+23*side,822,88,side,6)
        for finger in range(4):
            f=77+17.9*finger
            low=(720,710,713,723)[finger] + (34 if grip else 0)
            turn=24 if grip else 10
            lathe(wood,[(low,-turn*side,f+12,4,4),(low+5,-side*(turn-3),f+11,7,7),
                        (low+15,-.24*side*turn,f+6,8,8.3),(775,side*4,f+1,9.3,9.5),
                        (788,side*3,f,9,10),(795,0,f,7,8)],12,base)
        lathe(wood,[(758,-31*side,147,4,6),(764,-30*side,146,9,9),
                    (787,-25*side,137,12,14),(806,-18*side,118,14,12),
                    (818,-12*side,110,8,10)],14,base)
        if style=='office':
            lathe(wood,[(47,0,4,32,38),(88,0,5,29,34),(126,0,0,28,34),
                        (159,0,-3,30,37),(211,0,-6,35,44),(279,0,-7,43,54),
                        (314,0,-3,46,56),(355,0,4,45,53),(391,0,9,43,52),
                        (455,0,5,49,54)],28,side*77)
    return c.finish()


class Window:
    def __init__(self,group,models):
        self.group,self.models = group,models
        self.random = Random(1986)
        self.brass=paint('真鍮 • Satin brass',0xDBAB65,.28,.81)
        self.ash=paint('砂岩 • Stone',0xB6AAA0,.60)
        texture(self.ash,0x796E64,0xCFC4B9,67,(1,1,1),.0013)
        self.soil=paint('土 • Earth',0x211E13,.88)
        texture(self.soil,0x151412,0x4B3523,26,(1,1,1),.006)
        self.basalt=paint('玄武岩 • Basalt',0x242529,.25)
        texture(self.basalt,0x181B1C,0x393E3D,17,(1,1,1),.00065)
        self.ribs=paint('焼杉 • Cedar',0x37332D,.4)
        texture(self.ribs,0x221916,0x664534,8,(7,7,.32),.001)
        self.dark=paint('藍 • Lacquer',0x132526,.39,.22)
        self.glow=paint('和紙 • Washi',0xFFE3AD,.86,0,.46)
        texture(self.glow,0xD6B885,0xFCE9C7,61,(1,1,2.6),.0003)

    def mesh(self,name,points,faces,mat,bevel=0):
        data=bpy.data.meshes.new(name)
        data.from_pydata(points,[],faces)
        data.materials.append(mat)
        obj=bpy.data.objects.new(name,data)
        self.group.objects.link(obj)
        obj.location=ORIGIN
        if bevel:
            edge=obj.modifiers.new('Soft arris','BEVEL')
            edge.width=bevel
            edge.segments=3
            edge.harden_normals=True
        return obj

    def boxes(self,name,boxes,mat,bevel=0):
        verts,faces=[],[]
        for x,y,z,w,d,h in boxes:
            n=len(verts)
            verts.extend((x+i*w/2,y+j*d/2,z+k*h/2) for k in (-1,1)
                         for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)])
            faces.extend([n+i for i in ring] for ring in [(3,2,1,0),(4,5,6,7),
                         (0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
        return self.mesh(name,verts,faces,mat,bevel)

    def turn(self,name,x,y,z,radii,mat):
        verts,faces=[],[]
        n=128
        for i,(r,d) in enumerate(radii):
            for j in range(n):
                a=tau*j/n
                verts.append((x+r*cos(a),y+d,z+r*sin(a)))
                if i:
                    lo=(i-1)*n
                    a,b=lo+j,lo+(j+1)%n
                    faces.append((a,b,b+n,a+n))
        return self.mesh(name,verts,faces,mat)

    def link(self,key,transform):
        kind,label,offset=self.models[key]
        source=bpy.data.collections[label]
        for item in source.objects:
            ob=item.copy()
            ob.name='並木道 | '+item.name
            self.group.objects.link(ob)
            ob.matrix_world=transform @ Matrix.Translation(-Vector(offset)) @ item.matrix_world

    @staticmethod
    def place(x,y,z,a=0,size=1):
        return Matrix.Translation(ORIGIN+Vector((x,y,z))) @ Matrix.Rotation(a,4,'Z') @ Matrix.Scale(size,4)

    def forms(self):
        for key,x,y,a,scale,yaw in [
                ('salaryman',-.719,.01,.21,1.,-.39),
                ('office',-.013,-.172,-.12,.939,.32),
                ('trench',.682,.079,-.36,1.036,-.19)]:
            frame=self.place(x,y,DECK,a,scale)
            self.link(key,frame)
            self.link('pumps' if key=='office' else 'oxford',frame)
            if key!='trench':
                self.link('handbag' if key=='office' else 'kaban',frame)
            if key!='office':
                self.link('slacks',frame)
            dummy(self.group,key,yaw).matrix_world=frame

    def setting(self):
        self.boxes('目地 • Grout',[(0,0,-.046,9,14,.04)],self.dark)
        self.boxes('石畳 • Basalt pavers',[(.59*i,.59*j,-.015,.587,.587,.03)
                    for i in range(-6,7) for j in range(-5,4)],self.basalt,.0013)
        self.boxes('巾木 • Recess',[(0,0,.029,2.15,1.04,.056)],self.dark,.004)
        self.boxes('框 • Brass trim',[(0,0,.056,2.185,1.10,.014)],self.brass,.0025)
        self.boxes('舞台 • Honed stone',[(0,0,.08,2.19,1.11,.036)],self.ash,.005)
        self.boxes('間仕切 • Return wall',[(0,1.36,1.34,9,.11,4.)],self.dark)
        self.boxes('格子 • Slatted cedar',[(i*.053,1.277,1.48,.027,.066,3.06)
                   for i in range(-62,63)],self.ribs,.003)
        self.boxes('押縁 • Rails',[(0,1.235,z,7,.061,.019) for z in (.14,.31,2.32,2.49)],
                   self.brass,.002)
        # A silk paper light box held in a spun brass frame.
        cx,cy,cz=.165,1.144,1.23
        self.turn('月 • Paper',cx,cy,cz,[(1.248,0),(.0001,0)],self.glow)
        self.turn('覆輪 • Spun brass',cx,cy,cz,[(1.267,.12),(1.267,-.02),
                  (1.262,-.026),(1.238,-.026),(1.234,-.021),(1.234,.026)],self.brass)
        self.turn('縁 • Inlay',cx,cy,cz,[(1.197,-.005),(1.193,-.005)],self.brass)

    def garden(self):
        for s in (-1,1):
            x=s*1.55
            self.boxes('鉢 • Lacquer trough',[(x,.192,.067,.87,1.646,.133)],self.dark,.008)
            self.boxes('口縁 • Rim',[(x,.192,.132,.864,1.639,.007)],self.brass,.0016)
            self.boxes('土 • Planting',[(x,.192,.138,.828,1.604,.016)],self.soil,.002)
            self.link('tsutsuji',self.place(1.407*s,-.243,.145,.97*s,.79 if s>0 else 1.06))
            for i in range(3):
                self.link('michikusa',self.place((1.213+.229*i)*s,-.438-.023*i,
                          .146,i*1.41+.52*s,.74+.09*i))
            self.link('susuki',self.place(s*1.52,.25,.146,1.24*s,.94 if s>0 else .66))
            self.link('michikusa',self.place(s*1.24,.08,.146,s*2.13,.85))
        self.link('susuki',self.place(1.31,.51,.146,-.97,.715))
        self.link('tsutsuji',self.place(1.81,.08,.145,.26,1.34))
        # Show the binding and buttress roots on one actual trunk.
        turn=self.place(-1.43,.489,.149,-.87,.746)
        for key in ('nebari','shichu'):
            self.link(key,turn)
        c=Cut(self.group,'幹','Bark')
        bark=c.cloth('Elm',0x594B39,.86)
        texture(bark,0x2A241B,0x85735B,8,(8,9,.6),.004,.68)
        rings=[]
        for h,x,z,d in [(306,0,0,117),(398,0,0,128),(550,2,0,131),
                        (804,-2,1,126),(1090,0,1,126),(1360,14,7,120),
                        (1590,9,7,116),(1810,-14,17,116),(2010,-48,21,112),
                        (2210,-33,26,101),(2450,4,36,91),(3312,16,88,65)]:
            ring=[]
            for i in range(48):
                a=tau*i/48
                r=d+5*sin(5*a+h*.0024)+3*cos(11*a+h*.004)+4*sin(17*a)
                ring.append(P(x+r*sin(a),h,z+r*cos(a)))
            rings.append(ring)
        c.sweep(bark,rings)
        c.finish().matrix_world=turn

    def photograph(self):
        sc=bpy.context.scene
        world=bpy.data.worlds.new('青空 • North light')
        bg=world.node_tree.nodes.get('Background')
        bg.inputs[0].default_value=(.57,.73,.95,1)
        bg.inputs[1].default_value=.22
        sc.world=world
        def lamp(name,xyz,target,color,power,w,h):
            data=bpy.data.lights.new(name,'AREA')
            data.energy=power
            data.shape='RECTANGLE'
            data.size=w
            data.size_y=h
            data.color=color
            ob=bpy.data.objects.new(name,data)
            self.group.objects.link(ob)
            ob.location=ORIGIN+Vector(xyz)
            ob.rotation_euler=(Vector(target)-Vector(xyz)).to_track_quat('-Z','Y').to_euler()
        lamp('01 | Store window',(-1.65,-2.30,3.38),(-.12,0,1.06),(1,.87,.72),219,1.47,2.39)
        lamp('02 | North card',(2.17,-1.64,1.64),(.21,0,.94),(.66,.82,1),88,.94,1.9)
        lamp('03 | Honey edge',(.78,.87,2.59),(.12,0,1.04),(1,.69,.4),163,1.91,.41)
        lamp('04 | Silk',(-1.8,.28,2.48),(-.96,.1,1.16),(.86,.93,1),82,1.12,.6)
        lens=bpy.data.cameras.new('58 mm')
        camera=bpy.data.objects.new('並木道 • Window',lens)
        self.group.objects.link(camera)
        camera.location=ORIGIN+Vector((-.897,-5.38,1.21))
        focus=ORIGIN+Vector((-.025,0,.948))
        camera.rotation_euler=(focus-camera.location).to_track_quat('-Z','Y').to_euler()
        lens.lens=58
        lens.dof.use_dof=True
        lens.dof.focus_distance=(focus-camera.location).length
        lens.dof.aperture_fstop=5.6
        lens.passepartout_alpha=.95
        sc.camera=camera
        sc.render.engine='CYCLES'
        sc.cycles.samples=64
        sc.cycles.use_denoising=True
        sc.cycles.max_bounces=6
        sc.render.resolution_x,sc.render.resolution_y=2400,1500
        sc.render.resolution_percentage=100
        sc.render.image_settings.file_format='PNG'
        sc.render.filepath='//Komichi.png'
        sc.view_settings.look='AgX - Medium High Contrast'
        if bpy.context.screen:
            for area in bpy.context.screen.areas:
                if area.type=='VIEW_3D':
                    view=area.spaces.active
                    view.region_3d.view_perspective='CAMERA'
                    view.region_3d.view_camera_zoom=10
                    view.shading.color_type='MATERIAL'
                    view.overlay.show_overlays=False


def build(group,models):
    bpy.context.view_layer.update()
    window=Window(group,models)
    window.setting()
    window.garden()
    window.forms()
    window.photograph()
    bpy.context.view_layer.update()
