"""Rebuild just the four heavy sign faces from the game's variable font."""
from pathlib import Path
import json
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen

ROOT = Path(__file__).resolve().parent
FONT = ROOT.parents[1]/'public/assets/fonts/noto-sans-jp.ttf'


class Outline(BasePen):
    def __init__(self,glyphs):
        super().__init__(glyphs)
        self.rings=[]
    def _moveTo(self,v):
        self.rings.append([v])
    def _lineTo(self,v):
        self.rings[-1].append(v)
    def _qCurveToOne(self,p,q):
        a=self._getCurrentPoint()
        for t in (.5,1):
            self._lineTo(tuple((1-t)**2*u + 2*t*(1-t)*v + t*t*w for u,v,w in zip(a,p,q)))
    def _closePath(self):
        path=self.rings[-1]
        if path[-1]==path[0]:
            path.pop()
    def centered(self):
        xy=[p for row in self.rings for p in row]
        low,high=[tuple(f(axis) for axis in zip(*xy)) for f in (min,max)]
        cx,cy=[(u+v)/2 for u,v in zip(low,high)]
        return [[(round(x-cx,1),round(y-cy,1)) for x,y in row] for row in self.rings]


if __name__=='__main__':
    font=TTFont(FONT)
    glyphs=font.getGlyphSet(location={'wght':835})
    atlas={}
    for char in '寿司喫茶':
        pen=Outline(glyphs)
        glyphs[font.getBestCmap()[ord(char)]].draw(pen)
        atlas[char]=pen.centered()
        print(char,sum(map(len,atlas[char])))
    (ROOT/'letters.json').write_text(json.dumps(atlas,ensure_ascii=False,separators=(',',':'))+'\n')
