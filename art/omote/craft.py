"""Joinery and turned forms for the handcraft street. Pavement lies along +Y."""
from math import sin, cos, tau, pi
from pathlib import Path
from random import Random
import runpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']


class Craft(Workshop):
    def stocks(self, seed):
        self.rng = Random(seed)
        p = self.paint
        self.sumi = p('Ink', '1c1921', .7, .02)
        self.wood = p('Smoked cedar', '432721', .53, .02, .06)
        self.red = p('Red lacquer', 'ab321d', .28, .05, .21)
        self.rail = p('Persimmon stain', '78442e', .39, .02, .16)
        self.pine = p('Oiled pine', 'bf804a', .53, .02, .23)
        self.bamboo = p('Split bamboo', 'e5b972', .55, .02, .25)
        self.lime = p('Plaster', 'c29769', .89, .01, .17)
        self.brass = p('Brushed brass', 'd0a56a', .28, .73, .23)
        self.paper = p('Rice paper', 'ffedc6', .74, .01, .34)
        self.bulb = p('Amber washi', 'ffba5d', .68, .01, 1.7)
        self.tube_light = p('Warm white', 'fff4c7', .39, .02, 2.4)
        self.dye = p('Vat-dyed cloth', '2d4c68', .81, .03, .18)
        self.dye['dye'] = True
        self.stone = [p('Basalt %d'%i, m, .72, .04, .09)
                      for i,m in enumerate(['655f5b','766a61','655958','66595a','796861'])]
        self.palin = [p('Hinoki %d'%i,m,.51,.02,.15)
                      for i,m in enumerate(['865037','895134','7d452b','754630','935334'])]

    def shell(self, divisions, lintel=2.19, panes=0):
        b = self.box
        b(self.sumi,0,-1.25,.026,5.4,2.5,.052)
        for i in range(12):
            for j in range(5):
                b(self.rng.choice(self.stone),(i-5.5)*.443,-.245-j*.488,.05,.436,.482,.031)
        b(self.stone[0],0,-.018,.065,5.32,.067,.063)
        b(self.lime,0,-2.455,1.3,5.4,.09,2.6)
        b(self.wood,0,-1.204,2.56,5.38,2.408,.08)
        for side in (-1,1):
            b(self.lime,2.655*side,-1.24,1.295,.09,2.48,2.59)
            b(self.wood,2.601*side,-1.22,.32,.034,2.4,.55)
            for y in (-.89,-1.72,-2.35):
                b(self.rail,2.58*side,y,1.26,.098,.09,2.48)
            for z in (.61,2.28):
                b(self.rail,2.57*side,-1.22,z,.091,2.354,.08)
        for k in range(16):
            b(self.rng.choice(self.palin),(k-7.5)*.323,-1.212,2.497,.317,2.35,.054)
        for y in (-.43,-1.18,-1.94):
            b(self.rail,0,y,2.427,5.25,.077,.093)
        for x in (-2.613,*divisions,2.613):
            b(self.wood,x,-.075,1.3,.146,.209,2.6)
            b(self.rail,x+.054,-.022,1.305,.011,.116,2.58)
            b(self.stone[3],x,-.077,.174,.171,.239,.227)
            b(self.sumi,x,-.078,.308,.157,.228,.049)
            b(self.wood,x,-.079,lintel-.083,.168 if abs(x)>2.5 else .235,.222,.072)
        for z in (lintel,2.547):
            b(self.wood,0,-.06,z,5.4,.228,.106)
            b(self.rail,0,.046,z+.028,5.24,.027,.01)
        b(self.sumi,0,-.148,(lintel+2.55)*.5,5.18,.03,2.55-lintel)
        if panes:
            b(self.bulb,0,-.124,(lintel+2.55)*.5,5.12,.011,2.45-lintel)
        # Deeply recessed individual ranma battens.
        for i in range(62):
            x = (i-30.5)*.083
            b(self.rail if i%5 else self.wood,x,-.017,(lintel+2.55)*.5,.024,.084,2.51-lintel)
        self.finish('01 • Cedar posts, transom and paving')

    def turn(self, x,y,z, bands, n=10):
        # Each band gives its outside material, radius and height above the base.
        prev = None
        for m,r,dz in bands:
            row = self.ring([(x+r*cos(j*tau/n),y+r*sin(j*tau/n),z+dz) for j in range(n)])
            if prev is None:
                self.face(m,row[::-1])
            else:
                self.bridge(m,prev,row)
            prev = row
        self.face(m,prev)

    def mark(self, m, x,y,z, radius, count=6):
        # Radial, lens-shaped rice grains. A stylized wheel mark for cloth and pottery.
        for i in range(count):
            a = tau*i/count
            self.sheet(m,[(x+radius*(cos(a)*r-sin(a)*t), y, z+radius*(sin(a)*r+cos(a)*t))
                          for r,t in ((.21,0),(.56,.135),(.92,.098),(1,0),(.92,-.098),(.56,-.135))],(0,1,0))
        self.rod(m,(x,y-.003,z),(x,y+.002,z),radius*.13,7)

    def pendant(self, x,y,z, r):
        b = self.box
        self.rod(self.sumi,(x,y,z+.19),(x,y,2.493),.008,6)
        b(self.bulb,x,y,z,r*1.8,r*1.8,.299,.018)
        for z1 in (z-.159,z+.159):
            b(self.wood,x,y,z1,r*2,r*2,.027,.012)
        for i in (-.078,0,.078):
            b(self.pine,x,y,z+i,r*1.84,r*1.84,.007,.018)
        for i in (-1,1):
            for j in (-1,1):
                b(self.rail,x+i*r*.87,y+j*r*.87,z,.018,.018,.301)

    def slider(self,x,y,w,top,n,paper=None,rail=.32):
        b = self.box
        if paper:
            b(paper,x,y-.031,(top+rail)/2,w-.04,.02,top-rail)
        b(self.rail,x,y,(rail+.08)/2,w,.054,rail-.08)
        for i in range(1,n):
            b(self.rail if i%3 else self.wood,x+w*(i/n-.5),y,(rail+top)*.5,.019,.041,top-rail)
        for z in (.119,rail,top-.022):
            b(self.wood,x,y+.01,z,w,.065,.054)
        for z in (.855,1.442,1.811):
            b(self.rail,x,y+.017,z,w,.031,.022)
        for i in (-1,1):
            b(self.wood,x+i*(w*.5-.023),y,(top+.08)*.5,.046,.076,top-.08)
        latch = x+w*.5-.023
        b(self.brass,latch,y+.039,1.069,.031,.012,.166)
        b(self.sumi,latch,y+.046,1.069,.019,.005,.125)

    def case(self, x, tone, divisions):
        # Inner edges of the wooden frame leave 1.80 m clear in each bay.
        b = self.box
        b(self.wood,x,-.606,.214,1.821,1.134,.294)
        b(tone,x,-.594,.388,1.825,1.149,.054)
        b(self.brass,x,-.019,.405,1.826,.015,.01)
        b(self.wood,x,-.057,2.111,1.81,.098,.057)
        for i in range(16):
            b(self.rng.choice(self.palin),x+(i-7.5)*.111,-.026,.204,.105,.035,.229)
        for dx in divisions:
            b(self.wood,x+dx,-.039,1.255,.031,.051,1.671)
            b(self.pine,x+dx-.007,-.012,1.255,.006,.004,1.652)
        for side in (-1,1):
            b(self.rail,x+side*.89,-.057,1.247,.044,.061,1.692)
            b(self.wood,x+side*.886,-.594,.918,.045,1.083,.032)
        # Twin-tube luminaire concealed by a fluted wooden pelmet.
        b(self.wood,x,-.628,2.254,1.82,1.104,.147)
        for index in range(15):
            b(self.rail,x+(index-7)*.117,-.293,2.152,.065,.426,.078)
        for dy in (-.524,-.655):
            self.rod(self.tube_light,(x-.751,dy,2.143),(x+.751,dy,2.143),.021,8)
            for side in (-1,1):
                b(self.paper,x+side*.759,dy,2.163,.033,.065,.078)
