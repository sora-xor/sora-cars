"""手葉 · Individual folded laminae for the closest shoots.

One unit includes the stalk. The upper face looks toward +Z. Across the
surface, u is distance to the rib and v follows the rib to the tip.
"""
from math import cos, sin, radians, tau, pi, sqrt

KINDS = ('ginkgo','keyaki','plane','maple','cherry','beech','oak','sugi','pine')


class Blade:
    def __init__(self, key):
        self.key = key
        self.points, self.veins, self.tint, self.faces = [], [], [], []

    def point(self,x,y,z,u,v,shade):
        self.points.append((x,y,z))
        self.veins.append((u,v))
        if type(shade) is tuple:
            self.tint.append(shade)
        else:
            self.tint.append((shade,shade,shade))
        return len(self.points)-1

    def tri(self,a,b,c):
        x,y,z = [self.points[i] for i in (a,b,c)]
        area=(y[0]-x[0])*(z[1]-x[1])-(y[1]-x[1])*(z[0]-x[0])
        assert abs(area)>1.e-9, (x,y,z)
        self.faces.append((a,b,c) if area>0 else (a,c,b))

    def join(self,spine,side):
        self.tri(spine[0],spine[1],side[0])
        for j in range(1,len(side)):
            self.tri(spine[j],side[j-1],side[j])
            self.tri(spine[j],side[j],spine[j+1])
        self.tri(spine[-2],side[-1],spine[-1])

    def stem(self,h,w):
        """Stalk capped at the cut end and tucked through the lamina."""
        rows=[]
        for t,k in [(0,1.17),(.43,.98),(.86,.72),(1,.68),(1+.018/h,.31)]:
            r=w*k
            cx=.035*h*sin(t*pi)
            cz=.035*h*sin(t*tau)-.48*r
            row=[]
            for j in range(6):
                q=tau*j/6
                shade=.75+.34*t+.1*sin(q)
                row.append(self.point(cx+r*cos(q),t*h,cz+r*sin(q),r*cos(q),min(-.002,t-1),
                                      (1.32*shade,.77*shade,.58*shade)))
            rows.append(row)
        for a,b in zip(rows,rows[1:]):
            for j in range(6):
                self.faces.extend(((a[j-1],b[j-1],b[j]),(a[j-1],b[j],a[j])))
        for j in range(1,5):
            self.faces.extend(((rows[0][0],rows[0][j],rows[0][j+1]),
                               (rows[-1][0],rows[-1][j+1],rows[-1][j])))


def palmate(key):
    """Blades cut into seven long maple lobes or five broad plane lobes.

    Lobes meet at shared sinus points. Duplicate only the seam vertices
    where the two ribs need distinct local vein coordinates.
    """
    maple=key=='maple'
    h=.352 if maple else .294
    # Bearing, relative length and amplitude of the shoulder.
    if maple:
        specs=[(-114,.44,.104),(-77,.727,.124),(-40,.90,.136),
               (0,1,.138),(42,.934,.145),(81,.697,.112),(118,.404,.105)]
        valley=[.11,.158,.247,.297,.275,.216,.166,.103]
    else:
        specs=[(-99,.605,.207),(-52,.837,.221),(0,1,.269),(48,.87,.236),(103,.563,.18)]
        valley=[.261,.388,.507,.548,.371,.267]
    blade=Blade(key)
    blade.stem(h,.0072 if maple else .0087)
    angles=[radians(a) for a,_,_ in specs]
    bounds=[radians(-151)] + [(.5*(a+b)) for a,b in zip(angles,angles[1:])] + [radians(157)]
    def height(x,y):
        f=(y-h)/(1-h)
        return .081*sin(3.35*f)-.047*f*f+.105*x*(f-.41)+.036*sin(x*9.4)*f
    notches=[]
    for a,d in zip(bounds,valley):
        x,y=(1-h)*d*sin(a),h+(1-h)*d*cos(a)
        notches.append((x,y,height(x,y)-.032*d))
    for j,(a,reach,shoulder) in enumerate(specs):
        ang=angles[j]
        e=(sin(ang),cos(ang))
        f=(cos(ang),-sin(ang))
        length=reach*(1-h)
        n=(8 if abs(a)>70 else 12)
        # Width of each side at its basal notch, projected onto the rib.
        def from_notch(p):
            x,y=p[0],p[1]-h
            return (x*e[0]+y*e[1])/length,x*f[0]+y*f[1]
        corners=[from_notch(n) for n in notches[j:j+2]]
        start=max(t for t,w in corners)
        stations=[0]+[start+(1-start)*i/n for i in range(n)]+[1]
        bend=.012*sin(3.14*j+.461)
        def axis(t):
            r=bend*sin(pi*t)*t
            return length*t*e[0]+r*f[0],h+length*t*e[1]+r*f[1]
        spine=[]
        for t in stations:
            x,y=axis(t)
            z=height(x,y)+.011*sin(pi*t)+.014*sin(4*j)*t*t
            spine.append(blade.point(x,y,z,0,t,1.063+.015*cos(t*4)))
        for side in (0,1):
            sign=side*2-1
            t0,u0=corners[side]
            edge=[blade.point(*notches[j+side],u0,t0,.87)]
            for i in range(1,n):
                s=i/n
                a0=sign*shoulder*(1-h)
                # Alternate fine teeth, leaving uninterrupted sinuses.
                if maple:
                    tooth=1 if i%2 else .79
                    width=sin(pi*s**.69)**.89
                else:
                    tooth=1.04 if i%4==2 else .83 if i%4==1 else .96
                    width=sin(pi*s**.71)**.91
                t=t0+(1-t0)*(s+(.012 if i%2 else -.013))
                w=(u0*(1-s)**3+a0*width)*tooth*(1+.04*sin(4*i+sign*j))
                # Stay inside this rib's angular sector. Matching both
                # margins exactly at the sinus avoids folding one lobe
                # back over its neighbour at the first serration.
                cap=abs(u0)*t/t0-sign*bend*sin(pi*t)*t
                w=sign*min(abs(w),cap*(1-.31*s**.68))
                x,y=axis(t)
                x+=w*f[0]
                y+=w*f[1]
                z=height(x,y)-.19*abs(w)+.009*sin(2.73*i+j+side)*sin(pi*s)+.014*sin(4*j)*t*t
                lum=.875+.115*sin(i*3.4+side+j)+.068*s
                edge.append(blade.point(x,y,z,w,t,(lum*1.065,lum,.96*lum)))
            blade.join(spine,edge)
    return blade


def ovoid(key):
    """Each margin shares a fold with a rib, ending in a staggered row of teeth."""
    h,w,n,spread,tip,scale={
        'keyaki':(.081,.188,17,.68,.95,.0082),
        'cherry':(.179,.199,17,.64,.81,.0067),
        'beech': (.125,.247,15,.79,.62,.0071),
        'oak':   (.079,.224,16,1.19,.53,.0077),
    }[key]
    blade=Blade(key)
    blade.stem(h,scale)
    phase={'keyaki':1.,'cherry':2.21,'beech':.4,'oak':4.2}[key]

    def mid(t):
        return (.021*sin(t*4.76+phase)*t,
                h+(1-h)*t,
                .073*sin(t*3.7)-(.051*t**4)+.015*sin(8*t+phase)*t)
    def lamina(t,lateral,wave):
        x,y,z=mid(t)
        z+=-.13*abs(lateral)+.11*lateral*(t-.55)+.032*lateral*sin(7*t+phase)+wave
        return x+lateral,y,z

    rib=[blade.point(*mid(j/n),0,j/n,1.066+.032*sin(1.7*j)) for j in range(n+1)]
    for sign in [-1,1]:
        folded=[]
        for j in range(1,n):
            t=(j-.22)/n
            width=sign*w*sin(pi*t**spread)**tip
            offset=width*(.41+.016*cos(phase+3*j))
            z=.0075*sin(2.6*j+sign*phase)
            folded.append(blade.point(*lamina(t,offset,z),offset,t,.936+.062*cos(j*1.97)))
        blade.join(rib,folded)
        previous=None
        for j in range(1,n):
            for second in (0,1):
                t=(j-.38+second*.57+.125*sign)/n
                if key=='oak':
                    # Shallow shoulders around the broad, blunt terminal lobe.
                    tooth=.914+.115*sin(4.37*(j+second*.55)+sign*2)
                elif key=='beech':
                    tooth=.972+.042*sin(j*1.91+second+phase*sign)
                elif key=='cherry':
                    tooth=1.013 if second else .925
                else:
                    tooth=1 if second else .882
                offset=sign*w*sin(pi*t**spread)**tip*tooth
                offset*=1+.018*sin(j*2.245+sign*phase)
                if key=='keyaki' and sign<0:
                    offset*=.914
                wave=(.013*sin(2.6*j+sign*phase+second)-.017*cos(2*t*pi+phase))*sin(t*pi)
                shade=.93+.055*sin(j*.93+phase)+.076*(second-.5)
                margin=blade.point(*lamina(t,offset,wave),offset,t,(shade*1.072,shade,.924*shade))
                if previous is None:
                    blade.tri(margin,rib[0],folded[0])
                else:
                    blade.tri(previous,margin,folded[j-1])
                    if not second:
                        blade.tri(folded[j-2],previous,folded[j-1])
                previous=margin
        blade.tri(rib[-1],previous,folded[-1])
    return blade


def ginkgo():
    """Scalloped fan with radiating pleats and an asymmetric median cleft."""
    blade=Blade('ginkgo')
    h=.394
    blade.stem(h,.0062)
    base=blade.point(0,h,0,0,0,1.016)
    prev=None
    for j in range(33):
        a=(j-16)/16
        ang=radians(a*(75 if a<0 else 71))
        q=.599-.08*abs(a)**2-.012*cos(29*a+.43)-.008*sin(42*a+.33)
        if j==16: q-=.153
        if j==15: q-=.027
        if j==17: q-=.046
        row=[]
        for d in (.29,.689,1.):
            t=q*d
            x=t*sin(ang)*(.948+.074*d)
            y=h+t*cos(ang)-.053*d*(1-d)*abs(a)
            z=.045*sin(3*d)-.033*d*d+.013*d*cos(j*pi)+.045*d*sin(6*a+.3)+.059*x
            tint=1+.093*cos(j*pi)-.043*d+.028*sin(j*4.2+d)
            # Signed arc distance makes u/v constant along a fan vein.
            u=t*ang
            row.append(blade.point(x,y,z,u,d,(tint,tint,tint*.85)))
        if prev:
            blade.tri(base,prev[0],row[0])
            for k in (1,2):
                blade.tri(prev[k-1],prev[k],row[k])
                blade.tri(row[k-1],prev[k-1],row[k])
        prev=row
    # The cleft drops below the two lobes. Use the higher one as length.
    peak=max(p[1] for p in blade.points)
    blade.points=[(x,y/peak,z) for x,y,z in blade.points]
    return blade


def needle(key):
    """One bent needle with a four-sided or semicircular cross-section."""
    blade=Blade(key)
    cedar=key=='sugi'
    # Folded cedar needle, flattened pine needle with a round outside.
    profile=([(-1,0),(0,.86),(1,0),(0,-.74)] if cedar else
             [(-1,0),(-.61,.63),(0,.86),(.71,.62),(1,0),(0,-.14)])
    prev=None
    for j,(t,girth) in enumerate([(0,.82),(.12,1),(.33,.96),(.56,.81),(.76,.58 if cedar else .86),
                                  (.9,.3 if cedar else .58),(1,.047 if cedar else .124)]):
        row=[]
        for k,(a,b) in enumerate(profile):
            z=(.224*t*t-.085*t if cedar else .046*t*t+.014*sin(t*4.1))
            x=(.091*t*t if cedar else .047*t*t-.021*t)
            r=girth*(.055 if cedar else .0082)
            tint=(.65+.45*t)+.132*(1-abs(a))
            if not cedar and j==0: c=(1.47,.906,.571)
            else: c=(tint*(1+.18*t*t),tint,tint*(1-.186*t))
            row.append(blade.point(x+a*r,t,z+b*r,a*r,t,c))
        if prev:
            for k in range(len(row)):
                blade.faces.extend(((prev[k-1],prev[k],row[k-1]),(row[k-1],prev[k],row[k])))
        else:
            for k in range(1,len(row)-1):
                blade.faces.append((row[0],row[k+1],row[k]))
        prev=row
    for k in range(1,len(row)-1):
        blade.faces.append((row[0],row[k],row[k+1]))
    return blade


def blade(key):
    if key in ('maple','plane'): return palmate(key)
    if key in ('sugi','pine'): return needle(key)
    if key=='ginkgo': return ginkgo()
    return ovoid(key)
