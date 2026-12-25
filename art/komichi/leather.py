"""Hand-lasted shoes, frame bag and double-gusset document case, in mm."""
from math import sin,cos,tau,exp
from pathlib import Path
import runpy

tools=runpy.run_path(str(Path(__file__).with_name('tailor.py')))
Cut,P,X=tools['Cut'],tools['point'],tools['X']


def last(group,key,side):
    pump=key=='pumps'
    c=Cut(group,key,'Right' if side>0 else 'Left',side)
    rubber=c.cloth('Vulcanised heel',0x1b191a,.78)
    sole=c.cloth('Oak bark sole',0x392b26,.48)
    leather=c.cloth('Cordovan' if pump else 'Calf',0x492a28 if pump else 0x272428,.28)
    trim=c.cloth('Folded binding',0x592f27 if pump else 0x38302a,.41)
    lace=c.cloth('Waxed cotton',0x201b1a,.74)
    origin=side*(77 if pump else 89)
    def at(x,h,f):return P(origin+x*(.884 if pump else 1),h,f*(.886 if pump else 1))
    # Sections of the last from heel to big toe. Each shoe rolls up
    # towards the toe, with a thicker heel block beneath the arch.
    sections=[(-83,5,0,90),(-75,30,0,97),(-55,42,1,96),(-21,43,1,94),
              (11,40,1,101),(36,42,0,111),(57,48,1,97),(80,53,2,83),
              (106,55,1,70),(129,50,-3,63),(157,39,-8,56),(174,21,-10,49),(180,4,-11,40)]
    def base(f):return max(0,f-115)*.15 + max(0,min(1,(68-f)/80))*(33 if pump else 13)
    for heel in (False,True):
        rows=[]
        for h,k in ([(0,.62 if pump else .94),(4,.65 if pump else .95),(1,.98)] if heel else
                    [(0,1.),(3,1.024),(9,1.014),(12,.97)]):
            row=[]
            for sign in (1,-1):
                steps=sections[:5] if heel else sections
                for f,w,d,_ in (steps if sign>0 else steps[::-1]):
                    y=(h if h!=1 else base(f)+2) if heel else base(f)+h
                    row.append(at(d*side+sign*k*(w+3),y,f if not heel else (f+39)*k-39))
            rows.append(row)
        c.sweep(rubber if heel else sole,rows)
    rows=[]
    for f,w,d,h in sections:
        lo=base(f)+10
        if pump:h=min(h,60+max(0,58-f)*.34)
        arch=[]
        for angle in range(12):
            a=tau*angle/12
            y=lo+(h-lo)*(.5+.5*cos(a))
            arch.append(at(d*side+w*sin(a)*(.96-.09*cos(a)),y,f))
        rows.append(arch[::-1])
    c.sweep(leather,rows)
    if pump:
        # Shape the quarters up from the last to a dipped throat, then
        # turn the edge back into the leather lining around the heel.
        def opening(i,k):
            a=tau*i/24
            front=cos(a)
            f=-7+63*front
            # Sweep into the vamp over the instep.
            h=85-14*front-5*sin(a)**2
            w=41-2*front
            lo=base(f)+11
            return at(sin(a)*(w+k[0]),lo+(h-lo)*k[1],f+k[2]*front)
        seam=[(2,0,2),(2,.32,1),(1,.65,1),(0,.95,0),(-1,1,0),(-4,.95,-2),(-6,.56,-4)]
        c.sweep(leather,[[opening(i,k) for i in range(24)] for k in seam],cap=False)
        c.tube(trim,[opening(i,(-.5,.994,0)) for i in range(25)],1.68,6)
    else:
        for f,h in ((47,105),(58,98),(69,91),(80,84)):
            c.tube(lace,[at(-24,h-9,f),at(-14,h-1,f+1),at(0,h+1,f+1),at(18,h-3,f),at(23,h-9,f)],1.9)
        for s in (-1,1):
            c.tube(trim,[at(s*26,97,44),at(s*26,76,76),at(s*31,65,91),at(s*43,46,94),at(s*51,23,95)],1.75)
        c.tube(trim,[at(52*sin(a*.2618),20+44*cos(a*.2618),121-6*cos(a*.2618)) for a in range(-6,7)],1.5)
    return c.finish()


def case(group,key):
    bag=key=='handbag'
    c=Cut(group,key,'Gussets and frame',-2)
    main=c.cloth('Chestnut' if bag else 'Bridle hide',0x703a2e if bag else 0x3b2a24,.43)
    edge=c.cloth('Burnished edge',0x42231b if bag else 0x291f1b,.31)
    piping=c.cloth('Raised welt',0x925540 if bag else 0x5a4233,.41)
    clasp=c.cloth('Worn brass',0xbe945d,.29)
    clasp.metallic=.75
    x=-279 if bag else -264
    d=147 if bag else 194
    low=443 if bag else 398
    grip=-172 if bag else -194
    def at(w,h,f):return P(x+w,h,110+f)
    def ring(w,h,l,r=7,a=0):
        return [at(a+sx*(w-r)+r*sin(i*tau/12),h,sz*(l-r)+r*cos(i*tau/12))
                for k,(sx,sz) in enumerate(((1,1),(1,-1),(-1,-1),(-1,1)))
                for i in range(k*3,k*3+4)]
    if bag:
        c.sweep(main,[ring(w,h,f,18) for w,h,f in [(55,low,d-12),(68,low+12,d),(69,low+55,d),(44,632,d-17),(29,650,d-35)]])
        c.sweep(clasp,[ring(31,646,d-36),ring(28,658,d-37)])
        for s in (-1,1):
            c.tube(main,[at(s*21,649,-84),at(s*19+30,702,-80),at(grip-x+s*7,765,-50),at(grip-x+s*7,773,-27),
                         at(grip-x+s*7,774,31),at(grip-x+s*8,764,58),at(s*19+30,702,84),at(s*21,649,84)],6.5,7)
            c.button(clasp,at(-35,639,s*7),7,-X)
            c.tube(piping,[at(-38,640,s*83),at(-63,513,s*122),at(-62,453,s*131)],2.5)
    else:
        for s in (-1,1):
            c.sweep(edge,[ring(31,low+5,d-4,10,s*28),ring(32,619,d-4,9,s*28),ring(24,661,d-9,9,s*25)])
            c.sweep(main,[ring(6,low,d-3,5,s*58),ring(7,low+6,d,6,s*60),ring(7,648,d,6,s*60),ring(5,658,d-3,4,s*57)])
            c.tube(piping,[at(s*67,h,f) for h,f in [(650,-186),(413,-186),(406,-178),(406,178),(413,186),(650,186)]],1.8)
            c.sweep(clasp,[ring(6,587,15,4,s*69),ring(7,625,16,4,s*69)])
            c.button(edge,at(s*75,603,0),5,s*X)
            for f in (-149,149):
                c.button(clasp,at(s*65,630,f),4,s*X)
        c.sweep(main,[ring(68,614,d+2),ring(70,620,d+2),ring(69,660,d+2),ring(58,673,d)])
        for s in (-1,1):
            c.tube(clasp,[at(-17,669,66*s),at(-16,685,66*s),at(14,685,66*s),at(16,669,66*s)],4,6)
        c.tube(edge,[at(0,684,-66),at(35,723,-65),at(63,762,-56),at(70,772,-38),at(70,774,39),
                     at(63,762,57),at(35,723,65),at(0,684,66)],10,8)
    return c.finish()


def slacks(group,side):
    c=Cut(group,'slacks','Pleated wool',side)
    wool=c.cloth('Worsted',0x293347,.84,9,1)
    sock=c.cloth('Ribbed cotton',0x181921,.91)
    c.sweep(sock,[[P(side*89+35*sin(tau*i/12),h,5+45*cos(tau*i/12))
                   for i in range(12)] for h in (49,179)])
    # The pressed folds have a narrow crown with a shallow valley to
    # each side. Place the extra points there and on the side seams.
    quadrant=(0,.108,.37,.74,1.08,1.38,1.518,tau/4)
    angles=[q*tau/4+(t if q%2==0 else tau/4-s)
            for q in range(4) for t,s in zip(quadrant[:-1],quadrant[:0:-1])]
    def tuck(t):
        return t*exp(-t*t)
    # Return the hem up inside the leg behind the break on the shoe.
    # A slight taper through the calf gives the knee room to bend.
    rings=[]
    for h,w,d,f in [(112,63,69,2),(88,65,71,2),(85,68,74,2),(87,70,75,2),
                    (94,70,75,2),(107,70,75,2),(119,71,76,2),(131,74,79,3),
                    (143,74,79,4),(155,71,76,4),(167,69,74,3),(181,69,74,2),
                    (196,70,75,1),(216,70,74,-1),(246,69,72,-3),(290,68,71,-4),
                    (336,69,73,-6),(372,70,74,-4),(401,70,75,1),(422,70,74,5),
                    (438,70,73,7),(453,71,76,9),(466,70,75,11),(478,68,73,12),
                    (492,69,74,11),(507,71,76,8),(525,72,78,6),(546,74,80,4),
                    (580,76,82,2),(629,79,86,1),(686,81,88,1),(732,82,89,1),
                    (774,82,90,1),(813,83,93,2),(888,87,98,2)]:
        row=[]
        b=max(0,min(1,(h-602)/240))
        knee=exp(-((h-473)/69)**2)
        ankle=exp(-((h-145)/62)**2)
        fold=min(1,max(0,(h-99)/31))
        for a in angles:
            u,v=sin(a),cos(a)
            outer=side*u
            # Cloth piles up over the laces and compresses on the back
            # of the bent leg. Carry both folds out to the side seam.
            p=fold*(.73+.37*v)*(20*tuck((h-140-25*outer+13*v)/22)
                               -16*tuck((h-177+23*outer-12*v)/18))
            p+=(.68-.49*v)*(22*tuck((h-459-34*outer+14*v)/22)
                            -18*tuck((h-507+28*outer+11*v)/24))
            p+=2.8*sin(5*a-h*.009+side)*(.6+ankle+knee)
            p-=6*b*exp(-((outer-.42)/.16)**2)*max(0,v)
            crease=(6-.9*ankle-2.8*knee)*abs(v)**210
            seam=2.2*max(0,outer)**800
            tilt=12*v*exp(-((h-82)/43)**2)+(6*ankle+8*knee)*outer
            # Rotate the grain a few degrees between shoe and knee.
            turn=a+side*(.072*ankle-.038*knee+.04*b)
            x=(89-15*b)*side+(w+p+seam)*sin(turn)
            z=f+(d+crease+p)*cos(turn)
            row.append((P(x,h+tilt,z),(.5+.5*u,(888-h)/803,v)))
        rings.append(row)
    c.sweep(wool,rings,textured=True)
    return c.finish()


def build(group,key):
    if key=='slacks':return [slacks(group,s) for s in (-1,1)]
    if key in ('oxford','pumps'):return [last(group,key,s) for s in (-1,1)]
    return [case(group,key)]
