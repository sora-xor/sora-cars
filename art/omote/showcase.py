"""Anodised shop joinery and hand-painted lettering for the western-style shop windows."""
from math import pi, sin, cos, tau, hypot
from pathlib import Path
import runpy

Workshop = runpy.run_path(str(Path(__file__).parents[1] / 'roads' / 'coachworks.py'))['Workshop']

# Brush paths read from the pavement, top left to bottom right, in a ten-square cell.
signs = {
    '江':'1 .6 2.8 2/.4 3.5 2.2 4.7/2.7 6 .7 9.4/3.4 1.6 9.5 1.6/6.5 1.6 6.5 8.8/3 8.8 10 8.8',
    '戸':'.3 .9 9.7 .9/2.1 5.9 2.1 3.2 8.8 3.2 8.8 6.6/2 5.9 8.8 5.9/2.1 5.7 1.7 8 .4 9.7',
    '前':'2 .3 3.4 2.2/7.9 .3 6.6 2.2/.1 2.2 9.9 2.2/1 10 1 4 4.5 4 4.5 9.6 3.3 9.6/1 5.8 4.5 5.8/1 7.6 4.5 7.6/6.5 4.1 6.5 8/8.9 3.5 8.9 9.6 7.4 9.6',
    '寿':'1.2 1.5 9 1.5/1.9 3.2 8.3 3.2/.4 4.9 9.7 4.9/4.8 .1 4.2 4 2.9 6.7 .4 8.9/3 6.6 9.7 6.6/7.4 5 7.4 9.5 5.8 9.5/3.5 7.5 4.9 9',
    '司':'.6 .9 9.1 .9 9.1 9.6 7.2 9.6/.8 3.2 7.5 3.2/1.9 8.7 1.9 5.2 6.3 5.2 6.3 8 1.9 8',
    'や': '.3 5.2 2.6 4 5.9 2.7 7.7 2.6 8.8 3.2 9 4.6 8.4 5.8 7.4 6.1 6.2 6/2 1.7 2.6 3.1 4.2 6.8 5.2 9.5/4.5 .4 5.9 1.5 6.4 3.6',
    'き': '1.5 2.8 4.3 2.6 8 1.9/.9 5.2 5.5 4.8 9 3.9/4 .1 5 2.4 6 4.6 7.6 6.9 5.3 6.4/2.2 6.4 1.7 7.6 2.1 8.5 3.2 9 5 9.3 7.4 9.1',
    'と': '3.1 .35 3.4 2.5 4.1 4.7/8.6 2.5 5.8 3.7 3.4 5.2 1.9 6.5 1.8 7.7 2.3 8.5 4.1 9 6.2 9 8.7 8.7',
    'り': '3 .7 2.5 2.8 2.4 4.4 2.8 5.7 3.9 3.5/6.7 .5 7.2 2.6 7.3 4.6 6.8 6.8 5.6 8.3 3.7 9.5',
    'テ':'2 1 8 1/1 4 9 4/5.5 4 5 7 3 9',
    'レ':'2 1 2 9 6 7 9 4',
    'ビ':'2 1 2 8 3 9 9 9/2 5 6 4 8 3/7 0 8 2/9 0 10 2',
    'ス':'1 1 8 1 6 5 3 8 1 9/5.5 5.5 9 9',
    'オ':'1 3 9 3/6.5 0 6.5 9 4 8.5/6 3 4 6 1 8',
    'コ':'1 2 8.5 2 8.5 9/1 8 8 8',
    'ー':'0.8 5 9.2 5',
    'ド':'2 0 2 10/2 3 6 4.5 9 6/6 0 7 2/8 0 9 2',
    '新':'1 1.8 5 1.8/3 0 3 1.7/1.7 2 2.1 4/4.4 2 3.9 4/.5 4 5 4/.5 6 5 6/3 4 3 10/2.7 6 .5 9/3.4 6 4.8 8/9.4 .5 6.1 1.6 6.1 7 5.1 9.8/6 4.2 10 4.2/8.3 4.2 8.3 10',
    '譜':'1 .5 4 .5/.3 2.1 4.5 2.1/1 3.6 4 3.6/1 5.1 4 5.1/1 9.7 1 6.7 4 6.7 4 9.7/1 9.1 4 9.1/5.5 0 6 1.4/9 0 8.5 1.4/4.8 1.4 10 1.4/6.6 1.5 6.6 4.6/8.3 1.5 8.3 4.6/4.9 2.4 5.4 3.7/10 2.4 9.4 3.7/4.6 4.6 10 4.6/5.5 10 5.5 5.8 9.3 5.8 9.3 10/5.5 7.5 9.3 7.5/5.5 9.3 9.3 9.3',
    '理':'.2 1.1 4 1.1/2 1.1 2 8/.3 4.3 3.7 4.3/.2 8.7 4 7.3/4.8 .9 9.3 .9 9.3 5.5 4.8 5.5 4.8 .9/4.8 3.2 9.3 3.2/7 .9 7 9.1/4.5 7.3 9.5 7.3/3.6 9.1 10 9.1',
    '容':'.8 3 .8 1.7 9.2 1.7 9.2 3/5 0 5 1.7/3.8 2.7 1.4 4.6/6.3 2.7 8.7 4.5/.3 7 3.3 5.6 5 4 6.7 5.6 9.8 7/2.4 10 2.4 6.7 7.6 6.7 7.6 10/2.4 9.4 7.6 9.4',
}


class Case:
    def __init__(self, name):
        self.h = h = Workshop(name)
        p = h.paint
        self.dark = p('Pile seals', '171717', .68, .04)
        self.rail = p('Alumite', 'a7997f', .34, .56, .045)
        self.edge = p('Lip worn bright', 'ebdfc8', .22, .59, .17)
        self.grey = p('Oxide', '53534e', .55, .31)
        self.wood = p('Lauan', '71402a', .46, .03, .08)
        self.tube = p('Daylight tubes', 'fff6de', .21, .03, 2.45)
        self.paper = p('Warm paper', 'eee3ca', .52, .01, .31)
        self.wall = p('Paste over board', 'af9c7b', .68, .025, .09)
        self.pearl = p('Opal acrylic', 'ffeec9', .26, .045, .74)
        self.red = p('Scarlet', 'd13925', .41, .11, .32)

    def panel(self, m, x,y,z, w,h):
        self.h.sheet(m,[(x+u*w/2,y,z+v*h/2) for u,v in ((1,-1),(-1,-1),(-1,1),(1,1))],(0,1,0))

    def disc(self, m, x,y,z, r,n=12):
        self.h.sheet(m,[(x+cos(t)*r,y,z+sin(t)*r) for t in (i*tau/n for i in range(n))],(0,1,0))

    def line(self,m,x,y,z,x2,z2,width):
        a,b=x2-x,z2-z
        k=width*.5/hypot(a,b)
        self.h.sheet(m,[(u-b*k*s,y,v+a*k*s) for u,v,s in ((x,z,-1),(x2,z2,-1),(x2,z2,1),(x,z,1))],(0,1,0))

    def label(self,m,x,y,z,size,word,weight=.105,spacing=1.25):
        for i,c in enumerate(word):
            u=x+((len(word)-1)*.5-i)*spacing*size
            for j,path in enumerate(signs[c].split('/')):
                p=list(map(float,path.split()))
                pts=[(u+size*(.5-a*.1),z+size*(.5-b*.1)) for a,b in zip(p[::2],p[1::2])]
                for (a,b),(d,e) in zip(pts,pts[1:]):
                    self.line(m,a,y+j*.00008,b,d,e,weight*size)

    def room(self, floor, frame, door=0, door_width=1.08, decorative=False):
        h=self.h
        b=h.box
        b(self.grey,0,-1.25,.016,5.4,2.5,.032)
        b(self.wall,0,-2.46,1.30,5.4,.08,2.6)
        b(self.wall,0,-1.25,2.57,5.4,2.5,.06)
        for side in (-1,1):
            b(self.wall,side*2.665,-1.21,1.295,.07,2.42,2.57)
            b(frame,side*2.622,-1.21,.147,.022,2.42,.187)
        # Real tile gaps and a contrasting border along the skirt.
        for i in range(11):
            for j in range(5):
                b(floor[(i+j)%len(floor)],(i-5)*.48,-.245-.48*j,.044,.475,.475,.024)
        for i in range(-4,5):
            b(self.grey,i*.598,-1.21,2.539,.004,2.4,.004)
        for x in (-1.89,0,1.89):
            b(self.rail,x,-1.179,2.484,.281,1.89,.096,.023)
            for dx in (-.08,.08):
                h.rod(self.tube,(x+dx,-2.083,2.429),(x+dx,-.275,2.429),.022,8)
                for y in (-2.068,-.29):
                    b(self.paper,x+dx,y,2.43,.056,.043,.085,.009)
        h.finish('01 • Threshold, tiled floor and surface lights')
        # Sliding glass entry. Clear panes are indicated by their edges and seals.
        half=door_width*.5
        for x in (-2.637,door-half,door+half,2.637):
            b(self.dark,x,-.071,1.293,.099,.101,2.56)
            b(frame,x,-.035,1.302,.076,.113,2.572,.009)
            b(self.edge,x+.026,.022,1.302,.007,.005,2.56)
            for k in (-1,1):
                self.panel(self.grey,x+k*.02,.023,.186,.007,.079)
        b(frame,0,-.038,2.545,5.347,.096,.11)
        b(self.dark,0,-.084,2.143,5.316,.131,.098)
        b(frame,0,-.037,2.143,5.284,.102,.071)
        b(self.edge,0,.017,2.163,5.298,.006,.009)
        # Slab in front of the glass channels and a finned door mat.
        b(self.rail,door,-.046,.069,door_width,.086,.024)
        b(self.dark,door,-.594,.061,door_width-.1,.52,.01)
        for i in range(11):
            b(self.grey,door,-.351-.047*i,.066,door_width-.118,.014,.004)
        for dx in (-.026,.026):
            b(self.grey,door,-.046+dx,.081,door_width,.006,.008)
        # Partly open door leaf, kick plate and U handle.
        dx=door-half+.343
        for x in (dx,door-half+.063):
            b(frame,x,-.137,1.081,.039,.054,1.993)
            b(self.edge,x+.012,-.108,1.081,.005,.004,1.985)
        for z,ht in ((.173,.173),(.926,.063),(2.04,.076)):
            b(frame,dx-.14,-.138,z,.314,.053,ht)
            b(self.edge,dx-.14,-.109,z+.356*ht,.31,.004,.004)
        h.tube(self.edge,[(dx-.023,-.134,.768),(dx-.023,-.062,.768),(dx-.023,-.047,.787),(dx-.023,-.047,1.16),
                (dx-.023,-.062,1.179),(dx-.023,-.134,1.179)],.011,7)
        self.panel(self.paper,dx-.163,-.104,.927,.113,.045)
        self.line(self.red,dx-.124,-.102,.927,dx-.196,.927,.006)
        self.line(self.red,dx-.196,-.102,.927,dx-.183,.939,.007)
        self.line(self.red,dx-.196,-.102,.927,dx-.183,.915,.007)
        if decorative:
            for i in range(15):
                b(frame,(i-7)*.349,-.071,2.333,.02,.07,.318)
        h.finish('02 • Storefront channels and half-open door')

