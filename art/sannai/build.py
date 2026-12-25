"""Sannai / Route 120. Four original models in metres, +Y facing the road."""
from math import cos, sin, tau, pi, exp
from pathlib import Path
import runpy
from random import Random

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/assets/models/roads'
kit = runpy.run_path(str(HERE.parent / 'roads/machiya.py'),
                     init_globals={'CART_KIT': True, 'PREFIX': '山内 / '})
Part, finish = kit['Assembly'], kit['finish']
bake = runpy.run_path(str(HERE.parent / 'bake.py'))['bake']


def hall():
    red = finish('Vermilion', 'bc4428', .44, .05)
    sun = finish('Edge of rail', 'de622d', .38)
    old = finish('Sheltered timber', '872118', .49)
    dark = finish('Inside', '2d1918')
    gold = finish('Gilt fittings', 'f4bb5f', .37, .64, .19)
    metal = finish('Black iron', '2c2728', .42, .46)
    pine = finish('End grain', 'f6e0b3', .63)
    copper = [finish('Seamed copper', c, .56, .38) for c in ('44705f','365e55','3d6052','5b786c')]
    bronze = finish('Bronze', '836239', .49, .47)
    lamp = finish('Lantern light', 'ffbe62', .55, .0, 2.6)
    stone = finish('Foundation', '9a9380', .78)
    wood = [finish('Zelkova', c) for c in ('875231','633317','b47540','95592e')]
    rnd = Random(1978)

    a = Part('深沙王堂 | Floor and galleries')
    a.box(old, 0, -.01, 1.193, 2.95, 2.62, .168)
    for j in range(14):
        a.box(wood[j%4], 0, 1.246-j*.195, 1.3, 3.01, .19, .049)
    for s in (-1, 1):
        for h, d, m in [(1.15,.132,red),(1.28,.063,sun)]:
            a.box(m, 0, s*1.329, h, 3.09, .05, d)
            a.box(m, s*1.494, 0, h, .059, 2.8, d)
        for t in (-1, 1):
            x, y = s*1.39, t*1.24
            a.lathe(stone,x,y,1.026,[(0,.114),(.038,.114),(.053,.087),(.092,.087)],8)
            a.box(red,x,y,1.43,.1,.86e-1,.763)
            a.lathe(metal,x,y,1.773,[(0,.073),(.08,.073),(.1,.055),(.175,.079),(.242,.006)],10)
            a.lathe(gold,x,y,1.809,[(0,.074),(.018,.074)],10,False)
        for h in (1.395,1.637,1.792):
            a.box(red,s*1.39,0,h,.059,2.54,.056)
            a.box(sun if h>1.7 else red, s*1.165,1.24,h,.47,.067,.054)
        for j in range(10):
            a.box(sun if j%4==1 else red, s*1.39,-1+j*.221,1.56,.037,.039,.374)
    a.build()

    a = Part('深沙王堂 | Doors, lattice and brackets')
    a.box(dark,0,-.039,2.201,2.36,2.1,1.769)
    for s in (-1,1):
        x = s*1.17
        for y in (1.067,.0,-1.106):
            a.lathe(red,x,y,1.317,[(0,.133),(.13,.133),(.17,.117),(1.58,.11),(1.73,.113)],12)
            for h,m in ((1.32,bronze),(1.38,gold),(2.857,gold)):
                a.lathe(m,x,y,h,[(0,.134),(.033,.134)],12,False)
            for h,w,d in [(2.9,.282,.11),(3.0,.44,.091),(3.09,.764,.092)]:
                a.box(red,x+s*(w-.282)*.29,y,h,w,.226,d)
                a.box(pine,x+s*(w*.79-.132),y,h,.013,.176,d*.64)
            for u in [-.11,.11]:
                a.box(wood[1],x+u,y,3.038,.087,.377,.082)
            a.box(sun,x,y,3.205,.31,.42,.176)
        for y in (-.53,.53):
            a.box(old,x,y,2.075,.095,.968,1.42)
            for i in range(9):
                a.box(red,x+s*.066,y+(i-4)*.098,2.365,.045,.038,.83)
            for h in (1.48,1.96,2.756):
                a.box(sun,x+s*.065,y,h,.063,.91,.063)
            a.box(wood[0],x+s*.061,y,1.729,.07,.817,.348)
        u = s*.444
        a.box(red,u,1.062,2.104,.877,.078,1.551)
        a.box(dark,u,1.106,2.498,.734,.02,.515)
        for j in range(9):
            a.box(sun if j%3==0 else red,u+(j-4)*.079,1.132,2.508,.035,.05,.542)
        for h in (1.453,2.22,2.792):
            a.box(old,u,1.135,h,.883,.081,.091)
            a.box(metal,s*.738,1.182,h,.32,.026,.065)
            for k in (-.101,.101):
                a.tube(gold,(s*.738+k,1.192,h),(s*.738+k,1.204,h),.018,7)
        for sign in (-1,1):
            a.box(sun,u+.395*sign,1.141,2.097,.055,.063,1.538)
        for m,d,r in [(metal,.035,.087),(gold,.067,.064),(bronze,.093,.037)]:
            a.tube(m,(s*.113,1.1,1.92),(s*.113,1.1+d,1.92),r,12)
    for y in (-1.14,1.13):
        for h in (2.867,3.122,3.32):
            a.box(red,0,y,h,3.26,.18,.13)
            a.box(sun,0,y+.097,h+.044,3.245,.02,.023)
        for j in range(-5,6):
            a.box(wood[0],j*.264,y,3.225,.114,.34,.122)
            a.box(pine,j*.264,y+.175,3.226,.081,.021,.084)
    a.build()

    def profile(u):
        return 4.198 - .76*u + .059*u*u + .07*u**3

    a = Part('深沙王堂 | Gable and purlins')
    for s in (-1,1):
        for i in range(17):
            x = (i-8)*.143
            top = profile(abs(x))-.12
            a.box(old if i%2 else red,x,s*1.096,(top+3.214)*.5,.141,.16,top-3.214)
        for x in [-.86,0,.86]:
            a.box(red,x,s*1.218,3.52,.121,.123,.44 if x else .946)
        a.box(red,0,s*1.205,3.589,1.813,.095,.078)
        for j in range(20):
            x=.1*j
            a.beam(dark,(s*x,-1.686,profile(x)-.19),(s*x,1.785,profile(x)-.19),.065,.089)
            a.box(pine,s*x,1.791,profile(x)-.19,.057,.019,.071)
        for end in [-1,1]:
            for j in range(10):
                u,v = j*.197,(j+1)*.197
                for delta,w,m,depth in [(-.138,.112,red,1.813),(-.065,.043,pine,1.82),(-.015,.082,copper[1],1.835)]:
                    a.beam(m,(s*u,depth*end,profile(u)+delta),(s*v,depth*end,profile(v)+delta),.11,w)
    a.build()

    a = Part('深沙王堂 | Folded copper roof')
    for s in (-1,1):
        for j in range(12):
            x,q=j*.166,(j+1)*.166
            h,k=profile(x),profile(q)
            for z,m in [(-.098,dark),(0,rnd.choice(copper))]:
                a.sheet(m, [(s*x,-1.82,h+z),(s*x,1.84,h+z),(s*q,1.84,k+z),(s*q,-1.82,k+z)],
                        (0,0,1 if z==0 else -1))
            a.box(copper[3],s*q,.01,k+.003,.018,3.71,.026)
            for seam in range(-4,5):
                y=seam*.401+(j%2)*.172
                a.beam(copper[1],(s*x,y,h),(s*q,y,k),.019,.018)
        a.box(copper[1],s*1.992,.01,profile(1.992)-.063,.041,3.735,.132)
        a.box(copper[3],s*1.999,.01,profile(1.992)-.11,.059,3.72,.034)
        a.box(copper[1],0,1.82*s,4.22,.293,.136,.263)
        a.tube(gold,(0,1.87*s,4.215),(0,1.922*s,4.215),.074,12)
    a.box(copper[2],0,0,4.236,.205,3.8,.179)
    a.tube(copper[3],(0,-1.901,4.336),(0,1.901,4.336),.071,12)
    a.build()

    a = Part('深沙王堂 | Bronze lanterns and offering chest')
    for s in (-1,1):
        x,y=s*1.477,1.578
        a.box(stone,x,y,1.074,.29,.24,.105)
        a.lathe(metal,x,y,1.11,[(0,.144),(.058,.118),(.08,.071),(.54,.052),(.57,.117),(.609,.143)],8)
        a.box(lamp,x,y,1.867,.239,.239,.302)
        for k in (-1,1):
            for t in (-1,1):
                a.box(bronze,x+k*.122,y+t*.122,1.871,.023,.023,.34)
            a.box(metal,x,y+.126*k,1.87,.016,.016,.316)
            a.box(metal,x+.126*k,y,1.87,.016,.016,.316)
        for h in (1.726,1.832,2.01):
            a.box(metal,x,y,h,.273,.27,.018)
        for sign in [-1,1]:
            def side(t,w,h):
                return [(x+sign*t,y+w,h),(x+sign*t,y-w,h)]
            for r1,z1,r2,z2 in [(.202,2.012,.122,2.045),(.122,2.045,.025,2.136)]:
                p,q=side(r1,r1,z1)
                u,v=side(r2,r2,z2)
                a.sheet(copper[3],[p,q,v,u],(0,0,1))
                a.sheet(copper[1],[(x+dy-y,y+dx-x,h) for dx,dy,h in (p,q,v,u)],(0,0,1))
        a.lathe(gold,x,y,2.123,[(0,.021),(.059,.049),(.137,.004)],8)
    a.box(wood[1],0,1.586,1.269,.89,.414,.446)
    for j in range(9):
        a.box(rnd.choice(wood),0,1.586,1.49+j*.013,.845,.37-j*.023,.01)
        a.box(wood[0],0,1.39+.046*j,1.59,.81,.022,.043)
    for s in (-1,1):
        a.box(wood[2],s*.448,1.584,1.54,.072,.512,.166)
        a.box(wood[2],0,1.584+s*.203,1.525,.932,.079,.134)
        a.box(metal,s*.389,1.802,1.289,.047,.034,.365)
        for h in (1.166,1.389):
            a.tube(bronze,(s*.389,1.81,h),(s*.389,1.837,h),.014,8)
    # The hand-painted name is supplied in the game at z = 5.706.
    a.box(gold,0,1.284,3.177,1.23,.139,.598)
    a.box(dark,0,1.348,3.177,1.174,.018,.547)
    a.build()

def cedar():
    """Buttress flare merging into the game's existing leaning sugi at 7 m."""
    bark = [finish('Riven bark', c,.79) for c in ['896149','835840','906b52','79533d','654733','946b4f']]
    moss = [finish('Bryophytes',c,.94) for c in ('4e5723','706b2e','3e451f','534721')]
    fiber = [finish('Rice straw',c,.64) for c in ('d2ab64','a57740','e5c480','bf984d')]
    paper = finish('Paper', 'fff1d7', .62, 0, .09)
    rnd = Random(1900)
    a = Part('太郎杉 | Buttress flutes')
    n = 164
    ring = []
    grain = [rnd.uniform(-.031,.032) for _ in range(n)]
    for i in range(n):
        if i%6==0: grain[i]-=.057
    for j,(h,r,flare) in enumerate([
        (-.025,1.88,.55),(.24,1.51,.65),(.35,1.36,.64),(.49,1.22,.53),
        (.71,1.136,.38),(.944,1.04,.23),(1.16,.96,.16),(1.49,.913,.065),
        (1.81,.905,.028),(2.38,.888,.03),(2.85,.877,.03),(3.54,.855,.021),
        (4.4,.819,.018),(5.7,.755,.015),(6.8,.664,.01),(7.62,.584,0)]):
        for i in range(n):
            t = tau*i/n+.019*h+.014*sin(4*h+tau*i/n*3)+rnd.uniform(-.006,.006)
            rib = max(0,cos(t*9+sin(t*4)+.23*h))**2
            d = r+flare*rib+grain[i]+.014*sin(t*21+h*1.2)+rnd.uniform(-.01,.01)
            point = (d*cos(t), -.14+.28*(1-exp(-(h-.37)/2.3))+d*sin(t),h+rnd.uniform(-.065,.065))
            a.points.append(point)
            if j:
                u=(j-1)*n+i
                v=(j-1)*n+(i+1)%n
                wide=grain[i]+grain[(i+1)%n]
                dye=bark[4 if wide<-.033 else (i*7+int(cos(19*t)+1.05))%len(bark)]
                if h<1.3 and .56*cos(7*t)+rnd.random()>.07+.72*h:
                    dye=rnd.choice(moss)
                a.face(dye,[u,v,v+n,u+n],wide>-.033)
    a.build()

    a=Part('太郎杉 | Exposed roots')
    for i in range(21):
        theta=i*tau/21+rnd.uniform(-.1,.1)
        r=rnd.uniform(2.21,2.69)
        w=rnd.uniform(.096,.23)
        rings=[]
        for j in range(8):
            t=j/7
            ang=theta+sin(t*6+i)*.077
            d=.97+t*(r-.97)
            rad=w*(1.48-1.15*t)
            z=.114+.938*(1-t)**3+.04*sin(16*t+i)
            rings.append([((d*cos(ang)-sin(ang)*rad*cos(v*tau/8)),
                           (d*sin(ang)+cos(ang)*rad*cos(v*tau/8))*.89,
                            z+rad*sin(v*tau/8)*1.09) for v in range(8)])
        a.loft(rnd.choice(bark[:4]) if i%4 else rnd.choice(moss),rings,False,True)
    a.build()

    a=Part('太郎杉 | Twisted straw')
    def point(t,u,r):
        d=.995+r*cos(u)
        return (d*cos(t),d*sin(t),2.07+.077*sin(2*t)+.027*cos(3*t)+r*sin(u))
    # Three independent helical lays. Use parallel circular sections for
    # the binder and keep the paper outside the twisted strands.
    for k in range(3):
        rings=[]
        for i in range(193):
            t=i*tau/192
            mid=19*t+tau*k/3
            x,y,z=point(t,mid,.048)
            rings.append([(x+cos(t)*.046*cos(u*tau/7),y+sin(t)*.046*cos(u*tau/7),
                           z+.046*sin(u*tau/7)) for u in reversed(range(7))])
        a.loft(fiber[k],rings,False,True)
    for j in range(12):
        t=j*tau/12
        x,y,z=point(t,.0,.099)
        local=lambda u,v,d: (x-u*sin(t)+d*cos(t), y+u*cos(t)+d*sin(t),z+v)
        for k in range(7):
            length=rnd.uniform(.17,.342)
            a.tube(fiber[k%4],local(.12+.009*k,-.03,-.041),
                   local(.128+.021*k,-length,.047+rnd.random()*.06),.008,4)
        for off in [-.089,.086]:
            a.tube(fiber[1],local(off,.079,-.066),local(off,-.084,.001),.016,6)
        prev=None
        for k in range(6):
            u=.081*(k%2)-.046
            v=.038-.088*k
            d=.02+(.055 if k%2 else 0)+.009*k
            row=[local(u+.052,v,d),local(u-.052,v,d)]
            if prev:
                pts=prev+row[::-1]
                a.sheet(paper,pts,(cos(t),sin(t),0))
                a.sheet(paper,pts,(-cos(t),-sin(t),0))
            prev=row
    a.build()


def crag():
    """A group of fractured faces eroded into benches at the waterline."""
    rock=[finish('Andesite',c,.9) for c in ('48463e','66645b','615d54','7b7869','696257','514d46')]
    mat=[finish('River moss',c,.985) for c in ('607039','475329','4a5729','686b33')]
    shade=finish('Wet cleft','383831',.7)
    rnd=Random(913)
    a=Part('大谷川 | Broken rock')
    def stone(x,y,h,r,w,turn,n,lean):
        angles=[turn+(i+rnd.uniform(-.21,.21))*tau/n for i in range(n)]
        radii=[rnd.uniform(.73,1.08) for _ in angles]
        start=len(a.points)
        for k,(z,size) in enumerate([(-.285,1),(.16,.96),(.25,.91),(.63,.84),(.71,.755),(.88,.68),(.942,.49),(.974,.17)]):
            for i,t in enumerate(angles):
                d=size*radii[i]*rnd.uniform(.917,1.03)
                u,v = cos(t)*d,sin(t)*d
                a.points.append((x+r*(u+lean*z),y+w*(v-.16*z),h*(z+.09*u-.065*v+rnd.uniform(-.023,.03))))
                if k:
                    p=start+n*(k-1)+i
                    q=start+n*(k-1)+(i+1)%n
                    m=shade if k==1 else rock[(i+2*k)%6] if k<6 else rnd.choice(mat if rnd.random()>.24 else rock)
                    a.face(m,[p,q,q+n,p+n],k>5 or k==3)
        a.face(mat[1],list(range(len(a.points)-n,len(a.points))))
    stone(-.19,.06,1,.77,.79,.11,11,-.15)
    stone(.325,.085,.765,.534,.687,.81,9,.192)
    stone(.08,-.48,.45,.528,.396,.6,8,.17)
    stone(.446,.52,.321,.46,.47,.03,7,.059)
    a.build()


def cobbles():
    """Low, asymmetric stones rounded by the current, damp below the tide mark."""
    a = Part('大谷川 | Water-worn andesite')
    dry = finish('Ash grey', '888782', .91)
    sheen = finish('Splash zone', '575856', .55)
    wet = finish('Submerged', '444849', .38)
    rnd = Random(1910)
    def stone(x, y, radius, height, sides, tilt, cap):
        # The flat upstream face slopes into a broad, slightly tilted crown.
        outline = []
        for j in range(sides):
            t = tau * (j + rnd.uniform(-.11, .11)) / sides
            r = radius * rnd.uniform(.86, 1.11)
            outline.append((r*cos(t), .89*r*sin(t)))
        start = len(a.points)
        for k, (z, width) in enumerate(((-.52, .89), (.14, 1), (.38, .96), (.75, .82), (.91, .58), (.965, .29))):
            for j, (u, v) in enumerate(outline):
                scale = width * rnd.uniform(.96, 1.04)
                a.points.append((x + scale*u + z*radius*.15, y + scale*v,
                                 height*(z + rnd.uniform(-.035,.035)) + .16*v + tilt*u))
                if k:
                    p = start + (k-1)*sides + j
                    q = start + (k-1)*sides + (j+1)%sides
                    m = wet if k == 1 else sheen if k == 2 else cap
                    a.face(m, [p,q,q+sides,p+sides], True)
        a.face(cap, list(range(len(a.points)-sides, len(a.points))), True)
    stone(-.11, .06, .91, .83, 10, -.11, dry)
    stone(.63, -.37, .38, .45, 6, .08, finish('River gravel', '797970', .92))
    a.build()


def build():
    scene=bpy.context.scene
    if len(scene.objects):
        raise RuntimeError('Start in an empty Blender scene')
    scene.name='山内 | Sannai • 1986'
    DEST.mkdir(parents=True,exist_ok=True)
    for name,fn,offset in [('jinjaodo',hall,(5.1,0,0)),('tarosugi',cedar,(0,2.51,0)),
                           ('daiya',crag,(-6,1.8,0)),('daiya-bed',cobbles,(-5.6,3.65,0))]:
        group=bpy.data.collections.new(name)
        scene.collection.children.link(group)
        fn()
        for ob in list(scene.collection.objects):
            scene.collection.objects.unlink(ob)
            group.objects.link(ob)
            ob.location=offset
        bpy.context.view_layer.update()
        bake(name,group,offset,DEST)
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_overlays=False
            space.shading.color_type='MATERIAL'
            space.shading.show_cavity=True
            view=space.region_3d
            view.view_rotation=Vector((.18,-1,-.23)).to_track_quat('-Z','Y')
            view.view_location=(2.52,1.34,2.6)
            view.view_distance=14
    copy=HERE/'.sannai.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(copy),compress=True,copy=True)
    copy.replace(HERE/'Sannai.blend')


if __name__=='__main__':
    build()
