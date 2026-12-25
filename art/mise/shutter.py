"""Galvanised roller shutter with a locked inset door and a bank of utility meters."""
from pathlib import Path
from math import pi, cos, sin
import runpy
Workshop=runpy.run_path(str(Path(__file__).parent.parent/'roads'/'coachworks.py'))['Workshop']
h=Workshop('シャッター')
b,r,p=h.box,h.rod,h.paint
paint=p('Blue grey enamel','b5b2a5',.56,.28)
paint['dye']=True
steel=p('Galvanised slats','928f85',.55,.38)
edge=p('Lighter return','b2afa4',.46,.55)
rust=p('Rust','754636',.6,.26)
pipes=p('Conduit','655e52',.35,.51)
dark=p('Gap','1b2020',.65)
pale=p('Notice','e9dfb5',.52,.11,.12)
red=p('Red ink','af2418',.51,.09,.12)
lamp=p('20 W bulb','ffbc70',.26,.04,1.28)
b(dark,0,-.17,1.30,5.4,.074,2.6)
b(steel,0,-.074,2.471,5.394,.159,.245)
for x in (-2.64,2.64,-1.872,1.564):
    b(pipes,x,-.053,1.175,.103,.141,2.35)
    b(edge,x,.02,1.17,.058,.014,2.34)
for i in range(32):
    z=.0665+i*.0717
    b(steel,-.155,-.077,z,3.334,.061,.069)
    b(edge,-.155,-.045,z+.022,3.334,.019,.012)
    if i%4==0:
        b(rust,1.408,-.031,z+.02,.115,.009,.009)
b(pipes,-.155,-.047,.049,3.356,.099,.067)
for x in (-1.04,.72):
    b(edge,x,-.047,.295,.275,.036,.119)
    b(dark,x,-.021,.299,.172,.024,.047,.008)
for x in (1.653,2.551):b(steel,x,-.054,1.172,.062,.083,2.33)
b(paint,2.11,-.097,1.173,.848,.057,2.25)
b(dark,2.103,-.062,1.812,.652,.041,.748)
for x in (1.851,1.976,2.101,2.226,2.351):
    b(edge,x,-.031,1.812,.018,.02,.742)
r(edge,(1.801,-.042,1.026),(1.801,.05,1.026),.044,9)
b(pale,2.188,-.023,1.94,.305,.018,.254)
for i in range(4):
    b(dark if i else red,2.188,-.011,2.016-i*.046,.24-.017*i,.006,.019 if i else .037)
h.finish('01 • Lock bar and narrow shutter door')
for x in (-2.47,-2.258,-2.052):
    r(pipes,(x,-.052,.036),(x,-.052,2.395),.016,7)
    b(steel,x,-.038,1.505,.185,.089,.313,.014)
    b(dark,x,.012,1.515,.144,.021,.162,.008)
    r(edge,(x,.021,1.501),(x,.05,1.501),.066,11)
    b(dark,x,.054,1.507,.094,.006,.039)
    for i in range(4): b(pale,x-.033+i*.022,.058,1.507,.012,.006,.026)
    for z in (.4,1.02,2.07):b(steel,x,-.047,z,.083,.049,.044)
b(dark,2.10,.014,2.273,.273,.079,.127)
b(lamp,2.10,.061,2.256,.242,.015,.063)
h.finish('02 • Service connections')
