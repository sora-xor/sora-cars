"""木の葉 · Close specimens for the final centimetres of the approach.

The local Y span, sockets and lobe bearings follow the Ha templates.
The upper surface faces +Z. Veins run towards the tips in local v.
"""
from math import cos, sin, radians, tau, pi

KINDS=('ginkgo','keyaki','plane','maple','cherry','beech','oak','sugi','pine')


class Blade:
    def __init__(self,key):
        self.key=key
        self.points,self.veins,self.tint,self.faces=[],[],[],[]

    def point(self,x,y,z,u,v,shade):
        self.points.append((x,y,z))
        self.veins.append((u,v))
        self.tint.append(shade if isinstance(shade,tuple) else (shade,)*3)
        return len(self.points)-1

    def petiole(self,h,w):
        """A fluted petiole with a swollen node and a shallow upper channel."""
        rows=[]
        for t,girth in [(0,1.05),(.048,1.19),(.122,1.04),(.32,1),(.58,.92),
                        (.785,.8),(.932,.75),(1,.71),(1+.014/h,.29)]:
            cx=.035*h*sin(pi*t)
            cz=.035*h*sin(t*tau)-.42*w*girth
            row=[]
            for j in range(8):
                angle=tau*j/8
                r=girth*w*(1-.22*max(0,sin(angle))**7)
                shade=(.79+.22*t)*(1+.11*sin(angle)-.07*sin(angle*3))
                row.append(self.point(cx+r*cos(angle),t*h,cz+r*sin(angle),r*cos(angle),min(-.019,t-1),
                                      (1.29*shade,.769*shade,.59*shade)))
            rows.append(row)
        for a,b in zip(rows,rows[1:]):
            for j in range(8):
                self.faces.extend(((a[j-1],b[j-1],b[j]),(a[j-1],b[j],a[j])))
        for j in range(1,7):
            self.faces.extend(((rows[0][0],rows[0][j],rows[0][j+1]),
                               (rows[-1][0],rows[-1][j+1],rows[-1][j])))

    def band(self,inside,outside,sign):
        """Weave adjacent rows. At a tooth, favour short diagonals and
        positive area, so a returning point cannot fold the surface over."""
        a,b=inside,outside
        assert a[0]==b[0] and a[-1]==b[-1]
        cost={(1,1):(0,None,(a[0],a[1],b[1]))}
        def offer(i,j,source,tri):
            if source not in cost:return
            p,q,r=[self.points[k] for k in tri]
            u,v=q[0]-p[0],q[1]-p[1]
            x,y=r[0]-p[0],r[1]-p[1]
            area=sign*(v*x-u*y)
            if area<1e-8:return
            ratio=(u*u+v*v+x*x+y*y-u*x-v*y)/area
            merit=cost[source][0]+ratio
            if (i,j) not in cost or merit<cost[i,j][0]:
                cost[i,j]=(merit,source,tri)
        for i in range(1,len(a)-1):
            for j in range(1,len(b)-1):
                if i>1:offer(i,j,(i-1,j),(a[i-1],a[i],b[j]))
                if j>1:offer(i,j,(i,j-1),(a[i],b[j],b[j-1]))
        last=(len(a)-2,len(b)-2)
        assert last in cost,(self.key,sign,a[:4],b[:4])
        self.faces.append((a[-2],b[-2],a[-1]) if sign>0 else (a[-2],a[-1],b[-2]))
        while last:
            _,last,(p,q,r)=cost[last]
            self.faces.append((p,r,q) if sign>0 else (p,q,r))


def palmate(key):
    """Seven maple lobes or five plane lobes. Neighbouring fans share
    their physical sinus while preserving separate rib coordinates."""
    maple=key=='maple'
    h=.352 if maple else .294
    if maple:
        specs=[(-114,.44,.104),(-77,.727,.124),(-40,.90,.136),
               (0,1,.138),(42,.934,.145),(81,.697,.112),(118,.404,.105)]
        valley=[.11,.158,.247,.297,.275,.216,.166,.103]
    else:
        specs=[(-99,.605,.207),(-52,.837,.221),(0,1,.269),(48,.87,.236),(103,.563,.18)]
        valley=[.261,.388,.507,.548,.371,.267]
    b=Blade(key)
    b.petiole(h,.0072 if maple else .0087)
    angles=[radians(a) for a,_,_ in specs]
    bounds=[radians(-151)] + [(.5*(a+c)) for a,c in zip(angles,angles[1:])] + [radians(157)]
    def height(x,y):
        f=(y-h)/(1-h)
        return .081*sin(3.35*f)-.047*f*f+.105*x*(f-.41)+.036*sin(x*9.4)*f
    valleys=[]
    for a,d in zip(bounds,valley):
        x,y=(1-h)*d*sin(a),h+(1-h)*d*cos(a)
        valleys.append((x,y,height(x,y)-.032*d))
    for j,(azimuth,reach,half) in enumerate(specs):
        ang=angles[j]
        e=(sin(ang),cos(ang))
        f=(cos(ang),-sin(ang))
        length=reach*(1-h)
        bend=.012*sin(3.14*j+.461)
        def surface(t,w):
            r=bend*sin(pi*t)*t+w
            x=length*t*e[0]+r*f[0]
            y=h+length*t*e[1]+r*f[1]
            z=height(x,y)+.014*sin(4*j)*t*t
            return x,y,z
        n=round(6+6*reach) if maple else 15
        ridge=[]
        for step in range(n+1):
            t=step/n
            x,y,z=surface(t,0)
            z+=.013*sin(pi*t)**.71
            ridge.append(b.point(x,y,z,0,t,1.12-.076*t))
        for side in (0,1):
            sign=side*2-1
            phase=.87*j+sign*.827
            notch=valleys[j+side]
            x,y=notch[0],notch[1]-h
            t0=(x*e[0]+y*e[1])/length
            u0=x*f[0]+y*f[1]
            def envelope(t):
                if t<t0:
                    return abs(u0)*t/t0
                s=(t-t0)/(1-t0)
                cap=abs(u0)*t/t0-sign*bend*sin(pi*t)*t
                principal=sin(pi*s**(.69 if maple else .71))**.90
                taper=(1-s)**3
                w=abs(u0)*taper+half*(1-h)*principal
                w*=1-(.071 if maple else .046)*sin(pi*s)**.67
                return min(w,cap*(1-.31*s**.68))
            previous=ridge
            # The two narrow bands alongside a midrib catch the highlight
            # before it falls into the outer, lightly corrugated panel.
            for m in range(2):
                row=[]
                count=(n-1 if m==0 else n+1) if maple else (12 if m==0 else 17)
                for step in range(1,count+1):
                    t=(step+.14*sin(step*.71+phase))/(count+1)
                    width=envelope(t)
                    raw=(.0052 if maple else .0071)*(1-.54*t)
                    offset=min(.27*width,raw) if m==0 else width*(.53+.046*cos(step*2.27+phase))
                    w=sign*offset
                    x,y,z=surface(t,w)
                    if m==0:
                        z+=.0091*sin(pi*t)**.71
                        shade=.987+.041*sin(t*9+phase)
                    else:
                        z+=(.0034*cos(t*38+phase)+.0019*sin(t*18-phase))*sin(pi*t)-.087*offset
                        shade=.96+.062*cos(t*30+phase)
                    row.append(b.point(x,y,z,w,t,shade))
                row=[ridge[0],*row,ridge[-1]]
                b.band(previous,row,sign)
                previous=row

            edge=[ridge[0],b.point(*notch,u0,t0,.884)]
            # A long cutting edge and a tiny return form a forward-facing
            # cusp. Short intermediate teeth sit between the larger ones.
            teeth=round(6+7*reach) if maple else 11
            for k in range(teeth):
                for part,q in enumerate((.14,.707,.86)):
                    s=(k+q+.062*sin(k*1.97+phase))/teeth
                    t=t0+(1-t0)*s
                    root=sin(pi*s)**.48
                    amp=(.081+.024*sin(k*2.4+phase)) if maple else (.117+.065*sin(k*1.86+phase))
                    factor=1+amp*(-.56,.81,-.53)[part]*root
                    factor*=1+.029*sin(31*s+phase)*sin(pi*s)
                    w=sign*envelope(t)*factor
                    x,y,z=surface(t,w)
                    z+=-.163*abs(w)+(.007*sin(24*s+phase)+.0038*sin(s*41-phase))*sin(pi*s)
                    z+=.0029*root*(part==1)
                    shade=.909+.042*sin(28*s+phase)+(.105 if part==1 else .014)
                    edge.append(b.point(x,y,z,w,t,(1.057*shade,shade,.913*shade)))
            edge.append(ridge[-1])
            b.band(previous,edge,sign)
    return b


def ovoid(key):
    """Asymmetric broad blades around a raised rib, with curled margins,
    radiating folds and differently shaped teeth for each species."""
    h,w,spread,tip,r,phase,teeth={
        'keyaki':(.081,.188,.68,.95,.0082,1.,18),
        'cherry':(.179,.199,.64,.81,.0067,2.21,29),
        'beech': (.125,.247,.79,.62,.0071,.4,10),
        'oak':   (.079,.224,1.19,.53,.0077,4.2,11),
    }[key]
    b=Blade(key)
    b.petiole(h,r)
    def mid(t):
        return (.021*sin(t*4.76+phase)*t,
                h+(1-h)*t,
                .073*sin(t*3.7)-.051*t**4+.015*sin(8*t+phase)*t)
    def vein(t):
        x,y,z=mid(t)
        return b.point(x,y,z+.0061*sin(pi*t)**.46,0,t,1.158-.121*t)
    rib=[vein(j/30) for j in range(31)]
    for sign in [-1,1]:
        phi=phase+.754*sign
        def field(t):
            width=w*sin(pi*t**spread)**tip
            width*=1+.024*sin(20*t+phi)+.026*sin(8*t+sign*phase)
            if key=='keyaki' and sign<0:width*=.914
            return width
        def tissue(t,offset):
            u=sign*offset
            x,y,z=mid(t)
            f=offset/field(t)
            # Fold the blade lightly between its lateral veins. The
            # wrinkles lose amplitude as they converge on the midrib.
            offsetWave=t*11-offset*(4.5+1.55*t)+.13*sin(7*t+phi)
            wrinkle=.008*sin(tau*offsetWave+phi)
            edge=.009*sin(22*t+phi)-.013*cos(8*t+phi)
            z+=-.114*offset+.115*u*(t-.55)+.038*u*sin(7*t+phase)
            z+=(wrinkle*f+edge*f*f)*sin(pi*t)**.63
            return x+u,y,z
        previous=rib
        for j,(fraction,count) in enumerate([(.04,24),(.26,32),(.53,40),(.79,46)]):
            row=[]
            for k in range(count):
                t=(k+1+.16*cos(phi+k*1.95))/(count+1)
                width=field(t)
                if not j:offset=min(width*.13,.0091*(1-.58*t))
                else:offset=width*(fraction+.022*sin(k*1.2+phi))
                x,y,z=tissue(t,offset)
                if not j:z+=.00081*sin(pi*t)
                shade=.976+.057*cos(t*41-offset*13+phi)+.049*sin(t*12+phase)
                row.append(b.point(x,y,z,sign*offset,t,shade))
            row=[rib[0],*row,rib[-1]]
            b.band(previous,row,sign)
            previous=row
        edge=[rib[0]]
        for k in range(teeth):
            if key=='keyaki':
                cusp=[(.05,-.063),(.36,-.04),(.62,.024),(.844,.102),(.905,-.056)]
            elif key=='cherry':
                cusp=[(.1,-.043),(.602,.017),(.837,.052),(.889,-.037)]
            else:
                cusp=[((m+.5)/9,0) for m in range(9)]
            for q,detail in cusp:
                t=(k+q+(.036*cos(k*1.832+phi)))/teeth
                t+=sign*.12/teeth*sin(pi*t)
                if key=='oak':
                    a=tau*(t*teeth+.157*sin(22*t+phi))+phi
                    detail=.100*sin(a)-.034*cos(2*a)+.025*sin(3*a)
                elif key=='beech':
                    a=tau*t*teeth+phi+.395*sin(24*t)
                    detail=.042*cos(a)+.009*sin(2*a)
                else:detail*=1+.23*cos(2.37*k+phi)
                tooth=detail*sin(pi*t)**.39
                offset=field(t)*(1+tooth)
                x,y,z=tissue(t,offset)
                shade=.971+.062*sin(26*t+phi)+.57*tooth
                edge.append(b.point(x,y,z+.024*tooth,sign*offset,t,(1.076*shade,shade,.901*shade)))
        edge.append(rib[-1])
        b.band(previous,edge,sign)
    return b


def ginkgo():
    """Two pleated fans and an unequal central cleft. Short nicks
    interrupt the rounded upper margin between the radial veins."""
    b=Blade('ginkgo')
    h=.394
    b.petiole(h,.0062)
    base=b.point(0,h,0,0,0,1.058)
    prev=None
    for j in range(105):
        a=(j-52)/52
        ang=radians(a*(75 if a<0 else 71))
        q=.599-.08*abs(a)**2-.012*cos(29*a+.43)-.008*sin(42*a+.33)
        q+=.0045*sin(83*a+.27)+.0038*cos(113*a+.85)
        q-=.155*max(0,1-(abs(a)/(.067 if a<0 else .085))**.53)
        for cut in (-.831,-.397,.43,.671):
            q-=.023*max(0,1-abs(a-cut)/.023)
        row=[]
        for d in (.14,.31,.51,.704,.862,1.):
            t=q*d
            x=t*sin(ang)*(.948+.074*d)
            y=h+t*cos(ang)-.053*d*(1-d)*abs(a)
            pleat=cos(16*pi*a+.36*sin(a*8))
            z=.045*sin(3*d)-.033*d*d+.012*d*pleat+.045*d*sin(6*a+.3)+.059*x
            z+=.003*d*d*sin(a*109+3*d)
            tint=1+.071*pleat-.043*d+.028*sin(j*2.1+d)
            row.append(b.point(x,y,z,t*ang,d,(tint,tint,tint*.85)))
        if prev:
            b.faces.append((base,row[0],prev[0]))
            for k in range(1,len(row)):
                b.faces.extend(((prev[k-1],row[k],prev[k]),(row[k-1],row[k],prev[k-1])))
        prev=row
    peak=max(p[1] for p in b.points)
    b.points=[(x,y/peak,z) for x,y,z in b.points]
    return b


def needle(key):
    """A rounded keel and narrow underside on cedar. The longer paired
    pine needle has a flattened inner face and a sheathed cut base."""
    b=Blade(key)
    cedar=key=='sugi'
    profile=([(-1,0),(-.51,.54),(0,.86),(.51,.54),(1,0),(.58,-.424),(0,-.74),(-.58,-.424)] if cedar else
             [(-1,0),(-.827,.46),(-.40,.789),(.15,.86),(.62,.645),(.962,.304),(1,0),(0,-.14)])
    prev=None
    for j,(t,girth) in enumerate([(0,.82),(.072,.97),(.18,1),(.356,.947),(.54,.839),
                                  (.708,.66 if cedar else .87),(.852,.41 if cedar else .70),
                                  (.953,.176 if cedar else .42),(1,.047 if cedar else .09)]):
        if t==1:
            x,z=(.091,.139) if cedar else (.026,.046+.014*sin(4.1))
            apex=b.point(x,t,z,0,t,(1.37,1.19,.942))
            for k in range(len(prev)):
                b.faces.append((prev[k-1],prev[k],apex))
            break
        row=[]
        for a,f in profile:
            z=.224*t*t-.085*t if cedar else .046*t*t+.014*sin(t*4.1)
            x=.091*t*t if cedar else .047*t*t-.021*t
            r=girth*(.055 if cedar else .0082)
            tint=(.646+.46*t)+.125*(1-abs(a))+.052*f
            if not cedar and j==0: c=(1.47,.906,.571)
            else:c=(tint*(1+.18*t*t),tint,tint*(1-.186*t))
            row.append(b.point(x+a*r,t,z+f*r,a*r,t,c))
        if prev:
            for k in range(len(row)):
                b.faces.extend(((prev[k-1],prev[k],row[k-1]),(row[k-1],prev[k],row[k])))
        else:
            for k in range(1,len(row)-1):
                b.faces.append((row[0],row[k+1],row[k]))
        prev=row
    return b


def blade(key):
    if key in ('maple','plane'):return palmate(key)
    if key in ('sugi','pine'):return needle(key)
    if key=='ginkgo':return ginkgo()
    return ovoid(key)
