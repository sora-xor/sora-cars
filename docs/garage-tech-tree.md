# Garage tech tree

Open **車庫 / Garage → 整備ノート / Tech tree** (`#/tuning`) to spend local
prize money on performance parts. The same notebook opens before every
Arcade story race. Choose a course to see the crew’s next pick.

| Course | First pick with ¥12,000 | What to look for next |
| --- | --- | --- |
| Hakone | Sport tyres for ¥12,000 | Coilovers and the touge setup help through the hairpins. |
| Yokohama | Roll cage for ¥5,100 | Save for tyres and the rally setup for wet corners. |
| Nikko | Boost controller for ¥6,900 | At Club Night, spend the remaining ¥5,100 on the cage. Then build toward high-rev spec for the straight. |

**Changed your mind?** Use **Undo purchase** to recover the full price
before leaving the notebook or starting a race. You can undo several buys,
newest first. The game saves each purchase immediately. Leaving or reloading
ends the chance to undo it.

**Save a setup for each road.** Once you own both options in a fork, use
**Swap & compare** to fit one, then **Save for this road**. For example,
save torque for Hakone and high-rev for Nikko. Changing course leaves the car
alone. **Fit saved** restores those choices for free, in practice or before
a story race. A saved setup remembers only the forks you could switch when
you saved it. **Update saved** adds new choices or replaces the old ones.
Clearing a setup leaves the car and purchased parts intact.

Practice and Arcade story share this car. [Live races and proofs](performance-classes.md)
always use equal performance.

## Where it applies

| Mode | Physics | Opponents |
| --- | --- | --- |
| Practice, 練習 | Your fitted parts | The selected practice field |
| Story, 物語 | Your fitted parts, set in the pre-race garage before each chapter's race | Crew in stock cars; Rei Sorashiro and Toru Amamiya tune up as the plot escalates |
| Either, with **全車ノーマル / EQUAL CARS** on | The stock car for everyone | Practice: the original stock practice grid. Story: the chapter's own drivers at their story skills, in stock cars |
| Live XOR races, spectating, Tokyo street run | Unchanged | Unchanged |

Practice and story races run on the rigid-body driving model
([driving-model.md](driving-model.md)), where `vehicleSpec` turns every tune
field into a property of the car (below), and save `SoraDriveV1` replays with
every car's tune. With `?physics=native` they run on RaceV1 instead: an
all-stock race on the native kernel, and a tuned one on
`src/game/tuned-engine.ts`, a parameterised copy of the RaceV1 step that
reproduces the native circuit tick for tick with `STOCK_TUNE` (checked on all
tracks and grid sizes by `tests/garage-tech.test.ts`). Those tuned races save a
separate `SoraGarageV1` replay that records every car's tune and the RaceV1
rules hash it was derived from. It re-simulates exactly, and it is never
accepted as a RaceV1 transcript. The balance below is measured on the driving
model only.

### How parts act on the driving model

Tune fields keep RaceV1's scale, so the garage's km/h and seconds read the same,
and `vehicleSpec(STOCK_TUNE)` is exactly the stock car: equal-car races and their
replays are unaffected by the garage.

| Fields | Driving model |
| --- | --- |
| `topSpeed`, `boostSpeed` | The rev limiter and the boost limiter (mm per tick × 0.03 = m/s). A bigger turbine also makes more boost power, as the cube of its top speed, because a burst rarely lasts long enough to reach the limiter. |
| `accel` | Engine power: 55% fixed, 45% scaled by the field. |
| `coast` | Engine braking with the throttle off, 120 N per point at the rear axle. Keyboard drivers lift whenever they head for the outside rail, the AI almost never, so the high-rev six (more) and the torque six (less) split them. |
| `boostCost`, `boostRecharge`, `boostKick` | Energy per tick out of 1,000; anti-lag adds 180 N of push per point while boosting. |
| `traction` | Low-speed pull: below 160 km/h the rear tyres' grip for pulling the car forward stretches by the field's share (traction / 120), a friction ellipse that leaves their cornering grip as it was. Below about 170 km/h the stock car is held by its rear tyres, not its engine, so on the real roads this is the acceleration that counts out of every corner. |
| `cornerLoad`, `dryDamping` | Tyre grip, 2% per point: cornering, braking and the launch alike. |
| `rainSteer`, `wetDamping`, `oilSteer` | Grip in rain and on oil, as shares of the dry road's. |
| `windLoad` | Crosswind push. |
| `steer`, `driftSteer` | Steering lock, and how far the rear lets go in a drift. |
| `offroadLoss` | Friction against the guard rails, as the square of the field's ratio to stock: Arcade rails stand just beyond the road edge, so leaving the road means scraping one. Beyond a street route's edge it is also the verge's drag. |
| `contactLoss`, `treeLoss`, `signLoss` | Toughness: damage per hit, 50% from car contact, 30% from rail and tree impacts, 20% from props. |
| `driftCharge` | Boost energy each tick of a drift through a bend, steering into it at more than 90 km/h: half a point per point of the field in a tight corner (380 m radius), scaled by the bend's curvature, up to double. |
| `draft` | The wind-tunnel body reduces drag and raises the limiter in another car’s wake. The car must travel at least 108 km/h, more than 4.5 m and less than 26 m behind, with under 1.6 m of lateral separation. |

## Story mode: the pre-race garage

Each Arcade chapter goes from opening cutscenes → **出走前の整備 / pre-race garage** → race →
victory or retry cutscene → results. Retries and the next chapter both pass
through the garage again. It is the tech tree with tonight's race on top
(`src/game/story-pit.ts`, view `pit`, not a URL of its own):

- **Course, weather, roadside and objective.** Weather and roadside objects are
  read from the native environment over a stock car's race on the real road.
  Hakone has rain for 25% of the race and a light crosswind, Yokohama 55% and a
  strong one, Nikko 25% and a gusty one.
- **A crew tip and pick.** Yui briefs Hakone, Daichi Yokohama and Jun Nikko (the
  player drives Aki's car). The pick is the next step of that course's plan,
  bought and fitted, or swapped in, with one click from the briefing. The detail
  panel opens on it, and the branches the tip names are highlighted in the tree.
  The pick quotes the seconds it saves on tonight's course; for a setup option
  that replaces the fitted one, the difference between the two (`pickGain`), and
  with equal cars nothing, because no part races.
- **今夜のセッティング / Tonight's setup.** Every setup fork with an option the
  player can reach: both options side by side with their seconds a race on
  tonight's course (`setupSheet`; losses in red, below zero), the better one
  marked 今夜はこちら / BEST TONIGHT when it is at least 0.3 s ahead, and one
  press to swap an owned option in (free) or buy and fit the other.
- **The cards show tonight’s estimated time gain.** A swap shows the difference
  from the fitted part when both measurements cover the same driving styles.
- **Tonight's grid.** Rei's and Toru's build sheets: value and style, every
  fitted part with the ones new since their last race flagged 新 / NEW, and the
  crew's read (`rivalRead`): whether their setup options suit tonight's road,
  how they use the boost (club drivers never do; Toru turns pro for the
  showdown), and where to beat them. The five crew cars are always stock. With
  equal cars on, every car reads stock and there is no read; Rei and Toru still
  race at the chapter's skill (`garageRace` in `src/game/garage-grid.ts` builds
  the grid for the race, the briefing and the balance tests alike).
- **出走する / START THE RACE** continues the chapter. Leaving through the
  navigation drops the chapter.

After a story race the prize box says the money can be spent in the next
pre-race garage, instead of linking away to the tech tree page.

### Course plans

Each course has a purchase order in `COURSE_TIPS[track].plan`. The crew first
looks through the whole plan for useful free swaps in storage. When the car is
set up for the road, the crew shows the first missing purchase and how much
more to save if needed. Equal Cars pauses these recommendations.
The plans are checked against story races
(`tests/story-pit-balance.test.ts`). On Hakone's and Yokohama's first nights
(IDs 0 and 1), a rookie on the crew's picks arrives with the car and money story
mode gives them after clearing every earlier chapter on the first try, in 2nd
place or with clean wins (`PLAN_VISITS`). Whatever the plan buys there must meet
the objective within five points as often as any other use of the money:
buying nothing, buying any one part on offer, or stopping the plan early. Every
option is raced over the same 256 seeds.
`npm run balance:garage` prints every option's rate, and, for comparison, the
best clear-road time per yen from a stock car.

| Course | Crew | Opening of the plan |
| --- | --- | --- |
| Hakone | Yui | Sport tyres → roll cage → coilovers → bumpers → steel armour → touge setup → … torque spec |
| Yokohama | Daichi | Roll cage → tyres → intake → boost controller → coilovers → bumpers → armour → rally setup → … torque spec |
| Nikko | Jun | Boost controller → intake → roll cage → tyres → intercooler → cams → high-rev spec → coilovers → … touge setup → big turbine |

On Hakone’s first night Yui’s sport tyres earned a podium in **227 of 256**
rookie runs. The roll cage earned 134, intake 52, boost controller 45 and
saving the money 53. Rookies arrived in Yokohama on those tyres. They cleared
255 of 256 first attempts with Daichi’s roll cage and intake, 253 with just
the cage, and 254 with no further purchase.

On Nikko, fitting the big turbine after the touge setup cut the regular
driver’s average deficit in the finale from 2.38 s to 1.34 s when the plan was
chosen (with the new impacts it is 2.28 s). Buying a twin turbo before the
suspension gained time on the first Nikko race in Act 3, but cost more time on
the return to Hakone. The plan keeps the suspension first. Hakone and Yokohama
both leave anti-lag until last.

Since the Arcade courses moved onto their real roads (November 2026) the plans
follow what each road rewards. Hakone's bends are taken at the tyres' limit, and
below about 170 km/h the stock car is held by its rear tyres, not its engine, so
grip and low-speed pull are the time there. On Nikkō's long straight the car
runs flat out for 60% of the race, so boost and top speed are. Yokohama is wet
for 55% of the race in a strong crosswind. Since December 2026 the engine and
chassis setup options are each built for one of those roads (below), and each
plan takes its own road's options: torque spec and touge setup for Hakone, the
rally setup for Yokohama, the high-rev spec for Nikko. All three buy the cheap
grip and body parts early and the steel armour, which saves the story's rookies
and regulars, who scrape the rails, the most. What separates a regular on the
crew's picks, who beats Rei in Act 3, from a casual one, who does not, is the
right option on the right night.

On the earlier level circuits the plans bought intake and boost first, because
a harbor pack rewarded top speed and the tyres' launch traction ran a rookie
into the car ahead at the start (see this file's history).

Owning the other option no longer settles a fork by itself (December 2026). The
pick still asks for tonight's road's option when it serves the same drivers and
saves at least 0.3 s a race more here than the option the car owns, so a player
with the high-rev spec is offered the torque spec on Hakone, to own both and
re-fit per road. Otherwise the player's choice stands and the plan moves on: the
lightweight body is not swapped for Yui's armour (different drivers), a big
turbine is not doubled by a twin on Hakone, and on Nikko a rally setup owner is
not sold Jun's touge setup (neither is built for that road). The button tells you what happens to a second option.
**Buy & store** in the tree or a practice goal keeps the current setup.
**Buy & fit** on the comparison sheet, crew pick or pre-race goal switches
to the new part. Both choices let you swap later for free. Equal Cars pauses
purchases and swaps while you browse. You can still undo a purchase from
the same visit.

## The tree

Four branches, each with two linear tiers, a tier III **setup fork** and a tier
IV capstone. You may own both fork options and swap them for free between races.
The first option bought is fitted. While it is, the other option's button reads
購入して保管 / BUY & STORE instead of 購入して装着 / BUY & FIT, and buying it puts
it into storage. Every capstone needs a part from another branch.

| Branch (crew) | I | II | III (fork) | IV |
| --- | --- | --- | --- | --- |
| エンジン ENGINE (Aki) | Intake & exhaust ¥6.9k | Cams & ported head ¥15k | High-rev spec ¥18k (Nikko) / Torque spec ¥30k (Hakone) | Full-tune engine ¥66k (+ Intercooler) |
| ターボ TURBO (Jun) | Boost controller ¥6.9k | Intercooler ¥9k | Big turbine ¥20k / Twin turbo ¥20k | Anti-lag ¥58k (+ Cams) |
| 足回り CHASSIS (Daichi) | Sport tyres ¥12k | Coilovers ¥22k | Touge setup ¥34k (Hakone) / Rally setup ¥36k (Yokohama) | Mechanical LSD ¥84k (+ Boost controller) |
| ボディ BODY (Yui) | Roll cage ¥5.1k | Reinforced bumpers ¥7.3k | Lightweight ¥42k / Steel armor ¥25k | Wind-tunnel body ¥75k (+ Coilovers) |

The engine names fit every body the tree serves (four-cylinder TENKU 86, the
rotary and the sixes), so the engine fork is a *spec*, not a cylinder count. The
boost controller is a manual bleed valve read off a boost gauge, as street cars
had in 1986.

**Road setups (December 2026).** The engine and chassis forks are road choices
(`TechNode.road`, shown as a 箱根向き / FOR HAKONE chip). Each option saves at
least 0.3 s a race more than the other on its own road, and loses at least as
much to it somewhere else (`tests/garage-balance.test.ts`):

| Option | Effect | Hakone | Yokohama | Nikko |
| --- | --- | --- | --- | --- |
| High-rev spec | +96 top speed, −2 accel, less engine braking, more rail scrape | −0.3 s | 0.7 s | **0.9 s** |
| Torque spec | −60 top speed, +10 accel, +12 low-speed pull, less rail scrape | **2.1 s** | 1.8 s | 0.1 s |
| Touge setup | dry grip, drift charge and steering, no extra wet grip | **3.5 s** | 2.0 s | 0.5 s |
| Rally setup | rain grip, −20 rail scrape, −4 crosswind, +6 low-speed pull | 3.0 s | **3.1 s** | 0.8 s |

These are the card estimates from `src/game/garage-race-gains.json`, averaged
across five reference drivers. Each measures one part added to its prerequisites.
A swap from high-rev to torque saves an estimated 2.4 s on Hakone and costs
0.8 s on Nikko. The turbo fork depends on how the driver boosts. The big turbine
pulls harder and longer and refills more slowly. The twin turbo kicks in as
soon as the driver presses boost and refills quickly. Lightweight rewards
clean driving and steel armour helps with recovery after contact.

Buying one option at each fork and all four capstones costs ¥464,200–¥495,200. Buying all 20 parts costs ¥592,200. Effects are in
`TECH_NODES` (`src/game/garage-tech.ts`), and each part carries a `bestFor` tag
that the page shows beside its measured seconds a race ("FOR DRIFTERS"). The
balance tests hold each tag to its promise. Prices follow what each part is
worth on the real roads, tier by tier: grip costs the most, because it pays on
every bend, and boost the least, because it only pays where the car runs flat
out.

Four garage-only mechanics are zero at stock, so RaceV1 never sees them:

- **Drift charge** (Touge, LSD): holding a drift through a bend while steering
  *into* it at speed refills the turbo, more in tighter bends. Steering out of
  the bend charges nothing, so wiggling the wheel does not pay. Ace drivers with
  these parts drift through every bend.
- **Slipstream** (Wind-tunnel body). Every car gets some help in another car’s
  wake. The body further reduces drag and raises the speed cap.
- **Boost kick** (twin turbo, anti-lag): extra push while boosting, so short
  bursts reach boost speed sooner.
- **Traction** (torque spec, full-tune engine, tyres, rally, LSD, cage, bumpers,
  armour): low-speed pull below 160 km/h, out of every corner, without costing
  cornering grip.

The race HUD shows ドリフト充電 / DRIFT CHARGE and スリップストリーム /
SLIPSTREAM chips while those mechanics are working. The wind-tunnel chip
follows the driving model’s wake flag. Drift charge counts only extra energy
that fits in the tank, including charge gained during a boost. The results
show the amount gained as a percentage of a tank and the time spent drafting
when those parts were active.

### Reading a part

Choose a practice course at the top of the notebook to see the crew’s pick,
each card’s estimate and the field’s first-place purse. The selection is
shared with the home screen. Open the field list to compare the value of
your fitted parts with each unlocked grid, see first and eighth prizes
and check the clean bonus or unlock conditions. Stored parts stay out of
the comparison. Start practice from the notebook when ready.

Each card shows what the part does at a glance. Arrows rate it on the garage's
six car stats (最高速 top speed, 加速 acceleration, ブースト boost, グリップ grip,
雨・横風 rain & wind, and 耐久 toughness). A chip names any special mechanic it
adds, trade-offs show in red, and a setup option names its road. The arrows come
from the part's change on the stat bars' stock-to-finished scale
(`src/game/part-effects.ts`). On a swap, the chips show the net change from
the other option, including any lost low-speed pull and wind resistance.
Locked cards keep their price beside 未解放.

Selecting a part opens its detail panel.

- **Race time.** Each estimate shows the average seconds saved on that road
  for the drivers the part serves. Red marks a loss. Use Compare to see the
  other setup. Swaps compare against the fitted option, except for the body
  fork where the measurements cover different driving styles.
- **Project cost.** The bill includes every missing part. For example, the
  ¥84,000 mechanical LSD costs ¥158,900 from an empty garage via touge, or
  ¥160,900 via rally. The tree marks the prerequisites for the selected route.
  The preview includes their effects. The time estimate covers the last part alone.
- **Saving for a part.** Pin a route through the fork or use SAVE UP FOR THIS
  on a single part. The goal survives a reload and appears in the pre-race
  briefing. Progress counts money in the garage plus parts already bought
  for that route. Owning both fork options counts the cheaper qualifying
  route once. Free swaps leave progress unchanged. Each purchase needs a
  separate click. Either setup satisfies its fork, and buying the goal
  clears the pin.
- **Paying for the next part.** If nothing on the route is affordable,
  practice shows the cheapest unlocked step and a finish that would fund it.
  For example, a ¥6,900 gap at Hakone Club Night takes a top-two finish or
  third with two clean sectors (¥6,300 + ¥900). At Nikko it takes two wins
  or one win with all four sectors clean. For multiple wins, the target
  counts clean sectors across those races. Tap the target to compare the
  required finish in every unlocked field. If you have no pin, the field list
  shows the shortfall for the crew’s next recommendation instead.
- **On your car.** The panel shows each change from your current
  car to the car with the part fitted (or without it, for a fitted part): km/h,
  seconds of boost, engine power, tyre, rain and oil grip, rail scrape and damage
  per hit as percentages. Fields the model folds into one quantity (the three
  impact losses into damage per hit, the two rain fields into rain grip) share a
  line. A fork option also lists what the other option takes with it, so a swap
  shows its trade-offs.
- **Stat bars.** Green shows gains and striped red shows losses. The readings
  include low-speed pull, dry and wet grip, and boost duration and refill time
  measured in whole simulation ticks.

## Parts in 3D

Every part spins in 3D: an icon on its card, a turntable in the detail panel
(drag it to spin), and the crew's pick in the pre-race garage. Buying or swapping
a part in flashes it, rings the deck, throws sparks and stamps 装着！ / FITTED!.
A fork option bought into storage gets none of that; it shows 保管中 / IN STORAGE.

- `src/game/three/part-models.ts` builds the 20 models from primitives, so nothing
  extra downloads. Each carries the exact SORA emblem once, centred on its main
  face. Some parts move: the compressor wheels, the camshafts, the boost gauge's
  needle, the anti-lag flame and the LSD's ring gear.
- `src/ui/part-viewer.ts` draws every part canvas with one offscreen WebGL
  renderer. With the pixel finish (the default) each part is supersampled 4×4,
  resolved to one art pixel per 2 CSS pixels, matched to the cutscene palette in
  OKLab and outlined in the cutscene ink, like the race's pixel-art renderer. With
  the finish off, parts render smooth at display resolution.
- The lighting follows the cutscenes: an amber key, a violet rim and a cool fill.
  There is no reflection map, because its shaders stalled the first visit for
  about 0.6 s.
- All parts share three shader programs (plain, carbon and the emblem decal).
  They compile in the background after the page paints, so on the first visit the
  parts appear about a second after the tree. Off-screen canvases pause, idle
  icons turn at half rate, and reduced motion holds a three-quarter view (dragging
  still works).

## Economy

New garages start with ¥12,000, enough to buy the sport tyres Yui picks for
Hakone. The table gives base prizes in yen before multipliers.

| Race | 1st | 2nd | 3rd | 4th | 5th | 6th | 7th | 8th |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Club Night and Arcade story | 6,000 | 4,500 | 3,500 | 2,800 | 2,200 | 1,700 | 1,300 | 1,000 |
| Touge, Championship and Legends | 6,000 | 4,500 | 3,500 | 3,100 | 2,700 | 2,300 | 1,900 | 1,500 |

A practice podium unlocks the next field. The three tuned fields pay more
for fourth through eighth to help a newly promoted driver build a competitive
car. Practice multiplies both placing and clean prizes by the field and the
course. Club pays ×1.0, Touge ×1.6, Championship ×2.4 and Legends ×3.4.

| Practice course | Multiplier | Club win | Per clean sector at Club | All four at Club |
| --- | ---: | ---: | ---: | ---: |
| Hakone | ×1.8 | ¥10,800 | ¥450 | ¥1,800 |
| Yokohama | ×1.5 | ¥9,000 | ¥375 | ¥1,500 |
| Nikko | ×1.0 | ¥6,000 | ¥250 | ¥1,000 |

**Practice** divides the whole race into four equal distances. Each sector
pays a quarter of the clean bonus at the flag if you avoid hard impacts and
spend at most one second off the road in that sector. A rail brush can cause
wear and still count as clean. The driving model uses the impact thresholds
for damage, above 8 m/s of velocity change for rails and above 6 m/s for cars
or props. A rail gives way, so a rail hit counts as 77% of the car’s own
velocity change ([driving-model.md](driving-model.md)). Native races count
non-oil environment contacts. A hit on the crossing tick belongs to the sector
you just finished. Reversing cannot reopen a sector.

The HUD briefly shows the outcome at each intermediate gate. Results break
down the prize by place and clean sectors, show what cost each missed bonus,
and link to the next part on your pinned route or the crew’s pick. The
shortcut uses your balance after payout. Opening it spends nothing. If you
finish eighth in a tuned field, **Compare fields** shows the third-place
purse one field down. It opens the notebook at that grid. You keep the
current field until you choose a different one.

**Arcade story** uses the Club base scale at ×1.2 on every course. Its
whole-race clean bonus of ¥1,200 still requires at most one second off road
and no impacts above 4 m/s on the driving model. A first clear adds ¥8,000
plus ¥1,500 per Arcade chapter ID.

Wrecks and timeouts pay nothing and grant no podium unlock or story clear.
Replays, spectating, street runs and live races never pay.

The premium depends only on the road. A regular driver in a stock car takes
about 177 s, 147 s and 86 s respectively. For the same place and field, the
fastest earning course pays at most 20% more per minute in the current
clear-road trials across the five drivers in stock and finished cars.
The regression limit is 25%. Time between races is excluded.

## Opponents

| Field | Fitted rival parts | Drivers |
| --- | --- | --- |
| Club Night | Stock | Club, two of the seven pro |
| Touge Battle | ¥24,000–82,200 | Club and pro |
| Championship | ¥59,900–222,200 | Pro |
| Legends | ¥80,200–397,200 | Pro and ace |

The seven rivals start with 40% to 160% of the field budget. Each buys
whole parts along its chosen route and can have money left over. The table
shows what is actually fitted when you start seventh.
Builds follow three purchase orders (power, boost, tough) through the same tree
and prerequisites as yours; each buys its own branch first and the tyres and
suspension before the capstones. On the driving model the rivals are `DriveAI`
drivers (`src/game/drive/ai.ts`). On the real roads how close to the tyres'
limit they corner separates them first (club drivers 87% of it, pros 92%, aces
95%), and how they use the boost on the fast stretches second:

- **Club** drivers, your crew and most club-night regulars, never fire the boost.
- **Pro** drivers wait for 85% of a tank and hold the burst; **ace** drivers wait
  for 95%. Both boost past a car once their path is clear.
- **Ace** drivers with drift charge drift through a bend only where their front
  tyres alone could hold it.

Story rivals use `STORY_REI` / `STORY_TORU`: Rei from chapter ID 2 (boost build,
pro driver) and Toru from ID 3 (power build, club driver). Since every chapter
opens with the pre-race garage, the budgets assume a player who upgrades. Rei
contests the lead through Act 3 with ¥140k, ¥140k, ¥200k and ¥220k (IDs 8–11;
her cars have ¥122,200, ¥122,200, ¥164,200 and ¥200,200 in fitted parts). She
races the high-rev spec from ID 8, the right setup for Nikko and the wrong one
for Hakone (ID 9; the build sheet says so), adds the lightweight body for the
showdown and the rally setup, the Yokohama road's, only for the finale at Nikko.
In 64 campaigns the regular driver on the crew’s picks averaged a 1.18 s
first-try lead over the faster rival in Act 3. The four margins were +0.03 s
on Nikko, +5.61 s on Hakone, +1.33 s on Yokohama and −2.28 s on Nikko.
Toru drives as a pro with a ¥60k budget in the showdown (ID 10).

## Practice comparisons

Run `npm run balance:garage -- --practice` to print wins, podiums, mean
finishing position, clean sectors, bonus counts and mean prize per start.
It leaves the card times and main report untouched. Add `--quick` for a one-seed check.

The December comparison covers 2,352 eight-car starts from seventh. It was run
before the new impacts and Legends’ ¥250k budget, and has not been repeated.
Within each comparison, every build faces the same set of seeds. The regular
keyboard driver uses the game's player steering. The pro AI uses the same
controls as other rivals.

Across the regular driver’s 816 starts, the previous whole-race check paid no
clean bonuses. With the same inputs, 727 starts earned some credit, including
159 that earned all four quarters. Hakone’s bends still make a perfect run
much harder than Nikko’s straight.

| Road | Starts | No credit | 1–3 clean sectors | All four |
| --- | ---: | ---: | ---: | ---: |
| Hakone | 272 | 88 | 168 | 16 |
| Yokohama | 272 | 1 | 254 | 17 |
| Nikko | 272 | 0 | 146 | 126 |

- **Club Night** tested six opening builds over 24 starts per road. At Hakone,
  sport tyres earned 24 podiums and 16 wins. At Nikko, boost alone won 3
  times. Adding a roll cage for the remaining ¥5,100 brought that to 13 wins.
  Cage and intake won 15. Both two-part starts fit the opening budget.
  At Yokohama even the stock regular won all 24 races, making the harbor
  a good place to learn the car and earn a first upgrade.
- **Legends** compared four builds with player steering over 32 starts per
  road. Swapping just the body on the crew's finished build gave these
  results. Each result is out of 32 starts.

| Road | Steel armor wins | Lightweight wins | Steel armor podiums | Lightweight podiums |
| --- | ---: | ---: | ---: | ---: |
| Hakone | 23 | 14 | 32 | 31 |
| Yokohama | 11 | 31 | 32 | 32 |
| Nikko | 0 | 2 | 6 | 11 |

On Yokohama and Nikko, a finished Legends car with armor can now get a
Lightweight suggestion for clean runs. Saving armor for that road dismisses
the suggestion. The garage never subtracts the two body cards’ seconds,
since each card describes a different driving style. On Hakone, the crew’s
practice plan leaves Twin Turbo and Anti-Lag optional. The separate card
estimates both round to 0.0 s on that road. In an additional comparison,
the regular driver raced the Hakone crew build against the same 32 Legends
grids without those two parts. Buying the pair for ¥78,000 improved the mean
time from 157.33 s to 157.06 s and wins from 21 to 23. Both builds made all
32 podiums. The pair remains available to drivers chasing the last few tenths.

The pro AI also raced all 16 finished combinations over the same 32 seeds
on every road. On Nikko it took 27 podiums with high-rev, big turbine,
touge and Lightweight. Swapping just the engine to torque dropped that to
6. On Hakone the pro won only once across all 512 starts. The regular
driver's results above show why the AI alone is a poor guide to how much
to soften that field. These are simulations, and individual runs depend on
traffic, steering and driving style.

## Progression over several races

`npm run balance:garage -- --progression` follows 36 new garages for 36
starts each. Each of the three roads gets a rookie and a regular keyboard
driver with six seed groups per driver. Each garage takes affordable crew
suggestions, races from seventh with player steering and moves up after a
podium. Add `--quick` for a 12-start smoke test with one seed group.

The December comparison paired the same 1,296 starts per version by road,
driver, seed group and race number. It too predates the new impacts. The
previous version used a whole-race clean bonus, the Club prize curve in every
field and the complete Hakone turbo plan. The revised economy changes when
drivers can buy parts and reach faster grids. These are simulated campaigns.
The fixed-build comparisons above isolate car performance.

| Measure | Previous | Revised |
| --- | ---: | ---: |
| Median first start with ¥100,000 in parts owned | 17 | 12 |
| Garages reaching ¥100,000 in parts by start 36 | 35/36 | 36/36 |
| Podiums | 314 | 424 |
| Eighth-place finishes | 313 | 250 |
| Garages opening Legends | 27/36 | 30/36 |

**Nikko needs a different strategy for rookies.** Moving up immediately put
the rookie in Championship sooner and increased last-place finishes. With
`--progression --revisit`, the driver drops one field after finishing last
and moves back up on a podium. These are the six Nikko rookie campaigns
over 216 starts for each strategy.

| Strategy | Eighth-place finishes | Podiums | Mean earnings over 36 starts |
| --- | ---: | ---: | ---: |
| Previous economy, highest unlocked field | 86 | 12 | ¥96,920 |
| Revised economy, highest unlocked field | 115 | 12 | ¥186,615 |
| Revised economy, revisit after eighth | 52 | 57 | ¥200,290 |

The rookie never unlocked Legends in these Nikko runs. The comparison
button offers a choice after a difficult race. It makes no automatic field
changes and grants no extra prize.

## How it was balanced

Every number comes from simulated races on the driving model, with reference
drivers in `tests/helpers/garage-drivers.ts`:

- **Rookie** and **regular** are keyboard players. They steer from what the car
  did a moment ago (0.2 s for a rookie, 0.17 s for a regular), aim about a second
  ahead, allow for only part of each bend, tap the keys rather than hold a steady
  angle, have lapses, lift and then brake when they head for the outside rail of
  a bend, pick a side to pass a car and keep to it, and never boost into the back
  of a car. A rookie boosts only with a full tank, on a straight; a regular from
  80% of one. Seeds vary their lane, judgement and lapses; lapses are tied to the
  road, so a run with and without a part meets them at the same places.
- **Club**, **pro** and **ace** are the opponent AIs.

On a clear road in stock cars, a rookie takes about 4–8% longer than a pro.
A regular takes 4.3% longer on Hakone, 1.0% on Yokohama and 2.3% on Nikko.
Club drivers take about 3–4% longer. Each part is measured along its
unlock path on all three tracks: on a clear road (40 rookie seeds, 12 regular
seeds, one run per AI driver), or, for the pack-racing wind-tunnel body, from
every grid slot of a club night. Gains are interquartile means of paired runs,
so one spin or wreck does not swamp the rest. A driving-model race costs a few
hundred milliseconds, so the measurement runs on every core and writes a report
that the tests check. The December study uses the revised 7.0 km Harbor Run through
Shinkō Pier. [Balance fixture](../tests/fixtures/garage-balance.json)

```sh
npm run balance:garage            # writes tests/fixtures/garage-balance.json and src/game/garage-race-gains.json
npm run balance:garage -- --quick # rough numbers for iterating, writes tmp/
```

A full run takes 25–40 minutes on 15 workers with the machine at load ~200
(`WORKERS=<n>` sets the pool). The two runs for the new impacts shared a busy
machine and took 160 minutes on 8 workers and 74 on 12. The card seconds
(`RACE_GAINS`) are written with the report, so cards and tests can no longer
drift apart.

The tests re-run seven fingerprint races (every driver kind, drift, slipstream,
tuned rivals, a practice field's grid and an equal-cars story grid) and compare
them bit for bit with the report (time, damage, place and the clean-run
bookkeeping), and they hash the
tree's effects, prices, rival budgets, crew plans and reference drivers. Any
change to the model, the AI or those inputs fails them until the report is
re-measured.

`tests/garage-balance.test.ts` enforces the resulting limits:

- Every part saves at least a tenth of a second (3 ticks) a race for the drivers
  its tag names, averaged across the three courses. The cards round each course’s
  `RACE_GAINS` to tenths and show a loss as signed seconds: a setup option can
  lose time off its own road by design (high-rev spec reads 0.3 S SLOWER
  on Hakone). `tests/part-effects.test.ts` holds each one ahead of its other
  option on its own road.
- Each branch’s final upgrade saves the least time per yen in that branch.
  The test allows up to 3× spread within tiers I–III and 2.25× for tier IV.
  Pricing anti-lag at ¥58,000 and the mechanical LSD at ¥84,000 brings the
  final tier from 2.62× to 2.17× (1.84× with the new impacts) while preserving the parts fitted by every
  rival in the measured grids.
- Every fork is a real choice. Each engine and chassis option saves at least
  0.3 s a race more than the other on its own road and loses as much somewhere
  else; each body option is the better buy per yen for the drivers its tag
  names; each turbo wins somewhere for boost users. High-rev spec adds top
  speed (+96, about 7 km/h) with less engine braking and a harder rail scrape.
  Torque spec gives more pull at low speed. The touge setup works best
  on dry Hakone and the rally setup on wet Yokohama. The recommended road
  depends on the clock as well as the car. A better road time does not
  guarantee a better finish in traffic.
- The reinforced bumpers now cost ¥7,300, down from ¥7,400 and before that
  ¥8,000. On the [reconstructed roads](../world/research/road-widths-1986.md)
  the bumpers save about 1.54 ticks per ¥1,000 for their audience. The best
  third-tier deal, the lightweight body, saves 1.90 for clean drivers, and
  armour 1.86 for drivers recovering from contact. This keeps the third tier
  within the 25% allowance over the second (23%). No part's effects changed.
- A finished car saves 9.8–10.6% of stock race time on Hakone, 13.0–13.7%
  in Yokohama and 12.6–15.5% in Nikkō for the regular, pro and ace drivers.
  The regular's clear-road Yokohama time falls from 146.7 s to 127.6 s.
- The fields form a ladder for a pro starting 7th, raced in 32 lanes on each
  track, 0.15 m apart and within 2.4 m of its line (96 races per build; it was
  eight lanes 0.3 m apart, 24 races). Lanes further out run beside the rail: at
  0.3 m steps a ¥120k car podiumed Championship only from 3.9–4.5 m off its
  line. One AI race is chaotic. A finished car placed 4th, 4th and 7th from that
  grid spot and podiumed 15 times in 18 from the slots around it. A car boxed in
  from the start can sit behind the pack all race and never boost: ¥60k placed
  4th that way in one earlier club-night race of 24. The current ¥60k power
  build made the podium in all 96 races. So
  a rung that always podiums, or never does, may lose at most two of its 96
  races the other way. That is sharper than every one of 24 races, both ways. A
  true 95% podium rate fails it 86% of the time (71% for 24 of 24), and a true
  99% rate passes it 93% of the time (79%). A stock car cannot podium club night
  every time (59 of 96). At ¥420k the power build scored 96 podiums on
  Touge and 96 in Championship. Stock scored none in Touge. The ¥120k car
  scored two in Championship, the most this limit allows. In Legends the
  ¥180k build scored one and the finished power build scored 71 (it needs
  64). The finished boost build scored 67 and the tough build 19, with 13 of
  those in Yokohama.
  The whole field races to the flag
  so a wrecked test car takes its actual place.
- Championship's budget is now ¥154k per rival before applying the grid
  spread, down from ¥160k. The old field on the revised roads yielded
  only 93 podiums for the ¥420k car. Legends' is ¥250k, down from ¥270k
  since the new impacts (below). The drivers,
  purse multipliers and limits are unchanged.
- In earlier tuning on the uniform-width courses, each rung was
  probed with partial runs of the 96 races before the regeneration (podiums of
  96). In Legends, ¥180k scored 5 from ¥230k, 2 from ¥245k, 1 from ¥260k and
  none from ¥270k; the finished car scored 80, 87, 80 and 76. Making the Legends
  drivers more skilled instead cost the finished car more (from ¥230k, four
  aces among the seven rivals instead of three: 1 and 73). In Championship, ¥420k scored 94 from ¥170k and
  96 from ¥160k; ¥120k stayed shut out down to ¥160k but scored 2 from ¥150k.
  Built from ¥160k with the quicker steering (13 November
  2026), Championship let a ¥120k car podium 3 times in 96 and Legends a ¥180k
  car 11 times, and Legends from ¥190k 3 times; in October, built from ¥180k,
  Championship's beat a ¥420k car 6 times in 96, and built from ¥400k, Legends'
  never let a finished car podium. Two of
  club night's seven regulars drive as pros: with seven crew drivers a stock
  pro podiumed it 94 times in 96.
- With equal cars the regular driver clears every Arcade story chapter in
  at least 10 of 12 attempts. With tuned rivals, a stock regular cleared
  12 of 12 attempts in harbor chapters 4 and 7.
- On Hakone's opening night, a rookie spending the ¥12k purse on Yui's
  sport tyres made the podium in 85 of 96 races. Buying the cheapest
  parts first (roll cage and intake) gave 53 podiums, the ¥28.8k power
  build gave 17, and a stock car managed 16. The test requires a gain of
  at least 20 percentage points over stock and 10 over the cheapest
  parts, with a positive one-sided 95% lower bound on the paired gain.
  The measured lower bound against the cheapest parts was 24 points.

`tests/story-pit-balance.test.ts` plays the story's Arcade chapters the way
story mode runs them: pre-race garage, race, prize money, retry until cleared.
It plays 64 seeded runs per driver, with four garage habits: the crew's
picks, cheapest part first, priciest part first, and never buying. With eight,
the Act 3 lead moved by a second between runs. With sixteen, a stall that 64
campaigns put at 1 in 64 landed inside the sample. A chapter still uncleared
after 15 tries counts as a wall. It holds:

- On Hakone's and Yokohama's first nights (`PLAN_VISITS`), what the crew's plan
  buys meets the objective within five points as often as buying nothing, any
  one part on offer, or stopping the plan early (256 paired seeds, rookies).
- On the crew's picks, rookies and regulars never stall. The Yokohama chapters
  average at most four races; every other chapter, at most two.
- Never buying stalls rookies in the Yokohama chapters (in at least half the
  runs; every run, at the showdown) and takes more than one and a half times the
  races of following the picks.
- Casual buying (cheapest or priciest first) stalls at most one campaign in
  64 per habit and driver. A habit that walls off 5% of players fails that 84%
  of the time (56% for none in 16), and one that walls off 1% passes it 86% of
  the time (85%). The crew's picks must never stall.
- In Act 3, a regular on the crew's picks beats the faster of Rei and Toru on the
  first try by under two seconds on average. The table gives the first-try
  margins for the two drivers and all four garage habits.

| Garage habit (64 runs each) | Mean races recorded (a stall counts as 16) | Act 3 lead over the faster rival |
| --- | --- | --- |
| Crew's picks (rookie / regular) | 13.7 / 12.0 | −2.6 s / +1.2 s |
| Cheapest first (rookie / regular) | 15.3 / 12.0 | −4.8 s / −0.9 s |
| Priciest first (rookie / regular) | 13.5 / 12.0 | −4.0 s / −0.4 s |
| Never buys (rookie / regular) | 95.3 / 29.8 | −13.8 s / −9.9 s |

All 384 campaigns that bought parts cleared every chapter. Following the
crew's picks took at most five attempts per chapter for rookies and one for
regulars. With upgrades available to rivals, every driver who bought nothing
stalled at the showdown. Equal Cars remains a separate option for racing the
story with stock cars throughout.

A separate check used player steering assistance (version 4) for the
reference keyboard drivers. It ran the crew’s picks on seeds 1–32 for each
driver with the player slot passed to `arcadeDriveRace`. All 64 runs cleared
the 12 Arcade chapters. Rookies averaged 12.50 races and regulars 12.03.
The largest retry count was two for a rookie and one for a regular.
These runs are separate from the unassisted balance report and predate the
new impacts.

### Findings that shaped the tree

With the new impacts (23 December 2026, contact version 2,
[driving-model.md](driving-model.md)):

- **Counting a rail hit in full wrecked rookies in finished cars.** At first
  the faster car hit the rails hard enough at Hakone and Yokohama to wreck. A
  rail takes 40% of the folding, so its hits now count as the slower hit on a
  rigid wall that would fold the car as far. A rookie's finished car then beats
  the stock one on every road (179.9 → 162.8 s on Hakone, 150.7 → 133.6 s in
  Yokohama and 90.7 → 80.4 s in Nikkō).
- **Two limits that were already at their edge slipped.** The third body tier
  became 25.1% better per yen than the bumpers before it (it was 24.4%, and 25%
  is allowed), so the bumpers went from ¥7,400 to ¥7,300, which changes no
  rival's parts. A finished car made the Legends podium 57 times in 96, where it
  had scored exactly the 64 it needs. Probes of the finished and ¥180k cars gave
  57 and 0 podiums from ¥270k, 60 and 0 from ¥264k, 81 and 4 from ¥260k, 75 and
  2 from ¥255k, and 71 and 1 from ¥250k. A ¥180k car may have two, so Legends
  is now built from ¥250k.

December 2026 (the setup-fork re-cut, branch `claude/dec05-techtree`):

- **The forks were a shopping list.** Rally beat touge for every driver on every
  course, and torque, big turbine, rally and lightweight won almost every
  comparison, so the tree had one build. Giving the engine and chassis options a
  road each (high-rev Nikko, torque and touge Hakone, rally Yokohama) and a
  signed loss elsewhere makes owning both and re-fitting per road the point.
- **The turbo fork cannot be a road fork.** Refill rate dominates on every road
  for the AI and the reference drivers, so the turbos differ in feel instead: the
  big turbine's long pull against the twin's instant kick and quick refill. Both
  still win somewhere for boost users.
- **Armour against lightweight is a driving-style fork.** At ¥28k lightweight
  out-earned armour per yen even for rookies; at ¥42k it is the clean driver's
  part and armour the one for drivers who hit things.
- **Rei's ¥220k showdown car with the rally setup decided Yokohama by itself**
  once rally became the wet-road setup, so she now fits it only for the finale
  at Nikko, where it gains her little.
- **The balance harness raced other drivers than the game.** It gave every
  rival the neutral racecraft style and the same AI dice in every race, where
  the game races each named driver its own way (`driverStyle`) with a fresh seed
  per race. Practice and story grids now come from one builder
  (`garageRace`, `src/game/garage-grid.ts`) that the game, the pre-race garage
  and the harness share, and each harness race rolls its own deterministic
  seed. With the real drivers, Legends built from ¥230k let a ¥180k car podium
  5 times in 96 (1 on the old harness), and ladder races now run the whole field
  to the flag, so a wrecked test car takes the place it would really finish in.
- **Equal cars keep the story's drivers.** With equal cars a story race used to
  drop its rivals and run the practice skills by slot, which put a pro, an ace
  and two more pros on Hakone's opening grid. Once the harness raced them as
  their named selves, a regular cleared the first Hakone night 0 times in 12.
  Equal cars now take the parts away and nothing else: every car is stock and
  each driver keeps the chapter's skill (club crew, Rei and Toru as the story
  has them). A regular then clears every chapter at least 11 times in 12.
  Practice races with equal cars are unchanged.

With the stable pedals (13 November 2026, [driving-model.md](driving-model.md)):

- **The pedals cost the AI drivers more than the keyboard players.** Traction
  control and ABS now leave the tyres their cornering grip, so a driver who
  brakes into a bend can no longer slide through it on the rear tyres, and the
  AI's planner brakes for it sooner. At their earlier skill levels a lone club
  driver lost 3.8 s at Hakone, a pro 2.7 s and an ace 1.3 s, while the reference
  rookie lost 1.3 s and the regular 0.5 s; and in a car that no longer spun when
  bumped, a rookie shoved past club drivers through traffic. A stock rookie
  podiumed the opening night 98 times in 100 (26 before), a regular on the picks
  led Rei by 2.7 s in Act 3, and casual regulars beat her. The skill levels were
  raised to restore each level's Hakone pace (club 0.82 → 0.87 of the tyres'
  limit, pro 0.88 → 0.92, ace 0.93 → 0.95), which brought the opening night
  (34%) and Act 3 (0.7 s) back to where they were designed.
- **The quicker steering moved it again.** On 13 November the wheel was made to
  straighten in a twentieth of a second when the key comes up
  ([driving-model.md](driving-model.md)). New players who steer by what they see
  hit the rails far less and gained up to 8 s a race, but the reference rookie
  and regular lost 1.5 and 2.0 s at Hakone: they choose a key by predicting the
  wheel a tenth of a second ahead, and a wheel that drops straight when the key
  comes up no longer holds the in-between angles they steered with. The AI
  drivers lost 0.5 s. A stock rookie now podiums the opening night 20% of the
  time (85% on Yui's tyres), and a regular on the picks trailed Rei by 0.05 s in
  Act 3, so her first two Act 3 cars went from ¥160k to ¥140k (no lightweight
  body); he now leads by 0.3 s. Championship and Legends rivals went from ¥160k
  to ¥170k and ¥205k, where probe races put the ladder back before the
  re-measurement.
- **Five prices moved with what the parts are now worth.** The sport tyres pay
  a little more and the boost controller a little less, so tier I spread to
  2.99×; the controller went from ¥8k to ¥7k. With faster AI drivers the torque
  six's pull out of Hakone's bends saved pros more per yen than the high-rev
  six's top speed, so the high-rev six went from ¥28k to ¥22k after the pedals
  and to ¥18k after the steering (0.98 ticks per ¥1k against the torque six's
  0.87). Steel armour had become a better deal than the bumpers before it
  (¥21k → ¥25k), and the rally setup and then the cheaper high-rev six spread
  tier III past 3× (rally ¥50k → ¥56k, big turbine ¥27k → ¥25k). In December
  the turbos at ¥25k were the worst tier-III deal at 3.17× below the rally
  setup, so both went to ¥20k and the rally setup to ¥36k: 2.40×. At ¥34k Rei's
  ¥200k showdown car would have had room for it beside a ¥20k turbo.
- **The cards' range.** The rally setup saves rookies and regulars 5.5 s at
  Hakone, past the cards' old 5 s ceiling, set when races lasted 74–103 s; on
  the real roads it is 8 s.

On the real roads (November 2026, after the courses took their real bends):

- **The car is held by its tyres below about 170 km/h.** 720 kW against the
  rear tyres' grip: until about 170 km/h traction, not power, limits
  acceleration. On Hakone, where a pro spends nine tenths of the race under
  200 km/h, 4% more grip saves about 3 s a race and 4% more top speed nothing;
  at Nikkō, flat out for 60% of the race, the same top speed saves 1.6 s and
  the grip 0.8 s. On the old tree the sport tyres (¥6k) were worth 13 times the
  intake per yen, its engine and boost parts barely moved a Hakone time, and a
  rookie on the crew's picks (intake first) needed nine tries at the first
  Hakone night.
- **Launch traction cost cornering grip.** It raised traction control's limit,
  so beyond about 8% the rear tyres had nothing left for cornering under power:
  AI cars slid out of Hakone's bends and lost 0.6–1.5 s a race with 8% more
  traction. It is now a friction ellipse ([driving-model.md](driving-model.md));
  8% more saves about 1 s a race for every driver.
- **Drifting the limit bends lost time.** An ace with drift charge drifted every
  bend tighter than a kilometre and lost about 1 s at Hakone, because under power
  the sliding tail holds almost nothing. Aces now drift only where their front
  tyres alone could hold the bend, and the drift parts carry real grip: the
  touge setup tarmac and rain grip, the LSD traction.
- **Prices follow what the parts are worth there.** Each part was re-measured
  on the real roads and priced so every tier stays within 3× across branches and
  no better a deal than the tier before. Grip and the recovery options got dearer
  (tyres ¥6k → ¥12k, rally ¥18k → ¥50k, armour ¥8k → ¥21k), boost cheaper
  (controller ¥12k → ¥8k, big turbine ¥56k → ¥27k).
- **Capstones had to matter.** With the value in the cheap parts, a ¥300k car
  came within 0.3% of a finished one on Hakone and 2% elsewhere, and no Legends
  field fit between ¥180k and a finished car (with rivals from ¥400k a finished
  car never podiumed). The capstones now
  carry real gains: the full-tune six's pull and lighter engine braking, the
  LSD's traction and the wind-tunnel body's downforce.
- **The finished car's Nikkō gain is boost.** Trimming top speed barely moved
  it; easing the intercooler's refill and the anti-lag's kick took an ace's from
  15.8% to 14.7%.
- **By Act 3 every shopping habit owns the parts that pay.** What separates the
  crew's picks from casual shopping is the fork options (above). With the
  story's purses unchanged, a regular on the picks and a casual one are 1–2 s a
  race apart in Act 3, and Rei's budgets sit between them.

On the level circuits (October–November 2026):

- **The Arcade circuits are flat out.** Their bends are 253–760 m in radius, and
  the car's grip and downforce take them at boost speed, so no driver brakes for
  a bend. The engine's surplus at the rev limiter recovers small speed losses in
  moments. Race time is the limiter, the boost and the start, which is why
  grip, steering lock and oil grip save next to nothing.
- **Long bursts gain far more than short ones.** A burst's extra speed coasts
  down slowly, so the distance it gains grows with the square of its length. The
  boost limiter was never reached, so the big turbine now also adds boost power.
  The AI's thresholds were inverted (the ace boosted soonest), and a car blocked
  by traffic never boosted at all, so the field never passed.
- **Durability buys little time.** Clean drivers take almost no damage, and
  even rookies end a race with 3–9 points and wreck about once in 360 races. The
  cage, bumpers and armour therefore also add launch traction, rail friction or
  crosswind resistance, and cost a few thousand yen.
- **Traction saturates.** Below 160 km/h the stock car is limited by its rear
  tyres, but from about +10% of traction stacking traction parts stopped
  paying. (On the real roads this turned out to be the rear tyres running out of
  cornering grip, not the engine; see above.)
- **The story's crew had become unbeatable.** With equal cars on flat-out
  circuits nobody passes, and the club AI held its line and boost perfectly.
  Club drivers no longer boost, so a rookie with the crew's first picks can win
  the first chapter. Toru's showdown car came down from ¥90k to ¥60k, where
  rookies on the crew's picks stopped stalling.
- **Launch traction loses a story race from the player's grid spot.** The
  player starts 7th, 1.6 m behind the car in front, so tyres or a roll cage on
  an otherwise stock launch run a rookie into it at the start. Those parts pay on
  a clear road and cost podiums in story races, which is why the course plans
  are now held to story races rather than clear-road time per yen.
- **Buying a fork option used to fit it, which walled casual shoppers.** They
  buy the cheap recovery options first (steel armour ¥8k, rally setup ¥18k) and
  the dearer clean and drift options later (lightweight ¥30k, touge ¥48k). All
  64 cheapest-first rookie campaigns reached the showdown racing the lightweight
  body and touge setup they bought last, with armour and rally in storage.
  Racing each campaign's showdown car 8 times, they cleared 22.7% of tries, and
  35.7% with armour and rally fitted instead (+13.1 ± 2.6 points, paired by
  campaign). Toru's car was not the lever: with it at ¥55k, ¥50k or ¥40k instead
  of ¥60k, cheapest-first rookies walled 1, 1 and 2 times in 64 (3 at ¥60k) and
  cleared 24.7%, 26.4% and 20.6% of showdown tries (23.4%), no trend at a
  standard error of about 2.7 points. Since November 2026 an option bought while
  the other is fitted goes into storage. Cheapest-first rookies now clear 38.6%
  of showdown tries and stall once in 64 (was three); priciest-first rookies
  clear 59.3% (was 43.2%) and never stall (was once). Casual regulars keep the
  recovery options they bought first, so they clear the showdown less often
  (70.3% and 85.3% of tries, from 91.4% and 95.5%), but they never stall, and
  Rei still beats them in Act 3. The crew's plans never buy both options of a
  fork, so the rest of the report did not move.
- Stacked parts used to make wind resistance negative, leaving the road free and
  contact losses tiny. Effects were trimmed so no build reaches an engine bound;
  a test checks all 16 fork combinations.

## Limits

The reference drivers provide repeatable simulation results. The main report
leaves player steering assistance off to keep measurements comparable across
input revisions. Human players may value boost, drifting and slipstreams
differently. The reference humans steer out of wakes and never drift, so the
wind-tunnel body's slipstream and the drift parts are measured on the AI. The
measured seconds are clear-road averages (packs for the wind-tunnel body); traffic
changes them. Watch real runs before large retuning. Parts are local progress in
`localStorage` (`sora-cars:garage:v1`), not NFTs, and are not tradeable.
