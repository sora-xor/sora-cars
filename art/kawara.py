"""Smoked clay eaves for Yakuimon, Hisashi and Nokigawara. +Y faces the street."""
from math import sin, cos, pi, tau

import bpy


class Kawara:
    """Open-backed cap tiles and concave pan tiles share a lap under the rim.

    The front of the roof gets the geometry. Behind the rim only the
    upper half of a rolled tile is visible. Smooth the actual clay curves
    while retaining a crease around the stamped face and drip edge.
    """
    def __init__(self, w):
        self.w = w
        self.smooth = set()
        self.clays = [w.paint('燻瓦 %d'%i,col,.37,.27,.026) for i,col in enumerate(
            ('616374','515365','595c6e','666878','484b5b'))]
        self.edge = w.paint('Polished lip','767782',.31,.32,.048)
        self.stamp = w.paint('Fired crest','86858b',.36,.28,.062)
        self.recess = w.paint('Stamped recess','3b3b4b',.39,.26,.021)

    def strip(self, clay, rings, closed=False):
        w = self.w
        before = len(w.faces)
        a = w.ring(rings[0])
        for ring in rings[1:]:
            b = w.ring(ring)
            for i in range(0 if closed else 1,len(a)):
                w.face(clay,[a[i-1],a[i],b[i],b[i-1]])
            a = b
        self.smooth.update(range(before,len(w.faces)))

    def roll(self, i, x, ridge, lip, r, n=6):
        # Open half rounds span the seam between the two lower pans.
        # Reverse the arc on the garden side for outward normals.
        arc = [j*pi/n for j in range(n+1)]
        if lip[0] < ridge[0]:
            arc.reverse()
        self.strip(self.clays[i%5], [[(x-r*cos(a),d,h+r*sin(a)) for a in arc]
                                     for d,h in (ridge,lip)])

    def end(self, i, x, d, h, r, n=14):
        # A folded leading edge, with the relief standing proud of the
        # recess. Keep the base of each roll behind this circular front.
        def rim(radius,offset):
            return [(x-radius*r*cos(j*tau/n),d+offset*r,h+radius*r*sin(j*tau/n))
                    for j in range(n)]
        self.strip(self.clays[(i+3)%5],[rim(1,-.64),rim(1,-.133)],True)
        self.strip(self.edge,[rim(1,-.133),rim(.855,0)],True)
        self.w.sheet(self.recess,rim(.855,0),(0,1,0))
        # Mitsudomoe. Three tapered whorls turn around a common centre.
        for j in range(3):
            a = tau*j/3 + .147
            # Extra subdivision on the gate and house tiles seen at eye level.
            loop = [(-.178,.208),(-.236,.36),(-.159,.528),(.016,.604),
                    (.317,.544),(.559,.312),(.629,.072),(.405,.257),(.205,.289),(.067,.138),(-.083,.131)]
            if n < 18:
                loop = [loop[k] for k in ((0,1,3,5,6,8,9) if n < 15 else (0,1,2,3,5,6,8,9))]
            points = [(x+r*(u*cos(a)-v*sin(a)), d+r*.042, h+r*(v*cos(a)+u*sin(a)))
                      for u,v in loop]
            self.w.sheet(self.stamp,points,(0,1,0))

    def finish(self,title):
        w = self.w
        name = w.label + ' / ' + title
        w.finish(title)
        polygons = bpy.context.collection.objects[name].data.polygons
        for i in self.smooth:
            polygons[i].use_smooth = True
