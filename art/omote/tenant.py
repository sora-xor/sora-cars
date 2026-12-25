"""A one-bay vestibule for a small multi-tenant building, with frosted pivot door."""
from pathlib import Path
from random import Random
import runpy
Workshop=runpy.run_path(str(Path(__file__).parent.parent/'roads/coachworks.py'))['Workshop']
w=Workshop('雑居ビル')
b,p,r=w.box,w.paint,w.rod
rng=Random(198612)
brass=p('Aged brass','a58856',.33,.63,.075)
chrome=p('Satin stainless','a5a39b',.32,.66,.11)
dark=p('Bronze frame','342d29',.36,.51,.03)
rubber=p('Black rubber','111316',.57,.12)
opal=p('Striated privacy glass','ddc7a1',.29,.17,.72)
flute=p('Reeded glass ribs','aa9a79',.28,.2,.61)
stone=p('Brown granite','7c6762',.40,.11,.085)
pale=p('Alabaster','e1d6b6',.34,.05,.29)
ink=p('Ink','15191d',.59,.03)
red=p('Pilot lamp','ea3112',.28,.08,2.9)
ivory=p('Opal ceiling','ffebb6',.19,.08,2.8)
tile=[p('Ceramic tile '+str(i),c,.32,.15,.15)for i,c in enumerate(['887669','756254','837268','706058'])]
b(ink,0,-.716,1.30,1.3,.021,2.6)
for k in (-1,1):
    b(stone,k*.632,-.355,1.3,.035,.71,2.6)
    for i in range(5):b(brass,k*.606,-.347,.1+.576*i,.018,.68,.02)
for i in range(8):
    for j in range(4): b(tile[rng.randrange(4)],(i-3.5)*.159,-.083-j*.16,.018,.155,.155,.036)
b(brass,0,-.012,.025,1.27,.039,.033)
b(stone,0,-.361,2.558,1.27,.706,.084)
b(dark,0,-.349,2.49,.572,.256,.058,.015)
b(ivory,0,-.349,2.455,.526,.201,.018,.007)
w.finish('01 • Stone reveal, tiled threshold and flush ceiling light')
b(opal,.121,-.68,1.267,.947,.03,2.442)
for i in range(42):
    b(flute,.121+.0213*(i-20.5),-.656,1.202,.005,.016,1.827)
for x in (-.381,-.324,.566,.603):b(dark,x,-.64,1.26,.036,.113,2.453)
for z,h in [(.144,.2),(.918,.054),(2.081,.098),(2.437,.073)]:
    b(dark,.127,-.618,z,.895,.061,h)
    b(brass,.127,-.58,z-.5*h+.009,.895,.016,.014)
for x in (-.258,.509):
    for z in (.668,1.338):r(chrome,(x,-.663,z),(x,-.536,z),.017,8)
    r(brass,(x,-.534,.635),(x,-.534,1.375),.021,8)
b(brass,.164,-.589,2.257,.565,.014,.179,.005)
b(dark,.164,-.577,2.257,.537,.012,.154)
# A small address panel above the door, 3-6.
digits=['abgcd','g','afgecd']
for i,segments in enumerate(digits):
    x=.271-i*.107
    for k,dx,dz,ww,hh in [('a',0,.052,.057,.009),('b',-.026,.026,.009,.052),('g',0,0,.057,.009),('c',-.026,-.026,.009,.052),('d',0,-.052,.057,.009),('e',.026,-.026,.009,.052),('f',.026,.026,.009,.052)]:
        if k in segments:b(pale,x+dx,-.566,2.257+dz,ww,.005,hh)
w.finish('02 • Bronze pivot door, pulls and address plate')
b(dark,-.49,-.201,1.26,.276,.385,2.449)
for i in range(6):
    z=.488+.137*i
    b(chrome,-.491,-.002,z,.249,.019,.129)
    b(rubber,-.49,.011,z+.032,.213,.009,.018)
    b(pale,-.46,.013,z-.019,.114,.009,.036)
    r(brass,(-.57,.01,z-.022),(-.57,.028,z-.022),.018,7)
    b(ink,-.57,.029,z-.022,.004,.003,.019)
    for j in range(5): b(ink,-.502+.019*j,.02,z-.019,.011,.003,rng.uniform(.008,.021))
for i in range(5):
    z=1.411+i*.124
    b(brass,-.489,.008,z,.243,.018,.116)
    b(ink,-.474,.021,z,.137,.01,.077)
    r(chrome,(-.581,.017,z),(-.581,.036,z),.022,9)
    for j in range(4):b(pale,-.519+j*.029,.029,z,.016,.005,rng.uniform(.013,.038))
for i in range(6):b(chrome,-.49,.014,2.082+i*.014,.171,.01,.007)
r(red,(-.49,.002,2.234),(-.49,.018,2.234),.012,8)
w.finish('03 • Tenant call panel and individual mailboxes')
