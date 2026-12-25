"""Two illuminated faces, legible from both approaches. +Y points towards the road."""
from pathlib import Path
import runpy

Workshop = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'roads/coachworks.py'))['Workshop']


class Cabinet(Workshop):
    def __init__(self, label):
        super().__init__(label)
        # finish() reinitialises the workshop between parts.
        if hasattr(self, 'iron'):
            return
        self.iron = self.paint('Oil black', '272733', .47, .58)
        self.trim = self.paint('Aged nickel', 'be9480', .31, .7)
        self.copper = self.paint('Oxide', '6b5040', .57, .43)
        self.flex = self.paint('Vinyl flex', '191b22', .66, .03)

    def rounded(self, m, x, y, z, d, w, h, r, n=2):
        ring = self.rect(y, z, w, h, r, n)
        self.loft(m, [[(k,a,b) for a,b in ring] for k in (x-d*.5, x+d*.5)])

    def retainer(self, x, y, z, w, h, r, material, radius):
        self.tube(material, [(x,a,b) for a,b in self.rect(y,z,w,h,r,3)], radius, 5, True)

    def glyph(self, letter, side, y, z, size, depth, radius, material):
        # Individual glass lengths. A small stagger keeps crossovers separate.
        for i, stroke in enumerate(GLASS[letter]):
            pts = [(side * (depth + (i % 2) * .008), y + side*u*size/100, z - v*size/100) for u,v in stroke]
            self.tube(material, pts, radius, 6)


# Hand-lettered for the distance between the lamp cans. (0,0) is the centre.
GLASS = {
    '温': [
        [(-41,-44), (-25,-34)], [(-46,-20), (-30,-10)], [(-46,39), (-38,26), (-29,8)],
        [(-11,0), (-11,-43), (36,-43), (36,0), (-6,0)],
        [(-6,-22),(30,-22)],
        [(-17,37),(-17,13),(41,13),(41,37)], [(2,18),(2,37)], [(21,18),(21,37)],
        [(-26,43),(48,43)]],
    '泉': [
        [(-2,-48),(-10,-37)], [(-33,-2),(-33,-33),(33,-33),(33,-2),(-29,-2)],
        [(-27,-17),(27,-17)], [(0,2),(0,41),(-4,45),(-16,45)],
        [(-44,12),(-16,12),(-22,23),(-33,33),(-46,40)],
        [(37,6),(19,20)], [(6,8),(16,22),(31,33),(46,39)]],
    '旅': [
        [(-32,-46),(-27,-35)], [(-48,-28),(-10,-28)],
        [(-36,-24),(-36,2),(-40,27),(-48,43)], [(-32,-6),(-17,-6),(-18,24),(-21,41),(-29,41)],
        [(7,-46),(2,-30),(-9,-14)], [(4,-30),(46,-30)], [(33,-20),(15,-9),(-8,-1)],
        [(4,0),(4,45)], [(17,-5),(22,13),(33,31),(46,44)], [(43,-5),(26,8)]],
    '館': [
        [(-48,-18),(-28,-44),(-9,-25)], [(-28,-24),(-28,-17)],
        [(-40,40),(-40,-12),(-14,-12),(-14,13),(-35,13)], [(-35,0),(-19,0)],
        [(-46,44),(-19,34)], [(-25,24),(-10,43)],
        [(20,-47),(20,-38)], [(-3,-21),(-3,-32),(44,-32),(44,-21)],
        [(7,44),(7,-15),(36,-15),(36,3),(12,3)], [(12,15),(40,15),(40,41),(12,41)]],
}
