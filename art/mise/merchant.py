"""Reusable joinery for two open-front retailers. All dimensions in metres."""
from math import pi, sin, cos, tau
from pathlib import Path
from random import Random
import runpy

Workshop=runpy.run_path(str(Path(__file__).resolve().parent.parent/'roads'/'coachworks.py'))['Workshop']


class Store(Workshop):
    def furnish(self, shop):
        self.label=shop
        self.random=Random(1961)
        self.wood=self.paint('Aged chestnut','673722',.52,.02,.11)
        self.brown=self.paint('Sunlit edges','a56c38',.44,.02,.14)
        self.white=self.paint('Ivory enamel','e8d9b2',.42,.12,.19)
        self.blue=self.paint('Indigo','183349',.72,.05,.19)
        self.blue['dye']=True
        self.black=self.paint('Shadow gap','1c1918',.78)
        self.iron=self.paint('Oxidised frame','423f38',.51,.47,.04)
        self.bright=self.paint('Rolled stainless','a7a99e',.24,.69,.09)
        self.lamp=self.paint('Fluorescent','fff1cf',.37,0,2.6)
        self.tag=self.paint('Offer card','fff2b6',.58,0,.36)
        self.ink=self.paint('Painted ink','b1241b',.6,0,.17)
        self.tile=[self.paint('Quarry '+str(i),rgb,.51,.02,.13) for i,rgb in enumerate(['63584e','776450','856e55','8b7255','927b62'])]
        self.meranti=[self.paint('Vertical grain '+str(i),rgb,.59,.02,.16) for i,rgb in enumerate(['805334','845738','94643c','72482d','84512d'])]

    def finish(self,label):
        # Keep the reusable material palette between mesh batches.
        keep=vars(self).copy()
        super().finish(label)
        for key in set(keep)-{'verts','faces','materials','ids'}:
            setattr(self,key,keep[key])

    def shop(self):
        b=self.box
        b(self.black,0,-1.25,.015,5.4,2.5,.03)
        for i in range(18):
            for j in range(8):
                b(self.random.choice(self.tile),-.3*8.5+.3*i,-.15-.3*j,.031,.293,.293,.016)
        b(self.bright,0,-.01,.045,5.32,.046,.034)
        for side in (-1,1):
            b(self.wood,2.665*side,-1.25,1.3,.07,2.5,2.6)
            for k in range(14):
                b(self.random.choice(self.meranti),2.621*side,-.089-.178*k,1.3,.023,.172,2.57)
            for z in (.108,1.89,2.17):
                b(self.wood,2.589*side,-1.25,z,.065,2.49,.104)
        b(self.black,0,-2.45,1.3,5.32,.10,2.57)
        for i in range(34):
            b(self.random.choice(self.meranti),-2.558+i*.155,-2.39,1.30,.152,.038,2.59)
        b(self.wood,0,-1.25,2.555,5.36,2.5,.09)
        for x in (-1.83,-.91,0,.91,1.83):
            b(self.brown,x,-1.26,2.486,.09,2.39,.097)
        for x in (-2.58,2.58):
            b(self.iron,x,-.061,1.3,.094,.102,2.6)
            for dx in (-.034,.034): b(self.bright,x+dx,.001,1.30,.015,.032,2.59)
            b(self.bright,x,.021,.124,.11,.039,.245)
        b(self.iron,0,-.06,2.505,5.22,.112,.19)
        for k in range(3): b(self.bright,0,.003,2.441+k*.056,5.12,.017,.009)
        for x in (-1.42,1.42):
            for y in (-.34,-1.97):
                for dx in (-.59,.59):
                    self.rod(self.iron,(x+dx,y,2.51),(x+dx,y,2.34),.007,5)
                b(self.white,x,y,2.333,1.425,.188,.072)
                for d in (-.043,.043):
                    self.rod(self.lamp,(x-.66,y+d,2.279),(x+.66,y+d,2.279),.023,8)
                for s in (-1,1):
                    b(self.bright,x+s*.675,y,2.291,.046,.142,.065)
        self.finish('01 • Entry, transom and strip lights')

    def turned(self,x,y,z,rings,n=9):
        prev=None
        for m,r,dz in rings:
            row=self.ring([(x+r*cos(k*tau/n),y+r*sin(k*tau/n),z+dz) for k in range(n)])
            if prev is None:self.face(m,row[::-1])
            else:self.bridge(m,prev,row)
            prev=row
        self.face(m,prev)

    def price(self,x,y,z,value,scale=1):
        b=self.box
        b(self.tag,x,y,z,.184*scale,.006,.122*scale)
        b(self.ink,x,y+.004,z+.046*scale,.16*scale,.003,.01*scale)
        b(self.black,x,y+.004,z-.047*scale,.124*scale,.002,.004*scale)
        bits=['abcefg','cf','acdeg','acdfg','bcdf','abdfg','abdefg','acf','abcdefg','abcdfg']
        for i,d in enumerate(value):
            for s,(u,v) in enumerate([(0,1),(1,.5),(-1,.5),(0,0),(1,-.5),(-1,-.5),(0,-1)]):
                if 'abcdefg'[s] in bits[int(d)]:
                    b(self.ink,x+((len(value)-1-i*2)*.023+.014*u)*scale,y+.005,z+.031*v*scale,
                      (.006 if u else .031)*scale,.003,(.032 if u else .006)*scale)
        self.rod(self.iron,(x,y-.013,z-.05*scale),(x,y-.013,z-.19*scale),.006,5)
