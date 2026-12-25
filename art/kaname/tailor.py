"""Cut and sew the supporter's jacket at full scale. Coordinates in millimetres,
right, up, forward, converted to Blender metres by Panel.vertex."""
from math import sin, cos, pi, exp
import bpy
from mathutils import Vector

# Each pattern carries joint, swatch, roughness. Joint 0 is the upper body,
# -2 the hanging sleeve and 4 the forearm raised from the elbow.
CLOTH = (0, .78, 'a64034')
TRIM = (8, .75, 'a64034')
RIB = (6, .88, 'e7e2d7')
PATCH = (30, .76, 'a64034')
TWILL = (-1, .85, '302a2d')
TAPE = (-1, .51, '958776')
PULL = (-1, .28, 'd6c5ac')
RIM = (34, .33, '543631')
METAL = (34, .23, 'c7af80')


def linear(hex):
    def component(j):
        s = int(hex[j:j+2], 16) / 255
        return ((s+.055)/1.055)**2.4 if s > .04045 else s / 12.92
    return tuple(component(j) for j in [0, 2, 4])


class Panel:
    def __init__(self, name, swatch, joint=0):
        self.name = name
        self.swatch = swatch
        self.joint = joint
        self.points, self.faces, self.colour, self.uv = [], [], [], []

    def vertex(self, p, gain, cut=(0, 0, 0)):
        x, h, f = p
        self.points.append(Vector((x, -f, h))*.001)
        self.colour.append(tuple(c*gain for c in linear(self.swatch[2])))
        self.uv.append(cut)

    def close(self, width, capped=False, loop=False):
        n = len(self.points)
        for j in range(0, n if loop else n-width, width):
            for k in range(width):
                a, b = j+k, j+(k+1)%width
                self.faces.append((a, b, (b+width)%n, (a+width)%n))
        if capped:
            self.faces += [tuple(reversed(range(width))), tuple(range(n-width, n))]
        return self

    def link(self, group):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        mesh.polygons.foreach_set('use_smooth', [True]*len(mesh.polygons))
        mat = bpy.data.materials.get(self.swatch[2]) or bpy.data.materials.new(self.swatch[2])
        mat.diffuse_color = (*linear(self.swatch[2]), 1)
        mat.roughness = self.swatch[1]
        mesh.materials.append(mat)
        mesh.color_attributes.new(name='Cloth', type='FLOAT_COLOR', domain='POINT').data.foreach_set(
            'color', [v for rgb in self.colour for v in (*rgb, 1.)])
        mesh.attributes.new(name='Cut', type='FLOAT_VECTOR', domain='POINT').data.foreach_set(
            'vector', [v for item in self.uv for v in item])
        obj = bpy.data.objects.new(self.name, mesh)
        group.objects.link(obj)
        obj['joint'], obj['swatch'] = self.joint, self.swatch[0]
        return obj


def sweep(name, swatch, points, width, depth, axis=(0, 0, 1), sides=6, loop=False, joint=0):
    # Front-facing welt with a rolled edge. Along the arms of the
    # spectacles the section ends turn with the temple.
    ob = Panel(name, swatch, joint)
    points = [Vector(p) for p in points]
    n = len(points)
    for i, p in enumerate(points):
        tangent = points[(i+1)%n if loop else min(i+1, n-1)] - points[i-1 if loop or i > 0 else i]
        side = tangent.cross(Vector(axis)).normalized()
        up = tangent.cross(side).normalized()
        factor = 1 if loop or 0 < i < n-1 else .67
        for j in range(sides):
            a = 2*pi*j/sides
            v = p + factor*(width*side*cos(a) + depth*up*sin(a))
            ob.vertex(v, .83-.17*sin(a), (.5+.5*cos(a), i/(n-1), -sin(a)))
    return ob.close(sides, not loop, loop)


# A dense set of rings at the elastic hem and rib knit, spaced more widely
# over the chest. At each ring interpolate width and front/back depth.
BODY = [
    (836,175,120,0,.52), (840,180,124,0,.92), (850,179,123,0,.86),
    (864,178,124,0,.92), (869,180,125,0,.60), (873,185,130,0,.51),
    (883,199,139,0,.84), (900,204,144,0,.98), (924,200,145,0,1),
    (948,185,136,0,.92), (961,182,135,0,.89), (982,184,140,0,1),
    (1007,180,137,0,.97), (1044,171,129,0,.93), (1069,173,133,0,1),
    (1097,174,131,1,.89), (1121,177,132,4,.91), (1150,184,135,6,.97),
    (1194,190,132,6,1), (1219,194,133,4,.99), (1243,198,133,1,.97), (1269,198,132,-1,.99), (1294,196,129,-3,1), (1329,196,118,-5,.98),
    (1353,188,106,-9,.95), (1378,178,95,-9,.91),
    (1394,151,81,-7,.86), (1410,107,74,-3,.81), (1420,87,70,0,.52)
]


def pleat(h, a):
    # Folds rise diagonally from the pocket ends. A second family gathers
    # at the elastic waist and a third follows the raised shoulder.
    def tuck(offset, scale):
        t = offset / scale
        return t * exp(-t*t)
    waist = exp(-((h-902)/90)**2)
    u = sin(a)
    fall = .28+.72*abs(u)**.64
    wave = 23*tuck(h-965+u*72, 32) + 22*tuck(h-1056-abs(u)*64, 29)
    # Flatten the nylon directly over the pocket. Throw its remaining
    # length into a deep fold from the lower bartack to the zip tape.
    wave -= 16*tuck(h-890-94*abs(u)+9*u, 23)*sin(2*a)**2
    wave += 20*tuck(h-950-127*abs(u)+22*u, 30)*sin(2*a)**2
    # The sleeve on the waving side lifts the white stripe. Pull
    # diagonally across the chest from the zip to the higher armhole.
    # On the opposite side the elbow pushes the cloth back into the
    # pocket. Turn this surplus length into a second, lower pleat.
    wave+=(20+6*u)*tuck(h-1306-81*u,29)*abs(u)
    if u>0:
        wave+=u*(27*tuck(h-1111-165*u,34)-23*tuck(h-1194-131*u,32))
        wave+=23*tuck(h-1040-217*u,37)*sin(2*a)**2
    else:
        wave+=sin(2*a)**2*(29*tuck(h-1114+118*u,32)-26*tuck(h-1182+73*u,27))
    wave+=exp(-((h-1034)/160)**2)*(4*sin(8*a+.008*h)+3*sin(11*a-.016*h))
    return fall*wave + waist*(8.1*sin(12*a+.012*h)+4.2*sin(9*a-.041*h))


def drape(row, a):
    h,w,d,z,shade = row
    u, v = sin(a), cos(a)
    t = 0 if h < 870 else pleat(h,a)
    # Keep a little room along the open side of each pocket. Drag the
    # mouth forward as the hand turns into the inside of the jacket.
    if v>0:
        # The folded edge of each patch pocket is stiffer than the
        # front. Stretch it over the hand that rests on the left hip.
        grip=exp(-((h-996)/115)**2-((abs(u)-.65)/.14)**2)
        t*=1-.45*grip
        t+=10*exp(-((h-976)/89)**2-((u+.65)/.21)**2)
    waist = exp(-((h-924)/122)**2)
    shoulder = exp(-((h-1307)/118)**2)
    # Shorten the waving side from hem to armhole. The zipper flexes
    # with the elastic, ending on the original slider centre line.
    shift=9*exp(-((h-991)/151)**2)*sin((h-918)/64)
    # Lift the grain with the waving shoulder. A raised arm pulls
    # the whole side up from the hem, leaving the zip in place.
    h += (11*waist+6*shoulder)*sin(3*a) + (23*shoulder+27*waist)*u
    h += 24*u*exp(-((h-1150)/127)**2)
    x = (w+t)*u+shift*v
    f = z+(d+t)*v
    shade *= (1-.58*u**6*min(1,max(0,(1360-h)/123))) * max(.48,1+t*.021)
    if v > 0:
        shade *= 1-.65*exp(-((h-1472)**2+x**2)/23200)
    return (x,h,f), shade


BODY_ANGLES = [a-.23*sin(a) for a in (2*pi*j/30 for j in range(30))]


def shell():
    coat = Panel('Windbreaker • elastic gathers and shoulder folds', CLOTH)
    # Resolve two extra bias folds with the same crowd allocation.
    # Concentrate the grain on the front where the nylon gathers.
    for row in BODY:
        for a in BODY_ANGLES:
            p, shade = drape(row,a)
            coat.vertex(p, shade, (.5+.5*sin(a), (1420-row[0])/584, cos(a)))
    yield coat.close(len(BODY_ANGLES), True)
    # Carry the ribbed shirt over the inside edge of the nylon shell.
    # Turn back into the throat to cover the gap when the head tilts.
    binding = Panel('Jersey • turned rib binding', RIB)
    for i,(h,w,d,z,light) in enumerate([(1417,79,74,11,.53),(1433,68,65,12,.66),
                                        (1436,65,62,12,.78),(1432,51,50,10,.42)]):
        for j in range(16):
            a = 2*pi*j/16
            u,v = sin(a),cos(a)
            p = (w*u,h-12*max(0,v)**2+3*u,z+d*v+3*max(0,v))
            binding.vertex(p, light, (.5+.5*u, 1-i/3, v))
    yield binding.close(16)
    # Attach the zip to the exact vertices along the folded centre front.
    # Work in strips with separate edge normals so the thin line survives
    # from both kerbs. The opening above it meets the knitted T-shirt.
    stop = next(i for i,r in enumerate(BODY) if r[0]==1294)
    zipline = [drape(row, 0)[0] for row in BODY[:stop+1]]
    _,_,z = zipline[-1]
    zipline.append((0,1309,z-5))
    # One folded nylon facing with two returns. A recessed black tape
    # lies between the plies. Use a common cross-section for the returns
    # to keep every spectator in the same 16-bit pedestrian batch.
    facing=Panel('Turned zip facing',TRIM)
    for x,y,z in zipline:
        for dx,lift,shade in ((-13,-1,.61),(-10,5,.85),(-6,6,.97),(-5,1,.3),
                              (5,1,.3),(6,6,.97),(10,5,.85),(13,-1,.61)):
            facing.vertex((x+dx,y,z+lift),shade,(dx/26+.5,(1309-y)/473,1))
    yield facing.close(8)
    yield sweep('Zip tape',TWILL,[(x,y,f+2) for x,y,f in zipline],5.5,1.6,sides=4)
    # Alternate the direction of the tooth crowns to break the long
    # polished highlight under a passing light. Tie each to the tape.
    teeth=Panel('Interlocking zip teeth',TAPE)
    index=0
    for j,y in enumerate(range(844,1293,10)):
        while zipline[index+1][1]<y:
            index+=1
        p,q=zipline[index:index+2]
        x,h,z=Vector(p).lerp(Vector(q),(y-p[1])/(q[1]-p[1]))
        shift=1 if j%2 else -1
        k=len(teeth.points)
        for dx,lift,rise,gain in ((-3,3,-2,.56),(3,3,-2,.76),(shift,6,3,1)):
            teeth.vertex((x+shift+dx,h+rise,z+lift),gain)
        teeth.faces.append((k,k+1,k+2))
    yield teeth
    z = zipline[-1][2]
    yield sweep('Nickel slider', PULL, [(0,1293,z+8),(0,1297,z+8),(0,1304,z+8),(0,1311,z+8)],7,4)
    yield sweep('Slider ring', PULL, [(-3,1304,z+10),(-4,1297,z+16),(-6,1273,z+24),
                                      (2,1272,z+24),(5,1296,z+16),(3,1304,z+10)], 1.8,1.7)
    for side in (-1,1):
        # Two bias-cut pocket welts. Follow the same rings as the shell.
        pocket = [drape(r, side*(.809-.00148*(r[0]-924)))[0] for r in BODY[7:16]]
        for name,swatch,radius,lift in [('Pocket opening',TWILL,12,0),('Folded pocket welt',TRIM,10,4)]:
            yield sweep(name, swatch, [(x+side*lift,y,f+lift) for x,y,f in pocket], radius, 4.8, sides=4)
        lapel = [(side*5,1303,119),(side*24,1334,111),(side*43,1368,95),
                 (side*55,1393,89),(side*66,1412,76),(side*77,1425,53)]
        yield sweep('Folded collar piping', TAPE,lapel,2.2,2.2,sides=4)


def armhole(vertical, depth):
    """Locate a point on the draped torso along the curved armhole."""
    # Shorten the front under the clavicle. At the back let the edge
    # run farther around the arm to make room for the shoulder blade.
    h=1300+103*vertical + 8*depth
    a=pi/2-.74*depth+.035*depth**2
    # Use the same rings and front bias as shell(). Interpolating
    # after draping holds the piping against the faceted cloth.
    i=next(k for k,b in enumerate(BODY_ANGLES) if b>a)
    j=next(k for k,b in enumerate(BODY) if b[0]>h)
    lo,hi=BODY_ANGLES[i-1:i+1]
    p,q=BODY[j-1:j+1]
    def sample(row):
        return Vector(drape(row,lo)[0]).lerp(Vector(drape(row,hi)[0]),(a-lo)/(hi-lo))
    return sample(p).lerp(sample(q),(h-p[0])/(q[0]-p[0]))


def waving_arm():
    """Windbreaker from the waving elbow over the shoulder to the yoke.

    Each column is one line on the bias of the nylon. The underarm
    column is shorter and pleated. The outside stretches almost taut.
    """
    sleeve=Panel('Waving arm • rolled armhole seam',PATCH)
    along=Vector((-.61,.61,-.51)).normalized()
    side=Vector((1,1,0)).normalized()
    front=side.cross(along)
    # Sections perpendicular to the upper arm. The small ones remain
    # inside the flexing forearm as it turns around the elbow pivot.
    n=24
    elbow=[(335,1187,151,16,17,.64,1),(326,1196,143,33,36,.78,.96),
           (315,1206,135,44,47,.88,.915),(304,1217,125,50,54,.97,.87),
           (290,1230,113,53,56,.97,.82)]
    for x,y,z,w,d,shade,t in elbow:
        for j in range(n):
            a=2*pi*j/n
            u,v=sin(a),cos(a)
            p=Vector((x,y,z))+side*(w*u)+front*(d*v)
            sleeve.vertex(p,shade*(.86+.14*u),(.5+.5*u,t,3))
    # At the join, roll the allowance over a short valley and lay down
    # a narrow stitch line. The final ring turns into the body, leaving
    # no shoulder cap protruding across the grain of the chest.
    sections=[(1-i/14,0,1) for i in range(14)]
    sections+=[(.053,.7,.7),(.045,1.4,1.25),(.036,2.3,1),(.023,2.8,1),
               (.009,1,.57),(0,-.5,.54),(-.03,-8,.44)]
    for t,height,tone in sections:
        for j in range(n):
            a=2*pi*j/n
            u,v=sin(a),cos(a)
            # Turn the shoulder ring towards the side of the chest.
            high=.8660254*u+.5*v
            deep=.8660254*v-.5*u
            outside=.5+.5*high
            seam=armhole(high,deep)
            end=Vector((277,1243,101))+side*(55*u)+front*(59*v)
            start=seam+Vector((29+39*outside,-11-13*outside,14+12*deep))
            middle=end+along*(23+64*outside)+Vector((0,0,9*deep))
            s=1-t
            p=s**3*seam+3*t*s*s*start+3*s*t*t*middle+t**3*end
            # Draw the underarm gathers diagonally up the sleeve,
            # opening the outer fold towards the elbow.
            radial=side*u+front*v
            axial=Vector((.48*high,high,deep)).normalized()
            out=axial.lerp(radial,t).normalized()
            pinch=(t-.41-.29*deep+.19*high)/.093
            bias=(t-.69+.25*deep+.12*high)/.115
            pleat=(t-.34-.17*high-.15*deep)/.15
            fold=(.99-.65*outside)*(18*pinch*exp(-pinch**2)-22*bias*exp(-bias**2))
            fold-=11*pleat*exp(-pleat**2)*outside
            fold+=2.4*sin(a*6+3*t)+1.8*cos(a*4-7*t)
            fold*=max(0,min(1,8*t-.4,5-5*t))
            p+=out*(height+fold)
            # Allowance is buried just inside the shell. Keep the
            # material coordinates in range at the folded end.
            if t<0:
                p.x-=8
            shade=(.78+.22*high)*tone*max(.48,1+.044*fold)
            # The shoulder must travel with the chest and the elbow
            # must track the whole forearm. The third channel is free
            # here as the stripe uses the height of the fitted sleeve.
            # Carry the weight above 2 to distinguish it from the
            # sine and cosine coordinates on the fallback pattern.
            anchor=max(0,min(1,(seam.x-135)/123))
            anchor=anchor**2*(3-2*anchor)
            travel=min(1,max(0,t*1.02))**1.14
            lift=anchor*(1-travel)+travel
            sleeve.vertex(p,shade,(.5+.5*u,.77*max(0,t),2+lift))
    return sleeve.close(n)


def sleeves():
    # Cuffed sleeve hanging from the shoulder, bunched arm under the
    # waving elbow, then the flexing forearm. The shoulder gusset is set
    # separately from the cuff so that the joints never stretch the tape.
    left = [
        (846,-194,68,43,49,.54),(851,-194,68,46,51,.88),(872,-194,64,46,52,.95),
        (881,-194,63,46,53,.67),(885,-194,63,50,55,.58),(896,-194,61,55,60,.92),
        (912,-194,55,56,62,1),(937,-194,45,54,60,.96),(965,-194,36,53,58,.99),
        (1004,-194,23,51,57,.96),(1040,-194,6,51,59,.98),(1062,-194,0,50,58,.94),
        (1073,-194,0,50,58,.93),(1087,-194,-3,52,59,.96),(1113,-194,-9,53,61,.99),
        (1140,-194,-14,53,60,.97),(1177,-194,-13,53,62,.99),
        (1203,-193,-13,54,63,.99),(1227,-191,-12,56,64,1),
        (1250,-187,-11,61,69,.97),(1278,-181,-11,66,74,.99),(1314,-175,-9,70,79,1),
        (1331,-171,-8,70,80,1),(1346,-165,-7,68,78,1),
        (1362,-158,-6,64,73,1),(1376,-149,-4,58,65,.96),(1388,-137,-3,48,53,.93),
        (1396,-121,-3,31,36,.9)]
    yield waving_arm()
    raised = [
        (1168,316,137,14,17,.69),(1179,317,139,33,37,.86),(1193,317,142,44,48,.95),
        (1210,318,146,47,51,.98),(1229,319,151,48,54,.97),(1247,321,156,48,55,.94),
        (1264,322,162,49,56,.98),(1281,322,168,50,57,.98),(1291,322,170,51,57,.99),
        (1302,322,173,51,56,.99),(1326,322,181,48,53,.96),
        (1349,321,188,47,52,.94),(1361,321,191,48,54,.95),
        (1372,320,195,51,56,.96),(1388,319,198,54,58,.93),
        (1400,318,202,53,57,.97),(1410,318,205,49,54,.84),(1415,318,206,46,51,.55),
        (1420,318,209,44,48,.97),(1437,318,214,40,43,.93),(1441,318,215,39,42,.65),
        (1443,318,215,34,37,.4)]
    for name, data, joint, mat in [('Relaxed sleeve',left,-2,PATCH),('Flag sleeve',raised,4,TRIM)]:
        ob = Panel(name, mat, joint)
        # Resolve the bias folds and both rolls of the elastic cuffs.
        sides=22
        rows=[]
        for i, (y,x,z,w,d,shade) in enumerate(data):
            row=[]
            for j in range(sides):
                a = 2*pi*j/sides
                k = sin(3*a+.048*y)*cos(a-.03*y)
                knit = joint == -2 and y <= 881 or joint==4 and y >= 1415
                f = .3 if knit or i==0 or i==len(data)-1 else 1.
                # Overlapping bias folds compress at the inner elbow.
                # Their crest runs across each sleeve instead of forming
                # a horizontal ring. Leave the ribbing free of bunching.
                u,v=sin(a),cos(a)
                if joint==4:
                    line=(y-1282-41*u+13*v)/20
                    shear=6*u-9*v
                else:
                    line=(y-1267-53*v-12*u)/24
                    shear=12*v+9*u
                tuck=21*line*exp(-line*line)
                if joint==4:
                    # Gather under the narrow cuff, opening towards the
                    # thumb. Break up the folds around the flexed forearm
                    # and keep the outside of the elbow smoothly rounded.
                    t=(y-1342+31*u+20*v)/19
                    tuck-=19*t*exp(-t*t)
                    b=(y-1242+19*u-24*v)/16
                    tuck+=16*b*exp(-b*b)*(.7-.31*u)
                    tuck+=exp(-((y-1396)/33)**2)*(5*cos(6*a+.023*y)+3*sin(4*a))
                    # Roll the excess nylon down off the elasticated
                    # cuff. A narrower valley shadows the turn beneath.
                    roll=(y-1374-15*u+24*v)/17
                    tuck+=(9*exp(-roll*roll)-8*exp(-((roll+1)/.72)**2))*max(0,.64+.36*v)
                    f*=max(0,min(1,(y-1188)/60))
                else:
                    # The sleeve bends back towards the hip pocket.
                    # Keep the point of the elbow continuous and let
                    # two short folds meet on the inside of the bend.
                    pinch=max(0,.68-.2*u+.36*v)
                    t=(y-1080+41*v-7*u)/23
                    b=(y-1027-39*v+8*u)/29
                    tuck+=pinch*(24*t*exp(-t*t)-20*b*exp(-b*b))
                    cuff=(y-915+17*u-25*v)/24
                    tuck-=21*cuff*exp(-cuff*cuff)
                    stack=(y-960-19*u+24*v)/23
                    tuck+=24*stack*exp(-stack*stack)*max(0,.57-.43*u)
                    dart=(y-1171-50*v+16*u)/28
                    tuck+=19*dart*exp(-dart*dart)*(.6-.45*u)
                crown=max(0,min(1,(y-1318)/71)) if joint!=4 else 0
                ease=(1-.84*crown)*f
                fold=ease*(1.8*k+1.9*cos(5*a-.031*y)+tuck)
                fly=ease*(shear+2*sin(2*a+.07*y))
                # Pull the free arm out of the armpit, turning the
                # upper third of its seam gently over the sleeve head.
                roll=exp(-((y-1357)/74)**2) if joint==-2 else 0
                crown=roll*max(0,-u)
                head=exp(-((y-1300)/71)**2) if joint==-2 else 0
                if joint==-2:
                    dart=(y-1262-39*v+14*u)/26
                    fold+=head*(2.7*cos(4*a-.017*y)-11*dart*exp(-dart**2))
                    w0=w-5*head
                    d0=d-3*head
                else:
                    # Lengthwise tension towards the elastic cuff.
                    # Fold the material back under the last ridge.
                    ease=exp(-((y-1373)/47)**2)*f
                    fold+=ease*(2.8*sin(a*7+y*.014)+1.8*cos(a*4-.042*y))
                    wrist=exp(-((y-1400)/13)**2)
                    w0=w-4*wrist
                    d0=d-2*wrist
                v=Vector((x+7*roll+(w0+fold)*u,
                          y+fly-7*roll-12*crown,z+12*roll+(d0+fold)*v))
                ao = 1-max(0,-(1 if x>0 else -1)*sin(a))*(.18 if joint==4 else .45)
                uv=(.5+.5*sin(a),1-(y-data[0][0])/(data[-1][0]-data[0][0]),cos(a))
                row.append((v,uv))
                ob.vertex(v,shade*ao*max(.46,1+.033*fold),uv)
            rows.append(row)
        yield ob.close(sides,True)
        yield sleeve_join(rows,joint,mat)
        yield wrist_rib(rows,joint,mat)


def sleeve_join(rows,joint,mat):
    """A flat-felled seam rolled from elastic cuff to elbow or shoulder."""
    ob=Panel('Forearm • folded seam' if joint==4 else 'Sleeve • folded seam',mat,joint)
    n=len(rows[0])
    lo,hi=(1,len(rows)-4) if joint==4 else (3,len(rows)-1)
    for i in range(lo,hi):
        # A seam follows the twist of the sleeve and falls back under
        # the thumb. Carry the opposite thread around the sleeve head.
        t=(i-lo)/(hi-lo)
        angle=.77-.32*t+.12*sin(2*pi*t) if joint==4 else -.74-.27*sin(1.4*pi*t)-.73*t**4
        k=(n*angle/(2*pi))%n
        j=int(k)
        a,uv=rows[i][j]
        b,uv1=rows[i][(j+1)%n]
        across=(b-a).normalized()
        outer=across.cross(rows[i+1][j][0]-rows[i-1][j][0]).normalized()
        centre=a.lerp(b,k-j)
        coords=tuple(q+(r-q)*(k-j) for q,r in zip(uv,uv1))
        taper=min(1,i-lo,hi-1-i)
        for dx,rise,shade in ((-6,-1,.6),(-4,1.4,.63),(-2,2,.91),(-1,2,1.25),
                              (0,1.9,.86),(4,.7,.77),(5,-1,.41)):
            ob.vertex(centre+across*dx+outer*((rise+1)*taper-1),shade,coords)
        if i>lo:
            for j in range(len(ob.points)-14,len(ob.points)-8):
                ob.faces.append((j,j+1,j+8,j+7))
    return ob


def wrist_rib(rows,joint,mat):
    """Fold both open edges of a rib cuff and carry a fine topstitch."""
    ob=Panel('Wrist • twin rolled binding',mat,joint)
    first,last=(-4,-2) if joint==4 else (1,3)
    n=len(rows[0])
    for i in (first,last):
        row=rows[i]
        middle=sum((p for p,_ in row),Vector())/n
        for dy,rise,shade in ((-3,-.7,.52),(-1.1,1.45,.68),(.6,1.85,1.17),(1.7,1,.89),(3,-.8,.62)):
            for j,(p,uv) in enumerate(row):
                along=(rows[i+1][j][0]-rows[i-1][j][0]).normalized()
                outward=(p-middle).normalized()
                ob.vertex(p+along*dy+outward*rise,shade,uv)
        first_point=len(ob.points)-5*n
        for i in range(first_point,first_point+4*n,n):
            for j in range(n):
                a,b=i+j,i+(j+1)%n
                ob.faces.append((a,b,b+n,a+n))
    return ob


def frames():
    # Squared tortoiseshell brow with a narrow metal bridge and temples
    # tucked behind both ears. Fitted to the existing portrait and cap.
    for s in (-1,1):
        rim = [(s*x,y,z) for x,y,z in [
            (8,1585,129),(14,1589,128),(30,1591,127),(52,1591,121),(62,1589,115),
            (65,1586,113),(64,1573,113),(61,1562,115),(54,1557,118),
            (37,1554,122),(24,1554,125),(16,1557,128),(11,1565,130),(8,1577,130)]]
        yield sweep('Windsor rim',RIM,rim,2.1,2.8,loop=True)
        yield sweep('Brow',RIM,rim[:6],2.9,3.1,sides=5)
        yield sweep('Temple',RIM,[(s*x,y,z) for x,y,z in [(62,1583,114),(71,1583,110),
                    (78,1582,92),(83,1581,52),(84,1581,16),(84,1574,5),(83,1553,-4)]],2,2.6,(0,1,0))
        yield sweep('Hinge', METAL,[(s*x,1583,z) for x,z in [(70,111),(73,106),(76,99)]], 3.3,3.1,(0,1,0))
    yield sweep('Bridge', METAL,[(-10,1581,129),(-6,1583,131),(0,1584,132),(6,1583,131),(10,1581,129)],1.8,2.3)


def garment():
    yield from shell()
    yield from sleeves()
    yield from frames()
