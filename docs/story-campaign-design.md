# SORA CARS — campaign implementation

An eighteen-chapter, three-act racing story with six adult crew members and three named rivals. Daichi’s brother, Ren’s mother and the neighboring panel beater also speak. The visual direction is a warm Japanese electronic-music serial: working garages, paper records, borrowed machinery, rainy radio rooms and a lake at dawn. [The story bible](story-bible.md) defines plot, character and continuity; the three `story-campaign-act*.ts` files, `story-campaign-roads.ts` and `story-campaign-delivery.ts` hold the bilingual screenplay.

## Narrative and progression

Rei’s branch can meet its quarterly lending target with one purchase of vacant land. That sale becomes the comparison the bank uses to raise its valuation of the panel beater’s land, financing a higher bid from Tensai. His wife has found a ground-floor flat. Aki takes her tape measure to the viewing and sees what selling the shop could buy them. At the hearing she offers to help them move if they choose to go. Their second viewing and an invitation to Saturday tea carry that question through reopening.

On the drive home from Hakone, Aki turns down the radio so Ren can tell her what he promised his sponsor. He mentions his mother and turns the music back up. At two the sponsor collects the relay kits, including the unit feeding the garage work lamps. The crew rebuilds its exchange through shared repair knowledge and voluntary participation.

The branch pauses the three-week loan call at the end of ID 7. It later reviews the loan files and the delivery slips. Rei hands Aki the letter restoring her original payments before the harbor race begins. Only Toru’s personal options turn on the race result. Several days later the crew records Jun’s programme before leaving for Nikko. They hear it at dawn and return to reopen the garage that afternoon.

Twelve chapters race the three Arcade circuits (Hakone, Yokohama harbor and Nikko). Five race 1986 street routes: Irohazaka, Tokyo, Aizu-Wakamatsu, Kyoto and Nara. The sixth street chapter is a solo bread round on a fictional Yokohama route. The campaign has 18 introductions, 18 aftermaths and a retry scene, totaling 446 dialogue lines. Each chapter has a synopsis and a completion-gated dossier. Locked chapter synopses are concealed.

**Chapter identity and play order.** A chapter's `id` is its stable identity: its cut art (`chNN-intro` is id + 1), its cue sheet, its workshop visit, its rival budgets and its dossier. Its index in `CHAPTERS` (`story-campaign.ts`) is its place in play order. That index drives the menu numbering, unlocks, objectives and saved progress. The five competitive street chapters have IDs 12–16 and are woven in before the finale. ID 17 is the delivery chapter immediately before the hearing.

**Street-race chapters.** These run with equal cars. The introduction leads straight to the start line, with no pre-race garage, because parts never reach street runs. The street session races the chapter's own grid: Aki, the crew and two drivers from the host club. Its finish decides the chapter, which then plays the aftermath or the retry scene. The results show the finishing order and lead on to the next chapter; the recorded run can be verified and replayed from the street history. Street-race chapters pay no prize money, so the Arcade economy and rival budgets are exactly as tuned for the twelve circuit chapters, which keep their ids.

**The bread round.** Aki drives a 4.8 km loop from the harbor through the bakery and the outer-quay desk back to the original depot. Picking up the bread and getting the receiving stamp each bring the car to rest. At the hearing, the brothers compare the carbon slip to the baker’s old 2.4 km slip. The desk opens at 6:30 regardless of how fast the player drove. Completing the round advances the chapter.

**Saved progress.** Saves from the twelve-chapter campaign carry a progress count in the old order. On first load, `migrateStoryProgress` moves that count to the new place of the save's next chapter, and `sora-cars:story:order` records the new order. Saves from the seventeen-chapter order also migrate. A player next due at the hearing gets the new delivery chapter first. Players who have already cleared the hearing can replay the delivery and keep their later unlocks.

The competitive objectives require a podium. ID 10 also requires finishing strictly ahead of the actual Toru driver. A tie or a missing rival result leaves the chapter open. Earlier meets build attention, gather witnesses and carry document handoffs. The final Nikko run celebrates the crew's return. Results retain chapter context for retry and unlocked continuation.

## Artwork and dialogue

The campaign uses 13 location settings and 285 individually mapped camera cuts. A held line keeps the same painting, and Back restores the earlier cut. The delivery chapter opens at two breakfast settings and ends at the washed bowls. [Artwork and prompts](cutscene-art.md)

`resolveStoryFrame` selects the composition from explicit scene, shot and art directions. A special illustration holds through its dialogue; an explicit camera cut resets it. Back resolves the same original direction. Optional bilingual time/place captions mark phone calls, a flashback, montage cuts, time jumps and the recorded studio performance heard at the present-day Nikko overlook. A caption holds until the next camera cut (`resolveStorySetting`) and is retained in the dialogue log.

The cinema preloads the opening and the next four dialogue frames. On a cut, it clears the canvas until the new frame is ready. Camera angles are drawn into the images, with subtle drift and limited atmospheric effects. Narrow screens contain the full composition to preserve faces and props. Motion pause and reduced motion keep the illustration still while allowing manual cuts. The former fixed reel, needle, steam and window overlays are no longer part of this presentation.

Keyboard, gamepad and touch support advancing, returning, skipping and opening a log of reached dialogue. Clicking or tapping the picture or the dialogue box advances like Next, and a pointer click on a toolbar button releases its focus so Enter keeps advancing. Skip (button or Escape) needs a second press within four seconds. The last line's button names what follows (the pre-race garage or the results), an aftermath's toolbar states the placing and whether the chapter was cleared, and a polite live region announces each line to screen readers. Story results lead to the next chapter after a clear; Retry after a miss returns to the pre-race garage without the introduction. There is a motion pause and an in-scene music toggle, including the M shortcut. Presentation clocks do not advance race physics. Individual subtitles must remain readable at narrow widths.

## Adaptive score

The library contains **25 original compositions**, including the three existing race songs and sixteen added story themes. Each theme has its own melody, harmony and rhythm within the game's 1980s Japanese electronic vocabulary. The local synthesizer and downloadable MIDI files share the written notes; the soundtrack does not use commercial recordings or sampled melodies.

Every intro, aftermath and retry has authored music cues. The drive back from Hakone uses the existing score before the blackout cuts the music. The family’s “Two Places Set” returns with the blue paint and the bread round. Camera changes adjust instrument balance, stereo width and brightness while the same song continues. Held dialogue, text reveal, motion pause and the log preserve the current cue. Back restores the appropriate cue. Jun's motif develops from a tentative first note to the completed premiere. Race entry restores its course's song. [Score and cue sheet](cutscene-music.md)

## Workshop boundary

Eighteen optional workshop conversations connect character designs to the modern cosmetic shop through `#/shop/story/<chapter>`. They retain chapter context and reject future-chapter routes. Browsing or buying a cosmetic does not clear a chapter, change driving performance or settle a fictional obligation. Actual purchases remain separate wallet-approved transactions, and local story progress grants no funds, spending authority or NFT ownership.

## Verification scope

The focused story, artwork and music tests check cast and script completeness, local image coverage, inherited directions, progress gates, rival results and authored score transitions. `scripts/test-story.mjs` exercises the production scene player, introductions, aftermath fixtures, local AI race transitions, controls and bilingual layouts. `scripts/test-cutscene-art.mjs` covers all scripted illustrations and dialogue across desktop and narrow viewports. `scripts/test-cutscene-music.mjs` renders the real synthesizer to PCM and checks transitions, developed entrances, mute and output ownership.

The bubble-era campaign passed the browser traversal for all 18 introductions, 18 aftermaths and their cue changes. The run checked the bread delivery through its return to the depot, the advance into the hearing, six caption-history cases and 29 pivotal scenes on desktop and two mobile widths. Chapter selection and most aftermaths used fixtures. The separate artwork traversal resolved all 446 lines and 285 cut illustrations. [Campaign browser report](../artifacts/story-1986-shore-campaign.json) · [Artwork report](../artifacts/story-1986-shore-art.json)
