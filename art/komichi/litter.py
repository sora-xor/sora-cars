"""落葉 • Low soil ridges and windfall nestled between surface roots."""
from math import sin,cos,tau
from pathlib import Path
from mathutils import Vector
import runpy

tools=runpy.run_path(str(Path(__file__).with_name('ground.py')))
Plant,up=tools['Plant'],Vector((0,0,1))


def ray(angle):
    return Vector((cos(angle),sin(angle),0))


def build(group):
    p=Plant(group,'根元 · Soil pocket',198609)
    r=p.r.uniform
    # The root transform embeds the first sixteen mm.
    soil=p.tones('Loam','564632 614d38 615136 473b2b',.92,5)
    stones=p.tones('Weathered stone','646152 817568 bba180 a18f73',.86,5)
    leaves=p.tones('Windfall','90532c bb793e b6934a 755136 704739 958035',.85,1)
    straw,=p.tones('Petioles','795839',.84,3)
    # Keep the surrounding terrain visible all the way into the forks.
    # Small clods protrude a few mm above grade at the bases of the ribs.
    for k in range(36):
        a=tau*k/36+r(-.092,.092)
        out=ray(a)
        axis=up.cross(out)
        start=r(.204,.32)
        length=r(.048,.131)
        width=r(.014,.061)
        c=out*start
        top=p.point(c+up*r(.021,.034),.5,.5)
        line=[]
        for j in range(7):
            t=tau*j/7
            q=c+out*(length*cos(t)*r(.8,1.21))+axis*(width*sin(t))-up*.003
            line.append(p.point(q,.5+.19*cos(t),.5+.12*sin(t)))
        mat=p.r.choice(soil)
        for j in range(7):
            p.face(mat,top,line[j-1],line[j])
    p.commit('根元 01 · Humus')

    def place(a,d):
        return ray(a)*d+up*.016

    for k in range(62):
        at=place(tau*k/62+r(-.19,.19),r(.235,.541))
        width=r(.006,.020)
        axis=ray(r(0,tau))
        across=up.cross(axis)*r(.47,.97)
        stone=p.r.choice(stones)
        top=p.point(at+width*r(.41,.94)*up,0,0)
        line=[]
        for j in range(5):
            a=tau*j/5
            q=at+width*r(.8,1.2)*(cos(a)*axis+sin(a)*across)-up*.009
            line.append(p.point(q,.5+.45*cos(a),.5+.45*sin(a)))
        for i in range(5):
            p.face(stone,top,line[i-1],line[i])
    p.commit('根元 02 · Gravel')

    for k in range(39):
        at=place(tau*k/39+r(-.36,.36),r(.26,.52))
        direction=ray(r(0,tau))
        cross=up.cross(direction)
        span=r(.018,.036)
        mat=p.r.choice(leaves)
        # One dry blade folds along the central rib. A few are split
        # fan leaves, their two lobes rippled along the distal margin.
        base=at-direction*span+up*.002
        if k%4:
            width=r(.28,.58)*span
            curl=r(.003,.013)
            bend=r(-.37,.37)
            for j,x in enumerate((-1,-.55,.05,.69,1)):
                t=(x+1)*.5
                mid=at+direction*(span*x)+cross*width*(x*x*bend)+up*(.001+x*x*curl)
                if j==0:
                    base=mid
                    stem=p.point(base,.5,t)
                elif j==4:
                    end=p.point(mid,.5,t)
                    for i in range(2):
                        p.face(mat,row[i],end,row[i+1])
                else:
                    w=(.014+(.08 if j==1 else .19))*span
                    side=cross*(width*(1-x*x))
                    upper=[p.point(mid+flank*side+up*(w*abs(flank)+.004*bend*flank),.5+.5*flank,t)
                           for flank in (-1,0,1)]
                    for i in range(2):
                        if j==1:p.face(mat,stem,upper[i],upper[i+1])
                        else:p.face(mat,row[i],upper[i],upper[i+1],row[i+1])
                    row=upper
        else:
            fan=p.point(base,.5,0)
            for i in range(13):
                a=(i-6)*.168
                radial=direction*cos(a)+cross*sin(a)
                extent=(.94+.06*sin(4*i)) if i!=6 else .64
                q=base+radial*span*1.53*extent+up*(.005*sin(i*3.6)+.007*a*a)
                edge=p.point(q,i/12,extent)
                if i:p.face(mat,fan,last,edge)
                last=edge
        p.stem(straw,[(base-direction*.021-up*.006,.001),(base,.0015)],3)
    p.commit('根元 03 · Folded windfall')
