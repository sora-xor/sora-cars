# Driving model

Local practice and story races, on the Arcade circuits and the 1986 street
routes, run on a rigid-body car model in `src/game/drive/`. Live and staked
races keep the native RaceV1 relation, because consensus, proofs and
settlement are built on it. `?physics=native` restores the earlier local
arithmetic (RaceV1 for the Arcade, the native street draft graph for the
street routes) for comparison. Old RaceV1, garage and street v1 replays still
play on the model they were recorded with.

## Why

The earlier local models moved cars along the road with fixed speed losses:
a tree cost 600 mm/tick, a car contact removed the colliding velocity
components outright, and the street draft stopped a car's travel on a square
wall hit. Contact therefore felt like hitting glue. The driving model instead
carries momentum through every contact and lets damage, not an arbitrary
speed penalty, decide the cost of a crash.

## The car

One AE86-sized rear-drive coupe: 1,050 kg, 2.40 m wheelbase with 56% of the
weight on the front axle, 1,750 kg·m² yaw inertia and a 3.9 × 1.6 m collision
box, slightly inside the drawn body. Garage parts keep their meaning:
`vehicleSpec` turns each RaceV1-scaled tune field into a physical property
(acceleration into engine power, top speed into the rev limiter, boost top
speed into the boost limiter and boost power, corner load into tyre grip,
off-road loss into rail friction, contact and impact losses into toughness,
and so on; [garage-tech-tree.md](garage-tech-tree.md) has the table). The
stock tune gives exactly the stock car.

- **Tyres.** Each axle follows a combined-slip Pacejka curve (B 11, C 1.4):
  peak grip near 9° of slip and about 80% of it when sliding, shared with
  drive and braking forces in a friction circle. Normal loads include
  downforce and front-to-back load transfer, so braking loads the nose and
  power loads the tail. Rain, oil under each axle and the verge reduce grip.
  The grip level is deliberately sporty (μ 2.35 plus downforce) so the street
  races stay near their soundtracks.
- **Engine and brakes.** A power-limited rear drive with traction control
  (off while drifting), a rev limiter at the tune's top speed, a boost that
  adds power and raises the limiter, engine braking off the throttle, and
  front-biased brakes with ABS. Traction control and ABS give the pedals only
  the grip that cornering is not using (see "Pedals in a bend" below). The
  garage's launch traction stretches the rear tyres' grip for pulling the car
  forward below 160 km/h, as a friction ellipse: traction control keeps the
  same share of the longer reach, so the extra pull leaves cornering grip as it
  was. (When it raised traction control's limit instead, past about 8% the rear
  tyres had no grip left for cornering under power, and AI cars slid out of
  Hakone's bends: more traction made them slower.) Holding
  the brake at a standstill selects reverse, so a spun car can back out.
- **Steering.** A held key asks for a path curvature. The local player gets
  [a faster initial response and help settling the car](#the-player-drives).
  The base response below still applies to the AI and earlier replays.
  At speed, full lock uses the tyres' cornering limit. Keys are all
  or nothing, so how fast the wheel winds on is the keyboard's sensitivity: a
  third of a second to full lock at town speeds, about 0.6 s at 100 km/h and
  1.1 s at 250 km/h. Released, it is straight again in a twentieth of a second,
  so the car stops turning when the key comes up. A tap is a small correction
  and only a held key corners at the limit: on a straight at 120 km/h a 0.1 s
  tap turns the car half a degree, 0.3 s about 4.5° and 0.5 s 13°; at 250 km/h
  0.3°, 2.2° and 5.6°; a second held at 50 km/h turns it about 90°. When the
  wheel wound on in a fifth of a second, a 0.3 s press at 120 km/h turned the
  car 12° at nearly 4 g. Turning into a bend, the wheel winds on quickly to half
  again as far as the road itself turns over the next half second, and a tenth
  further (`roadWheel`), then slowly again; turning against the bend, it stays
  slow. With the slow wheel alone it reached a fast bend after the bend
  did: the garage's keyboard reference drivers ran wide into the rails at
  Tokyo's 160–200 km/h bends (twice the damage) and lost a second a race on
  the Harbor Run. Naive simulated keyboard players (0.2–0.27 s reactions,
  presses of at least 0.1 s, four styles, 24 races each) hit the rails 390–700
  times where they hit them 640–800 times with the quick wheel, slide for
  280–380 s where they slid for 790–1,020 s, and no longer retire (5–9 times
  each). The front wheels point where the front axle travels on that path,
  which is the body's sideslip plus the turn, and then a little further: the
  slip angle the front tyres need to carry their share of the corner on the
  current surface. Without that slip angle, full lock reached only a quarter of
  the car's grip at 250 km/h and every fast bend ran wide. Following the
  sideslip countersteers a slide automatically. The yaw-rate part of the front
  tyre's slip stays untouched, which keeps its natural damping.
- **Drift.** Holding drift lets the rear tyres go over a quarter of a second
  (to 60% of their grip, less with the garage's drift parts). The car then
  settles into a slide of 30–40° at full lock, scaled by how far the
  steering is turned, whatever the speed. On the throttle it turns a little
  tighter than a gripping car at 60–90 km/h and charges boost with the
  drift-charge parts, on any bend tighter than a kilometre's radius and more in
  tighter ones. Releasing the button lets the tyres bite again over the
  same quarter second, and the car straightens without whipping back the
  other way. Off the throttle a drift also drags the rear brakes.
- **Stability control.** Outside a drift, a capped yaw moment keeps yaw near
  the steering's request and sideslip small; a hard hit still spins the car.
  In a drift, and while the car gathers itself after one, it instead holds
  the slide the steering asks for and damps its swing.

**Pedals in a bend.** The cornering the car is doing (its speed times its yaw
rate) takes grip from each axle in proportion to the weight it carries.
Traction control gives the engine 92% of what is left of the rear tyres'
friction circle, and ABS gives the brakes 85% of what is left of the fronts'
and 70% of the rears', never less than 15% (power) or 25% (brakes) of an
axle's grip, so a car past the limit can still slow down. Cornering brake
control then caps the total: braking moves load off the rear axle, which is
holding the tail in the bend, so the brakes work only as hard as leaves the
rear tyres the load that cornering needs (at least 3 m/s²; a car already
sideways brakes with everything). In a straight line nothing changes.

Until 2026-11-13 the shares were fixed: 92% of the rear tyres for power and
85% of the fronts for braking, whatever the car was doing. Full throttle then
left the rear tyres 39% of their cornering grip, and the brake in a bend spun
the car. With an ace AI steering a 40 m bend at 90 km/h, 1.2 s of brake swung
the car 92° sideways; it now slows to 43 km/h within 0.2 m of its line and 7°
of sideslip. A lone ace AI slid (more than 4 m/s sideways) for 41 s of a
164 s race at Hakone, touched the rails 63 times and ran 2.9 m off its line
on average; it now slides for 1 s, touches them 21 times and stays within
1 m, and a club driver's 14 s of sliding and 22 touches became 0.1 s and 4.
The AI drivers paid for it in pace: they could no longer brake late into a bend
and slide through it, and their planner now brakes for it sooner (below). At
their earlier skill levels a lone club driver lost 3.8 s at Hakone (170.7 to
174.5 s), a pro 2.7 s and an ace 1.3 s, and up to 1.1 s on the faster courses,
while the keyboard reference drivers lost at most 1.3 s and, in a car that no
longer spun when bumped, shoved past them through traffic: a stock rookie
podiumed the story's opening night 98 times in 100, where it had 26 times. The
skill levels were raised to restore each level's Hakone pace (`DRIVER_SKILLS`:
club 0.87, pro 0.92 and ace 0.95 of the tyres' cornering limit, from 0.82,
0.88 and 0.93), which leaves a stock rookie 29% of opening-night podiums.

Integration runs four 120 Hz substeps per 30 Hz tick in road (Frenet)
coordinates: progress, lateral offset and heading relative to the road, using
the same stations the 3D world draws, so cars appear exactly where they are.

**Hills.** Gravity acts along the road's grade. The street routes take it from
their compiled heights; the Arcade courses from the real roads they are set on
(`src/game/arcade-geography.ts`; Midnight Circuit climbs 320 m up Route 1 at up
to 9%, Sakura Pass 175 m). Live races run RaceV1 on the same road's bends
(`docs/live-races-real-roads.md`); its integer arithmetic has no heights.

**Real bends.** Since 2026-11-11 a local Arcade race runs on its real road's
plan: one stretch of road (`topology: 'sprint'`) from 100 m before the start
line to the end of the run-off, with a heading every 5 m (Hakone turns 4,416°,
down to a 15 m radius at the Ōhiradai hairpin). Its three laps are distances
along it, its grid stands behind the line on the lead-in, and it may run five
minutes (`ARCADE_REAL_MAX_TICKS`): eight stock cars take 2:44–2:56 at Hakone,
2:26–2:36 in Yokohama and 1:23–1:29 at Nikkō, against 1:14–1:43 on the old
twelve-cell bends. RaceV1's weather schedule carries on past its 8,100 ticks
(`arcadeEnvironmentAt`). The 3D world draws the course the race runs on
(`courseDrawing`): each 5 m interval of the model is an arc of constant
curvature, split for drawing wherever it turns more than 2°. RaceV1, whose
rules Iroha's native reference and proofs mirror, now runs the same roads: a
bend coefficient every 5 m of the unrolled road, pushing cars outward by the
bend's centripetal effect, rails at ±6.52 m and an 8,100-tick limit
(`docs/live-races-real-roads.md`).

**Road widths.** All five Street routes and all three Arcade roads in local practice and story use
[reconstructed 1986 cross-sections](../world/research/road-widths-1986.md).
The kerbs taper between sections. Cars, AI, rails and roadside objects use the
same widths as the road mesh. Lane markings follow the running lanes inside
the shoulders, leaving space for central strips and the Keishin tracks. These
strips remain driveable during a race. New grids start in the innermost lanes
where marked. The course stays the same for stock cars, upgraded cars and
story opponents. Live and native physics keep their original widths.

## The player drives

In local practice and story, the first 16% of steering travel responds quickly
even on a straight. The left stick scales the steering response and maximum
travel over the range outside its 20% dead zone. Keyboard, touch and D-pad
steering take precedence over the stick and request full travel.

Full steering on a straight requests about 3.5 m/s across the road. The wheel
looks a quarter second ahead at the bend and allows for acceleration while it
unwinds. If the car is already moving across the road faster than requested,
the wheel countersteers just enough to slow that motion. Easing the stick back
reduces the requested speed. A light nudge on its own produces only a small
correction. A held press can still reach full lock in a hairpin.

On release, the wheel briefly countersteers based on the direction the car
is moving. Pressing the opposite way can correct the slide sooner. This
assistance fades in bends and at walking speed. The 1.25 seconds of
correction count down at full rate above 10 m/s, more slowly below that,
and pause below 2 m/s. This preserves the correction across a stop.

A lighter stick input leaves the previous turn's recovery on its original
timer. While the two overlap, the wheel uses the stronger correction.
The bend allowance scales with stick travel, and a nudge towards the
outside of a bend cannot restart an inward correction when the car is
already moving out faster than requested. Selecting reverse clears recovery.
Holding drift or driving over oil suspends the correction. It resumes as the
rear tyres regain grip or the car clears the patch.
The driver still chooses the line and when to brake.

On a dry straight under full throttle from 30 km/h, a one-second press
left the car moving across the road at 0.04 m/s one second after release,
down from 2.31 m/s with the first digital assist. From 120 km/h, a 0.3 s
press moved the car 0.64 m by one second after release. A 0.2 s tap in
the opposite direction cut that to 0.41 m.

### Earlier steering changes

Originally, a held key turned the car until the driver steered it back by the
same amount. On 2026-11-12 the user
said the handling was "too hard… the car just feels out of control and crashing
everywhere". In eight-car races at Hakone the garage's reference keyboard
drivers, who brake for every bend to within 5%, then touched the rails 170–190
times a race (28–43 times above 6 m/s); a driver who misjudged bends by 30%
wrecked two races in three. With the new pedals they touch them 160–190 times,
about 40% fewer of them above 6 m/s, with a third less damage, and the driver
who misjudged bends by 30% finished all three races; held for half a second at
100 km/h a key still swings the nose 19°.

Where they hit the rails: in a bend, having turned in late. At the moment of
contact the key had been held toward the bend for 0.4–0.5 s and the wheel was at
0.85 of full lock, nearly twice what the bend needed, with the car still
pointing 10° toward the outside; only 4–15 contacts a race came from arriving
too fast for the bend. Then, coming off the outside rail with the wheel still
turned, the car crossed the road to the other rail. A glancing rail contact
itself leaves the car running parallel to the rail. So on 2026-11-13 the wheel
was made to straighten in a twentieth of a second instead of a sixth when the
key comes up, and to wind on quickly into a bend to half again as far as the
road turns, plus a tenth, instead of exactly as far. Keyboard drivers who steer
by what they see, without knowing how the wheel winds on (bang-bang keys, a
0.2 s or 0.27 s reaction; four races each on the old steering and six on the
new, on Hakone and Yokohama, counted per kilometre):

| Driver | Rail contacts | Crossings to the other rail | Hard hits | Damage |
| --- | --- | --- | --- | --- |
| New player, Hakone | 11.5 → 8.8 | 5.4 → 2.1 | 6.4 → 2.3 | 5.7 → 1.9 |
| Slow new player, Hakone | 19.9 → 10.8 | 12.0 → 3.8 | 15.2 → 5.5 | 36.4 → 9.4 |
| New player, Yokohama | 7.4 → 3.5 | 4.0 → 0.9 | 3.2 → 1.0 | 3.5 → 0.6 |
| Slow new player, Yokohama | 15.7 → 5.9 | 11.9 → 2.6 | 11.2 → 2.3 | 18.4 → 2.8 |

The slow new player wrecked in every race before and now finishes all six at
Yokohama and four of six at Hakone; the new player finishes 8–14 s sooner. The reference
rookie and regular, who already steer knowing how the wheel winds on, barely
change. A single press turns the car slightly less than before, because the
wheel no longer keeps turning it while it straightens. Unwinding more slowly
than a sixth of a second made all of them weave; the faster the wheel came
straight, the better every driver did. The AI drivers lose about 0.5 s a race.

### Keys at any frame rate (December 7, 2026)

The wheel turns the car by how long a key is held, so the keys have to reach
the race at their own times whatever the frame rate. Until this change the loop
read the live keys once per frame and gave every tick of that frame the same
answer: at 10 to 30 frames a second a tap between two frames never reached the
car (3 to 6 of 40 taps lost at every rate measured), a press was stretched or cut
to whole frames (the same tap turned the car half or twice as far), and practice
races were drawn one tick behind. The owner felt it as steering that was "very
strange and unresponsive" once frames ran slow.

`src/game/input-timeline.ts` now keeps each key, touch and gamepad change with
its event time. Each tick takes the keys held at its own middle; the newest tick
takes them when the frame runs; a tap no tick saw is owed one tick, in the order
pressed. `src/game/race-clock.ts` runs the ticks up to the one that holds the
present moment and the picture is drawn between the two newest ticks, so a press
shows in the next frame drawn. Local races keep real time down to 4 frames a
second (frames up to 0.25 s; live races keep the 0.1 s step). None of this
touches the simulation's arithmetic: a replay still stores one set of control
bits per tick, and the wheel's rates are unchanged.

Measured with `scripts/measure-input-latency.mjs` (real Chromium on the GPU
path, frame rates forced by blocking the main thread, keys sent through the
browser's input pipeline), before → after in practice races:

| Frames a second | Taps lost of 40 | Key handled → picture | Presses off by more than a tick |
|---|---|---|---|
| 60 | 3 → 0 | 38 → 15 ms | 4 → 3 |
| 30 | 4 → 0 | 41 → 9 ms | 5 → 1 |
| 20 | 6 → 0 | 62 → 13 ms | 11 → 1 |
| 15 | 5 → 0 | 82 → 16 ms | 13 → 0 |
| 10 | 6 → 0 | 124 → 25 ms | 29 → 1 |

Street practice lost up to 6 of 40 taps and now loses none. A gamepad has no
events and is still read once a frame.

## Racecraft, story fields and the race HUD

Until 2026-12-05 every AI driver was one of three pace tiers on rails: nobody
defended, nobody erred, the story's drivers raced alike, and a retry replayed
the same race. Measured with `scripts/gameplay-check.ts` (every story chapter as
the game sets it up, four seeds, four scripted naive keyboard players from
`tests/helpers/dec05-gameplay-drivers.ts`, the garage's rookie and regular
reference drivers and a pro AI in the player's seat; tables by
`scripts/gameplay-table.ts`), the street chapters were a wall: they raced the
practice field (two aces, three pros) whatever the story said, so no naive
player, rookie or regular podiumed Irohazaka, the first street race.

Racecraft (`DriveAI.control`). A car close behind, lined up and closing (or on
the bumper) puts the driver under pressure. The driver may then make one
defensive move to the inside of the next bend 30–150 m ahead, held until the
bend or until the attack is over, then at least three seconds before another;
never back and forth. It moves only while there is time and the attacker is
still in line: at least 8 m back, more than 1.2 s from contact, within 1.2 m of
its line, and not already leaning into that inside, which it concedes. There is
no block on a straight. The move leaves 1.2 m of usable road to the edge (an
earlier draft that went nearly to the edge overshot onto the verge at speed).
An attacker takes the inside of the next bend when both sides are open and
brakes a little later only once it overlaps the car it is passing. Once per bend
a driver may misjudge it, more often under pressure and the less composed it
is: braking late (planning for a fifth more braking than it can manage and up
to all of the tyres' grip), so it arrives too fast and runs wide, or lifting
early. Each
choice is a deterministic dice roll keyed by the race's seed, the driver, the
place on the road and the purpose, so a given seed always races the same race
(tests and the balance harness), while the game gives every race a fresh seed:
a retry is a different race. Replays are unaffected, because they record every
car's controls, not the AI's reasoning.

Personalities (`drivers.ts`) set how readily a driver defends and attacks, how
composed it is under pressure and how often it errs, by story name: Ren brave
on the way past and rattled with a car on his bumper, Mei patient and clean,
Daichi the latest braker and likeliest to run wide, Yui defending her line to
the last metre, Jun unflappable, Rei measured and clinical, Toru shutting every
door and almost never wrong; host clubs and local regulars a little bold.
Street story fields (`streetStoryField`) are fixed per chapter: two fast
drivers for the win (on Irohazaka the host clubs, a club regular and a pro; in
Act 2 pros, Rei and the taxi driver in Tokyo, both hosts in Aizu; in Act 3 Rei
and the host club's ace) and the five crew, who steer by eye (below). Nobody
slows down or speeds up for the player. (The first draft of 2026-12-05 rose
through the acts with planner-driven crew, from a novice tier at 0.80 of the
grip up to pros; see the tables below for why it changed the same day.)

Steering by eye (`DriverSkill.hands`, street crew only). Why naive keyboard
players finished last in every street chapter was pace, not wrecks: a steady
naive player alone on Irohazaka takes 379 s against the leaders' 250, because
bang-bang keys with a fifth of a second's lag make the car weave (yaw swinging
±0.5 rad, the car crossing ±3.5 m of road, 70 km/h on the straights where the
AI does 120), and the narrower and twistier the road the worse it gets: +45–55%
on Irohazaka and Nara, +20% on Aizu, +1–10% on Tokyo and Kyoto. No pace share
for planner-driven drivers fits all five roads, so the crew now drive the way a
naive player does: they see the car 5 ticks late, aim 0.9 s up the road (never
nearer than 14 m: nearer, at a crawl in the rain, the car slaloms lock to lock
for minutes and never gathers speed), press a key at 0.035 rad off the aim and
let go within 0.008 rad, keep to their own lane of the road rather than a racing
line (on the line they ground along the rails for 30–80 s a race), plan their
speed on the road's own curvature at 0.55 of the grip and 0.45 of the braking,
and never defend. After a quicker car has sat within 12 m behind for three
seconds they move to the far side of the road to wave it through (without that,
a naive player sat in the weaving crew train on Irohazaka's narrow road, picked
up 40–90 damage in contact and ran out of the 400 s limit: steady podiumed 1 of
8 races there, 6 of 8 with it). Their weaving costs them what it costs the
player, road by road, and their early braking a little more. Arcade skills have no `hands`, so
Arcade races are bit-identical (same JSON for every car on chapters 1, 3, 9 and
16, three players, two seeds).

Before (2026-12-04 AI and street fields) and after, objective met (podium; the
showdown also ahead of Toru), four seeds each:

| Player | Irohazaka | Tokyo | Aizu | Kyoto | Nara | All 17 races |
| --- | --- | --- | --- | --- | --- | --- |
| Rookie reference | 0% → 75% | 50% → 75% | 25% → 75% | 75% → 75% | 0% → 0% | 76% → 84% |
| Regular reference | 0% → 100% | 100% → 100% | 100% → 100% | 100% → 100% | 50% → 75% | 91% → 99% |
| Pro AI | 100% → 100% | 100% → 100% | 100% → 100% | 100% → 50% | 100% → 100% | 100% → 97% |

Across all chapters AI-on-AI overtakes rose from 18.2 to 21.8 a race, lead
changes from 3.4 to 3.5, and races finishing with P1 and P2 within a second
from 17% to 18%; AI hits above 6 m/s rose from 2.7 to 3.3, about five
mistakes and 27 defensive moves a race. (These lead-change counts include cars
coasting past the line after the flag, and the hit losses were measured from
the speed after the hit. The report was fixed on 5 December, when the script's
default chapter list was also extended to the finale. It has not been re-run
since.) (The first draft, which also blocked on
straights and moved across closer attackers, made 24 AI-on-AI overtakes and 56
defensive moves a race, but cut across cars already committed to the inside.)
AI pace changed, so `tests/fixtures/garage-balance.json` must be regenerated
(`npm run balance:garage`).

With that first draft of the street fields the naive scripted players still
podiumed no street chapter. With the crew steering by eye (street chapters
only; before = the first draft, after = the crew by eye, four seeds each,
objective met):

| Player | Irohazaka | Tokyo | Aizu | Kyoto | Nara |
| --- | --- | --- | --- | --- | --- |
| Steady naive | 0% → 100% | 0% → 100% | 0% → 100% | 0% → 100% | 0% → 25% |
| Brave naive | 0% → 75% | 0% → 100% | 0% → 100% | 0% → 100% | 0% → 50% |
| Twitchy naive | 0% → 0% | 0% → 0% | 0% → 0% | 0% → 50% | 0% → 0% |
| Slow naive | 0% → 0% | 0% → 0% | 0% → 0% | 0% → 0% | 0% → 0% |
| Rookie reference | 75% → 100% | 75% → 100% | 75% → 100% | 75% → 100% | 0% → 100% |
| Regular reference | 100% → 100% | 100% → 100% | 100% → 100% | 100% → 100% | 75% → 100% |
| Pro AI | 100% → 100% | 100% → 100% | 100% → 100% | 50% → 100% | 100% → 100% |

Over eight seeds steady podiums Irohazaka 6, Tokyo 8 and Nara 3 times, brave 7,
8 and 4. The slow and twitchy styles are held back by wrecks and the clock, not
by the field: on Irohazaka twitchy needs 406–426 s alone, over the 400 s limit,
and slow wrecks or times out; on Tokyo both wreck in most races (1 podium in 8
each); on Nara slow always wrecks. The pro AI still wins every street race, by
about 1.1–1.9 s on Tokyo and Kyoto, 5–7 s on Irohazaka and Aizu and 9 s on
Nara; the regular reference wins or loses by up to 3 s on Irohazaka, Kyoto and
Nara. First to last now spans 73–144 s, and AI hits above 6 m/s rose from 4 to
18 a race (41 on Nara): the crew touch the rails as naive players do.

The race HUD (`standings.ts`, drawn by `hud.ts` in both renderers, driving-model
races only) shows the time to the cars just ahead and behind with their names,
read as a timing screen reads them (when the car ahead passed the same spot), a
▲/▼ flash for two seconds when the player wins or loses a place, a FINAL LAP or
LAST KILOMETRE banner, the story chapter's goal with how it stands (the gap to
third place, to Toru in the showdown, or the margin when it is met), and a
slipstream tag. The corner cue (`cornerCue`) names the first bend the car could
not take at its present speed if the driver reacted a third of a second later
and braked at a keyboard driver's share of this car's own grip (0.85 in the
bend, 0.75 of the braking), with its damage and the rain, on the road's centre
line. The Arcade cue it replaces assumed 0.95 g, under half the stock car's grip
(85 km/h allowed on a 60 m bend the car takes at 135 km/h on 85% of its grip),
and said BRAKE → DRIFT almost everywhere; the street cue compared headings 42 m
apart. A scripted steady keyboard driver that brakes only when the cue says
BRAKE, on nine chapters, four seeds each:

| Braking by | Finished | s behind winner | Hard hits | Damage |
| --- | --- | --- | --- | --- |
| Its own eye (the tyres' real limit) | 35 / 36 | 24.3 | 16.6 | 41 |
| The new cue | 35 / 36 | 29.7 | 3.8 | 6 |
| The old Arcade cue | 32 / 36 | 70.2 | 2.0 | 1 |

Controllers rumble (`rumble.ts`, Settings › RUMBLE) with hits scaled by their
delta-v, a wreck, rail scrapes, the front tyres washing out or the tail letting
go when the player did not ask for a drift, the verge and a boost, read from the
race after each tick. Two seconds after the
player's flag the rest of the field races on to the line at once, as it already
did after a wreck, and the pause menu's restart keeps the story chapter.

## Contact

A crash is worked out from the shape of the cars, the speed they close at and
the energy the hit takes out of them (`impact.ts`, contact version 2, December
2026). Walls are the guard rails' faces, and breakaway signs and potted
saplings are light bodies on mountings that snap.

- **Shape.** A car is a box with rounded corners, less whatever has been crushed
  so far, so a car with a stove-in nose is shorter. Cars meet on the face they
  closed on during the step, not the one that overlaps least, so two that meet
  at 60 m/s each meet nose to nose.
- **Width.** A square hit is shared across the metal that meets, as two contact
  points solved together. It stops the car straight. An offset or angled hit
  meets less of the car and turns it.
- **Bounce.** Bodywork springs back from a nudge and folds in a crash, so the
  bounce falls as the closing speed `v` rises: `e / (1 + v / f)`, and none below
  1.5 m/s. Coulomb friction acts along the surfaces.
- **Energy.** A contact can turn or slow the cars but never add energy: a
  result that would is solved again without bounce, then without friction.

| Contact | Bounce `e` | `f` (m/s) | Friction | Notes |
| --- | --- | --- | --- | --- |
| Rail | 0.28 | 10 | 0.26 | Scraping wears the side panels in proportion to how hard the car leans on the rail |
| Car | 0.36 | 10 | 0.38 | Both cars exchange momentum and spin |
| Sign / sapling | 0.18 | 12 | 0.3 | 45 / 180 kg; the mounting absorbs 300 / 2,200 N·s and the prop flies off |

A rear-end shunt shoves the car ahead and slows the one behind; a glancing
rail hit deflects the car and costs a little speed; a square hit at speed is a
crash. Oil zones and breakaway props come from each route's catalog; Arcade
trees stand behind the rails.

The model is flat. Cars turn and slide but do not roll over, climb each other
or leave the ground, and wheels bend but do not come off.

## Damage

Damage comes from each impact's delta-v, the measure crash investigators use:
nothing below 6 m/s (22 km/h), then `0.5 x + 0.16 x²` points for the excess
`x`, times the car's toughness. A 10 m/s knock costs about 5 points, a 20 m/s
crash 38 and a 30 m/s one more than the car can take. A guardrail counts only
from 8 m/s (29 km/h, `RAIL_DAMAGE_FROM`): it steers a glancing car, and on the
Arcade courses' real roads a keyboard rookie brushes it some thirty times a
race, which at 6 m/s wrecked half the reference rookies' tuned cars at Hakone. A
rail also bends, and takes 40% of the folding (`RAIL_CRUSH_SHARE`), so a rail hit
counts as the slower hit on a rigid wall that would fold the car as far. Points
are shared between the front, rear, left and right zones by where the contact
landed.

### What a crash does to the car

Every hit above the damage threshold also works on the car itself (`parts.ts`):

- **Crush.** The energy lost in the hit folds metal at twelve stations, three to
  a side, by the linear law crash reconstruction uses: force per metre of width
  = yield + stiffness × depth. The same energy goes deeper through a post than
  through a wall, and further hits push the same place in further, each needing
  more energy than the last. A 56 km/h square hit on a rigid wall folds the nose
  by about half a metre. The ends stop at 0.62 m and the doors at 0.32 m; energy
  past that reaches the cabin and adds damage, one point for each 6 kJ.
- **Panels.** Each of the twelve panels (`CAR_PARTS` in `damage.ts`: number
  plates, bumpers, pop-up headlights, bonnet, boot lid, mirrors and doors) hangs
  on its own mounts. A hit wears the mounts near it, most in the direction they
  are weakest. At 55% a panel hangs loose; then the air, the verge and the rail
  work on it until it tears off. A loose bonnet lasts a second or two at
  150 km/h and stays put on a parked car. Grinding along a rail wears the mounts
  on that side too.
- **Suspension.** A hit beside a wheel bends it, most when it is pushed
  sideways. Bent wheels cost grip and the car pulls toward the worse front one.
- **Radiator.** A nose pushed back more than 0.12 m lets the coolant out, and the
  engine weakens as it drains: in 16 seconds at the deepest crush, half a minute
  at 0.4 m.

Crushed intakes still cost power at once, and missing or hanging panels add
drag. No effect costs more than it did in version 1, where each came straight
from the damage to one side of the car.

Brushing a wall is free because keyboard players brush them all the time. The
garage's keyboard reference drivers, braking for the street routes' bends but
misreading them by 7–15%, touch a wall 40–300 times a race. With the earlier
3 m/s threshold and `0.9 x + 0.12 x²` those touches wrecked the regular driver
in 7 street races of 10 and the rookie in 9. Now, over 15 races each (three on
every route, `scripts/drive-check.ts` with `PLAYER`), both drivers finish them
all. The rookie ends with 4.4 of 100 points on average and the regular with 2.0,
and neither loses a panel. The same races on contact version 1 left 8.1 and 4.9
points and a panel gone about every other race: its single contact point jolted
a car sliding along a rail harder than the rail does now.

At 100 points (`DAMAGE_LIMIT`) the car is **wrecked**: the
engine dies, the car slides to a stop, smokes and burns, stays solid for three
seconds and is then towed. A wrecked car is out of the race (大破 / WRECKED).
When the player is wrecked, the rest of the field races on and the results
follow. A head-on hit at about 30 m/s wrecks a car outright; light contact and
glancing rail hits only scuff it.

## Marshals

A car that gains no ground for five seconds (`RECOVERY_TICKS`) is set back on
the road by the marshals. That covers a car pinned against a rail or a wreck,
spun round, or driving the wrong way. The start allows five seconds more, so a
slow getaway is left alone. The marshals put the car down at rest, pointing up
the road, at the furthest point it reached and as near its own line as the
traffic allows; with no gap, they wait a tick. The HUD warns 逆走 / WRONG WAY
while the player's car points more than 100° off the road's direction. After
two seconds without progress it shows 立ち往生 / STUCK, counting down to the
marshals.

## Presentation

`car-damage.ts` draws the state above on any car body, in every picture. It
dents a copy of the car's own meshes to the crush depths, creases and dulls the
paint there, hangs loose panels from their hinges so they flap with speed, sets
bent wheels crooked and rocks the body on its springs when it is hit. An
undamaged car keeps its shared meshes. Dents are worked out over a few frames
so a crash does not stall the picture: all crashed cars share up to 4 ms a
frame, and each gets at least 512 vertices done. When the frames around it already
take more than 9 ms of main-thread time the share shrinks, down to 2 ms. In a
head-on crash the paint is then dented 2 or 3 frames after contact and the rest
after about 36, against 1 and 20 at the full share. The paint and the decals on it come first
on every car, then the loose and thrown panels, then the trim, and the cabin
last. A replay seek draws them all at once.

`crash-effects.ts` draws sparks at rail and car contacts, broken glass, smoke
from damaged engines, fire on wrecks and the broken panels and props. A torn-off
panel keeps its dents and falls as a rigid body: it tumbles, scrapes to a stop
and is knocked on by cars that run into it. Debris and glass are drawn only and
never touch the simulation. The detailed AE86 template sorts each body surface's triangles by panel
at load time, so a car with missing panels draws the remaining runs of the
same shared index as geometry groups, with no per-car GPU buffers. The HUD
shows a top-down damage diagram and a bar to the wreck limit. A hit above
9 m/s of delta-v (or a planter in an older recording) plays the heavy crash sound, lighter knocks the
metallic one. Both are existing voices: the released soundtrack pins the bytes
of `audio.ts`, so a change there needs the re-qualification recorded in
`soundtrack-verification.md`.

## Replays and determinism

Fixed steps, fixed order and only exact IEEE operations: `dmath.ts` provides
polynomial sine, cosine and arctangent instead of the engine-dependent
`Math` functions, so a replay re-executes bit-identically on any browser.
Arcade replays carry `rules: 'SoraDriveV1'` with every car's tune and every
tick's controls. The optional `periodWidths: true` selects reconstructed Arcade
widths independently of Harbor Run’s alignment revision. An absent flag keeps
the original 12 m width. The optional `steeringSlot` identifies the player's
car. Arcade records `steeringVersion: 4` for the current response. Version 3
keeps the earlier recovery that faded faster under light steering. Version 2
keeps the original analog handling. A slot alone uses the first digital
assist. Earlier recordings omit both fields. `contactVersion: 2` selects the
contacts above; a recording without it replays version 1, which keeps the single
contact point, fixed bounce and zone damage it was driven with.

New Street recordings use version 9 (`sora-cars.local-street-drive.v9`): the
version 4 road, steering version 4 and contact version 2. Street versions 5
through 8 use the same road and apply steering versions 1 through 4 respectively
to `playerSlot`; versions 1 through 8 all use contact version 1. In Arcade and Street,
all analog versions keep the six button bits. Partial stick travel
occupies the next eight bits in steps of 1/255, with values 1–254 allowed
only with a single steering direction. Full travel uses the ordinary button
alone. Other cars, earlier recordings and native races use six bits.

From version 4, local Street races
omit in-lane planters from the prop list before assigning bits in
the broken-object mask. Physics, contact feedback and both renderers use that
same ordered list. Scenery trees have their own [placement rules](../world/research/streetscape-1986.md).

Playback uses the original widths and grid for versions 1 and 2. Version 3
uses the reconstructed widths with the original obstacle order. Native play
and versions 1–3 keep their planter collisions, shown as small race markers.
Street verification re-executes the controls against the recorded outcome and
seeking restores one-second snapshots.

## Pace and limits

`npm run check:drive [-- route…]` races eight AI drivers on every
course using the same road profiles as local races.
It prints finishing times, contacts, wrecks, marshal recoveries and
stalls. `PLAYER=rookie` or `PLAYER=regular` (with `SEED=n`) puts one of the
garage's keyboard reference drivers in slot 3 instead and prints its place,
damage, lost panels and wall touches. It brakes for the bends it sees,
overrating their speed by 5% (rookie) or 3% (regular), reading them by the
HUD's corner cue; at the street routes' first tuning (15% and 7%) every
rookie wrecked on Hakone's real road within 5 km, and a regular in Act 3's
tuned car on every try. In the last run every car finished every course with no wreck,
recovery or stall. A lone AI car stays within about 0.5 m of its racing line
on average and finishes an Arcade race with almost no rail contact. On the Arcade
courses' real roads the club drivers, who never boost, are the slowest by 1–4 s. Tokyo (255–271 s
against its 255 s song) and Aizu (148–159 s, 161 s song) finish close to the
end of their songs; Kyoto (222–238 s, 209 s song) and Nara (190–204 s, 179 s
song) run 6–14% long. Irohazaka (239–255 s against its
187 s song) is slower than the earlier draft model, whose 3 g acceleration and
9 g braking made its twenty hairpins nearly free. Even near-perfect AI drivers
need about 236 s there. While the player races, a street song that ends plays
again from the top; once their race is over (the line, a wreck or the time
limit), it finishes its four-bar phrase and plays its own final eight bars once,
over the rest of the field and the results (`streetSongPosition` in
`src/game/street/soundtrack-clock.ts`). The tick, the race end and the time on
the results screen fix the song's position, so replay seeks land on the same
note. The driving model gives street races 12,000 ticks (400 s) so slower
drivers can still finish.

The AI follows a minimum-curvature racing line at a grip-limited speed with
pure pursuit steering and the same control bits a player presses. Its speed
is the fastest from which it can still slow for every bend within braking
reach (`reachSpeed` in `ai.ts`): braking shares
the tyres' grip with cornering and leaves the rear axle its load, as the
car's own ABS does, so a driver slows for a tightening bend before it rather
than at full force in the middle of it. Each tick it
presses the key whose wheel position after the tick lands nearest the steering
pure pursuit asks for, predicting the wheel as the race moves it: quickly into
a bend (`roadWheel`). When it predicted the slow rate there, it picked the
wrong key one tick in twenty-two, touched the inside rail of bends 11% more
often, and a pro or ace starting seventh in the practice fields finished 0.4
places lower. The keyboard reference drivers predict the wheel the same way,
though their deadband means it rarely changes a key for them. The AI moves
off the line for traffic, and back, at 8 m/s: away from a bend the wheel winds
on slowly at speed, and a sudden swerve overshot into the rails (instant moves
doubled the AI's rail contact at Harbor Run), while at 5 m/s a quicker car
stayed boxed in behind the pack. On the Arcade
courses' real roads the bends set the pace. Below about 170 km/h the stock car
is held by its rear tyres, not its engine, so on Hakone, where a pro spends
nine tenths of the race under 200 km/h, grip decides the time and power or
boost barely move it; at Nikkō the car spends 60% of the race at its rev
limiter, and Yokohama is in between. A burst's extra speed coasts down slowly,
so long bursts gain far more than short ones: club drivers never fire it, pro
drivers wait for 85% of a tank and ace drivers for 95%. A driver boosts past a
car once its own path is clear. An ace whose build has drift charge drifts
through a bend only where its front tyres alone could hold it: under power the
sliding tail holds almost nothing, and drifting the bends taken at the limit
lost more time than the boost won back (an ace with the drift parts was 1 s
slower at Hakone). The AI has not been calibrated against measured human lap
times. The
garage balance, and the race time each part card shows (`RACE_GAINS`), are
measured on this model with the AI and with keyboard reference drivers that
steer late, lift and brake when they run wide and keep their own boost habits;
see [garage-tech-tree.md](garage-tech-tree.md).
