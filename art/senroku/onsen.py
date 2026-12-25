"""An elevated hot spring sign. Both sides present the word in travelling order."""
from pathlib import Path
import runpy

w = runpy.run_path(str(Path(__file__).with_name('cabinet.py')))['Cabinet']('温泉')
paint = w.paint('Wine red stove enamel', '631e40', .41, .24, .77)
flare = w.paint('Reflected light', 'b02a4e', .43, .08, 1.28)
glass = w.paint('Neon • rose', 'ff7994', .27, .04, 6.8)
edging = w.paint('Neon • vermilion', 'ff402b', .26, .02, 4.08)
clamp = w.paint('Enamelled saddles', '633b4e', .42, .51)

# Gable frame. Both pairs of channel legs continue below the roof slope.
for y in (-1.14,1.14):
    for s in (-1,1):
        x = s*.24
        w.box(w.iron,x,y,.59,.082,.089,1.92)
        w.bar(w.copper,(s*.72,y,-.17),(x,y,1.31),.056)
        w.box(w.trim,x,y,1.46,.093,.101,.19)
    w.box(w.iron,0,y,1.34,1.04,.104,.106)
    w.box(w.copper,0,y,.55,.59,.071,.074)
for x in (-.213,.213):
    w.bar(w.iron,(x,-1.16,.22),(x,1.16,1.32),.046)
    w.bar(w.iron,(x,1.16,.22),(x,-1.16,1.32),.046)
w.box(w.iron,0,0,1.416,.66,3.48,.126)
w.finish('01 • Riveted roof frame')

w.rounded(w.iron,0,0,2.276,.392,3.46,1.756,.125)
w.box(w.iron,0,0,3.15,.54,3.57,.062,.026)
w.box(w.trim,0,0,3.185,.56,3.59,.023)
for s in (-1,1):
    w.rounded(paint,s*.197,0,2.285,.035,3.355,1.644,.089)
    for y in (-.749,.749):
        w.rounded(flare,s*.215,y,2.281,.016,1.43,1.39,.105)
    w.retainer(s*.206,0,2.281,3.396,1.69,.11,w.trim,.023)
    for h in (1.62,2.026,2.44,2.89):
        w.box(w.copper,0,s*1.739,h,.31,.043,.128,.014)
        for x in (-.11,.11):
            w.rod(w.trim,(x,s*1.758,h),(x,s*1.776,h),.029,6)
w.finish('02 • Hood and enamelled panels')

for s in (-1,1):
    # A pair of neon runs above and below the hand-bent letters.
    w.retainer(s*.245,0,2.28,3.212,1.515,.102,edging,.026)
    for i,glyph in enumerate('温泉'):
        y = s*(2*i-1)*.745
        w.glyph(glyph,s,y,2.275,1.242,.287,.048,glass)
        for u in (-.51,.51):
            for v in (1.626,2.923):
                w.rod(clamp,(s*.206,y+u,v),(s*.284,y+u,v),.028,6)
    w.finish('03 • Neon tubes ' + str(s))
w.box(w.iron,0,0,.987,.32,.52,.774,.038)
w.box(w.copper,0,0,1.37,.38,.57,.056)
for h in (.775,.857,.939,1.021,1.103):
    w.box(w.copper,0,0,h,.35,.421,.029)
w.tube(w.flex,[(0,.22,.86),(0,.36,.54),(.04,.53,.455),(.09,.73,.5),(.12,.86,.79),(.12,.86,1.47)],.025)
w.finish('04 • Transformer and feed')
