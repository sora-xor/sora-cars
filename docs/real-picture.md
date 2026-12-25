# The real picture (rounds 26 to 28)

**Real** is the default race picture on supported browsers for players without a saved preference.
The default car layer uses scene lighting for paint, glass and trim. Switch pictures in Settings → Picture,
or try `?picture=real`, `?picture=pixel` or `?picture=clean` for one visit. If the graphics probe rules
out the chosen picture the game tries Pixel, Clean and finally the 2D renderer, keeping the saved choice.

Midnight Circuit and Sakura Pass use photographic cloud layers and baked street lighting.
Their road, paving, timber and night fill are finished as film, not paint:
see [the photographed courses](real-picture/photographed-courses.md).
The other courses take their lighting cues from the story illustrations. Violet shade separates the
last sunlight from warm rooms and lamps.
Kyoto, Aizu and the two night Arcade stages have wet streets. On Irohazaka the sheen
builds with the evening mist. The wet sheen is visual only and leaves race weather
and handling unchanged. The road picks up highlights along the bearings of nearby lamps and shop lights.
These highlights approximate occlusion and can show through an intervening object.
`pipeline.splitTone` controls the world’s colour response independently of the cars and HUD.
The lens integrates neighbouring pixels along car edges after temporal reconstruction.
A bright reflection contributes less across a dark contour to keep small details legible.
On Street routes the low and high cloud bands use different parts of the painted panorama.
The sky cube lights the street and supplies the broad shapes in reflections. Where the world depth
is clear, the output shader adds fine cloud edges from the same panorama at display resolution.
The banks follow the sky’s bearing and wind through a turn. In Tokyo the city lights
pick out the undersides of clouds after dark. Elsewhere the fine edges fade in rain and at night.
On the dry climbs in Nara and Irohazaka, the road shader uses the route’s sun angle, road
heading and roadside planting density to approximate broken shadows across the asphalt.

Kanda’s lanterns span the two pavements. On the outer moat and the Nara ponds, the water
mesh carries distances along the bank so the reflected lights line up with the lanterns.
The reflections approximate the spacing of the lamps and inn windows. Along Sarusawa the
wide chase camera turns toward the pagoda, easing back before the bend. Reduced motion
keeps the regular camera throughout.

Tokyo’s landscape chase view uses a wider lens with a slightly shorter boom so
both pavements stay in frame. At `tokyo:0:0.95`, the wet street picks up the
colors of up to eight shop fronts ahead of the car. Each reflection follows the
bearing of a fixture in the loaded street. The colors come from the shop types,
and the glass and lantern highlights break up over the road aggregate.

Try `tokyo:0:0.3335` on the climb and `tokyo:0:0.45323` on the downhill
bend with `--rain 1`. Watch the brake lights of the cars ahead as they cross
the lane markings. Each headlight and rear lamp samples the asphalt along
both edges of its reflection at eight points from the car toward the viewer.
The local slope moves the brightest spot, and the reflection fades where it
leaves the road. During a turn the wet surface and rain share the camera’s
measured motion, so the blur follows the sweep of the chase view.

At `tokyo:0:0.3319` in heavy rain, follow the white stop line under a
rear tyre. Its edges soften as the camera crosses them. The yellow lines
along the lane stay narrow until the car moves sideways. Water collects
between the beads in worn paint. A passing tyre briefly exposes the beads
and pushes a more reflective ridge up each side of its track.

Brake into either bend in heavy rain and watch the outside tyres. A light
tap turns on the brake lights. With sustained deceleration, the outside
front tyre pushes a small bow wave ahead of the tread and throws a wider
sheet of water sideways. Follow the ridge under the door as the driver
unwinds the steering. Its leading edge turns with the wheel while the
water farther back follows the path the wheel took through the corner.
Release the brakes and the red light dims while the spray and tracks linger.

At road level, look for the reflected lamps bending at both edges of a
tyre track. The asphalt and lamp shaders share the shape and age of each
ridge. Each section spreads from the time the tyre passed, even if the car
has since slowed down. For each of the four nearest cars, the Real picture
samples the front track between the axles and keeps eight samples along
up to 15 m of track behind the rear wheels. Tracks fade within 0.72
seconds and clear on a race reset or replay seek. Reduced motion disables
the tracks. These effects leave grip unchanged.

At `tokyo:0:0.25`, the larger cherry crowns occupy alternate planting bays so the
lights and sloping granite wall remain visible across the moat. At dawn, try
`tokyo:1:0.8` for the computer shop, lit directory and the morning shadows across
the asphalt. The tenants and interiors interpret the paintings. The road width,
handling and race clock are independent of this scenery.

On the Tokyo palace loop, try `tokyo:1:0.061` for Yasukuni’s stone lanterns and
the view between the cherry trees. The planting across from the Diet leaves an
opening at the clock tower. At `tokyo:1:0.37` the stepped tower of the Diet
rises above a pine court and recessed windows. Kanda’s bookshops, flower stalls
and coffee counters come into view at `tokyo:1:0.955`. The lantern cable fits
both the original and reconstructed road widths.

From `tokyo:1:0.574` the lamps on Nijūbashi lead toward the palace bank.
Across the road, Hibiya’s fountain, copper-roofed bandstand and corner café
appear at `0.585`, `0.605` and `0.614`. These are compressed interpretations
of a park in 1986. The fountain runs in one point draw with the city clock,
which stops under reduced motion. The surrounding office blocks, their
roof structures and the distant trees share one skyline draw. Try
`tokyo:0:0.583` with `--rain 1` for the blue-lit spray against the trees.

On Shijō (`kyoto-1986:0:0.262`), look for the upper rooms above the shop eaves.
At the Heian approach (`kyoto-1986:0:0.453`), six glass panes sit between bronze
supports on each street lantern. The lanterns share the light positions and the two
instanced meshes used by the other routes. Across the canal, shop windows and
balconies wrap around the buildings so the side elevations stay lit through the bend.
At the castle moat (`aizu-wakamatsu-1986:0:0.45`), the maples leave gaps along
the bank for views of the sloping stone rampart and tiled parapet.
On wet roads the taillights pick out amber flecks in the surface grain. The
brightest reflections move with the cars while the individual flecks stay on the road.

The SORA airship holds over the water at Sarusawa, the Heian approach and the Aizu moat.
Its station is measured from a road pose. The airship can pass behind tree crowns and
wires as the car goes by. The seams follow the curved hull and the cabin windows light
up at dusk.

At `nara-1986:0:0.179` the first range rises behind the Kōfuku-ji pagoda, with
a saddle over the pond. Nara, Aizu and Irohazaka each use three folded slopes
beyond the elevation grid. Their silhouettes and hamlet lights are artistic
approximations. The geometry stays in course coordinates and only the depth
used for visibility is compressed. The inner hills still use the survey data.
At `aizu-wakamatsu-1986:0:0.95` the woodland slopes turn down beyond the
last row of trees to clear the next street on the hairpin.

On Irohazaka, the mesh around Mount Nantai keeps the measured grid heights.
Between those points the renderer adds rock ribs, branching gullies and a
snow line that breaks around the ridges. The summer drive omits the snow.
Look back towards Nantai at `irohazaka-1986:1:0.97`. The low maple stand
frames the summit between the last switchbacks. To open this view the Real
picture lowers the inner skirt of the distant terrain and draws the nearby
ropeway climb at about 20 m of rise instead of 86 m. Both stations keep
their map positions. The cabins and cables follow the same profile.
The chase camera eases inward on tight turns to stay clear of the parapet.
The timber tea counter beside the bend at 6,965 m interprets the roadside
building in the concept. The main drive-in remains at the lower station.

On the Real climb, the Umagaeshi coach stops beside a timber shelter at
32 m. The old funicular cutting appears on the right at 565 m. Its track
bed is overgrown. Farther up, the lamps in the old Akechi road tunnel are
still lit. That branch carried traffic in 1986. Both are scenery outside
the timed route. The locations follow the
[Irohazaka route notes](../world/research/routes/irohazaka-1986.md).
The shopfronts, portal designs, facilities at the overlook and station
clock are period interpretations.

The cascade at 3,318 m is a scenic addition. Its six streams share ledge
positions with the moving spray. Check the water from
`irohazaka-1986:0:0.459`. At Kurokamidaira, compare the stone arches at
`irohazaka-1986:0:0.662` with the open shelter at
`irohazaka-1986:0:0.697`. The trees below the rail stream with the
overlook so they remain visible after the lower road leaves the scene.
At `irohazaka-1986:1:0.998`, the lit dining room and the clock should
remain visible above the parked coach.

At `nara-1986:0:0.6`, three deer stand between the road and a small
woodland pool. The pool is an artistic addition in the hollow at the bend.
The mapped temple ponds remain in town.

At `tokyo:1:0.62`, look for the recessed glass, steel wheels and open wheel
arches on the delivery van outside the shops.

Three views show how the parks meet the street. Use `kyoto-1986:0:0.6275`
for Sakaimachi Gate, set back from Marutamachi at the 8,303 m route marker.
At `nara-1986:0:0.31`, the gravel walk winds past an open shelter in the deer
park. The civic wall opposite steps down with the pavement. The courtyards
and post boxes sample the local ground separately from the building floor.
At `aizu-wakamatsu-1986:0:0.604` the road passes the fenced courts of Sannomaru.
The architecture and park layouts are interpretations of the route notes.

On Aizu's shopping street, look for the plum crests on Shirokiya's lacquer
trays at `aizu-wakamatsu-1986:0:0.13` and the red akabeko hanging above
the awning at `aizu-wakamatsu-1986:0:0.142`. A timber stair crosses the
moat to the gatehouse at `aizu-wakamatsu-1986:0:0.443`. Its upper landing
follows the crest as the width of the moat changes.

East of Sannomaru, the gate and hall of Jōkō-ji come into view together at
`aizu-wakamatsu-1986:0:0.639`. Houses and workshops line the next stretch,
then short plaster walls give way to a wooded hillside. The bronze bell at
`aizu-wakamatsu-1986:0:0.761` and the torii at `aizu-wakamatsu-1986:0:0.786`
bring the approaches to Tennei-ji and Keizan closer to the road. The gatehouse,
stairs and temple grounds take artistic liberties with the 1986 layout.
In summer the maple canopies turn green and the cedar stands remain.
On the narrow approach to the Keizan forest road, the chase camera follows
the same inside limit as on Irohazaka. Check the bend near
`aizu-wakamatsu-1986:0:0.948` for a clear view past the roadside mirror.

For evening light on the new granite courses and tiled parapet use
`aizu-wakamatsu-1986:0:0.45`. At `kyoto-1986:0:0.453` the canal galleries
and lit torii frame the approach to Heian Jingū. The warm light on the
gate and rampart is baked into the surfaces.

For a view of the steel pedestrian bridges and the branching trees along the moat,
capture `tokyo:1:0.8`. The stairs follow the pavement through bends. At `kyoto-1986:0:0.262`
the timber frames follow the roof pitch above the shops and inns. Each banner uses a
single cloth surface across its printed strips. The wind bends the fabric between its
attachments and changes the light on its folds. Reduced motion holds the fabric still.

The sky and distant ridges receive color alone. The finish on the bodywork and the windscreen
samples the street reflection probe and nearby lamps. In the rain the spray fans out with speed
and catches the light along the edges of each plume. Within 18 m, a single
extra draw follows the contact patches of all four tyres on nearby cars.
It fills the gap between the tread and the first detached droplets as the
wheel moves. Four samples per wheel preserve the direction and speed of
water leaving the tread when the driver changes steering or brake pressure.
Within 12 m the same draw projects the illuminated spray onto the local
road slope. The film under each highlight determines how much reaches the
eye. The low spray, suspended droplets and mist all catch light from the
same headlamps and rear lenses. Reduced motion disables all three.

### Arcade street lighting

The two mountain courses use the same cloud capture in the visible sky and in the prefiltered
environment that lights glass and paint. Hakone uses the upper sky from Qwantani Dusk 2.
Nikkō uses Pink Sunrise. The solar disc, weather and Japanese skyline come from the live scene.
Credits and source data are in [the lighting assets](../public/assets/lighting/README.md).

Run `npx tsx scripts/bake-street-light.ts` after changing the routes, facades or morning key direction.
The offline baker uses the racing surfaces, buildings and riverside layouts. It traces 96 cosine-weighted
paths per occupied probe, following up to four surface intersections. It samples the low sun by testing
visibility at the hit points. The bake approximates the road with a local plane and uses the lot
shell for replacement models. Movable objects, foliage and small fittings are excluded.

The nearest street-facing wall on each side supplies a vertical strip of probes. These estimate indirect
light on that frontage, including the eaves. They do not describe every surface inside the building.
The live shader reads sky, indirect sun and emitted light separately and leaves the direct key to
the shadow map. In the console, `window.__soraReal.configure('light', {skyViewBounce: 0})` removes the
street return while preserving the direct key. Set it back to `0.35` for the default. The analytic
street model still works if the light map cannot load.

### Course colour

Midnight Circuit and Sakura Pass keep the colour of the lit materials through the film curve,
with a neutral balance for shadows and a gradual reduction in highlight saturation.
The remaining Arcade course uses two paintings for color. The starting grid uses the course
art in `public/assets/screens`. From 156 to 384 m, the grade blends into the colors
of the driving scenes in `art/reference/mockups`. Sampling by distance keeps the
transition consistent on a replay seek. Run `node scripts/build-story-colours.mjs`
after changing the paintings. The script weights rare colors such as flower petals
and shop signs and writes thirteen 9 × 9 × 9 lookup tables to
`src/game/three/real/story-colours.json`. The shader samples them after tone mapping.

Six tables serve Arcade and seven serve Street. Tokyo blends the colors of Kanda,
the outer moat and the office district into twilight and then sunrise using the
same daylight value as the sky. Kyoto, Aizu, Nara and Irohazaka each have a table
drawn from multiple views of that route. A Street route without a painting keeps
the general grade. The lighting cube still controls the reflections on the cars.
On wide displays the Street chase camera sits 8.76 m behind the player at rest.
The view widens with speed and looks toward the exit of a bend while keeping the car
near the center. The wider lens at Sarusawa opens between 925 m and 1,080 m and
returns to regular framing between 1,160 m and 1,300 m.

The Street sky samples a second band of high clouds from the panorama by compass
bearing. Near the horizon the texture continues down to the canal, keeping the
painted cloud edges intact above the water. Tokyo, Kyoto and Aizu also use the
longer reflection range of the two wet Arcade stages. The extra streaks from
lamps and shop windows fade with the film of water on the road.

Use these checkpoints with `scripts/real-picture-shots.mjs` to compare the driving views.

| Course | Driving reference | Checkpoints |
| --- | --- | --- |
| Hakone | `hakone-forest-v1.png` | `arcade0@0.349`, `arcade0@0.632` |
| Yokohama | `yokohama-cranes-v1.png` | `arcade1@0.48`, `arcade1@0.507` |
| Nikkō | `nikko-cherry-v1.png` | `arcade2@0.422`, `arcade2@0.782` |
| Tokyo in rain | Kanda, office district, moat | `tokyo:0:0.95`, `tokyo:0:0.62`, `tokyo:0:0.25` with `--rain 1` |
| Tokyo at twilight and sunrise | Office streets, outer moat | `tokyo:0.5:0.4`, `tokyo:1:0.8` |
| Kyoto | Shijō bridge, Gion, Chion-in, Heian torii | `kyoto-1986:0:0.23`, `kyoto-1986:0:0.262`, `kyoto-1986:0:0.277`, `kyoto-1986:0:0.453` |
| Kyoto | Marutamachi bridge, Nijō Castle, Nishi Honganji | `kyoto-1986:0:0.573`, `kyoto-1986:0:0.741`, `kyoto-1986:0:0.924`, `kyoto-1986:0:0.932` |
| Aizu | Nanokamachi, castle moat, temple grounds, Keizan | `aizu-wakamatsu-1986:0:0.142`, `aizu-wakamatsu-1986:0:0.443`, `aizu-wakamatsu-1986:0:0.639`, `aizu-wakamatsu-1986:0:0.786` |
| Nara | Sanjō, Sarusawa, park, Wakakusa | `nara-1986:0:0.05`, `nara-1986:0:0.185`, `nara-1986:0:0.6`, `nara-1986:0:0.95` |
| Irohazaka | Maples, bends | `irohazaka-1986:0:0.45`, `irohazaka-1986:0:0.3` |

In Real on wide screens, Arcade's chase view opens on the front of the stationary cars. It cuts
back behind the player with 1.2 seconds left in the countdown and clears the previous camera history.
Each opening angle follows its own path between the starting lanes and the verge.
The position and speed readouts take up less room on wide screens. In Arcade
and Street the chase view shifts over the left shoulder on a wide display,
easing toward center near a barrier, on a bend and at speed. In Arcade,
reduced motion skips the opening shot and keeps the camera centered.
Bumper and aerial views keep their original framing.

The sky reads the clouds above the peaks in `public/assets/race-painted/dusk-panorama-v1.png`
by world direction. The lighting cube uses a smaller share of the paint so the sky can change color
without tinting the cars as strongly. Hakone and Nikkō use three modeled ridges surrounding the route.
The near slopes move across the higher peaks as the viewpoint changes. The ridge shader samples
Hakone’s cedars and Nikkō’s snowcapped summit from the two course paintings in `public/assets/screens`.
In Hakone, two switchbacks climb the nearest slopes. The shader measures the distance to
each road in course metres, so individual lamps stay small as the treeline rises and falls.
The ridges keep their procedural colors if the images haven’t loaded. Above them a second
layer of smaller clouds follows the viewing direction. It blends the high cloud banks from
the two chase mockups with strips of sunset and sunrise from the course paintings.
Both the ridge and cloud textures load alongside the shaders before the countdown.
Rebuild the high cloud strips with
`npx tsx scripts/build-pass-clouds.ts`. The sun above the eastern saddle is part of that layer
and passes behind the ridges and branches when the car turns. On Nikkō,
`sunrise.ts` projects this same bearing into the camera. Seven samples from the
low-resolution bloom texture approximate shafts of light through the canopy.
At daybreak, two banks of clouds catch gold along their edges above three
wooded ridges. The lower slopes use the angle of the hillside and the light
to separate the cedar stands. The snowy summit keeps its painted texture.

The Real Arcade starts have a scenic layout based on the course paintings. The road,
collision boundaries and replay positions are shared with the other pictures.
On Sakura Pass, the chase camera frames the rising sun between the roofs.
The Lake Chūzenji guide hangs from a short arm at the station gate. The airship
turns broadside as it climbs above the street lamps. Farther up the valley,
the houses in Hanaishi have tiled eaves, drying rails, gate lamps and small gardens.

On the local Route 119 and 120 alignment, the former Daimyō Hotel above the
stone steps serves as Nikkō City Hall. The woodcarver in Hanaishi replaces
only the houses on its plot. The four filling stations keep their original
locations. Their numbered pump islands, tyre racks and price boards sit
above driveways that follow the grade of the road.

At Arasawa, `arasawa.ts` joins the riverbanks to the sampled hillside on
both sides of the cut. Look for the steel pipe bridge upstream and the
brick pumping hall downstream. On the last climb, `kiyotaki-road.ts` plants
stands of cedar and broadleaf trees around the Shirogake outcrop and the
steps to a hillside shrine. The flowering crowns follow the existing spring
groves. In the summer story the same stretches carry green foliage.
The architecture, shop, pump prices, river works and shrine are artistic
interpretations. The route notes are in
[the Nikkō survey](../world/research/arcade/nikko-route-119-120.md).

Hakone has lit timber inns across the water. The earlier Nikkō route also
has a river below the grid, with vermilion footbridges across the rapids.
At Hakone, the spectators in `people.ts` use the same positions as the cantilevered platforms
in `river-decks.ts`. The lanterns, baskets and flower heads are part of the static city mesh.
On both courses the near shore has timber galleries, projecting shop signs and tiled roofs.
`gorge-inns.ts` places each building from a course position, including the pilings over the
water. The roofs, signs, rails and windows each have separate faces. For their surface detail
`npx tsx scripts/build-painted-inns.ts` takes twenty patches from the game's own four
paintings and corrects the perspective before packing them into one texture.

In spring, low cherry branches extend over parts of the road. Each flower has five petals
and a ring of stamens. The street gardens, flowering trees and road petals respect the
summer setting. The curled petals on the ground follow the slope of the road and their
positions stay the same after a replay seek.

On the earlier Nikkō alignment, `cherry-walk.ts` plants the spring avenue along the forest,
park and rural verges. `cherry-bank.ts` adds a second row of trees, stonework
and low planting. The trees open around a Sannai-inspired gateway at 2,032 m.
Its steps face the approaching cars and the stone lanterns follow the slope
(`arcade2@0.3725`). Near 2.2 and 5 km the rows spread apart for a view of the ridge.
When the spring course loads, `road-cherries.ts` projects the avenue's trunks
and rounded crowns onto the asphalt using the low light from the valley side.
The projection follows the width, grade and bends of the road. The road paint
texture stores 32 shade samples across each metre of pavement. Gaps between
leaves use world coordinates so they stay put as the camera moves. The pattern
fades as the surface gets wet. The loose petals in
`cherry-wind.ts` tumble as they fall. Two trails behind each moving car also lift
petals from the road. Their
positions come from the race clock, the road and the current field. Reduced motion
turns this effect off. The fallen petals remain.

On Midnight Circuit and Sakura Pass the chase camera stays inside the outer kerb.
Kimonos on the same pavement take their colours in turn from eight dyes. Schoolboys
who walk together differ in height and step. Shops and inns leave the SORA banner to
the lamp posts and never repeat a cloth side by side. The roadside oaks vary in size
and spacing (`tests/real-picture-street-variety.test.ts`).

In the forest on Midnight Circuit, granite blocks, branching oaks and wet flagstones
follow the contours of the roadside. Ferns grow over the uphill rocks and hydrangeas
cluster along the banks. At Kanrei-dōmon, the drainage channel, conduits and reflectors
follow the turn through the covered road (`arcade0@0.118`). A two-car train crosses the
Deyama girder on approach (`arcade0@0.321`). With reduced motion it stays over the road.
Where the road doubles back above the valley, the outer bank rolls down beyond 80 m
from the nearest stretch of road so the edge of the terrain stays below the sightline.

On the two wet night courses, lamp reflections extend up to 150 m
down the road. The road shader broadens the distant highlights at grazing angles.
Street lamps and car lights sample the same shallow depressions in the asphalt.
Their reflections stay bright in puddles and break up over rougher patches.

To compare a driving view with `art/reference/mockups/hakone-night-v2.png` or
`art/reference/mockups/nikko-sunrise-v2.png`, start a practice race on Midnight Circuit or
Sakura Pass in Real. Accelerate through the countdown and look at the first two seconds of
the race. For automated captures, `window.__soraReal.configure('pipeline', { scale: 0 })`
after the race loads enables the same adaptive quality as a regular browser session.

In Yokohama the grid sits beside a harbor basin. Marine Tower and two illuminated ships
share the skyline mesh. The red-brick warehouses, their signs, flags and cargo follow
the quay. The gable ends have recessed windows, brick arches, shutters and vents.
Farther along the waterfront, blue Sanei shipping signs, brick dispatch offices,
overhead wires and diamond mesh fencing frame the cranes and skyline.
Sakuragichō station stands on the landward side of the first bend, 142 m
from the line. The water shader intersects each reflection ray with both rows of
quay lamps and the distant ring of dock lights. It uses the positions of the tower
and both liners to place their reflected lights. Fine ripples cross the longer swells.
Sixteen gantry cranes and three freighters share the skyline mesh. The closer berths
use the course coordinates of the selected road revision, so the crane towers and
ships move against the far shore as the cars pass. The warehouse signs and gantries
are visible along the quay near `arcade1@0.507`. Two tugs and two timber barges tie up
along the waterfront. Each boat and both its mooring lines load together. The tug at
`arcade1@0.805` shows the wheelhouse, mast and bow fenders. Across the water the skyline
includes freight sheds, cargo stacks, gantry stairs and banded chimneys. The office buildings use
the fraction of each pixel covered by a window to keep distant floors legible in motion.

The chase view opens slightly on wide screens to keep the crane tops in frame.
Clouds drift past the stars with the wind. On wet pavement the loading bays
reflect in pairs, using the fixture positions and colors. Beyond the nearest
lamps, each row of posts contributes one streak along its average bearing.
It fades as the bearings spread apart on a bend.

For a comparison with `art/reference/mockups/yokohama-night-v2.png`, use `--scene arcade1@0.48`
in `scripts/real-picture-shots.mjs`. The fraction measures distance along the entire Arcade stage.

In Nara, the wall at Sarusawa opens onto the stairs and lanterns of Nan’endō
at `nara-1986:0:0.174`. Kōfuku-ji’s pagoda comes into view behind it. At
`nara-1986:0:0.185`, look across the pond for the timber galleries, paper screens
and lanterns of Naramachi. Reeds and lily pads follow the shallows.

At `0.23`, look through the tall vermilion gate to the smaller gate at the end
of the lantern walk. A bronze temple bell hangs to the left at `0.252`.
The road then curves past the Great Buddha Hall at `0.386`. The Real view
brings the hall forward to the far bank and keeps the original distant view
from the mountain. The relative scale of the gates, compressed temple grounds
and belfry placement are artistic choices.

On the climb, a pair of lit approaches marks the hillside inns at `0.662`
and `0.674`. At `0.998`, the road continues into a fictional tea stop and
lookout at Wakakusa. The timed course still ends at the original crest.

In Kyoto, the view down Shijō takes its composition from `public/assets/screens/course-kyoto-v1.webp`.
The Real scene moves Yasaka’s gate closer to the bend and adds tiled eaves, stone lanterns, taller
inns and a kerbside row of maples. Three layers of wooded hills sit beyond them. Summer scenes
keep green slopes and clear pavements. The route and driving surface are independent of this dressing.

The two Kamo crossings have different silhouettes. At Shijō, fluted bronze lanterns
lead to Kikusui on the left and Minami-za on the right. Summer opens the rooftop
beer garden and takes down the theatre's autumn playbills. At Marutamachi, opal
globes lead to a clock café and a timber inn with a dining gallery overlooking the water.
Both corner businesses there are fictional. The clock always shows ten past five.

Along Higashiōji the maples open onto the steps of Chion-in. The approach is
shortened to keep the upper gallery in view from the bend. On Horikawa, watch for
the stone crossing to Nijō Castle and the turret beyond it. Two breaks in the
plaster wall at Nishi Honganji line up with separate timber gates and halls.
These are visual approximations. `kyoto-sites.ts` gives their positions in course
metres and keeps foreground trees clear of the approaches.

- The pixel and clean pictures are unchanged by the round: every change sits behind `isRealPicture()` or inside
  `src/game/three/real/`, and a world is built for one picture family (real, or pixel and clean), so a Settings change
  across the two builds a fresh world. The final sweep found two changes that had reached them and put both back (see
  Known gaps, Old pictures); their draw calls, triangles and frames now equal the round's base on every course checked.
- Renderer: three.js on WebGL 2. No engine change was needed.
- Round 26 built it around one night-rain photograph of Tokyo. Round 27 took it across the five 1986 courses and their
  hours (dawn, golden hour, dusk, blue hour, rain by day) against the per-course mock-ups in `art/reference/mockups/`,
  and closed most of round 26's known gaps. Each area's doc has a section per pass.

## What it draws

| Area | What the player sees | Code | Details |
|---|---|---|---|
| Pipeline | HDR world, car composite, reflections, ambient occlusion, rain, bloom, halation, fine linework and grain | `real/pass.ts`, `real/pipeline-glsl.ts`, `real/story-ink.ts`, `real/scale.ts`, `real/shadows.ts`, `real/ao.ts`, `real/scene-census.ts`, `real/thin-wires.ts` | [pipeline](real-picture/pipeline.md) |
| Cars | Pixel-art cars and street people in whole-pixel cells, broken tail-lamp and head-lamp tracks on the wet road, rain beads, spray plumes, contact shadows, parked period cars | `real/car-layer.ts`, `real/parked-*.ts`, `tail-streaks.ts` | [cars](real-picture/cars.md) |
| Road | Wet asphalt as water pockets between the stones, rain rings, 1986 paint and street furniture, covers, kerbs, pipe rails and guard rails | `road.ts`, `real/road*.ts`, `real/ground-detail.ts` | [road](real-picture/road.md) |
| City | Glass offices, tiled and stuccoed blocks in a 1986 palette, lit and furnished rooms, shop fronts in their trades' light, signs, neon and street clutter | `period-city/*`, `real/city*.ts` | [city](real-picture/city.md) |
| Light and air | Per-course moods, physical sky with three cloud layers, sun shadows, haze and ground mist, lamp halos and lit rain cones, rain, stars | `real/light*.ts`, `real/rain.ts` | [light](real-picture/light.md) |
| Nature | Street trees, cedar and maple forest, ground cover, fallen and falling leaves, pines, water | `real/nature-*.ts`, `forest-mass.ts` | [nature](real-picture/nature.md) |

## The frame

Shadow maps → world (RGBA16F, linear HDR, alpha = 1 − gloss, capped near 1080p) → car layer (whole-pixel cells
targeting 810 rows for the racing cars, pedestrians and parked cars) → anti-aliasing and car composite →
reflection trace with ambient occlusion and volumetric light → reflections on wet ground → late layer (rain, spray, lamp glow) → bloom →
output (exposure, grade, halation, ACES, paint, contours, grain, dither, vignette, HDR on supported displays). The table of stages and the 28–30 render passes of
a frame are in [pipeline](real-picture/pipeline.md).

## Rules that hold across the areas

- **The old pictures do not change.** A pixel or clean world never creates the real pass, the real light rig or any
  real program, and one built after a visit to real compiles what a fresh load compiles: the real fog and sky-view
  patches to three's shader chunks are undone when the last real world is released. Proofs:
  `scripts/real-picture-switch.mjs` (`startup`, `switch`, `mask`, `proof`). `proof` fails by itself on shader errors,
  unlinked programs, undrawn meshes, and draws, triangles, programs, uniform values or program sources that differ
  from a fresh load.
- **Materials shared across worlds are kept per picture family** (the city's sets, the moat water's road ceilings, the
  overhead wires).
- **Lane markings stay readable in every mood.**
- **One owner for a lamp's reflection.** The image of the lens in the water owns a lamp's light on the wet film
  ([wet-lamps](real-picture/wet-lamps.md)); the traced reflections mirror the body and the world. The image reads the
  road's film as it stands (zero travel), so it stays broken at speed.
- **One car-or-world test.** `carLayerInFront` / `carLayerFrontDepth` decide it for the composite, bloom, trace and late
  layer.
- **Gloss travels in the HDR alpha** (`decorateRealGloss`); a material gives up the share of its environment specular
  that the reflections replace.
- **Units.** Pre-exposed scene-linear; street lamps in candela with inverse-square fall; exposure locked per mood.
- **Static sun shadows are cached.** Scenery is drawn into the key light's map once per step of the light's snapped
  frame; trees' shadow batches are held between steps (`holdTrees`), so their level-of-detail changes do not redraw it.
- **Art.** New files only, under `public/assets/r26/<area>/` and `public/assets/r27/<area>/`; approved art is never
  replaced. Round 26's prompts and build commands are in `docs/art-prompts/r26-*.json`; round 27's four atlases are
  built by `scripts/build-r27-nature-*.mjs` with no generator.
- **A lamp has two levels** (round 27): `realLight.lamps.intensity` is the light it throws, `lamps.lens` the glow at
  its lens. Through the golden hours the first is 0 and the second is not; halos, lenses and the cars' glass glints
  read `lens`.
- **Nothing compiles after GO** (round 27). Every program a course can draw is built during the countdown
  (`shader-warmup.ts`); a new material joins the scene at `setCourse`, hidden if need be, so the warm-up sees it.
- **A switched or restarted world equals a fresh load** on every course: draws, triangles, programs, uniforms and
  pixels (`scripts/real-picture-switch.mjs --mode proof --scene <scene>`). Two exceptions stand, both in the old
  pictures (Known gaps, Old pictures): arcade 0's trunk-shadow count, as on the base, and an intermittent one at Kyoto.
- **A change that costs more than 0.3 ms comes with a saving or a rung** on the quality ladder (`real/scale.ts`).
- **On Apple GPUs, judge speed by frames drawn back to back**, not by the GPU timer: ANGLE Metal's `TIME_ELAPSED` is
  a span, not GPU work ([pipeline](real-picture/pipeline.md), "Timing on the M1 Ultra").

## Speed

### Round 28 (Apple M1 Ultra, 1920×1080)

Lamps on wet roads, spray, paint and wheels ([wet-lamps](real-picture/wet-lamps.md), [cars](real-picture/cars.md)).
Each part was switched on and off on alternate frames of one page in Tokyo's night rain, and the paired difference read:

| Part | Cost of a frame |
|---|---|
| The lamp images' optical model against the painted columns | 0.14 ms |
| All the lamp images | 0.15 ms |
| Spray, droplets and tyre sheets | 0.27 ms |
| Nothing changed (the error of the method) | −0.56 ms, 95% interval −1.27 to 0.37 |

So none of them costs more than the method can see. Counted at the same place, old source against new:

| Scene | Draws | Triangles | Programs | Textures |
|---|---|---|---|---|
| Tokyo, night rain, braking | 423, now 424 | 1.905 M, now 1.905 M | 296, now 298 | 365, now 363 |
| Kyoto, night rain, braking | 448, now 366 | 2.151 M, now 1.725 M | 299, now 301 | 357, now 355 |

(In Kyoto the car stands a little further to one side now, so part of that drop is what the camera sees.)

The whole frame, old source against new, 1920 × 1080, one browser, 58 matched rounds of 12 frames in a/b/b/a order (23-24 December;
`output/nurete/perf/pair.log`, `pair-1224.log`). The control column is the same code against itself in the same block:

| Scene | Old | New | Difference, 95% interval | Control |
|---|---|---|---|---|
| Tokyo, following at 33 m/s | 13.9 ms | 14.2 ms | +0.40 ms, 0.28 to 0.47 | +0.05 |
| Kyoto, following | 16.4 ms | 16.5 ms | +0.21 ms, 0.10 to 0.28 | +0.05 |
| Kyoto, following, repeated | 15.9 ms | 16.0 ms | +0.20 ms, −0.01 to 0.31 | −0.07 |
| Tokyo, braking | 18.7 ms | 19.5 ms | +0.62 ms, 0.12 to 2.12: noisy, size unknown | −0.07 |
| Kyoto, braking | 16.5 ms | 16.4 ms | +0.13 ms, −0.11 to 0.21: inside the noise | −0.11 |

So the pass costs about 0.4 ms a frame in Tokyo and 0.2 ms in Kyoto. Two more following blocks were too disturbed to use.
The machine was never quiet, so read the differences and not the frame times. These builds predate `flat-corner.ts`.

The change of 24 December (rain-struck puddles, the spray cloud) was timed the same way against the source just before it
(`pair-refine-1224.log`): Tokyo braking −0.03 ms, −0.15 to 0.11, control −0.07; Kyoto following −0.25 ms, −0.47 to −0.04, control −0.22.
Neither differs from its control. Tokyo following (control +0.45 ms) and a first Tokyo braking block (74 ms frames) were too disturbed.

### Round 27 (Apple M1 Ultra, 1920×1080, Chrome 160 on ANGLE Metal)

On this machine the GPU timer does not measure GPU work, and a frame is bound by the main thread and by the GPU
process's work on the draws, not by the world's pixels. Speed is read from frames drawn back to back ("unthrottled")
and from the intervals of paced drives. Round 27 was measured twice against round 26's tree (`c69e000`):

- **Before the round's speed pass**, on a quiet machine (load average 2-5, 2026-12-10): round 27 cost 1.0-3.3 ms a
  frame more than round 26 in motion; Nara and both Irohazaka points missed 60 Hz and Aizu was marginal.
- **On the merged tip** (`da57346`, 2026-12-11), with other sessions' simulators, renders and builds on the machine
  (load average 208-307). Base and tip were alternated so both saw the same load; the differences are firm, the
  absolute times are loaded ones.

| Scene (moving at 100 km/h) | Unthrottled frame, round 26 → 27 | 27 − 26 | Before the speed pass | Paced drive on the tip: interval p50, over 20 ms |
|---|---|---|---|---|
| Tokyo night rain (`tokyo:0:0.95`) | 5.71 → 7.00 ms | +1.30 | +1.80 | 16.6 ms, 0.0% |
| Tokyo night rain drive (`tokyo:0:0.25`) | 5.99 → 7.03 ms | +1.04 | +2.22 | 16.7 ms, 0.0% |
| Tokyo dawn (`tokyo:1:0.3`) | 6.65 → 7.23 ms | +0.58 | +2.85 | 16.7 ms, 0.0% |
| Irohazaka (`0:0.3`) | 8.97 → 9.13 ms | +0.16 | +1.12 | 16.7 ms, 0.3% (round 26: 20.4 ms, 53%) |
| Irohazaka (`0:0.45`) | 9.95 → 9.98 ms | +0.03 | +1.01 | 16.7 ms, 0.3% (round 26: 19.8 ms, 47%) |
| Nara (`0:0.5`) | 9.60 → 10.82 ms | +1.23 | +3.33 | 16.7 ms, 0.4% |
| Aizu (`0:0.45`) | 6.42 → 7.22 ms | +0.81 | +2.64 | 16.6 ms, 0.5% |
| Kyoto (`0:0.262`) | 5.08 → 6.64 ms | +1.56 | +1.11 | 16.7 ms, 0.0% |

- **60 Hz** holds on the paced drives in every scene measured (stretches of 124-264 m at 50-95 km/h, the quality
  ladder off, as captures run). Round 26's tree misses at both Irohazaka points in the same runs.
- **Not confirmed.** The final tip was never timed on a quiet machine. With the ladder on, as players have it, the
  longer and faster drives at Irohazaka (77 km/h) and Nara (67 km/h) still miss under that load (18.9-23.5 ms p50,
  on rungs 1-4); whether that is the speed or the ladder's own timer is open, because the load swamped both check
  drives. Tokyo's dawn stays on rung 0 at 16.7 ms. Kyoto's gap did not shrink.
- **What the speed pass cut.** The real picture culls the city's flora once per view instead of plant by plant every
  render (1.7 ms of main thread a frame at Nara, 0.4-0.7 at Irohazaka); the parked cars draw as one batch per
  material and only when in view (55-110 more draws a frame became 8-9); the static shadow bookkeeping fell from 0.53
  to 0.13 ms a frame.
- **What is left.** The parked cars are the largest single addition where they stand (1.13 ms at Nara, 0.45 at dawn).
  Drawing the ground cover costs about 0.7 ms at Nara in motion. At Irohazaka the static shadow map's redraws cost
  0.3-0.4 ms and the cars' reflection probe 0.5-0.7 ms.
- **The quality ladder** (`real/scale.ts`; on for players, off in automated captures) now drops what costs the CPU first: rung 1 the
  parked cars and half the leaves, rung 2 the ambient occlusion and the wet film's pockets, then world resolution and
  reflection steps. A step that saves less than half of what it predicted is undone, so a CPU-bound scene no longer
  falls to half resolution for nothing. The pixel cars and the HUD never change resolution.

The full tables, the per-area costs and the method are in [pipeline](real-picture/pipeline.md) ("Fifth pass",
"Sixth pass", "Final state").

### Round 26 (Apple M4 Max)

Measured on an Apple M4 Max at 1920×1080 with paired in-page frames (`scripts/real-picture-perf.mjs`) on
2026-12-08, merge `322f5f77`, before round 27. Other builds were running on the machine, so only the paired differences are firm.

| Scene | Whole frame, GPU |
|---|---|
| Tokyo night rain, standing (`tokyo:0:0.95`) | 8.3–9.1 ms (the pixel picture at the same spot: 13.4–14.0 ms) |
| Tokyo night rain, 100 km/h over 1.4 km (`tokyo:0:0.25` → `0.45`) | median 7.9 ms, p95 15.5 ms, 4.3% of frames over 16.7 ms; CPU median 3.8 ms, p95 5.2 ms |
| Tokyo dawn, dry (`tokyo:1:0.9`) | 8.4–9.1 ms |
| Nara day (`nara-1986:0:0.5`) | 9.6–11.3 ms (read under heavier load) |

What each part costs at night (ms saved when it is switched off, 95% interval):

| Part | Saving |
|---|---|
| Everything after the world pass and car layer | 0.99 [0.52, 1.31] |
| Reflections | 0.70 [0.50, 1.29] |
| Bloom | 0.18 [−0.28, 0.67] |
| Cars: meshes, layer, composite, head lamps, shadows | 4.09 [3.71, 4.32] |
| World at 75% linear resolution | 1.98 [1.44, 2.40] |

By day the chain after the world costs 1.2–1.3 ms, the cars 2.1–2.3 ms, the sun shadows 0.7–0.9 ms and the street
canyon's sky share 0.18–0.25 ms.

The target was about 8 ms of GPU time for the whole frame at 1080p. The night drive's median meets it; standing
frames sit just above it. A second run of the same drive read a median of 9.9 ms with p95 17.6 ms and 5.9% of frames
over 16.7 ms, so the tail is not yet inside a 60 Hz frame; its spikes (up to 27–34 ms) are not attributed.

Of the cars' 4.1 ms, drawing the cars and people into the layer's cells is about 1.0 ms and their lights 0.64 ms; the
other 3 ms or so are the layer's own stages and the pipeline's reads of it, whatever it draws. That fixed cost is the
largest lever left.

At 2560×1440 the real picture reads 9.1–9.3 ms (the world stays capped near 1080p) and the pixel picture 15.0–16.4 ms.

GPUs without float render targets: half-float only gets the clean picture; none gets the 2D compatibility renderer.

## Looking and measuring

- Frames: `node scripts/real-picture-shots.mjs --url <dev server> --scene tokyo:0:0.95 --rain 1 --out <dir>`
  (scenes are `<route>:<chapter>:<lap>`, comma-separated; routes `tokyo`, `irohazaka-1986`, `nara-1986`,
  `aizu-wakamatsu-1986`, `kyoto-1986`, `arcade0`–`arcade2`).
- Sheets: `node scripts/real-picture-sheet.mjs --out sheet.png --row "BEFORE=a.png,AFTER=b.png,TARGET=c.png"`.
- Timings from more than one checkout at once: run them under `scripts/lib/capture-lock.sh`.
- Cost: `node scripts/real-picture-perf.mjs --url <dev server> --scene tokyo:0:0.95 --toggles null,post,ssr,bloom,cars,scale75 --rain 1`
  (alternates baseline and variant every drawn frame in one page; only paired numbers mean anything on a busy machine:
  under heavy load the same chain after the world read 3.2 ms instead of 1.0).
- Live switches: `window.__soraReal.configure('<area>', { ... })`; each area's doc lists its options.

## Known gaps

Round 28 (2026-12-23) worked on wet roads, spray and the cars. What it leaves:

- **Between two street lamps** the road close to a wheel is nearly black: about a third of a wheel close-up is at level
  2 of 255 or less. Little light falls there. Raising the fill light four times over barely changes it.
- **Spray is drawn, not simulated.** Wheels throw it by speed, load, steer and brake, and it keeps its own momentum. It
  does not flow round another car or land as new water on the road.
- **Reflections of what is off the screen** come from the lamp model and the sky probe only. A building that leaves the
  frame leaves the road too.
- **Small water details still sparkle at speed**, about as much as before round 28. One-frame blinks per 10,000 road
  pixels in Tokyo's night rain, old source and new: low camera 458 and 415, chase 251 and 231, low quarter under
  braking 523 and 560.
- **Cars at four samples a pixel** (`cars.supersample`) stay off: their cost could not be timed.

The rest is as of round 27 (2026-12-10). Each area's doc lists its own leftovers in full.

**Closed in round 27** (they were on this list after round 26): the near walls at the Tokyo start (glass offices over
a boutique and showa shops), the wet asphalt's smooth gold columns (water pockets between the stones), the tail-lamp
tracks' missing hot core and comb sides, guard rails past the shops (pipe rails), one honey colour from every shop
(pools and spots by trade), unfurnished office floors, rain beads that popped, lamp light reaching the cabin, the
cool plate, no ambient occlusion by day, the cedars, the clouds, windows stamped flat at dawn, Irohazaka painted
two-way, the clean picture's slower start, and the code findings #8, #9, #11's rescans, review 3's #8 and #16, cars
never disposed, and a glass cell taking a figure's depth.

Against the target photograph (night rain, Tokyo):

- **Pavements.** Soaked paving is as dark as the road now and mirrors the rail and the vending machines, but shop
  windows do not mirror in it at the hero's camera height, and the yellow kerb paint, tactile blocks and steel grates
  stay bright when soaked.
- **Tail-lamp tracks.** Measured on the first pass (red share .39, hot share .05, 3.3 runs a row; the target .35, .04,
  2.7); the column was narrowed afterwards and not measured again.
- **The cars.** The body's night tone is still judged on the stock hatch; the other five bodies were not captured at
  night. One material per seated driver and one shadow proxy per car are not built.
- **Parked cars barely register at game scale.** Tokyo's shop rows stand 3.3–3.6 m from the road's edge, too close
  for a car beside the pavement; they need set-back forecourts (city) or lay-bys outside the driven width (road).
  The planner and its test are ready for both.

The other courses and hours, against the mock-ups:

- **Foliage edges flicker in motion.** Leaf cards are alpha-tested and the world pass has no multisampling; the cure
  is a multisampled world pass with alpha-to-coverage. A few crown cards seen edge-on at Irohazaka `0:0.5` draw as
  dashes.
- **Fallen leaves** strew the road near the car; beyond about 15 m they are sparser than the mock-ups, and the open
  ground between Irohazaka's legs reads brown.
- **Dusk skies** are deeper than they were but still short of the mock-ups' crimson. Kyoto `0:0.5` stays a twilight
  by design.
- **Rain by day.** The deck is held darker, but the road's middle distance still mirrors the bright band low in the
  sky, and Irohazaka's walkway goes near black when wet.
- **Kyoto's canal side** (`0.5:0.453`) has no houses on the right and no planting between the rail and the water.
- **Not built:** entrance steps, door mats and side-wall air conditioners; a kissaten and a tobacco window on the
  Tokyo dawn frontage; box hedges along the pipe rails; moss, ferns and ivy on walls; Nara's and Aizu's verges; gaps
  in the pipe rails at doors (they are visual only).
- **Sun shadows.** Crown shadows keep the last step's pose between redraws of the static map; the penumbra does not
  widen with distance; the street canyon's sky share ignores eaves (tried, not adopted), crowns and side streets. The
  shadows' cost was cut (enclosed car parts no longer cast; 169 → 123 redraws in a dawn drive) but not measured again
  against its 0.3 ms target.
- **Irohazaka's paint.** Second Irohazaka is painted one-way uphill (two lanes, a white dashed line), which is our
  reading of the road since 1965; the 1986 pattern itself is not verified and the mock-ups show a yellow centre line.
  `configure('road', { oneWay: 0 })` puts the two-way paint back. The pixel picture and the driving rules are
  unchanged.

Speed (the numbers are under "Speed" above):

- The merged tip has not been timed on a quiet machine, and with the ladder on the longer drives at Irohazaka and
  Nara miss 60 Hz for a cause not yet separated (the speed, or the ladder's own timer).
- **Parked cars** still cost 7-9 batch draws of about 30 GL calls each where they are in view. Their cull uses the
  previous frame's view, so a car can be missing for one frame after a camera cut.
- **Levers named and not pulled:** a static shadow map that shifts by whole texels and redraws only its uncovered
  edge; fewer nodes in the race cars (1,800 of the 2,600-2,900 nodes walked a frame are the eight coupes, hidden or
  not); one draw for the ground cover's five tuft meshes and one program for fallen and falling leaves; a cache for
  the tree batches' per-frame walk.
- The switch proof builds its worlds dry, so it does not cover rain.

Old pictures:

- Checked against the round's base (`c69e000`) in the final sweep, with the switch proof's pixel chain served from
  both trees: draw calls and triangles equal at arcade 0, Tokyo `0:0.95`, Irohazaka `0:0.3`, Nara `0:0.5`, Aizu
  `0:0.45` and Kyoto `0:0.262`; the rebuilt frames differ in at most 16 pixels. Two leaks were found on the way and
  fixed: every painted townhouse front also built the plain lattice front behind it (an `else` that became the wrong
  `if`'s in CITY's fifth pass; 0.06% of arcade 0's pixels), and the coupe's cabin and brakes had stopped casting sun
  shadows in every picture (91 draws fewer at arcade 0, same frames). `tests/real-picture-old-geometry.test.ts` pins
  every lot of a street through all the districts to the base's geometry in both pictures.
- Arcade 0's pixel and clean worlds fail the switch proof on one count: a rebuilt world's trunk shadows draw 40,840
  triangles against a fresh load's 41,820. The base of round 27 (`c69e000`) fails the same way; no pixel differs.
- At Kyoto `0:0.262` a pixel world built on a page that began in the real picture sometimes differs from a pixel
  page's own in two spots low on the wet pavements (the pixel picture's lamp columns): 0.4% of pixels, 0.02% by more
  than 12 of 255 (356 pixels), which fails the switch proof. It comes and goes between runs of the same code, and a
  second rebuild on that page keeps it. Without the final shadow fix it failed 1 run in 6 (the others within the proof's
  tolerance); with the fix, 5 in 7, before and after the townhouse fix alike. The fix only reads the real picture's batches'
  spheres every frame, so it likely shifts the real race's timing and the cause depends on it; it was not found. The
  worlds' draw counts, triangles and recorded material values are equal, the lamp and shop lists the columns read are
  sorted with a tie-break, and a page that only ever draws the pixel picture matches to the pixel. Players switching
  from real to pixel mid-race at Kyoto could see this; a fresh load cannot.
- Under heavy machine load the switch proof sometimes records a fresh pixel or clean page's frozen frame as 0 draws
  though its image matches; the same proof run on its own passes.
- The old pictures' shaders keep two `smoothstep` calls with reversed edges (`tail-streaks.ts`,
  `period-city/materials.ts`), left because a change would alter their programs.

Code:

- Many tests still pin source or GLSL lines (review 2 #10), and round 27 added more.
- A frame allocates about 330 KB, mostly inside three.
- Three programs use 15 of the 16 texture units: the city's frontage, the asphalt and the cars' line stage.
- `cars.parkedPass 1` (the parked cars' second pass, kept as a measuring switch) can go.

The following choices from round 27 can be reviewed independently of the default picture.

| Decision | To reverse |
|---|---|
| Glass-walled offices over a boutique and showa shops on the Tokyo start lots | no switch |
| Invented shop, tenant and sign names (ホテル 湯の花, 旭光石油 and the rest) | `city.signage 0`, `city.streetKit 0` (build time) |
| Shop-houses on the Tokyo dawn frontage at 1990–2215 m, where the lawns were | no switch |
| Thinner crowds on rainy evenings | `city.crowd 4` |
| Car cells at 360 rows (was 470) | `cars.gridRows 470` |
| Parked cars with invented period marques, on | `cars.parked 0` |
| One-way paint on Second Irohazaka | `road.oneWay 0` |
| Yellow kerbs, lettering and street furniture of the period | `road.periodPaint 0` |
| Pipe rails on the shopping streets | no switch |
| Tokyo's dawn as a sunrise (sun 1.5° up); golden hours with the sun 2° up | `light.keyAim 0` for the golden hours |
| Fallen leaves up to 1.5× life size | `nature.roadLeaves 0` |

`area.option value` is short for `window.__soraReal.configure('area', { option: value })`.
