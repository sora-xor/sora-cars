# SORA CARS

SORA CARS is a multiplayer arcade racer for SORA Nexus. Race two to eight
drivers on equal terms for XOR on a commissioned Stock network. Pick a public race or set
the circuit, grid size and per-driver stake to host one. Single races default
to **1 XOR per driver**. Each driver connects a wallet to approve **Join**
and lock the agreed stake. Solo story mode, free practice and street runs
are available without a wallet.

The game defaults to Taira testnet. A separate [Minamoto build](docs/stock-entry.md#build-and-deployment)
targets **mainnet XOR** and requires its own verified genesis and asset
definition. Both public networks require NPoS. Local tests cover a fixed
committee and a [full committee change during a funded race](docs/stock-mirror.md#browser-entry-through-committee-replacement).
**Paid play on Taira remains blocked.** Its current validators still use BLS
votes, native account inspection rejects the new account IDs and the gateway
lacks the required Stock profile and transaction limits. Neither public
deployment has qualified for funds.

Run `npm run dev:taira` for local multiplayer at
`http://127.0.0.1:3000`, a browser origin accepted by Taira.
`npm run check:taira` checks the public network and two-driver Stock
requirements without opening a wallet. The [deployment guide](docs/stock-entry.md#build-and-deployment)
explains which wallet and validator features paid play needs.

Choose **Tournament** on the title screen or in the lobby for three races
with the same drivers. Entry costs **1, 2 and 4 XOR** per driver
in successive rounds. Approve and settle each race separately. The game
keeps [tournament standings](docs/stock-entry.md#tournament) in this browser.

The game uses TypeScript, Vite and Three.js, with Canvas for the HUD and
compatibility rendering. The SORA flag appears on the cars, trackside signs and
menus. Nine original synth-pop compositions play locally and are available as MIDI files.

Arcade and street races start in **Real** on supported devices. The 3D world
uses the cutscenes’ warm shop lights, blue-violet shadows and autumn colors.
The camera moves through modeled streets and forests, past timber galleries,
paper windows and garden lanterns. Wet asphalt reflects lamps and tail lights.
The Hakone grid overlooks a river and a winding road on the opposite slope.
In Nikkō the cars pass a vermilion footbridge beneath flowering cherries.
Yokohama opens beside the red-brick warehouses with Marine Tower and two
illuminated ships across the water. Each course draws its colors from its
own painting.
On wide screens, Arcade opens on a front three-quarter view of the grid
and cuts to the chase camera before the start. The chase camera shifts over
the driver’s shoulder on open roads and eases toward center at speed.

Choose **Real**, **Pixel** or **Clean** in **Settings → Picture**. The game
remembers your choice. Pixel draws the whole race on an art grid with the
cutscene palette. Clean draws the scene at display resolution with a lighter
cinematic finish. Try `?picture=real`, `?picture=pixel` or `?picture=clean`
for one visit without changing your saved setting. See the [Real renderer
notes](docs/real-picture.md) and [pixel-art renderer notes](docs/pixel-art-renderer.md)
for comparison tools and graphics requirements.

Tokyo's city is generated for 1986: Kanda's shop-houses and tenant buildings
under vertical signs, the palace moats with their stone walls and turret, the
Yasukuni torii, Kasumigaseki's ministries, Marunouchi's 31 m office line, the
Shuto Expressway over Manaita Bridge and the period skyline. Floodlit 1986
landmarks stand at their places: the Diet, the Budokan, Kudan Kaikan,
Sakuradamon, the Dai-ichi Seimei colonnade and more. The Arcade courses get
Hakone's onsen towns under falling snow with Mt. Fuji beyond, Yokohama's quays
with the three towers, the Marine Tower and a moored liner, and Nikko's old
street, cherries in bloom, petals on the wind, the Shinkyo and a pagoda. The
streets are busy with pixel-art sprites of 1986 archetypes: salarymen, office
ladies, police signalling traffic, schoolgirls, gakuran boys, bosozoku lounging
by their bikes, cats, cyclists and SORA fans waving the flag at the start.
Neon flickers on the bar buildings and rooftops and tall vertical signs spell
themselves out letter by letter, pachinko bulbs chase, nobori ripple, and
searchlights sweep the night sky. SORA's airship follows the race overhead, ad
balloons trail SORA banners above the roofs, and the emblem flies on banners
across the road, on lamp banners, neon and billboards, and on the cars' roofs,
bonnets and rear windows. Every building has its
own seed; `?city=classic` shows the earlier template city.
See [the period city](docs/period-city.md).
Vehicle attribution and source details are in
[the AE86 provenance](public/assets/models/sora-ae86/PROVENANCE.md).

Japanese is the primary interface language. English subtitles accompany the
menus, story dialogue, wallet prompts and race controls. Japanese fonts are
bundled with the site, including for offline practice.

Tokyo's **暁の街道 / Road to Dawn** practice route now follows five authored
jo/ha/kyu chapters in the supplied soundtrack. Japanese titles with English
subtitles introduce changing pixel skies, street reflections and the SORA sunrise.
Music follows simulation time across pause, mute and replay seeking, without
stretching or looping the recording. These creative cue times do not establish
historically accurate scenery or calibrated human race duration.

Four more 1986 street routes join Tokyo in practice. Each has its own composed
song in five chapters, its own light and its own town:

- **いろは、空への四十八 / Forty-Eight to the Sky** climbs the Second Irohazaka's
  twenty kana hairpins from Umagaeshi to Akechidaira under autumn maples.
- **城を望む丘へ / To the Hill Facing the Castle** runs from Aizu-Wakamatsu
  Station past Tsuruga-jō's moats and up Iimoriyama.
- **蹴上、煉瓦の余韻 / Keage Brick Echo** circles Kyoto from Kyoto Tower past
  Higashi Honganji, through Gion to Yasaka's gate, to Keage and under Heian
  Jingū's torii, and back by Marutamachi and Horikawa.
- **春日、空色の稜線 / Kasuga Sky Ridge** runs from JNR Nara Station past
  Kōfuku-ji's pagoda and Nara Park, then up the Wakakusa-yama switchbacks.

The roadsides have their own locals as pixel-art sprites: maiko in Gion, under
red janome-gasa when it rains; deer grazing, lying and bowing in Nara Park; and
macaque troops on the Irohazaka guard rails.

Pick a route on the street ready screen, or open `#/street/<route id>`. Every route
is also a chapter of the story. Each is a researched draft, not a survey. [The world notes](world/README.md#local-routes)
and [the period city](docs/period-city.md#local-routes) give their sources,
pipeline and known limits.

## 走り / Driving

Practice and story races drive on a rigid-body car model: tyres that grip,
slide and drift, weight that shifts under braking and power, and contacts
that trade momentum instead of stopping a car dead. A rear-end shunt shoves
the car ahead, a glancing rail hit deflects you, a square hit at speed is a
crash. Cars take damage from every hard hit: bumpers, plates, pop-up lights,
bonnets, boot lids, mirrors and doors break away, a crushed nose loses power
and bent suspension loses grip, and at the damage limit the car is wrecked
(大破 / WRECKED) and out of the race; brushing a rail leaves no mark. Tap a
steering key to adjust your line and hold it through a bend. On a gamepad,
tilt the left stick a little for fine corrections or use the D-pad like the
steering keys. Ease the stick back to slow a lane change. On straights the
car settles when you let go, even while accelerating or pulling away after
a stop. A short tap in the opposite direction checks the slide sooner.
Hold drift and steer to slide. The car helps you straighten up when you
release drift or leave an oil patch. Hold the brake at a standstill to reverse out
of trouble; a car that gains no ground for five seconds, stuck or pointing the
wrong way (逆走 / WRONG WAY), is set back on the road by the marshals. Live
races keep the native RaceV1 rules; `?physics=native`
brings back the earlier local model for comparison. See
[the driving model](docs/driving-model.md).

## 物語 / Story

Yokohama, 1986. Aki Soramoto has repair bookings through Saturday. Her
bank will finance the land beside her workshop while its broken lift waits.
When a developer offers her six lifts, she promises a bench to a boy who
has already picked out the paint. His neighbor's shop stands on the same plot.

The eighteen chapters span three acts, twelve Arcade races and five street
races in Irohazaka, Tokyo, Aizu-Wakamatsu, Kyoto and Nara. A sixth street
chapter, **Two places set**, puts Aki at the wheel of Daichi’s bread delivery.
Load at the bakery, collect the outer-quay stamp and return to the Yokohama
depot. Daichi takes the carbon copy to the next day’s hearing.

Choose **物語 / STORY** for Japanese dialogue with English subtitles, changing
pixel-art scenes, animated radio equipment, rain, reflections and camera shots.
Enter/A, or a click or tap on the picture or dialogue box, advances dialogue; Left
returns to the previous line; L opens the dialogue log; P pauses scene motion;
Escape closes the log, and pressing Escape or Skip twice skips the scene. Captions
mark phone calls, flashbacks and time jumps. Cleared chapters add clues to the
workshop file. Races require a podium, and the harbor showdown also requires
finishing ahead of Toru Amamiya. Completing the bread round unlocks the hearing. The after-race scene states the result, and the
results lead on to the next chapter after a clear; after a miss, Retry goes straight
back to the pre-race garage without replaying the introduction. Local progress does not mint
NFTs or move XOR. Each chapter now has an optional **工房の寄り道 / Workshop
pit stop** with its own crew conversation and recommended design. Visit from
the story menu or results, browse the NFT garage, then return to the chapter.
The chapter context survives reload at `#/shop/story/0` (chapter numbers are
zero-based). Checkout uses the existing Iroha Connect purchase path, displays
the pinned network, buyer, exact XOR asset and price, and a separate fee cap.
A transaction receipt does not grant ownership: fresh wallet inventory must
list the NFT before it can be equipped. The default development collection is
unconfigured; live purchases require the qualified native market release.

The story and its illustrated institutions are original fiction. Historical and
thematic sources, art prompts and validation limits are in
[the campaign design](docs/story-campaign-design.md).

The collectible garage includes six crew-designed NFT liveries and two visual
kits, with exact-price XOR purchase review and optional explicit NFT race stakes.
Current RaceV1 competitive physics retains equal performance. Native market/item
custody and wallet integration are implemented; native runtime, deployed wallet
interoperability and separate performance upgrade classes remain open gates.

The garage’s **整備ノート / tech tree** (`#/tuning`) sells 20 performance parts for
prize money earned in local practice and Arcade story races. Choose a course to
see the crew’s pick, estimated time gains and practice prizes. Pin a route
through an engine, turbo, chassis or body fork to preview the complete build
and remaining cost. A pinned goal shows the placing and clean sectors that
would pay for the next part. Undo purchases before leaving the notebook.
Own both options in a fork to swap for free and save a setup for each course.
Changing course leaves the car alone until you choose **FIT SAVED**.

The **pre-race garage** shows the weather, objective and rival builds. The crew
recommends useful free swaps before purchases. In practice, each of four
clean sectors earns a quarter of the bonus when you finish. Longer courses
pay more. The results show the prize, clean sectors and next part for your
goal. Tap that part to inspect it. **EQUAL CARS** gives everyone the stock
tune. Live XOR races, proofs and 1986 street runs always use equal cars.

`npm run balance:garage` regenerates the simulation report and the cards’ time
estimates. `npm run balance:garage -- --practice` compares opening purchases
and all 16 finished setups in traffic. `npm run balance:garage -- --progression`
follows new garages as they spend prizes and move up the fields. With the
development server running, `npm run test:tech-garage` checks purchases,
practice results and the return to the notebook on desktop and mobile. See
[the garage tech tree](docs/garage-tech-tree.md).

**カスタム工房 / Build your car** (`#/custom`, from 車庫 / GARAGE) picks one of six
1986 bodies, each named for SORA's sky: 天空86 TENKU 86 (the licensed AE86),
翔 MR KAKERU (a midship wedge), 北斗 GT HOKUTO (a long-nose GT), 三日月 RE
MIKAZUKI (a rotary coupe), 雷鳴ターボ RAIMEI (a four-door hardtop) and 雲雀ターボ
HIBARI (a hot hatch). Each can be dressed with 19 paints, two-tone, stripes, a race
number, six wheel styles, lip or deppa, wings, over-fenders, a bonnet scoop, vents
or black bonnet, a slammed, demon-camber or rally stance, yellow bulbs, smoked tails,
fog or rally lamps, underglow, window film, a windscreen banner, louvres, a roof
rack or ski carrier, takeyari pipes and fender mirrors. Your car turns on a
pixel-art turntable as you build it. Practice fields bring varied
period cars, more heavily modified in tougher fields. In story mode the crew keep
the AE86s the cutscenes draw, each with their own touches, and the rivals and
host clubs bring their own cars. Builds are looks only: every body races on the
same car. Live XOR races show each racer's build to the others and to
spectators, as a signed cosmetic, and still race equal cars. See
[the period cars](docs/period-cars.md).

## 証明 / Proof workshop

Choose **証明 / PROOFS** (`#/proofs`) for an animated Japanese/English walkthrough
of traces, constraints, finite-field interpolation, commitments, Fiat–Shamir,
FRI folding and settlement finality. Alter a claimed position, change the folding
coefficient and inspect or download the exact teaching values. Animation pauses
and respects reduced-motion preferences; keyboard arrows navigate the steps.

The [F17/SHA-256 workshop](docs/proof-workshop.md) teaches STARKs.
The portable [Stock proof](docs/stock-replay.md) uses public
integer replay, SHA3-384 commitments and dual Ed25519 and ML-DSA-65
checkpoint signatures. Anyone with the evidence and a separately selected
record can run the offline verifier. The room can export the same proof.
The [wallet approval flow](docs/stock-wallet-approval.md) and
[independent ledger verification](docs/finalized-settlement.md) are separate.
The [native Iroha candidate](docs/stock-iroha.md) uses a distinct checkpoint
format and requires ML-DSA-65 for gameplay, spending, race votes,
execution and witnesses. Production also requires an ML-DSA-65 genesis. The [native browser room](docs/stock-entry.md) supports
paid SCP1 entry, Quick Match, optional WebRTC signaling, signed checkpoint
relay and [dispute recovery](docs/stock-entry.md#recover-or-refund). See
the [1 XOR fee tests](docs/stock-fees.md) for the isolated tariff and
spending limits. Any
eligible fee-paying account can use the [native requester](docs/stock-requester.md)
to settle a race or deliver an unpaid award to its original owner.
The [paid browser handoff](docs/stock-mirror.md#browser-entry-through-committee-replacement)
uses eight local operator processes and a PQ NPoS beacon. The race starts
under four validators and a different four finalize the payout. A driver
can [verify the relayer's settlement](docs/stock-requester.md#verify-another-payers-settlement)
in the wallet or the local requester without a signing request.
The Taira test policy accepts the original BLS history and the NPoS
election beacon. Paid entry still needs a verified voting handoff,
compatible validators and the Stock wallet service. The [paid entry
guide](docs/stock-entry.md) explains how the wallet verifies the original
chain before a race.

The December Stock proof studies measure the cost of generating and verifying
full-length race proofs. Each includes the native patch and proof-equivalence
checks. [Witnesses and polynomial composition](artifacts/stock-proof-performance/composition.md) · [Trace extensions and Merkle commitments](artifacts/stock-proof-performance/trace-extension.md) · [Nonce search](artifacts/stock-proof-performance/grinding.md) · [Constraint evaluation](artifacts/stock-proof-performance/air.md) · [Trace commitments and memory](artifacts/stock-proof-performance/commitments.md) · [Proving and verification arithmetic](artifacts/stock-proof-performance/december.md)

The native street computation has a [documented bit-reference baseline](world/native/STAGED_CONSTRAINTS.md)
with fixed polynomial, carry and public-boundary checks. Shared exact ROM
equations and constant substitution reduced that baseline's eight-car trace
projection by 58.5%. STARK security, cost and deployment qualification remain open.

Start with the [cryptography review through September 26, 2026](docs/research/2026-09-26-cryptography-update.md)
for the current research shortlist and native implementation priorities. It
covers accumulation, authenticated lookups, BitZ, ReedWeave and concrete
composition requirements, distinguishing published results, preprints and
qualified implementation evidence. The [earlier September briefing](docs/research/september-2026-briefing.md)
retains the background to those decisions.

The latest [native verifier-resource qualification](output/qualification/native-verifier-resources-attempt-1-root-review.json)
passes 119 selected Core tests. Its two-car, six-tick case contains 13 logical
components in three proofs, totaling 2,788,728 proof-stream bytes. This is 0.2
simulated seconds, not a full race or an admitted settlement envelope. The
historical measurements below belong to their respective source versions and
builds; they do not describe the current proof format or establish a speedup.
Full-duration proving, the complete security argument and Street ledger
admission remain open.
The [matching CLI qualification](output/qualification/native-final-cli-sdk-attempt-1-root-review.json)
also passes seven CLI tests and all 24 command outcomes, including independent
verification, a fresh prove/verify round trip and expected malformed-input
rejections. This does not qualify browser finality or funded settlement.

The resulting [native equality-table experiment](world/native/NATIVE_EQUALITY_EXPANSION.md)
passes five parity/bounds tests and compares 84 timing samples. Its roughly 2×
kernel improvement is not a whole-prover speedup or an admitted profile change.
The [complete proof comparison](world/native/NATIVE_EQUALITY_PROOF.md) now validates
the simpler loop in two laboratory helpers: 67 selected tests, seven proof cases,
exact proof/receipt parity and nine expected rejections. The follow-up
[prepared-source comparison](world/native/NATIVE_MEMBERSHIP_CACHE.md) passes 90
selected tests and preserves all seven proof files. Its single paired eight-car
observation changes proving from 279.8 to 253.2 seconds and verification from
113.3 to 83.6 seconds by reusing immutable circuit preparation. Proof size stays
10.83 MB for six ticks; full-race scaling and composed security remain unqualified.
The subsequent [compiled-sequence reuse](world/native/NATIVE_PROVER_REUSE.md)
removes duplicate construction in the accepted-history prover. All 94 selected
tests, seven exact proof comparisons and nine expected rejection checks pass.
Whole-process timings are mixed: the eight-car pair improves from 247.0 to
236.4 seconds, while the two-car candidate is slower. Source-hash work halves;
these single observations do not establish a general speedup.

The next [native producer integration](docs/native-execution-retention.md)
retains the exact certified write-set during real Iroha replay and persists it
with its carrier. Six producer/reopen tests and sixteen storage, handoff and
consensus regressions pass across matched production sources, along with the
final Core check. It runs in an isolated native worktree. The authentic Start
uses native RaceV1; shared Street semantics, proof-consumer integration and
settlement remain separate requirements.

The [shared Street contract candidate](docs/native-street-contract.md) now
centralizes scalar bounds, genesis and control metadata in native code and
dispatches initial checkpoints through the compiled application. Its Core
build, 63 focused native tests and 73 exact graph/replay comparisons pass,
including the 8,462-tick drive. Street remains unregistered; complete verifier
and settlement integration are pending.
The separate [retained-evidence audit](output/qualification/native-street-contract-attempt-5/audit.json)
confirms these counts, source identities and replay framing without repeating
native execution.

The [native contract in accepted-history verification](docs/native-street-accepted-contract.md)
now uses actual Core Street control, state, prefix and ranking checks. Its current
Cargo build, 74 tests, eight fresh proofs, six positive verifications and six
expected rejections pass. The eight-car six-tick fixture produces 10.84 MB in
234.13 seconds; full-duration resources, profile-family admission, finality and
settlement remain unqualified.

The [native Street compiler](docs/native-street-compiler.md) now owns the checked
arithmetic, guarded-proof modules and closed Tokyo catalog inside Iroha Core.
Its initial production build and all seven 2–8-player comparisons passed with
complete descriptor, relation-binding, genesis and layout equality. Start and
settlement now pass the complete immutable admission to the registry. All 235
selected native tests passed in that initial lane. Street profile registration, compact full-race proof
transport and complete ledger-verifier integration remain open.

The subsequent [native owned-program and accepted-execution integration](docs/native-street-owned-sequence.md)
passes production checking, 247 Core tests and its separate evidence audit.
Three local fixtures generate and verify 15 fresh proof components through the
native accepted-history adapter. Its two-car, six-tick case still needs
6,612,732 proof bytes, exceeding the current envelope. Street remains
unregistered; full-race scaling, authenticated ledger context and composed
security are not qualified by these small cases.

The [native finalized-record integration](docs/native-finalized-execution.md)
passes production checking and 51 focused tests. A real Race Start retained by
Kura now passes through the native finality and complete-record readers. A
separate synthetic finalized Street record is bound to a genuine 251,052-byte
proof; wrong revisions, malformed proofs and poisoned reuse reject. These
checks establish the local producer/reader and computation associations with
distinct fixture scopes. Full Street lifecycle, compact full-race proofs and
security qualification remain required before registration or live settlement.

The next [native public bundle and CLI](docs/native-public-game-bundles.md)
integration adds shared Data Model wire types, compiler-owned public-data
proving and independent finalized verification. Production builds, 99 selected
native tests and 13 separate CLI jobs pass. The two-car six-tick proof is
6,625,779 bytes, so compact full-race proofs remain open. These offline bundles
do not change the admitted proof envelope or register Street.

The [native Kura replay exporter](docs/native-street-producer-bundle.md) now
connects an actual signed Street deadline transition to retained replay data,
native proving and separate CLI verification. Production checks, 32 selected
tests, 10 CLI outcomes and an independent audit pass. The case starts from a
synthetic zero-value prestate and covers an all-forfeit boundary with no driving.
It qualifies this export path, including Kura reopening, while admitted Street
lifecycle, committed State restart and full-race settlement remain open.

The [native proof-worker command](docs/native-proof-worker.md) now stages public
replays, runs the fixed native prover and independently verifies its output
before publication. Three builds, 34 selected tests, 16 CLI outcomes and an
independent audit pass, including SIGINT/SIGTERM cleanup and exclusive spool
ownership. This qualifies the local operator job on macOS. The subsequent
[native HTTP service and SDK](docs/native-proof-http.md) pass 63 native tests,
32 SDK tests and actual public replay upload/proving/download with independent
CLI verification. The browser record office at `#/prove` now uses canonical
request/replay files, independent trust settings and streamed verification-folder
exports. Eight actual Chromium/native scenarios and separate CLI verification
pass for the zero-motion fixture. Public resource containment, complete live
proof-to-settlement integration and full-race/security qualification remain
open. See the [browser workflow and evidence](docs/proof-worker.md).
The [SDK account-encoding repair](docs/native-sdk-account-encoding.md) is followed
by [primary browser account admission](docs/browser-account-admission.md): 227
focused SDK tests, 72 actual Chromium checks and four local Connect UI scenarios
pass. The browser constructs canonical transactions and verifies signatures
locally; deployed wallet interoperability remains a release requirement.
Current native Stock and [Touring artifacts](docs/native-touring-export.md) now
match their separate compiled relations. Touring has real native CLI exports
and exact full-duration browser parity. The current application suite passes
[298 tests with no skips](output/qualification/stock-replay-app-suite-attempt-1/report.json);
the production build and earlier Chromium controls/audio/contact checks also pass.
The portable SCR1 room still requires proof and release qualification for
live stakes. The [native SCP1 room](docs/stock-entry.md) has its own wallet
approval and settlement path.

The [generic native Torii replay export](docs/native-torii-replay.md) and browser
source are now implemented and under qualification. Independent request pins
and explicit public evidence select exact retained records; a complete download
is staged on disk before reserving the proof worker. Local practice JSON cannot
substitute for native ledger evidence. This transport work changes no admitted
proof parameters or live-stakes gate.

The [September 8 cryptography update](docs/research/2026-09-08-cryptography-update.md)
extends the [September 7 survey](docs/research/2026-09-cryptography-review.md) with
recent proof, memory and soundness research against the latest operand census.
It records native backend comparisons and primary sources; it does not qualify
a new proof backend or enable live settlement.

The [September research follow-up](docs/research/crypto-2026-september-update.md)
adds LiftWHIR, September folding and coding-theory revisions, current security
corrections, and an implementation priority list against the measured
[two-phase native membership proof](world/native/NATIVE_MEMBERSHIP.md).
Its eight-car proof is 1,186,540 bytes and takes 62.112 seconds to prove in the
retained CPU run. It covers one tick; extraction, full histories and composed
security remain unqualified.

The [native design research review](docs/research/crypto-2026-native-design-review.md)
checks those developments against the newer sequence and closure measurements.
It adds Celer and projective sumcheck, distinguishes conditional benchmark
security, and calculates an illustrative error budget for a full execution.

The [dated cryptography adoption decisions](docs/research/crypto-2026-adoption-decisions.md)
add FACS, ERA codes and holography accumulation to the comparison, recheck
September 2026 coding/security results, and connect them to the latest guarded
history baseline. Its recorded compiled-relation and archived-outcome findings
motivated the subsequent [accepted-history bridge](world/native/NATIVE_ACCEPTED_HISTORY.md).
That laboratory documents the implemented checks and current evidence separately
from the dated research review. Research candidates remain separate from
qualified native proof profiles.

The [native sequence component](world/native/NATIVE_MEMBERSHIP_SEQUENCE.md)
now composes complete membership proofs from genesis through the first terminal
transition, deriving each input from the immutable action tape and previously
verified outputs. Fourteen independent tests and six accepted/nineteen rejected
Street CLI commands pass. Three-transition two/eight-car bundles are
2,419,436/3,577,548 bytes; the verifier receives only the public statement and
proofs. This is a linear composition baseline. Authentication of accepted and
pending inputs, no-driving terminal adjudication, extraction, composed security
and full-duration performance remain separate requirements. The
[sequence evidence manifest](artifacts/native-membership-sequence.json) freezes
628 files and the exact measurements; the
[history gap map](docs/native-history-gap-map.md) identifies the next boundaries.

The [proof-linked closure](world/native/NATIVE_MEMBERSHIP_CLOSURE.md) now verifies
a complete preceding sequence and a separate no-driving Street award relation.
It applies removals at an already-terminal boundary before ranking, including
removal of a finished winner, while preserving physical state and tick. Nineteen
native tests and six accepted/ten rejected CLI commands pass. Closure proof files
are 257,516/527,500 bytes for two/eight cars, including their root prefixes.
The [closure evidence manifest](artifacts/native-membership-closure.json) retains
the exact source and measurements. The selected
[boundary-first policy](docs/native-terminal-closure-policy.md) additionally
requires genesis and before-driving termination, complete retained-history
validation and consensus removal authority beyond that earlier component.

The [boundary-first native computation](world/native/NATIVE_GUARDED_HISTORY.md)
now proves a boundary before every driving step and a final boundary without
extra movement, including tick-zero wins/refunds and partial starting-grid
removals. Its verifier carries only previously proved raw motion state.
Twenty-six native tests and 21 accepted/70 rejected CLI commands pass across
the main and supplemental reports. The eight-car, two-motion-step case is
3,986,081 bytes and took 93.691 seconds to prove and 40.347 seconds to verify
in the retained CPU run. Boundary-first composition is implemented; authenticated
accepted/pending history, removal authority, integer extraction, composed
security and practical full-duration proving remain unqualified.

The [accepted-history bridge](world/native/NATIVE_ACCEPTED_HISTORY.md) binds the
complete native record, signed input evidence, exact compiled relation, raw
checkpoint and projected archived outcome. Its subsequent
[custody and terminal-cap checks](world/native/NATIVE_ACCEPTED_HISTORY_CUSTODY.md)
recompute native stake/NFT custodians and preserve valid final input batches
while rejecting nonterminal cap checkpoints. Thirty native tests pass; current
CLI evidence and remaining ledger/rollout requirements are tracked there.

The [native finalized-entry adapter](world/native/NATIVE_FINALIZED_ENTRY.md)
returns a private receipt after pinned native finality, exact executed-block
and successful transaction inclusion checks. Its shared
[merge-record verifier](world/native/NATIVE_FINALIZED_MERGE.md) authenticates a
complete merge sidecar and delta, returning a record at the explicitly named
certified batch revision. The [finalized-history component](world/native/NATIVE_FINALIZED_HISTORY.md)
now binds that exact state origin inside fresh execution proofs and associates
their private receipts. One computation proof can verify through different valid
finality paths to the same target. The combined qualification passes 65 selected
native tests, six fresh Street proof cases (including two expected semantic
rejections), and seven additional public-file rejection checks. Global BLS/PoP
signatures are real; merge execution data is synthetic. Native producer
export/capture, legal removal transitions, settlement and composed security
remain unqualified. The
[research follow-up](docs/research/crypto-2026-authentication-followup.md) explains
that boundary and the additional Fiat–Shamir composition obligations.

The follow-up [native sumcheck laboratory](world/native/NATIVE_SUMCHECK.md)
implements dense and bounded-buffer streaming reductions over the same complete
scalar equations. Its 26 focused tests include eight independent adversarial
checks. Successful reductions retain explicit polynomial-opening and indexed-read
obligations; they are not complete game proofs. The
[native opening plan](world/native/SUMCHECK_OPENING_PLAN.md) specifies the next
WHIR linear-query experiment and its required transcript and security analysis.
Six additional native basis-conversion tests pass. The
[sumcheck evidence manifest](artifacts/native-sumcheck.json) records both test
suites and exact two/eight-car dense/streaming measurements; small round frames
exclude the required authenticated openings.

The new [native WHIR laboratory](world/native/NATIVE_WHIR.md) implements the
complete small 64-value commitment/linear-query opening protocol, including two
domain changes. All 23 native tests and 48 external CLI rejection cases pass.
Separate verifier processes check reproducible 85,192/109,240-byte proofs in
0.214/0.236 seconds on this machine. The [evidence manifest](artifacts/native-whir.json)
retains the exact sources, binaries, measurements and conditional soundness analysis.
This opening-only predecessor is followed by the composed experiments below.
Full-game proofs, composed 128-bit security and live settlement remain unqualified.

The [scalar/WHIR composition](world/native/NATIVE_WHIR_EXECUTION.md) now closes
compiler-derived virtual reads on a complete small native relation. It includes
public-port and value-tail equations and preserves the original range/ROM
obligations. All 32 selected tests and 56 CLI rejection cases pass; 87,776/110,704-byte
proofs verify in about 0.19 seconds without witness regeneration. The
[composition manifest](artifacts/native-whir-execution.json) records exact evidence.
Full Street exceeds this 64-value profile and still requires membership, history,
resource and security qualification.

The [dynamic Street composition](world/native/NATIVE_WHIR_STREET.md) preserves
all scalar equations from the actual two/eight-car one-tick compiler output,
including public ports and every padded-value zero equation. Its 45 combined
native tests include coherent malicious openings and compiler-owned read-map
checks. All four two/eight-car Base/Extension cases verify in separate processes;
eight-car proofs are 578,112/682,704 bytes. The 28 altered-statement/proof commands
reject. These measurements cover one tick. Range/ROM, base membership, accepted
histories, full-duration proving and complete execution remain unqualified.
The [Street evidence manifest](artifacts/native-whir-street.json) retains the
complete source, report, binary and documentation closure, including 70 external
rejection checks.

The follow-up [native limb experiment](world/native/LIMB_RANGES.md) implements
exact bounded chunks for ranges and comparisons. Its raw verifier checks every
polynomial and fixed range membership, including partial chunks and inactive
branches. The experiment compares 8-, 12- and 16-bit layouts against the unchanged
bit reference. The 16-bit layout reduces its raw staged cells by 84.13%; its
larger tables still need a measured cryptographic lookup argument. Full-race
qualification remains open. Exact source and test pins are in
[the limb experiment manifest](artifacts/street-limbs.json).

The [native commitment experiment](world/native/STREET_COMMITMENTS.md) feeds
checked two- and eight-car rows into unchanged Iroha execution hashing. Separate
opening verification and 28 altered-bundle checks passed. These short-prefix
measurements qualify that integration boundary only. The
[lookup protocol candidate](world/native/LOOKUP_PROTOCOL_V1.md) and
[terminal binding requirements](world/native/TERMINAL_BINDING_REVIEW.md) describe
remaining work before a complete result proof.

Immutable [stage](world/native/AIR_EXPORT_REVIEW.md) and
[execution boundary](world/native/EXECUTION_AIR_EXPORT.md) views now expose the
exact compiled equations for the next proof implementation. All 58 combined
native tests pass, and every exported predicate passes on the real two- and
eight-car three-tick fixtures with unchanged row bytes. These are raw relation
checks; cryptographic proof qualification remains open.

The earlier [native lookup proof laboratory](world/native/NATIVE_LOOKUP_PROOF.md)
combined those exports with authenticated range lookups, native commitments,
DEEP openings and FRI for a closed three-step arithmetic computation. Its frozen
466,600-byte proof passed a separate verifier process and adversarial tests.
The complete Street relation, full-race resources and composed security
qualification remain open; this laboratory does not enable live XOR settlement.

[Complete Street admission](world/native/STREET_COMPLETION.md) now verifies the
first terminal state, exact cursor and canonical results using generic execution
facilities. A full 8,462-tick eight-car Tokyo replay passed every raw scalar,
range-membership and continuity constraint and matched all 244 browser outputs.
The pass took 266.35 seconds with 297.5 MB peak process memory. These are complete
raw verification costs; a compact full-race cryptographic proof and authenticated
history remain unfinished. The [layout study](world/native/STREET_PROOF_LAYOUT.md)
measures the representation changes needed next.

The [native ROM proof laboratory](world/native/NATIVE_ROM_LOOKUP_PROOF.md) now
proves indexed reads from all 1,403 Tokyo intervals in a closed three-step
computation using native Iroha cryptography. Its 934,724-byte proof passes a
separate verifier process; 29 composed-profile tests and six cross-profile CLI
rejections are retained. Full-circuit raw parity checks remove 883,640 quadratic
terms per eight-car tick, while dense full-race proof memory remains unresolved.
The [evidence manifest](artifacts/native-rom-lookup-proof.json) separates this
bounded result from full Street, authenticated history and security qualification.

## Run locally

The locked npm dependency contains the Stock proof SDK, its native-produced wire and proof fixtures, and the source inputs checked by the parity tests. A fresh game checkout builds the JavaScript distribution during installation.

```sh
npm ci
npm run dev
```

`npm test` builds the native Node addon used by the Node-side address and transaction codecs on its first run. Install Git, Rustup with `rustup toolchain install 1.93.1`, and your platform’s C/C++ build tools. `npm run prepare:native` runs the same preparation explicitly. It initializes the pinned public Iroha source submodule, fetches locked Cargo dependencies, builds offline, and verifies the published addon. Later test runs reuse the verified addon. Cargo caches intermediates in `output/build/iroha-js-native` by default and accepts an absolute `CARGO_TARGET_DIR` for an existing build lane. See the [SDK source record](vendor/iroha/README.sora-cars.md).

Open the local Vite address and choose **対戦ロビーへ / Race for XOR**.
The [Stock entry guide](docs/stock-entry.md) covers the matching Iroha
browser SDK, Taira deployment and wallet required for multiplayer.
For a local run, choose **物語 / Story Mode** or **無料練習 / Free Practice**.
Use W/A/S/D or the arrow keys, Space to drift and Shift or X to boost. Gamepads use the left stick, R2 gas, L2 brake, A boost and B drift. Touch controls appear on mobile.

```sh
npm run build
npm test
npm run test:browser
npm run test:story
npm run test:proof-workshop
npm run assets:music
```

Browser checks require a running development server and Playwright Chromium (`npx playwright install chromium`). Generated test captures live in `output/`.

Generate Tokyo practice into a new output directory, then package that exact generation manifest:

```sh
npm run world:race -- --output output/street-release-01 \
  --iroha-root /absolute/path/to/iroha \
  --native-binary /absolute/path/to/reviewed/iroha \
  --native-sha256 <independently-pinned-executable-sha256>
npm run assets:street -- --generation output/street-release-01/generation.json
```

Choose a new directory for every generation. Generation calls the selected Core-owned CLI exporter and compares all authored road, gate and hazard values to its fixed catalog. It retains the pinned executable, exact native exports and narrow native source inventory. Packaging checks these plus its eight-car bundle and unchanged app producers before publishing relative content-addressed assets. It requires `--generation` and never falls back to an older output directory.

The separate Tokyo street development lab is at `/street-lab.html`. It runs a native-authored two-to-eight-car arithmetic
model with swept contacts, native oil grip, shared breakaway SORA signs/planters and ordered finishes. See the [street race draft](world/native/RACE.md)
for controls, generation, parity tests and its remaining qualification work.
It is local practice and is not an admitted staked-race profile.

## Driving and weather

Live Arcade races use the real-road RaceV1 rules. Trees stand beyond the guard
rails. Hitting a sign costs speed, oil changes steering, and each track has
scheduled rain and crosswinds. The browser runs kernels exported from the
same native rules used in result proofs.

The locally synthesized engine has six gears, exhaust pulses, intake and gearbox
layers, turbo spool/release, tyre scrub, gravel, wind, rain and impact sounds. Every driving layer stops at the finish, pause, restart countdown,
dispute and cutscene transitions. Leaving the driving screen supplies neutral
online inputs. The original MIDI soundtrack continues independently.

```sh
npm run test:audio
npm run test:driving-feedback
npm run test:track-objects
npm run test:live-driving-lifecycle
```

## Native game platform

In **対戦 / Multiplayer**, use **Quick Match** for an exact circuit, grid
and stake, select a public race, choose **Join by ID**, or
use **Host a race → Review race** to open a room. Opening a room and joining it
are separate actions. Start the race, drive with the original players or relay
their signed checkpoint from the same entry dialog. Each fee
and entry debit requires a separate approval in the desktop wallet. The
[Stock entry guide](docs/stock-entry.md) covers the matching Iroha SDK,
wallet provisioning, deployed Torii routes, transport limits, gameplay key
backup and peer setup. The wallet independently quotes each transaction.
If the amount changes, check the quote in the wallet, choose **Edit** and
review a fresh pairing at that exact amount. Cooperative driving starts at
tick zero. Use [Recover or refund](docs/stock-entry.md#recover-or-refund)
for a disconnect or withheld signature. Only ledger-accepted progress
survives a dispute. Run `npm run test:stock-drive-ui -- --auto --complete`
to test two browsers, automatic signaling, reconnection and checkpoint review.

For an existing native Stock race, open **対戦 → 精算と賞金請求 / Settle or Claim**
and enter the session ID and exact XOR fee. The lobby builds a command for
the [native Stock requester](docs/stock-requester.md). It uses the current
Iroha SDK and a separate ML-DSA-65 wallet approval. Anyone able to pay the fee
can settle the race or relay a full outstanding payout to its original owner.
Both actions use the independently provisioned Stock deployment. A signature
or an HTTP response alone cannot establish payment. With a provisioned
requester, [run the local wallet flow](docs/stock-requester.md#use-the-local-taira-wallet-flow)
to review and submit directly from the game after explicit approval.

The desktop and requester can verify [paged history from public mirrors](docs/stock-mirror.md).
Every cold reader starts at the pinned genesis. The mirror needs only the
published decisions, witnessed race records and execution receipts. Run
`npm run test:stock-mirror` for the loopback transport and
`npm run test:stock-request-native` with the matching native SDK for
settlement, payout and receipt recovery.

Live driving happens off-chain. Iroha 3 is being extended in `../iroha` with reusable execution proofs and **generic game session instructions**. The shared layer owns manifests, authenticated participants, input certificates, disputes, escrow and proof-based settlement. It does not embed racing-specific instruction types. `RaceV1` is the first application adapter and computation relation.

The deterministic reference and proof relation use bounded integer arithmetic at 30 Hz. The client renders independently. Race-specific input keys cannot spend wallet funds; Iroha Connect approves locally built canonical transactions with explicit fee caps.

**Connect Wallet** on the title screen pairs an account via Iroha Connect
and opens the lobby. The header opens the same account connection in place.
Stock entries use their own one-time wallet QR after review, even when an
account is already connected. The default build
bundles Taira's public genesis-derived NetworkId; it does not learn that identity
from the selected endpoint. Scan the canonical `iroha://connect` QR with a
Taira-configured wallet, or use **ウォレットを開く / OPEN WALLET**. Closing the dialog
cancels pending registration and pairing. Connection approval is separate from
purchase and race-entry transaction approvals. Alternative Taira endpoints can
be selected in settings. Reviewed build-time network overrides belong in
`.env.local`; quote the complete hash literal, including its checksum, as shown
in `.env.example`.

`npm run test:wallet-ui` exercises the actual app with a local Connect protocol
counterpart, including cancellation, retry and signed approval. It does not
qualify a deployed wallet or Taira service.

Regenerate the browser arithmetic and all 21 reference transcripts with a freshly
built native CLI:

```sh
SORA_CARS_IROHA_ROOT=/absolute/path/to/iroha-sora-cars-native \
SORA_CARS_IROHA_CLI=/absolute/path/to/iroha \
SORA_CARS_IROHA_CLI_SHA256=<independently-recorded-sha256> \
SORA_CARS_NATIVE_EXPORT_DIR=/absolute/new/evidence-directory \
npm run generate:native -- --install
npm test
```

The generator rejects a CLI whose embedded source identities differ from the
explicitly selected full Iroha checkout. Parity checks include exact terminal standings and winners.
The [native browser generator](docs/native-browser-generation.md) exports
the pinned physics and historical proof material. The first-release
[Stock profile](docs/stock-replay.md) has its own verifier identity.
At the 270-second limit, eligible distance leaders win if nobody finished.
Removals through the terminal tick count. Later timeouts cannot change awards.

**The portable SCR1 build still restricts new XOR entries.** Those entries
require a matching validator, calibrated tariff, post-quantum wallet,
public evidence availability and end-to-end settlement checks. Native SCP1
entry and settlement use their own SDK, game profile and wallet checks. See the
[earlier staking qualification report](docs/live-staking-qualification-20261120.md)
for the preceding experimental protocol.

## Music

- [Midnight Transistor](public/assets/music/midnight-transistor.mid) — 124 BPM
- [Harbor Signals](public/assets/music/harbor-signals.mid) — 116 BPM
- [Sakura Express](public/assets/music/sakura-express.mid) — 132 BPM

These are original compositions inspired by 1980s Japanese electronic music. The game synthesizes the same sequenced notes locally without a streaming service or runtime CDN.

## Deployment

Vite uses relative assets and the final site is intended for a native CID-only SoraFS publication. No deployment is claimed yet. Fonts, imagery and MIDI resources are bundled locally; asset provenance is in `public/assets/README.md`. The native packaging workflow is in [SoraFS release qualification](docs/sorafs-release.md). Track implementation and qualification in `progress.md`.

### SORA RECORDS soundtrack collection

Open `#/soundtrack` for 31 recordings, each with a 30-second preview and two collectible sleeves. Record SR-031, **二人ぶんの朝ごはん / Two Places Set**, is the theme from Daichi’s Yokohama bread round. Each released edition costs 1 XOR, with network fees reviewed separately in the wallet. A received NFT grants the bundled perpetual, royalty-free, non-exclusive personal/commercial license and enables full WAV/MP3, artwork and license downloads after fresh ownership and file-integrity checks.

The storefront remains in release-preparation mode until `VITE_MUSIC_COLLECTION`, the pinned application/XOR identities and native market qualification are supplied. There are no fabricated mints, offers or local ownership receipts. Read [release goals](docs/soundtrack-goals.md), [music market setup](docs/music-market.md), [full-size publication evidence](docs/soundtrack-publication.md), and the [full license](public/assets/music/sora-music-license-v1.txt).

Reproduce audio with `npm run assets:soundtrack`, then build the audio/art integrity manifest with `npm run assets:music-manifest`. Run `npm run test:music-assets`, `npm run test:music-market` and `npm run test:music-store`. The offline edition tool is `npm run assets:music-catalog -- <application> <XOR-definition> <collection-JSON> <plan.json> <output.json>`; it prepares unsigned native inputs and requires explicit release identities. Deployment must retain every referenced master, sleeve and license file; previews alone are not the collection.
