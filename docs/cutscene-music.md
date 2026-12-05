# SORA CARS — music direction and cue sheet

The local soundtrack contains 25 original compositions. The first nine remain available, including the three race songs. Sixteen new story themes each have their own written melody, answer phrase, chord route, bass line and rhythm. They use early-1980s Japanese electronic vocabulary: clocked sequencers, syncopated synthetic bass, FM bells and reeds, drum-machine percussion, and warm sustained chords. No commercial recording, sampled melody or remote music service is used.

Every song is a 64-bar composition with an opening statement, contrasting answer, spare middle section and developed return. The MIDI downloads contain the same notes as the in-game synthesis. Standard MIDI instruments approximate the local analog/FM patches; a MIDI player's sound bank determines its exact timbre.

## New themes

| Song | Musical character | Dramatic role |
| --- | --- | --- |
| Blank Side Promise | 104 BPM; bright seventh chords, a falling answer, softly swung bell melody | The cassette, tentative affection and a promise to listen |
| Three Weeks of Paper | 92 BPM; half-step harmony, spare bass, muted FM reed | The workshop deadline and concealed anxiety |
| Milk Crates at Midnight | 116 BPM; offbeat minor groove, springy bass and a rising phrase | Daichi, his brother and the working harbor |
| Carbon Copy Testimony | 108 BPM; suspended voicing and a questioning uneven phrase | Documents, admissions, public accountability |
| Crown on the Grid | 120 BPM; semitone/tritone changes, rigid pulse and chromatic melody | CROWN and the Meridian Council's control |
| Open Circuit Breakfast | 124 BPM; major/add-nine chords and a skipping bell answer | Prototypes becoming useful to real people |
| One Umbrella, Two Chairs | 82 BPM; spacious major-nine color and long bell phrases | Rain, vulnerability and the first date |
| Glass Permission | 98 BPM; augmented harmony, glass/FM colors and a restrained pulse | Tempting offers, exclusive rights and sponsor threats |
| Two A.M. Relay | 132 BPM; urgent bass, sixteenth-note hats and compact answering phrases | The precarious broadcast and replacement relays |
| Dead Air Confession | 68 BPM; descending fragments, unresolved semitones and sparse percussion | The blackout, betrayal and Aki's hurt |
| Borrowed Power Waltz | 94 BPM; a three-eighth-note cross-rhythm inside 4/4 and warm seventh chords | Her father's notebook, asking for help, reopening |
| The Frequency Home | 110 BPM; relaxed minor groove and a rising second phrase | Shared duties, honest repairs and getting home |
| No Master Key | 122 BPM; assertive minor/add-nine harmony and an upward final answer | Returning the key and refusing unilateral control |
| Outrun the Dawn | 148 BPM; driving octave bass and a high, fast lead | The final challenge and its earned resolution |
| Jun: The First Light | 114 BPM; open chords, syncopated FM melody and a lifted final chorus | Jun's finished song, first played on borrowed power and premiered at sunrise |
| Side B: Press Record | 88 BPM; unhurried major-seventh resolution and an answering bell phrase | Mutual confession, the private first kiss and breakfast |

## Town themes for the street-race chapters

Each street-race chapter has its own cutscene theme. The five themes are written and scored like the story themes: 64 bars, two hooks, their own chord routes, and the same cue entrances. They live in `src/game/story-place-themes.ts`, outside the released soundtrack library, so the 25 downloadable compositions, their renders, MIDI files and sleeves are unchanged. Cue sheets address them from track 100 upward. The races themselves play each route's own song.

| Song | Musical character | Dramatic role |
| --- | --- | --- |
| Akechidaira Teahouse (明智平の茶屋) | 96 BPM, D major; koto lead, bells, a pentatonic climb | The Nikko club, the twenty curves and the overlook at sunset |
| Kudan Before Dawn (九段、夜明け前) | 112 BPM, A dorian; sync lead, glass arpeggios, city-pop bass | Tokyo before dawn: mini-FM, the printer and the first trains |
| Red Ink, Black Lacquer (朱と漆) | 78 BPM, G minor ballad; koto and FM bells over hollow pads | The apology in Aizu and the hill facing the castle |
| Canal Current (疏水の流れ) | 104 BPM, F lydian; motorik pulse, sequenced bass and running arpeggios | Keage's canal and power station, and the notices in Gion |
| A Handful of Earth (一把の土) | 90 BPM, A♭ major; FM reed over electric piano and voice pads | Nara: the deer, the drummer's coffee shop and Wakakusa-yama |

“Two Places Set” adds a sixth road theme. The electric piano plays a pair of short pickups over a 112 BPM pulse in E major. The tune starts with the promised workbench, returns while Aki drives the bread round and drops out when she sees the clean bowls. It re-enters in its middle section when Daichi finds the piece of omelette his brother saved. The same score supplies the driving mix and SORA RECORDS single SR-031. Its two collectible jackets show the brothers’ kitchen before and after the bread round. [Driving mix](../public/assets/music/two-places-set.m4a)

The street chapters' cue sheets also bring back story themes where a scene answers them:

- Glass Permission as Ren hands away the microphone in Tokyo;
- Dead Air Confession at the empty relay shelf in Aizu;
- One Umbrella, Two Chairs on the Kamo riverbank;
- Jun: The First Light when his old drummer calls, and again when the four new bars play in Nara.

## Rei's theme, the story menu and the retry cue (December 2026)

Three more pieces join the story numbering at tracks 106–108, in `src/game/story-place-themes.ts`; the released 25 scores, their renders, MIDI files and sleeves are unchanged. The two songs are arranged by `src/game/music-arranger.ts`: the shared composer still writes the band (bass, comping, pads, drums) from each song's chords and hooks, but the middle eight and the solo are written out note by note, and an optional second voice answers the second chorus. Accompaniment a half step against a held written note is left out.

| Song | Musical character | Dramatic role |
| --- | --- | --- |
| In Her Own Hand (自筆で) | 84 BPM, B♭ minor ballad; FM bass, electric-piano lead, glass bells, string pads. A sighing F–D♭–C hook, a middle eight on ♭VI and ♭VII, a solo that climbs in sixteenths to the lift into B minor, and a high answering voice in the second chorus | Rei, the loan officer, at her own moments: introducing her signature (Ch. 2 aftermath), the lending target (Ch. 3), the collateral review she signed (Ch. 6), Toru's signed release (Ch. 11 aftermath) and the hearing ahead in Nara |
| Request Line, 1:00 A.M. (午前一時のリクエスト) | 86 BPM, E♭ city pop with a light swing; round funk bass, FM-reed lead, electric-piano comping, voice pads. ♭III and ♭VII borrowed colours, a reed solo with a sixteenth-note run, a lift up a whole step | The story menu: choosing which side of the tape to play next |
| Take a Breath (深呼吸) | 78 BPM, five bars: i7 – ♭VImaj7 – iv7 – V7sus4 V7, then an open fifth on G with one high bell. No drums. The cue ends and the scene is silent | The retry scene, in place of Borrowed Power Waltz |

Rei's five beats keep their cue labels and enter the song by section: the lending target from the start, her signature at the full statement (beat 32), the collateral review at the chorus (64), the signed release at the answering chorus (96) and Nara in the middle eight (128). Before December these positions borrowed Carbon Copy Testimony; the delivery slips read at the hearing (Ch. 10 aftermath) keep it. Each song is also sold as a SORA RECORDS single (SR-032, SR-033, below and in `docs/music-market.md`).

## Circuit-race music and screens (December 2026)

`src/game/race-music.ts` directs the course song during a local circuit race, through `GameAudio`'s public calls only (`setTrack`, `setScore`, `setCutsceneCue`); `audio.ts` and every score are unchanged. Every score it plays is cut from the song's own notes:

- **GO on the downbeat.** The song's intro plays under the countdown, timed so the band's first full bar lands on GO. Replays start at that bar.
- **No intro mid-race.** After GO the race cycles verse, chorus, answer and solo for twice the local time limit (the limit is five minutes, `ARCADE_REAL_MAX_TICKS` at 30 Hz), so the sparse eight-bar intro never returns. Before, the plain song wrapped into it every 98–122 s. The margin covers a paused race or a hidden tab: the music plays on, and a hidden tab stops the game loop. If the score still comes within two phrases of its end, another ten minutes are spliced in on the section line. A song that lifts into a new key at its final chorus takes its solo's last bar from the verse's turnaround instead, so the cycle stays home.
- **Last lap.** When the player starts the last lap, the song's lifted final chorus enters at the next four-bar phrase.
- **The line.** When the player finishes, the current phrase completes, the song's own last eight bars play once, and a two-to-four-bar landing in the song's key marks the place:
  - a win gets a band fanfare, I – ♭VI ♭VII – I, ending on a 6/9 chord;
  - second place gets a IV – I answer in sixths;
  - third gets a single pickup into I;
  - any other finish gets a soft tonic.
- **Wrecks.** After a wreck the band drops out at once and a bar of silence passes. The outro's bass and pads then play alone and stop on an open ♭VI major seventh.
- **Results.** The results screen is silent.
- **Every join** inside a score is on the beat. A switch from the game loop crossfades into a copy of the notes already sounding, so it is not heard as a switch; the new material starts on a phrase. Each song is composed once per session, and a switch built while the audio clock moved is rebuilt at the new position, so the copy lines up.

Live races and spectating keep the course song looping as before. The harbor showdown (chapter id 10) races to Outrun the Dawn, as its grid cue promises; it used to play Harbor Signals. Street races keep their recorded songs and their continuation rule (the song restarts while racing, then finishes its phrase and plays its own last eight bars once); the race mix levels are unchanged.

Screens get their own songs when the view changes:

- The garage, shop, car builder and tech tree share one performance of Soramotos Workshop, the workshop's theme, which was never heard in play before.
- The pre-race pit takes the workshop theme after a race or a retry, and otherwise keeps the chapter's scene.
- The story menu plays Request Line, 1:00 A.M.
- Home returns to the selected circuit's song after a race, the workshop or a story scene. The race history, proofs, lobby, room and settings take it too when they are reached straight from the results, instead of the coda's silence.

A song chosen from the settings jukebox stays through the menus until the next race, or until something else changes the music (a story scene, a new circuit, a live race).

Known limits:

- The countdown runs on frame time clamped at 0.1 s per frame. A stalled frame, a hidden tab or a pause during the countdown moves GO off the band's first bar; the music plays on and the race is unaffected.
- A tab hidden for more than five minutes beyond the race's own time can still reach the end of a race score, which then wraps.
- A replay has no chapter, so a replay of the harbor showdown plays Harbor Signals rather than Outrun the Dawn. `render_game_to_text()` reports `raceMusic`: phase, track, landing, whether a race score is playing, the jukebox choice and the position in beats.

## Scoring behavior

`src/game/music-cues.ts` contains explicit dialogue positions for all 18 introductions and 18 aftermaths, plus the retry scene. Cue sheets are in chapter-id order. A cue's name describes the actual dramatic event. Music is not selected by chapter modulo, random index, or speaker identity.

Camera direction changes the arrangement while the song keeps its place:

- Wide shots open the stereo field and bring in the ensemble and rhythm.
- Left close-ups foreground the lead melody and reduce drums and arpeggios.
- Right reverse angles answer with arpeggios and a firmer bass pulse.
- Details foreground glass/bell ostinatos and pads, with restrained bass and percussion.

Scene and dramatic mood also shape brightness and instrument levels. A new camera arrangement settles over a short, smooth parameter ramp. Held dialogue, text reveal, the dialogue log, and motion pause leave the musical transport running; Back restores the cue appropriate to that earlier line. The cue sheet can change a scene's mood without restarting its theme, such as the admission and rejection within the blackout.

### Transitions and silence

Each cue names how the score reaches it, so the music moves the way the scene does:

| Transition | Sound | Used for |
| --- | --- | --- |
| `fade` (default) | The outgoing song plays on under a 0.72 s fade while the next arrives over 0.78 s | Ordinary turns in a conversation |
| `cut` | The old song is gone within 40 ms and the next starts at once, without a click | Interruptions and decisive turns |
| `slow` | The old song plays on under a 2.6 s fade; the next swells in over 3.2 s | Intimate turns, and fading into or out of silence |
| `powerdown` | Notes stop, the effects are no longer fed, and the music and its echoes collapse to a 60 Hz thud in 0.35 s before the level is gone at 0.8 s | The 2 a.m. blackout |

A cue with no composition is a deliberate silence: nothing plays until the next cue. Skipping out of a scene during a silence brings its last song back with a slow fade.

| Story event | Score |
| --- | --- |
| Opening chapter, the bank’s notice | Cut to Three Weeks of Paper |
| Ch. 5: Rain begins once Aki and Ren are alone | Slow fade into One Umbrella, Two Chairs |
| Ch. 5: The sponsor's call interrupts Ren's confession | Cut to Glass Permission |
| Ch. 6: Celeste calls about Ren's list of relay hosts | Cut to Glass Permission |
| Drive back from Hakone | One Umbrella, Two Chairs continues quietly while Ren tries to speak. The same phrase comes back up when he reaches for the dial. |
| Ch. 7: Two o'clock — the broadcast power is gone | Power-down into dead air for two lines, then Dead Air Confession swells in slowly as Aki asks how they knew |
| Ch. 8: Her father's notebook | Slow fade into Borrowed Power Waltz |
| Ch. 8: Aki gives up the recovery key she kept | No Master Key, full statement (it was Open Circuit Breakfast) |
| Ch. 10: Aki returns Celeste's key | Cut into No Master Key's lifted final answer |
| Ch. 10: “Their line's been cut” | Cut to Two A.M. Relay |
| Ch. 11: Celeste, the same morning | Cut to Crown on the Grid |
| Ch. 12: Ren leaves silence after Jun's song | Jun's premiere fades out slowly; Aki's “I love you” is spoken into the silence, and Side B: Press Record swells in as Ren answers |

Two other cues changed to match the scene: in chapter 3, Aki keeping the recovery key to herself now uses Three Weeks of Paper (her concealed anxiety) rather than the evidence theme, and Borrowed Power Waltz carries on through her first step towards asking for help instead of switching to No Master Key.

Before October 29 every fade dropped the outgoing song almost at once. A layer's fade began with `cancelAndHoldAtTime`, which inserts no event once a ramp has finished, so the new ramp was anchored at the end of the earlier fade-in and the gain jumped most of the way down. The transport had also stopped scheduling the old song's notes the moment a cue changed. Fades now ramp from the parameter's present value, and an outgoing song keeps being scheduled into its fading layer until its fade ends.

Returning themes have authored entrances into their later phrases. Ordinary dialogue pacing often changes the song before an entire opening finishes; starting every reprise at beat zero would hide most of the written music. `entryBeat` is measured in quarter notes and defaults to zero. Beat 32 enters the full statement, beats 64 and 96 its answering phrases, beat 128 the spare middle, and beat 192 the lifted final answer. The compositions and their complete MIDI downloads remain unchanged.

| Story event | Theme entrance |
| --- | --- |
| Jun's first note on borrowed power | Beat 0: the tentative opening |
| Jun carries the public hearing | Beat 32: the full statement |
| Jun announces that he finished his song | Beat 64: the contrasting answer |
| Jun's recorded premiere, heard at Nikko at sunrise | Beat 192: the completed, lifted answer |
| Aki returns the offered workshop key | Beat 192 of No Master Key |
| Her father's notebook and the memory of guarding his key | Beat 128 of Borrowed Power Waltz |
| The public hearing's evidence | Beat 64 of Carbon Copy Testimony |
| The rain scene returns after the harbor meet | Beat 64 of One Umbrella, Two Chairs |

An entrance applies only when a song is selected. Camera cuts and a later narrative cue using the same song continue from the current position, even if the new cue requests a different entrance. Diagnostics expose both `requestedEntryBeat` and the actual `entryBeat`; `startedAt` remains the real playback start time. The scheduler skips all notes before the entrance on the first pass, then loops the complete composition at its normal end. The music library always starts each complete song at zero.

`CutscenePlayer.show` notifies the main application when it draws a dialogue line. The application resolves its direction and score together. Exiting the cutscene restores the full arrangement; starting a race hands the course song to the race director (above). Music enable/disable and volume remain user controls. The in-scene Music button and M key toggle the score without moving dialogue; its label and pressed state stay synchronized. The dialogue log keeps keyboard focus. Recorded course music retains exclusive ownership of the music output, including already scheduled synth tails. Driving sounds have a separate effects bus.

## Race mix

During a race the soundtrack leads and the car sits under it. `GameAudio` raises the music bus fourfold (+12 dB) while the driving voices sound, and the driving voices play at 0.3 of full level ahead of the player's effects slider. The music swells over about a second as the car starts and settles back to its menu level when the car stops: at a pause, at the finish or after a wreck. Menus, cutscenes and the soundtrack export never drive the car, so their levels are unchanged.

Offline renders at the default sliders (music 30, effects 35), as BS.1770 integrated loudness:

| Source | Level |
|---|---|
| Music in menus and cutscenes | −36 LUFS |
| Music while racing | −24 LUFS |
| Engine and road while racing | −31 LUFS |
| The whole race mix | −23 LUFS |
| Peak of one song and the engine, both sliders at 100 | −4 dBFS |

With both sliders at 100 the densest song and the engine together stay just under full scale by arithmetic (about 0.98), so the mix has no limiter. Before this mix the engine played at −24 LUFS over music at −36, so the car buried the song. The lift multiplies whatever music level the player has set; saved slider preferences are not rewritten.

Recorded street-race songs play through a media element, outside the music bus. `raceSongVolume` in `src/game/race-mix.ts` plays them at four thirds of the music slider, which lands their −16 LUFS masters at the same −24 LUFS. A media element cannot exceed full level, so the top quarter of the slider sounds the same for these songs.

## Validation and listening

- `npx tsx --test tests/music.test.ts tests/music-cues.test.ts` checks 25 complete MIDI files, note-on/off pairing, independently composed new melodies/harmonies/rhythms, every script position and camera arrangement, authored entrance bounds and landmarks, held dialogue, Back and audio ownership state.
- `GAME_URL=http://127.0.0.1:5203 node scripts/test-cutscene-music.mjs` renders the real Web Audio synthesizer to PCM for all sixteen themes, compares actual audio before/after a camera change and between the opening/developed premiere, checks crossfade boundaries, and confirms silence under mute and external course music. It also observes actual oscillator scheduling to confirm that a developed entrance skips earlier notes and a late entrance wraps correctly.
- `npm run test:audio` and `npm run test:external-music` retain the driving-sound and recorded-music regressions. The first also renders the race mix to PCM at the default sliders: the fourfold lift, the song over the engine, and the settle when the car stops. It loads the synthesizer on a blank page of the dev server, without starting the game.
- `npm run assets:music` regenerates the downloadable `.mid` files.

The PCM validation also measures each transition against the same music crossfaded normally, scheduling notes only a moment ahead as the live timer does: a cut leaves about a ninth of a crossfade's level just after the switch; a power-down's treble-to-mid balance falls below half a crossfade's before dead air; a slow swell starts at about a quarter of a crossfade's level and then plays at full level; and a slow fade-out keeps the song playing (about 90% at first, about half midway) before the silence becomes real.

Listening artifacts from the PCM validation are in `output/audio/cutscene-score/`: twelve seconds of each new full song, `jun-premiere-developed.wav` with eight seconds of the completed premiere, `adaptive-score-demo.wav`, a 28-second sequence moving through the garage, deadline, rain, betrayal, Jun's premiere and the final confession, and `story-transitions-demo.wav`, 32 seconds through the sponsor's call, the 2 a.m. power-down, the betrayal swelling out of dead air, Jun's premiere, Ren's silence and the love theme's answer. `report.json` records the measured levels, transitions, cue boundaries and note scheduling checks.

The browser's `render_game_to_text()` exposes `musicState`: title, tempo, cue, narrative, mood, arrangement, five stem levels, requested and actual entry beats, transport beat, transition counts, output ownership, volume, and the race mix (`raceMix`, and `level` as the music bus's gain). These are presentation values and do not affect race physics, signing or settlement.
