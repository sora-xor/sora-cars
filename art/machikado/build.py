"""街角 • Shops with 5.4 m frontages, facing +Y. Build in an empty Blender scene."""
from math import tau, sin, cos, pi
from pathlib import Path
from random import Random
from runpy import run_path
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1]/'public/assets/models/machikado'
Workshop = run_path(str(HERE.parent/'roads/coachworks.py'))['Workshop']
bake = run_path(str(HERE.parent/'bake.py'))['bake']

# The clear door centres, transoms and glazed counters are also recorded in machikado.ts.
UNITS = [('hana', -1.38), ('senbei', .03), ('kado', 1.66), ('shokudo', -.66),
         ('sensu', .67), ('pan', 1.24), ('nurimono', -1.53), ('tomoshibi', -.11)]

def palette():
    global dark,wood,cedar,honey,mat,frost,lip,stone,chrome,tile,linen,black,red,blue,brass
    global chalk,rose,leaf,straw,water,white,amber,orange,wall,sand,iron,ecru,oxide,pink,glass
    p = w.paint
    dark=p('Stained posts','352226',.52,.08,.15)
    wood=p('Cypress','885135',.45,.03,.26)
    cedar=p('Sunlit sill','d6985b',.48,.03,.27)
    honey=p('Rice paper','fddf9c',.64,0,1.48)
    mat=p('Indigo or madder','c3bdbc',.76,.03,.35)
    mat['dye']=True
    frost=p('Milk glass','fff6dd',.46,.03,2.3)
    lip=p('Anodised frame','6c6150',.32,.54,.17)
    stone=p('Terrazzo','928476',.7,.04,.1)
    chrome=p('Polished steel','b7bdba',.26,.67,.27)
    tile=p('Enamel','488d85',.27,.09,.32)
    linen=p('Washi','f0d9ad',.8,0,.53)
    ecru=p('Ecru cloth','ccb99a',.62,0,.34)
    black=p('Urushi','291d20',.21,.16,.31)
    red=p('Vermilion','bb3326',.31,.14,.46)
    blue=p('Cobalt','2d5177',.37,.11,.44)
    brass=p('Aged brass','bd8e45',.31,.55,.4)
    chalk=p('Porcelain','e4dfcd',.24,.07,.5)
    rose=p('Camellia','c82f4b',.59,.02,.54)
    pink=p('Azalea','f4888c',.54,.03,.63)
    leaf=p('Leaf','507638',.63,.03,.33)
    straw=p('Woven straw','c6a050',.54,.02,.49)
    water=p('Olive bottle','315448',.23,.31,.29)
    white=p('Boxboard','faf5e6',.65,0,.62)
    amber=p('Toasted','ce7729',.43,.03,.53)
    orange=p('Mandarin','ee842f',.62,.05,.67)
    wall=p('Lamplight','bf9571',.79,.05,.44)
    sand=p('Stucco','e2b786',.78,.03,.41)
    iron=p('Iron','292b30',.47,.49,.09)
    oxide=p('Red enamel','ae3123',.22,.24,.64)
    glass=p('Cool grey','97bdc8',.31,.22,.38)

def turned(p,x,y,h,profile,n=10,caps=True):
    w.loft(p,[[(x+r*cos(i*tau/n),y+r*sin(i*tau/n),h+z) for i in range(n)] for z,r in profile],caps=caps)

def plinth(x,y,width,depth,base,h,m):
    box(m,x,y,base+h/2,width,depth,h)
    box(dark,x,y,base+.034,width+.026,depth+.021,.057)
    box(cedar,x,y,base+h,width+.047,depth+.035,.041)

# Emit sample points just outside the corresponding diffuser. Keep the two
# illuminants separate so the existing Omotedōri shader can relight at dusk.
sources=[]
def strip(material,x,y,z,span,power):
    for t in (-.345,0,.345):
        sources.append((Vector((x+span*t,y,z)),power/3,material==honey))

def surface(name,tree,positions,normals,materials):
    finish={dark:1,wood:1,cedar:1,black:1,lip:2,chrome:2,brass:2,iron:2,
            stone:3,wall:3,sand:3,honey:4,linen:4,mat:4,ecru:4}
    values=[]
    for p,n,m in zip(positions,normals,materials):
        light=[0.,0.]
        if m.get('emit',0)<.8:
            origin=p+n*.004
            for point,power,warm in sources:
                ray=point-origin
                falloff=ray.length_squared
                facing=n.dot(ray)
                if facing<=0 or falloff>12:continue
                distance=falloff**.5
                flux=power*facing/(distance*(falloff+.19))
                if flux<.004:continue
                if tree.ray_cast(origin,ray,max(.001,distance-.012))[0] is None:
                    light[0 if warm else 1]+=flux
        values.extend([round(128*min(1.7,c))/128 for c in light])
        values.append(finish.get(m,0))
    return values

def samples(positions,normals,materials,faces):
    # Split the large inside faces only. The original planar triangles
    # remain valid for intersection. Share new points along the diagonal.
    edges={}
    def split(a,b,c):
        p,q,r=positions[a],positions[b],positions[c]
        if (q-p).cross(r-p).length_squared<.28:
            yield (a,b,c)
            return
        i=max(((a,b,c),(b,c,a),(c,a,b)),key=lambda t:(positions[t[0]]-positions[t[1]]).length_squared)
        a,b,c=i
        edge=min(a,b),max(a,b)
        if edge not in edges:
            edges[edge]=len(positions)
            positions.append((positions[a]+positions[b])*.5)
            normals.append((normals[a]+normals[b]).normalized())
            materials.append(materials[a])
        mid=edges[edge]
        yield from split(a,mid,c)
        yield from split(mid,b,c)
    result=[]
    for a,b,c in faces:
        p,n=positions[a],normals[a]
        if abs(p.x)>2.66 and p.x*n.x>2.6 or p.y<-2.5 and n.y<-.99 or p.z<.03 and n.z<-.99 or p.z>2.57 and n.z>.99:
            result.append((a,b,c))
        else:
            result.extend(split(a,b,c))
    return result

def shop(name, door):
    trad=name in ('sensu','senbei','nurimono','tomoshibi')
    jamb,trim,ground = (dark,wood,wood) if trad else (lip,chrome,stone)
    cove = honey if trad or name=='shokudo' else frost
    paper = {'hana':tile,'pan':amber,'kado':red,'shokudo':dark}.get(name,mat)
    # Deep casing and level floor. All shop fittings remain behind the threshold.
    box(ground,0,-1.29,.027,5.4,2.58,.054)
    box(wall if trad else ecru,0,-2.548,1.31,5.4,.065,2.53)
    box(sand,0,-1.29,2.565,5.4,2.58,.07)
    for x in [-2.66,2.66]:
        box(wood if trad else sand,x,-1.31,1.28,.074,2.54,2.5)
        box(jamb,x,-.081,1.3,.08,.162,2.6)
    for z in [.086,2.135,2.537]:
        box(jamb,0,-.069,z,5.25,.126,.104)
        box(trim,0,-.01,z+.032,5.25,.02,.014)
    for x in [door-.591,door+.591]:
        box(jamb,x,-.083,1.09,.079,.144,2.09)
        box(trim,x,-.014,1.09,.022,.024,2.08)
    # The sliding panel is left a handspan out of its pocket.
    for x in [door-.498,door-.226]:
        box(trim,x,-.142,1.111,.032,.048,1.963)
    for z in [.152,.887,2.041]:
        box(jamb,door-.362,-.143,z,.307,.048,.048)
    box(paper,door-.362,-.147,.504,.24,.019,.667)
    w.rod(brass,(door-.223,-.093,.89),(door-.223,-.093,1.21),.014)
    for h in [.89,1.21]: box(brass,door-.223,-.113,h,.028,.04,.027)
    box(iron,door,-.032,.068,1.11,.04,.02)
    # Fascia with narrow alternating vertical registers over the door.
    count = 22 if trad else 7
    for k in range(1,count):
        box(jamb,(k/count-.5)*5.22,-.08,2.331,.038,.048,.309)
    box(paper,0,-.18,2.339,5.22,.031,.34)
    for k in [-1,0,1]:
        x=k*1.74
        box(cedar if trad else lip,x,-.58,2.486,1.57,.19,.087)
        box(cove,x,-.58,2.435,1.46,.154,.032)
        box(cove,x,-2.43,2.14,1.48,.106,.054)
        strip(cove,x,-.58,2.405,1.46,.58)
        strip(cove,x,-2.362,2.124,1.48,.34)
    # Rear wainscot and strip of framed paper notices.
    box(dark,0,-2.482,.556,5.23,.067,1)
    box(cedar,0,-2.403,1.06,5.23,.14,.068)
    for k in range(7):
        x=-1.69+.558*k
        box(paper if k%3==0 else linen,x,-2.444,1.651,.477,.038,.829)
        for j in range(4):
            box(linen if k%3==0 else wood,x-.12+j*.08,-2.419,1.662,.023,.015,.4+.24*rand.random())
    for side in [-1,1]:
        left,right = (-2.59,door-.635) if side<0 else (door+.635,2.59)
        span=right-left
        if span>1.35:
            box(jamb,(right+left)/2,-.096,1.115,.039,.045,1.986)
        if trad:
            box(dark,(right+left)/2,-.156,.221,span,.066,.261)
            for i in range(round(span*6)):
                box(wood,left+.089+i*span/round(span*6),-.108,.228,.048,.024,.275)
    w.finish('Threshold, fittings and light wells')

def tag(x,y,z,width=.128):
    box(linen,x,y,z,width,.01,.069)
    for i in [-1,0,1]:
        box(iron,x+.022*i,y+.007,z,.011,.005,.028 if i else .042)

def rack(x,y,width,levels,c,depth=.42):
    for end in [-1,1]:
        box(c,x+end*(width-.046)*.5,y,(levels[-1]+.02)*.5,.044,depth,levels[-1]+.02)
    for z in levels:
        box(c,x,y,z,width-.064,depth,.038)
        box(cedar,x,y+depth*.5,z,width,.021,.027)

def hana():
    # Buckets of cut flowers. Each stem bends out from the foot of its own vase.
    for i,x in enumerate([-2.186,-.375,.192,.759,1.326,1.893]):
        for j in range(2):
            y=-.366-j*.512
            h=.064+j*.32
            if j: plinth(x,y,.553,.48,.059,.3,water)
            turned(chrome if i%2 else tile,x,y,h,[(0,.11),(.37,.174),(.409,.181)],9)
            tint=[rose,linen,pink,white,orange,red,straw][(i*2+j)%7]
            for k in range(6):
                a=2.4*k
                u,v=x+.197*cos(a),y+.168*sin(a)
                height=h+rand.uniform(.63,.957)
                w.rod(leaf,(x,y,h+.34),(u,v,height),.009,4)
                for side in [-1,1]:
                    w.sheet(leaf,[(u,v,height-.23),(u+.057*side,v+.069,height-.16),
                                  (u+.129*side,v+.03,height-.069),(u,v,height-.153)],(0,1,0))
                turned(tint,u,v,height-.037,[(0,.042),(.05,.091),(.12,.04)],5)
                box(straw,u,v+.079,height+.023,.034,.024,.038)
            if not j and i%2: tag(x,y+.162,h+.33)
    for x in [-.08,1.14,2.08]:
        w.rod(iron,(x,-.82,1.894),(x,-.82,2.55),.007,4)
        turned(amber,x,-.82,1.642,[(0,.126),(.237,.207)],10)
        for j in range(14):
            a=j*2.4
            w.bar(leaf,(x,-.82,1.863),(x+.348*sin(a),-.82+.312*cos(a),1.683+rand.random()*.42),.066,.031)

def sensu():
    def fan(x,y,z,r,tone):
        def pt(k,f):
            a=(k/14-.5)*2.25
            return x+r*f*sin(a),y+.026*(k%2)*f,z+r*f*cos(a)
        for j in range(14):
            for a,b,p in [(.29,.916,tone),(.916,1.,brass)]:
                w.sheet(p,[pt(j,a),pt(j+1,a),pt(j+1,b),pt(j,b)],(0,1,0))
            w.rod(cedar,(x,y,z),pt(j,.823),.006,4)
        w.rod(brass,(x,y-.02,z),(x,y+.032,z),.022,7)
    for x,width in [(-1.31,2.42),(1.92,1.222)]:
        plinth(x,-.625,width,.774,.06,.45,black)
        rack(x,-.62,width,[.53,1.216,1.957],dark,.484)
        for tier,z in enumerate([.631,1.302]):
            for i in range(round(width/.61)):
                u=x-width/2+.326+i*.609
                fan(u,-.498,z,.342+.058*tier,[red,linen,blue,rose,mat,straw][(i+tier*2)%6])
                box(black,u,-.49,z-.054,.153,.18,.1)
                tag(u,-.341,z-.053)
    fan(-1.4,-2.26,1.14,1.185,red)
    fan(1.3,-2.26,1.14,1.185,mat)

def pan():
    # Baker's window. Rows of rolls, loaves and slashed baguettes.
    for x,width in [(-.973,3.063),(2.217,.636)]:
        plinth(x,-.67,width,.864,.056,.51,wood)
        rack(x,-.651,width,[.613,1.017,1.441,1.86],lip,.616)
        for i,h in enumerate([.654,1.058,1.482]):
            n=round(width/.58)
            for j in range(n):
                u=x+width*((j+.5)/n-.5)
                box(straw,u,-.645,h,.537,.48,.036)
                tag(u,-.336,h+.051)
                if i==0:
                    for k in range(3):
                        w.rod(amber,(u-.166+k*.163,-.409,h+.088),(u-.166+k*.163,-.89,h+.286),.063,7)
                        for l in range(3):
                            box(linen,u-.166+k*.163,-.497-.089*l,h+.192+.037*l,.081,.041,.016)
                if i==1:
                    for k in [-1,1]:
                        box(amber,u+k*.123,-.645,h+.13,.219,.324,.229,.053)
                        box(cedar,u+k*.123,-.645,h+.236,.207,.314,.061,.041)
                if i==2:
                    for k in [-1,1]:
                        turned(amber if j%2 else straw,u+k*.125,-.571,h+.024,[(0,.1),(.06,.114),(.127,.051)],7)
    for x in [.781,1.71]:
        box(cedar,x,-.328,1.068,.065,.46,2.)
    for h in [1.,1.171,1.342,1.513]:
        box(linen,-1.97,-1.625,h,1.18,.452,.08)

def senbei():
    for s in [-1,1]:
        x=s*1.617
        plinth(x,-.873,1.758,1.245,.064,.62,wood)
        for i in range(3):
            h=.72+i*.269
            y=-.493-i*.416
            box(black,x,y,h,1.739,.395,.063)
            for j in range(4):
                u=x+(j-1.5)*.402
                box(cedar,u,y,h+.067,.371,.36,.091)
                box(linen,u,y,h+.109,.335,.314,.021)
                for k in [-1,1]:
                    for m in [-1,1]:
                        p=[straw,amber,ecru,rose,leaf,linen][(i+j+s)%6]
                        turned(p,u+k*.082,y+m*.079,h+.125,[(0,.061),(.04,.072),(.086,.047)],7)
                tag(u,y+.199,h+.14)
        for j in range(4):
            u=x+(j-1.5)*.422
            for i in range(3):
                box([red,mat,linen][(i+j)%3],u,-1.92,1.132+i*.135,.383,.36,.129)
                box(linen,u,-1.731,1.132+i*.135,.081,.016,.129)
        box(dark,x,-1.888,1.031,1.81,.47,.076)
        for i in range(3):
            u=x+(i-1)*.418
            w.rod(iron,(u,-.324,1.89),(u,-.324,2.53),.007,4)
            turned(honey,u,-.324,1.732,[(0,.073),(.084,.147),(.165,.075)],8)
            strip(honey,u,-.324,1.705,.096,.124)

def nurimono():
    # Trays, stacked bowls and nested lidded boxes in black and vermilion.
    for x,width,n in [(-2.33,.51,1),(.82,3.366,6)]:
        plinth(x,-.76,width,.969,.064,.364,dark)
        rack(x,-.674,width,[.47,.974,1.47,1.966],wood,.616)
        for i in range(n):
            u=x+width*((i+.5)/n-.5)
            for j in range(3):
                h=.496+j*.5
                p=red if (i+j)%2 else black
                for k in range(3):
                    if (i+j)%3:
                        z=h+.069*k
                        # Keep the gold foil open. A capped cylinder here
                        # would make the mouth of the bowl a solid gold disc.
                        rim=[(0,.068),(.047,.092),(.121,.175),(.154,.193)]
                        if k==2: rim.extend([(.16,.184),(.101,.142),(.052,.062)])
                        turned(p,u,-.534,z,rim,9,caps=k==2)
                        turned(brass,u,-.534,z+.152,[(0,.192),(.009,.196)],9,caps=False)
                    else:
                        box(p,u,-.569,h+.063+k*.108,.367,.323,.105,.032)
                        box(brass,u,-.564,h+.102+k*.108,.37,.328,.009,.032)
                tag(u,-.346,h+.033)
    for i in range(5):
        x=-1.48+i*.758
        w.rod(black,(x,-2.38,1.61),(x,-2.263,1.61),.341,16)
        w.rod(red,(x,-2.26,1.61),(x,-2.25,1.61),.28,16)
        for k in range(5):
            a=k*tau/5
            w.rod(brass,(x,-2.234,1.61),(x+.143*cos(a),-2.234,1.61+.143*sin(a)),.022,4)

def lantern(x,y,base,r,h,p):
    turned(p,x,y,base,[(h*z,r*f) for z,f in [(0,.49),(.092,.831),(.23,.98),(.54,1),(.8,.96),(.94,.76),(1,.46)]],10)
    for z in [base,base+h]:
        w.rod(black,(x,y,z-.024),(x,y,z+.024),r*.558,9)
    for i in range(4):
        z=base+(.25+.165*i)*h
        w.rod(wood,(x,y,z),(x,y,z+.011),r*1.012,10)
    w.rod(iron,(x,y,base+h),(x,y,2.531),.008,4)

def tomoshibi():
    for s in [-1,1]:
        x=s*1.589-.052
        plinth(x,-.713,1.621,.864,.059,.474,dark)
        for k in range(4):
            u=x+(k-1.5)*.364
            h=.729+(k%2)*.214
            lantern(u,-.625,h,.153,.55 if k%2 else .755,red if k%3 else honey)
            tag(u,-.27,.557)
        for j in range(3):
            lantern(x+(j-1)*.457,-1.556,.811,.217,.99,honey if j!=1 else red)
    for k in range(4):
        box(mat,-.105+(k-1.5)*.27,-.223,1.829,.26,.032,.524)
        w.rod(linen,(-.105+(k-1.5)*.27,-.206,1.835),(-.105+(k-1.5)*.27,-.194,1.835),.085,9)

def shokudo():
    plinth(1.264,-.627,2.352,.813,.064,.358,red)
    rack(1.264,-.598,2.352,[.46,.995,1.53,2.065],lip,.693)
    for i in range(3):
        for j in range(4):
            x=.427+.55*j
            z=.493+i*.535
            box(black,x,-.556,z,.498,.491,.035)
            tag(x,-.221,z+.062)
            if (j+i)%2:
                turned(chalk,x,-.563,z+.021,[(0,.072),(.052,.123),(.171,.196),(.187,.203)],12)
                w.rod(amber,(x,-.56,z+.208),(x,-.56,z+.22),.179,11)
                for k in range(3):
                    w.rod(leaf,(x-.071+k*.059,-.479,z+.221),(x-.071+k*.059,-.479,z+.261),.028,6)
                w.rod(linen,(x,-.571,z+.22),(x,-.571,z+.24),.071,8)
            else:
                turned(chalk,x,-.54,z+.021,[(0,.137),(.059,.214)],11)
                for k in range(5):
                    box(amber,x-.118+k*.056,-.474,z+.127,.051,.153,.071,.014)
                turned(leaf,x,-.618,z+.071,[(0,.094),(.101,.07)],7)
                w.rod(red,(x+.106,-.602,z+.089),(x+.106,-.602,z+.168),.042,7)
            w.rod(frost,(x-.201,-.393,z+.418),(x+.201,-.393,z+.418),.014,6)
            strip(frost,x,-.393,z+.394,.402,.121)
    for j in range(3):
        x=-1.518+j*.754
        turned(red,x,-1.65,.424,[(0,.178),(.099,.18)],10)
        w.rod(chrome,(x,-1.65,.055),(x,-1.65,.455),.041)
    plinth(-.732,-2.165,3.632,.57,.053,.85,wood)
    lantern(-1.886,-.535,.851,.327,.897,red)

def kado():
    plinth(-.746,-.571,3.543,.641,.06,.836,tile)
    rack(-.75,-1.527,3.473,[.55,.86,1.17,1.48,1.79,2.1],wood,.38)
    for i in range(5):
        for j in range(16):
            x=-2.279+.204*j
            z=.719+i*.31
            shade=[red,chalk,blue,blue,linen,water,chrome,oxide][(i+j//2)%8]
            box(shade,x,-1.49,z,.193,.178,.263)
            box(white if i!=1 else red,x,-1.395,z+.043,.192,.014,.042)
            box(brass,x,-1.387,z-.027,.071,.008,.021)
    for i in range(9):
        x=-1.526+i*.283
        box([water,red,linen,blue][i%4],x,-.397,1.033,.243,.179,.211)
        box(white,x,-.302,1.074,.231,.012,.043)
    # Rotary pay phone at the left end of the sales counter.
    x=-2.082
    box(oxide,x,-.549,1.164,.354,.312,.48,.041,3)
    box(iron,x,-.385,1.202,.218,.033,.227)
    for i in range(10):
        a=i*tau/10
        u=x+.077*cos(a)
        z=1.202+.077*sin(a)
        w.rod(linen,(u,-.366,z),(u,-.349,z),.017,6)
    w.tube(red,[(x-.196,-.549,1.417),(x-.146,-.549,1.496),(x+.147,-.549,1.496),(x+.196,-.549,1.417)],.038)
    for s in [-1,1]:
        w.rod(oxide,(x+s*.171,-.549,1.409),(x+s*.171,-.549,1.462),.073)
    w.tube(iron,[(x-.167,-.532,1.452),(x-.244,-.543,1.413),(x-.253,-.536,.994),(x-.156,-.543,1.023)],.01,5)
    box(red,-.744,-.235,1.961,3.548,.16,.229)
    box(frost,-.744,-.144,1.868,3.403,.024,.029)
    strip(frost,-.744,-.144,1.84,3.403,.28)
    for j in range(4):
        box(tile,2.391,-.199,.335+j*.507,.252,.06,.495)

def studio(scene):
    scene.world=bpy.data.worlds.new('Cloudy sky')
    scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.16,.184,.23,1)
    scene.render.engine='CYCLES'
    scene.cycles.samples=12
    scene.cycles.use_denoising=True
    scene.render.resolution_x=2432
    scene.render.resolution_y=748
    scene.render.resolution_percentage=100
    def aim(data,point,at):
        ob=bpy.data.objects.new(data.name,data)
        scene.collection.objects.link(ob)
        ob.location=point
        ob.rotation_euler=(Vector(at)-Vector(point)).to_track_quat('-Z','Y').to_euler()
        return ob
    for x in [-7,7]:
        source=bpy.data.lights.new('Street','AREA')
        source.color=(1,.843,.709)
        source.size=9.
        source.energy=1167
        aim(source,(x,5,6.1),(x,0,3))
    cam=bpy.data.cameras.new('Window shopping')
    cam.type='ORTHO'
    cam.ortho_scale=23.23
    scene.camera=aim(cam,(1.57,32,4.1),(0,0,2.821))
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active
                view.region_3d.view_perspective='CAMERA'
                view.shading.color_type='MATERIAL'
                view.overlay.show_overlays=False

def build():
    global w,box,rand
    scene=bpy.context.scene
    assert not scene.objects
    scene.name='街角 • Eight shops'
    scene.unit_settings.system='METRIC'
    view=bpy.context.view_layer
    DEST.mkdir(exist_ok=True,parents=True)
    for index,(key,door) in enumerate(UNITS):
        group=bpy.data.collections.new(key)
        scene.collection.children.link(group)
        view.active_layer_collection=view.layer_collection.children[key]
        w=Workshop(key)
        box=w.box
        rand=Random(198603+index)
        sources.clear()
        palette()
        shop(key,door)
        globals()[key]()
        w.finish('Goods and counters')
        origin=((1.5-index%4)*5.677,0,3.02*(1-index//4))
        for ob in group.objects:
            ob.location=origin
            for f in ob.data.polygons:
                f.use_smooth=True
            ob.data.set_sharp_from_angle(angle=.78)
        view.update()
        bake(key,group,origin,DEST,surface,samples)
        for ob in group.objects:
            bevel=ob.modifiers.new('Soft edges','BEVEL')
            bevel.width=.005
            bevel.segments=2
            bevel.harden_normals=True
    view.active_layer_collection=view.layer_collection
    studio(scene)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Machikado.blend'),compress=True)

if __name__=='__main__':
    build()
