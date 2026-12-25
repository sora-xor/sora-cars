"""Vent grille over the wall-mounted condenser case, with weathered angle brackets."""
from pathlib import Path
from math import pi, sin, cos, tau
import runpy
Workshop=runpy.run_path(str(Path(__file__).parent.parent/'roads'/'coachworks.py'))['Workshop']
h=Workshop('室外機')
p,b,r=h.paint,h.box,h.rod
shell=p('Yellowed enamel','bcb69e',.44,.24)
edge=p('Folded edge','e3dac3',.3,.25)
alloy=p('Dull alloy','645f51',.41,.62)
brass=p('Copper','925233',.42,.69)
dark=p('Behind the grille','15191b',.86,.12)
rust=p('Old welds','703722',.72,.25)
pale=p('Label','d5d4c3',.54)
blue=p('Maker’s mark','2d4c6c',.5)

# The simple distant case nests in the lower part of this press-formed cabinet.
b(shell,0,.186,.284,.901,.326,.586,.024,2)
b(edge,0,.19,.584,.926,.355,.028,.019,2)
b(alloy,0,.18,.022,.922,.349,.035,.009)
b(dark,.294,.351,.293,.255,.012,.491)
for i in range(17):
    b(shell,.294,.362,.08+i*.0266,.25,.023,.016)
b(pale,.291,.376,.443,.179,.005,.105)
b(blue,.291,.38,.477,.162,.004,.021)
for i in range(4):
    b(alloy,.291,.38,.409+i*.014,.119-i*.012,.005,.005)
for x in (-.421,.145,.42):
    for z in (.056,.544):
        r(alloy,(x,.349,z),(x,.36,z),.009,6)
h.finish('01 • Stamped cabinet')
cx=-.139
r(dark,(cx,.35,.303),(cx,.355,.303),.251,28)
for i in range(5):
    a=i*tau/5
    h.sheet(alloy,[(cx+d*cos(a+t),.357,.303+d*sin(a+t)) for d,t in ((.036,0),(.172,.32),(.219,.85),(.187,1.19),(.067,.58))],(0,1,0))
for radius in (.084,.118,.155,.19,.216,.247):
    h.tube(edge,[(cx+radius*cos(i*tau/24),.37,.303+radius*sin(i*tau/24)) for i in range(24)],.0048,4,True)
for i in range(8):
    a=i*tau/8
    r(edge,(cx,.374,.303),(cx+.248*cos(a),.374,.303+.248*sin(a)),.0058,4)
r(alloy,(cx,.364,.303),(cx,.386,.303),.057,12)
r(edge,(cx,.386,.303),(cx,.393,.303),.043,12)
h.finish('02 • Wire fan guard')
for x in (-.319,.315):
    b(alloy,x,.023,.012,.045,.046,.45)
    b(alloy,x,.192,-.018,.052,.372,.043)
    h.bar(alloy,(x,.026,-.186),(x,.307,-.026),.028)
    for z in (-.203,.176):
        r(rust,(x,.035,z),(x,.061,z),.011,6)
for z in (.156,.252):
    h.tube(brass,[(.438,.178,z),(.484,.178,z),(.501,.178,z+.016),(.508,.143,z+.036),(.508,.011,z+.036)],.011,6)
h.finish('03 • Wall stays and copper bends')
