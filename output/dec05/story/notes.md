# STORY — December 5, 2026 (branch `claude/dec05-story`)

Goal: make the 18-chapter bilingual screenplay a better story to play. Everything is dialogue: chapter IDs, order,
races, roads, objectives, camera directions, the painting of every cut and the music cue labels are unchanged.
Every sequence keeps its line count except the finale aftermath (11 → 12: one held line appended, so no music cue
index moves). Totals: 444 authored lines + 3 retry lines; 284 chapter cuts + 1 retry cut = 285 mapped paintings.

## What changed (files)

- `src/game/story-campaign-act1.ts`, `-act2.ts`, `-act3.ts`, `-roads.ts`, `-delivery.ts`: 355 of 444 lines rewritten
  (many only as contracted, shorter English); synopsis of ID 8, dossier of ID 9, Kyoto dossier (太陽電池).
- `scripts/test-story.mjs` (STORY-owned): browser pivot regexes follow rewritten lines — `saturday-bookings` →
  /土曜のページ/, `romance-first-kiss` → Ren /黙ってるのも/ (the line on the kiss painting), new
  `romance-press-record` → Aki /録音、押すね/ (wide shot), `two-washed-bowls` → /もう出た/. Deliberate: the first-kiss
  pivot now names Ren's line because Aki's Record line moved to the following wide shot.
- `scripts/dump-story-screenplay.ts` (new): prints the screenplay in play order with each cut's painting, captions and
  music cue (`npx tsx scripts/dump-story-screenplay.ts > out.md`).
- Docs: `docs/story-bible.md` (cassette paragraph, chapter table, 444 lines), `docs/story-campaign-design.md` (447
  dialogue lines), `docs/story-review.md` (new December 5 section).
- Not touched: `src/game/story-cut-art.json`, `src/game/music-cues.ts`, `tests/story-art.test.ts`, any objective,
  part, price or distance. No new images.

## Improvements a player will notice (evidence)

1. **The race before the hearing has a reason** (pos 16, ID 9). Celeste withdraws the line for the next day's hearing
   and asks how many people Aki's ideals will reach; Aki races for the Hakone podium microphone to invite them, and at
   the hearing the car park is full of people who heard the broadcast. Timeline now consistent with the bread round
   (the day before the hearing). Evidence: `output/dec05/story/storyboards/ch10-intro.jpg`, `ch10-victory.jpg`.
2. **The finale pays off the cassette** (pos 18, ID 11). Ren's one song for side B is "Blank" (空白), a stretch of
   silence from the DJ who feared silence; Aki fills it ("Quiet or not, I'm right here"). The kiss happens before
   Record and stays off the tape; on the wide shot Aki records his blank first, then "I'm hungry".
   Evidence: `output/dec05/story/storyboards/ch12-victory.jpg`.
3. **Chapter 3 matches its paintings and the recovery key becomes a character beat** (pos 3, ID 2). Rei no longer
   speaks over a garage painting she is not in; the bookmarked ledger, the branch target and the land price play in
   the office. Aki keeps the only key out of kindness ("give them my number, I'll pick up at three"), which pos 10
   pays off when she gives it up. Evidence: `output/dec05/story/storyboards/ch03-intro.jpg`, `ch03-victory.jpg`.
4. **Exposition chapters get stakes** — pos 12 (ID 8): Daichi hands off his own runs for the first time; Mei bets the
   podium means he sleeps in the passenger seat, and he does. Pos 13 (ID 15): a Kyoto driver whose family got the
   offer talks about copies only after a lap together. Pos 2 (ID 1): Aki parks the unsafe blue car and races her own.
   Evidence: `output/dec05/story/storyboards/ch09-intro.jpg`, `ch09-victory.jpg`, `ch16-intro.jpg`, `ch16-victory.jpg`.
5. **Payoffs and subtext**: Toru parts his father's oil-stuck order with the panel beater's help (pos 17); Daichi's
   「僕が行く」 is set up (pos 2) and passed to his brother (pos 18); Aki catches Ren's rain-night lie in Tokyo instead of
   another postponement; the washed bowls, the Kyoto notice and the Byakkotai parallel stop narrating their pictures.
   Evidence: `output/dec05/story/storyboards/ch11-victory.jpg`, `ch14-victory.jpg`, `ch12-intro.jpg`.
6. **Voices and fit**: nine distinct registers (Jun's お前, Rei's です/ます, Celeste's keigo, Ren's mother), contracted
   spoken English; Tokyo says "twice round the Palace" (2-lap route). Every line now fits the dialogue box without
   scrolling at 390 and 320 px: 15 of 892 checks needed scrolling at 320 px on master, 0 of 894 now.
   Evidence: `output/dec05/story/fit-before/report.json`, `output/dec05/story/fit/report.json`.

Full screenplay before/after: `output/dec05/story/screenplay-before.md`, `output/dec05/story/screenplay-after.md`.

## Verification

- Story tests: `npx tsx --test tests/story.test.ts tests/story-art.test.ts tests/music-cues.test.ts
  tests/story-delivery.test.ts tests/story-pit.test.ts tests/story-pit-balance.test.ts`: 35 tests, 35 pass, 0 fail.
  No test was edited or weakened.
- `npx tsc --noEmit -p .`: exit 0.
- Dialogue-box fit (every campaign and retry line shown in the real CutscenePlayer at 390×844 and 320×740, measuring
  overflow of the JA + EN text box): master 15 of 892 checks need scrolling, all at 320 px; this branch 0 of 894
  (`output/dec05/story/fit-before/report.json`, `output/dec05/story/fit/report.json`). No horizontal overflow, no line
  shown on the wrong painting.
- Browser pivots (scripts/test-story.mjs regexes vs the authored lines): 34 of 34 match, none missing.
- Cutscene layout (scripts/test-cutscene-layout.mjs): on master and this branch it times out at fixture `long-harbor`
  { chapter: 7, phase: 'intro', line: 14 } because that sequence has 14 lines (indices 0-13); this is a stale index in
  the script, not a story change (not STORY's file; left unchanged). A scratch copy with line 13 passes all 44 layouts
  (`output/dec05/story/layout/`).
- Full story traversal in the browser (scripts/test-story.mjs, under the capture lock): passed at 2026-12-05 03:03 (-11): "18 introductions and
  aftermaths, 13 settings and 34 pivotal scenes", no errors; every pivot captured at 1440, 390 and 320 px with the
  dialogue panel inside the viewport (`output/dec05/story/story-browser.json`, screenshots in
  `output/dec05/story/browser/`, e.g. `ch12-romance-first-kiss-desktop.png`, `ch12-romance-press-record-mobile-320.png`,
  `ch03-branch-target-desktop.png`, `ch18-two-washed-bowls-mobile-390.png`).

## Codex

- Run 1 (critique, gpt-6.2-astra ultra, read-only): first-time player read of all 18 chapters plus a Japanese script
  edit list and six rewrites (`output/dec05/story/codex/critique-answer.md`). Adopted: rewrites 1-6 (Hakone listener,
  Ren's song and kiss before Record, recovery key as a kind but bad promise, Aki parks the unsafe car, a Kyoto
  household driver, Aki offers the bench herself) and Japanese edits 1-7 and 9-25; edit 8 adapted (the Japanese now
  names Jun too, so both languages agree). Edit 5 adopted as Daichi's directions; the chapter title 靖國神社で会おう
  stays (an approved title) and is now the invitation's wording, not a "password".
- Run 2 (re-read of the rewritten script) and the image_gen runs for a new hearing painting: Codex refused with a usage
  limit ("try again at Dec 12th, 2026 12:49 AM", `output/dec05/story/codex/reread.log`). No credits were bought. An
  independent Claude reader re-read the before/after screenplay against Codex's critique instead: issues 2, 3, 5, 7 and
  9 fixed; 1, 4, 6, 8, 10, 11 and 12 partly fixed; 13 (hearing painting) not fixed. Its verified fixes (bread-round
  timeline, two painting/line mismatches, Celeste's and Rei's register) are in f6366d2b.
- Codex final-diff review: not possible (same usage limit). STORY reviewed its own diff against the preserved
  contracts (docs/story-review.md) and the tests above.

## Dropped

- New painting for pos 16 (ID 9, `ch10-victory`) v7-8, the panel beater and Aki at the hearing (Codex critique item 13): planned as a
  new cut file, dropped because image_gen was blocked by the Codex usage limit. `src/game/story-cut-art.json` is
  untouched, so ART's remapping is unaffected.

## Speaker changes (for OST, which retracks Rei's lines in music-cues.ts)

Line counts are unchanged except ch12-victory (one held line appended at index 11, no camera direction, no cue).
Speakers that differ from master a0826bc1:

- ch03-intro line 3: mei -> aki; line 9: rei -> yui (Rei no longer speaks over the garage painting)
- ch08-victory line 3: daichi -> aki
- ch09-intro line 4: rei -> daichi; line 5: yui -> jun; line 6: jun -> yui
- ch12-victory line 9: aki -> ren (the kiss painting); line 10: ren -> aki (Record pressed); line 11: new, ren
- Music label ch12-victory beat 9 "Press record: the rest can wait until breakfast" now sits on Ren's kiss line; Record
  is pressed at line 10. Labels were left unchanged per the brief; OST may want to move that label or its index.

## Remaining gaps (ranked)

1. The hearing's strongest exchange (panel beater and Aki, pos 16 v7-8) still plays over Toru's painting; needs the
   dropped new painting (Codex resets Dec 12).
2. The finale opening (pos 18 i3-8) still reads as status reports from several characters, shortened but not
   restructured.
3. Pos 9 (ID 6) and pos 13 (ID 15) earn their races less strongly than the rest; papers-carried-then-confirmed is still
   a repeated transaction in the middle chapters.
4. Ren's "later" postponements in pos 4-6 are trimmed but still recur once more than needed.
5. `scripts/test-cutscene-layout.mjs` fixture `long-harbor` uses line 14 of a 14-line sequence (fails on master too).
6. ART's planned new cuts in ch04-victory, ch06-intro and ch08-victory will conflict textually with STORY's rewritten
   lines; take STORY's speaker/ja/en and ART's added scene/shot/art (STORY-plan.md, Update 1).

## User-only decisions

- Generate the hearing painting (panel beater and Aki) after the Codex limit resets on Dec 12, as a new cut file.
- Whether OST moves the ch12-victory "Press record" cue label to line 10.

## Every rewritten line, before | after (JA + EN), with why per scene

Before = master a0826bc1. Lines identical in both languages and speaker are omitted (89 of 444).

#### Pos 1 (id 0) Side B is still blank — introduction (`ch01-intro`)

Why: Aki's refusal of a pity broadcast and her counter-offer (advertise van inspections) are now in her own blunt voice, and every subtitle is contracted speech.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i0 | **aki** SORAガレージへようこそ。直せない車はない。……屋根の雨漏りは、まだ直ってないけど。<br>*Welcome to SORA Garage. We can fix any car. The leaking roof is still waiting its turn.* | **aki** SORAガレージへようこそ。直せない車はない。……屋根の雨漏りは、まだ直ってないけど。<br>*Welcome to SORA Garage. We can fix any car. The leaky roof’s still waiting its turn.* |
| i1 | **ren** 新しい看板のお祝い。A面は峠用、B面は空白。いい夜が来たら、続きを録ろう。<br>*A present for the new sign. Side A is for the mountain road. Side B is blank. We’ll record a good night on it.* | **ren** 新しい看板のお祝い。A面は峠用、B面は空白。いい夜が来たら、続きを録ろう。<br>*A present for the new sign. Side A’s for the mountain road. Side B’s blank. We’ll put a good night on it.* |
| i2 | **aki** 選曲が間に合わなかった言い訳にしては、ずいぶん甘いね。<br>*That is a very sweet excuse for not finishing your playlist.* | **aki** 選曲が間に合わなかった言い訳にしては、ずいぶん甘いね。<br>*Pretty sweet excuse for not finishing your playlist.* |
| i3 | **aki** ……支店からだ。「港地区の担保見直しにより、三週間以内に全額返済」。払えなければ工房を明け渡せって。裏に王冠の印。<br>*It’s from our branch. “Harbor collateral review. Payment in full within three weeks.” If I can’t pay, they take the workshop. There’s a crown on the back.* | **aki** ……支店からだ。「港地区の担保見直しにより、三週間以内に全額返済」。払えなければ工房を明け渡せって。裏に王冠の印。<br>*From the branch: “Harbor collateral review. Repay in full within three weeks.” Or they take the workshop. Crown on the back.* |
| i4 | **jun** 親父さんがいなくなって二年。ようやく、お前の看板を掛けたところなのにな。<br>*Two years since your father died. You only just put your own sign up.* | **jun** 親父さんがいなくなって二年。ようやく、お前の看板を掛けたところなのにな。<br>*Two years since your dad passed. You’d only just put your own sign up.* |
| i5 | **mei** この王冠、港でも撮った。「CROWN」って。新しい倉庫の看板だと思ってた。<br>*I photographed that same crown at the harbor. It said CROWN. I thought it was a sign for a new warehouse.* | **mei** この王冠、港でも撮った。「CROWN」って。新しい倉庫の看板だと思ってた。<br>*I shot that same crown at the harbor. It said CROWN. I thought it was a new warehouse sign.* |
| i6 | **aki** 写真はあとで見せて。今は、このシャッターを閉めない方法が先。<br>*Show me later. Right now I need a way to keep this shutter open.* | **aki** 写真はあとで見せて。今は、このシャッターを閉めない方法が先。<br>*Show me later. Right now I need a way to keep this shutter up.* |
| i7 | **yui** 予約の修理代で、毎月の返済はできる。でも三週間で全額は無理。リフトも一基、止まったままだし。<br>*Booked repairs cover the monthly payments. Not the whole loan in three weeks. And one lift is still broken.* | **yui** 予約の修理代で、毎月の返済はできる。でも三週間で全額は無理。リフトも一基、止まったままだし。<br>*Booked repairs cover the monthly payments. Not the whole loan in three weeks. And one lift’s still dead.* |
| i8 | **daichi** アキ？ ダイチだ。港の配達所にも、同じ王冠の通知が来た。明日、空いてる？ 見てほしい車もある。<br>*Aki? It’s Daichi. Our harbor depot got a notice with the same crown. Free tomorrow? There’s a car I want you to see.* | **daichi** アキ？　ダイチだ。港の配達所にも、同じ王冠の通知が来た。明日、空いてる？　見てほしい車もあるんだ。<br>*Aki? It’s Daichi. Our harbor depot got the same crown notice. Free tomorrow? There’s a car I want you to look at.* |
| i9 | **ren** その前に箱根だよ。今夜のクラブ走行会、表彰台の三人には、僕の番組で話す時間がある。<br>*Hakone first. At tonight’s club meet, all three podium drivers get time on my show.* | **ren** その前に箱根だよ。今夜のクラブ走行会、表彰台の三人には、僕の番組で話す時間がある。<br>*Hakone first. At tonight’s club meet, the top three get airtime on my show.* |
| i10 | **aki** 同情を集める放送なら、出ないよ。<br>*If this is a broadcast asking people to pity me, I am not doing it.* | **aki** 同情してくれって話なら、私、出ないよ。<br>*If you’re asking them to feel sorry for me, I’m out.* |
| i11 | **ren** 腕のいい整備士を紹介するんだ。声まで油だらけの、愛想の悪いやつ。<br>*I’m introducing a great mechanic. Terrible manners. Even her voice has engine oil on it.* | **ren** 腕のいい整備士を紹介するんだ。声まで油だらけの、愛想の悪いやつ。<br>*I’m introducing a great mechanic. Lousy manners. Even her voice has engine oil on it.* |
| i12 | **aki** なら放送で、配達車の点検を募集して。リフトを直せば、夜の枠も増やせる。まずは今月を越す。<br>*Then use the airtime to ask for delivery-van inspections. Fix the lift and we can add evening slots. First, we get through this month.* | **aki** じゃ、配達の車、うちで点検しますって言って。リフトが直れば夜も入れられる。まずは今月だ。<br>*Then tell them we inspect delivery vans. Evenings too, once the lift’s fixed. This month first.* |
| i13 | **jun** 十ミリのソケット、忘れるな。強がりじゃナットは回らない。<br>*Take the ten-millimeter socket. Bravado will not turn a nut.* | **jun** 十ミリのソケット、忘れるな。強がりじゃナットは回らない。<br>*Take the ten-mil socket. Bravado won’t turn a nut.* |
| i14 | **aki** 父さんは、一人でここを守った。私だって。<br>*Dad kept this place going on his own. I can too.* | **aki** 父さんは、一人でここを守った。私だって。<br>*Dad kept this place going on his own. So can I.* |
| i15 | **ren** じゃ、僕が貸した工具も返してね。……帰ってからでいい。箱根で待ってる。<br>*Then give back the tools I lent you. After you get home will do. See you at Hakone.* | **ren** じゃ、僕が貸した工具も返してね。……帰ってからでいい。箱根で待ってる。<br>*Then give back the tools I lent you. After you get home’s fine. See you at Hakone.* |

#### Pos 1 (id 0) Side B is still blank — aftermath (`ch01-victory`)

Why: Voice pass only: shorter, contracted subtitles so the banter reads at the speed it is spoken.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v0 | **mei** 表彰台では笑わなかったのに、帰って車の音を聞いたら笑った。そっちを撮ったよ。<br>*You did not smile on the podium. You smiled listening to the car afterward. That is the photo I took.* | **mei** 表彰台では笑わなかったのに、帰って車の音を聞いたら笑った。そっちを撮ったよ。<br>*You didn’t smile on the podium. You smiled back here, listening to the car. That’s the shot I took.* |
| v1 | **aki** 三速の引っ掛かりが消えたから。写真は、手の汚れてない方でお願い。<br>*Third gear stopped catching. Please photograph the cleaner hand.* | **aki** 三速の引っ掛かりが消えたから。写真は、手の汚れてない方でお願い。<br>*Third gear stopped catching. Shoot the cleaner hand, please.* |
| v2 | **ren** SORAラジオ、今夜の伝言。配達車の点検が三件。電話の横、もう紙が足りない。<br>*Tonight’s messages for SORA Radio: three delivery-van inspections. We’re running out of paper by the phone.* | **ren** SORAラジオ、今夜の伝言。配達車の点検が三件。電話の横、もう紙が足りない。<br>*Tonight’s messages for SORA Radio: three van inspections. We’re out of paper by the phone.* |
| v3 | **daichi** 一件は僕。これが、弟と直してた車。最近、あいつ、この車を見に来なくなったんだ。<br>*One of those calls was mine. This is the car my brother and I were restoring. Lately he has stopped coming to work on it.* | **daichi** 一件は僕。これが、弟と直してた車。最近、あいつ、この車を見に来なくなったんだ。<br>*One of those was me. This is the car my brother and I were fixing up. Lately he’s stopped coming to work on it.* |
| v4 | **aki** 部品が揃わないの？<br>*Are you missing parts?* | **aki** 部品が揃わないの？<br>*Missing parts?* |
| v5 | **daichi** 揃わないのは、来月も居られる場所。明日、明るいうちにまた来て。全部話す。<br>*What we’re missing is somewhere to stay next month. Come back tomorrow in daylight. I’ll explain everything.* | **daichi** 揃わないのは、来月も居られる場所。明日、明るいうちにまた来て。全部話す。<br>*What we’re missing is somewhere to be next month. Come back tomorrow in daylight. I’ll tell you everything.* |
| v7 | **aki** 明日、もう一度だけ見に行く。工房の仕事は止められないから。<br>*I’ll go back tomorrow for a proper look. Just once. I cannot stop work here.* | **aki** 明日、もう一度だけ見に行く。工房の仕事は止められないから。<br>*I’ll go back tomorrow for one proper look. Just once. I can’t stop work here.* |
| v8 | **ren** カセット、持って帰って。B面は勝手に埋めないでよ。僕にも一曲、選ばせて。<br>*Take the cassette home. Don’t fill side B without me. Let me choose one song.* | **ren** カセット、持って帰って。B面は勝手に埋めないでよ。僕にも一曲、選ばせて。<br>*Take the cassette home. Don’t fill side B without me. Let me pick one song.* |
| v9 | **aki** 変な曲だったら録り直す。……おやすみ、レン。<br>*If it is a terrible song, I’m recording over it. Goodnight, Ren.* | **aki** 変な曲だったら録り直す。……おやすみ、レン。<br>*If it’s a terrible song, I’m taping over it. Night, Ren.* |

#### Pos 2 (id 1) Keep the harbor lights on — introduction (`ch02-intro`)

Why: The race now has a clear stake: Aki parks the unsafe blue car ("it stays here till they're fixed") and races her own, and Daichi's running habit 「僕が行く」 is said for the first time.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i0 | **daichi** 弟、牛乳瓶が鳴っても助手席でぐっすりだった。今じゃ万国橋で起き上がってさ。「兄ちゃん、ここから僕が道を言う」って。<br>*My brother used to sleep through the clink of milk bottles. Now he sits up at Bankoku Bridge. “Let me call the turns from here.”* | **daichi** 弟、牛乳瓶が鳴っても助手席でぐっすりだった。今じゃ万国橋で起き上がってさ。「兄ちゃん、ここから僕が道を言う」って。<br>*My brother used to sleep through the clink of milk bottles. Now he sits up at Bankoku Bridge: “I’ll call the turns from here.”* |
| i1 | **aki** 車を見たら帰るよ。うちにも待ってるお客さんがいる。<br>*I’ll look at the car, then go. I have customers waiting too.* | **aki** 車を見たら帰るよ。うちにも待ってるお客さんがいる。<br>*I’ll look at the car, then go. I’ve got customers waiting too.* |
| i2 | **daichi** 分かってる。青い車の方。弟が塗ったフェンダー、まだ色が合ってないだろ。<br>*I know. The blue one. My brother painted the fender. The color still doesn’t match.* | **daichi** 分かってる。青い車の方。弟が塗ったフェンダー、まだ色が合ってないだろ。<br>*I know. The blue one. He painted that fender. The color still doesn’t match.* |
| i3 | **mei** 壁の完成予想図だと、この車も配達所も消えてる。人まで、きれいに。<br>*In that redevelopment picture, the car and depot are gone. All the people, neatly erased too.* | **mei** 壁の完成予想図だと、この車も配達所も消えてる。人まで、きれいに。<br>*In that redevelopment picture, the car and the depot are gone. The people too, neatly.* |
| i4 | **brother** ここで見習いを続けられたら、初任給で反対側も塗るんだ。兄ちゃんが買った青、全然違うんだもん。<br>*If they keep me on here, my first pay buys the paint for the other side. Look at the blue my brother picked.* | **brother** ここで見習いを続けられたら、初任給で反対側も塗るんだ。兄ちゃんが買った青、全然違うんだもん。<br>*If they keep me on, my first pay buys paint for the other side. Look at the blue he bought. It’s all wrong.* |
| i5 | **aki** ……ダイチ。私は自分の工房だけで精いっぱい。港まで背負えない。<br>*Daichi. Keeping my own workshop is already more than I can manage. I cannot carry the harbor too.* | **aki** ……ダイチ。私は自分の工房だけで精いっぱい。港まで背負えない。<br>*Daichi, my own workshop’s already more than I can manage. I can’t carry the harbor too.* |
| i6 | **daichi** 背負ってほしいんじゃない。あいつが何を待ってるか、見てほしかった。<br>*I’m not asking you to carry it. I wanted you to see what he is waiting for.* | **daichi** 背負ってほしいんじゃない。あいつが何を待ってるか、見てほしかった。<br>*I’m not asking you to carry it. I wanted you to see what he’s waiting for.* |
| i7 | **ren** 次の葉書は、港の配達所の弟くんから。「夜通し働く兄ちゃんに、眠れる曲を」。<br>*Next postcard, from a young listener at the harbor depot: “Please play something that helps my brother sleep. He works all night.”* | **ren** 次の葉書は、港の配達所の弟くんから。「夜通し働く兄ちゃんに、眠れる曲を」。<br>*Next postcard’s from a young listener at the harbor depot: “Please play something to help my brother sleep. He works all night.”* |
| i8 | **aki** あの葉書、ダイチの弟だったんだ。……父さんが死んだ時、眠ると全部なくなりそうだった。今も、ときどき。<br>*That postcard was from your brother. When Dad died, I thought everything would disappear if I slept. Sometimes I still do.* | **aki** あの葉書、ダイチの弟だったんだ。……父さんが死んだ時、眠ると全部なくなりそうだった。今も、ときどき。<br>*That postcard was your brother. When Dad died, I thought everything would vanish if I slept. Sometimes I still do.* |
| i9 | **jun** だからって、目を開けたまま壊れるな。車なら、もう休ませてるだろ。<br>*That doesn’t mean you should break down with your eyes open. You would have let the car rest by now.* | **jun** だからって、目を開けたまま壊れるな。車なら、とっくに休ませてるだろ。<br>*So don’t break down with your eyes open. You’d have rested a car long ago.* |
| i10 | **daichi** その車が動けば、夜の配達も増やせる。配達所の契約更新料に、少しでも足せるから。<br>*If that car runs, I can take more night deliveries and put something toward the depot’s lease renewal.* | **daichi** その車が動けば、夜の便も僕が行く。配達所の更新料に、少しでも足せる。<br>*Get that car running and I’ll take the night runs too. Every bit helps with the depot’s lease.* |
| i11 | **aki** このブレーキで？ 駄目。今夜、もう一台増やす前に、こっちを直す。<br>*With these brakes? No. Before you add another car to tonight’s work, we fix this one.* | **aki** このブレーキで夜の配達？　駄目。直すまで、この車はここ。<br>*Night runs on these brakes? No. It stays here till they’re fixed.* |
| i12 | **mei** レンに電話してみる。今夜の走行会に、店の人も呼べないかな。写真に何を残すか、本人に聞きたい。<br>*I’ll call Ren. Could we invite the shopkeepers to tonight’s meet? I want to ask them what belongs in the photographs.* | **mei** レンに電話してみる。今夜の走行会に、店の人も呼べないかな。写真に何を残すか、本人に聞きたい。<br>*I’ll call Ren. Could we get the shopkeepers to tonight’s meet? I want to ask them what goes in the photos.* |
| i14 | **aki** 先に車を直す。それから走る。話を聞くのは、そのあと。約束は、それだけ。<br>*We fix the car, then race. After that, I’ll listen. That is all I am promising.* | **aki** 今夜は私の車で走る。終わったら、店の人の話も聞く。今日はそこまでね。<br>*I’ll race my own car tonight. Afterward I’ll hear them out. That’s as far as I go today.* |
| i15 | **daichi** それでいい。……来てくれて、ありがとう。<br>*That is enough. Thank you for coming.* | **daichi** それでいい。……来てくれて、ありがとう。<br>*That’s enough. Thanks for coming.* |

#### Pos 2 (id 1) Keep the harbor lights on — aftermath (`ch02-victory`)

Why: Voice pass: contracted subtitles; the fishmonger and the passenger-window beats unchanged in content.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v0 | **daichi** 缶コーヒー、全員分。まだ温かい。表彰台より先に、こっちを受け取って。<br>*Canned coffee for everyone. Still warm. Collect this before your podium congratulations.* | **daichi** 缶コーヒー、全員分。まだ温かい。表彰台のお祝いより先に、こっちを受け取って。<br>*Canned coffee for everyone. Still warm. Take this before the podium congratulations.* |
| v2 | **brother** 運転は兄ちゃん。僕はこっちで道案内。助手席の窓、まだ手で押さないと下がらないよ。<br>*My brother drives. I call the turns. You still have to give the passenger window a push.* | **brother** 運転は兄ちゃん。僕はこっちで道案内。助手席の窓、まだ手で押さないと下がらないよ。<br>*My brother drives. I call the turns. You still have to give the passenger window a shove.* |
| v3 | **mei** 魚屋のおかみさん、写真を撮るって言ったら、またシャッターを上げてくれた。「閉まってる写真なら銀行さんが持ってるよ」って。<br>*The fishmonger rolled her shutter back up for me. “The bank’s got a picture of it closed,” she said.* | **mei** 魚屋のおかみさん、写真を撮るって言ったら、またシャッターを上げてくれた。「閉まってる写真なら銀行さんが持ってるよ」って。<br>*The fishmonger rolled her shutter back up for my camera. “The bank’s already got a picture of it closed,” she said.* |
| v5 | **aki** この人数に、工房だけ助けてくれとは言えないよね。……でも、何から？<br>*I cannot ask all these people to save only my workshop. But where do we begin?* | **aki** この人数に、工房だけ助けてくれとは言えないよね。……でも、何から？<br>*I can’t ask all these people to save just my workshop. But where do we start?* |
| v6 | **rei** 空城レイです。融資の審査をしています。その王冠の計画を通した審査書に、私の署名があります。<br>*I’m Rei Sorashiro. I assess loans. My signature is on the report that approved that crown’s plan.* | **rei** 空城レイです。融資の審査をしています。その王冠の計画を通した審査書に、私の署名があります。<br>*I’m Rei Sorashiro. I assess loans. My signature’s on the report that approved that crown’s plan.* |
| v7 | **aki** ここへ来て、何をしてほしいの。許してほしい？<br>*What do you want from us? Forgiveness?* | **aki** ここへ来て、何をしてほしいの。許してほしい？<br>*So what do you want from us? Forgiveness?* |
| v8 | **rei** まず、見てほしいものがあります。私が何に署名したか、あなたにも。<br>*First, there is something I need you to see. What I put my name to.* | **rei** まず、見てほしいものがあります。私が何に署名したか、あなたにも。<br>*First, I need you to see something. What I put my name to.* |
| v9 | **aki** 明日の閉店後。話は最後まで聞く。許す約束は、しない。<br>*After closing tomorrow. I’ll hear you out. I am not promising forgiveness.* | **aki** 明日の閉店後。話は最後まで聞く。許す約束は、しない。<br>*Tomorrow, after closing. I’ll hear you out. I’m not promising forgiveness.* |

#### Pos 3 (id 2) Blueprint of a crown — introduction (`ch03-intro`)

Why: The office cuts showed only Rei and Aki while Rei spoke over a garage painting she is not in; the bookmarked ledger, the branch target and the land price now play in the office, and the garage cuts belong to Yui, Jun and Ren.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i0 | **rei** これがリフトの修理資金の申込書。見積書と、土曜までの予約票が六枚。隣は同じ支店の稟議書です。<br>*Here’s your application to repair the lift. Estimate, six bookings through Saturday. Beside it is another application from the same branch.* | **rei** これが空本さんのリフト修理の申込書。見積書と、土曜までの予約票が六枚。隣は、同じ支店の別の稟議書です。<br>*Your application to repair the lift. The estimate, six bookings through Saturday. Next to it, another file from the same branch.* |
| i1 | **aki** こっちはもう決裁印が押してある。借りる人の仕事は？　売上の欄、空っぽだよ。<br>*This one’s approved. What does the borrower do? The sales box is empty.* | **aki** こっちはもう決裁印が押してある。借りる人の仕事は？　売上の欄、空っぽだよ。<br>*This one’s already approved. What does the borrower even do? The sales box is empty.* |
| i2 | **rei** この空き地を買って売ります。先月の隣の土地の売値を、新しい担保の値段に使いました。<br>*They’ll buy this empty lot to sell it. We used last month’s sale next door to value the collateral.* | **rei** 空き地を買って、売るだけです。先月の隣の土地の売値を、担保の値段に使いました。<br>*They buy an empty lot and sell it on. We valued it off last month’s sale next door.* |
| i3 | **mei** 同じ日に、リフトの方は保留。土曜はもう朝から晩まで埋まってる。<br>*Same date. The lift went on hold. Look at Saturday. Every slot’s taken.* | **aki** 父さんの台帳も出したよね。土曜のページに、しおりを挟んで。……あれ、開いた？<br>*I sent Dad’s job book too. Bookmarked at Saturday. Did you even open it?* |
| i4 | **rei** 支店の今期の貸出増加目標です。日銀から各行への「窓口指導」を受けて、本店がうちに割り振った額。<br>*Here’s our branch target for loan growth this quarter. After the Bank of Japan gave the banks its “window guidance,” head office gave us our share.* | **rei** あの時は、開きもしませんでした。……理由は、これです。日銀の「窓口指導」で、本店がうちに下ろした今期の貸出目標。<br>*I never opened it then. Here’s why: our branch’s lending target, passed down under the Bank of Japan’s “window guidance.”* |
| i5 | **rei** リフトの一件じゃ、目標の数字はほとんど動かない。土地なら一筆で埋まる。私が土地の方を先に通しました。<br>*The lift barely moved our number. One land deal could fill the gap. I put that file through first.* | **rei** リフトの一件じゃ、数字はほとんど動かない。土地なら一筆で埋まる。……だから私が、土地の方を先に通しました。<br>*Your lift barely moves that number. One land deal fills it. So I put the land through first.* |
| i6 | **aki** この地番、うちの裏だ。売値がついたら、次はうちを担保にいくら貸せるかが変わるんだね。<br>*That lot backs onto us. Once it sells, the bank can lend even more against the ground under my shop.* | **aki** この地番、うちの真裏だ。ここが売れたら、次はうちの土地にも、その値段で値札がつくんだね。<br>*That lot’s right behind my shop. Once it sells, they price my ground off it next.* |
| i7 | **rei** 買い手はメリディアン評議会と組んだ天際開発です。港のCROWN契約では、移転する店の売上も賃金も指定端末を通る。<br>*Tensai Development is buying for the Meridian Council’s CROWN project. Shops that move into the harbor development must use its terminals for sales and wages.* | **rei** 買い手は天際開発。評議会のCROWN計画です。港へ移った店は、売上も賃金も、この端末を通す。それが条件です。<br>*Tensai’s buying, for the Council’s CROWN plan. Shops that move there must run sales and wages through this terminal.* |
| i8 | **aki** 私、父さんの台帳を開いて、土曜にしおりを挟んだの。空城さん、あのページ、読んだ？<br>*I put a bookmark on Saturday in Dad’s job book. Rei, did you read that page?* | **aki** 一件じゃ数字が動かない、か。……父さんの土曜も、ただの一件なんだね。<br>*“Barely moves the number.” So Dad’s Saturdays are just one file.* |
| i9 | **rei** ……読んでません。付箋の油が、次のページにまで移ってました。今日初めて開きました。<br>*No. The oil on your bookmark went right through to the next page. I opened it for the first time today.* | **yui** じゃあ、銀行のじゃない帳面を見せてあげる。私の試作機、SORA X.O.R.。<br>*Then let me show you a ledger that isn’t the bank’s. My prototype: SORA X.O.R.* |
| i10 | **yui** これ、私の試作機。SORA X.O.R.。店がトークンで払うと、三台に記録が残る。中継器の電源はレンに借りてきてもらった。<br>*My prototype, SORA X.O.R. When shops pay each other in tokens, three terminals keep a record. Ren borrowed the power unit for the relay.* | **yui** 店同士がトークンで払うと、三台に同じ記録が残る。一台壊れても消えない。中継器の電源は、レンが借りてきてくれた。<br>*Shops pay in tokens; all three terminals keep the record. Lose one, it survives. Ren borrowed the relay’s power unit.* |
| i11 | **aki** 機械を増やすなら、置いてくれる人が要る。私、人に頼むのは下手なんだ。<br>*More terminals need people willing to host them. I am not very good at asking.* | **aki** 機械を増やすなら、置いてくれる店が要る。……私、人に頼むのは下手なんだよね。<br>*More terminals means finding shops to host them. And I’m terrible at asking.* |
| i12 | **jun** この万力、親父さんの買い物じゃない。隣の板金屋から借りて、そのままだ。<br>*Your father did not buy this vise. He borrowed it from the body shop next door. It never went back.* | **jun** この万力、親父さんが買ったんじゃない。隣の板金屋から借りて、そのままだ。<br>*Your dad never bought this vise. He borrowed it from the panel beater next door and never gave it back.* |
| i13 | **aki** 二年間、毎日使ってたのに。そんなこと、聞きもしなかった。<br>*I have used it every day for two years. I never even asked.* | **aki** 二年間、毎日使ってたのに。……聞きもしなかった。<br>*I’ve used it every day for two years. I never even asked.* |
| i14 | **jun** 親父さんの真似をするなら、頼むところまで真似しろ。<br>*If you’re going to be like your father, learn how he asked for help too.* | **jun** 親父さんの真似をするなら、頼むところまで真似しろ。<br>*If you’re going to copy your dad, copy the part where he asked.* |
| i15 | **aki** 箱根で、端末を置く店を探そう。説明はユイに任せる。私は……修理の相談なら受ける。<br>*Let’s find shops at Hakone that will take a terminal. Yui can explain it. I can… handle the repair questions.* | **aki** 箱根の走行会には、あっちの店の人たちも見に来る。今夜は走って、それから頼んでみる。説明はユイ、修理の相談は私。<br>*Hakone’s shopkeepers come out to watch the meet. Tonight I race, then I ask. Yui explains; I take the repair questions.* |

#### Pos 3 (id 2) Blueprint of a crown — aftermath (`ch03-victory`)

Why: The recovery key becomes a kindness that is also a bad system (Aki gives every shop her number, "even at three"), which the blackout pays off; Jun's all-night amplifier repair proves she asked for help.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v0 | **jun** 表彰台のあと、箱根の店のアンプを朝まで直した。お礼に、端末を置いてくれるって。仲間集めって、こういうことか。<br>*After the podium I fixed a Hakone shop’s amplifier until dawn. In return, they’ll host a terminal. So this is how you find allies.* | **jun** 表彰台のあと、アキが頭を下げた店のアンプを、朝まで直した。お礼に、端末を置いてくれるって。<br>*After the podium, Aki asked a shop for help, and I fixed their amp till dawn. They’ll host a terminal.* |
| v1 | **yui** 端末を置きたい店が五軒。まだ試作だけど、机の上だけの夢じゃなくなった。<br>*Five shops want a terminal. It is still a prototype, but the dream has left my desk.* | **yui** 端末を置きたい店が五軒。まだ試作機なのに、私の机から出ていった。<br>*Five shops want one. It’s still a prototype, and it’s already left my desk.* |
| v2 | **aki** 設置は一軒ずつ。ネットワークが止まった時に動かし直す復旧鍵は、私が一人で預かる。誰かが責任を持たないと。<br>*One shop at a time. If the network stops, it takes a recovery key to restart it. I’ll keep that key myself. Somebody has to be responsible.* | **aki** 一軒ずつね。止まった時に動かし直す復旧鍵は、私が持つ。店にはうちの番号を教えて。夜中でも私が出るから。<br>*One shop at a time. I’ll hold the recovery key that restarts it. Give them my number. I’ll pick up, even at three a.m.* |
| v3 | **yui** 設計の変更は私に見せて。自分で直せない回路を、増やしたくない。<br>*Show me any design changes. I don’t want circuits out there that I cannot repair.* | **yui** 設計を変える時は、必ず私に見せて。自分で直せない回路を、外に出したくない。<br>*Show me any design change first. I won’t send out a circuit I can’t fix myself.* |
| v4 | **mei** 港の店主たちにも確かめた。写真と通知、レイの説明がつながった。私の名前で記事にする。<br>*I checked with the harbor shopkeepers. The photographs, notices and Rei’s account fit. I’ll put my name on the article.* | **mei** 港の店主たちにも確かめた。写真と通知、レイの説明がつながった。私の名前で記事にする。<br>*I checked with the harbor shopkeepers. The photos, the notices and Rei’s account all fit. It’s going out under my name.* |
| v5 | **rei** 記事には、私の名前も残してください。署名したのは、私です。<br>*Keep my name in the article too. I’m the one who signed it.* | **rei** 記事には、私の名前も残してください。署名したのは、私です。<br>*Leave my name in it too. I’m the one who signed.* |
| v6 | **ren** 天際開発の天宮トオルからだ。出資できる新しい工房を見せたいって。「リフトの見積書もお持ちください」だってさ。<br>*Toru Amamiya at Tensai Development wants to show us a workshop he can finance. Says to bring the estimate for the lift.* | **ren** 天際開発の天宮トオルからだ。出資できる新しい工房を見せたいって。「リフトの見積書もお持ちください」だってさ。<br>*Toru Amamiya at Tensai Development wants to show us a workshop he’d finance. “Please bring the estimate for your lift,” he says.* |
| v7 | **aki** 行ってみる。相手が描いた未来も、この目で見たい。<br>*I’ll go. I want to see the future he has drawn for us.* | **aki** 行ってみる。相手が描いた未来も、この目で見たい。<br>*I’ll go. I want to see the future he’s drawn for us.* |
| v8 | **ren** じゃ、僕もネクタイを探そう。……君に本音を言おうとすると、それだけで首が締まるけど。<br>*Then I’ll find a tie. Though my throat already tightens whenever I try to tell you something real.* | **ren** じゃ、僕もネクタイを探さないと。成人式以来だ。……あれ締めると、しゃべれなくなるんだよな。<br>*Then I need a tie. First since my coming-of-age day. I can never talk with one on.* |
| v9 | **aki** 首より先に、ほどけた靴ひもを見て。置いていくよ、DJ。<br>*Check your untied shoelace before your neck. Keep up, DJ.* | **aki** 首より先に、ほどけた靴ひも。置いてくよ、DJ。<br>*Forget your neck. Your shoelace is undone. Keep up, DJ.* |

#### Pos 4 (id 3) Across the midnight line — introduction (`ch04-intro`)

Why: Voice pass: Toru's paper habits and Celeste's polite pressure kept; subtitles contracted.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i0 | **toru** 地下の黒い車を見たかい。今夜、日光で走らせる。商談より、そっちの方が得意でね。<br>*Did you see the black car downstairs? I’m taking it to Nikko tonight. I prefer that work to negotiations.* | **toru** 地下の黒い車、見たかい。今夜、日光で走らせる。商談より、そっちの方が得意でね。<br>*Did you see the black car downstairs? I’m running it at Nikko tonight. I’m better at that than at deals.* |
| i1 | **toru** 空本さん、これが君の新しい工房だ。六基のリフト。部品を待たせない倉庫。SORAの看板も。<br>*Ms. Soramoto, this could be your workshop. Six lifts. A warehouse that keeps parts ready. Your SORA sign.* | **toru** 空本さん、これが君の新しい工房だ。リフトは六基。部品は隣の倉庫からすぐ出せる。看板はSORAのままだ。<br>*Ms. Soramoto, this could be your new workshop. Six lifts. Parts straight from the warehouse next door. The sign stays SORA.* |
| i2 | **daichi** 雨漏りも、夜中の掛け持ちも、なくなるのか。……正直、欲しいよ。<br>*No leaking roof. No second job through the night. Honestly, I want it.* | **daichi** 雨漏りも、夜中の掛け持ちもなくなるのか。……正直、欲しいよ。<br>*No leaky roof. No second job all night. Honestly? I want it.* |
| i5 | **yui** 契約書の、この赤い印の条項……。復旧鍵と、ネットワークを止める権限まで渡せと？<br>*This clause marked in red. You want the recovery key, and the power to shut the network down?* | **yui** 契約書の、この赤い印の条項……。復旧鍵と、ネットワークを止める権限まで渡せと？<br>*This clause marked in red… You want the recovery key, and the power to shut the network down?* |
| i6 | **celeste** その鍵を預かれば、店の入居が決まる前に銀行が支払えます。六基とも、今月中に発注できますよ。<br>*With that key as security, our bank can pay before a single tenant moves in. You could order all six lifts this month.* | **celeste** その鍵を預かれば、店の入居が決まる前に銀行が支払えます。六基とも、今月中に発注できますよ。<br>*With that key as security, our bank pays before a single tenant moves in. You could order all six lifts this month.* |
| i7 | **aki** うちに修理が何件来るかは、誰も聞かないんだね。<br>*Nobody wants to know how many repairs I can bring in?* | **aki** うちに修理が何件来るかは、誰も聞かないんだね。<br>*And nobody asks how much repair work I bring in.* |
| i8 | **toru** 父の工場は、つなぎの融資を一週間待てずに潰れた。機械を止めた日も、注文書は机に積んであった。<br>*My father’s factory could not wait a week for bridge financing. Orders still covered the desk when we stopped the machines.* | **toru** 父の工場は、つなぎの融資を一週間待てずに潰れた。機械を止めた日も、注文書は机に積んであった。<br>*My father’s factory couldn’t wait one week for bridge financing. The desk was still covered in orders the day we stopped the machines.* |
| i9 | **toru** ほら、最後の注文書だ。油で二枚くっついてる。はがすと父の字まで破れそうで、そのまま持ってる。<br>*Here’s his last order. Two sheets stuck together with oil. If I pull them apart I’ll tear his handwriting.* | **toru** ほら、最後の注文書だ。油で二枚くっついてる。はがすと父の字まで破れそうで、そのまま持ってる。<br>*Here’s his last order. Two sheets stuck together with oil. Pull them apart and I’d tear his handwriting.* |
| i10 | **aki** ……この図面、一晩借りていい？　弟くんに作業台を見せたい。本人が決めることだから。<br>*May I take the drawing home tonight? I want to show the boy his bench. Let him decide if he wants it.* | **aki** ……この図面、一晩借りていい？　弟くんに作業台を見せたい。本人が決めることだから。<br>*Can I take the drawing home tonight? I want to show the boy his bench. It’s his decision.* |
| i12 | **aki** 測量にだけ署名する。隣との境を引いてもらう。これで設計は直せるでしょう。<br>*I’ll sign for a survey of my premises. Have them mark the boundary next door. We can still change the drawing.* | **aki** 測量にだけ署名する。隣との境を引いてもらう。これで設計は直せるでしょう。<br>*I’ll sign for a survey, that’s all. Have them mark the line with next door. Then we can still change the drawing.* |
| i14 | **toru** 鉛筆で囲んだところを見せてあげなさい。私も父に初めて作業台をもらった日は、帰りたくなかった。<br>*Show him the bench I circled. The day Dad gave me my first bench, I wouldn’t go home.* | **toru** 鉛筆で囲んだところを見せてあげなさい。私も父に初めて作業台をもらった日は、帰りたくなかった。<br>*Show him the bench I circled. The day my father gave me my first bench, I wouldn’t go home.* |
| i15 | **aki** ほら、窓の下。うちの緑の作業台を運び込もう。ここに置けば、君専用になるよ。<br>*See, under the window. We can move our old green bench there. You could have it all to yourself.* | **aki** ほら、窓の下。うちの緑の作業台を運び込もう。ここに置けば、君専用だよ。<br>*See, under the window? We’ll move our old green bench in there. All yours.* |
| i16 | **brother** ほんとに僕の？　ここ、名前を書いていい？　フェンダーの青、まだ余ってる。<br>*Is it really mine? Can I paint my name on it? I’ve got blue left from the fender.* | **brother** ほんとに僕の？　ここ、名前を書いていい？　フェンダーの青、まだ余ってる。<br>*Really mine? Can I paint my name on it? I’ve got blue left over from the fender.* |
| i17 | **aki** いいよ。約束。明日の朝、私が一緒に塗る。<br>*Yes. I promise. Tomorrow morning we’ll paint it together.* | **aki** いいよ。約束。明日の朝、私が一緒に塗る。<br>*Yes. Promise. Tomorrow morning we’ll paint it together.* |

#### Pos 4 (id 3) Across the midnight line — aftermath (`ch04-victory`)

Why: Voice pass and one fit fix: the panel beater's doorway request now unambiguously means selling to Tensai would buy the flat.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v0 | **ren** 表彰台のマイク、どうぞ。いつもの整備士の声でいい。みんな聞いてる。<br>*The podium microphone is yours. Your usual mechanic’s voice will do. They’re listening.* | **ren** 表彰台のマイク、どうぞ。いつもの整備士の声でいい。みんな聞いてる。<br>*The podium mic’s yours. Your usual mechanic’s voice will do. They’re listening.* |
| v1 | **aki** SORAガレージの空本アキです。私たちは、この街でSORA X.O.R.を育てます。<br>*I’m Aki Soramoto, from SORA Garage. We are going to build SORA X.O.R. here, with this city.* | **aki** 横浜のSORAガレージ、空本アキです。港の店同士で使える端末、SORA X.O.R.を作ってます。<br>*Aki Soramoto, SORA Garage, Yokohama. We’re building SORA X.O.R., terminals the harbor shops can share.* |
| v2 | **aki** 港で修理を続けたい人、よかったら一緒に。新しい工房の話も来たよ。……まだ、測ってるところだけど。<br>*If you want to keep fixing things at the harbor, come find us. We’ve even got a workshop drawing. They’re measuring up now.* | **aki** 港で修理を続けたい人は、よかったら一緒に。新しい工房の話も来たよ。……まだ、測ってるところだけど。<br>*If you want to keep fixing things at the harbor, come find us. We’ve even been offered a new workshop. They’re still measuring.* |
| v3 | **yui** まずは動く端末を、もう一台。帰ったら半田ごてを温めよう。<br>*First, one more working terminal. Let’s warm up the soldering iron when we get back.* | **yui** まずは動く端末を、もう一台。帰ったら半田ごてを温めよう。<br>*First, one more working terminal. Let’s warm up the soldering iron when we’re back.* |
| v5 | **mei** 写真、撮っていい？ 車だけじゃなくて、今の顔を。<br>*May I take a photograph? Not just the cars. Your faces, right now.* | **mei** 写真、撮っていい？　車だけじゃなくて、今の顔を。<br>*Can I take a photo? Not just the cars. Your faces, right now.* |
| v7 | **ren** 少し。僕も震えてる。……レースのせいじゃない。帰ったら、君に話すことがある。<br>*A little. I’m shaking too. Not from the race. There is something I need to tell you when we get home.* | **ren** 少し。僕も震えてる。……レースのせいじゃない。帰ったら、君に話すことがある。<br>*A little. I’m shaking too. Not from the race. There’s something I need to tell you when we get home.* |
| v8 | **aki** じゃあ、B面はもう少し空けておく。焦って録った声って、すぐ分かるから。<br>*Then I’ll leave side B blank a little longer. You can always hear when someone rushed a recording.* | **aki** じゃあ、B面はもう少し空けておく。焦って録った声って、すぐ分かるから。<br>*Then side B stays blank a little longer. You can always hear a rushed recording.* |
| v9 | **jun** 二人とも、朝焼けの続きは帰り道で。借りた工具を返すまで、今日の仕事だ。<br>*You two can finish watching the sunrise on the way home. The job ends when the borrowed tools are back.* | **jun** 二人とも、朝焼けの続きは帰り道で。借りた工具を返すまでが、今日の仕事だ。<br>*You two can finish the sunrise on the drive home. The job’s not done till the borrowed tools are back.* |
| v10 | **brother** 蓋、開いたよ。……アキさん、ここの赤い線、隣のおじさんの台まで行ってる。<br>*Got it open. Aki, the red survey line runs right through his bench next door.* | **brother** 蓋、開いたよ。……アキさん、ここの赤い線、隣のおじさんの台まで行ってる。<br>*Got it open. Aki, this red line runs right through his bench next door.* |
| v11 | **aki** 六基並べると、ここまで要るんだ。……この万力、お返しします。父がずっとお借りして。重いので、そっち持っていただけますか。<br>*Six lifts take up all this room. We owe you this vise. Dad had it all those years. Could you take the far end?* | **aki** 六基並べると、ここまで要るんだ。……この万力、お返しします。父がずっとお借りして。重いので、そっち持っていただけますか。<br>*Six lifts need all this room. We owe you this vise. Dad had it all those years. Could you take the far end?* |
| v12 | **panelbeater** おう。せーの。……戻すのはそっちだよ、アキちゃん。そっちの台のほうが使いやすいから貸したんだ。それより、巻尺を貸してくれ。<br>*On three. There. Back on your bench, Aki. That’s why I lent it. There’s more elbow room on your side. Could I borrow your tape measure?* | **panelbeater** おう。せーの。……戻すのはそっちだよ、アキちゃん。そっちの台のほうが使いやすいから貸したんだ。それより、巻尺を貸してくれ。<br>*On three. There. Back on your bench, Aki. That’s why I lent it. More elbow room on your side. Lend me your tape measure?* |
| v14 | **panelbeater** いや、玄関だよ。かみさんが一階の部屋を見つけた。天際の言い値でここを売れば買えるんだ。見に行く時、一緒に来てくれるか。<br>*It’s for a doorway. My wife found a ground-floor flat. What Tensai offered for this place would buy it. Come with us when we go and look, will you?* | **panelbeater** いや、玄関だよ。かみさんが一階の部屋を見つけた。ここを天際に売れば買えるんだ。見に行く時、一緒に来てくれるか。<br>*For a doorway. My wife’s found a ground-floor flat. Selling this place to Tensai would buy it. Come and look with us?* |
| v16 | **aki** 塗れない。この工房のままなら、そこは修理で毎日使う。昨日は君の台だって言ったのに。ごめん。蓋、私が閉めていい？<br>*We can’t paint it. If we stay here, I need that bench for repairs every day. Yesterday I promised it was yours. I’m sorry. Can I put the lid back?* | **aki** 塗れない。この工房のままなら、そこは修理で毎日使う。昨日は君の台だって言ったのに。ごめん。蓋、私が閉めていい？<br>*We can’t paint it. If we stay, I need that bench every day. I said yesterday it was yours. I’m sorry. Can I close the lid?* |
| v17 | **brother** ……自分でやる。<br>*I can do that myself.* | **brother** ……自分でやる。<br>*I’ll do it myself.* |

#### Pos 5 (id 12) Forty-eight to the sky — introduction (`ch13-intro`)

Why: Mei's view is the real Akechidaira ropeway outlook; subtitles contracted.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i1 | **aki** 表彰台で話してから、まだ三日だよ。返事が早いね。<br>*It has only been three days since the podium. They answer fast.* | **aki** 表彰台で話してから、まだ三日だよ。返事が早いね。<br>*Only three days since the podium. They answer fast.* |
| i3 | **aki** 見せるなら、壊れても自分で直せる形で。山の上じゃ、修理屋は呼べないから。<br>*Then we show them one they can repair themselves. Nobody can call a repairman to the top of a mountain.* | **aki** 見せるなら、壊れても自分で直せる形で。山の上じゃ、修理屋は呼べないから。<br>*Then we show them one they can fix themselves. Nobody can call a repairman up a mountain.* |
| i4 | **ren** 中継器は、僕が借りてきたのを使って。峠の上まで、ちゃんと届く。<br>*Use the relay I borrowed. It reaches all the way to the top.* | **ren** 中継器は、僕が借りてきたのを使って。峠の上まで、ちゃんと届く。<br>*Use the relay I borrowed. It reaches right to the top.* |
| i5 | **aki** 借り物なら、貸主の名前を箱に書いておいて。返す時に迷わないように。<br>*If it is borrowed, write the owner’s name on the case. So we know where it goes back.* | **aki** 借り物なら、貸主の名前を箱に書いておいて。返す時に迷わないように。<br>*If it’s borrowed, write the owner’s name on the case. So we know where it goes back.* |
| i7 | **daichi** 上りは一方通行で、カーブが二十。い、ろ、は……最後が「ね」。曲がるたびに、看板に一文字ずつ。<br>*One way uphill, twenty curves. I, ro, ha… the last one is ne. Every bend has its own letter on a board.* | **daichi** 上りは一方通行で、カーブが二十。い、ろ、は……最後が「ね」。曲がるたびに、看板に一文字ずつ。<br>*One way uphill, twenty curves. I, ro, ha… the last one’s ne. Every bend has its own letter on a board.* |
| i8 | **jun** いろは歌か。「色は匂へど散りぬるを」。いい曲は、最初の一音じゃ決まらない。最後まで登らないと。<br>*The iroha poem. “Though colours glow, they scatter.” A good song is never decided by its first note. You have to climb to the end.* | **jun** いろは歌か。「色は匂へど散りぬるを」。いい曲は、最初の一音じゃ決まらない。最後まで登らないと。<br>*The iroha poem. “Though colours glow, they scatter.” A good song isn’t decided by its first note. You have to climb to the end.* |
| i9 | **mei** 頂上の明智平から、中禅寺湖と男体山が見えるって。茶屋の人には、撮る前に聞くね。<br>*From Akechidaira at the top you can see Lake Chūzenji and Mount Nantai. I’ll ask the teahouse people before I take any pictures.* | **mei** 明智平からロープウェイで上がると、湖まで見えるって。茶屋の人には、撮る前に聞くね。<br>*Take the ropeway up from Akechidaira and you can see the lake. I’ll ask the teahouse people before I take pictures.* |
| i10 | **aki** 茶屋が上で待ってる。端末を届けよう。……四十八じゃなくて、上りの二十を。<br>*The teahouse is waiting at the top. Let us take it the terminal. Not forty-eight turns: the twenty going up.* | **aki** 茶屋が上で待ってる。端末を届けよう。……四十八じゃなくて、上りの二十を。<br>*The teahouse is waiting at the top. Let’s take them the terminal. Not forty-eight turns: the twenty going up.* |

#### Pos 5 (id 12) Forty-eight to the sky — aftermath (`ch13-victory`)

Why: Ren's dawn promise (paid off at the Nikko finale) kept; the tools and tape-measure lines shortened to fit 320 px.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v0 | **mei** 茶屋のおばあさん、端末を置いてくれるって。表彰台より先に、修理の手順書を読んでた。<br>*The old lady at the teahouse will host the terminal. Before the podium, she was already reading the repair instructions.* | **mei** 茶屋のおばあさん、端末を置いてくれるって。表彰台より先に、修理の手順書を読んでた。<br>*The old lady at the teahouse will host the terminal. She was reading the repair instructions before the podium.* |
| v2 | **daichi** 日光のクラブ、港の配達便と組みたいって。週末の荷物を運ぶ代わりに、こっちの書類も運んでくれる。<br>*The Nikko club wants to team up with the harbor couriers. They will carry our papers if we carry their weekend parcels.* | **daichi** 日光のクラブ、港の配達便と組みたいって。週末の荷物を運ぶ代わりに、こっちの書類も運んでくれる。<br>*The Nikko club wants to team up with the harbor couriers. They’ll carry our papers if we carry their weekend parcels.* |
| v3 | **aki** 一人で全部運ぶって言わないの、珍しいね。<br>*That is new. You did not offer to carry it all yourself.* | **aki** 一人で全部運ぶって言わないの、珍しいね。<br>*That’s new. You didn’t offer to carry it all yourself.* |
| v6 | **aki** うん。聞いてる。<br>*Yes. I am listening.* | **aki** うん。聞いてる。<br>*Mm. I’m listening.* |
| v7 | **ren** ……ここ、夜明けはもっときれいなんだって。いつか、一緒に見たい。<br>*…They say it is even more beautiful here at dawn. I would like to see it with you someday.* | **ren** ……ここ、夜明けはもっときれいなんだって。いつか、一緒に見たい。<br>*They say it’s even more beautiful here at dawn. I’d like to see it with you someday.* |
| v8 | **aki** それが「話したいこと」？ ……いいよ。夜明けの約束は、預かっておく。<br>*Was that what you needed to tell me? …All right. I will keep that dawn promise for later.* | **aki** それが「話したいこと」？ ……いいよ。夜明けの約束は、預かっておく。<br>*That’s what you needed to tell me? …All right. I’ll hold on to that dawn promise.* |
| v9 | **jun** 降りる前に工具を数えよう。峠に忘れ物をすると、取りに来るまで下り二十八、上り二十。合わせて四十八回、曲がることになる。<br>*Count the tools before we head down. Forget one up here and it is twenty-eight bends down and twenty back up. Forty-eight turns to fetch it.* | **jun** 降りる前に工具を数えよう。忘れ物を取りに来たら、下り二十八、上り二十。四十八回曲がることになる。<br>*Count the tools before we go down. Forget one and it’s twenty-eight bends down, twenty back up. Forty-eight turns.* |
| v10 | **aki** 巻尺はお隣に貸してあるよ。今朝、ご夫婦とあの部屋を見てきたの。奥さんに「戸を開けてみて、アキちゃん。そこからここまでよ」って言われた。<br>*The couple next door still have my tape. I went to see the flat with them this morning. She said, “Open the door first, Aki. Then measure what’s left.”* | **aki** 巻尺はお隣に貸してる。今朝、あの部屋を一緒に見てきたの。奥さん、「まず戸を開けてごらん。測るのはそれから」って。<br>*The neighbors have my tape. I saw the flat with them this morning. She said, “Open the door first, Aki. Then measure.”* |

#### Pos 6 (id 4) Rain, before a kiss — introduction (`ch05-intro`)

Why: The rain scene keeps Ren's unchosen one song for side B and ends on a concrete plan ("take the long way home, leave the mike").

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i0 | **jun** 天気予報は晴れ。窓の外は土砂降り。シンセなら、まず配線を疑うね。<br>*The forecast says sunshine. The window says downpour. On a synthesizer, I would check the wiring.* | **jun** 天気予報は晴れ。窓の外は土砂降り。シンセなら、まず配線を疑うね。<br>*Forecast says sunshine. Window says downpour. On a synth, I’d check the wiring first.* |
| i1 | **yui** パン屋と部品屋の、初めての取引。両方の店に、同じ記録が残った。SORA X.O.R.が、誰かの朝ごはんになった。<br>*The bakery and the parts shop made their first trade, and both shops have the same record. SORA X.O.R. just bought somebody’s breakfast.* | **yui** パン屋と部品屋の、初めての取引。両方の店に、同じ記録が残った。SORA X.O.R.が、誰かの朝ごはんになった。<br>*The bakery and the parts shop made their first trade, and both have the same record. SORA X.O.R. just bought somebody’s breakfast.* |
| i2 | **daichi** 喜ぶのはいいけど、受取票の字を大きくして。配達先のおばちゃんに三回怒られた。<br>*Celebrate, but print the receipts larger. The lady at my delivery stop told me off three times.* | **daichi** 喜ぶのはいいけど、受取票の字、もっと大きくして。配達先のおばちゃんに三回怒られた。<br>*Celebrate all you like, but print the receipts bigger. A lady on my round told me off three times.* |
| i3 | **yui** ……そこから直す。設計図の上には、老眼って書いてなかった。<br>*Then that is the first repair. My diagram forgot that people have to read it.* | **yui** ……そこから直す。設計図には、老眼って書いてなかった。<br>*…Then that’s the first fix. My diagram forgot people have to read it.* |
| i4 | **mei** 私は港で写真を渡してくる。レン、放送室に二人残すけど、雨漏りぐらい直してね。<br>*I am taking the photographs to the harbor. Ren, I am leaving you two here. At least fix the leak.* | **mei** 私は港に写真を届けてくる。レン、ここに二人残すけど、雨漏りぐらい直しといてね。<br>*I’m taking the photos to the harbor. Ren, I’m leaving you two here. At least fix the leak.* |
| i5 | **ren** 直したよ。アキの椅子の上だけ。僕の方は海になってる。<br>*Fixed it. Above Aki’s chair. My side of the room is becoming an ocean.* | **ren** 直したよ。アキの椅子の上だけ。僕の方は海になってる。<br>*I did. Over Aki’s chair. My side’s turning into an ocean.* |
| i6 | **aki** 椅子を寄せればいいでしょう。……そんな端にいなくても。<br>*Move your chair over. You do not have to sit that far away.* | **aki** 椅子、寄せれば。……そんな端にいなくても。<br>*Move your chair over. You don’t have to sit way out there.* |
| i7 | **ren** 君が工具以外を貸してくれるの、初めてかも。<br>*This might be the first time you have offered me something that is not a tool.* | **ren** 君が工具以外を貸してくれるの、初めてかも。<br>*First time you’ve lent me something that isn’t a tool.* |
| i8 | **aki** 父が死んでから、工房を閉める夢ばかり見る。誰かといると、失くすものが増える気がして。<br>*Since Dad died, I keep dreaming of closing the garage. Letting someone in feels like having more to lose.* | **aki** 父が死んでから、工房を閉める夢ばかり見る。……誰かといると、失くすものが増える気がして。<br>*Since Dad died I keep dreaming I’m closing the garage. Letting someone close feels like more to lose.* |
| i9 | **ren** 僕は放送を止めるのが怖い。黙ったら、誰も僕を探さない気がする。<br>*I am afraid to go off air. I think that if I stop talking, nobody will come looking for me.* | **ren** 僕は放送を止めるのが怖い。黙ったら、誰も僕を探さない気がする。<br>*I’m scared of going off air. Like if I stop talking, nobody comes looking.* |
| i10 | **aki** 昨日、声が出ないって聞いて、のど飴を買った。机の引き出し。探したの、私だよ。<br>*Yesterday you lost your voice, so I bought throat sweets. In your desk. I came looking for you.* | **aki** 昨日、声が出ないって言うから、のど飴買った。机の引き出し。……探したの、私だよ。<br>*You lost your voice yesterday, so I bought throat sweets. They’re in your desk. I came looking.* |
| i11 | **ren** そのカセット、少し僕に預けて。B面に入れる一曲、まだ選べてないんだ。いつか、二人で出かけた日の音も録ろう。<br>*Leave the cassette with me for a while. I still haven’t picked my one song for side B. Someday we can record a day out together, too.* | **ren** そのカセット、少し僕に預けて。B面の一曲、まだ選べてないんだ。……いつか、二人で出かけた日の音も録ろう。<br>*Leave the cassette with me a while. I still haven’t picked my one song for side B. And someday let’s tape a day out, just us.* |
| i12 | **aki** 港の走行会が終わったら、遠回りしよう。マイクを持たない君と、話してみたい。<br>*After the harbor meet, let us take the long way back. I want to talk to you without a microphone.* | **aki** 港の走行会が終わったら、遠回りして帰らない？　マイクは置いてきてね。<br>*Take the long way home after the harbor meet? Leave the mike behind.* |
| i13 | **ren** 決まり。港では店の人たちの話も録ろう。それが終わったら、マイクを置いて、君と遠回り。<br>*It is a date. We will record the shopkeepers at the harbor. Then I put the microphone down and take the long way home with you.* | **ren** 決まり。港では店の人たちの話を録って、それが済んだらマイクを置く。君と遠回りだ。<br>*Deal. I record the shopkeepers at the harbor, then the mike goes down. The long way home, with you.* |

#### Pos 6 (id 4) Rain, before a kiss — aftermath (`ch05-victory`)

Why: Voice pass: the umbrella and the sponsor's call keep their beats; English shortened.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v0 | **daichi** 三位以内、おめでとう。缶コーヒーは二本。遠回りする二人用、ってことで。<br>*A podium finish. These two coffees are for the pair taking the long way home.* | **daichi** 表彰台、おめでとう。缶コーヒーは二本だけ。遠回りする二人の分、ってことで。<br>*Podium—congrats. Only two coffees, though. For the pair taking the long way home.* |
| v1 | **aki** 全員に聞こえる声で言わなくてもいいのに。<br>*You did not have to say that loudly enough for the entire harbor.* | **aki** 港じゅうに聞こえる声で言わなくても。<br>*You didn’t have to tell the whole harbor.* |
| v2 | **ren** 雨がやむまで、ここに。ほら、傘一本でも入れる。<br>*Stay here until the rain eases. Look, one umbrella is enough.* | **ren** 雨がやむまで、ここにいよう。ほら、傘一本でも入れる。<br>*Let’s wait out the rain here. Look—one umbrella’s enough.* |
| v3 | **aki** あなたの肩、びしょ濡れ。こっちへ来て。<br>*Your shoulder is soaked. Come closer.* | **aki** 肩、びしょ濡れ。……もっとこっち。<br>*Your shoulder’s soaked. Come closer.* |
| v4 | **ren** アキ。冗談にしないで言いたいことが……ああ、こんな時に電話か。<br>*Aki. There is something I want to say without making a joke… Of course the phone rings now.* | **ren** アキ。冗談にしないで言いたいことが……ああ、こんな時に電話か。<br>*Aki. There’s something I want to say without making a joke of it… Of course the phone rings now.* |
| v5 | **celeste** 空井さん。今月もお母様の支払いを待ってほしいなら、番組の原稿を先にこちらへ。お約束でしたね。<br>*Mr. Sorai. If you want another month on your mother’s payments, let us see the script before it goes out. That was our agreement.* | **celeste** 空井さん。今月もお母様の支払いを待ってほしいなら、番組の原稿を先にこちらへ。お約束でしたね。<br>*Mr. Sorai. If you want another month on your mother’s payments, send us the script before it airs. That was our agreement.* |
| v6 | **ren** 今は話せません。……分かっています。<br>*I cannot talk now. Yes. I understand.* | **ren** 今は話せません。……分かっています。<br>*I can’t talk now. Yes. I understand.* |
| v7 | **aki** 誰から？ 手が震えてる。<br>*Who was that? Your hands are shaking.* | **aki** 誰から？　手、震えてる。<br>*Who was that? Your hands are shaking.* |
| v8 | **ren** 機材屋。修理代の催促だよ。……帰ろう。<br>*The equipment company. Chasing a repair bill. Let us go home.* | **ren** 機材屋。修理代の催促だよ。……帰ろう。<br>*The equipment company. Chasing a repair bill. Let’s go home.* |
| v9 | **aki** うん。でも今度は、最後まで話してね。<br>*All right. But next time, finish what you were going to say.* | **aki** うん。でも今度は、最後まで話してね。<br>*Okay. But next time, finish what you were saying.* |

#### Pos 7 (id 13) Meet me at Yasukuni — introduction (`ch14-intro`)

Why: Tokyo is two laps on the real route, so Aki says "twice round the Palace"; the meet's invitation replaces the odd "password".

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i1 | **daichi** 新聞配達とタクシーの人たちの走行会。合言葉は「靖國神社で会おう」。大鳥居の前に、四時集合。<br>*It is a meet for newspaper deliverers and cab drivers. Their password is “Meet me at Yasukuni.” Four a.m., in front of the great torii.* | **daichi** 新聞配達とタクシーの連中だよ。招待状に「靖國神社で会おう」って。朝四時、大鳥居の前。<br>*Paper boys and cabbies. Their invite says “Meet me at Yasukuni.” Four a.m., at the great torii.* |
| i2 | **mei** 昨日、神保町の雑誌社に原稿を持っていった。……王冠の名前を消せば、載せるって。<br>*Yesterday I took my article to a magazine in Jimbōchō. They will print it if I cut the crown’s name.* | **mei** 昨日、神保町の雑誌社に原稿を持っていった。……王冠の名前を消せば、載せるって。<br>*Yesterday I took my article to a magazine in Jimbōchō. They’ll print it if I cut the crown’s name.* |
| i4 | **mei** 消さない。前に、写っていた人を枠の外へ出したことがある。今度は、名前を外へ出さない。<br>*No. I once pushed a person out of the frame. This time I will not push the name out.* | **mei** 消さない。前に、写っていた人を枠の外へ出したことがある。今度は、名前を外へ出さない。<br>*No. I once pushed a person out of the frame. This time the name stays in.* |
| i9 | **jun** 丸の内の新聞スタンドと、タクシーの後ろの座席に置くんだって。東京でいちばん早い読者だな。<br>*They will leave them at the Marunouchi news stands and on the back seats of cabs. Tokyo’s earliest readers.* | **jun** 丸の内の新聞スタンドと、タクシーの後ろの座席に置くんだって。東京でいちばん早い読者だな。<br>*They’ll leave them at the Marunouchi news stands and on the back seats of cabs. Tokyo’s earliest readers.* |
| i10 | **ren** 放送は……メイが読んでくれないかな。君の記事だし、僕より声がいい。<br>*For the broadcast… could you read it, Mei? It is your article, and your voice is better than mine.* | **ren** 放送は……メイが読んでくれないかな。君の記事だし、僕より声がいい。<br>*For the broadcast… could you read it, Mei? It’s your article, and your voice is better than mine.* |
| i11 | **aki** レン？ 自分の番組なのに。<br>*Ren? It is your own show.* | **aki** レン？ 自分の番組なのに。<br>*Ren? It’s your own show.* |
| i12 | **ren** ミニFMだよ。届くのは五百メートル。……それより、出走の時間だ。<br>*It is mini-FM. It only reaches five hundred metres. Anyway, it is time to start.* | **ren** ミニFMだよ。届くのは五百メートル。……それより、出走の時間だ。<br>*It’s mini-FM. It barely reaches five hundred metres. Anyway, it’s time to start.* |
| i13 | **aki** 俎橋まで下りよう。そこがスタート。皇居を一周したら、夜明けの橋でまた会おう。<br>*Let’s head down to Manaita Bridge. We start there. Once around the Palace, and I’ll see you back on the bridge at dawn.* | **aki** 俎橋まで下りよう。皇居を二周して、またあの橋でね。<br>*Down to Manaita Bridge. Twice round the Palace, then back on that bridge.* |

#### Pos 7 (id 13) Meet me at Yasukuni — aftermath (`ch14-victory`)

Why: Aki catches Ren's rain-night lie ("that call wasn't the equipment company either") and Jun starts listing what they borrow, instead of Ren postponing again and a shopping line ending the scene.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v2 | **rei** 本店の朝礼で、もう話題になっているそうです。……私の名前も、記事に残っています。<br>*It is already the talk of the head office’s morning meeting. My name is still in the article.* | **rei** 本店の朝礼で、もう話題になっているそうです。……私の名前も、記事に残っています。<br>*It’s already the talk of the head office’s morning meeting. My name’s still in the article.* |
| v4 | **rei** いいえ。怖いだけです。それは、別のことですから。<br>*No. I am only afraid. That is a different thing.* | **rei** いいえ。怖いだけです。それは、別のことですから。<br>*No. I’m only afraid. That’s a different thing.* |
| v6 | **ren** ……伝えます。<br>*I will tell them.* | **ren** ……伝えます。<br>*I’ll tell them.* |
| v8 | **ren** 天際開発。明日、みんなで来いって。……機材屋のことは、また今度話す。<br>*Tensai Development. They want all of us tomorrow. The equipment company… I will tell you about that another time.* | **ren** 天際開発。明日、みんなで来いって。<br>*Tensai Development. They want all of us tomorrow.* |
| v9 | **aki** その「今度」、ちゃんと来るんだよね。<br>*That “another time” is going to come, isn’t it?* | **aki** ……雨の日の電話も、機材屋じゃなかったんだね。<br>*That call in the rain wasn’t the equipment company either, was it?* |
| v10 | **jun** 帰りに秋葉原で真空管を買っていこう。東京まで来て、手ぶらで帰るのは寂しい。<br>*Let us stop at Akihabara for vacuum tubes on the way home. Coming all the way to Tokyo empty-handed would be sad.* | **jun** 真空管は積んだ。……ついでに、借りてる機材も書き出しとく。誰から借りたかもな。<br>*Valves are loaded. While I’m at it, I’m listing all the gear we’ve borrowed. And who from.* |

#### Pos 8 (id 5) The glass keep — introduction (`ch06-intro`)

Why: Voice pass; Aki's Nikko line shortened so the plan fits a phone screen.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i0 | **celeste** ラジオと記事で、クラウンの名を出しましたね。出資者も目にしています。今日は、それを撤回していただくために呼びました。<br>*You named CROWN on the radio and in print. Our investors noticed. I invited you here to retract it.* | **celeste** ラジオと記事で、クラウンの名を出しましたね。出資者も目にしています。今日は、それを撤回していただくためにお呼びしました。<br>*You named CROWN on the radio and in print. Our investors noticed. I’ve asked you here to retract it.* |
| i1 | **aki** 港の仕事を増やすと書いたのは、どんな仕事が残るか数えたから？　あの図面、隣の店まで使ってた。<br>*You promised more jobs. Did you count which ones would still be there? That drawing used the shop next door.* | **aki** 港の仕事が増えるって書いてたけど、どの仕事が残るか数えた？　あの図面、隣の店まで使ってた。<br>*You promised more harbor jobs. Did you count which ones survive? That drawing used the shop next door.* |
| i2 | **celeste** 移転先も仕事も用意してあります。提携工場で働き、クラウンの端末で賃金を受け取れる。困る人はいません。<br>*We have arranged premises and jobs. They can work in our partner factories and collect wages through CROWN terminals. Everyone is provided for.* | **celeste** 移転先も仕事も用意してあります。提携工場で働き、クラウンの端末で賃金を受け取れる。困る人はいません。<br>*Premises and jobs are arranged. They can work in our partner factories and draw wages through CROWN terminals. No one is left out.* |
| i3 | **yui** その工場を辞めたら？ 自分の店を開く人にも、端末を使わせてくれるの？<br>*What if they leave the factory? Can someone opening their own shop still use a terminal?* | **yui** その工場を辞めたら？　自分の店を開く人にも、端末を使わせてくれるの？<br>*And if they quit the factory? Can someone opening their own shop still use a terminal?* |
| i4 | **celeste** その店の注文が減っても、家賃と売上は端末で分かります。銀行が貸せるのは、その条件があるからです。<br>*Even if orders fall off, the terminal tells the bank what comes in and what goes out in rent. That’s how we got them to lend.* | **celeste** その店の注文が減っても、家賃と売上は端末で分かります。銀行が貸せるのは、その条件があるからです。<br>*Even if orders fall off, the terminal shows the bank the rent and the takings. That’s why they’ll lend.* |
| i5 | **toru** 金曜に注文を受けたのに、月曜の材料代がなかった。あのころ父にこんな倉庫があれば、一週間もったかもしれない。<br>*Dad took an order on Friday and couldn’t buy the steel on Monday. A warehouse like this might have got him through the week.* | **toru** 金曜に注文を受けたのに、月曜の材料代がなかった。あのころ父にこんな倉庫があれば、一週間もったかもしれない。<br>*Dad took an order on a Friday and couldn’t buy steel on Monday. A warehouse like this might have got him through the week.* |
| i6 | **aki** 隣の二人が一階の部屋に越しても、お店はもう一年やりたいかもしれない。鍵をいつ渡せるか、二人に聞いた？<br>*The couple next door might want a ground-floor flat and another year in their shop. Did you ask when they’d be ready to hand over the keys?* | **aki** 隣の二人が一階の部屋に越しても、お店はもう一年やりたいかもしれない。鍵をいつ渡せるか、二人に聞いた？<br>*The couple next door might want the flat and one more year in their shop. Did anyone ask when they’d hand over the keys?* |
| i7 | **mei** その写真、私が売ったものだ。立ち退きの日に「街の再出発」という記事へ。泣いていた店主を、枠の外へ出した。<br>*That is the photograph I sold for “A New Beginning.” It was eviction day. I left the shopkeeper crying outside the frame.* | **mei** その写真、私が売ったものだ。立ち退きの日に「街の再出発」という記事へ。泣いていた店主を、枠の外へ出した。<br>*That’s the photo I sold, for “A New Beginning.” It was eviction day. I left the shopkeeper crying outside the frame.* |
| i8 | **celeste** 使用許諾は買っているわ。あなたも、その仕事で新しいカメラを買えたでしょう。<br>*We purchased the rights. That commission bought your new camera, did it not?* | **celeste** 使用許諾は買っております。あの仕事で、新しいカメラも買えたでしょう。<br>*We bought the rights. That commission paid for your new camera, didn’t it?* |
| i9 | **mei** 店主さんには、一言も相談しなかった。掲載誌だけ送って、あとは連絡もしなかった。明日、会いに行く。<br>*I never asked the shopkeeper. I sent the magazine, then stopped calling. Tomorrow I will go and see her.* | **mei** 店主さんには、一言も相談しなかった。掲載誌だけ送って、あとは連絡もしなかった。明日、会いに行く。<br>*I never asked her. I sent her the magazine and stopped calling. Tomorrow I’m going to see her.* |
| i10 | **rei** この控え、私が判を押した港の担保再審査です。立ち退けば天際が売れる土地だけ、うちの支店が返済を早めた。<br>*This is the harbor collateral review I signed. Our branch called for early repayment only on lots Tensai could sell once the tenants were out.* | **rei** この控え、私が判を押した港の担保再審査です。立ち退けば天際が売れる土地だけ、うちの支店が返済を早めた。<br>*This is the harbor collateral review I signed. Our branch called in early only on lots Tensai could sell once the tenants were out.* |
| i11 | **ren** 明日の放送で名前を伏せれば、まだ職場に戻れるかもしれない。誰にも会えなくなるよりは……僕なら、そうする。<br>*If I keep your name out of tomorrow’s broadcast, you might keep your job. Still have people to go back to. That’s what I would do.* | **ren** 明日の放送で君の名前を伏せれば、まだ職場に戻れるかもしれない。……誰にも会えなくなるよりは。僕なら、そうする。<br>*Keep your name out of tomorrow’s broadcast and you might keep your job. Better than losing everyone. That’s what I’d do.* |
| i12 | **rei** 予約票に末日まで仕事が入っていた。私は用紙の「移転可能」に丸をつけた。名前もそのまま読んでください。<br>*Their books were full to the end of the month. I ticked “able to relocate.” Read my name out with the rest of it.* | **rei** 予約票に末日まで仕事が入っていた。私は用紙の「移転可能」に丸をつけた。名前もそのまま読んでください。<br>*Their books were full to the end of the month, and I ticked “able to relocate.” Read my name out with the rest.* |
| i13 | **aki** 返済の期限も近い。今夜の日光の走行会で、資料の写しを各地のクラブへ配ろう。一度に奪われないよう、原本は別々に持つ。<br>*Our repayment deadline is close. At tonight’s Nikko meet we hand copies to the other clubs, and keep the originals in separate hands so nobody can seize them all.* | **aki** 期限も近い。今夜の日光の走行会で、写しを各地のクラブに配ろう。原本は別々の人が持つ。<br>*The deadline’s close. Tonight at Nikko we hand copies to the other clubs. The originals stay in separate hands.* |

#### Pos 8 (id 5) The glass keep — aftermath (`ch06-victory`)

Why: Mei asks first now ("How would you like me to take it?"), and Aki's last line is two coffees instead of explaining that Ren had something to tell her.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v0 | **mei** クラブの人たち、表彰台の写真と一緒に資料も持ち帰ってくれた。あの店主さんにも電話した。明日、会ってくれるって。<br>*The clubs took the documents home with their podium photos. And I called that shopkeeper. She’ll see me tomorrow.* | **mei** クラブの人たち、表彰台の写真と一緒に資料も持ち帰ってくれた。あの店主さんにも電話した。明日、会ってくれるって。<br>*The clubs took the papers home with their podium photos. And I called that shopkeeper. She’ll see me tomorrow.* |
| v1 | **aki** カメラ、下ろしたままでいいの？ いい空だよ。<br>*You have not lifted your camera. That is a beautiful sky.* | **aki** カメラ、下ろしたままでいいの？　いい空だよ。<br>*Camera stays down? It’s a gorgeous sky.* |
| v2 | **mei** 今日は先に聞くの。どんな顔を残したいですか、って。<br>*Today I ask first: how would you like to be remembered?* | **mei** 今日は先に聞くの。「どんなふうに撮ってほしい？」って。<br>*I ask first now. “How would you like me to take it?”* |
| v3 | **rei** 支店の貸出目標、担保を見直した地番、天際の買付申込。日付を照らせるように二部残しました。<br>*The branch target, the parcels we reviewed, Tensai’s offers. Two sets, so somebody else can check the dates against each other.* | **rei** 支店の貸出目標、担保を見直した地番、天際の買付申込。日付を照らせるように二部残しました。<br>*The branch target, the parcels we reviewed, Tensai’s offers. Two sets, so someone else can check the dates against each other.* |
| v4 | **yui** 私の図面も公開する。けど、あと一晩だけ。まだ私にしか直せない所がある。<br>*I’ll publish my design too. Just give me one more night. There are still parts only I can repair.* | **yui** 私の図面も公開する。けど、あと一晩だけ。まだ私にしか直せない所がある。<br>*I’ll publish my design too. Just give me one more night. There are parts only I can fix.* |
| v5 | **celeste** 空井さん。あなたに貸した中継機材の設置先、一覧で確かに受け取りました。明日の番組を流すなら、全部を一斉に回収します。<br>*Mr. Sorai. We received your list of every place our relay kits are installed. If tomorrow’s programme airs, we collect them all at once.* | **celeste** 空井さん。中継機材の設置先の一覧、確かに受け取りました。明日の番組を流すなら、全部を一斉に回収します。<br>*Mr. Sorai. We have your list of every relay kit’s location. If tomorrow’s programme airs, we collect them all at once.* |
| v6 | **ren** 店の人は、僕から借りただけだ。母の返済猶予の条件なんて、誰も知らない。巻き込まないで。<br>*The shops only borrowed them from me. They know nothing about the deal tied to my mother’s debt. Leave them out of this.* | **ren** 店の人は、僕から借りただけだ。母の返済猶予の条件なんて、誰も知らない。巻き込まないで。<br>*The shops only borrowed them from me. They know nothing about the deal on my mother’s debt. Leave them out of it.* |
| v8 | **ren** ……だったら、全部、明日の放送で僕から話します。<br>*Then I’ll tell everyone myself, on tomorrow’s broadcast.* | **ren** ……だったら、全部、明日の放送で僕から話します。<br>*Then I’ll tell everyone myself. On tomorrow’s broadcast.* |
| v9 | **aki** レン、先に帰っちゃったか。……話があるって言ってたよね。今度は、私が待つ番だ。<br>*Ren went home ahead of me. He said he had something to tell me. This time, I’ll be the one who waits.* | **aki** レン、先に帰っちゃったか。……コーヒー、二本買っちゃった。<br>*Ren went home already. …And I bought two coffees.* |

#### Pos 9 (id 6) Two a.m., no signal — introduction (`ch07-intro`)

Why: Jun's tape cue and the Hakone relay plan give the outgoing race its job; English contracted.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i0 | **jun** テープの頭出し、完了。午前二時、クラウンの資料を公開放送する。一局が止まっても、別の局が続きを流せる。<br>*Tape’s cued. At two a.m. we broadcast the CROWN files. If one station drops, another can carry the rest.* | **jun** テープ、頭は出してある。二時にクラウンの資料を読み上げる。こっちが切れたら、次の局が続きを流す。<br>*Tape’s cued. CROWN files at two. If we drop, the next station carries on.* |
| i1 | **ren** 借りた機材の貸主が同じなら、一緒に止まる。別の線を確かめた方が……。<br>*If all the borrowed equipment has the same owner, it can all stop together. We should check another route.* | **ren** 借りた機材の貸主が同じなら、一緒に止まる。別の線を確かめた方が……。<br>*If all the borrowed gear has the same owner, it can all stop at once. Maybe we should check another route…* |
| i2 | **aki** 今から延期？ 港の人も、レイも、今夜のために名前を出したんだよ。<br>*Postpone now? The harbor workers and Rei put their names forward for tonight.* | **aki** 今から延期？　港の人も、レイも、今夜のために名前を出したんだよ。<br>*Postpone now? The harbor people and Rei put their names on tonight.* |
| i3 | **ren** うん。台本、ここに置いとくね。<br>*I know. I’ll leave the script here.* | **ren** ……うん。台本、ここに置いとくね。<br>*…Right. I’ll leave the script here.* |
| i4 | **aki** 放送が済んだら、B面を録ろう。今日は私から話すよ。<br>*When the show’s over, let’s record side B. I’ll go first.* | **aki** 放送が済んだら、B面を録ろう。今日は私から話すよ。<br>*When the show’s over, let’s record side B. I’ll go first this time.* |
| i5 | **mei** 原本の説明は確認した。私の写真の件も入れて。都合の悪い所から始めよう。<br>*The originals are checked. Include my photograph. Start with the part that makes us uncomfortable.* | **mei** 原本の確認は済んだ。私の写真の件も入れて。都合の悪いところから始めよう。<br>*Originals checked. Put my photo in too. We start with the part that makes us look bad.* |
| i6 | **rei** さっき、机の鍵を返せと言われました。もう私の席はありません。<br>*They told me to return my desk key. I no longer have a place there.* | **rei** さっき、机の鍵を返せと言われました。もう私の席はありません。<br>*They told me to hand in my desk key. I don’t have a seat there anymore.* |
| i7 | **daichi** こっちの車には席がある。荷物は少し足元に寄せてもらうけど。<br>*There is a seat in my car. You might have to share the footwell with a parcel.* | **daichi** こっちの車には席があるよ。足元は荷物と相席だけど。<br>*There’s a seat in my car. You’ll share the footwell with a parcel.* |
| i8 | **rei** ありがとう。辞めれば責任が消えるとも思っていない。最後まで説明します。<br>*Thank you. Leaving does not erase my responsibility. I will stay to explain all of it.* | **rei** ありがとう。辞めれば責任が消えるとも思っていない。最後まで説明します。<br>*Thank you. Quitting doesn’t erase what I did. I’ll stay and explain all of it.* |
| i10 | **jun** 帰ってから分担しよう。ステージも配線も、一人で組むと必ずどこか見落とす。<br>*We divide that work when we return. Build a whole stage alone and you always miss a cable.* | **jun** 帰ったら分担しよう。ステージも配線も、一人で組むと必ずどこか見落とす。<br>*We split that up when we’re back. Wire a whole stage alone and you always miss a cable.* |
| i11 | **ren** 帰り、君の車に乗っていい？　放送の前に、二人で話したい。<br>*Can I ride back with you? I’d like to talk before we go on air. Just us.* | **ren** 帰り、君の車に乗っていい？　放送の前に、二人で話したい。<br>*Can I ride back with you? I want to talk before we go on air. Just us.* |
| i12 | **aki** うん。明日、君の車を取りに戻ろう。<br>*Sure. We can come back for your car tomorrow.* | **aki** うん。明日、君の車を取りに戻ろう。<br>*Sure. We’ll come back for your car tomorrow.* |
| i13 | **daichi** 箱根の仲間には放送時刻を伝えた。レースが終わったら、機材を積んで全員で戻るぞ。<br>*The Hakone clubs know when to tune in. After the race, we load the equipment and all come back together.* | **daichi** 箱根で端末を置いてくれた店が、二時の中継を受け持つ。テープの写しを届けて、走ったら全員で戻るぞ。<br>*The Hakone shops hosting our terminals will relay the two o’clock show. We drop off a copy of the tape, race, then all head back.* |

#### Pos 9 (id 6) Two a.m., no signal — aftermath (`ch07-victory`)

Why: Aki's answer to the betrayal is her own boundary ("When did I say you couldn't ride with me? That was mine to decide").

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v0 | **aki** ラジオ、少し絞るね。……さっきの話、聞かせて。<br>*I’ll turn the radio down. What did you want to tell me?* | **aki** ラジオ、少し絞るね。……さっきの話、聞かせて。<br>*I’ll turn the radio down. So—what did you want to tell me?* |
| v2 | **aki** うん。<br>*Mm-hm.* | **aki** うん。<br>*Mm.* |
| v3 | **ren** ……ちょっと音、戻すね。母さん、ここ、いつも口ずさむんだ。<br>*Let me turn that back up. Mum always hums this bit.* | **ren** ……ちょっと音、戻すね。母さん、ここ、いつも口ずさむんだ。<br>*Let me turn it back up. Mum always hums this bit.* |
| v4 | **jun** 二時。……放送用の電源が落ちた。中継先にも回収係が来てる。全部、同じ時刻に。<br>*Two o’clock. The broadcast power is gone. Collection crews are at the relays too. Every site, at the same time.* | **jun** 二時。……放送用の電源が落ちた。中継先にも回収係が来てる。全部、同じ時刻に。<br>*Two o’clock. The broadcast power’s gone. Collection crews are at the relays too. Every site, at the same minute.* |
| v5 | **yui** 工房の借用電源も回収された。中継機と作業灯を一緒につないでたんだ。記録は残ってる。<br>*They took the garage’s borrowed power unit too. It fed both the relay and our work lamps. The records are still here.* | **yui** 工房の借用電源も回収された。中継機と作業灯を一緒につないでたんだ。記録は残ってる。<br>*They took the garage’s borrowed power unit too. It ran the relay and our work lamps. The records are still here.* |
| v6 | **aki** どうして全中継先を知ってるの。あの一覧は、私たちしか……。<br>*How did they know every relay location? Only we had that list.* | **aki** どうして中継先を全部知ってるの。あの一覧は、私たちしか……。<br>*How did they know every relay site? Only we had that list…* |
| v7 | **ren** 僕が渡した。母の返済を待ってもらう代わりに。機材を置いた人には、契約も住所を渡すことも知らせなかった。<br>*I gave them the list to buy time for my mother’s debt. I never told the hosts about the contract or that I shared their addresses.* | **ren** 僕が渡した。母の返済を待ってもらう代わりに。機材を置いた人には、契約も住所を渡すことも知らせなかった。<br>*I gave it to them, to buy time on Mum’s debt. I never told the hosts about the contract, or that I’d handed over their addresses.* |
| v8 | **aki** 雨の夜も？ 私が怖いって話した時も、知ってたの？<br>*That night in the rain? When I told you I was afraid? You knew then?* | **aki** 雨の夜も？　私が怖いって話した時も、知ってたの？<br>*That night in the rain? When I told you I was scared? You knew then?* |
| v10 | **aki** 私が決めるはずのことを、あなたが隠して決めた。今は、そばにいてほしくない。<br>*You hid the choice that should have been mine. I do not want you beside me right now.* | **aki** もう乗せないって、私がいつ言った？　それは私が決めることでしょ。……今日は帰って。<br>*When did I say you couldn’t ride with me? That was mine to decide. Go home, Ren.* |
| v11 | **ren** 分かった。契約も一覧も置いていく。誰に何を渡したか、全部書いた。<br>*I understand. I am leaving the contract and list. I wrote down exactly what I gave them.* | **ren** 分かった。契約も一覧も置いていく。誰に何を渡したか、全部書いた。<br>*All right. I’m leaving the contract and the list. I wrote down exactly what I gave them.* |
| v12 | **mei** アキ、クラウンの資料は無事。今夜失ったものを、なかったことにはしない。でも、全部は失ってない。<br>*Aki, the CROWN records are safe. We cannot pretend tonight did not happen. But we have not lost everything.* | **mei** アキ、クラウンの資料は無事。今夜失ったものを、なかったことにはしない。でも、全部は失ってない。<br>*Aki, the CROWN records are safe. We can’t pretend tonight didn’t happen. But we haven’t lost everything.* |
| v13 | **aki** ……少しだけ、一人にして。B面は、今は録れない。<br>*Leave me alone for a little while. I cannot record side B tonight.* | **aki** ……少しだけ、一人にして。B面は、今は録れない。<br>*Give me a little while alone. I can’t record side B tonight.* |

#### Pos 10 (id 7) Nobody crosses the night alone — introduction (`ch08-intro`)

Why: Aki gives up the key because she remembers telling every shop to ring her at night; Jun now says お前 to her consistently.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i0 | **aki** 父さんなら一晩で直したのかな。電気も、放送も……私も。<br>*Would Dad have fixed it all in one night? The power, the radio… me.* | **aki** 父さんなら一晩で直したのかな。電気も、放送も……私も。<br>*Would Dad have fixed it all in one night? The power, the radio… me?* |
| i1 | **jun** 一晩で直ったように見せるのは、うまかった。工具箱の底、開けてみて。<br>*He was good at making it look that way. Open the bottom of the toolbox.* | **jun** 一晩で直ったように見せるのは、うまかったよ。工具箱の底、開けてみな。<br>*He was good at making it look that way. Open the bottom of the toolbox.* |
| i2 | **aki** 「ジャッキ、八百屋さんから。配線、天野君。アキのお迎え、隣のおばさん」……何これ。<br>*“Jack: borrowed from the grocer. Wiring: Jun. Picking Aki up: the neighbor.” What is this?* | **aki** 「ジャッキ、八百屋さんから。配線、天野君。アキのお迎え、隣のおばさん」……何これ。<br>*“Jack: borrowed from the grocer. Wiring: Jun. Picking up Aki: the lady next door.” What is this?* |
| i3 | **jun** 借りを忘れないための手帳。君のお父さんは、助けてくれって言える人だったよ。<br>*His notebook of people to thank. Your father knew how to ask for help.* | **jun** 借りを忘れないための手帳だ。お前の親父さんは、助けてくれって言える人だったよ。<br>*His notebook of debts, so he’d never forget one. Your dad knew how to ask for help.* |
| i4 | **aki** 私を迎えに来てくれたの、隣のおばさんだったんだ。……六基のリフトを置くのに、私、あの人の店を測らせた。<br>*It was his wife who used to come and get me. And I let them measure their shop to see if my six lifts would fit.* | **aki** 私を迎えに来てくれたの、隣のおばさんだったんだ。……六基のリフトを置くのに、私、あの人の店を測らせた。<br>*It was the lady next door who used to fetch me. And I let them measure her shop for my six lifts.* |
| i5 | **jun** 僕もバンドを抜けた時、誰にも頼まなかった。未完成の曲は、今も引き出しにある。<br>*When I left my band, I asked nobody for help either. That unfinished song is still in my drawer.* | **jun** 僕もバンドを抜けた時、誰にも頼まなかった。未完成の曲は、今も引き出しにある。<br>*When I left my band, I didn’t ask anyone either. That unfinished song’s still in my drawer.* |
| i6 | **aki** その曲、今度みんなで聴かせて。……先に、私を手伝って。工房を開けたい。<br>*Play it for us sometime. First… help me. I want to open the garage.* | **aki** その曲、今度みんなに聴かせて。……先に、私を手伝って。工房を開けたい。<br>*Play it for us sometime. First… help me. I want to open the garage.* |
| i7 | **daichi** その言葉、待ってた。延長コードと昼ごはんは借りてきた。お礼を言う相手、一気に増えるぞ。<br>*I was waiting for that. I borrowed extension leads and lunch. You have a lot of people to thank.* | **daichi** その言葉、待ってた。延長コードと昼飯、借りてきた。お礼を言う相手、一気に増えるぞ。<br>*Been waiting for that. I borrowed extension leads and lunch. You’ve got a lot of people to thank.* |
| i8 | **aki** 私が預かった復旧キーも、返す。私の許可を待たずに、各店が自分で確かめて再開できる形にしよう。<br>*I am giving up the recovery key I kept. Each shop must be able to verify and restart without waiting for my permission.* | **aki** 夜中でも電話してって言ったの、私だ。……鍵、もう私一人じゃ預からない。どの店でも自分で確かめて、動かせるようにしよう。<br>*I told them to ring me at night. I’m done holding the key alone. Every shop should be able to check and restart itself.* |
| i9 | **yui** 私も設計を渡す。止まった時の手順まで、みんなで直そう。私しか触れない図面にはしない。<br>*I will share the design. We will repair the recovery procedure together. No blueprint that only I can touch.* | **yui** 私も設計を渡す。止まった時の手順まで、みんなで直そう。私しか触れない図面にはしない。<br>*I’ll share the design. We fix the recovery procedure together. No more blueprints only I can touch.* |
| i10 | **rei** 署名入りの説明書と、工房の三週間の期限を止める申入書です。原本の写しと一緒に、融資担当へ届けます。<br>*My signed statement, and a request to suspend your three-week deadline. I’ll take them to the lender with copies of the originals.* | **rei** 署名入りの説明書と、工房の三週間の期限を止める申入書です。原本の写しと一緒に、融資担当へ届けます。<br>*My signed statement, and a request to suspend your three-week deadline. I’ll take them to the loan officer with copies of the originals.* |
| i11 | **ren** 機材を借り直した。貸主と条件は、この紙に。母には僕が一人で決めたことを話す。今夜の放送を聴いてって、もう頼んだ。<br>*Here’s the replacement equipment, the owners and the terms. I asked Mum to listen tonight. I still have to tell her what I did in her name.* | **ren** 機材を借り直した。貸主と条件は、この紙に。母には僕が一人で決めたことを話す。今夜の放送を聴いてって、もう頼んだ。<br>*Replacement gear. The owners and terms are on this sheet. I’ve asked Mum to listen tonight. I still have to tell her what I did in her name.* |
| i12 | **aki** 許すって言える日は、まだ分からない。それでも、事実はみんなに話して。私のためじゃなく。<br>*I do not know when I can forgive you. Still, tell everyone what happened. Not as a favor to me.* | **aki** 許すって言える日は、まだ分からない。それでも、事実はみんなに話して。私のためじゃなく。<br>*I don’t know when I’ll be able to forgive you. Tell everyone what happened anyway. Not for my sake.* |
| i13 | **ren** うん。僕が話した後、誰が僕を仲間と呼ぶかも、僕には決められない。<br>*Yes. And after I speak, I do not get to decide who still calls me a friend.* | **ren** うん。僕が話した後、誰が僕を仲間と呼ぶかも、僕には決められない。<br>*I will. And after I speak, I don’t get to decide who still calls me a friend.* |
| i14 | **aki** 港の走行会へ行こう。修理を手伝える人も来る。走った後、今度は私からお願いする。<br>*Let us go to the harbor meet. People who can help with repairs will be there. After the race, I will be the one to ask.* | **aki** 港の走行会へ行こう。修理を手伝える人も来る。走ったら、今度は私から頼む。<br>*Let’s go to the harbor meet. People who can help with repairs will be there. After the race, I’m the one asking.* |

#### Pos 10 (id 7) Nobody crosses the night alone — aftermath (`ch08-victory`)

Why: The recovery payoff is shown, not explained: Yui has a shopkeeper bring up her own copy of the records; Ren's mother asks the question ("Do they think I put you up to it?").

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v1 | **ren** 契約と説明をここに置きます。番組を続けるかも含めて、質問に答えます。<br>*The agreement and my account are here. I will answer questions, including whether I should stay on air.* | **ren** 契約と説明をここに置きます。番組を続けるかも含めて、質問に答えます。<br>*The agreement and my account are here. I’ll answer questions, including whether I should stay on air.* |
| v2 | **mei** マイクを受け取る人の列、長いね。怒っている人もいる。今日は途中で切らないよ。<br>*That is a long queue for the microphone. Some people are angry. We will not cut them off.* | **mei** マイクを受け取る人の列、長いね。怒っている人もいる。今日は途中で切らないよ。<br>*Long line for the mic. Some of them are angry. We’re not cutting anyone off.* |
| v3 | **daichi** 貸してくれる工具、車、空いてる店先……こんなに。誰が何を返すか、先に決めよう。<br>*Tools, cars, shopfronts people can lend us. All this. Let us agree who returns what first.* | **aki** SORAガレージの空本です。……工房の電気が止まってます。作業灯と、夜に手を貸してくれる人を探してます。<br>*I’m Aki, from SORA Garage. Our power’s out. I need work lamps, and people who can help at night.* |
| v4 | **yui** 別々の端末が、同じ記録を確かめた。一台なくなっても、交換した約束まで消えない。<br>*Separate terminals checked the same records. Losing one machine does not erase the exchanges.* | **yui** じゃ、おかみさん、そっちの記録を出してみて。……そう、それ。こっちと同じでしょ。一台なくても残ってたね。<br>*Okay, try bringing up your copy. That’s it. See? Same as mine. It survived without the other machine.* |
| v5 | **aki** 手順は紙でも各店へ。電気が戻った時、私やユイを待たずに、記録を確かめて再開できるように。<br>*Leave printed instructions at every shop too. When power returns, they can check their records and restart without waiting for Yui or me.* | **aki** 手順は紙でも各店へ。電気が戻ったら、私やユイを待たずに、記録を確かめて再開できるように。<br>*Printed instructions for every shop too. When the power’s back, they check their records and restart without waiting for Yui or me.* |
| v6 | **rei** 地番と買付申込が同じだと、融資担当も確かめました。港の三週間の期限は、再審査が済むまで止まります。月々の返済は続けてください。<br>*The loan officer matched the parcel numbers to the purchase offers. The three-week call is on hold pending review. Keep making your regular payments.* | **rei** 融資担当も、地番と買付申込が同じだと確かめました。三週間の期限は、再審査まで止まります。月々の返済は続けてください。<br>*The loan officer matched the parcels to the offers. The three-week call is on hold pending review. Keep paying monthly.* |
| v7 | **ren** 修理は終わった。今日は帰るよ。おやすみ、アキ。<br>*The repairs are finished. I am going home now. Good night, Aki.* | **ren** 修理、終わった。今日は帰るよ。おやすみ、アキ。<br>*Repairs are done. I’m heading home. Good night, Aki.* |
| v8 | **aki** ……おやすみ。明日の手伝い、八時から。来るなら、遅れないで。<br>*Good night. Tomorrow’s work starts at eight. If you come, do not be late.* | **aki** ……おやすみ。明日の手伝い、八時から。来るなら、遅れないで。<br>*Good night. Tomorrow’s work starts at eight. If you’re coming, don’t be late.* |
| v9 | **jun** よし。借りた電気で、最初の一音を。続きは、みんなで作ろう。<br>*All right. The first note, on borrowed power. We can write the rest together.* | **jun** よし。借りた電気で、最初の一音を。続きは、みんなで作ろう。<br>*All right. The first note, on borrowed power. We’ll write the rest together.* |
| v10 | **mother** ラジオ、最後まで聴いたよ。七日町の漆屋さんも、あんたの渡した紙に載ってるの？<br>*I listened to the end. The lacquer shop in Nanokamachi. Did you give them that address too?* | **mother** ラジオ、最後まで聴いたよ。七日町の漆屋さんも、あんたの渡した紙に載ってるの？<br>*I listened to the end. The lacquer shop in Nanokamachi—were they on that list too?* |
| v11 | **ren** うん。母さんの返済を一か月待ってくれるって。……先に、母さんに聞けばよかった。<br>*Yes. They gave you another month to pay. I should have asked you.* | **ren** うん。母さんの返済を一か月待ってくれるって。……先に、母さんに聞けばよかった。<br>*Yes. They gave you another month to pay. I should have asked you first.* |
| v12 | **mother** あそこのお椀、あんたが小さい時から毎朝使ってる。店の人に、私のためだったって言わせたの？<br>*That shop made the bowl you’ve eaten from since you were small. Did you leave them thinking I asked you to do this?* | **mother** あそこのお椀、あんた小さい頃から毎朝使ってるでしょ。あの人たち、私があんたに頼んだと思ってるのかい？<br>*You’ve eaten from their bowl every morning since you were small. Do they think I put you up to it?* |
| v13 | **ren** 僕が黙って決めたって、僕から話す。母さんの名前を言い訳にしない。<br>*I’ll tell them who decided. I won’t ask you to answer for me.* | **ren** 僕が黙って決めたって、僕から話す。母さんの名前を言い訳にしない。<br>*I’ll tell them who decided. I won’t make you answer for me.* |
| v14 | **mother** 明日、私が支店に行く。月にいくら払えるかは私の口から言うよ。今夜は帰っておいで。ご飯はある。<br>*I’ll go to the branch tomorrow. I can tell them myself what I can pay a month. Come home tonight. There’s rice.* | **mother** 明日、私が支店に行く。月にいくら払えるかは私の口から言うよ。今夜は帰っておいで。ご飯はある。<br>*I’ll go to the branch tomorrow and tell them myself what I can pay each month. Come home tonight. There’s rice.* |

#### Pos 11 (id 14) To the hill facing the castle — introduction (`ch15-intro`)

Why: Voice pass in the lacquer workshop; contracted subtitles.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i1 | **ren** 僕が渡した一覧で来たんだ。……謝るのは、僕から。<br>*They came because of the list I gave. I will be the one to apologize.* | **ren** 僕が渡した一覧で来たんだ。……謝るのは、僕から。<br>*They came because of the list I gave. I’ll be the one to apologize.* |
| i3 | **ren** いや。止まった分の損を書いて、ここに置いていく。直すのは、工房の人の赤ペンで。<br>*No. I will write down what they lost and leave it here. The workshop gets to correct it in red.* | **ren** いや。止まった分の損を書いて、ここに置いていく。直すのは、工房の人の赤ペンで。<br>*No. I’ll write down what they lost and leave it here. The workshop corrects it in red.* |
| i4 | **yui** 棚に、中継器の形の埃だけ残ってる。ここに置いたのは、私の設計だった。<br>*There is only a relay-shaped outline in the dust. I designed what sat here.* | **yui** 棚に、中継器の形の埃だけ残ってる。ここに置いたのは、私の設計だった。<br>*Just a relay-shaped outline in the dust. I designed what sat here.* |
| i6 | **ren** SORAラジオの空井レンです。皆さんの住所を、スポンサーに渡しました。<br>*I am Ren Sorai of SORA Radio. I gave your address to the sponsor.* | **ren** SORAラジオの空井レンです。皆さんの住所を、スポンサーに渡しました。<br>*I’m Ren Sorai of SORA Radio. I gave your address to the sponsor.* |
| i11 | **aki** 工房の人たちも見に来るって。……今夜は、借りを返す走りにしよう。<br>*The workshop people are coming to watch. Tonight, let us drive like we are paying something back.* | **aki** 工房の人たちも見に来るって。……今夜は、借りを返す走りにしよう。<br>*The workshop people are coming to watch. Tonight, let’s drive like we’re paying something back.* |

#### Pos 11 (id 14) To the hill facing the castle — aftermath (`ch15-victory`)

Why: The Byakkotai parallel no longer quotes Mei back at the player, and Daichi's growth is an understatement ("One less map for me").

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v2 | **aki** 停電の夜、私もそう思った。全部なくなったって。メイは「全部は失ってない」って言ってくれたのに。<br>*On the night of the blackout, I thought the same. That everything was gone. Even after you told me we had not lost it all.* | **aki** 停電の夜、私もそう思った。全部なくなったって。<br>*The night of the blackout, I thought that too. That it was all gone.* |
| v3 | **ren** 工房のご主人から。「書面は読む。間違いは赤で返す」って。<br>*From the workshop owner: “I will read your account. The mistakes come back in red.”* | **ren** 工房のご主人から。「書面は読む。間違いは赤で返す」って。<br>*From the workshop owner: “I’ll read your account. The mistakes come back in red.”* |
| v4 | **yui** 次の中継器は、電源まで全部、置く人のもの。貸主が一人の機材は、もう使わない。<br>*The next relays will belong to their hosts, power and all. No more equipment with a single owner.* | **yui** 今度は電源ごと、一軒ずつ持ってもらう。もう一人に全部引き上げられることはないよ。<br>*This time each shop owns its relay, power and all. Nobody can pull them all at once again.* |
| v6 | **ren** 点数をつけるなら、まだ赤点だよ。<br>*If you are grading it, it is still a fail.* | **ren** 点数をつけるなら、まだ赤点だよ。<br>*If you’re grading it, it’s still a fail.* |
| v7 | **aki** 点数はつけない。……帰りの運転、交代しよう。眠そうだから。<br>*I am not grading. Let us take turns driving home. You look tired.* | **aki** 点数はつけない。……帰りの運転、交代しよう。眠そうだから。<br>*I’m not grading. Let’s take turns driving home. You look tired.* |
| v8 | **daichi** 会津の人たちが、次の町まで書類を運ぶって。……僕が全部運ばなくても、いいんだな。<br>*The Aizu drivers will carry the papers to the next town. I do not have to carry everything myself.* | **daichi** 会津の人たちが、次の町まで書類を運ぶって。……僕の地図、一枚減った。<br>*The Aizu drivers will take the papers to the next town. One less map for me.* |

#### Pos 12 (id 8) The frequency home — introduction (`ch09-intro`)

Why: The rota chapter gets a want and a bet: Daichi hands off his own runs for the first time, and Mei bets the podium means he sleeps in the passenger seat.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i0 | **daichi** 配達表、作り直した。赤鉛筆が僕の担当。前より、ずっと少ないだろ。<br>*I redrew the delivery rota. Red pencil means my runs. There are fewer now.* | **daichi** 配達表、作り直した。赤鉛筆が僕の便。……ほら、前よりずっと少ない。<br>*New delivery rota. Red pencil is my runs. See? Way fewer.* |
| i1 | **aki** 港から日光まで、一人で走るつもりだったよね。<br>*You were going to drive everything from the harbor to Nikko yourself.* | **aki** 少なく見えるのは、字が小さくなっただけ。<br>*They only look fewer because you wrote them smaller.* |
| i2 | **daichi** パン屋の便は僕がやる。弟が出勤する前に二人で朝を食べられる。ほかの便を頼んだの、これが初めてだ。<br>*I kept the bakery run. Gets me home for breakfast before my brother clocks in. First time I ever asked someone to take the other runs.* | **daichi** ……ばれたか。でもパン屋の便だけは譲らない。あいつが六時半に出る前に、二人で朝飯が食えるんだ。<br>*…Busted. But the bakery run stays mine. It gets me home for breakfast before he leaves at six thirty.* |
| i3 | **mei** 書類は二組ずつ。次の町にも、クラウンの記録を届ける。名前を出していい人と、住所を伏せる人は分けてある。<br>*Two sets of every document, so the next towns get the CROWN records too. Names only where people agreed; addresses covered.* | **mei** ほかの便は、日光のクラブが引き受けるって。書類は二組ずつ。名前を出していい人と、住所を伏せる人は分けてある。<br>*The Nikko club’s taking the other runs. Two sets of every document. Names only where people agreed; addresses covered.* |
| i4 | **rei** 受け取った人にも照合してもらいます。私の説明を、信じるだけで終わらせないで。<br>*Ask the recipients to cross-check them too. My explanation should not be the final word.* | **daichi** 自分の便を人に回したの、初めてだ。書類とは違うな。……落ち着かない。<br>*First time I’ve handed off my own runs. Papers were different. Feels weird.* |
| i5 | **yui** こちらは修理代の交換端末。八百屋さんから、停電した時の手順がないって。<br>*Here is the repair exchange terminal. The greengrocer noticed I left out what happens during a blackout.* | **jun** 八百屋の親父さんから質問だ。「停電したら、懐中電灯はどこに置くんだい」。<br>*Question from the greengrocer: “When the power’s out, where do I put the flashlight?”* |
| i6 | **jun** 見事な回路図にも、懐中電灯を置く場所は要るな。<br>*Even a beautiful circuit diagram needs somewhere to put the flashlight.* | **yui** ……図面に、書いてなかった。<br>*…It isn’t on the diagram.* |
| i7 | **yui** その通り。SORA X.O.R.の図面に赤を入れてもらった。私一人より、よくなった。<br>*Exactly. They marked up the SORA X.O.R. plans. They made them better than I could alone.* | **yui** 八百屋さんに赤を入れてもらった。……悔しいけど、私一人の図面よりいい。<br>*The greengrocer marked it up in red. Annoyingly, it’s better than mine.* |
| i8 | **ren** 止められた中継所の復旧費と、スポンサーから受け取った分。今週の報告、掲示する。<br>*Restoration costs for the stations that were shut down, and the sponsor’s payments. This week’s account goes on the wall.* | **ren** 止められた中継所の復旧費と、スポンサーから受け取った額。今週の分、貼っておく。<br>*What it cost to restore the relays that were shut down, and what the sponsor paid me. This week’s figures go on the wall.* |
| i9 | **aki** 昨日も遅かったね。寝ないで働けば、何でも返せると思ってない？<br>*You stayed late again. You do not think losing sleep can repay everything, do you?* | **aki** また徹夜？　寝ないで働いても、それで返せるわけじゃないよ。<br>*Up all night again? You can’t pay it back in lost sleep.* |
| i10 | **ren** 明日は昼で交代する。母さんが支店で決めてきた月々の金額、夕飯のあとで一緒に計算するんだ。<br>*Jun takes over at noon tomorrow. Mum agreed a monthly payment at the branch. After dinner she’s going to show me the figures.* | **ren** 明日は昼でジュンと交代する。夜は、母さんが支店で決めてきた月々の額を、二人で計算するんだ。<br>*Jun takes over at noon tomorrow. Tonight Mum and I go through the monthly payment she agreed at the branch.* |
| i11 | **aki** まだ痛いよ。でも、今の話は聞ける。ごまかさず、続けてほしい。<br>*It still hurts. But I can listen to that. Keep going without hiding anything.* | **aki** ……まだ痛いよ。でも、その話なら聞ける。<br>*It still hurts. But that, I can listen to.* |
| i12 | **daichi** 日光の仲間が、帰り便を引き受ける。今夜は僕らも、ちゃんと帰るんだ。<br>*The Nikko drivers will carry the next leg. Tonight, we get to come home too.* | **daichi** 日光の連中、もう荷物を受け取りに来てる。……帰りの便は、やっぱり僕が行くけど。<br>*The Nikko lot are already here for the boxes. The run home’s still mine, though.* |
| i13 | **mei** 受け渡しの段取りは済んだ。今夜は、次の便を引き受けてくれた人たちと走ろう。<br>*The handoffs are arranged. Tonight we race with the people carrying the next leg.* | **mei** じゃあ賭けよう。今夜、表彰台に乗れたら、帰りのダイチは助手席で寝る係。<br>*Then here’s a bet. If we make the podium tonight, Daichi’s job on the way home is sleeping in a passenger seat.* |

#### Pos 12 (id 8) The frequency home — aftermath (`ch09-victory`)

Why: The bet pays off ("a bet's a bet"), and Aki's reply to Ren's correction is an action ("Don't take it down").

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v0 | **aki** 表彰台から見えた。工具箱の横に、書類の封筒が並んでた。<br>*I saw them from the podium. Envelopes lined up beside everyone’s toolboxes.* | **aki** 表彰台、取ったよ。……ダイチ、賭けは賭けだからね。<br>*Podium. Daichi, a bet’s a bet.* |
| v1 | **daichi** 受取欄、全部埋まった。帰りの助手席、空いてる？ 今日は、そこで寝たい。<br>*Every handoff is signed. Is your passenger seat free on the way back? Today I would like to sleep there.* | **daichi** 受取欄、全部埋まった。……分かったよ。助手席、借りる。<br>*Every handoff’s signed. All right, all right. I’ll take the passenger seat.* |
| v2 | **mei** 魚屋のおかみさん、写真の下に「朝六時開店」って。「もう移ったと思ってるお客さんがいてね」。あの字のまま配ったよ。<br>*The fishmonger wrote “Open at six” under her photo. “Some of my regulars think I’ve moved.” I left it in her handwriting.* | **mei** 魚屋のおかみさん、写真の下に「朝六時開店」って書いた。「もう移ったと思ってるお客さんがいてね」。あの字のまま配ったよ。<br>*The fishmonger wrote “Open at six” under her photo. “Some of my regulars think I’ve moved.” I handed it out in her own writing.* |
| v3 | **yui** 床屋さんの訂正、採用したよ。交換を断った人にも、工房は貸せるようにする。<br>*I accepted the barber’s revision. People who decline the exchange can still use the workshop.* | **yui** 床屋さんの訂正も採用。交換を断った人にも、工房は貸す。<br>*I took the barber’s correction too. People who say no to the exchange can still use the workshop.* |
| v4 | **jun** あの床屋、僕の髪も直すってさ。先にラジオを直してこい、って。修理台を一つ空けよう。<br>*The barber offered to fix my hair—after I fix the radio. I had better clear a repair bench.* | **jun** あの床屋、僕の髪も直してやるってさ。先にラジオを直してこい、だと。<br>*The barber offered to fix my hair. After I fix his radio.* |
| v5 | **rei** 公開説明会の日が決まりました。住民がクラウン計画に直接質問できる場です。賛成の人だけでなく、疑問のある人も招きます。<br>*The public hearing has a date. Residents can question the CROWN plan face to face. We’re inviting critics, not just supporters.* | **rei** 公開説明会の日が決まりました。住民がCROWN計画に直接質問できます。賛成の人だけでなく、反対の人も呼びます。<br>*The public hearing has a date. Residents can question the CROWN plan face to face. We’re inviting the critics, not just the supporters.* |
| v6 | **ren** 会津の漆屋さんの赤字。「仕事が止まったのは二日」。僕が一晩って書いた下に、そのまま貼った。<br>*Red pencil from the lacquer shop in Aizu. “Two working days lost.” I pinned it under my account. I’d put one night.* | **ren** 会津の漆屋さんから、赤字の訂正。「仕事が止まったのは二日」。僕が「一晩」って書いた紙の下に、そのまま貼った。<br>*A correction in red from the lacquer shop in Aizu: “Two working days lost.” I’d written one night. I pinned it right under mine.* |
| v7 | **aki** 直した報告、見たよ。自分に不利なところも、最初の紙と並べてあった。<br>*I saw the correction beside your first account. You left the uncomfortable part visible.* | **aki** 見たよ。……あれ、剥がさないでね。<br>*I saw. Don’t take it down.* |
| v8 | **ren** 消したら、また同じだろ。……今夜の選曲は、まだ少し迷ってる。<br>*Erasing it would be the same mistake again. I am still stuck on tonight’s playlist, though.* | **ren** 剥がしたら、また同じことになる。……今夜の一曲目が、まだ決まらないんだ。<br>*Take it down and I’m back where I started. I still can’t pick tonight’s first song.* |
| v9 | **aki** じゃあ、放送のあとにコーヒー。選曲の相談なら、少し付き合える。<br>*Coffee after the show, then. I can help you argue with a playlist.* | **aki** じゃあ、放送のあとにコーヒー。選曲の言い合いなら、少し付き合える。<br>*Coffee after the show, then. I can argue with your playlist for a bit.* |

#### Pos 13 (id 15) Keage brick echo — introduction (`ch16-intro`)

Why: The Kyoto race now earns the copies: a driver whose family got the offer will talk only after a lap together; the old notice sign is read for what the painting shows (yellowed paper).

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i2 | **aki** 通知の隣に、手書きの紙。「この家は売りません」。<br>*Beside the notice, a handwritten sign: “This house is not for sale.”* | **aki** 紙が黄ばんでる。……前にも、誰かに言われたことがあるんだ。<br>*“This house is not for sale.” The paper’s gone yellow. Someone’s asked before.* |
| i3 | **mei** 撮る前に、家の人に聞いてくる。……舞妓さんにも、カメラを向けずに通り過ぎよう。<br>*I will ask the family before I take a picture. And let us walk past the maiko without pointing a camera at them.* | **mei** 撮る前に、家の人に聞いてくる。……舞妓さんにも、カメラを向けずに通り過ぎよう。<br>*I’ll ask the family before I take a picture. And let’s walk past the maiko without pointing a camera at them.* |
| i5 | **jun** 町の人がお金を出して、若い技師が設計した。借りた電源箱とは、話が逆だな。<br>*The townspeople paid for it, and a young engineer designed it. The opposite story to our borrowed power unit.* | **jun** 町の人がお金を出して、若い技師が設計した。借りた電源箱とは、話が逆だな。<br>*The townspeople paid for it, and a young engineer designed it. The opposite of our borrowed power unit.* |
| i6 | **yui** 中継器も、置く人の電池と小さな太陽板で動くように作り直す。一軒が止まっても、ほかは止まらない。<br>*I will rebuild the relays to run on each host’s battery and a small solar panel. If one house goes dark, the others keep going.* | **yui** 小さな太陽電池で、店の蓄電池を充電するの。一軒止まっても、隣は動くよ。<br>*A little solar panel charges each shop’s battery. If one goes down, the next one keeps running.* |
| i9 | **aki** 通知の写しを預かったら、説明会に持って帰ろう。……さあ、京都を一周。<br>*Once we have copies of those notices, we take them home for the hearing. Now, once around Kyoto.* | **aki** 今夜走る人の中に、あの封筒が来た家の人がいる。写しの話は、一周付き合ってからだって。<br>*One of tonight’s drivers has that envelope at home. He’ll talk about copies once we’ve done a lap with him.* |

#### Pos 13 (id 15) Keage brick echo — aftermath (`ch16-victory`)

Why: The copies come from the driver they raced with, and Aki's "Keep about this much space. Just for today" replaces an explanation of where she and Ren stand.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v0 | **mei** 町家の人たち、通知の写しを預けてくれた。写真は、家の名前を伏せて。<br>*The townhouse families gave us copies of their notices. In the photographs, the house names are covered.* | **mei** これ、さっき一緒に走った人の家の分。ほかの家からも預かったよ。写真に表札は入れないで、って。<br>*This one’s from our driver’s family. The other houses sent theirs too. They asked us to keep the nameplates out of the photos.* |
| v2 | **yui** 設計図、できた。箱には貸主じゃなくて、持ち主の名前を書く。<br>*The design is done. The case carries its owner’s name, not a lender’s.* | **yui** 設計図、できた。箱には貸主じゃなくて、持ち主の名前を書く。<br>*The design’s done. The case carries its owner’s name, not a lender’s.* |
| v3 | **ren** 鴨川の川べり、二人ずつ等間隔に座ってる。<br>*Look at the riverbank. Couples sitting at perfectly even distances.* | **ren** 鴨川の川べり、二人ずつ等間隔に座ってる。<br>*Look at the riverbank. Couples, all evenly spaced.* |
| v4 | **aki** 私たちは、その間隔の外。……今は、それでいい。<br>*We are outside the spacing. For now, that is fine.* | **aki** ……今日は、これくらい空けといて。<br>*Keep about this much space. Just for today.* |
| v6 | **aki** 選曲の相談は、まだ終わってないからね。<br>*We have not finished arguing about your playlist.* | **aki** 選曲の相談は、まだ終わってないからね。<br>*We haven’t finished arguing about your playlist.* |
| v8 | **daichi** 明日の便は奈良行き。ちょうどいい。みんなで寄ろう。<br>*Tomorrow’s run goes to Nara anyway. Perfect. We will all stop by.* | **daichi** 明日の便は奈良行き。ちょうどいい。みんなで寄ろう。<br>*Tomorrow’s run goes to Nara anyway. Perfect. We’ll all stop by.* |

#### Pos 14 (id 16) Kasuga sky ridge — introduction (`ch17-intro`)

Why: Jun asks his old drummer to write the rest with him; Yui's handful-of-earth line is cut to one sentence.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i1 | **mei** 鹿せんべいと間違えてるのかな。封筒は高く持って。<br>*It thinks it is a deer cracker. Hold the envelopes up high.* | **mei** 鹿せんべいと間違えてるのかな。封筒は高く持って。<br>*It thinks it’s a deer cracker. Hold the envelopes up high.* |
| i6 | **jun** 途中までの曲。続きを聴いてほしい。……いや、一緒に作ってほしい。<br>*It is an unfinished song. I want you to hear the rest… No. I want you to help me write it.* | **jun** ここまでしかできてない。聴いてくれる？　……いや、一緒に続きを作ってほしい。<br>*That’s as far as I got. Will you listen? …No. Help me write the rest.* |
| i7 | **ren** 店主さん、うなずいてる。……ジュン、泣いてる？<br>*She is nodding. Jun, are you crying?* | **ren** 店主さん、うなずいてる。……ジュン、泣いてる？<br>*She’s nodding. Jun, are you crying?* |
| i8 | **jun** 埃だよ。喫茶店は、コーヒー豆の埃がすごいんだ。<br>*It is dust. Coffee shops are full of coffee-bean dust.* | **jun** 埃だよ。喫茶店は、コーヒー豆の埃がすごいんだ。<br>*It’s dust. Coffee shops are full of coffee-bean dust.* |
| i10 | **yui** SORA X.O.R.も、それでいい。大きな一台じゃなくて、ひと握りずつ。<br>*SORA X.O.R. can be like that. Not one giant machine, a handful at a time.* | **yui** X.O.R.も、ひと握りずつでいい。<br>*X.O.R. too. A handful at a time.* |

#### Pos 14 (id 16) Kasuga sky ridge — aftermath (`ch17-victory`)

Why: Voice pass; Jun's "till the end" promise kept.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v0 | **jun** 途中までの曲、テープで流すよ。……続きは、昼に二人で書いた四小節。<br>*I will play the unfinished song from the tape. The new part is the four bars we wrote this afternoon.* | **jun** 途中までの曲、テープで流すよ。……続きは、昼に二人で書いた四小節。<br>*I’ll play the unfinished song from the tape. The new part is the four bars we wrote this afternoon.* |
| v2 | **mei** 鹿まで聴いてる。……写真、撮っていい？ ジュンに聞いてるんだよ。<br>*Even the deer are listening. Can I take a picture? I am asking you, Jun.* | **mei** 鹿まで聴いてる。……写真、撮っていい？ ジュンに聞いてるんだよ。<br>*Even the deer are listening. Can I take a picture? I’m asking you, Jun.* |
| v3 | **jun** いいよ。泣いてないやつにしてね。<br>*Sure. One where I am not crying.* | **jun** いいよ。泣いてないやつにしてね。<br>*Sure. One where I’m not crying.* |
| v7 | **jun** ……ああ。今度は、最後まで舞台の横にいる。<br>*Yes. This time, I will stay beside the stage until the end.* | **jun** ……ああ。今度は、最後まで舞台の横にいる。<br>*Yes. This time I’ll stay beside the stage till the end.* |
| v8 | **aki** 帰ろう。説明会の準備が待ってる。<br>*Let us go home. The hearing will not prepare itself.* | **aki** 帰ろう。説明会の準備が待ってる。<br>*Let’s go home. The hearing won’t prepare itself.* |

#### Pos 15 (id 17) Two places set — introduction (`ch18-intro`)

Why: Voice pass on the bread round; Daichi's omelette line loses its extra explanation.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i1 | **daichi** 味見の卵焼き、端っこ取っといて。<br>*Save me the end piece of the omelette. Cook gets to taste the other one.* | **daichi** 味見の卵焼き、端っこ取っといて。<br>*Save me the end of the omelette.* |
| i6 | **aki** 運転、私がしようか。カーボン紙、逆だよ。<br>*Want me to drive? Your carbon paper is upside down.* | **aki** 運転、私がしようか。カーボン紙、逆だよ。<br>*Want me to drive? Your carbon paper’s upside down.* |

#### Pos 15 (id 17) Two places set — aftermath (`ch18-victory`)

Why: The painting of the two washed bowls speaks for itself; Aki only says "He's already gone".

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v1 | **aki** 受付、六時半。あそこまでどんなに早く行っても、窓口が開くのは同じだね。<br>*Stamped at six thirty. Even if we’d got there earlier, the window would have opened at the same time.* | **aki** 受付、六時半。あそこまでどんなに早く行っても、窓口が開くのは同じだね。<br>*Stamped at six thirty. However early we got there, the window opens at the same time.* |
| v3 | **aki** 茶碗、二つとも洗ってある。<br>*Both bowls are washed.* | **aki** ……もう出たんだね。<br>*He’s already gone.* |

#### Pos 16 (id 9) A sky without kings — introduction (`ch10-intro`)

Why: The race before the hearing has a reason: Celeste asks how many people Aki's ideals will reach, so Aki races for the Hakone podium microphone to invite them to the next day's hearing.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i1 | **aki** この封筒に、鍵まで入ってる。まだ私が返事をしていないのに。<br>*You even put a key in the envelope. I have not answered yet.* | **aki** この封筒に、鍵まで入ってる。まだ私が返事をしていないのに。<br>*You even put a key in the envelope. I haven’t answered yet.* |
| i2 | **celeste** SORA X.O.R.の承認権はあなたに。その上の判断を、メリディアン評議会が引き受けます。<br>*You would approve SORA X.O.R. access. The Meridian Council would handle the decisions above yours.* | **celeste** SORA X.O.R.の承認権はあなたに。その上の判断を、メリディアン評議会が引き受けます。<br>*You’d approve SORA X.O.R. access. The Meridian Council would handle the decisions above yours.* |
| i3 | **aki** 使えないと言われた人は、どこへ行けばいい？<br>*Where would someone go if you refused them access?* | **aki** 使えないと言われた人は、どこへ行けばいい？<br>*And someone you turn away? Where do they go?* |
| i4 | **celeste** 断れば家賃の割引と、うちからの仕事は終わります。今の工房なら測り直しも要らない。今日ここで戻れますよ。<br>*They forfeit the rent discount and the jobs we send them. Your own workshop won’t need another survey. You can have it back today.* | **celeste** 割引も仕事のご紹介も、端末をお使いの店に限ります。あなたの工房なら、今日お返しできますよ。<br>*The discount and the work are for shops on our terminals. Your own garage could be back in your hands today.* |
| i6 | **celeste** 今度の鍵は本物です。その子の名前でも誰の名前でも、あなたがお決めになれる。<br>*This time the key is yours. You can put the boy’s name on anything you like.* | **celeste** 今度の鍵は本物です。その子の名前でも誰の名前でも、あなたがお決めになれる。<br>*This time the key is real. The boy’s name, anyone’s name: you decide.* |
| i7 | **aki** 私が返そうとした万力、隣のおじさんは一緒に持ち上げて、うちの台に戻してくれた。行き場を決める権利まで借りた覚えはない。<br>*When I tried to give the vise back, my neighbor helped me lift it right back onto my bench. He never gave me his shop to go with it.* | **aki** 隣のおじさんは、返そうとした万力を一緒に台へ戻してくれた。でも、人の行き場を決める権利までもらってない。<br>*My neighbor helped me lift the vise back onto my bench. That didn’t give me the right to decide where people go.* |
| i9 | **celeste** では、今夜の説明会場の中継回線、私どもの支援は打ち切ります。理想だけで、何人に声が届くかしら。<br>*Then we withdraw the broadcast line we provide for tonight’s hearing hall. How many people will your ideals reach now?* | **celeste** では、明日の説明会場の中継回線、私どもの支援は打ち切ります。理想だけで、何人に声が届くかしら。<br>*Then we withdraw the broadcast line we provide for tomorrow’s hearing. How many people will your ideals reach now?* |
| i11 | **ren** 一局が止まれば、次の局へ。借りた機材と担当者は、全部、先に伝えてある。<br>*If one station drops, another takes over. Every owner knows where their equipment and operators will be.* | **ren** 一局が止まれば、次の局へ。借りた機材と担当者は、全部、先に伝えてある。<br>*If one station drops, the next takes over. Every owner knows where their gear and operators will be.* |
| i12 | **yui** 私の端末も、今日は借り物の発電機。理想って、案外、延長コードが必要なんだね。<br>*My terminal is on a borrowed generator today. Ideals need a surprising number of extension leads.* | **yui** 私の端末も、今日は借り物の発電機。理想って、案外、延長コードが要るんだね。<br>*My terminal’s on a borrowed generator today. Turns out ideals need a lot of extension leads.* |
| i13 | **aki** 箱根の走行会まで、手は尽くした。あとは走る。終わったら説明会で、私も客席から質問を聞くよ。<br>*We’ve done all we can before the Hakone meet. Now we race. Afterward, at the hearing, I’ll sit in the audience and listen.* | **aki** 何人に届くか、だって。……箱根の表彰台なら、マイクが回ってくる。明日の説明会に来てって、私の口で頼む。<br>*“How many will you reach?” A Hakone podium gets the mike. I’ll invite people to tomorrow’s hearing myself.* |

#### Pos 16 (id 9) A sky without kings — aftermath (`ch10-victory`)

Why: The full car park pays that off, the carbon copy keeps the chain of evidence, the boy says 茶碗, and the long lines fit 320 px.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v0 | **mei** パン屋さんの古い伝票と、昨日の移転案の伝票です。昨日パンを運んだ二人が、原本を持ってきました。<br>*The baker lent us the old slip. These two drove the proposed route yesterday. They’ve brought both originals.* | **mei** こちらがパン屋さんから借りた伝票。昨日の分は、走った二人が控えを持ってきました。<br>*This is the slip the baker lent us. For yesterday’s run, the two drivers brought their carbon.* |
| v1 | **rei** 私は「移転による減収なし」と署名しました。伝票では二・四キロが四・八キロ。新しい受付は六時半から。私の審査には、そのどちらもありません。<br>*I signed “no loss of income on relocation.” The slip shows 2.4 kilometres becoming 4.8. The new desk opens at six thirty. I left both off my assessment.* | **rei** 私は「移転による減収なし」と署名しました。二・四キロが四・八キロ、受付は六時半。どちらも審査に書いていません。<br>*I signed “no loss of income on relocation.” 2.4 km becoming 4.8, a desk opening at six thirty: I left both out.* |
| v2 | **daichi** 下の字が僕のです。走ったのはアキ。昔の伝票はパン屋さんに借りました。二枚とも貸しますから、並べて見てください。<br>*That’s my writing at the bottom. Aki drove. The baker lent us the old slip. Here, take both. You can lay them side by side.* | **daichi** 下の字が僕のです。走ったのはアキ。二枚とも置いていきますから、並べて見てください。<br>*The writing at the bottom’s mine. Aki drove. I’ll leave you both. Lay them side by side.* |
| v3 | **jun** 港、聞こえますか。……マイク、少し下げようか。いいよ、届く。<br>*Can the harbor hear us? Here, I’ll lower the mike a little. There. They can hear you.* | **jun** 駐車場、満杯だ。箱根の放送を聞いて来たって。……港、聞こえますか。マイク、少し下げよう。いいよ、届く。<br>*Car park’s full. They heard the Hakone broadcast. Harbor, can you hear us? Let me lower the mike. There. They can hear you.* |
| v5 | **brother** その六時半、僕が働き始める時間です。僕、お椀を二つ出したんですけど。……兄ちゃんのは洗って棚に戻しました。<br>*Six thirty’s when I clock in. I’d put out two bowls. I washed my brother’s and put it back on the shelf.* | **brother** 六時半は、僕の仕事が始まる時間です。茶碗、二つ出したんですけど……兄ちゃんのは、洗って棚に戻しました。<br>*Six thirty’s when my shift starts. I’d set out two rice bowls. I washed my brother’s and put it back on the shelf.* |
| v6 | **toru** 二・四キロ。その油代、誰も払わないのか。父も、伝票の裏に油代を書いて自分で払ってた。……二枚、見せてくれるか。<br>*Those extra 2.4 kilometres. Who pays for the fuel? Dad used to write the cost on the back of his slips and pay it himself. May I see both?* | **toru** 二・四キロ。その油代、誰も払わないのか。父も、伝票の裏に油代を書いて自分で払ってた。……二枚、見せてくれるか。<br>*Those extra 2.4 kilometres. Who pays for the fuel? Dad wrote it on the back of his slips and paid it himself. May I see both?* |
| v8 | **aki** ……さびしいよ、おじさん。朝、壁の向こうから金槌の音がするの、好きなんだ。もし二人で引っ越すって決めたら、呼んで。荷物、私が運ぶよ。<br>*I’d miss you. I like hearing your hammer through the wall in the morning. If the two of you decide to move, give me a shout. I can carry boxes.* | **aki** ……さびしいよ、おじさん。朝の金槌の音、壁ごしに聞くの好きなんだ。引っ越すって決めたら呼んで。荷物は私が運ぶ。<br>*I’d miss you. I love your hammer through the wall in the mornings. If you decide to move, call me. I’ll carry boxes.* |
| v9 | **toru** 答えは、港の最終走行会で出す。会社の美辞麗句ではなく、私自身が差し出せるものを持ってこよう。<br>*I’ll give my answer at the final harbor meet. Not a company slogan. Something I can offer myself.* | **toru** 答えは、港の最終走行会で出す。会社の美辞麗句ではなく、私自身が差し出せるものを持ってこよう。<br>*My answer comes at the final harbor meet. Not a company slogan. Something I can offer myself.* |
| v10 | **aki** 分かった。条件は、走る前に全員へ。誰かの暮らしを、黙って賭けるのは終わりにしよう。<br>*Then everyone hears the terms before we drive. No more quietly wagering someone else’s life.* | **aki** 分かった。条件は、走る前に全員へ。誰かの暮らしを、黙って賭けるのは終わりにしよう。<br>*Then everyone hears the terms before we race. No more quietly betting someone else’s life.* |

#### Pos 17 (id 10) Outrun the dawn — introduction (`ch11-intro`)

Why: Toru calls his wager shameful (みっともない), and the pit and grid lines are contracted.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i1 | **rei** アキさん、支店から工房あてに返事です。伝票と融資記録を照合し、三週間の一括請求を撤回。来月から元の分割払いです。<br>*Aki, this came for the garage. The branch checked the delivery slips against the loan files and withdrew the three-week demand. Next month you pay the usual installment.* | **rei** アキさん、支店から工房あてです。伝票と融資記録を照らして、三週間の一括請求を撤回。来月から元の分割払いです。<br>*Aki, for the garage: the branch checked the slips against the loans and dropped the three-week demand. Normal payments from next month.* |
| i2 | **toru** 君が表彰台に入り、私より前で完走したら放棄する。今ここで、全員の前で約束する。<br>*Make the podium and finish ahead of me, and I release them. That is my promise before everyone.* | **toru** 君が表彰台に入り、私より前で完走したら放棄する。今ここで、全員の前で約束する。<br>*Make the podium and finish ahead of me, and I give them up. I promise it here, in front of everyone.* |
| i4 | **toru** ああ。調査も続く。私の買付予約だけだ、まだ勝負にしなければ手放せないのは。……格好悪いな。<br>*Yes. And the inquiry goes on. It’s these options of mine I can’t seem to give up without making you race me for them. Quite a thing to ask of you.* | **toru** 調査は続く。私個人の買付予約だよ。勝負にでもしなきゃ手放せない。……みっともないな。<br>*The inquiry goes on. These options are mine, and I can’t let go of them without a race. I’m ashamed of that.* |
| i5 | **mei** 条件も署名も撮った。レースの順位で、調査の資料が本物かどうかは決まらないからね。<br>*Terms and signatures photographed. The finishing order will not decide whether the evidence is real.* | **mei** 条件も署名も撮った。レースの順位で、調査の資料が本物かどうかは決まらないからね。<br>*Terms and signatures photographed. The finishing order won’t decide whether the evidence is real.* |
| i6 | **celeste** 一地区の権利を手放しても、評議会の資金は動く。港の外にも、次の契約があります。<br>*Release one district if you wish. The Council’s capital still moves. There are other contracts beyond this harbor.* | **celeste** 一地区の権利を手放しても、評議会の資金は動く。港の外にも、次の契約があります。<br>*Release one district if you like. The Council’s money still moves. There are other contracts beyond this harbor.* |
| i7 | **aki** 次の契約を渡す相手にも、ここの記録は届く。知らないまま署名はさせない。<br>*Whoever you offer that next contract will have our records too. They will know what they are signing.* | **aki** 次の契約を渡す相手にも、ここの記録は届く。知らないまま署名はさせない。<br>*Whoever gets your next contract gets our records too. Nobody signs blind.* |
| i8 | **yui** 右後輪、温度は安定。最初のコーナーで全部を決めようとしなくていい。<br>*Right rear temperature is steady. You do not have to decide everything at the first corner.* | **yui** 右後輪、温度は安定。最初のコーナーで全部を決めようとしなくていい。<br>*Right rear’s holding temperature. You don’t have to win it all at the first corner.* |
| i9 | **aki** 前なら、怖いほど踏んでた。今日は、戻れるラインを残して走る。<br>*Fear used to make me floor it. Today I am leaving myself a line back out.* | **aki** 前なら、怖いほど踏んでた。今日は、戻れるラインを残して走る。<br>*I used to floor it when I was scared. Today I’m leaving myself a way back.* |
| i10 | **daichi** タイヤはユイ、工具はジュン。僕は水と弁当。……そこがいちばん大事だって、弟が。<br>*Yui has tires; Jun has tools. I have water and lunch. My brother says that is the most important job.* | **daichi** タイヤはユイ、工具はジュン。僕は水と弁当。……そこがいちばん大事だって、弟が。<br>*Yui’s got tires, Jun’s got tools. I’ve got water and lunch. My brother says that’s the important job.* |
| i11 | **ren** 出走前の放送は、これで終わり。僕もグリッドへ行く。コーヒーは、全員戻ってからだね。<br>*That ends our pre-race broadcast. I am heading to the grid too. Coffee when everyone is back.* | **ren** 出走前の放送は、これで終わり。僕もグリッドへ行く。コーヒーは、全員戻ってからだね。<br>*That’s the end of the pre-race show. I’m heading to the grid too. Coffee when everyone’s back.* |
| i12 | **aki** うん。終わったら、私から話したいことがある。勝ち負けの言い訳じゃない話。<br>*Good. When this is over, there is something I want to tell you. Nothing to do with excuses or results.* | **aki** うん。終わったら、私から話したいことがある。勝ち負けの言い訳じゃない話。<br>*Good. Afterward, there’s something I want to tell you. Not excuses. Not results.* |
| i13 | **toru** グリッドへ行こう、空本。君たちが帰ろうとする場所を、今度は私も見て走る。<br>*To the grid, Soramoto. This time, I will see the place you are trying to come home to.* | **toru** グリッドへ行こう、空本。君たちが帰ろうとする場所を、今度は私も見て走る。<br>*To the grid, Soramoto. This time I’ll be watching the place you’re all trying to get home to.* |

#### Pos 17 (id 10) Outrun the dawn — aftermath (`ch11-victory`)

Why: Toru returns the slips himself and the panel beater shows him how to part his father's oil-stuck order, paying off chapter 4.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v0 | **aki** 表彰台に残った。トオルより前で、戻ってこられた。……みんな、聞こえる？<br>*A podium, ahead of Toru. I made it back. Can everyone hear me?* | **aki** 表彰台に残った。トオルより前で、戻ってこられた。……みんな、聞こえる？<br>*Podium, and ahead of Toru. I made it back. Can everyone hear me?* |
| v1 | **toru** 約束した地番は全部ある。私個人の買付予約は、ここで放棄する。原本を君に。<br>*Every parcel I put up is here. I give up my personal purchase options. Here are the originals.* | **toru** 約束した地番は全部ある。私個人の買付予約は、ここで放棄する。原本を君に。<br>*Every parcel I put up is here. I give up my personal options. The originals are yours.* |
| v3 | **mei** 掲示板、下の方に小さい紙がもう一枚。地元の出資者が、説明会と資料を受けて、この港の計画を止めたって。<br>*There’s a little sheet at the bottom of the notice board. The local investors have suspended the harbor project after the hearing and their review of the files.* | **mei** 掲示板、下の方に小さい紙がもう一枚。地元の出資者が、説明会と資料を受けて、この港の計画を止めたって。<br>*Another little sheet at the bottom of the board. After the hearing and the files, the local investors have halted the harbor project.* |
| v6 | **toru** 借りた伝票、パン屋さんと配達所へ返してくる。ここでまだ会えて、よかった。<br>*I’d better take these slips back to the people who lent them. I’m glad I can still find them here.* | **toru** 借りた伝票は、私が返してくる。……板金屋の親方に、油でくっついた紙のはがし方を教わった。今夜、父の字を読む。<br>*I’ll return the slips myself. The panel beater showed me how to part oil-stuck paper. Tonight I read Dad’s handwriting.* |
| v8 | **ren** エンジンを切ると、港ってこんなに静かなんだな。急がないでいいよ。話すのは、君の時間で。<br>*The harbor is so quiet with the engines off. Take your time. You can talk when you choose.* | **ren** エンジンを切ると、港ってこんなに静かなんだな。急がないでいいよ。話すのは、君の時間で。<br>*The harbor’s so quiet with the engines off. No rush. Talk when you’re ready.* |

#### Pos 18 (id 11) Your voice on side B — introduction (`ch12-intro`)

Why: The finale opens with fewer reports: Aki goes to the boy herself, Mei's first photo is chosen by the shopkeeper she once cropped out, Jun copies Aki's father's notebook, Ren has finally picked his song, and Mei reads an invitation now.

| Line | Before (master a0826bc1) | After |
|---|---|---|
| i0 | **aki** 土曜の朝は、弟くんが練習に来たら窓の下の台を使えるよ。看板には、これでどう？「直したいものがある人は、ノックしてください」<br>*If he feels like coming to practise on Saturday, the bench by the window is his. How’s this for the sign? “Got something to repair? Knock.”* | **aki** 看板、これでどう？「直したいものがある人は、ノックしてください」。……ダイチの弟には、私が自分で言いに行く。<br>*How’s this for the sign? “Got something to repair? Knock.” I’ll go and ask Daichi’s brother myself.* |
| i1 | **panelbeater** 巻尺、返しに来たよ。日曜にかみさんともう一遍、あの部屋を見てくる。土曜はここでお茶にしていいかい？<br>*Brought your tape measure back. My wife and I are having another look at that flat on Sunday. Can we still come here for tea on Saturday?* | **panelbeater** 巻尺、返しに来たよ。日曜にかみさんともう一遍、あの部屋を見てくる。土曜はここでお茶にしていいかい？<br>*Brought your tape measure back. The wife and I are looking at that flat again on Sunday. Can we still come here for tea on Saturday?* |
| i2 | **aki** もちろん。おばさん、まだ豆大福好きかな。前に私、おばさんの分まで食べちゃった。<br>*Course. Does she still like those bean cakes? Last time I ate hers too.* | **aki** もちろん。おばさん、まだ豆大福好きかな。前に私、おばさんの分まで食べちゃった。<br>*Course. Does she still like bean cakes? Last time I ate hers too.* |
| i3 | **yui** 当番表も貼った。私が留守の日の直し方まで公開したら、少し肩が軽くなった。<br>*The rota is up. Publishing how to fix things while I am away made my shoulders feel lighter.* | **yui** 当番表も貼った。私が留守の日の直し方まで公開したら、少し肩が軽くなった。<br>*The rota’s up. Once I published how to fix things when I’m away, my shoulders felt lighter.* |
| i4 | **rei** 借入は元の分割払いに。修理収入から返し、悪い月には予備費も使う。私への調査も、まだ続きます。<br>*The original installments are restored. Repairs pay the debt, with reserves for bad months. My own investigation continues.* | **rei** 元の分割払いに戻りました。苦しい月は予備費から。私が通した件は、まだ調査中です。<br>*Usual payments again, with reserves for lean months. They’re still investigating what I signed.* |
| i5 | **mei** 写真集の最初は、立ち退き通知を持つ人の言葉。今度は、その人が選んだ一枚にした。<br>*The book opens with someone holding an eviction notice, in their own words and a photograph they chose.* | **mei** あの日、枠の外に出した店主さん。写真集の一枚目は、この人が選んだ。旦那さんの写真。<br>*The shopkeeper I left outside the frame that day. She chose the book’s first picture: her husband.* |
| i6 | **brother** 土曜、来ます。名前はまだ書かない。まず僕の青、車で見て。教習所まで兄ちゃんに乗せてもらうんだ。<br>*I’ll come Saturday. I’ll leave the name off for now. Come see the blue on my car. My brother’s giving me a lift to driving school.* | **brother** 来てくれたから、土曜の台、使います。名前は、まだいい。……今日から教習所。兄ちゃんが送ってくれたんだ。<br>*You came yourself, so I’ll take the Saturday bench. The name can wait. Driving school starts today. My brother drove me.* |
| i7 | **jun** 僕は、途中でやめた曲を仕上げた。音を直す仕事に隠れて、自分の音を出さずにいた。<br>*I finished the song I abandoned. Repairing other people’s sound had become a place to hide my own.* | **jun** 途中でやめた曲、最後まで書けた。親父さんの手帳みたいに、譜面の終わりに一行。「続き、みんなから」。<br>*I finished the song I dropped. Like your dad’s notebook, there’s a line at the end of the score: “The rest: from everyone.”* |
| i8 | **ren** 今朝録った番組は、店番のおじさんが明け方に流してくれる。日光で聴いて、帰ってから工房を開けよう。<br>*The man minding the record shop will play the show we recorded this morning, at dawn. We’ll listen at Nikko, then come home and open the garage.* | **ren** 今朝録った番組は、店番のおじさんが明け方に流してくれる。日光で聴いて、帰ってから工房を開けよう。<br>*The record-shop man will play this morning’s recording at dawn. We’ll listen at Nikko, then come home and open up.* |
| i9 | **aki** その胸ポケット、ずっと同じカセットだね。角が、もう白くなってる。<br>*That is still the same cassette in your pocket. The corners have worn white.* | **aki** その胸ポケット、ずっと同じカセットだね。角が、もう白くなってる。<br>*Still the same cassette in your pocket. The corners have gone white.* |
| i10 | **ren** 預かったまま、ごめん。何度か渡そうとして……今日まで持ってた。B面は空いてる。<br>*Sorry I kept it so long. I tried to give it back a few times… It is still blank on side B.* | **ren** 預かったままで、ごめん。一曲、やっと決めたよ。明け方の番組でかける。B面は空けてある。<br>*Sorry I kept it so long. I finally picked my song. It’s on the dawn show. Side B’s still blank.* |
| i11 | **aki** うん。貸して。今日は、私が録る。帰り道に、いい音があるかもしれない。<br>*Give it here. Today I will do the recording. We might hear something good on the way home.* | **aki** うん。貸して。今日は、私が録る。帰り道に、いい音があるかもしれない。<br>*Give it here. Today I’m recording. We might hear something good on the way home.* |
| i12 | **mei** 日光には、ほかの街からの招待状も届いてる。走り終わったら、一通ずつ開けよう。<br>*Invitations from other towns are waiting at Nikko. After the finish, we can open them one by one.* | **mei** 招待状、もう開けちゃった。これは仙台の板金屋さんから。「うちの商店街にも、あの端末の話をしに来て」って。<br>*I already opened the invitations. This one’s from a panel shop in Sendai: “Come tell our street about that terminal.”* |
| i13 | **aki** 行こう。帰ったら、まずあの雨漏りを直す。明日の午後、お客さんの頭に落ちたら困るから。<br>*Let us go. When we get back, first we fix that leak. We cannot drip on the customers tomorrow afternoon.* | **aki** 行こう。帰ったら、まずあの雨漏りを直す。明日の午後、お客さんの頭に落ちたら困るから。<br>*Let’s go. Back home, first job’s that leak. Can’t drip on the customers tomorrow afternoon.* |

#### Pos 18 (id 11) Your voice on side B — aftermath (`ch12-victory`)

Why: Ren's one song is "Blank", from the DJ afraid of silence; the kiss happens before Record and stays off the tape; on the wide shot Aki records his blank first, then "I'm hungry" (one held line added at the end).

| Line | Before (master a0826bc1) | After |
|---|---|---|
| v0 | **mei** 最後の表彰台も撮れた。帰ったら開店写真ね。今度は、誰も看板の後ろに隠れないで。<br>*One last podium photograph. Reopening photos when we get back. Nobody hide behind the sign this time.* | **mei** 最後の表彰台も撮れた。帰ったら開店写真ね。今度は、誰も看板の後ろに隠れないで。<br>*Last podium photo, done. Reopening photos when we’re back. Nobody hides behind the sign this time.* |
| v1 | **daichi** 弟から伝言。帰りのパンは、自分が買うって。少しずつ、僕にも乗せてもらう番が来る。<br>*My brother says he is buying breakfast. Little by little, I get to be the one someone looks after.* | **daichi** 弟から伝言。帰りのパンは「僕が行く」だって。……あいつが免許を取ったら、今度は僕が助手席だ。<br>*Message from my brother: “I’ll get the bread.” Once he’s got his licence, I’m the passenger.* |
| v2 | **yui** 端末に、遠くの工房から訂正とお礼。SORA X.O.R.は、もう私の机だけにない。<br>*A distant workshop sent a correction and a thank-you. SORA X.O.R. has outgrown my desk.* | **yui** 端末に、遠くの工房から訂正とお礼。SORA X.O.R.は、もう私の机だけにない。<br>*A workshop far away sent a correction and a thank-you. SORA X.O.R. has outgrown my desk.* |
| v3 | **jun** SORAラジオをお聴きのみんなへ。長く待たせた新曲です。今度は、最後まで弾くよ。<br>*To everyone listening to SORA Radio: a new song, a long time coming. This time, I am playing it through.* | **jun** SORAラジオをお聴きのみんなへ。長く待たせた新曲です。今度は、最後まで弾くよ。<br>*To everyone listening to SORA Radio: a new song, a long time coming. This time I’m playing it through.* |
| v4 | **ren** この番組は録音です。今ごろ僕も日光で聴いているはず。今日だけは、曲のあとに黙ってみようと思います。<br>*This show is recorded. I should be listening at Nikko too. Just for today, I think I will leave some silence after the song.* | **ren** この番組は録音です。僕が選んだ一曲は「空白」。……少しのあいだ、何もかけません。今ごろ僕も、日光で聴いてるはず。<br>*This show is recorded. The song I picked is called “Blank.” For a little while, I’ll play nothing. By now I’m at Nikko, listening.* |
| v5 | **aki** 本当に黙っちゃった。……レン、好きだよ。工房で会うだけじゃ、足りなくなった。次の休み、二人で出かけたい。<br>*You really did go quiet. Ren, I love you. Seeing you at the garage is not enough anymore. I want our next day off to be just us.* | **aki** 本当に黙っちゃった。……黙ってても、私はここにいるよ。レン、好きだよ。次の休み、二人で出かけたい。<br>*You really went quiet. Quiet or not, I’m right here. Ren, I love you. Next day off, let’s go somewhere, just us.* |
| v6 | **ren** 僕も好きだ。海まで行こうか。マイクは置いていく。……道は君が選んで。<br>*I love you too. Shall we go to the sea? I will leave the microphone behind. You choose the road.* | **ren** 僕も好きだ。海まで行こうか。マイクは置いていく。……道は君が選んで。<br>*I love you too. Let’s drive to the sea. The mike stays home. You pick the road.* |
| v7 | **aki** 今、キスしてもいい？ ……この答えは、放送には乗せないでね。<br>*May I kiss you? And please keep this answer off the air.* | **aki** 今、キスしてもいい？ ……この答えは、放送には乗せないでね。<br>*Can I kiss you? And keep this answer off the air.* |
| v8 | **ren** うん。僕も、そうしたい。ほら、マイクは持ってない。テープも、まだ止まってる。<br>*Yes. I want that too. Look, no microphone. And the tape is still stopped.* | **ren** うん。僕も、そうしたい。……ほら、テープは止まってる。<br>*Yes. Me too. Look, the tape’s stopped.* |
| v9 | **aki** ……録音、押すね。お腹すいた。最初の一言、こんなのでいい？<br>*I am pressing record now. I am hungry. Is that all right for the first thing on side B?* | **ren** ……黙ってるのも、悪くないね。<br>*Being quiet isn’t so bad.* |
| v10 | **ren** いいよ。帰ろう、アキ。B面の続きは、朝ごはんを食べてから。<br>*Absolutely. Let us go home, Aki. The rest of side B can wait until after breakfast.* | **aki** じゃあ、録音、押すね。最初はレンの「空白」から。……お腹すいた。これでいい？<br>*Okay, pressing record. Your “Blank” goes first. …I’m hungry. Will that do?* |
| v11 | (none) | **ren** いいよ。帰ろう、アキ。B面の続きは、朝ごはんを食べてから。<br>*Perfect. Let’s go home, Aki. The rest of side B can wait till after breakfast.* |
