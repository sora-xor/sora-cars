# Lamps, wet roads and spray (round 28)

What a lamp does to a wet street in the Real picture, and the rules that keep it looking like water.
The code is in `src/game/three/real/lamp-image.ts`, called from the Real branch of `tail-streaks.ts`.

## One model for every lamp image

A wet road is a mirror broken into facets. The light a road point sends to the eye from a lens is

    lens radiance x Fresnel x (share of the visible facets tilted to mirror some part of the lens)

The tilts follow a GGX slope distribution. The lens covers a small box of tilts. Nothing else shapes the image, so:

- it is tall and narrow, and it breaks up along the view before it breaks up across it;
- it widens and dims together on rough film, and closes to the lens's own outline in standing water;
- it starts at the lamp and is hidden close behind the bumper, where the lens points over the road.

| Surface | Slope width | Where |
| --- | --- | --- |
| Water film over the stones | .082 | gloss from about .74 |
| Standing water, calm | .0105 | gloss above about .95 |
| Standing water, rain falling on it | up to .052 more (`LAMP_WATER.rain`) | the same places, in a shower |
| Bare tops of the aggregate | .235 | where the film breaks, and in a tyre's froth |

Waves the pixel resolves tilt the mirror. Waves it cannot resolve, or that the exposure smears, widen the
slopes instead. That exchange keeps the image steady as the camera moves.

In rain the drops keep ring waves on a puddle, so it carries the lamp much as the wet asphalt round it does. Until
24 December puddles stayed calm in any rain. They showed the lens's exact outline or nothing, and behind a braking car
they lay in the red as black holes with torn edges. In the low braking view in Tokyo the road darker than 8 of 255 fell
from 2.1% to 0.2%. Without rain nothing changed: calm water still holds the outline of the glass.

`lampImageShare` is the CPU copy of the formula. The tests compare it with a brute-force sum over the lens.

On dry asphalt there is no image. The lens lights the road by distance and angle (`LAMP_DRY_POOL`).

## Measure the road from the camera

Slopes and footprints under a lamp image come from `vStreakNear`, the road point relative to the camera. World positions
lie kilometres from the origin, where a float steps by .1 to .25 mm. With the camera near the road that is a whole pixel,
and slopes taken from it scattered single red and black pixels over the water.

The asphalt itself (`road.ts`) had the same fault. It takes its footprint from `vViewPosition` now. To know which way
the road runs it used to invert a matrix of these differences, which near the camera gave a random direction per pixel.
The distance along the road is kilometres too, but the distance across it is a few metres and exact, so both
directions come from that one. Where across is not a right angle from along (a side street's mouth) the old way holds.

## One owner for each reflection

The analytic image owns every lit lens. The screen-space trace no longer hands lenses over: its mask cut brown
bars and black holes into the red. `cars.lampReflect` is 0 and `pipeline.lampRadiance` is out of reach.
To see the older painted columns, set `cars.streakOptics` 0 and `cars.lampReflect` 3.

## The traced reflections

- A ray that skims the road from a camera near the ground no longer hits the asphalt it left. It must climb clear
  first. Kerbs and cars still count at once. The rule holds at every angle: a fallen leaf is drawn a centimetre or
  two above the film it is stuck to, and still water mirrored that gap as a slab under each leaf.
- On a film the first blur level also spreads the reflection sideways, by the facets of the lamp model
  (`pipeline.sideScatter` 1). Its eight rows read different columns, so the 24 samples it always took stand evenly over
  the whole spread. The reach grows with the distance of what is mirrored: a car two metres on keeps a tighter edge than
  the street behind it. The change
  is small: one to five levels of 255 beside the mirrored edge measured in Shinko Rain. (The ruled vertical line in Shinko
  Rain's ground view is not a reflection. It is the edge of a painted lane line running under the camera.) Tilting
  single rays at random was tried first. It added noise and showed no visible gain.
- Glints on the film are exposed over .45 of the camera's half-frame travel (`soraWetSweep`). At .29 single glints
  blinked behind a braking car. At .62 a third fewer pixels blinked in Tokyo (154 against 231 in 10,000), but at
  116 km/h the wet stones lost most of their relief. .45 lies between: against the old source it blinks 9% and 8% less
  in two views and 7% more in a third.
- The dark patch a car leaves on a wet road (`car-shadows.ts`, `WET_MIRROR`) hides only what the film mirrors. It
  weakens as the eye looks down and more of the light comes from the stones (`mirroredShare`).
- Still water reads the half-resolution trace through a quadratic spline over 3 x 3 texels. Bilinear filtering over
  2 x 2 drew every mirrored roof and rail as stairs.
- Rough film hides the march's jitter in its blur. Still water shows it as a halftone, so the rays of a pool march
  in step, with a third more steps and two more halvings.

## Spray, rain and air

- Spray noise fades to its mean before a noise cell is finer than a pixel. Without this it becomes blocks.
- At speed the rear wheels' mist closes into one soft cloud with the tail lamps faint inside it (`PLUME.cloud` 2: up to
  three times as dense at 46 m/s and above, no gain at 13 m/s). It starts 4 m from the lens and is full at 9.5 m, so
  the driver follows a cloud but sees over their own wake. Touring cars at Spa in the rain of 1987 look like this; in
  slow corners they throw almost nothing.
- Light passes through thin, torn edges and is spent in the dense core (`1 / (1 + 1.15 x optical depth)`).
- Drops throw light forward. Spray between the lens and a lamp is much brighter than spray beside it.
- Water has no colour. The night fill is slightly cool, never blue.
- Dry tyre smoke joins into one trail and takes the hour's light and the lamps'. All its puffs read one noise field
  fixed to the street. A field for each puff averaged out where they overlapped and left a smooth tube. The folds thin
  the trail and never cut it: cut, it lay on a dark road as a row of white lozenges.
- Stop lamps are filament bulbs (`brake-lamp.ts`): about .1 s to come up, .08 s to go out. The lens, its image on the
  road, the red in the spray and the glow on other cars read one level per car (`carLayerInputs.braking`), so they
  rise together. They had switched on in one frame. The pixel and clean pictures keep the switch.
- By day the sky outshines the brake lamps. In full daylight spray and smoke keep a fifth of the lamps' light
  (`SPRAY_DAY_TAIL`), and dry asphalt a twenty-fifth (`BRAKE_DAY_GLOW`). Before, smoke came out pink and the shaded
  road behind a braking car purple.
- An oil slick on a wet road floats on the water (`oil-slick.ts`, `OIL_FLOAT`). It keeps the road's gloss, stills it, and
  shows interference bands. It had been drawn as dry asphalt, a grey oval in the rain. The sheen is stronger than real,
  more so at night (`OIL_SHEEN`), because the slick is a hazard and the driver must see it.
- Spray and smoke take the sky's own light at each hour (`skyLightShare`). They had read the lamps' hour, which counts
  dusk as full day, so spray in Kyoto and Aizu glowed blue-white.

## Rubber and leaves

- A skid mark builds up over .28 s and its leading end stays bare until the next stretch joins, so it has no square
  ends. Close to the camera it shows the tread's ribs. A soaked road takes no rubber, even after the rain stops.
- Leaves in the air take the street lamps' light like the plants below them, and pass part of it through the blade.
  None comes within 2.4 m of the camera.

## Switches

`window.__soraReal.configure('cars', {...})`: `streakOptics` (1), `streakRough` (1, scales the film's slopes),
`streakSource` (2.4, the lens's radiance), `streakHead` (.8, head lamps against tail lamps).

Shader source sits in strings, which TypeScript cannot check. `tests/real-picture-lamp-image.test.ts` scans these
files for words GLSL reserves; one of them (`cast`) once took every lamp image out of a frame.
