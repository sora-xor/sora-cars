"""Late Showa commuters. Blender pattern pieces fitted to the Period City gait.

Call build(collection, 'salaryman' | 'office' | 'trench') in Blender.
Append '-rain' for a stationary right arm holding the umbrella. Dimensions
below are in millimetres in the walker's (across, up, forward) rest frame.
The export contract uses metric Z-up meshes and a POINT Pattern attribute.
"""
from math import asin, cos, exp, pi, sin, tanh, tau
import bpy
from mathutils import Vector

X, H, F = (Vector(v) for v in ((1, 0, 0), (0, 1, 0), (0, 0, 1)))


def point(x, h, f):
    return Vector((x, h, f))


def mix(a, b, t):
    return a + (b - a) * t


def ease_sleeve(rings, start, side, held, style):
    """Drape a fitted sleeve between the fixed wrist and the sleeve head.

    The fabric lost to a fold returns as the crest above its crease.
    Work from one family of creases across the grain so that a side seam,
    cuff or shoulder can interrupt a fold without leaving a circular bulge.
    """
    if style!='yukata':
        # Keep the cuff sections unchanged, including their positions on
        # the bent arm. Resolve the short diagonal folds around the elbow.
        fine=[]
        for i,(lo,hi) in enumerate(zip(rings,rings[1:])):
            fine.append(lo)
            if i<=start:
                continue
            span=sum(b.y-a.y for (a,_),(b,_) in zip(lo,hi))/len(lo)
            h=sum(p.y for p,_ in lo)/len(lo)
            if (not held and 889<h<1150 and span>10) or (1150<h<1320 and span>13):
                fine.append([(p.lerp(q,.5),tuple((u+v)*.5 for u,v in zip(st,uv)))
                             for (p,st),(q,uv) in zip(lo,hi)])
        rings[:]=fine+[rings[-1]]
        press_sleeve(rings,start,side,held,style)
    # Ease the length either side of each pattern section. Weight adjacent
    # stations by thread length to retain the characteristic overhang of a
    # pressed fold. Do not shift any sewn-on cuff or umbrella grip.
    for _ in range(2):
        src=rings[:]
        for i in range(start+1,len(src)-1):
            row=[]
            for j,(p,uv) in enumerate(src[i]):
                lo,hi=src[i-1][j][0],src[i+1][j][0]
                a,b=(p-lo).length,(p-hi).length
                mid=lo.lerp(hi,a/max(.001,a+b))
                row.append((p.lerp(mid,.26 if held or style=='yukata' else .18),uv))
            rings[i]=row


def press_sleeve(rings,start,side,held,style):
    """Project the elbow fan, forearm stack and sleeve-head pull in mm."""
    # Fit at the crook, depth and half-width of a fold, height offset,
    # and how much spare length gathers above the cuff.
    fit,depth,width,offset,stack={
        'denim':(.19,13,19,6,.84),
        'poplin':(.21,14,16,-8,1.12),
        'wool':(.16,11,22,1,.9),
        'suit':(.16,7,23,14,.22),
        'trench':(.18,10,22,12,.57),
    }[style]

    def roll(t):
        # A long convex face and a shorter shadowed return underneath.
        return .88*exp(-((t-.45)/1.16)**2)-.81*exp(-((t+.64)/.55)**2)

    for i,row in enumerate(rings[start+1:-1],start+1):
        centre=sum((p for p,_ in row),Vector())/len(row)
        h=centre.y
        loose=min(1,(i-start)/(7 if held else 4))
        elbow=exp(-((h-1073)/109)**2)
        high=exp(-((h-1226)/105)**2)
        cap=exp(-((h-1345)/76)**2)
        fit_here=fit*loose*(elbow+.58*high)
        for j,(p,_) in enumerate(row):
            a=side*tau*j/len(row)
            u,v=sin(a),cos(a)
            radial=p-centre
            # Stagger the crooks and rotate the outer valley slightly
            # around the left forearm. Keep the back of the elbow taut.
            y=h-offset+side*(5+9*v)
            outer=max(0,.56+.44*u)
            front=max(0,.57+.43*v)
            drape=0
            if not held:
                # Three converging pleats around the inside of the elbow.
                # The upper fold reaches diagonally towards the triceps.
                # The lower two settle over each other above the cuff.
                upper=(y-1122+46*v-19*u)/width
                lower=(y-1028-25*v+16*u)/(width*.92)
                inner=(y-1061+11*u+17*u*u)/(width*.83)
                drape=outer*(.75+.48*v)*(roll(upper)+.92*roll(lower))
                drape+=front**5*roll(inner)
                # The forearm has excess cloth on the outer side. Lead
                # the lowest break into the buttoned corner of the cuff.
                turn=(y-956-39*v+12*u*v-12*u)/width
                edge=(y-924+21*v-4*u)/(width*.91)
                drape+=stack*outer*(1.22*roll(turn)+.84*roll(edge))
                drape+=stack*.32*exp(-((h-927)/57)**2)*cos(a*6+.027*y)
            # A single lengthwise pull along the underarm splits into
            # two folds near the sleeve head. Lighter cloth can turn more
            # sharply where the armscye meets the front of the shoulder.
            bias=(y-1210-96*v+13*u)/(width*1.3)
            draw=(y-1259+72*v+12*u)/width
            drape+=outer*(.89*roll(bias)-.61*roll(draw))*high
            crest=(a-1.23-.0027*(h-1258)-.07*side)
            groove=exp(-24*(1-cos(crest)))
            drape+=(.38*exp(-11*(1-cos(crest-.46)))-.56*groove)*exp(-((h-1280)/93)**2)
            # Shoulder easing dies at the join under the armhole tape.
            t=min(1,max(0,(h-1190)/199))
            seam=-.54+.62*t+1.29*t**4
            drape-=.49*exp(-((h-1310)/58)**2-100*(1-cos(a-seam)))
            if style in ('wool','denim'):
                # Shape the cap over the deltoid. Ease out fullness at
                # the front of the upper arm and draw the back towards
                # the shoulder blade. Keep the grip and glove fixed.
                rise=exp(-((h-1317)/73)**2)
                taper=exp(-((h-1199)/75)**2)
                tuck=exp(-((h-1359)/55)**2)
                # The knitted cap still needs to carry the cable over
                # the deltoid. Take the ease from its front and back,
                # preserving the drop at the outer edge of the pad.
                ease=1-.85*max(0,u)**2 if style=='wool' else 1
                p.x-=side*ease*(taper*(3+4*u)+rise*(4+3*u)+tuck*4)
                # Turn the front allowance back into the chest behind
                # the seam. An exposed convex patch makes the sewn-in
                # sleeve look like a separate pad when seen from ahead.
                inside=min(1,max(0,2.3*(seam-u+.08)))
                p.z-=rise*(4+3*v)+tuck*(1+5*v)+tuck*inside*max(0,v)*10
                p.y-=rise*(8*max(0,u)+3*v)+tuck*inside*4
                # The two tension folds radiate from the front notch.
                # A stiff jacket buckles more sharply than a knit.
                spread=1 if style=='denim' else .74
                draw=(y-1282+54*u+31*v+6*side)/18
                lip=(y-1327+37*u+30*v)/15
                drape+=spread*front**3*rise*(1.03*roll(draw)-.93*roll(lip))
                drape-=.67*rise*exp(-36*(1-cos(a-.41-.002*(h-1300))))
            # Reserve room inside the bend for the slanted grip sections.
            if held:
                drape*=min(1,max(0,(h-1148)/47))
            gain=loose*depth*tanh(drape)
            p-=fit_here*radial
            p+=radial.normalized()*gain
            p.x-=side*fit_here*14
            p.y-=.3*gain
            p.z+=4*cap-fit_here*(19+8*v)


def set_in(cut,rings,side,ground,thread,felled=False):
    """Press the armhole seam onto the front of the sleeve cap.

    Curve the join towards the shoulder point as the armhole narrows.
    Interpolate on the finished pattern so the facing shares its motion.
    """
    prev=None
    width=len(rings[0])
    # The blouson has a broader lap with two rows of topstitching.
    section=((-8,-1),(-6,1.5),(-5,2.6),(-3.8,2.6),(1,2.1),
             (3,2.4),(4.2,2.4),(6,.8),(7,-1)) if felled else (
             (-6,-1),(-4,1.2),(-2,2.1),(-.9,2.1),(1.2,1.8),(3,.3),(4,-1))
    for i in range(1,len(rings)-2):
        row=rings[i]
        h=sum(p.y for p,_ in row)/width
        if not 1190<h<1389:
            continue
        t=(h-1190)/199
        a=side*(-.54+.62*t+1.29*t**4)
        k=a*width/tau % width
        j=int(k)
        p,a0=row[j]
        q,a1=row[(j+1)%width]
        point=p.lerp(q,k-j)
        uv=tuple(mix(x,y,k-j) for x,y in zip(a0,a1))
        across=(q-p).normalized()
        up=rings[i+1][j][0]-rings[i-1][j][0]
        outward=across.cross(up).normalized()
        taper=min(1,t*8,(1-t)*12)
        ids=[cut.v(point+across*x+outward*((lift+2)*taper-2),
                   (uv[0]+.005*x*uv[2],uv[1],uv[2]))
             for x,lift in section]
        if prev:
            for j in range(len(ids)-1):
                cut.face(thread if j==2 or (felled and j==5) else ground,(prev[j],prev[j+1],ids[j+1],ids[j]))
        prev=ids


def sleeve_seam(cut,rings,side,ground,thread,start):
    """Flat-felled back seam following the finished arm, in millimetres."""
    width=len(rings[0])
    prev=None
    for i in range(start,len(rings)-3):
        row=rings[i]
        t=(i-start)/(len(rings)-3-start)
        # The join runs behind the outer elbow. Draw it forward again
        # as it enters the head so that the seam curves with the arm.
        k=(2.29+.18*sin(pi*t)-.35*t**3)*side*width/tau % width
        j=int(k)
        a,uv=row[j]
        b,uv2=row[(j+1)%width]
        across=(b-a).normalized()
        up=rings[i+1][j][0]-rings[i-1][j][0]
        outward=across.cross(up).normalized()
        p=a.lerp(b,k-j)
        pattern=tuple(mix(x,y,k-j) for x,y in zip(uv,uv2))
        # Seat the folded edge just inside the ground. Its raised lip
        # takes the light and the thread lies down in the shallow welt.
        ids=[cut.v(p+across*x+outward*h,(pattern[0]+.005*x*pattern[2],pattern[1],pattern[2]))
             for x,h in ((-5,-.7),(-4,.7),(-2.7,1.2),(-1.85,1.1),(2.5,.9),(4,-.6))]
        if prev:
            for j in range(len(ids)-1):
                cut.face(thread if j==2 else ground,(prev[j],prev[j+1],ids[j+1],ids[j]))
        prev=ids


def turn_down(cut, cloth, thread, front, style):
    """Continuous stand, fold, facing and return of a turned shirt collar.

    Each station sets the angle on the neckline and a point along the
    free edge. The front stations control the shape of the two tips.
    """
    denim = style == 'denim'
    if denim:
        edge = [(.29,32,1387,105),(.38,50,1359,113),(.55,80,1328,122),
                (.63,84,1326,122),(.75,89,1336,114),(.92,105,1362,89),
                (1.14,117,1384,68)]
    elif style == 'round':
        edge = [(.12,13,1409,96),(.19,28,1385,108),(.31,44,1362,119),
                (.46,59,1356,121),(.65,72,1358,116),(.85,86,1369,104),
                (1.09,98,1390,78)]
    else:
        edge = [(.12,17,1404,94),(.23,30,1376,110),(.39,58,1349,119),
                (.54,72,1339,121),(.62,75,1340,120),(.82,90,1364,104),
                (1.07,98,1388,78)]
    edge += [(1.35,111,1403,48),(1.55,108,1408,16),(1.8,103,1409,-20),
             (2.11,91,1406,-53),(2.48,68,1402,-76),(2.82,36,1399,-86),
             (pi,0,1398,-89)]
    # Keep the two points independent but share a single run of cloth
    # across the back. Subdivide the curves before fitting the roll.
    path = edge+[ (tau-a,-x,y,z) for a,x,y,z in edge[-2::-1] ]
    for _ in range(2):
        path = [path[0]]+[tuple(mix(x,y,t) for x,y in zip(l,r))
                for l,r in zip(path,path[1:]) for t in (.25,.75)]+[path[-1]]
    prev = None
    seam, lip = [], []
    for j,(a,x,h,z) in enumerate(path):
        u,v = sin(a),cos(a)
        out = point(u,0,v)
        face = max(0,v)**2
        top = point((73 if denim else 66)*u,1447-17*face+2*u-2*sin(3*a),
                    10+(67 if denim else 63)*v+4*face)
        # Break the symmetry of the tips. One leaf lies against the
        # chest and the other rolls up over the rounded neck stand.
        tip=exp(-((abs(x)-(84 if denim else 65))/28)**2)*max(0,v)
        end = point(x+2*face+4*tip,h+5*u-2*sin(4*a)+6*u*tip,z+2*sin(3*a))
        if v>.38:
            # The tips rest against the chest. Follow the body outward
            # until the edge curls over the shoulder and stands away.
            ease = min(1,(v-.38)*3)
            end.z = mix(end.z,front(end.x,end.y,9 if denim else 16).z,ease)
        end.z+=tip*(4+6*u)
        # Tuck the underside into the shirt, and wrap the folded edge
        # over the seam. The exposed side is slightly convex, falling
        # back against the chest near the end of the roll.
        row = [top-H*34-out*5, top-H*11-out*4, top-H*3-out*2,
               top, top+out*3+H, top+out*6-H]
        for t in (.07,.14,.22,.33,.45,.57,.69,.79,.87,.94,.98,1):
            wave = sin(pi*t)
            p = (top+out*6).lerp(end,t)
            p += wave*(out*(4+3.1*sin(a*5+4*t))+H*(3-4*face))
            # Roll the stand outward above the collarbone and hollow
            # its underside. The bias is stronger on the open blouson.
            fall=sin(2*pi*t)*wave*(7 if denim else 5)
            turn=tip*wave*(3-7*u)
            p+=out*(fall+turn)+H*(wave*(2+5*u)-turn)
            if v>.35 and p.y<1424:
                # A stitch follows the actual draped chest at the tip,
                # including the stripe of knit underneath the shirt.
                # Cover the spring of the two open denim facings and
                # let the collar point settle outside the metal teeth.
                lift=6+5*wave if denim else 16+2*wave
                if denim:
                    lift+=11*exp(-((abs(p.x)-57)/22)**2-((p.y-1362)/31)**2)
                base = front(p.x,p.y,lift).z
                p.z += max(0,base-p.z)*min(1,(v-.35)*3,(1424-p.y)/15)
            row.append(p)
        normal = (out+.42*H).normalized()
        # Pinch the edge along the stitch line, leaving a rolled lip.
        row[-3]-=normal*1.1
        row[-2]+=normal*.8
        seam.append(row[-3]+normal*.7)
        lip.append(row[-1])
        row += [row[-1]-normal*2+H*.4,row[-1]-normal*5+H*2.4]
        ids = [cut.v(p,(.5+p.x*.0026,(1454-p.y)*.002,v)) for p in row]
        if prev is not None:
            cut.join(cloth,prev,ids,False)
        if j in (0,len(path)-1):
            cut.tube(cloth,row[1:-1],1.1)
        prev=ids
    cut.tube(cloth,lip,1.24)
    cut.tube(thread,seam,.53)


def rgb(ink):
    s = [(ink >> k & 255) / 255. for k in (16, 8, 0)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055)**2.4 for c in s) + (1.,)


def section(rows, height):
    if height <= rows[0][0]:
        return rows[0][1:]
    for low, high in zip(rows, rows[1:]):
        if high[0] >= height:
            t = (height - low[0]) / (high[0] - low[0])
            return [mix(a, b, t) for a, b in zip(low[1:], high[1:])]
    return rows[-1][1:]


class Cut:
    """One editable mesh per garment, with joint and fabric on each material."""
    def __init__(self, group, key, name, joint=0):
        self.group = group
        self.name = f'{key} | {name}'
        self.joint = joint
        self.verts, self.patterns, self.polys = [], [], []
        self.slots = {}

    def cloth(self, name, ink, rough=.86, patch=-1, dye=0):
        mat = bpy.data.materials.new(self.name + ' | ' + name)
        mat.diffuse_color = rgb(ink)
        mat.roughness = rough
        # Keep the editable Cycles model in step with the runtime palette.
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        if bsdf:
            bsdf.inputs['Base Color'].default_value = rgb(ink)
            bsdf.inputs['Roughness'].default_value = rough
            if rough >= .75:
                bsdf.inputs['Sheen Weight'].default_value = .09
        mat['joint'], mat['patch'], mat['dye'] = self.joint, patch, dye
        self.slots[mat] = len(self.slots)
        return mat

    def v(self, p, pattern=(.5, .5, 1)):
        self.patterns.append(pattern)
        self.verts.append((p.x * .001, -p.z * .001, p.y * .001))
        return len(self.verts) - 1

    def face(self, mat, indices, smooth=True):
        self.polys.append((self.slots[mat], indices, smooth))

    def join(self, mat, bottom, top, wrap=True, smooth=True):
        for i in range(len(bottom) if wrap else len(bottom)-1):
            j = (i+1) % len(bottom)
            self.face(mat, (bottom[i], bottom[j], top[j], top[i]), smooth)

    def sweep(self, mat, rings, textured=False, cap=True):
        prev = None
        for ring in rings:
            row = [self.v(*p) if textured else self.v(p) for p in ring]
            if prev:
                self.join(mat, prev, row)
            elif cap:
                self.face(mat, row[::-1], False)
            prev = row
        if cap:
            self.face(mat, prev, False)

    def panel(self, mat, rows, normal=F, thickness=2.5, edge=None):
        # Orient both halves of a cut identically. A rolled under edge sits
        # proud of the base cloth, so the reveal catches the raking light.
        if (rows[0][-1]-rows[0][0]).cross(rows[-1][0]-rows[0][0]).dot(normal) < 0:
            rows = [r[::-1] for r in rows]
        ids = [[self.v(p) for p in row] for row in rows]
        for lower, upper in zip(ids, ids[1:]):
            self.join(mat, lower, upper, False)
        if thickness:
            boundary = [(0, j) for j in range(len(rows[0]))]
            boundary += [(i, -1) for i in range(1, len(rows)-1)]
            boundary += [(-1, j) for j in reversed(range(len(rows[-1])))]
            boundary += [(i, 0) for i in reversed(range(1, len(rows)-1))]
            lip = [self.v(rows[i][j]-thickness*normal) for i, j in boundary]
            self.join(edge or mat, lip, [ids[i][j] for i, j in boundary], True, False)

    def tube(self, mat, path, r, n=5):
        rings = []
        across = None
        for i, p in enumerate(path):
            axis = (path[min(len(path)-1, i+1)] - path[max(0, i-1)]).normalized()
            if across is None:
                across = (F if abs(axis.z) < .85 else H).cross(axis)
            up = axis.cross(across).normalized()
            across = up.cross(axis)
            rings.append([p + r*(cos(tau*j/n)*across + sin(tau*j/n)*up) for j in range(n)])
        self.sweep(mat, rings)

    def button(self, mat, p, radius, norm=F, thread=None):
        n = norm.normalized()
        a = H.cross(n).normalized()
        b = n.cross(a)
        rings = []
        # Thick rim and a recessed well for the cross stitch.
        for z, w in ((-1.6,.86), (1.6,1.), (3.4,.91), (3.8,.73), (2.2,.58)):
            rings.append([p+z*n+w*radius*(cos(k*tau/9)*a + sin(k*tau/9)*b) for k in range(9)])
        self.sweep(mat, rings)
        if thread:
            for side in (-1, 1):
                start = p + 2.4*n + side*.28*radius*a
                self.tube(thread, [start - .22*radius*b, start + .22*radius*b], .8, 4)

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts, [], [p[1] for p in self.polys])
        for slot in self.slots:
            mesh.materials.append(slot)
        for poly, (idx, _, smooth) in zip(mesh.polygons, self.polys):
            poly.material_index = idx
            poly.use_smooth = smooth
        pattern = mesh.attributes.new('Pattern', 'FLOAT_VECTOR', 'POINT')
        pattern.data.foreach_set('vector', [n for p in self.patterns for n in p])
        mesh.update()
        obj = bpy.data.objects.new(self.name, mesh)
        self.group.objects.link(obj)
        return obj


# Cross-sections are measured from the walker pivot. Ease is added at the
# shoulder pads and hip. Leave clearance for swinging thighs at the hem.
SUIT = [
    (772,193,145,3), (777,195,146,3), (811,195,145,3),
    (862,192,144,4), (919,189,140,3), (962,184,133,2),
    (1007,179,127,0), (1043,176,122,0), (1064,173,122,0),
    (1080,175,124,1), (1104,176,123,1), (1147,181,128,3),
    (1190,187,133,6), (1240,192,133,3), (1294,193,129,-3),
    (1330,198,117,-7), (1354,198,104,-9), (1377,186,94,-8),
    (1392,164,85,-7), (1407,118,79,-3), (1422,83,72,1),
]
BLAZER = [
    (923,181,148,2), (928,183,149,2), (944,180,148,3),
    (973,173,143,4), (1010,162,132,3), (1040,153,124,2),
    (1067,148,120,1), (1085,148,119,1), (1107,150,119,1),
    (1146,155,124,4), (1172,160,128,5), (1210,166,137,8),
    (1246,170,141,8), (1276,172,136,2), (1310,177,122,-3),
    (1353,181,103,-9), (1379,164,92,-9), (1393,142,86,-7),
    (1407,113,78,-3), (1422,83,72,1),
]
GABARDINE = [
    (460,217,197,4), (466,219,198,4), (508,217,197,3),
    (612,211,184,2), (749,205,171,0), (862,201,159,0),
    (935,197,153,0), (1008,192,148,1), (1035,189,142,1),
    (1046,182,137,1), (1064,178,134,0), (1090,177,132,0),
    (1100,185,136,1), (1110,189,138,1), (1128,189,135,3),
    (1167,195,139,5), (1214,202,141,6), (1260,205,137,2),
    (1294,206,131,-3), (1334,207,119,-7), (1353,203,105,-9),
    (1376,191,96,-9), (1393,167,87,-7), (1407,120,80,-3), (1422,85,74,1),
]


class Tailor:
    def __init__(self, group, key):
        self.group, self.key = group, key
        self.rain = key.endswith('-rain')
        style = key.removesuffix('-rain')
        self.body = {'salaryman': SUIT, 'office': BLAZER, 'trench': GABARDINE}[style]
        self.mac = style == 'trench'
        self.office = style == 'office'
        self.dye = int(not self.mac)
        self.wool = 0xAD9A79 if self.mac else 0x303C56 if self.office else 0x303749
        self.roll = 0xB7A682 if self.mac else 0x354565 if self.office else 0x363E51
        self.edge = 0x736042 if self.mac else 0x191E29
        self.hem = self.body[0][0]

    def warp(self, angle, h):
        # Broad tension lines converge on the fastening. The freer hanging
        # lower panels have their own bias and drift toward the vent.
        tension = exp(-((h-1065)/93)**2)
        sweep = max(0, (1044-h)/570) if self.mac else max(0, (989-h)/396)
        flank = abs(sin(angle))
        ripple = sin(9*angle + h*.008)*2.7 + sin(6*angle - h*.004)*2.4
        gather = tension*(3.1*sin(14*angle + h*.053) + 2.8*cos(6*angle-h*.069))
        fall = sweep*(6.1*sin(10*angle+h*.002) + 5.4*sin(17*angle-h*.003))
        # Tension radiates up and away from the waist. The two halves
        # break on different lines where one is lapped over the other.
        distance = h-1065-79*flank-13*sin(angle)
        dart = 5.4*exp(-(distance/23)**2)-4.7*exp(-((distance-32)/18)**2)
        # Wool is eased over the shoulder blades, then narrows sharply
        # below the armholes. The cloth above the breast stays pressed.
        blade = max(0,-cos(angle))*sin(2*angle)**2*exp(-((h-1308)/96)**2)
        t=(h-1193-117*flank+9*sin(angle))/28
        # Above the belt the extra length turns outwards under the
        # storm flap. Release it into two diverging folds below the
        # fastening. The wool jackets hang straighter over the pocket.
        pressed=0
        if self.mac:
            slack=sin(angle*2)**2
            pinch=(h-1107-52*flank+18*sin(angle))/17
            bias=(h-1134-156*flank-12*sin(angle))/25
            valley=(flank-.65-.0006*(h-1100))/.13
            pressed=slack*(21*pinch*exp(-pinch*pinch)-23*bias*exp(-bias*bias))
            pressed+=18*valley*exp(-valley*valley-((h-1174)/78)**2)
            pressed+=6*exp(-((h-972)/83)**2)*sin(angle*15+h*.018)
        else:
            pinch=(h-1052-143*flank+18*sin(angle))/22
            pressed=17*pinch*exp(-pinch*pinch)*sin(2*angle)**2
        return ((flank*.81+.15)*(ripple+gather+fall) + dart*flank
                + 11*blade + 14*t*exp(-t*t)*flank**2 + pressed)

    def pos(self, a, h):
        w, d, f = section(self.body, h)
        r = self.warp(a, h)
        return point((w+r)*sin(a), h, f+(d+r)*cos(a))

    def surface(self, x, h, raised=0, front=1):
        w = section(self.body, h)[0]
        a = asin(max(-.985, min(.985, x/w)))
        a = a if front > 0 else pi-a
        # Solve the small displacement due to cloth gathers.
        for _ in range(2):
            a += (x-self.pos(a,h).x)/(w*cos(a))
        return point(x, h, self.pos(a,h).z+front*raised)

    def flap(self, mat, profile, s=1, roll=0, n=5, depth=3, rear=False, edge=None):
        # (height, inner edge x, outer edge x, heights above base cloth)
        rows = []
        sign = -1 if rear else 1
        for h, left, right, low, high in profile:
            row = []
            for i in range(n+1):
                t = i/n
                dx = mix(left, right, t)
                z = mix(low, high, t)+sin(pi*t)*roll
                y = h
                if mat == self.lapel and h>1190:
                    # Set the gorge on a bias. Curve the facing across
                    # the chest and turn the long edge back to the roll.
                    turn = exp(-((h-1324)/85)**2)
                    y -= turn*(9*t*t - 3*s*t)
                    z += turn*(3*sin(1.6*pi*t)+1.5*s)
                row.append(self.surface(s*dx, y, z, sign))
            rows.append(row)
        self.cut.panel(mat, rows, F*sign, depth, edge)
        return rows

    def jacket(self):
        cut = self.cut = Cut(self.group, self.key, 'Gabardine' if self.mac else 'Wool', 3 if self.mac else 0)
        shell = cut.cloth('Body', self.wool, .88, 1, self.dye)
        self.selfcloth = cut.cloth('Self cloth', self.wool, .87, -1, self.dye)
        self.lapel = cut.cloth('Roll', self.roll, .79, -1, self.dye)
        self.seam = cut.cloth('Turned edges', self.edge, .91, -1, self.dye)
        self.ivory = cut.cloth('Poplin', 0xEEE8DB, .82)
        self.enamel = cut.cloth('Shell' if self.office else 'Horn', 0xD6BD8D if self.office else 0x43342B if self.mac else 0x1F1B1A, .32)
        self.brass = cut.cloth('Brass', 0xC19B60 if self.mac else 0xDBC694, .27)

        rings = []
        heights=sorted([r[0] for r in self.body]+[1096,1119,1135,1156,1181])
        heights=sorted(heights+[(a+b)/2 for a,b in zip(heights,heights[1:]) if b>920 and b-a>25])
        for h in heights:
            row = []
            for j in range(40 if self.mac else 32):
                a = j*tau/(40 if self.mac else 32)
                p = self.pos(a, h)
                if h-self.hem <= 6:
                    p.y += 2*sin(5*a+.3)
                    if not (self.mac or self.office):
                        p.y += 17*exp(-16*(1-cos(a)))
                row.append((p, (.5+.5*sin(a), (1422-h)/(1422-self.hem), cos(a))))
            rings.append(row)
        cut.sweep(shell, rings, True)
        self.back()
        if self.mac:
            self.shoulders()
            self.raglan()
        self.shirt()
        self.lapels()
        self.fastening()
        self.pockets()
        if self.mac:
            self.belt()
        return cut.finish()

    def raglan(self):
        """The lapped back yoke runs from the collar out under the arm."""
        for side in (-1,1):
            for front in (1,-1):
                rows=[]
                for k in range(27):
                    t=k/26
                    h=1184+216*t
                    a=1.29-.5*t-.25*t*t
                    a=side*(a if front>0 else pi-a)
                    out=point(sin(a),0,cos(a))
                    ease=min(1,12*t,10*(1-t))
                    rows.append([self.pos(a+side*off,h)+out*(ease*(raise_by+1)-1)
                                 for off,raise_by in ((-.055,-1),(-.035,1.5),(-.024,4),
                                                      (.009,4),(.034,3),(.06,-1))])
                self.cut.panel(self.selfcloth,rows,point(side,0,front),thickness=0)
                for j in (2,4):
                    self.cut.tube(self.seam,[r[j]+point(.46*side,0,.56*front) for r in rows],.87,4)

    def shoulders(self):
        c = self.cut
        for s in (-1,1):
            tab = []
            for x,h,w in [(78,1418,3),(82,1418,11),(88,1416,19),(100,1413,23),
                          (111,1410,23),(131,1404,24),(148,1398,24),
                          (161,1394,25),(172,1388,25),(183,1376,25)]:
                tab.append([point(s*x,h+7-5*t*t+1.6*t,-5+w*t) for t in (-1,-.82,-.5,0,.5,.82,1)])
            c.panel(self.lapel,tab,H,4,self.seam)
            for j in (1,-2):
                c.tube(self.seam,[row[j]+H*.4 for row in tab],.66,4)
            c.button(self.enamel,point(s*103,1420,-5),9,H+X*(s*.23),self.brass)
            keeper = [[point(s*x,h+shift,-5+f) for x,h in ((145,1407),(153,1404),(161,1401))]
                      for f,shift in ((-31,-13),(-26,-1),(-19,3),(19,3),(26,-1),(31,-13))]
            c.panel(self.selfcloth,keeper,H,4,self.seam)

    def back(self):
        c = self.cut
        # Centre seam terminates in a kick vent. Overlap the vent, don't
        # leave a slit through which the missing upper legs can be seen.
        end = 829 if self.mac else 971 if self.office else 947
        seam = [self.surface(0,h,1,-1) for h,*_ in self.body if h >= end]
        c.tube(self.seam, seam, 1.15, 4)
        self.flap(self.selfcloth, [(h, -39, 12+(end-h)*.029, .5, 6)
            for h in [self.hem+2]+[row[0] for row in self.body[1:] if row[0] < end]+[end]],
            n=3, rear=True, edge=self.seam)
        for side in (-1,1):
            # Fitted darts are cut on the bias, converging under the blade.
            path = [self.pos(pi + side*(.52 + (h-1090)*.00067),h)-F
                    for h,*_ in self.body if max(857,self.hem) < h < 1310]
            c.tube(self.seam, path, 1., 4)
        if self.mac:
            # Pleated storm shield across shoulder blades, low point at the
            # button. Trace the cloth round toward the armhole.
            cape = []
            for h,w,drop,z in [(1198, 1.33, 48, 14), (1203,1.33,48,14),
                               (1230,1.31,35,11), (1294,1.27,9,7),
                               (1341,1.24,0,6), (1382,1.21,0,5),(1408,.97,0,3)]:
                row = []
                for k in range(-12,13):
                    s = k/12
                    a = pi-s*w
                    r = z + 3*sin(s*tau*2.3)**2
                    row.append(self.pos(a, h+drop*abs(s)) + point(sin(a)*r,0,cos(a)*r))
                cape.append(row)
            c.panel(self.lapel, cape, -F, 5, self.seam)
            c.button(self.enamel, self.surface(0,1218,14,-1), 9, -F, self.brass)

    def shirt(self):
        c = self.cut
        # Continuous stand follows the neck, dipping at the throat. The
        # points are turned down over the tie below the chin.
        for wool in (False, True):
            rings = []
            for y, w, d in ((1373,90,89), (1402,84,82), (1434,69,72), (1443,66,69)):
                row = []
                for j in range(25 if wool else 28):
                    a = .75+(tau-1.50)*j/24 if wool else j*tau/28
                    drop = (1+cos(a))**2 * (10 if wool else 8)
                    z = (d+(10 if wool else 0))*cos(a) + 11
                    row.append(point((w+(13 if wool else 0))*sin(a),y-drop-(5 if wool else 0)+3*sin(a),z))
                rings.append(row)
            if wool:
                ids = [[c.v(p) for p in row] for row in rings]
                for bottom, top in zip(ids,ids[1:]):
                    c.join(self.lapel,bottom,top,False)
                inner = [c.v(point(p.x*.8,p.y-2,p.z*.8)) for p in rings[-1]]
                c.join(self.lapel, ids[-1], inner, False, False)
            else:
                c.sweep(self.ivory, rings)
        self.flap(self.ivory, [
            (1116, -6, 6, 4,4), (1145,-17,17,4,4), (1185,-29,29,5,5),
            (1230,-41,41,6,6), (1277,-52,52,6,6), (1310,-65,65,7,7),
            (1354,-66,66,9,9), (1380,-63,63,9,9), (1400,-48,48,8,8)],
            roll=1, n=6, depth=3)
        for side in (-1,1):
            self.flap(self.ivory, [
                (1303,41,44,21,20), (1322,37,49,23,19), (1362,24,53,22,18),
                (1386,7,52,18,17), (1404,10,51,14,17), (1418,35,50,9,13)],
                side, roll=4, n=4)
        if self.office:
            self.scarf()
        else:
            self.necktie()

    def necktie(self):
        c = self.cut
        silk = c.cloth('Repp silk', 0x783540 if not self.mac else 0x324061, .56)
        stripe = c.cloth('Bias stripe', 0xB89662, .63)
        # The rear blade disappears where the lapels overlap.
        blade = [(1115, -3, 4, 10,10), (1142,-11,11,11,11), (1190,-24,24,12,12),
                 (1225,-28,27,13,13), (1275,-24,23,15,15), (1310,-20,19,14,14),
                 (1339,-15,15,15,15), (1352,-13,13,17,17), (1361,-11,11,18,18)]
        self.flap(silk, blade, roll=4, n=6)
        for y in (1192,1230,1268,1306,1344):
            for off, wid in ((0,3.7),(-7,1.35)):
                rows = []
                for dy in (off, off+wid):
                    row = []
                    for i in range(7):
                        u = i/6
                        h = y+dy+(u-.5)*22
                        left, right, z, _ = section(blade,h)
                        row.append(self.surface(mix(left,right,u),h,z+1.1+4*sin(pi*u)))
                    rows.append(row)
                c.panel(stripe,rows,thickness=0)
        self.flap(silk, [(1350,-12,13,22,21), (1355,-15,15,25,24),
                         (1375,-23,24,25,24), (1384,-21,22,20,19), (1390,-15,17,15,14)],
                  roll=7, n=6, depth=6)
        self.flap(self.brass, [(1240,-30,21,22,22), (1246,-30,21,22,22)],
                  n=4, depth=3)

    def scarf(self):
        c = self.cut
        silk = c.cloth('Foulard', 0xA14247, .51)
        trim = c.cloth('Scarf selvedge', 0xE1BC92, .56)
        # Offset bow with a hanging, twisted end and reverse fold.
        for side in (-1,1):
            tail = [(1187 if side < 0 else 1227,24,28,30,29),
                    (1235 if side < 0 else 1256,3,45,29,33),
                    (1271,0,46,37,32), (1305,-7,36,30,32), (1348,-9,17,31,33)]
            paths = self.flap(silk, tail, side, roll=6, depth=2.4)
            c.tube(trim, [p[-1] for p in paths], 1.5, 5)
            rows = []
            # Loops each have a hollow centre and return beneath the knot.
            for j,x in enumerate((7,29,64,76)):
                h = 1349 + j*4 + 10*side
                rad = (6,17,22,20)[j]
                rows.append([self.surface(side*x,h+rad*cos(i*tau/12),40+(.66*rad)*sin(i*tau/12))
                             for i in range(12)])
            if side < 0:
                rows.reverse()
            c.sweep(silk,rows,cap=False)
            c.tube(trim,rows[-1 if side>0 else 0]+[rows[-1 if side>0 else 0][0]],1.4)
        self.flap(silk, [(1323,-13,14,43,44), (1329,-20,19,49,51),
                         (1354,-17,20,52,51), (1370,-16,17,44,46),(1373,-10,13,37,38)],
                  roll=9, n=5, depth=13)

    def lapels(self):
        # Separate forepart and collar meet along the gorge. Inner rolls
        # are higher than the outer edge. Leave a sharply cut V notch.
        w = 13 if self.mac else -7 if self.office else 0
        for side in (-1,1):
            # The front facing turns down into the overlap at the button.
            tip = (1074,4,9,4,3) if self.office else (1073,-5,4,9,8)
            if self.mac:
                tip = (1091,-9,4,9,8)
            main=self.flap(self.lapel, [
                tip, (1118,-6,23,17,6), (1152,0,43,21,6),
                (1191,15,65+w*.4,22,7), (1234,28,85+w*.6,24,8),
                (1270,36,108+w*.8,23,8), (1311,47,132+w,24,10),
                (1320,51,137+w,23,12), (1326,54,98+w,21,13),
                (1336,58,74,19,16)], side, roll=6, n=6,
                depth=5, edge=self.seam)
            collar=self.flap(self.lapel, [
                (1327,66,78,26,23), (1335,54,110+w,26,20),
                (1342,49,130+w,25,17), (1363,44,112+w*.8,22,15),
                (1393,42,91,18,13), (1415,46,76,13,14), (1426,51,66,10,14)],
                side, roll=5, n=5, depth=6, edge=self.seam)
            # A pressed roll along the long edge, then a separate
            # line of stitching across each side of the notch.
            for part in (main,collar):
                seam=[row[-1].lerp(row[-2],.28)+.65*F for row in part]
                self.cut.tube(self.seam,seam,.64,4)
        # Milanese lapel buttonhole.
        path = [self.surface(x, h, z) for x,h,z in ((78,1296,25),(87,1299,23),(96,1302,22))]
        self.cut.tube(self.seam,path,1.6)

    def fastening(self):
        c = self.cut
        double = self.mac or self.office
        seam_x = 86 if self.mac else 56 if self.office else 14
        # Free quarter rolls away under the bottom button.
        quarter = []
        for h, *_ in self.body:
            if h > 1150:
                continue
            if h-self.hem < 12:
                h += 2 if double else 18
            x = seam_x - (0 if double else max(0, (910-h)/9))
            quarter.append((h, x-44, x, -.5, 6 if h < 1100 else -1))
        forepart = self.flap(self.selfcloth, quarter, n=3, depth=5, edge=self.seam)
        c.tube(self.seam,[row[-1] for row in forepart],1.35,4)
        if self.mac:
            fasteners = [(s*x,h) for s in (-1,1) for h,x in ((689,59),(862,60),(1001,61),(1170,79))]
        elif self.office:
            fasteners = [(s*x,h) for s in (-1,1) for h,x in ((997,39),(1076,42),(1155,55))]
        else:
            fasteners = [(-1,1078),(-1,973)]
        for x,h in fasteners:
            normal = (F+X*(x/262)).normalized()
            z = 17 if h > 1070 and x == -1 else 6 if x>=-5 else 2
            if x <= 0:
                c.tube(self.seam, [self.surface(x+d,h,z) for d in (-6,13)], 1.5)
            c.button(self.enamel,self.surface(x,h,z+1.6),10.7 if self.mac else 8.6,normal,self.brass)

    def pockets(self):
        c = self.cut
        if self.mac:
            for side in (-1,1):
                self.flap(self.selfcloth, [(803,106,127,8,8), (810,97,135,8,9),
                    (866,91,130,8,9), (932,86,123,7,9), (983,79,118,7,8),
                    (988,87,108,7,8)], side, n=4, depth=6, edge=self.seam)
            # Front rain guard falls from one shoulder across the lapel.
            guard=self.flap(self.lapel, [(1189,94,103,12,10),(1207,87,149,13,10),
                (1221,81,175,11,9),(1282,114,181,10,9),(1335,117,180,9,6),
                (1363,102,174,7,4),(1387,94,146,6,3)], -1, n=6, depth=5, edge=self.seam)
            # A turned lower edge with saddle stitching lifts the
            # loose corner of the storm flap above its front button.
            for t in (.22,.57):
                edge=[p.lerp(q,t)+.9*F for p,q in zip(guard[1],guard[2])]
                c.tube(self.seam,edge,.93,4)
            c.tube(self.seam,[row[0].lerp(row[1],.21)+.5*F for row in guard],.87,4)
            c.button(self.enamel,self.surface(-105,1210,14),9,(F-X*.4),self.brass)
            return
        for side in (-1,1):
            y = 983 if self.office else 942
            w = 94 if self.office else 113
            start = 59 if self.office else 52
            # Fish-eye dart from the pocket to the armhole.
            dart = []
            for h in sorted([y+7,1194]+[r[0] for r in self.body if y+7 < r[0] < 1194]):
                t = (h-1064)/135
                x = side*((83 if self.office else 94)+t*t*15+7*t)
                dart.append(self.surface(x,h,1.2))
            c.tube(self.seam,dart,.95,4)
            rows = []
            for dy, trim, z in [(-37,7,9),(-34,2,10),(-29,0,9),(-9,0,7),(-2,0,9),(3,2,6)]:
                row = []
                for k in range(9):
                    t = k/8
                    x = start + trim + (w-2*trim)*t
                    h = y + dy + t*(19 if self.office else 11)
                    row.append(self.surface(side*x,h,z))
                rows.append(row)
            c.panel(self.selfcloth,rows,F,5,self.seam)
            c.tube(self.seam, [p-.5*H for p in rows[-1]],1.4)
        # Left breast slanted welt, with a folded cotton square.
        if not self.office:
            self.flap(self.ivory, [(1210,82,151,8,9),(1227,84,150,8,10),
                (1240,106,144,7,9),(1245,137,143,6,8)], depth=2)
        rows = [[self.surface(73+k*11.2,1194+dy+2.1*k,z) for k in range(8)]
                for dy,z in ((0,9),(3,12),(20,13),(23,12))]
        c.panel(self.lapel,rows,F,4,self.seam)

    def belt(self):
        # The belt follows the pinched waist, crossing at the buckle.
        c = self.cut
        leather = c.cloth('Leather',0x543F2C,.62)
        def at(a,h,z=0):
            return point((192+z)*sin(a),h-4*cos(a)-2*sin(a),1+(145+z)*cos(a))
        rings = [[at(i*tau/36,h,z) for i in range(36)]
                 for h,z in ((1045,-2),(1048,0),(1094,0),(1097,-2))]
        c.sweep(self.lapel,rings,cap=False)
        for h in (1053,1089):
            c.tube(self.seam,[at(i*tau/48,h,.58) for i in range(49)],.68,4)
        for angle in (-2.64,-1.47,-.70,.80,1.48,2.62):
            rows = [[at(angle+j*.05,h,z) for j in (-1,0,1)]
                    for h,z in ((1035,-5),(1046,5),(1096,5),(1107,-6))]
            c.panel(self.selfcloth,rows,point(sin(angle),0,cos(angle)),4,self.seam)
        # Loose end with bevelled point and punched eyelets.
        rows = [[at(.088+k*.054,h-k*.9,z+sin(k*pi/11)*6) for k in range(12)]
                for h,z in ((1049,6),(1052,8),(1088,8),(1092,6))]
        for i, offset in enumerate((-8, -3, 3, 8)):
            rows[i][-1].y -= offset
        c.panel(self.lapel,rows,F,5,self.seam)
        c.tube(leather,[point(x,h,161) for x,h in [
            (-24,1038),(34,1038),(39,1043),(39,1090),(34,1095),
            (-24,1095),(-29,1090),(-29,1043),(-24,1038)]],5,6)
        c.tube(self.brass,[point(-26,1067,159),point(4,1067,168),point(39,1067,165)],2.5)
        for k in (4,7,10):
            a = .088+k*.054
            self.eyelet(c,leather,self.brass,at(a,1070-k*.9,8+sin(k*pi/11)*6),F+X*sin(a))

    @staticmethod
    def eyelet(cut,lining,rim,p,axis):
        # Recessed leather at the punched centre, flanged metal at
        # the edge. The centre stays dark even under a bright lantern.
        normal=axis.normalized()
        x=H.cross(normal).normalized()
        y=normal.cross(x)
        prev=None
        for z,r in ((-.6,3.7),(.7,3.8),(1.4,3.1),(1.2,2.1),(.35,1.8)):
            row=[cut.v(p+normal*z+r*(x*cos(a)+y*sin(a))) for a in (j*tau/10 for j in range(10))]
            if prev: cut.join(rim,prev,row)
            prev=row
        cut.face(lining,prev,False)

    def skirt(self):
        cut = Cut(self.group, self.key, 'Box pleats',3)
        fabric = cut.cloth('Serge',self.wool,.89,10,1)
        rings = []
        for h,w,d in [(392,229,195),(397,230,195),(426,229,193),(548,220,179),
                      (691,206,162),(783,196,151),(845,188,145),(895,179,137),
                      (939,171,133),(984,163,129),(1013,148,118)]:
            row = []
            free = min(1,max(0,(921-h)/472))
            for j in range(60):
                # Paired knife folds under a smooth yoke, with unequal fall.
                a = tau*(j+free*(0,.34,-.29,.22,-.18)[j%5])/60
                a += .032*free*sin(3*a+1.77) + .026*free
                pleat = (0, 3, -14, -9, 1)[j%5]
                ease = (free**.61)*pleat + free*(4*sin(7*a)+4*cos(4*a))
                p = point((w+ease)*sin(a),h+free*4*sin(4*a+.6),(d+ease)*cos(a)+5)
                row.append((p,(.5+.5*sin(a),(1013-h)/621,cos(a))))
            rings.append(row)
        cut.sweep(fabric,rings,True)
        return cut.finish()

    def sleeve(self, side):
        held = self.rain and side > 0
        cut = Cut(self.group,self.key,'Sleeve R' if side>0 else 'Sleeve L',0 if held else 2*side)
        cloth = cut.cloth('Sleeve',self.wool,.88,8,-1 if self.mac else 1)
        lining = cut.cloth('Underlap',self.edge,.90,-1,self.dye)
        cuff = cut.cloth('Poplin',0xE8E0D2,.83)
        link = cut.cloth('Cuff button',0xB89B6D if self.office or self.mac else 0x1F1D20,.35)
        width = 172 if self.office else 194
        ease = -4 if self.office else 4 if self.mac else 0
        def frame(pos,axis,w,d,flare=0):
            # Cutting circles orthogonal to the sleeve's grain keeps the
            # umbrella elbow round even where it folds back on itself.
            n = axis.normalized()
            front = X.cross(n).normalized()
            across = n.cross(front)
            return pos, across, front, n, w+ease,d+ease,flare

        def ring_at(frame, a, r=0, shift=0):
            p, across, front, up, w, d, flare = frame
            r += flare*(2.15*sin(3*a+p.y*.024)+2*cos(5*a+p.y*.017))
            shift += flare*(2.3*sin(a*2+p.y*.015)+2*sin(a*3-p.y*.025))
            if not held:
                # The outside of the elbow stretches as the crook bunches.
                # Carry the diagonal compression folds round the elbow.
                elbow = exp(-((p.y-1073)/76)**2)
                shift += elbow*(10*sin(a*side+.64)+3*sin(2*a))
            # The shoulder pad holds the crown broad. Beneath it, the
            # back seam takes up fabric as the arm hangs forward.
            cap = exp(-((p.y-1344)/77)**2)
            pitch = point(-9*side,-8-5*side*sin(a),12)*cap
            if self.mac:
                # The raglan cap has more fullness under the owner's
                # shoulder and runs straight into the outer back seam.
                ridge=exp(-((p.y-1286)/76)**2)
                r+=ridge*(4+3*cos(a*3+side*.64))
                pitch+=point(side*4,4,1)*ridge
            return p + pitch + (w+r)*sin(a)*across + (d+r)*cos(a)*front + shift*up

        if held:
            frames = [frame(point(x,h,f),point(.29,-.69,-.77),w,d,t)
                      for x,h,f,w,d,t in ((136,1144,162,49,54,0),
                           (137,1141,159,50,55,0),(142,1127,144,51,56,.2),
                           (147,1115,130,52,56,.35))]
            for a,x,w,d in ((2.42,159,56,56),(2.75,171,59,55),(3.07,181,62,57),
                            (3.39,187,60,55),(3.72,191,64,58),(4.12,193,63,62),
                            (4.39,194,65,64),(4.71,194,63,69)):
                frames.append(frame(point(mix(x,width, .16) if self.office else x,1139+90*cos(a),75+90*sin(a)),
                                    point((194-x)/95,-sin(a),cos(a)),w,d,.67))
            if self.office:
                for i in range(4,len(frames)):
                    frames[i][0].x -= 18*(i-4)/(len(frames)-5)
        else:
            # The casing pinches twice at the elbow. Asymmetric folds are
            # deepest at the crook, fading into the straight hanging sleeve.
            frames = [frame(point(side*width,h,f),point(0,1,tilt),w,d,t)
                      for h,f,w,d,t,tilt in [
                        (846,68,49,53,0,-.17),(850,67,50,54,0,-.17),
                        (873,63,51,56,.11,-.19),(898,57,53,59,.3,-.23),
                        (945,43,57,63,.52,-.27),(995,26,60,68,.67,-.29),
                        (1024,14,62,71,1.1,-.25),(1044,8,63,72,1.1,-.23),
                        (1058,4,64,74,1.1,-.22),(1072,0,63,73,1.1,-.21),
                        (1087,-3,63,74,1.1,-.2),(1102,-7,64,76,.98,-.17),
                        (1120,-11,63,75,.83,-.13),(1141,-14,63,75,.63,-.09)]]
        frames.extend(frame(point(side*(width-x),h,f),H,w,d,t)
                      for h,f,x,w,d,t in [
                        (1187,-15,0,65,78,.67), (1245,-12,2,67,82,.46),
                        (1291,-9,7,69,85,.26), (1321,-7,11,68,85,.16),
                        (1347,-6,16,65,79,.13), (1366,-5,22,58,70,.1),
                        (1380,-4,32,51,55,.1),(1390,-4,46,38,44,.1),
                        (1395,-3,55,24,28,0)])
        # Add shorter sections on either side of the elbow, leaving
        # the original cuff and button anchors in pattern space.
        anchors=frames[:5]
        rows = []
        for i,(a,b) in enumerate(zip(frames,frames[1:])):
            rows.append(a)
            if i>=3:
                steps=1+int((b[0]-a[0]).length/15)
                for k in range(1,steps):
                    t=k/steps
                    rows.append(frame(mix(a[0],b[0],t),mix(a[3],b[3],t),
                                      mix(a[4],b[4],t)-ease,mix(a[5],b[5],t)-ease,mix(a[6],b[6],t)))
        frames = rows+[frames[-1]]
        n = 28
        rings = []
        for k,frame_now in enumerate(frames):
            row = []
            for j in range(n):
                a = tau*j/n
                v = (1-k/(len(frames)-1)) if held else (1395-frame_now[0].y)/549
                row.append((ring_at(frame_now,a),(.5+.5*sin(a-side*width*.001),v,cos(a))))
            rings.append(row)
        ease_sleeve(rings,4,side,held,'trench' if self.mac else 'suit')
        cut.sweep(cloth,rings,True)
        set_in(cut,rings,side,cloth,lining)
        bottom = frames[0]
        # Poplin projects beyond the cloth by twelve millimetres.
        cut.sweep(cuff, [[ring_at(bottom,j*tau/n,r,z) for j in range(n)]
                         for z,r in ((-14,-12),(-12,-10),(4,-9))])
        cut.sweep(lining, [[ring_at(bottom,j*tau/n,r,z) for j in range(n)]
                           for z,r in ((-1.5,-2),(-.9,0))],cap=False)
        button_a = side*1.95
        sleeve_seam(cut,rings,side,cloth,lining,2)
        if self.mac:
            strap = cut.cloth('Strap',self.roll,.74)
            rows = [[ring_at(bottom,j*tau/n,r,z) for j in range(n)]
                    for z,r in ((23,2),(26,5),(57,7),(60,4))]
            cut.sweep(strap,rows,cap=False)
            for height in (31,53):
                cut.tube(lining,[ring_at(bottom,j*tau/n,6.8,height) for j in range(n+1)],.66,4)
            # The free end of the adjustable strap doubles back under
            # the keeper at the outer wrist. Two eyelets are left open.
            tail=[]
            for a,t in ((1.38,1),(1.55,1),(1.76,1),(1.94,1),(2.15,1),(2.36,.89),(2.49,.53)):
                tail.append([ring_at(bottom,side*a,9.8+1.2*cos(2*u),41+15*u*t)
                             for u in (-1,-.88,0,.88,1)])
            cut.panel(strap,tail,side*X,3,lining)
            for j in (1,-2):
                cut.tube(lining,[row[j]+.45*side*X for row in tail],.59,4)
            for a in (1.76,2.15):
                p=ring_at(bottom,side*a,11.4,41)
                self.eyelet(cut,lining,link,p,p-ring_at(bottom,side*a,0,41))
            # Rolled keeper and leather buckle.
            cut.tube(lining,[ring_at(bottom,side*a,10,z) for z,a in
                      ((20,1.00),(23,.95),(61,.95),(64,1.0),(64,1.49),
                       (61,1.54),(23,1.54),(20,1.49),(20,1.00))],3.5,5)
            cut.tube(link,[ring_at(bottom,side*a,r,43) for a,r in
                       ((.95,10),(1.25,15),(1.54,11))],2.)
        else:
            for i in range(3):
                scale = i+(.19 if held else .47)
                lo = int(scale)
                a = button_a-.058*side*i
                if held:
                    center = bottom[0]+bottom[3]*(14+17*i)
                    wrist = ring_at(bottom,a,1.8*i,14+17*i)
                else:
                    p = ring_at(anchors[lo+1],a)
                    q = ring_at(anchors[lo+2],a)
                    center = mix(anchors[lo+1][0],anchors[lo+2][0],scale-lo)
                    wrist = mix(p,q,scale-lo)
                normal = (wrist-center).normalized()
                cut.button(link,wrist+2*normal,5.45,normal)
        return cut.finish()


def build(group, key):
    """Create one garment set, leaving all other Blender objects untouched."""
    design = Tailor(group,key)
    pieces = [design.jacket(),design.sleeve(-1),design.sleeve(1)]
    if design.office:
        pieces.append(design.skirt())
    return pieces
