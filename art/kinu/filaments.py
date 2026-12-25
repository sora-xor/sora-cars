"""Close-up fibres on Nagisa's combed hair. Millimetres, +Z towards the street."""
from bisect import bisect_right
from math import atan2, cos, dist, exp, floor, pi, sin, sqrt
from pathlib import Path
from random import Random
from runpy import run_path

salon = run_path(str(Path(__file__).resolve().parents[1]/'nagisa'/'combs.py'))
ease = salon['ease']


def mix(a,b,t):
    return tuple(x+(y-x)*t for x,y in zip(a,b))


def delta(a,b):
    return tuple(y-x for x,y in zip(a,b))


def unit(v):
    length = max(1e-8,sqrt(sum(y*y for y in v)))
    return tuple(x/length for x in v)


def cross(a,b):
    x,y,z = a
    u,v,w = b
    return y*w-z*v,z*u-x*w,x*v-y*u


def locks(cut,fine,outer=False):
    """Split the actual ribbon mesh at the roots (v=0). Each row has
    a left edge, a spine and a right edge in comb order."""
    mesh = salon['outer_locks'](cut) if outer else salon['sweep'](cut,fine)
    n = 2 if fine else 3
    rows = []
    for k in range(0,len(mesh.xyz),n):
        left,right = mesh.xyz[k],mesh.xyz[k+n-1]
        middle = mix(left,right,.5) if fine else mesh.xyz[k+1]
        rows.append((left,middle,right))
        if mesh.pattern[k][1] == 0:
            yield rows[::-1]
            rows = []


def course(rows,lane):
    """Sample across the two sloping banks of a lock, preserving its
    ridge. Carry the width direction around the curve into the tips."""
    line = [mix(row[1],row[0 if lane<0 else 2],abs(lane)) for row in rows]
    lengths = [0.]
    for a,b in zip(line,line[1:]):
        lengths.append(lengths[-1]+dist(a,b))
    guides = []
    for i,point in enumerate(line):
        prev,nxt = line[max(i-1,0)],line[min(i+1,len(line)-1)]
        tangent = unit(delta(prev,nxt))
        across = unit(delta(rows[i][0],rows[i][2]))
        normal = unit(cross(tangent,across))
        guides.append((point,tangent,across,normal))
    return lengths,guides


def position(track,t):
    # Chord-length Hermite interpolation keeps the rate of growth even
    # over a tight wave. Only the last few millimetres may leave the tip.
    lengths,guides = track
    s = t*lengths[-1]
    if s >= lengths[-1]:
        p,tangent,side,normal = guides[-1]
        return tuple(x+(s-lengths[-1])*v for x,v in zip(p,tangent)),side,normal
    i = bisect_right(lengths,s)-1
    p,a,side,normal = guides[i]
    q,b,next_side,next_normal = guides[i+1]
    span = lengths[i+1]-lengths[i]
    u = (s-lengths[i])/span
    h = span*u*(1-u)
    xyz = tuple(x+h*((1-u)*v-u*w) for x,v,w in zip(mix(p,q,ease(u)),a,b))
    return xyz,mix(side,next_side,u),mix(normal,next_normal,u)


def relax(path):
    """Soften tight returns inherited from the fringe without moving
    either anchor or pulling shallow glints away from their locks."""
    for _ in range(7):
        revised = path[:]
        for i in range(1,len(path)-1):
            a,b,c = path[i-1:i+2]
            u,v = dist(a,b),dist(b,c)
            cosine = (dist(a,c)**2-u*u-v*v)/(2*u*v)
            # A short change of direction near a part becomes more
            # pronounced when the crown is lifted at runtime.
            limit = .965 if b[1]>1638 else .92
            if cosine<limit:
                revised[i] = mix(b,mix(a,c,.5),min(.51,1.7*(limit-cosine)))
        if path==revised:
            break
        path = revised
    # Split only the tight corners. Keep the same line at the planted
    # root and avoid adding samples along the straight comb strokes.
    smooth = [path[0]]
    for a,b,c in zip(path,path[1:],path[2:]):
        u,v = dist(a,b),dist(b,c)
        cosine = (dist(a,c)**2-u*u-v*v)/(2*u*v)
        # The strands silhouetted against the forehead need a smoother
        # arc than buried hairs. Round both shoulders of a tight turn.
        fringe = b[2]>57 or b[1]>1638
        if cosine<(.988 if fringe else .965):
            q,r = mix(b,a,.34),mix(b,c,.34)
            smooth.append(q)
            if fringe and cosine<.943:
                smooth.append(mix(b,mix(q,r,.5),.5))
            smooth.append(r)
        else:
            smooth.append(b)
    return smooth+[path[-1]]


def tuft(rows,rng,cut,lane,start,end,height,*,loose=False,fine=False,pair=True):
    """Two neighbouring fibres follow the same undulation. A shorter
    bright filament catches light alongside a longer, darker thread."""
    track = course(rows,lane)
    length = track[0][-1]
    x,_,z = rows[-1][1]
    temple = exp(-((abs(atan2(x,z-10))-1.27)/.55)**2)
    grey = cut==4
    phase = rng.uniform(0,2*pi)
    drift = rng.uniform(-1.4,1.4)
    bend = rng.uniform(-.89,.89) if fine else rng.uniform(-.49,.49)
    split = rng.uniform(-2.05,2.05) if loose else 0
    gap = rng.choice((-1,1))*rng.uniform(.30,.83)
    for k in range(2 if pair else 1):
        tip = end+rng.uniform(.3,2.1)/length if loose else end-rng.uniform(0,.075)*k
        root = start+rng.uniform(.0,.09)*k
        count = min(17,10+int(length*(tip-root)/14))
        path = []
        for i in range(count):
            t = i/(count-1)
            p,side,normal = position(track,root+(tip-root)*t)
            bow = sin(pi*t)
            wave = sin(2*pi*t+phase)
            sway = bow*(drift+bend*wave)+gap*k*(.58+.42*bow)
            sway += split*ease((t-.58)/.42)*(1-.43*k)
            # Plant each glint below the surface. Only the short soft
            # hairs on the hairline have free ends.
            rise = height*bow**.76*(1+.24*sin(3*pi*t+phase))
            # Break the specular band on the middle of each wave.
            # Sister hairs cross the glint at different heights.
            rise += .21*bow*sin(4*pi*t+phase+k)
            rise += .36*bow*(1+.71*sin(2*pi*t+phase))*ease((1641-p[1])/24)
            rise -= .46*(1-ease(t/.22))
            rise += (.32 if loose else -.43)*ease((t-.80)/.20)
            path.append(tuple(a+sway*b+rise*c for a,b,c in zip(p,side,normal)))
        width = rng.uniform(.076,.121) if fine else rng.uniform(.108,.216)
        if k or (not pair and rng.random()<.45):
            tone = rng.uniform(1.37,2.20)
        else:
            tone = rng.uniform(.56,1.04)
        if grey:
            tone *= rng.uniform(.57,1.15)*(.84+.55*temple)
        yield relax(path),width,tone


def feather(rows,rng,count):
    """The last centimetres separate into a short fan. Share the curl
    across a group, then let individual ends rake in different directions.
    The distance to the last comb point is measured along each strand."""
    gust = rng.uniform(-1.7,1.7)
    lift = rng.uniform(-.2,1.1)
    for i in range(count):
        lane = 1.68*((i+rng.random())/count-.5)
        track = course(rows,lane)
        length = track[0][-1]
        reach = length if len(rows)==4 else min(length,rng.uniform(22,39))
        # Some ends stop just short of the curl. Others gently continue
        # the arc beyond it. No uniform row of matching tips.
        extra = rng.uniform(-5.4,7.1)
        fan = gust+1.52*lane+rng.uniform(-.86,.86)
        roll = lift+rng.uniform(-.91,.91)
        spring = rng.uniform(.72,1.82)
        twist = rng.uniform(-.92,.92)
        path = []
        for j in range(10):
            t = j/9
            s = 1+((extra+reach)*t-reach)/length
            p,side,n = position(track,s)
            bow = sin(pi*t)
            rise = spring*bow+roll*t*t-.8*(1-ease(t/.28))
            sweep = fan*t*t+twist*bow
            x,h,z = (x+sweep*u+rise*v for x,u,v in zip(p,side,n))
            if z>50 and abs(x)<54:
                h = max(h,1599.5)
            path.append((x,h,z))
        yield relax(path),rng.uniform(.075,.138),rng.uniform(.61,1.69)


def edge_hairs(cut,rng):
    """Interpolate the same short hairline guides used by Nagisa.
    At close range each simple pointed wedge becomes a few loose hairs."""
    mesh = salon['Panel']('Hairline',cut)
    salon['hairline'](mesh,cut)
    for k in range(0,len(mesh.xyz),6):
        tip,a,b,c,d,root = mesh.xyz[k:k+6]
        def end(p,u,v):
            side = unit(delta(u,v))
            return tuple(x-.08*y for x,y in zip(p,side)),p,tuple(x+.08*y for x,y in zip(p,side))
        rows = [end(root,c,d),(c,mix(c,d,.5),d),(a,mix(a,b,.5),b),end(tip,a,b)]
        yield from feather(rows,rng,5 if tip[2]>10 else 2)


def undercoat(cut):
    """Short, closely combed groups under the loose tips. Continue the
    arc of the scalp above the turned-under lip, then roll the little
    ends in over the forehead. Coordinates are still in millimetres."""
    rng = Random(860721+cut*547)
    for i in range(60):
        a = (i-30+rng.random())*.034
        # Cluster the lower hairs into little forks. Change both the
        # spacing and the length across a fork, leaving air between.
        fork = 12.1*a+.87*cut
        a += .056*sin(fork)+.013*sin(2.3*fork)
        part = a-salon['PART'][cut]
        rake = .018*sin(11*a+cut)+rng.uniform(-.025,.025)
        rake += min(.061,max(-.061,part*.48))
        rake += (.036,-.081,.019,.014,-.034)[cut]
        start = rng.uniform(.19,.28)
        arch = rng.uniform(1.61,3.49)
        drop = rng.uniform(6.3,17.8)*(1,.92,1.18,.72,.77)[cut]
        drop *= .98+.35*sin(fork+1.21)
        roll = rng.uniform(.7,3.4)
        for k in range(3):
            angle = a+(k-1)*rng.uniform(.002,.007)
            spread = rake+rng.uniform(-.006,.006)
            reach = drop*rng.uniform(.68,1.27)
            depth = roll*rng.uniform(.67,1.24)
            path = []
            for j in range(9):
                t = j/8
                level = start+(.072-start)*t
                (x,y,z),theta,_ = salon['trim'](cut,angle+spread*t*t,level)
                height = arch*sin(pi*t)-depth*t**3-2.8*(1-ease(t/.42))
                y -= reach*t*t
                path.append((x+height*sin(theta),max(y,1599.7),z+height*cos(theta)))
            width = rng.uniform(.143,.224) if k==1 else rng.uniform(.081,.147)
            yield relax(path),width,rng.uniform(.52,1.37)


def return_curls(cut):
    """Give each forelock a fan of fibres. The inner ends tuck against
    the temple. The outer ends bend away with a different radius and
    briefly cross in silhouette."""
    rng = Random(860923+cut*349)
    for side in (-1,1):
        for i in range(8):
            # More room between curls on the longer combed side.
            a = (.067,.234,.392,.603,.739,.857,.952,1.061)[i]
            a = side*(a+rng.uniform(-.049,.049))
            bank = -1 if a<salon['PART'][cut] else 1
            turn = (.423,.54,.448,.213,.25)[cut]*bank
            radius = rng.uniform(.47,.68)
            extent = rng.uniform(16,33)*(1,1.04,.93,.62,.61)[cut]
            crest = rng.uniform(5.6,11.3)
            hook = rng.uniform(.032,.127)*bank
            phase = rng.uniform(0,2*pi)
            count = rng.randint(5,10)
            for k in range(count):
                lane = (k+rng.uniform(.14,.86))/count-.5
                twist = rng.uniform(-.014,.014)
                spread = lane*rng.uniform(.052,.149)
                lift = crest*(1+.26*lane)+rng.uniform(-.8,.75)
                length = extent*(1+.27*sin(9*lane+phase))+rng.uniform(-2,2)
                end = rng.uniform(-2.52,2.18)+2.8*lane
                # Trace the root and the return on the actual scalp.
                # Only the free end is allowed to leave the comb line.
                # Swing it obliquely across the brow, exposing a longer
                # section of the brow on the short side of the part.
                start = a-turn+.16*spread
                finish = a+spread
                root = salon['trim'](cut,start,radius)[0]
                banked = salon['trim'](cut,a-.42*turn+twist,.27)[0]
                lip,theta,_ = salon['trim'](cut,finish,.079)
                # Scatter the last turn of each fan diagonally over
                # the brow, with space under the centre of the part.
                curl = -hook*81+44*spread+bank*(6.3*sin(phase)+4.8)
                limit = 1599.5+4.6*(1+cos(phase+3*lane))
                top = (root[0]*.94,root[1]-3,root[2]*.94)
                ridge = (banked[0]+lift*sin(theta),banked[1]+.7*lift,banked[2]+lift*cos(theta))
                bend = (lip[0]+(.81*lift+end)*sin(theta),lip[1]-.31*length,lip[2]+(.81*lift+end)*cos(theta))
                x,y,z = lip
                x += curl*cos(theta)+end*sin(theta)
                z -= curl*sin(theta)-end*cos(theta)
                y -= length
                if z>46 and abs(x)<62:
                    y = limit+.5*(y-limit+sqrt((y-limit)**2+14))
                tip = (x,y,z)
                path = []
                for j in range(14):
                    t = j/13
                    lead,middle,tail = mix(top,ridge,t),mix(ridge,bend,t),mix(bend,tip,t)
                    path.append(mix(mix(lead,middle,t),mix(middle,tail,t),t))
                width = rng.uniform(.147,.296)*(1-.58*abs(lane))
                tone = rng.uniform(.51,1.41) if k%3 else rng.uniform(1.31,2.12)
                yield relax(path),width,tone


def loosened(cut):
    """A few free sections above the solid comb. Three neighbouring
    shafts share an arc then part, crossing each other in silhouette.
    Follow the actual temple as it changes direction over the ear."""
    rng = Random(861107+cut*109)
    for side in (-1,1):
        for i in range(20):
            fringe = i<7
            crown = i>=16
            temple = 7<=i<12
            if fringe:
                a = (.09+i*.124)*side
            elif crown:
                a = (.69+(i-16)*.498)*side
            else:
                a = (.971+(i-7)*.083 if temple else 1.9+(i-12)*.32)*side
            a += rng.uniform(-.053,.053)
            long = cut==2 and not fringe
            start = rng.uniform(.89,.96) if crown else rng.uniform(.31,.57)
            end = rng.uniform(.17,.45) if crown else rng.uniform(.041,.073)
            arc = rng.uniform(7.3,13.7) if crown else rng.uniform(3.1,6.3)
            drop = 0 if crown else rng.uniform(5,18)
            fan = rng.uniform(-.063,.059)
            curve = rng.uniform(.058,.16)*side
            if fringe:
                curve *= (-1,1,-1,.42,.69)[cut]
            if temple and cut!=2:
                drop += 4.6
            for k in (-1,0,1):
                strands = []
                split = rng.uniform(.014,.037)*k
                lift = arc*rng.uniform(.86,1.16)
                length = drop*rng.uniform(.67,1.17)
                for j in range(11):
                    t = j/10
                    u = start+(end-start)*t
                    spread = split*(t*t-.31*sin(t*pi))
                    angle = a+curve*sin(pi*t)+spread+fan*t
                    (x,y,z),_,_ = salon['trim'](cut,angle,u)
                    axis = unit((x,max(0,y-1598)*1.13,z-10))
                    height = lift*sin(pi*t)-4.8*(1-ease(t/.33))
                    if crown:
                        height -= 4.5*ease((t-.62)/.38)
                    elif long:
                        height += 4.5*ease((t-.45)/.33)
                    elif temple:
                        height -= 3.1*t*t
                    x += axis[0]*height
                    y += axis[1]*height-length*t**3
                    z += axis[2]*height
                    if z>50 and abs(x)<56:
                        y = max(y,1599.6)
                    strands.append((x,y,z))
                width = rng.uniform(.13,.23) if not k else rng.uniform(.088,.147)
                tone = rng.uniform(.53,1.16) if not k else rng.uniform(1.12,2.13)
                yield relax(strands),width,tone


def sideburns(cut,temple):
    """Grow the short taper in front of each ear. End on the actual
    cheek, under the outer comb, so the curls break the dark silhouette
    even in profile. The pageboy turns out over the cheek instead."""
    rng = Random(19861117+193*cut)
    for side in (-1,1):
        for i in range(24):
            u = (i+rng.random())/24
            a = .91+u*(.31 if cut==2 else .47)
            angle = side*a
            front = exp(-((a-1.204)/.104)**2)
            drop = rng.uniform(6,14)+(13,15,8,8,11)[cut]*front
            rake = rng.uniform(-5.1,4.9)+4.1*front
            height = rng.uniform(.12,.18)
            bank = rng.uniform(2.4,5.1)
            wave = rng.uniform(-2.9,2.5)
            for k in (-1,0,1):
                path = []
                fan = k*rng.uniform(.42,2.16)
                length = drop*rng.uniform(.74,1.23)
                start = angle+side*k*.004
                hook = rake+rng.uniform(-1.6,1.6)
                for j in range(9):
                    t = j/8
                    v = height+(.058-height)*t
                    (x,y,z),_,_ = salon['trim'](cut,start,v)
                    y -= (length+8.2)*t*t
                    # A short return bends the hair back towards the ear
                    # before it flares out over the end of the taper.
                    z += fan*t*t+hook*t**3+wave*sin(pi*t)-3.9*front*sin(pi*t)**2
                    x += side*(bank*sin(pi*t)-3.2*(1-ease(t/.34)))
                    if cut==2:
                        x -= side*6.2*t*t
                    else:
                        gap = side*(.79+.19*k+1.21*bank*sin(pi*t)**1.32)
                        x += (temple(y,z,side)+gap-x)*ease((t-.36)/.64)
                    if z>50 and abs(x)<56:
                        y = max(y,1599.6)
                    path.append((x,y,z))
                width = rng.uniform(.216,.341) if not k else rng.uniform(.146,.244)
                tone = rng.uniform(.50,1.19) if k!=1 else rng.uniform(.95,1.78)
                yield relax(path),width,tone


def new_growth(cut):
    """Short paired roots along the parting. Lift out of the furrow,
    turn across each bank and disappear under the adjoining wave."""
    rng = Random(19861031+cut*327)
    for side in (-1,1):
        for i in range(12):
            start = .17+(i+rng.random())*.061
            length = rng.uniform(.089,.20)
            rake = rng.uniform(.165,.38)
            height = rng.uniform(4.35,8.15)
            for k in (-1,1):
                path = []
                bank = rake+k*rng.uniform(.003,.017)
                arc = height+k*rng.uniform(.16,.64)
                for j in range(9):
                    t = j/8
                    v = start-length*t*.78
                    a = -salon['seam'](cut,0,v)+side*(.017+.006*k+bank*t)
                    (x,y,z),_,_ = salon['trim'](cut,a,v)
                    normal = unit((x,max(0,y-1598)*1.27,z-10))
                    rise = arc*sin(pi*t)**.75-2.37-1.66*t*t
                    path.append(tuple(q+rise*n for q,n in zip((x,y,z),normal)))
                yield relax(path),rng.uniform(.107,.171),rng.uniform(.81,2.16)


def nape(cut,temple):
    """Short hairs along the neck-side turn behind each ear.
    Their leading ends cross the rim diagonally as it tucks in.
    The long pageboy already extends down to the collar."""
    if cut==2:
        return
    rng = Random(198632+141*cut)
    for side in (-1,1):
        for j in range(15):
            # Pack the leading groups more closely, as short hairs
            # descending from the comb just behind the helix.
            a = 1.67+.62*(j/14)**1.36+rng.uniform(-.013,.013)
            # Space the trailing groups more widely as the hair turns
            # under the occiput. A few should catch the light against
            # the skin at the break between the neck and the collar.
            trail = ease((j-7)/8)
            a += .42*trail
            length = rng.uniform(12,26)
            rake = rng.uniform(1.6,7.7)
            for k in (-1,0,1):
                angle = side*(a+.007*k)
                reach = length*rng.uniform(.78,1.08)*(1+.58*trail)
                offset = rake+rng.uniform(-1.4,1.4)
                path = []
                for i in range(9):
                    t=i/8
                    u = .195-.147*t
                    (x,y,z),_,_ = salon['trim'](cut,angle,u)
                    x += side*(4.1*sin(pi*t)-3.5*(1-ease(t/.41)))
                    y -= reach*t*t
                    z += offset*t*t
                    if j>=8:
                        # The edge frays into curved bundles of three.
                        # Keep a small stagger as they curl at the tip.
                        x += side*t*t*(4.7*trail+1.36*k)
                        z -= (6.4+1.4*k)*t*t*trail
                    if j<8:
                        # Turn into the shadow behind the ear. Keep
                        # strand tips clear of the canal and ear rim.
                        z = min(z,-2.8+1.8*sin(pi*t))
                        x += (temple(y,z,side)+side*(1.7+.59*k)-x)*ease((t-.45)/.55)
                    path.append((x,y,z))
                yield relax(path),rng.uniform(.153,.285),rng.uniform(.42,1.45)


def ring_row(mesh,n,j,column):
    """Continuous lane across a ring of the foundation or pinned roll."""
    def pick(x):
        i = floor(x)
        return mix(mesh.xyz[n*j+i%n],mesh.xyz[n*j+(i+1)%n],x-i)
    return pick(column-.5),pick(column),pick(column+.5)


def parting(cut,rng):
    # Follow the two banks of the recessed scalp part, forking outwards
    # from the crown towards the forehead. Avoid bridging the recess.
    mesh = salon['base'](cut)
    n = salon['N']
    for side in (-1,1):
        for i in range(5):
            spread = (.065+.084*i)*rng.uniform(.92,1.11)
            rows = []
            for j,t in reversed(list(enumerate(salon['LEVELS']))[2:]):
                a = -salon['seam'](cut,0,t)+side*(.04+spread*(1-t))
                rows.append(ring_row(mesh,n,j,n*(.5+a/(2*pi))))
            yield from tuft(rows,rng,cut,0,rng.uniform(.0,.18),rng.uniform(.71,.98),
                            rng.uniform(.65,1.55),fine=True)


def chignon(rng):
    mesh = salon['bun']()
    n = sum(uv[1]==1 for uv in mesh.pattern)
    for i in range(10):
        # Only the outer half of the roll projects behind the head.
        a = (i-4.5+rng.uniform(-.34,.34))*n/19
        rows = [ring_row(mesh,n,j,a+.54*sin(j*.32+i)) for j in range(17,0,-1)]
        yield from tuft(rows,rng,3,0,rng.uniform(.0,.27),rng.uniform(.70,.98),
                        rng.uniform(.41,1.12))


def veil(cut):
    """Fine hairs crossing the shoulders of the low sweeping locks.
    Follow the actual comb through the bend, then split into three
    unequal tips. All distances below are millimetres."""
    rng=Random(860823+41*cut)
    banks=[]
    for outer in (True,False):
        for rows in locks(cut,False,outer):
            x,y,z=rows[-1][1]
            if y>1622:
                continue
            # Concentrate the extra fibres just above the temple
            # and along the silhouette. Stagger adjacent groups.
            rank=rng.random()+.48*outer+.34*(z>0)+.42*(abs(x)>54)
            banks.append((rank,rows))
    for _,rows in sorted(banks,key=lambda pair:-pair[0])[:44]:
        side=rng.choice((-1,1))
        x,y,z=rows[-1][1]
        long=cut==2 and y<1540
        rake=side*rng.uniform(2.1,5.9)
        length=rng.uniform(39,71) if long else rng.uniform(26,49)
        height=rng.uniform(1.5,4.6)
        phase=rng.uniform(0,2*pi)
        for k in (-1,0,1):
            lane=side*(.34+.22*k+rng.uniform(-.07,.07))
            track=course(rows,lane)
            total=track[0][-1]
            # Keep the root below the surface of the lock. The tip
            # picks up a little extra length where it lifts clear.
            start=max(.21,1-length*rng.uniform(.83,1.18)/total)
            stop=1+rng.uniform(-3.2,6.6)/total
            reach=rake+k*rng.uniform(.63,2.26)
            lift=height+rng.uniform(-.47,.77)
            path=[]
            for i in range(9):
                t=i/8
                p,across,_=position(track,start+(stop-start)*t)
                normal=unit((p[0],max(0,p[1]-1598),p[2]-10))
                height_at=lift*sin(pi*t)+2.1*t*t-2.7*(1-ease(t/.43))
                swing=reach*(.35*sin(pi*t)-t*t)+.97*sin(phase+5.4*t)*t
                x,h,z=(q+a*swing+n*height_at for q,a,n in zip(p,across,normal))
                # Tuck the high root under the main wave. Avoid
                # routing a loose tip over the wearer's cheek.
                if cut==2 and h<1559 and z>62:
                    z-=ease((1559-h)/23)*(z-62)
                path.append((x,h,z))
            # Fair the corners where the short lock crosses the
            # underlying wave. Keep both end positions unchanged.
            for _ in range(2):
                path=[path[0]]+[mix(b,mix(a,c,.5),.56)
                      for a,b,c in zip(path,path[1:],path[2:])]+[path[-1]]
            if max(p[1] for p in path)>1638:
                # The upper part is buried in the crown. Follow
                # the low bank only, retaining the tapered tip.
                path=[(x,min(h,1638-8*(1-t/8)),z) for t,(x,h,z) in enumerate(path)]
            width=rng.uniform(.16,.24) if k==0 else rng.uniform(.11,.18)
            tone=rng.uniform(1.33,2.38) if k==1 else rng.uniform(.49,1.18)
            yield path,width,tone


def guides(cut,temple):
    """Yield (root-to-tip points, widest full width in mm, linear tone)."""
    rng = Random(198601+cut*3929)
    fly = Random(198615+cut*2351)
    for rows in locks(cut,False):
        x,_,z = rows[-1][1]
        near = abs(atan2(x,z-10)) < 1.27
        side = rng.choice((-1,1))
        # An uneven sheen on the raised spine, a shorter arc on the
        # lower bank and fine ends fanning out along the front wave.
        yield from tuft(rows,rng,cut,side*rng.uniform(.01,.19),
                        rng.uniform(.03,.21),rng.uniform(.71,.99),rng.uniform(.34,.91))
        yield from tuft(rows,rng,cut,-side*rng.uniform(.31,.81),
                        rng.uniform(.18,.43),rng.uniform(.63,.96),rng.uniform(.39,1.01))
        if near:
            loose = rng.random()<.48
            yield from tuft(rows,rng,cut,side*rng.uniform(.37,.82),rng.uniform(.38,.61),
                            1 if loose else rng.uniform(.85,.99),rng.uniform(.51,1.35),
                            loose=loose,fine=True)
        yield from feather(rows,fly,4 if near else 2)
    for rows in locks(cut,True):
        x,_,z = rows[-1][1]
        # The shorter guides at the crown are loops with both ends
        # tucked in. Separate their apex slightly from the groom.
        loop = len(rows)==7
        near = abs(atan2(x,z-10)) < 1.52
        yield from tuft(rows,rng,cut,rng.uniform(-.62,.62),rng.uniform(.02,.26),
                        .97 if loop else 1,rng.uniform(.61,1.88),
                        fine=True,loose=not loop,pair=near and not loop)
    # Fine hairs leave the lifted outer locks in small, loose pairs.
    outer = Random(121986+193*cut)
    for rows in locks(cut,False,outer=True):
        yield from tuft(rows,outer,cut,outer.uniform(-.61,.61),.09,1.,.79,loose=True)
    yield from parting(cut,rng)
    yield from edge_hairs(cut,fly)
    yield from undercoat(cut)
    yield from return_curls(cut)
    yield from loosened(cut)
    yield from sideburns(cut,temple)
    yield from new_growth(cut)
    yield from nape(cut,temple)
    yield from veil(cut)
    if cut==3:
        yield from chignon(rng)


def strands(cut,temple):
    # Keep the wisps out of the moving brow. The shortest shoots
    # can double back where the part dips deeply into the crown.
    # Ease those few kinks into the chord, preserving both ends.
    for path,width,tone in guides(cut,temple):
        curve=[]
        for x,y,z in path:
            if abs(x)<54 and z>49 and y<1605:
                y = 1599+.5*(y-1599+sqrt((y-1599)**2+3))
            curve.append((x,y,z))
        if max(y for x,y,z in curve)>1638:
            for _ in range(14):
                changed=False
                for i in range(1,len(curve)-1):
                    a,b,c=curve[i-1:i+2]
                    if b[1]<1638:
                        continue
                    u,v=dist(a,b),dist(b,c)
                    if dist(a,c)**2 < u*u+v*v+1.93*u*v:
                        curve[i]=mix(b,mix(a,c,.5),.61)
                        changed=True
                if not changed:
                    break
        yield curve,width,tone
