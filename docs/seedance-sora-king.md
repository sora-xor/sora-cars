# ソラキング • Seedance 2.5 production manual

**For the next singing shot, give Seedance the vocal before it renders.** Load the performer and location, attach the exact section of the recorded performance, name the singer, enter the sung words, and enable audio. After generation, check the visible mouth against the saved song. Keep one continuous master underneath the final edit.

The earlier harbor comparison tested movement. Its Seedance job used an opening image, text and Audio Off. The model had no recording or lyric timing to follow. Putting the correct mix under those frames fixed playback only. Keep that take as a visual reference.

## Before pressing Generate

- [ ] Listen to the excerpt. Compare the names, repeated syllables, breaths, long vowels and ending to the signed-off lyrics. Use the existing ソラキング recording. A lyric file alone cannot supply rhythm.
- [ ] Assign a job to every reference. Check the preview for each attachment, including sound playback on the vocal reference. Identify who sings and who stays silent.
- [ ] Verify **Seedance 2.5**, **16:9**, **480p** for this review, duration equal to the prepared clip, **Audio On**, **one output**. Keep automatic prompt rewriting off for timed Japanese lyrics. Read the current credit quote after all media has loaded.
- [ ] Check that the chosen service, media and cost fit the current request. A silent test and a vocal upload send different information. Send only the excerpt needed.
- [ ] Save the exact submitted prompt, reference filenames, output settings, quoted cost and job ID alongside the raw download. If any input failed to attach, fix it before generating.

## 1. Build the performance from the song

1. Mark the final cut points, the mouth that should move and any shot in which that mouth disappears. Lay out the stills against the continuous mix before generating motion.
2. Work in short musical phrases. Tao suggests roughly 10–15 seconds in his [Seedance 2.5 lesson at 6:11](https://www.youtube.com/watch?v=QXakTQOC9hU&t=371s). His [earlier OpenArt workflow](https://openart.ai/blog/professional-ai-music-video/) uses shorter excerpts with overlap. For this fast duet use eight seconds including extra material on both ends. Never cut off a sung ending to fit a visual cut.
3. Use the real recording as the timing source. Prefer an isolated vocal when instrumentation obscures consonants. If the track includes several singers, assign the audible lines to specific people and times. Do not silently rewrite Japanese to make it more grammatical.
4. For Tao's method, package the sound under a black picture. He reports better synchronization than direct MP3 input in [the demonstration at 5:55](https://www.youtube.com/watch?v=QXakTQOC9hU&t=355s). This is a reference file. Its picture never appears in the edit. Direct WAV is also supported by [Seedance's reference API](https://docs.byteplus.com/en/docs/modelark/create-video-generation-task-api). Treat the two as alternatives and compare under the same conditions if needed.

## 2. Keep the performers and location stable

| Reference | What it controls | What to inspect |
| --- | --- | --- |
| Approved cast image or short turnaround | Face, hair, build and wardrobe | Check front, profile, return from a turn and a singing expression. Reject a reference that already changes identity. |
| Garage view or approved two-shot | Scale, placement, light and materials | Keep the same bay, crest, cars and reflections. Check doors and signs from the angle the camera will reveal. |
| Vocal in a black MP4 **or** isolated WAV | Syllables, breath, rhythm and duration | Play it. Attach one copy. Specify that black frames carry audio only. |
| Optional movement reference | Body motion, lens movement and timing | Assign motion only. Source faces and clothes can leak into the result. Drop this input if they reappear. |

For turns, [Tao shows a moving reference at 3:22](https://www.youtube.com/watch?v=QXakTQOC9hU&t=202s) with several expressions. For a new location, [his set demonstration at 4:08](https://www.youtube.com/watch?v=QXakTQOC9hU&t=248s) carries a recognizable visual detail between environments. For this duet the existing full two-shot establishes both cast and location. Start there. Use a clean turnaround only if the profiles drift.

For a live-action result, describe visible behavior. A heel lifts as the other foot takes weight. The jacket settles a beat after a turn. A passing arm casts a shadow. Warm lights reflect where the shoes touch wet concrete. Preserve the actors' individual hairlines, badges and shoes. Keep hands below the singer's mouth. Use any blocking animation solely as a planning reference. Render the performers and set together in every frame. No pasted faces or animated cutouts.

## 3. Use the reference controls in OpenArt

These labels were checked in Safari in the Japanese interface.

1. Go to **動画 → ツールを切り替え → テキストから動画へ** (Text to Video) and select **Seedance 2.5**. In this workspace the text tool accepts mixed references. The earlier **フレームから動画へ** form showed start and end images.
2. Click **メディアをアップロード**. The picker can say **参照画像を追加** even when it accepts video and sound. Choose **画像** for the cast or set. Choose **動画 → 動画をアップロード** for the black MP4, or **音声 → オーディオをアップロード** for a direct WAV.
3. Insert the actual reference tags from the editor. Match each tag to its thumbnail or playback. The examples use `@Image 1` for the two-shot and `@Video 1` for the vocal. If using WAV, select its audio tag and remove all references to a black picture. Numbering may change with attachment order. [BytePlus reference conventions](https://docs.byteplus.com/en/docs/ModelArk/seedance-2-5)
4. Set the separate **音声** switch to **オン**. It enables generated audio. Verify separately that the input vocal appears in the reference list. Under **出力** recheck resolution, aspect and duration. The form observed here initially showed five seconds. [OpenArt's singing workflow](https://openart.ai/blog/how-to-make-ai-singing-video-lip-sync/)
5. Use [Tao's setup at 6:40](https://www.youtube.com/watch?v=QXakTQOC9hU&t=400s). Specify the musical style, opening camera angle, performer, audible words and motion. For one take explicitly require an uninterrupted shot. For a series of angles, describe each cut and where each person remains, following [the multi-angle example at 8:14](https://www.youtube.com/watch?v=QXakTQOC9hU&t=494s).
6. Review at low resolution first. [Tao's Draft demonstration at 9:17](https://www.youtube.com/watch?v=QXakTQOC9hU&t=557s) uses a named Draft mode. A standard 480p job is a different setting. Verify that a chosen draft supports the references and sound. Inspect the promoted result again before accepting it.

## 4. Harbor example • shots 31–34

[Cast and garage][still] · [Vocal WAV][wav] · [Black MP4 for OpenArt][carrier] · [Prepared prompt](seedance-harbor-prompt.txt) · [Earlier motion comparison][study]

**[Review LTX, DFR and Seedance][harbor-hd]** · [Earlier continuous LTX take][continuous] · [Earlier multi-angle comparison][compare] · [Submitted Seedance prompt][submitted] · [Inputs and hashes][inputs]

The eight-second vocal starts at film frame 3008. Retain guide frames **12 through 177 inclusive**, giving film frames **3020 through 3185**. All ranges below use zero-based frames and exclude the end. At 24 fps and 48 kHz each frame spans 2,000 samples. The Red master enters the film at frame 290, so the vocal reference starts at sample 5,436,000 of the song.

| Shot | Film frames | Guide frames | Camera and action |
| --- | --- | --- | --- |
| 31 | 3020–3061 | 12–53 | Front two-shot pulls out. Jun turns to profile. |
| 32 | 3061–3120 | 53–112 | Pan right, follow Jun around, then widen. |
| 33 | 3120–3149 | 112–141 | Angled full bodies. Check the shoes as weight transfers. |
| 34 | 3149–3186 | 141–178 | Front again. Push at guide frame 156. Drop the arms while Makoto finishes singing. |

**Vocal checks** use the [saved Japanese captions][captions] as approximate landmarks. Listen to the recording for the actual syllable boundaries.

- The opening contains the end of the previous すぎ. Leave it in the reference.
- Around 0.63–4.00 s, **そ、空本アキ！ そ、そ、空本アキ！ フー！** Read the name そらもとあき. Check the two lip closures on も, the gap between calls and rounded lips for フー.
- Around 4.02–7.62 s, **お前は速いねすぎ**. Check closure on ま, continuous jaw opening through the sustained vowel and release into ねすぎ. A fixed grin through that vowel fails. The last syllable crosses the picture cut. Keep the continuous master playing into the next scene. The start of the next call is outside the retained picture.
- Makoto in red sings on the left. Jun in sage dances on the right with a serious expression. In this proposed staging only Makoto sings. Judge a frontal view for clarity before asking a wide shot to establish mouth detail.

### Verify the upload file locally

From the repository root, with Python 3, NumPy, ffmpeg and ffprobe installed, run the following check. The media live in this workspace under `output/` and are excluded from Git.

```sh
H=output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source
python3 scripts/seedance-reference.py "$H/Harbor-Red-Vocal-8s.wav" \
  "$H/Harbor-Red-Reference-8s.mp4" --check \
  --sha256 3c629a410a0541da65379e9e005f45ad8bfe569a4ec5bd8ebf10fabd53830aad
```

The [local helper](../scripts/seedance-reference.py) verifies the chosen WAV, black frames, track durations and decoded audio against the WAV. The eight-second test returned 192 frames and zero samples of offset. This measures the reference file only. For another phrase, provide its own pre-cut 48 kHz mono PCM16 WAV with whole seconds of audio including overlap, a new output path and its own verified hash. Omit `--check` to create the file. The helper never uploads anything.

## 5. Accept or reject the take

1. **Listen with picture.** Keep the model's returned audio for inspection. Compare its consonants, pauses and held note with the reference and the [Red mix][master]. A matching file duration cannot establish lip sync.
2. **Check at speed, then at half speed and frame by frame.** Inspect each visible mouth, both sides of every cut, each turn, hands crossing faces, foot contact and the final push. Record actual frames for at least three vocal landmarks, including one near the end. Use a two-frame tolerance as a working review target for readable close-ups. Mark occluded mouths as unverified.
3. **Fix the right issue.** A uniform timing shift can be corrected by moving the entire clip within its spare frames. When the beginning fits but the end drifts, or the wrong person sings, regenerate a shorter uninterrupted performance with its own vocal. If a cut lands late, render that angle independently with overlap and place the cut in the edit. Keep the song at its original speed. Do not paint over a mouth.
4. **Use the keeper.** Mute generated sound only after verification. Use exactly one continuous copy of the approved master plus the existing film effects. Verify all 166 picture frames in context and check that the syllable across the cut survives. Preserve the previous approved edit until the replacement passes.
5. **Record what passed.** Log the take, guide start, measured cuts, visible mouth events, missed actions, identity changes and decision. If it only proves camera movement, label it accordingly.

## 6. Local test on this Mac

This Mac has an M1 Ultra, a 64-core GPU and 128 GB of unified memory. It clears [LTX Desktop's Apple Silicon requirements](https://github.com/Lightricks/LTX-Desktop#system-requirements). Allow at least 100 GB free for setup. LTX 2.5 Fast weights require Hugging Face access. [ByteDance distributes Seedance through hosted services](https://seed.bytedance.com/en/seedance-enterprise/api). I found no official local Seedance weights.

Use **LTX Desktop → local LTX 2.5 Fast → Audio to Video**, 540p, 16:9, 24 fps. Load the WAV directly and supply a matching start image. The [desktop controls](https://github.com/Lightricks/LTX-Desktop/blob/main/docs/tools-and-options.md#audio-to-video) derive duration from the audio. Use local text encoding and disable cloud enhancement for an offline test. Downscale a copy to 480p for the comparison.

### Harbor results

For this comparison, LTX Desktop is installed separately. The local renders used [ltx-2-mlx](https://github.com/dgrauet/ltx-2-mlx) and the [LTX 2.5 distilled 22B 8-bit MLX pack](https://huggingface.co/samttran/ltx-2.5-mlx-q8-distilled) on Metal. The [local script][run] takes a prompt basename and a seed. It reads the WAV with one extra silent frame at the end for the 193-frame model input. Both models used the same cast image. The exports use the same Red mix and preserve the original frame rate. Guide frame numbers below precede the 12-frame trim.

- **Seedance 2.5.** OpenArt received the still and the vocal MP4 for one 480p render at 560 credits. Makoto closes his lips near frames 28 and 69, rounds them at 91–96 and closes again near 105. The held vowel releases around 160. Jun stays quiet. The three cuts land at 45, 97 and 135, respectively 8, 15 and 6 frames ahead of the planned edit. Makoto's shoes change to light sneakers. For exact cut timing, generate each angle with handles against its own matching stretch of vocal.
- **LTX 2.5, seed 1986.** The 896 × 512 render took 277 seconds and peaked at 36 GB of process memory. Check closures around 26, 67 and 104 and the release around 160. The rounded フー begins early. The fast move distorts Makoto's face near 44–47 and the later angles dissolve around 119–123 and 148–153. Keep this take for comparison only.

- **LTX 2.5, seed 7086.** One continuous take at 896 × 512 took 321 seconds and peaked at 33.7 GB of process memory. The first も is indistinct, with a clearer closure near 66. A jump obscures the face around 88–91. The lips round around 92–101 and the held note releases near 160. The upper sign reads SORR. This is the clearer local take for reviewing the singer. Use Seedance to assess multi-angle staging.

### 1344 × 768 comparison

The [harbor player][harbor-hd] opens with three columns. Pick **LTX + DFR · HD** to compare the two local renders at their full encoded size. The views with Seedance fit each video into a 480-pixel-high panel. The Seedance clip is the earlier vocal take from OpenArt. Each export carries the same stereo mix.

Use one render per angle. The local inputs use zero-based guide ranges with exclusive ends. Both local methods use identical seeds, prompts, stills and audio slices. Shot 33 starts from frame 43 of the new standard LTX pullback to show both actors' shoes at the outset. The remaining shots start from the approved garage still.

| Shot | Render range | Keep within render | Seed |
| --- | --- | --- | --- |
| 31 | 0–65 | 12–53 | 7086 |
| 32 | 45–118 | 8–67 | 198632 |
| 33 | 102–151 | 10–39 | 198633 |
| 34 | 127–192 | 14–51 | 198634 |

The [render script][hd-run] uses `a2v --distilled` or `a2v --dfr`. The latter loads the [Lightricks detailing adapter](https://huggingface.co/Lightricks/LTX-2.5-22b-IC-LoRA-Pixel-Spatial-Upscaler) at strength 0.5. The [manifest][hd-meta] records the public distribution, verified checksum, timings and individual audio checks. DFR generates a new performance, so hold the shot and seed constant when comparing and review the choreography separately.

On the opening pullback, DFR turns Jun farther and Makoto's first も is less distinct. Watch the second shot around guide frames 89–96. Jun briefly mouths フー in DFR. The fourth shot releases the high note near guide frame 160 in both versions. The standard take holds a smile through much of the note. Check each face during fast movements before using these takes in the film.

### Five-model harbor review

[Open the comparison player][harbor-five]. Press 0 to see all five, use 1–5 to see one, or choose any pair. Click a lyric to hear it from its onset. Use the arrows to step through a syllable. The timecode counts minutes, seconds and frames in the full film. The colored camera markers show the reference cuts and Seedance's earlier cuts.

All 16 views use the same 166 frames of the timeline at 24 fps, starting at film frame 3020. The [assembly script][harbor-assemble] samples each local render at its presentation time, cuts at review frames 41, 100 and 129, and copies the same stereo mix into every export. The [verification report][harbor-report] records the audio hash, source slips, crops and file hashes. A positive slip uses a later picture at the same soundtrack position. Listen and look separately. A perfect audio match can coexist with a missed consonant.

| Local model | Generated picture | Vocal and picture checks |
| --- | --- | --- |
| MiniMax H3 Ref2VA | 864 × 480 at 24 fps | The local Metal build encodes each vocal excerpt, holds the audio latent fixed and updates the picture over 20 steps. This is an experimental patch. Use the close push-in to judge the release of 速い and watch the first も in the wide pullback. |
| LongCat Video Avatar 1.6 | 640 × 368 at 25 fps | The eight-step Q8 render uses separate vocal and silence features for the two men. Check the two も closures and Jun's mouth during フー. Shots 31 and 33 are reframed to remove generated lettering. [See the uncropped take][harbor-uncropped] for the original framing, including the dancers' feet. |
| Wan 2.2 S2V | 576 × 320 at 16 fps | The 16-step MLX render uses vocal features for Makoto and null conditioning for Jun. Drop the three extra leading picture frames from this decoder before converting to 24 fps. Check the distortion near 2.5 seconds and the framing of Makoto's head in the final shot. |

These are individual takes with different native resolutions and generation settings. The comparison shows how each take handles the same song and blocking. The [Wan 3.0 guide](https://www.alibabacloud.com/help/en/model-studio/wan3-video-generation-guide) describes a hosted route. For that model, combine the cast and vocal as multimodal references. First-frame mode excludes reference audio.

[harbor-five]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/vocal-comparison/four-models/Harbor-Review.html
[harbor-assemble]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/vocal-comparison/four-models/assemble.py
[harbor-report]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/vocal-comparison/four-models/verified.json
[harbor-uncropped]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/vocal-comparison/four-models/Harbor-LongCat-Raw.mp4

[harbor-hd]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/vocal-comparison/hd-shots/Harbor-Review.html
[hd-run]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/vocal-comparison/hd-shots/render.zsh
[hd-meta]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/vocal-comparison/hd-shots/harbor-render.json
[continuous]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/vocal-comparison/Harbor-Vocal-Review.html
[compare]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/vocal-comparison/four-shots/Harbor-Vocal-Review.html
[submitted]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/vocal-comparison/Seedance-2.5-prompt.txt
[inputs]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/vocal-comparison/inputs.json
[run]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/vocal-comparison/run-ltx.sh

[still]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/Harbor-First.png
[wav]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/Harbor-Red-Vocal-8s.wav
[carrier]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/Harbor-Red-Reference-8s.mp4
[study]: ../output/inmu-king/sora-king/ReviewCut/Cast/reel86/checks/harbor-source/Harbor-Review.html
[master]: ../output/inmu-king/sora-king/ReviewCut/audio/Red.wav
[captions]: ../output/inmu-king/sora-king/ReviewCut/audio/Red.ja.srt
