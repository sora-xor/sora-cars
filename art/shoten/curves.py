"""Counter-distance surfaces, in metres. Preserve the angles of cut joinery."""
from math import cos, sin, tau, pi, sqrt
from mathutils import Vector


def sections(r):
    # Limit chord error to roughly 0.25–0.55 mm on round rims. Small
    # steel hardware needs fewer steps than a full bamboo steamer.
    return 12 if r < .011 else 16 if r < .022 else 24 if r < .045 else 32 if r < .10 else 44 if r < .20 else 60


def rounded(profile, softness=.34, steps=4):
    """Quadratic fillets leave a straight land between adjacent corners."""
    yield profile[0]
    for (a,b),(x,y),(c,d) in zip(profile, profile[1:], profile[2:]):
        da=sqrt((x-a)**2+(y-b)**2)
        dc=sqrt((x-c)**2+(y-d)**2)
        if abs((a-x)*(d-y)-(b-y)*(c-x)) < da*dc*.085:
            yield x,y
            continue
        # Keep the rolled part short where the lip meets a long wall.
        length=softness*min(da,dc)
        for j in range(steps+1):
            t=j/steps
            u=length*(1-t)**2/da
            v=length*t*t/dc
            yield x+(a-x)*u+(c-x)*v,y+(b-y)*u+(d-y)*v
    yield profile[-1]


def counter_workshop(workshop):
    class Counter(workshop):
        def __init__(self,label):
            super().__init__(label)
            self.stock=False

        def cap(self,m,ring,point=None):
            # A fan avoids long, grazing triangles on convex curved ends.
            if point is None:
                point=tuple(sum(self.verts[i][k] for i in ring)/len(ring) for k in range(3))
            mid=self.ring([point])[0]
            for j,i in enumerate(ring):
                self.face(m,[ring[j-1],i,mid])

        def skin(self,m,rings,caps=True):
            start=prev=self.ring(rings[0])
            for ring in rings[1:]:
                nxt=self.ring(ring)
                self.bridge(m,prev,nxt)
                prev=nxt
            if caps:
                self.cap(m,start[::-1])
                self.cap(m,prev)
            return start,prev

        def spin(self,m,x,y,z,profile,n=10,caps=True):
            radius=max(r for _,r in profile)
            count=max(n,sections(radius))
            # Thin cuffs keep a crisp boundary. Round the shoulders of
            # vessels and the returns over the rim of a basket.
            profile=list(rounded(profile,.37,3 if radius<.12 else 4))
            circle=[(cos(tau*i/count),sin(tau*i/count)) for i in range(count)]
            self.skin(m,[[(x+u*r,y+v*r,z+h) for u,v in circle] for h,r in profile],caps)

        def rod(self,m,a,b,r,n=8):
            if not self.stock:
                return super().rod(m,a,b,r,n)
            u,v=self.axes(a,b)
            count=max(n,sections(r))
            offsets=[r*(cos(tau*j/count)*u+sin(tau*j/count)*v) for j in range(count)]
            self.skin(m,[[Vector(k)+p for p in offsets] for k in (a,b)])

        def tube(self,m,points,r,n=6,loop=False):
            if not self.stock:
                return super().tube(m,points,r,n,loop)
            if not loop:
                # Transport the circular section around faucet elbows,
                # wire hangers, and the inside return of a cup handle.
                path=[Vector(p) for p in points]
                pts=[path[0]]
                for a,b,c in zip(path,path[1:],path[2:]):
                    for j in range(5):
                        t=j/4
                        pts.append(b+.41*((a-b)*(1-t)**2+(c-b)*t*t))
                points=pts+[path[-1]]
            super().tube(m,points,r,max(n,10 if r<.01 else 14),loop)

        def box(self,m,x,y,z,w,d,h,r=0,segments=1):
            if not self.stock or not r:
                return super().box(m,x,y,z,w,d,h,r,segments)
            # The vertical roundover is independent of the plan radius.
            # Give the block a continuous shoulder rather than a 45° chamfer.
            lip=min(.76*r,.27*h,.017)
            n=max(segments,3 if r<.023 else 5 if r<.055 else 7)
            rings=[]
            for sign in (-1,1):
                for j in range(4):
                    a=(j if sign==1 else 3-j)*pi/6
                    k=z+sign*(h*.5-lip+lip*sin(a))
                    e=lip*(1-cos(a))
                    rings.append([(u,v,k) for u,v in self.rect(x,y,w-2*e,d-2*e,r-e,n)])
            self.skin(m,rings)

        def dough(self,m,x,y,z,a,b,h,rise,seam,phase):
            # Softly flattened base, swollen sides and continuously
            # rounded dome. Keep the stamped face tangent at its centre.
            n=32 if self.label=='manju' else 24 if self.label=='engawa' else 20
            bands=13 if n==32 else 10 if n==24 else 8
            rings=[]
            for j in range(bands):
                theta=-.92+(pi*.5+.92)*j/bands
                scale=cos(theta)
                height=(sin(theta)+sin(.92))/(1+sin(.92))
                ring=[]
                for i in range(n):
                    t=tau*i/n
                    lobe=.51*cos(3*t+phase)+.31*sin(5*t+phase*2)+.18*cos(2*t-phase)
                    r=scale*(1+seam*lobe*scale-.055*height)
                    k=z+h*(height+.023*lobe*scale*scale*sin(height*pi))+r*rise*sin(t)
                    ring.append((x+a*r*cos(t),y+b*r*sin(t),k))
                rings.append(ring)
            bottom,top=self.skin(m,rings,False)
            self.cap(m,bottom[::-1])
            self.cap(m,top,(x,y,z+h))

        def pickle(self,m,x,y,z,yaw,v,scale,flavor):
            rings=[]
            # Cucumber slices have a sharper cut end. Eggplants taper to
            # a neck at the stalk. A slight bend and flute run lengthwise.
            profile=([(-1,.07),(-.93,.31),(-.74,.52),(-.36,.74),(.20,.96),
                      (.57,1.),(.82,.85),(.97,.47),(1,.13)] if flavor else
                     [(-1,.64),(-.97,.75),(-.52,.82),(.18,.98),(.61,.98),(.95,.81),(1,.68)])
            for f,r in rounded(profile,.43,2):
                ring=[]
                for i in range(20):
                    t=tau*i/20
                    d=v*r*(1+.035*cos(t*5+f*.71)+.014*sin(t*7-f))
                    px=f*.106*scale
                    py=d*cos(t)+f*f*.014
                    ring.append((x+px*cos(yaw)-py*sin(yaw),y+px*sin(yaw)+py*cos(yaw),
                                 z+.037-f*.019+d*sin(t)))
                rings.append(ring)
            self.skin(m,rings)

        def aburaage(self,m,x,y,z,yaw,samples):
            # Delicate pillow with an uneven seam around the fried edge.
            rings=[]
            phase=sum(samples)*97.
            for k,r in [(-.021,.83),(-.018,.925),(-.01,.984),(.003,1),(.013,.985),
                        (.019,.938),(.022,.862),(.024,.724),(.027,.47)]:
                ring=[]
                for u,v in self.rect(0,0,.227*r,.206*r,.032*r,5):
                    puff=.0041*sin(42*u+phase)*cos(35*v-phase)+.002*cos(76*v+21*u)
                    ring.append((x+u*cos(yaw)-v*sin(yaw),y+v*cos(yaw)+u*sin(yaw),z+k+puff*r))
                rings.append(ring)
            self.skin(m,rings)

    return Counter


def sashimi(w,m,skin,x,y,z,a,b,k):
    """Slight twist left by the knife, cut against the grain."""
    turn=.059*sin(12*x+9*y+k*.48)
    def rim(t,r):
        ring=[]
        for i in range(28):
            p=tau*i/28
            u=cos(p)
            v=sin(p)
            # Soft square section pulled in towards the belly.
            u=.496*u/max(abs(u),.0001)**.56
            v=.5*v/max(abs(v),.0001)**.51
            u*=1-.17*v-.11*cos(7*v+k*.8)
            dx=r*u*a+.01*t+.005*sin(v*6+k+.7*t)
            dy=r*v*b
            ring.append((x+dx*cos(turn)-dy*sin(turn),y+dy*cos(turn)+dx*sin(turn),
                         z+.07*t+.021*(.44-v)+.004*sin(5*u+3*v+k)))
        return w.ring(ring)
    prev=rim(-.09,.881)
    w.cap(skin,prev[::-1])
    for t,r in [(0,.981),(.12,1),(.73,1),(.84,.994),(.935,.967),(.988,.918),(1,.836),(1.021,.55)]:
        nxt=rim(t,r)
        w.bridge(skin if t<=.73 else m,prev,nxt)
        prev=nxt
    w.cap(m,prev)


def fish_body(w,m,fin,eyes,at,a,b,kind):
    # Nonuniform station spacing concentrates detail at the caudal
    # peduncle, forehead and lips. Interpolate radius and centre separately.
    stations=[(-.429,.062,.01),(-.392,.145,.014),(-.316,.31,.011),(-.19,.67,.017),
              (-.042,.93,.01),(.087,1.,.022),(.175,.966,.047),(.247,.856,.057),
              (.318,.675,.037),(.361,.486,.006),(.393,.267,-.032),
              (.409,.135,-.078),(.415,.045,-.088)]
    def profile(s):
        i=0
        while i+2<len(stations) and stations[i+1][0]<s:i+=1
        A,B=stations[i],stations[i+1]
        L,R=stations[max(0,i-1)],stations[min(i+2,len(stations)-1)]
        span=B[0]-A[0]
        t=(s-A[0])/span
        def value(k):
            da=span*(B[k]-L[k])/(B[0]-L[0])
            db=span*(R[k]-A[k])/(R[0]-A[0])
            return (1-t)**2*((1+2*t)*A[k]+t*da)+t*t*((3-2*t)*B[k]+(t-1)*db)
        return value(1),value(2)

    n=28
    rings=[]
    for i,(s0,_,_) in enumerate(stations):
        steps=1 if i==len(stations)-1 else 2 if i==0 or i>9 else 3
        for j in range(steps):
            s=s0 if not j else s0+(stations[i+1][0]-s0)*j/steps
            r,g=profile(s)
            rings.append([at(s,.64*r*cos(q*tau/n),g+r*sin(q*tau/n)) for q in range(n)])
    w.skin(m,rings)
    def cheek(s,h,height):
        r,g=profile(s)
        return at(s,.64*sqrt(max(.00001,r*r-(h-g)**2))+height,h)

    # Swollen transparent-looking cornea with a raised gold iris, pupil
    # and a tiny catchlight. Each ring follows the slope of the cheek.
    iris,pupil,glint=eyes
    def lens(s,h,rad,extra,count=24):
        return w.ring([cheek(s+rad*sin(i*tau/count),h+rad*a/b*cos(i*tau/count),extra) for i in range(count)])
    prev=lens(.298,.157,.041,-.021)
    for material,radius,height in [(iris,.039,.015),(iris,.034,.042),(iris,.029,.058),
                                   (pupil,.028,.059),(pupil,.021,.072),(pupil,.012,.083)]:
        nxt=lens(.298,.157,radius,height)
        w.bridge(material,prev,nxt)
        prev=nxt
    w.cap(pupil,prev,cheek(.298,.157,.087))
    w.cap(glint,lens(.305,.20,.0067,.089,12))
    # Flexible forked tail membranes. Ridge lines follow individual rays
    # instead of shading a single triangle as a stiff blue or red plate.
    for sign in (-1,1):
        def ray(t,v):
            s=(-.407+.019*t)*(1-v)+v*(-.507-.079*t-.019*sin(pi*t))
            h=sign*((.014+.107*t)*(1-v)+v*(.024+t**1.26*(1.13 if kind==2 else .96)))
            return at(s,.07*v+.062*sin(4*t)*v+.03*cos(t*18*pi)*v,h)
        lines=[w.ring([ray(j/18,k/4) for k in range(5)]) for j in range(19)]
        for A,B in zip(lines,lines[1:]):
            for j in range(4):
                q=[A[j],A[j+1],B[j+1],B[j]]
                w.face(fin,q if sign>0 else q[::-1])
    for j in range(11):
        s=-.18+.024*j
        edge=[]
        for k in (0,1):
            u=s+.024*k
            r,g=profile(u)
            edge.append(at(u,0,g+r*.93))
            edge.append(at(u-.046,.014,g+r+.32*sin(pi*(j+k)/11)**.65+(.069 if k else .004)))
        w.sheet(fin,[edge[0],edge[1],edge[3],edge[2]],(0,1,0))
    # A folded translucent fin lies against the near flank.
    lines=[]
    for i in range(13):
        t=i/12
        s=.204-.231*t
        center=.064-.465*t
        spread=.032+.127*sin(t*pi)**.69
        lines.append(w.ring([cheek(s,center+spread*v,.009+.047*(1-v*v)+.009*(i%2)) for v in (-1,0,1)]))
    for A,B in zip(lines,lines[1:]):
        for k in (0,1):w.face(fin,[A[k],B[k],B[k+1],A[k+1]])


def ice_bed(w,m,u,y,z,random):
    # Resolve the occlusion under each fish on the actual bed. The little
    # chips rise above it, giving the counter a broken wet edge.
    rows=[]
    for j in range(10):
        row=[]
        for i in range(14):
            t=(j-4.5)/9
            row.append((u+.516*(i/13-.5),y+.379*t,z+.081-.026*t+random.uniform(-.003,.003)))
        rows.append(w.ring(row))
    for A,B in zip(rows,rows[1:]):
        for i in range(13):
            w.face(m,[A[i],A[i+1],B[i+1],B[i]])
    # Take all four edges down to the chilled tray. A thin single
    # surface would leave a gap when viewed just above counter height.
    border=rows[0][:-1]+[r[-1] for r in rows[:-1]]+rows[-1][:0:-1]+[r[0] for r in rows[:0:-1]]
    foot=w.ring([(w.verts[i][0],w.verts[i][1],z+.039) for i in border])
    w.bridge(m,foot,border)
    for i in range(17):
        t=random.uniform(-.42,.42)
        x0=u+random.uniform(-.237,.237)
        y0=y+.379*t
        bottom=z+.073-.026*t
        radius=random.uniform(.008,.023)
        a=random.random()*pi
        w.skin(m,[[(x0+radius*r*cos(a+j*tau/5),y0+radius*r*sin(a+j*tau/5),
                    bottom+radius*(k+.22*sin(j*4+a))) for j in range(5)]
                  for k,r in [(0,1.),(1,.6)]])
