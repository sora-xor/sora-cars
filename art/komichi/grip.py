"""Continuous hand patterns for the three commuter poses.

In the pattern frame U is the back of the hand, V points from the wrist to
the knuckles and W runs from little finger to index. Distances are in mm.
The palm branches at the webs. The thumb grows out of an opening over the
thenar eminence. No intersecting digit or nail meshes are used.
"""
from math import sin, cos, pi, tau, exp, sqrt
from pathlib import Path
import runpy

tools = runpy.run_path(str(Path(__file__).with_name('tailor.py')))
Cut, P, X, H, F = (tools[k] for k in ('Cut', 'point', 'X', 'H', 'F'))


# Longitudinal station, centre of cross section, half breadth, depth, rake.
# The first two sections sit under the cuff. The wrist rotates onto the shaft.
SHAFT = [
    (-68,10,-29,26,21,-.69), (-55,7,-22,27,19,-.66),
    (-46,7,-15,28,18,-.55), (-39,8,-11,29,19,-.45),
    (-32,10,-7,31,20,-.34), (-26,12,-4,33,21,-.25),
    (-20,15,-2,35,20,-.16), (-15,19,-1,36,17,-.09),
    (-9,23,0,37,14,-.04), (-3,25,0,37,13,0), (4,24,0,36,10,0),
]
BAG = [
    (-89,0,-43,29,22,-.37), (-76,0,-38,28,20,-.36),
    (-66,1,-33,27,18,-.36), (-56,1,-28,29,19,-.3),
    (-45,1,-21,33,20,-.27), (-36,3,-15,36,21,-.24),
    (-27,7,-9,38,20,-.17), (-19,13,-4,38,16,-.1),
    (-12,20,-1,38,14,-.04), (-5,23,0,37,13,0), (3,23,0,36,10,0),
]
OPEN = [
    (-86,0,-42,29,22,-.37), (-75,0,-39,28,20,-.34),
    (-64,1,-34,26,18,-.34), (-54,1,-29,29,18,-.31),
    (-42,0,-22,32,20,-.30), (-31,0,-16,35,20,-.27),
    (-21,1,-11,37,19,-.2), (-13,2,-6,38,17,-.14),
    (-5,3,-3,39,15,-.07), (3,3,-1,38,13,-.02), (10,3,0,36,10,0),
]

# Smooth phalanges with explicit relief at both interphalangeal joints,
# the lunula, distal nail edge and fingertip. T follows walker-finish.ts.
STATIONS = (.082,.195,.286,.33,.392,.53,.647,.691,.749,.774,.851,.921,.95,.982)
RADII = (1.02,.974,1.012,1.06,.981,.92,.933,.976,.912,.89,.865,.826,.725,.486)
WIDTHS = (7.17,8.08,8.43,8.24)
CENTRES = (-27,-9.7,8.6,26.7)


class Hand:
    def __init__(self, group, key):
        joint = {'relaxed': 2, 'carrying': -2, 'grip': 0}[key]
        self.key = key
        self.rain = key == 'grip'
        self.bag = key == 'carrying'
        self.closed = self.rain or self.bag
        self.cut = Cut(group,key,'指 • Articulated hand',joint)
        self.skin = self.cut.cloth('Skin',0xC48E79,.69,19)
        self.pad = self.cut.cloth('Fingertips',0xC68D79,.66,19)
        self.crease = self.cut.cloth('Flexion crease',0xB77D67,.71,19)
        self.knuckle = self.cut.cloth('Knuckle',0xC88974,.67,19)
        self.nail = self.cut.cloth('Nail bed',0xD7A192,.42,19)
        self.rim = self.cut.cloth('Nail edge',0xe8c4ae,.48,19)
        self.points = []

    def add(self, p, uv):
        u,v,w = p
        if self.rain:
            # Follow the actual rake of the shaft at the grip.
            h = 1168+w
            f = 204.08 + v - .185*w
            x = 129.29 + u - .104*w
        else:
            x, h, f = (-u if self.bag else u), 774-v, 110+w
        self.points.append(p)
        return self.cut.v(P(x,h,f),uv)

    def palm(self):
        c = self.cut
        rows = []
        sections = SHAFT if self.rain else BAG if self.bag else OPEN
        # A square opening on three stations of the palm carries the thumb.
        # The dorsal edge is indexed 0..16, the volar edge 34..18.
        for k,(v,u,w,b,d,rake) in enumerate(sections):
            ring=[]
            for j in range(36):
                if 3 < k < 6 and 18 < j < 21:
                    ring.append(None)
                    continue
                back = j<=16
                col = j if back else 34-j
                side = j in (17,35)
                t = ((1 if j==17 else -1) if side else (col-8)/8)
                # A round wrist becomes four shallow arches at the MCP row.
                rounded = max(0,1-k/9)
                z = .97*t*(1-rounded)+sin(t*1.41)*rounded
                width = b if side else b*.995
                fall = sqrt(max(.07,1-z*z))
                dome = cos((col%4-2)*pi/4)
                valley = sin(t*tau+.61)
                relief = exp(-((9-k)/1.36)**2)
                tendon = exp(-((6-k)/2.5)**2)
                if side:
                    height = 0
                elif back:
                    # The extensor tendons emerge one by one over the
                    # metacarpals. Keep a hollow beside the thumb and
                    # soften the little finger edge towards the wrist.
                    hollow=exp(-((t-.74)/.21)**2-((k-4)/2.6)**2)
                    tendon*=.92+.22*cos(t*3.4)
                    height=d*fall+(3.2*dome-1.4)*relief+1.25*dome*tendon-2.5*hollow
                    height+=2.7*exp(-((k-3)/1.7)**2-((t+.64)/.21)**2)
                else:
                    arch = -4.2*exp(-(t/.48)**2)+3.8*exp(-((t-.57)/.3)**2)
                    height = -(d*fall+arch*tendon+1.5*dome*relief)
                x = u + height - 2.8*min(1,k*.14)*t*t
                y = v + rake*b*z - relief*(3.8*t*t+1.5*valley)
                if k==10:
                    # Flatten the first loop at the web and round toward
                    # each knuckle. Recess the clefts of the interdigital skin.
                    root = (1 if back else -1)*(5.55+4.8*dome)
                    x = u + (0 if side else root) - 2.3*t*t
                    y += (0 if side else 3.2*(dome-1))
                # Cup the palm around the wood or the two leather straps.
                if self.closed and not back and not side and y>-17:
                    clearance = 13.2 if self.bag else 11.6-.014*(w+z*width)
                    x = max(x, sqrt(max(0,clearance**2-y*y)))
                pos = P(x,y,w+z*width)
                ring.append(self.add(pos,(.5+.5*t,k/10,0 if side else (1 if back else -1)*fall)))
            rows.append(ring)
            if k:
                for i in range(36):
                    if 3 < k <= 6 and 18 <= i < 21:
                        continue
                    j=(i+1)%36
                    c.face(self.skin,(rows[k-1][i],rows[k-1][j],ring[j],ring[i]))
        c.face(self.skin,rows[0][::-1],False)
        edge = rows[-1]
        webs = [edge[-1]]
        for i in (4,8,12):
            p = (self.points[edge[i]]+self.points[edge[34-i]])*.5 - H*2.65
            webs.append(self.add(p,(.5,1,0)))
        webs.append(edge[17])
        roots=[]
        for i in range(4):
            start = 4*i
            roots.append(edge[start:start+5]+[webs[i+1]]+edge[30-start:35-start]+[webs[i]])
        socket = rows[3][18:22]+[rows[i][21] for i in (4,5)]
        socket += rows[6][18:22][::-1]+[rows[i][18] for i in (5,4)]
        return roots,socket

    def finger(self,i):
        # All paths leave the same topology. The index and middle fingers
        # project farther while the little finger curls back sooner.
        z = CENTRES[i]
        if not self.closed:
            length=(45,58,64,59)[i]
            turn=(31,27,19,13)[i]
            spread=(-4.1,-1.7,.6,4.6)[i]
            def path(t):
                # A relaxed hand bends at the two joints, with flatter
                # bone between. Curl the little finger towards the palm
                # sooner and draw the remaining tips together.
                pip=max(0,t-.31)
                dip=max(0,t-.675)
                flex=.12*t+.89*pip+.79*dip
                return P(3.4-turn*flex,
                         9+length*t-turn*(.16*pip+.39*dip)-(4 if i==0 else 0),
                         z+spread*t+(6.9-1.6*i)*t*t)
        else:
            radial = (18.6,19.9,20.4,19.8)[i]
            reach = (2.74,3,3.25,3.17)[i]
            def path(t):
                # Round the two bends but leave the bone between them
                # nearly straight. The inside pad contacts the handle.
                a=.157+reach*t+.046*sin(t*tau)
                radius = radial+3.4*exp(-(t/.20)**2)+.62*cos(5.72*pi*t)
                x = (radius+(2.7 if self.bag else 0))*cos(a)
                y = (radius-(2.3 if self.bag else 0))*sin(a)
                # Bring the thumb side down over the grip and bring
                # the two shorter fingers up against its lower edge.
                rake=(1.4-i)*1.65*sin(pi*t)
                return P(x,y,z-.81*max(0,i-1)*t-1.9*sin(t*pi)+rake)
        return path

    def thumb(self):
        # Cubic path over the thenar mound. Keep a clear space behind
        # the index nail when opposing the four curled fingertips.
        if self.rain:
            points = [(-7,-36,28),(-34,-22,26),(-50,24,19),(-16,38,11)]
        elif self.bag:
            points = [(-11,-40,11),(-40,-30,28),(-46,16,24),(-19,32,14)]
        else:
            points = [(-21,-44,16),(-31,-32,36),(-27,-2,44),(-20,13,49)]
        a,b,c,d = [P(*p) for p in points]
        def path(t):
            s=1-t
            return a*(s*s*s)+b*(3*s*s*t)+c*(3*s*t*t)+d*(t*t*t)
        return path

    def digit(self, root, path, digit):
        c = self.cut
        thumb = digit==4
        prev = root
        for k,(t,scale) in enumerate(zip(STATIONS,RADII)):
            p = path(t)
            forward = (path(t+.022)-path(t-.022)).normalized()
            guide = F
            if thumb:
                guide = -F if self.closed else -X
            dorsal = forward.cross(guide).normalized()
            across = dorsal.cross(forward)
            r = (10.06 if thumb else WIDTHS[digit])*scale
            if thumb:
                r *= 1.0+.32*exp(-(t/.3)**2)
            row=[]
            for j in range(12):
                a = (j-2)*tau/12
                outer, across_nail = cos(a),sin(a)
                # Reserve the two outermost columns for curved sidewalls
                # where keratin grows out of the distal phalanx.
                if 9 <= k <= 11 and j in (1,3):
                    across_nail *= (1.06,1.28,1.22)[k-9]
                depth = outer*r
                if not thumb and t < .46:
                    depth *= 1.07
                if outer>0 and k in (4,8):
                    depth-=.55*outer*outer
                if outer>0 and k in (3,7):
                    depth += .71*outer
                if outer < 0:
                    # Flatten soft pads and indent the inner folds at
                    # flexion. The distal cushion is fuller than the shaft.
                    depth *= (.78 if self.closed else .98) + .24*exp(-((t-.873)/.1)**2)
                    if k in ((7,) if thumb else (3,7)):
                        depth *= .83
                if k>=9 and j in (1,2,3):
                    # Convex nail continuous with the fingertip, including
                    # a narrow rolled free edge at the last nail station.
                    depth=r*(.975-.29*across_nail*across_nail)
                    depth+=.8 if k==11 else .48 if k in (9,10) else -.12
                width = r
                if self.closed and not thumb:
                    # Pressure flattens the lateral pad against its neighbour.
                    width = (8.04,8.67,8.87,8.46)[digit]*min(1,scale*1.077)
                    width *= 1-.033*sin(2*pi*t)**2
                vertex = p + depth*dorsal + (width*across_nail)*across
                if self.closed and not thumb and outer < 0:
                    # Flatten the weight-bearing pads against the grip.
                    # Angular folds between pads stay clear of the handle.
                    target = 9.44 if self.bag else 11.13-.0175*vertex.z
                    dist = sqrt(vertex.x**2+vertex.y**2)
                    contact = exp(-((t-.52)/.096)**2)
                    if self.rain:
                        contact += .95*exp(-((t-.85)/.068)**2)
                    push = (target/dist-1)*outer**4*contact
                    vertex.x *= 1+push
                    vertex.y *= 1+push
                row.append(self.add(vertex,(t,.5+.5*across_nail,(6 if thumb else 3)+outer)))
            if thumb and not k:
                # Align the first thumb loop to the curved socket, preserving
                # traversal so every edge is shared with the opposite winding.
                def distance(shift):
                    return sum((self.points[idx]-self.points[row[j]]).length_squared
                               for j,idx in enumerate(root[shift:]+root[:shift]))
                start = min(range(12),key=distance)
                prev=root[start:]+root[:start]
            for j in range(12):
                mat = self.skin if k==0 else self.pad
                if k in (3,7):
                    mat = self.knuckle if j in (0,1,2,3) else self.crease if 6<=j<=9 else mat
                if j in (1,2):
                    if k in (10,11): mat=self.nail
                    if k==12: mat=self.rim
                l = (j+1)%12
                c.face(mat,(prev[j],prev[l],row[l],row[j]))
            prev = row
        tip = self.add(path(1),(1,.5,6 if thumb else 3))
        for j in range(12):
            c.face(self.pad,(prev[j],prev[(j+1)%12],tip))

    def make(self):
        roots,socket = self.palm()
        for i,root in enumerate(roots):
            self.digit(root,self.finger(i),i)
        self.digit(socket,self.thumb(),4)
        # Ring progression from dorsal to radial is left handed. Only
        # the bag frame preserves that handedness after world conversion.
        if self.bag:
            self.cut.polys = [(m,f[::-1],s) for m,f,s in self.cut.polys]
        return self.cut.finish()


def build(group,key):
    return [Hand(group,key).make()]
