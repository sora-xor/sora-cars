"""Folding cedar sandwich board for the mountain tea shop."""
from pathlib import Path
from math import tan,cos,sin
import runpy
Workshop=runpy.run_path(str(Path(__file__).resolve().parents[1]/'roads/coachworks.py'))['Workshop']
h=Workshop('高原牛乳')
p,r,b=h.paint,h.rod,h.box
cedar=p('Cedar surround','99603a',.51,.04,.12)
edge=p('Worn wood','c78b4a',.45,.05,.1)
board=p('Blue enamel','224152',.32,.25,.17)
bronze=p('Brass stop','a46a39',.3,.75,.14)
black=p('Rubber shoes','2c2422',.82,.02)
def depth(z):return .282-z*tan(.235)
for s in (-1,1):
    for x in (-.252,.252):
        h.bar(cedar,(x,s*depth(.022),.022),(x,s*depth(1),1),.048,.05)
        b(black,x,s*depth(.022),.021,.059,.071,.042,.006)
        for z in (.24,.968):
            sign=1 if x>0 else -1
            r(bronze,(x,s*depth(z),z),(x+sign*.031,s*depth(z),z),.008,8)
    for z in (.252,.947):
        b(cedar,0,s*depth(z),z,.471,.054,.061,.004)
        b(edge,0,s*(depth(z)+.028),z,.441,.003,.008)
    h.bar(board,(0,s*depth(.273),.273),(0,s*depth(.924),.924),.466,.025)
for x in (-.207,.207):
    r(bronze,(x-.036,0,.981),(x+.036,0,.981),.015,9)
    b(bronze,x,0,.981,.059,.103,.012)
    h.bar(bronze,(x,.222,.257),(x,-.222,.257),.014,.008)
    r(bronze,(x-.011,0,.257),(x+.011,0,.257),.012,8)
h.finish('01 • Enamel panel, cedar rails and brass stays')
