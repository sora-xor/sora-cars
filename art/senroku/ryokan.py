"""Bronze-edged double-sided ryokan sign, its mounting rail against the inn at Y=0."""
from pathlib import Path
from math import sin, cos, tau
import runpy

w = runpy.run_path(str(Path(__file__).with_name('cabinet.py')))['Cabinet']('旅館')
satin = w.paint('Lacquer', '4a1e19', .28, .15)
paper = w.paint('Lit apricot', 'ffd59a', .42, .02, 3.9)
crimson = w.paint('Vermilion', 'fd361a', .42, .06, 2.85)
channel = w.paint('Copper reflector', 'd86925', .29, .46, .59)
flame = w.paint('Lit end panel', 'ff722b', .32, .02, 2.21)
blue = w.paint('Ground', '1f4253', .38, .21, .6)
blue['dye'] = True
# Maximum projection 3.12 m including the weather cap. Two large triangular
# brackets bear on the end post, not on either of the sliding screens.
for h in (.41,2.19):
    w.box(w.iron,0,.021,h,.295,.074,.59,.031)
    w.box(w.iron,0,.935,h,.148,1.86,.123)
    w.box(w.copper,0,.972,h+.058,.185,1.804,.032)
    w.bar(w.iron,(0,.04,h-.241),(0,1.12,h-.07),.091,.057)
    for s in (-1,1):
        for d in (-1,1):
            w.rod(w.trim,(s*.097,.05,h+.215*d),(s*.097,.085,h+.215*d),.024,6)
w.tube(w.flex,[(0,.03,2.113),(0,.49,1.91),(0,1,1.815),(0,1.43,1.85),(0,1.83,2)],.019)
w.box(w.iron,0,1.756,1.31,.081,.097,2.06)
w.finish('01 • Brackets and service loop')

y = 2.447
w.rounded(w.iron,0,y,1.30,.29,1.257,2.6,.195,3)
w.box(w.copper,0,y,.006,.385,1.16,.075,.031)
w.box(w.iron,0,y,2.586,.38,1.33,.076,.037)
w.box(w.trim,0,y,2.625,.386,1.338,.018)
w.box(flame,0,y+.632,1.30,.123,.023,2.16,.008)
for h in (.27,.94,1.67,2.33):
    w.box(w.trim,0,y+.641,h,.214,.037,.032)
    for side in (-1,1):
        w.rod(w.iron,(side*.093,y+.652,h),(side*.093,y+.669,h),.012,5)
w.finish('02 • Rain cap and amber sidelight')

for s in (-1,1):
    w.rounded(blue,s*.149,y,1.302,.021,1.167,2.516,.143)
    w.retainer(s*.158,y,1.301,1.207,2.55,.162,w.trim,.025)
    w.retainer(s*.169,y,1.296,1.074,2.38,.114,channel,.014)
    for letter,z in [('旅',1.555),('館',.637)]:
        w.glyph(letter,s,y,z,.842,.211,.0365,paper)
    w.finish('03 • Lettering ' + str(s))

# A hand bent hot-spring symbol in a round badge, outlined with a rolled lip.
for s in (-1,1):
    z = 2.414
    w.rod(satin,(s*.15,y,z),(s*.229,y,z),.419,24)
    w.rod(crimson,(s*.228,y,z),(s*.246,y,z),.371,24)
    ring = [(s*.228,y+.396*cos(i*tau/24),z+.396*sin(i*tau/24)) for i in range(24)]
    w.tube(w.trim,ring,.019,5,True)
    bowl = [(-.148,.01),(-.235,-.036),(-.266,-.086),(-.241,-.144),(-.175,-.184),
            (-.077,-.204),(.077,-.204),(.175,-.184),(.241,-.144),(.266,-.086),(.235,-.036),(.148,.01)]
    w.tube(paper,[(s*.274,y+a,z+b) for a,b in bowl],.027)
    for i in (-1,0,1):
        w.tube(paper,[(s*.269,y+i*.096+a,z+b-.055*abs(i))
                       for a,b in ((.015,.281),(-.016,.197),(-.013,.153),(.014,.085),(.017,.043),(-.014,-.021))],.022)
w.finish('04 • Fired enamel medallions')
