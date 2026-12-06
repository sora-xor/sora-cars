import type { StorySceneId, StoryShot } from './story-scenes';
import { DELIVERY_THEME_TRACK, REI_THEME_TRACK, RETRY_CUE_TRACK } from './story-place-themes';

export type CutscenePhase = 'intro' | 'victory' | 'retry';
export type ScoreMood = 'warm' | 'tense' | 'tender' | 'urgent' | 'grief' | 'hope';
/** How the score reaches a beat: `fade` crossfades in under a second; `cut` switches within
 * a few hundredths of a second, for interruptions and decisive turns; `slow` lets the old
 * music go over about two and a half seconds and swells the next in over three, for
 * silences and intimate turns; `powerdown` kills the old music like a failing power supply. */
export type MusicTransition = 'fade' | 'cut' | 'slow' | 'powerdown';
/** A beat without a composition: the score falls silent until the next beat. */
const SILENCE = null;
export interface NarrativeBeat { level?: number; from: number; track: number | null; narrative: string; mood: ScoreMood; entryBeat: number; transition: MusicTransition; }
const T = { promise: 9, deadline: 10, harbor: 11, evidence: 12, crown: 13, prototype: 14,
  rain: 15, glass: 16, relay: 17, blackout: 18, rebuild: 19, home: 20, freedom: 21, dawn: 22, jun: 23, love: 24 };
/** The street-race chapters' own town themes (story-place-themes.ts). */
const P = { iroha: 100, kudan: 101, aizu: 102, canal: 103, nara: 104 };
/** Rei's own theme (In Her Own Hand) for her own moments; Carbon Copy Testimony keeps the documents. */
const REI = REI_THEME_TRACK;
const beat = (from: number, track: number | null, narrative: string, mood: ScoreMood, entryBeat = 0, transition: MusicTransition = 'fade'): NarrativeBeat => ({ from, track, narrative, mood, entryBeat, transition });
/** Deliberately spotted against the screenplay, zero-based dialogue positions.
 * Scene cuts alter instrumentation independently of these dramatic cue changes.
 * Entrances are quarter-note beats: 32 is the full statement, 64/96 the answer,
 * 128 the sparse middle, and 192 the lifted final answer. Reprises enter these
 * developed phrases so normal dialogue pacing does not only expose song intros. */
export const CUTSCENE_CUE_SHEETS: readonly { intro: readonly NarrativeBeat[]; victory: readonly NarrativeBeat[] }[] = [
  { intro: [beat(0, T.promise, 'The garage and the blank cassette', 'warm'), beat(3, T.deadline, 'The repayment deadline', 'tense', 0, 'cut'), beat(8, T.harbor, 'The crown reaches the harbor', 'tense'), beat(9, T.prototype, 'Ren offers airtime at Hakone', 'hope'), beat(14, T.rebuild, 'The weight of her father’s workshop', 'tender')],
    victory: [beat(0, T.promise, 'A small victory at the workshop', 'warm'), beat(3, T.harbor, 'A brother and an unfinished car', 'tender'), beat(6, T.evidence, 'The same crown on both notices', 'tense'), beat(8, T.promise, 'Save a song on side B', 'tender')] },
  { intro: [beat(0, T.harbor, 'The depot wakes the city', 'warm'), beat(3, T.deadline, 'People outside the redevelopment picture', 'tense'), beat(7, T.rain, 'A postcard about sleepless nights', 'tender'), beat(11, T.prototype, 'Repair the brakes first', 'hope')],
    victory: [beat(0, T.harbor, 'Warm coffee and the returned keys', 'warm'), beat(3, T.home, 'The shopkeepers find a voice', 'hope'), beat(6, REI, 'Rei names her own signature', 'tense', 32)] },
  { intro: [beat(0, T.evidence, 'A lift and a land purchase at the same branch', 'tense'), beat(4, REI, 'The quarterly lending target reaches Rei’s desk', 'tense'), beat(9, T.prototype, 'Yui reveals SORA X.O.R.', 'hope'), beat(12, T.rebuild, 'Her father’s borrowed vise, and asking for help', 'tender')],
    victory: [beat(0, T.prototype, 'The prototype leaves the desk', 'hope'), beat(2, T.deadline, 'Aki keeps the recovery key to herself', 'tense'), beat(4, T.evidence, 'Two names stay on the article', 'tense'), beat(6, T.glass, 'An invitation to a perfect workshop', 'tense'), beat(8, T.promise, 'An unfinished promise', 'tender')] },
  { intro: [beat(0, T.glass, 'Six lifts behind the glass', 'warm'), beat(4, T.crown, 'Exclusive rights and a master switch', 'tense'), beat(8, T.deadline, 'Toru remembers the factory closing', 'grief'), beat(12, T.glass, 'Aki signs for a boundary survey', 'warm'), beat(15, DELIVERY_THEME_TRACK, 'A promised bench and a tin of blue paint', 'warm', 32)],
    victory: [beat(0, T.freedom, 'Aki brings the workshop plan to the club', 'hope', 64), beat(3, T.prototype, 'One more working terminal', 'warm'), beat(6, T.promise, 'Two voices shaking at sunrise', 'tender', 64, 'slow'), beat(10, T.evidence, 'The survey puts the new bay inside the body shop', 'tense'), beat(12, T.rebuild, 'The panel beater lends the vise again', 'tender', 128), beat(16, SILENCE, 'Aki asks if she can close the paint tin', 'grief', 0, 'slow')] },
  { intro: [beat(0, T.prototype, 'Receipts, breakfast and a rainy forecast', 'warm'), beat(5, T.rain, 'Alone with the rain: move your chair closer', 'tender', 0, 'slow'), beat(8, T.rain, 'Admitting what they fear losing', 'grief'), beat(10, T.promise, 'I came looking for you', 'tender', 64), beat(12, T.rain, 'The long way home becomes a date', 'tender', 64)],
    victory: [beat(0, T.rain, 'One umbrella at the harbor', 'tender', 64), beat(4, T.promise, 'Almost saying it aloud', 'tender', 64), beat(5, T.glass, 'The sponsor’s call cuts him off', 'tense', 32, 'cut'), beat(8, T.deadline, 'Ren hides the shaking hands', 'grief')] },
  { intro: [beat(0, T.crown, 'The Council demands a public retraction', 'tense'), beat(4, T.glass, 'Cooperation on the Council’s terms', 'tense'), beat(7, T.evidence, 'The photograph cropped out its people', 'grief'), beat(10, REI, 'Rei shows whose applications she signed', 'tense', 64), beat(13, T.relay, 'Carry the originals separately', 'urgent', 32)],
    victory: [beat(0, T.home, 'Ask how people wish to be remembered', 'warm'), beat(3, T.evidence, 'Leave copies in two places', 'tense'), beat(5, T.glass, 'Celeste has Ren’s list of relay hosts', 'tense', 64, 'cut'), beat(8, T.blackout, 'The confession he still has not made', 'grief', 128)] },
  { intro: [beat(0, T.relay, 'The two a.m. tape is cued', 'urgent'), beat(4, T.promise, 'A promise to record side B', 'tender'), beat(5, T.evidence, 'The originals and the lost desk key', 'tense'), beat(9, T.relay, 'One recovery key and a fragile relay', 'urgent', 64), beat(11, T.rain, 'Ren asks for a ride home with Aki', 'tender', 128), beat(13, T.relay, 'Return together before the broadcast', 'urgent', 96)],
    victory: [
      beat(0, T.rain, 'Aki reaches for the car radio', 'tender', 64, 'cut'),
      { ...beat(1, T.rain, 'Aki turns it down and listens', 'tender', 64), level: .04 },
      beat(3, T.rain, 'Ren turns up the phrase his mother hums', 'tender', 64),
      beat(4, SILENCE, 'The relays lose power at two', 'grief', 0, 'powerdown'),
      beat(6, T.blackout, 'Ren admits handing over the list', 'tense', 0, 'slow'),
      beat(10, T.blackout, 'Aki asks him to leave', 'grief'), beat(12, T.evidence, 'The records survived the shutdown', 'tense'),
      beat(13, T.blackout, 'Side B stays blank tonight', 'grief', 128),
    ] },
  { intro: [beat(0, T.blackout, 'Can a broken night be repaired', 'grief'), beat(2, T.rebuild, 'Her father’s notebook of people to thank', 'tender', 128, 'slow'), beat(6, T.rebuild, 'Aki finally asks for help', 'hope'), beat(8, T.freedom, 'Aki gives up the recovery key she kept', 'hope', 32), beat(11, T.evidence, 'Ren waits outside and tells the truth', 'tense'), beat(14, T.home, 'Ask for help in SORA’s name', 'hope')],
    victory: [beat(0, T.evidence, 'Ren’s public admission', 'tense', 32), beat(3, T.rebuild, 'Borrowed tools and shared responsibility', 'hope', 32), beat(4, T.prototype, 'Separate terminals, surviving records', 'hope', 96), beat(7, T.promise, 'Tomorrow’s work starts at eight', 'tender', 64), beat(9, T.jun, 'Jun plays the first note on borrowed power', 'hope'), beat(10, SILENCE, 'Ren’s mother asks about the lacquer shop in Aizu', 'grief', 0, 'slow'), beat(12, T.rebuild, 'She remembers his childhood bowl', 'tender', 128), beat(14, T.home, 'She chooses to speak to her bank herself', 'hope', 64)] },
  { intro: [beat(0, T.harbor, 'A rota that gets Daichi home', 'warm'), beat(3, T.evidence, 'Names checked and addresses covered', 'warm'), beat(5, T.prototype, 'A better plan in somebody else’s handwriting', 'hope', 64), beat(8, T.home, 'Learning to keep smaller promises', 'tender', 64), beat(12, T.home, 'Handing the next leg to other drivers', 'hope')],
    victory: [beat(0, T.home, 'Signed handoffs beside the toolboxes', 'hope'), beat(3, T.prototype, 'Room for people to say no', 'warm'), beat(5, T.evidence, 'The public hearing has a date', 'hope'), beat(6, T.home, 'Keep the uncomfortable correction visible', 'tender'), beat(9, T.rain, 'Coffee after the show', 'tender', 64)] },
  { intro: [beat(0, T.glass, 'The key offered before the answer', 'tense', 64), beat(2, T.crown, 'The Council decides above her', 'tense'), beat(5, T.rebuild, 'Remembering the guarded workshop key', 'tender', 128), beat(8, T.freedom, 'Aki returns the key', 'hope', 192, 'cut'), beat(10, T.relay, 'The hearing’s line is cut; spare transmitters arrive', 'urgent', 64, 'cut'), beat(13, T.freedom, 'The last race before the public hearing', 'hope', 96)],
    victory: [beat(0, T.home, 'The drivers bring their two delivery slips', 'hope', 64), beat(1, T.evidence, 'Rei reads the mileage and the receiving time', 'tense', 64), beat(3, T.jun, 'Jun sets the microphone for the younger brother', 'hope', 32), beat(5, DELIVERY_THEME_TRACK, 'The brother tells the hearing about breakfast', 'tender', 64), beat(6, T.rebuild, 'Toru remembers his father paying for fuel', 'tender', 128), beat(9, T.dawn, 'Toru offers to bring his terms to the harbor meet', 'urgent', 32)] },
  { intro: [beat(0, T.evidence, 'Toru lists his purchase options', 'tense'), beat(1, T.home, 'Aki gets the bank’s letter before the race', 'warm', 96), beat(2, T.dawn, 'The challenge spoken before everyone', 'urgent', 32), beat(6, T.crown, 'The Council’s other contracts remain', 'tense'), beat(8, T.dawn, 'Leave a line back out of the corner', 'urgent', 64), beat(11, T.promise, 'Ren leaves the microphone for the grid', 'tender', 96), beat(13, T.dawn, 'To the final grid', 'urgent', 192)],
    victory: [beat(0, T.dawn, 'Aki returns ahead of Toru', 'hope', 192), beat(2, REI, 'Rei checks Toru’s signed release', 'hope', 96), beat(3, T.freedom, 'Local investors suspend the harbor project', 'hope', 192), beat(4, T.crown, 'The next city still faces the Council', 'tense', 0, 'cut'), beat(5, T.home, 'Aki counts the vans booked for Monday', 'warm', 96), beat(7, DELIVERY_THEME_TRACK, 'Two bowls can go back on the table', 'warm', 192), beat(8, T.rain, 'The harbor is quiet enough to talk', 'tender', 64, 'slow')] },
  { intro: [beat(0, T.rebuild, 'An open workshop and an invitation for tea', 'warm', 64), beat(3, T.home, 'A workshop that works when she is away', 'hope', 64), beat(7, T.jun, 'Jun finishes his abandoned song', 'hope', 64), beat(9, T.promise, 'The cassette is hers to choose', 'tender', 192), beat(12, T.home, 'Invitations from the next towns', 'hope', 192)],
    victory: [beat(0, T.home, 'A final podium and breakfast from his brother', 'warm', 192), beat(2, T.prototype, 'SORA X.O.R. outgrows the desk', 'hope', 192), beat(3, T.jun, 'Jun’s recorded premiere reaches Nikko', 'hope', 192), beat(5, SILENCE, 'Ren leaves silence after the song, and Aki fills it', 'tender', 0, 'slow'), beat(6, T.love, 'Ren answers: I love you too', 'tender', 0, 'slow'), beat(7, T.love, 'Their first kiss stays off the air', 'tender'), beat(10, T.love, 'Press record: the rest can wait until breakfast', 'warm')] },
  // The street-race chapters, by chapter id (12-16); play order is in story-campaign.ts.
  { intro: [beat(0, P.iroha, 'An invitation to the forty-eight turns', 'warm'), beat(2, T.prototype, 'A teahouse that refused the crown', 'hope', 64), beat(4, T.relay, 'A borrowed relay with no owner’s name', 'tense'), beat(7, P.iroha, 'Twenty letters up the mountain', 'hope', 64), beat(10, P.iroha, 'Take the terminal to the top', 'hope', 192)],
    victory: [beat(0, P.iroha, 'The teahouse reads the repair instructions', 'warm', 64), beat(2, T.home, 'Parcels for papers: the Nikko club joins the relay', 'hope', 64), beat(5, T.promise, 'Ren almost says it at the overlook', 'tender', 0, 'slow'), beat(8, T.promise, 'A dawn promise, kept for later', 'tender', 64), beat(9, P.iroha, 'Forty-eight turns to fetch a wrench', 'warm', 128)] },
  { intro: [beat(0, P.kudan, 'SORA Radio before dawn in Kudan', 'warm'), beat(2, T.evidence, 'Print it without the crown’s name', 'tense'), beat(5, T.evidence, 'The empty lot sale raises the body shop appraisal', 'tense', 64), beat(8, P.kudan, 'Three hundred copies by dawn', 'hope', 64), beat(10, T.glass, 'Ren hands the microphone away', 'tense', 0, 'cut'), beat(13, P.kudan, 'From the great torii to sunrise', 'urgent', 192)],
    victory: [beat(0, P.kudan, 'The first trains carry the article away', 'hope', 192), beat(2, T.evidence, 'Afraid, not regretful', 'tender', 64), beat(5, T.crown, 'The Council summons the crew', 'tense', 0, 'cut'), beat(7, T.deadline, 'Another time, again', 'grief', 64), beat(10, P.kudan, 'Vacuum tubes on the way home', 'warm', 128)] },
  { intro: [beat(0, P.aizu, 'The workshop where the collectors knocked', 'tense'), beat(4, T.blackout, 'A relay-shaped outline in the dust', 'grief', 128, 'slow'), beat(6, T.evidence, 'Ren names what he did', 'tense', 32), beat(8, P.aizu, 'Not running, not yet forgiven', 'tender', 64), beat(11, P.aizu, 'Drive as if repaying something', 'hope', 192)],
    victory: [beat(0, P.aizu, 'The hill where they believed the castle had fallen', 'grief', 128, 'slow'), beat(2, T.blackout, 'Aki’s own night of smoke', 'grief', 128), beat(3, P.aizu, 'Corrections will come back in red', 'tender', 64), beat(4, T.prototype, 'Relays that belong to their hosts', 'hope', 64), beat(5, T.rain, 'Taking turns driving home', 'tender', 64, 'slow'), beat(8, T.home, 'Daichi hands on the next leg', 'hope', 96)] },
  { intro: [beat(0, T.crown, 'A purchase offer on a Gion townhouse', 'tense'), beat(2, P.canal, 'This house is not for sale', 'warm'), beat(4, P.canal, 'A city that made its own power', 'hope', 64), beat(7, P.canal, 'Thirteen kilometres around Kyoto', 'warm', 96), beat(9, P.canal, 'Once around the city', 'hope', 192)],
    victory: [beat(0, P.canal, 'Copies of the notices, names covered', 'warm', 128), beat(1, T.evidence, 'Kyoto offers beside Yokohama loan calls', 'tense', 64), beat(2, T.prototype, 'The owner’s name on the case', 'hope', 96), beat(3, T.rain, 'Outside the riverbank spacing', 'tender', 64, 'slow'), beat(7, T.jun, 'A call from Jun’s old drummer', 'tender', 128)] },
  { intro: [beat(0, P.nara, 'A deer reads the mail', 'warm'), beat(3, T.jun, 'The night Jun left the band', 'grief', 128, 'slow'), beat(5, T.rebuild, 'Jun asks for help', 'tender', 128), beat(6, T.jun, 'Help me write the rest', 'tender', 64), beat(9, P.nara, 'A blade of grass, a handful of earth', 'hope', 64), beat(11, P.nara, 'To the top of Wakakusa-yama', 'hope', 192)],
    victory: [beat(0, T.jun, 'The unfinished song and four new bars', 'hope', 32), beat(1, P.nara, 'A home for every light', 'warm', 128), beat(2, P.nara, 'Asking Jun before the photograph', 'tender', 64), beat(4, REI, 'Rei will begin with her own signature', 'tense', 128), beat(6, T.jun, 'Jun will stay beside the stage', 'hope', 96), beat(8, T.home, 'Home to prepare the hearing', 'hope', 96)] },
  { intro: [beat(0, DELIVERY_THEME_TRACK, 'Two breakfast bowls at the depot', 'warm', 32), beat(3, T.deadline, 'The proposed round needs another page', 'tense', 64), beat(6, DELIVERY_THEME_TRACK, 'Zero the trip meter and load the bread', 'warm', 64)],
    victory: [beat(0, T.evidence, 'The signed carbon for tomorrow’s hearing', 'tense', 64), beat(3, SILENCE, 'Both bowls have already been washed', 'grief', 0, 'cut'), beat(4, DELIVERY_THEME_TRACK, 'His brother saved the end of the omelette', 'tender', 128, 'slow'), beat(6, DELIVERY_THEME_TRACK, 'Daichi will cook breakfast tomorrow', 'warm')] },
];
export interface MusicArrangement {
  id: string; gains: readonly [number, number, number, number, number]; cutoff: number; width: number; pan: number;
}
export interface CutsceneMusicCue {
  key: string; chapter: number; phase: CutscenePhase; scene: StorySceneId; shot: StoryShot;
  /** `null` is a deliberate silence. */
  track: number | null; narrative: string; mood: ScoreMood; entryBeat: number; transition: MusicTransition; arrangement: MusicArrangement;
}
const CAMERA_MIX: Record<StoryShot, { gains: MusicArrangement['gains']; cutoff: number; width: number; pan: number }> = {
  wide: { gains: [.9, .78, .8, .9, .75], cutoff: 6200, width: .7, pan: 0 },
  left: { gains: [.62, 1, .28, .83, .28], cutoff: 3900, width: .32, pan: -.13 },
  right: { gains: [.75, .54, .9, .72, .45], cutoff: 5000, width: .5, pan: .13 },
  detail: { gains: [.32, .34, 1.12, 1, .13], cutoff: 2900, width: .82, pan: 0 },
};
const MOOD_MIX: Record<ScoreMood, readonly [number, number, number, number, number]> = {
  warm: [1, 1, 1, 1, .8], tense: [1.15, .7, 1.1, .85, .9], tender: [.7, 1, .68, 1.16, .35],
  urgent: [1.15, .95, 1.1, .65, 1.25], grief: [.65, .7, .4, 1.1, .1], hope: [1, 1.12, 1.08, 1, 1],
};
const SCENE_COLOR: Record<StorySceneId, number> = { garage: .85, ledger: .68, radio: 1, boardroom: .73, office: .78, community: 1.12, harbor: .93, sunrise: 1.2,
  iroha: 1.08, kudan: .88, aizu: .8, gion: .95, nara: 1.02 };
/** `chapter` is the chapter's stable id (the cue sheets are in id order), not its place in play order. */
export function resolveCutsceneCue(chapter: number, phase: CutscenePhase, line: number, frame: { scene: StorySceneId; shot: StoryShot }): CutsceneMusicCue {
  const sheet = CUTSCENE_CUE_SHEETS[chapter];
  if (!sheet || !Number.isInteger(line) || line < 0) throw new RangeError('Unknown cutscene music position');
  const beats = phase === 'retry' ? [beat(0, RETRY_CUE_TRACK, 'Take a breath and find the road home', 'tender')] : sheet[phase];
  const current = [...beats].reverse().find(value => value.from <= line)!;
  const camera = CAMERA_MIX[frame.shot], mood = MOOD_MIX[current.mood];
  return { key: `${chapter}:${phase}:${current.from}:${frame.scene}:${frame.shot}`, chapter, phase, ...frame,
    track: current.track, narrative: current.narrative, mood: current.mood, entryBeat: current.entryBeat, transition: current.transition,
    arrangement: { id: [current.mood, frame.scene, frame.shot, current.level].filter(value => value !== undefined).join(':'),
      gains: camera.gains.map((value, index) => value * mood[index]! * (current.level ?? 1)) as unknown as MusicArrangement['gains'],
      cutoff: camera.cutoff * SCENE_COLOR[frame.scene], width: camera.width, pan: camera.pan } };
}
/** A screen's own music, addressed like a scene so the music state names it and leaving the
 * screen (GameAudio.endCutscene) hands the next view the same performance. */
export function menuMusicCue(track: number, narrative: string): CutsceneMusicCue {
  return { key: `menu:${track}`, chapter: -1, phase: 'intro', scene: 'radio', shot: 'wide', track, narrative, mood: 'warm', entryBeat: 0, transition: 'slow',
    arrangement: { id: 'menu', gains: [1, 1, 1, 1, 1], cutoff: 8800, width: .55, pan: 0 } };
}
