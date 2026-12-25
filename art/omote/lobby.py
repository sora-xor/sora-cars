"""館内案内 • Bronze and travertine entrance hall, circa 1986."""
from pathlib import Path
from math import cos, sin, tau
import runpy

u = runpy.run_path(str(Path(__file__).with_name('vestibule.py')))
h = u['fittings']('玄関ホール', 531)
b, r, p = h.box, h.rod, h.paint


def front(*args): u['face'](h,*args)


marble=p('Dark serpentine','344743',.21,.31,.07)
slab=p('Jade inlay','4d625b',.23,.24,.13)
carpet=p('Cut pile','64242a',.93,.01,.1)
seam=p('Woven stripe','8e4445',.88,.01,.14)
amber=p('Floor indicator','ffa352',.26,.01,1.76)
call=p('Button','eee3b5',.32,.25,.95)
satin=[p('Hairline steel '+str(i),rgb,.26,.57,.13) for i,rgb in enumerate(
       ['99826c','ae9379','998975','baa58a','a8957a','928370'])]
u['shell'](h,h.wall,marble,True)
u['doorway'](h,0,1.784)
u['rubber_tree'](h,-1.91,-.846,1.12)
# Lift jambs with narrow returns and vertical brushed streaks in the two leaves.
for i,x in enumerate((-.936,.936)):
    b(h.bronze,x,-2.333,1.254,1.602,.144,2.402,.029)
    front(h.shadow,x,-2.254,1.167,1.398,2.24)
    b(h.metal,x,-2.276,.061,1.558,.246,.024)
    for s in (-1,1):
        b(h.metal,x+s*.742,-2.192,1.215,.084,.169,2.312,.01)
        b(h.wire,x+s*.72,-2.101,1.216,.014,.022,2.303)
        dx=x+s*.348
        b(satin[i],dx,-2.226,1.156,.684,.039,2.16,.006)
        start=dx-.336
        for j,width in enumerate((.038,.118,.061,.027,.203,.14,.082)):
            front(satin[(i+int(s)+j)%len(satin)],start+width*.5,-2.204,1.175,width,2.11)
            start+=width
        front(h.metal,dx,-2.2,.123,.676,.09)
        front(h.wire,x+s*.014,-2.2,1.166,.009,2.174)
    b(h.metal,x,-2.211,2.329,1.577,.187,.131,.011)
    front(h.wire,x,-2.109,2.282,1.533,.013)
    b(h.bronze,x,-2.326,2.623,.602,.165,.196,.035)
    front(h.shadow,x,-2.239,2.623,.563,.157)
    u['digits'](h,3 if i==0 else 1,amber,x,-2.232,2.622,.122)
    for s in (-1,1):
        h.sheet(amber if i==0 and s==-1 else satin[0],
                [(x+.19*s+a,-2.233,2.623+t*s) for a,t in ((-.041,-.039),(.041,-.039),(0,.044))],(0,1,0))
    for j in range(3):
        b(h.bronze,x,-2.272-j*.026,.073,1.359,.015,.006)
b(h.bronze,0,-2.262,1.117,.15,.298,.554,.014)
front(h.metal,0,-2.11,1.117,.128,.528)
for i,z in enumerate((.992,1.15)):
    for m,y,rad in ((h.bronze,-2.104,.049),(call if i else h.silk,-2.099,.04)):
        u['disk'](h,m,0,y,z,rad,16)
    s = i*2-1
    h.sheet(h.shadow,[(-.018,-2.096,z-.015*s),(.018,-2.096,z-.015*s),(0,-2.096,z+.018*s)],(0,1,0))
h.finish('04 • Twin lift banks and landing calls')

# Travertine bands, luminous marble returns and fluted brass wall sconces.
for x in (-2.125,2.125):
    b(marble,x,-2.284,1.715,.709,.25,3.314,.022)
    for j in range(6):
        b(slab,x,-2.162,.357+j*.541,.66,.039,.527)
    b(h.bronze,x,-2.09,1.92,.224,.153,.841,.046)
    for dx in (-.077,-.025,.025,.077):
        r(h.china,(x+dx,-1.997,1.574),(x+dx,-1.997,2.266),.026,8)
    for z in (1.574,2.266):
        b(h.metal,x,-2.039,z,.253,.186,.084,.034)
for k in range(3):
    b(h.bronze,0,-2.297,2.91+k*.096,3.563,.278,.05)
    front(h.wire,0,-2.154,2.907+k*.096,3.538,.012)
for x in (-1.83,0,1.83):
    for y in (-1.737,-.564):
        u['light'](h,x,y)
b(carpet,0,-1.055,.054,1.918,1.945,.012,.016)
for s in (-1,1):
    for i in range(3):
        b(seam if i%2 else h.metal,s*(.857+i*.03),-1.052,.061,.008,1.861,.002)
    for z in (.171,1.044,2.71):
        b(h.metal,s*1.705,-.124,z,1.461,.068,.022)
h.finish('05 • Serpentine, wall lamps and carpet')

# A tenant board behind the left pane. Engraved brass channels hold
# independent opal name strips and a running line of luminous floor numbers.
x=1.788
b(marble,x,-.864,1.35,1.169,.257,2.601,.021)
for dx in (-.567,.567):
    b(h.metal,x+dx,-.726,1.35,.037,.04,2.596)
b(h.metal,x,-.725,2.374,1.124,.061,.335,.016)
front(h.shadow,x,-.688,2.374,1.077,.283)
u['legend'](h,'館内案内',h.wire,x,-.681,2.381,.184)
for j in range(8):
    z=2.058-j*.193
    b(h.bronze,x,-.688,z,1.132,.113,.168,.016)
    front(h.silk,x-.099,-.625,z,.892,.139)
    u['digits'](h,8-j,call,x+.45,-.622,z,.098)
    u['legend'](h,['ＬＡ ＭＥＲ'.replace(' ',''),'旅行','受付','ＬＡＭＥＲ','旅行','受付','窓口','受付'][j],
                h.bronze,x+.021,-.618,z,.073)
    for i in range(2):
        front(h.bronze,x-.408,-.618,z+.021-i*.037,.104+i*.063,.011)
b(h.metal,x,-.859,.124,1.187,.295,.148,.013)
for i in range(5):
    b(h.bronze,x,-.728,.29+i*.059,1.087,.033,.022)
h.finish('06 • Brass tenant directory')

# Umbrella grid with its rubber drip tray and coloured vinyl wraps.
x,y=-1.558,-.304
b(h.bronze,x,y,.113,.88,.322,.106,.02)
b(h.shadow,x,y,.167,.836,.281,.009)
for dx in (-.417,.417):
    for dy in (-.138,.138):
        r(h.metal,(x+dx,y+dy,.133),(x+dx,y+dy,.595),.016,6)
for z in (.235,.571):
    for dy in (-.138,0,.138):
        b(h.metal,x,y+dy,z,.873,.022,.026)
    for i in range(7):
        b(h.metal,x-.419+i*.14,y,z,.026,.292,.032)
for j in (0,1,3,4,5):
    a=x-.352+.14*j
    v=y+.06 if j in (1,4) else y-.063
    m=(h.smoke,h.bronze,h.silk,carpet,seam,h.haze)[j]
    z=.919+.024*(j%3)
    r(h.bronze,(a,v,.174),(a,v,z),.008,6)
    u['turn'](h,a,v,.172,[(m,.01,.07),(m,.042,.536),(h.metal,.041,.549),(m,.046,.617)],8)
    h.tube(h.wood[1],[(a,v,z-.1),(a,v,z),(a+.018,v,z+.03),
                      (a+.048,v,z+.03),(a+.068,v,z),(a+.067,v,z-.035)],.011,7)
h.finish('07 • Umbrella stand and hooked handles')
