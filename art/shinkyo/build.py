"""Shinkyō. All measurements in metres. The bridge spans local Y."""
from math import cos, sin, sqrt, tau
from pathlib import Path
from random import Random
import runpy

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/roads'
kit = runpy.run_path(str(HERE.parent / 'roads/machiya.py'),
                     init_globals={'CART_KIT': True, 'PREFIX': '神橋 / '})
Assembly, finish = kit['Assembly'], kit['finish']
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']

# The curved deck and the trapezoid supporting it have different profiles.
RADIUS = 58.782
SPRING = sqrt(RADIUS ** 2 - 14 ** 2)


def deck(t):
    return sqrt(RADIUS ** 2 - t ** 2) - SPRING


def slope(t):
    return .08 - (abs(t) - 4.8) * .108


def outline(w, d, bevel):
    x, y = .5*w, .5*d
    return [(-x+bevel,-y), (x-bevel,-y), (x,-y+bevel), (x,y-bevel),
            (x-bevel,y), (-x+bevel,y), (-x,y-bevel), (-x,-y+bevel)]


def block(part, m, x, y, bottom, top, w, d, bevel):
    # Chamfer the vertical arrises and the exposed shoulder of the cap.
    part.loft(m, [[(x+u, y+v, h) for u,v in outline(w-cut,d-cut,bevel)]
                  for h,cut in [(bottom,0),(top-bevel*.48,0),(top,bevel*.79)]])


def member(part, m, x, t0, t1, width, height, base, bevel, n=1, end=None):
    # A continuous section through each scarf. Extrude in +Y, keeping the
    # end faces plumb even where the rail flares towards the two landings.
    rings = []
    for i in range(n+1):
        t = t0 + (t1-t0)*i/n
        mid = x if end is None else x+(end-x)*i/n
        rings.append([(mid+u,t,base(t)+height/2-v) for u,v in outline(width,height,bevel)])
    part.loft(m,rings)


def materials():
    global red, edge, shade, lacquer, cedar, gilding, bronze, brass, seam, copper, iron, plank, granite, wet, lamp
    red = finish('Shu', 'cf3d20', .34)
    edge = finish('Sunlit lacquer', 'ee5829', .29)
    shade = finish('Dark vermilion', 'a92e1d', .43)
    lacquer = finish('Urushi', '392a24', .46)
    cedar = finish('Exposed grain', '594034', .63)
    gilding = finish('Gilt leaf', 'ffc65c', .28, .69, .12)
    bronze = finish('Aged bronze', '50655c', .39, .6, .106)
    brass = finish('Old gilt', 'b7803b', .38, .6)
    seam = finish('Folded seam', '7e9183', .43, .54)
    copper = finish('Verdigris', '537e72', .48, .52)
    iron = finish('Black iron', '312d29', .53, .61)
    lamp = finish('Lantern paper', 'ffd6a0', .6, 0, 2.1)
    plank = [finish('Bridge plank', c, .59) for c in ('946447','955f43','875640','825339','99694f')]
    granite = [finish('Tooled granite', c, .91) for c in ('928f83','9a9689','8c887e','a59d8d')]
    wet = finish('Damp footing', '5c5b4c', .86)


def bearings():
    pier = 8.15
    cap = slope(pier)-.94
    for sign in (-1,1):
        a = Assembly('Stone piers ' + ('north' if sign < 0 else 'south'))
        t = sign*pier
        for x in (-2.55,2.55):
            block(a,wet,x,t,-7.7,-6.62,1.23,1.54,.082)
            block(a,granite[2],x,t,-6.63,-6.39,1.12,1.47,.076)
            bottom = -6.42
            for i,top in enumerate((-5.04,-3.38,cap-.68)):
                block(a,granite[(i+int(x))%4],x,t,bottom,top,1-.025*i,1.34-.022*i,.048)
                bottom = top-.002
            block(a,granite[1],x,t,cap-.725,cap-.49,1.12,1.42,.062)
        block(a,granite[0],0,t,cap-.54,cap,6.68,1.4,.052)
        for x in (-2.55,0,2.55):
            block(a,cedar,x,t,cap,cap+.167,.91,1.21,.022)
            block(a,iron,x,t,cap+.155,cap+.197,.94,1.25,.012)
        block(a,granite[2],0,sign*13.65,-7.5,-.144,7.4,.7,.057)
        a.build()


def undercroft():
    for x in (-2.55,0,2.55):
        a = Assembly('Keyaki girder %+.2f' % x)
        for t0,t1,base in [(-14,-4.8,slope),(-5.5,5.5,lambda t:.84),(4.8,14,slope)]:
            member(a,lacquer,x,t0,t1,.70,.8,lambda t:base(t)-.8,.025)
            member(a,copper,x,t0,t1,.925,.083,base,.014)
            for side in (-1,1):
                member(a,seam,x+side*.449,t0,t1,.027,.089,lambda t:base(t)-.04,.008)
            for t in (t0+.26,t1-.26):
                for side in (-1,1):
                    a.box(iron,x+side*.353,t,base(t)-.385,.021,.118,.768)
                    for h in (.22,.64):
                        a.tube(brass,(x+.36*side,t,base(t)-h),(x+.379*side,t,base(t)-h),.038,8)
            for i in range(1,7):
                t = t0+(t1-t0)*i/7
                a.box(seam,x,t,base(t)+.092,.92,.038,.025)
        a.build()
    a = Assembly('Transverse ties')
    for i in range(-8,9):
        t = i*1.6
        h = deck(t)-.411
        base = .911 if abs(t)<4.8 else slope(t)+.049
        block(a,lacquer,0,t,min(h-.229,base),h,7.34,.348,.016)
        for side in (-1,1):
            a.box(bronze,side*3.675,t,h-.12,.038,.302,.23)
            a.box(brass,side*3.694,t,h-.12,.012,.248,.168)
            a.tube(iron,(side*3.69,t,h-.12),(side*3.7,t,h-.12),.052,8)
    a.build()
    a = Assembly('Stringers and edge boards')
    for k in range(-3,4):
        member(a,lacquer,k*1.08,-14,14,.432,.348,lambda t:deck(t)-.483,.023,28)
    for s in (-1,1):
        member(a,shade,s*3.577,-14,14,.246,.249,lambda t:deck(t)-.248,.013,42)
        member(a,red,s*3.605,-14,14,.172,.084,lambda t:deck(t)-.096,.009,42)
    a.build()
    rnd = Random(1904)
    a = Assembly('Deck boards')
    # Every board is individually pitched. The black tongue below each
    # shallow joint closes the walking surface at the same radius.
    for i in range(-49,49):
        t0,t1 = i*2/7,(i+1)*2/7
        member(a,rnd.choice(plank),0,t0,t1,6.958,.151,lambda t:deck(t)-.151,.008)
        if i != -49:
            a.box(lacquer,0,t0,deck(t0)-.00064,6.934,.003,.0006)
    a.build()


def rosette(a,x,t,h,side,r):
    # A gilt boss and four lobes on a diamond-shaped seat.
    for depth,m,scale in [(0,bronze,1),(.008,brass,.82)]:
        a.sheet(m,[(x+side*depth,t+scale*r*u,h+scale*r*v)
                   for u,v in [(0,-1),(.98,0),(0,1),(-.98,0)]],(side,0,0))
    for u,v in [(-.33,0),(.33,0),(0,.33),(0,-.33)]:
        a.sheet(gilding,[(x+side*.011,t+r*(u+.19*cos(i*tau/6)),h+r*(v+.19*sin(i*tau/6)))
                         for i in range(6)],(side,0,0))
    a.tube(gilding,(x,t,h),(x+side*.026,t,h),r*.19,8)


def giboshi(x,t):
    h = deck(t)
    a = Assembly('Gibōshi %+.2f / %+.2f' % (x,t))
    a.lathe(red,x,t,h-.045,[(0,.192),(.24,.188),(1.39,.185)],18)
    a.lathe(bronze,x,t,h,[(0,.211),(.03,.211),(.05,.198),(.185,.199)],16,False)
    a.lathe(gilding,x,t,h,[(.17,.203),(.18,.212),(.201,.212),(.217,.195)],16,False)
    a.lathe(bronze,x,t,h,[(1.278,.194),(1.31,.206),(1.42,.206),(1.45,.217)],18,False)
    for y,r in [(1.292,.211),(1.433,.224)]:
        a.lathe(gilding,x,t,h,[(y,r-.011),(y+.008,r),(y+.028,r),(y+.035,r-.009)],16,False)
    a.lathe(brass,x,t,h,[(1.449,.22),(1.466,.22),(1.482,.163),(1.496,.113)],18)
    a.lathe(bronze,x,t,h,[(1.489,.117),(1.515,.102),(1.545,.126),(1.592,.164),
                         (1.633,.18),(1.68,.177),(1.722,.156),(1.765,.111),
                         (1.807,.059),(1.857,.025),(1.91,.001)],20)
    for j in range(12):
        dx,dy = cos(j*tau/12),sin(j*tau/12)
        a.tube(gilding,(x+dx*.203,t+dy*.203,h+1.367),(x+dx*.213,t+dy*.213,h+1.367),.014,6)
    for side in (-1,1):
        for k in (.674,1.163):
            a.box(bronze,x+.18*side,t,h+k,.029,.155,.161)
            rosette(a,x+.196*side,t,h+k,side,.102)
    a.build()


def lantern(x,t):
    h = deck(t)
    a = Assembly('Landing lamp %+.2f / %+.2f' % (x,t))
    block(a,bronze,x,t,h-.41,h+1.278,.128,.128,.018)
    block(a,iron,x,t,h+1.202,h+1.259,.254,.254,.014)
    block(a,brass,x,t,h+1.258,h+1.277,.317,.317,.009)
    block(a,bronze,x,t,h+1.277,h+1.322,.35,.35,.015)
    a.box(lamp,x,t,h+1.485,.271,.271,.338)
    for s in (-1,1):
        for j in (-1,1):
            a.box(bronze,x+s*.138,t+j*.138,h+1.494,.027,.027,.361)
        for offset in (-.047,.047):
            a.box(iron,x+s*.141,t+offset,h+1.49,.014,.011,.36)
            a.box(iron,x+offset,t+s*.141,h+1.49,.011,.014,.36)
        for y in (1.394,1.552):
            a.box(iron,x+s*.142,t,h+y,.013,.272,.01)
            a.box(iron,x,t+s*.142,h+y,.272,.013,.01)
    block(a,iron,x,t,h+1.645,h+1.681,.35,.35,.014)
    a.loft(copper,[[(x+u*r,t+v*r,h+ht) for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]]
                   for r,ht in [(.20,1.68),(.2,1.705),(.124,1.721),(.035,1.783)]])
    for k in (-1,1):
        for j in (-1,1):
            a.tube(seam,(x+k*.195,t+j*.195,h+1.71),(x+k*.02,t+j*.02,h+1.784),.008,5)
    a.lathe(brass,x,t,h,[(1.777,.054),(1.79,.053),(1.799,.023),(1.835,.036),(1.867,.004)],10)
    a.build()


def banister(s):
    x = s*3.225
    wing = s*3.45
    a = Assembly('West railing' if s<0 else 'East railing')
    for x0,x1,start,end,steps in [(wing,x,-13.76,-12,3),(x,x,-12,12,32),(x,wing,12,13.76,3)]:
        for m,w,h,tab,b in [(shade,.272,.235,.053,.014),(red,.292,.046,.249,.009),
                            (red,.205,.171,.589,.016),(red,.226,.168,1.078,.016),
                            (edge,.201,.043,1.241,.012)]:
            member(a,m,x0,start,end,w,h,lambda t: deck(t)+tab,b,steps,x1)
    a.build()
    a = Assembly('Lacquered uprights %d' % s)
    for i in range(-7,8):
        if i==0:
            continue
        t = i*1.5
        y = deck(t)
        block(a,red,x,t,y+.26,y+1.089,.179,.218,.011)
        block(a,shade,x,t,y+.276,y+.365,.212,.248,.009)
        block(a,gilding,x,t,y+.333,y+.368,.213,.249,.005)
        block(a,brass,x,t,y+1.012,y+1.082,.239,.289,.01)
        block(a,gilding,x,t,y+1.049,y+1.075,.25,.302,.006)
        for side in (-1,1):
            a.box(gilding,x+side*.107,t,y+.674,.014,.152,.162)
            rosette(a,x+side*.115,t,y+.674,side,.068)
    a.build()
    giboshi(x,0)
    for end in (-1,1):
        giboshi(x,end*12)
        giboshi(wing,end*13.76)
        lantern(s*3.492,end*11.2)


def build():
    scene = bpy.context.scene
    if len(scene.objects):
        raise RuntimeError('Start in an empty Blender scene')
    scene.name = '神橋 • Shinkyō'
    scene.unit_settings.system = 'METRIC'
    materials()
    bearings()
    undercroft()
    for side in (-1,1):
        banister(side)
    objects = list(scene.collection.objects)
    collection = bpy.data.collections.new('神橋 • 1986')
    scene.collection.children.link(collection)
    for ob in objects:
        scene.collection.objects.unlink(ob)
        collection.objects.link(ob)
    bpy.context.view_layer.update()
    DEST.mkdir(parents=True,exist_ok=True)
    # Blender 5.3 uses a shared exponent per vertex. At the far ends of
    # a 28 m span the default 12 bits snap the planks to a 7.8 mm grid.
    # Scope the higher precision to this export only.
    from io_scene_gltf2.io.exp import meshopt
    bits = meshopt.EXP_FILTER_BITS
    try:
        meshopt.EXP_FILTER_BITS = max(bits, 17)
        bake('shinkyo',collection,(0,0,0),DEST)
    finally:
        meshopt.EXP_FILTER_BITS = bits
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.shading.color_type = 'MATERIAL'
            space.shading.show_cavity = True
            view = space.region_3d
            view.view_rotation = Vector((1,-.46,-.24)).to_track_quat('-Z','Y')
            view.view_location = (0,0,-1.2)
            view.view_distance = 37
    copy = HERE/'.Shinkyo.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(copy),compress=True,copy=True)
    copy.replace(HERE/'Shinkyo.blend')
    print('Editable bridge', len(objects), 'objects')


if __name__ == '__main__':
    build()
