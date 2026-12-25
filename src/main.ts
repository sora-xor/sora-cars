// First, so every loader below reads SoraFS files larger than one 8 MiB gateway response.
import './site-fetch';
import './game/three/driving-assets';
import { assetDownloadProgress } from './asset-downloads';
import { MUSIC_LIBRARY } from './game/music-score';
import { resolveCutsceneCue } from './game/music-cues';
import { resolveStoryShot } from './game/story-scenes';
import { RACE_RULES_HASH, arcadeEnvironmentAt, environmentContacts } from './game/environment';
import { setEnvironmentContacts, type EnvironmentContact } from './game/environment-events';
import './style.css';
import './ui/story.css';
import './ui/story-workshop.css';
import './ui/scene-preparation.css';
import './ui/music-store.css';
import './ui/tech-garage.css';
import './ui/car-builder.css';
import { MusicStore } from './ui/music-store';
import { readSceneReadiness, sceneDownloadMarkup, ScenePreparationCover, updateSceneDownloadProgress } from './ui/scene-preparation';
import { circuitCardMarkup, loadingCoverArt, resultArtMarkup } from './ui/screen-art';
import './ui/screen-art.css';
import { CONTROL as C, LIVERIES, RULES, TRACKS } from './game/rules';
import { RaceMusic } from './game/race-music';
import { applyReplayDnf, botControl, copyRace, createRace, raceFinished, rankCars, stepRace, type RaceState } from './game/engine';
import { GARAGE_RULES, isGarageReplay, localReplayState, validateLocalReplay, type LocalReplay } from './game/garage-replay';
import { garageBotControl } from './game/garage-ai';
import { nextPracticeStep, pitBriefing } from './game/story-pit';
import { driveTuningFeedback, newRunStats, watchingPlayer } from './game/garage-feedback';
import { PRACTICE_SECTORS } from './game/practice-sectors';
import { practiceResult, tuningUsage } from './ui/garage-results';
import { PRACTICE_FIELDS, applyAward, garageTune, practiceField, practicePrizes, previousPracticeField, raceAward, readGarage, type FieldId, type GarageSave, type RaceAward, type Rival } from './game/garage-tech';
import { STOCK_TUNE, inWake, isStockTune, stepTunedRace, type CarTune } from './game/tuned-engine';
import { TechGarage, garageSummary, yen } from './ui/tech-garage';
import { RaceRenderer, formatTime, type ReplayCamera } from './game/renderer';
import { cameraLabel, nextCamera } from './ui/race-camera';
import { RacePresentation, blendRace, raceResultPlaces } from './game/presentation';
import { practiceProbeSeed, probe } from './game/input-probe';
import { InputTimeline } from './game/input-timeline';
import { MAX_FRAME_SECONDS, TICK_SECONDS, drawDue, nextDrawTime, tickBlend, tickDue } from './game/race-clock';
import { getPicture, setPicture, type Picture } from './game/three/graphics';
import { GameAudio } from './game/audio';
import { CHAPTERS, RETRY_SCENE, migrateStoryProgress, storyObjective, storyObjectiveMet, storyProgress, storyStreetGrid, completeStoryChapter, type Dialogue } from './game/story';
import { storyMenu, CutscenePlayer, type CutsceneOptions } from './ui/story';
import { storyWorkshopRoute } from './game/story-workshop';
import { ProofWorkshop } from './ui/proofs';
import { FinalizedProvingPanel } from './ui/finalized-prover';
import { japaneseInterface, japaneseError } from './ui/language';
import { ClubGarage } from './ui/garage';
import { releaseClubCatalog, releaseMusicCatalog, mergeNftCatalogs } from './chain/catalog';
import { RaceChainClient } from './chain/client';
import { releaseNetworkId, TAIRA_MLKEM_RELAY, TAIRA_TORII_URL } from './chain/taira';
import { stockRelease } from './chain/stock-release';
import { LiveRacingPanel } from './ui/live';
import { loadStockRaces, multiplayerHome, multiplayerLobby, raceForXorButton } from './ui/multiplayer';
import type { Deployment, EntryHint } from 'virtual:sora-cars-stock-entry';
import { tournamentScreen } from './ui/tournament';
import { stockRequestDialog } from './ui/stock-request';
import type { RaceSpectator } from './network/spectator';
import type { MultiplayerRaceController } from './network/controller';
import QRCode from 'qrcode';
import { StreetPractice, downloadStreetReplay, type StreetStoryResult } from './ui/street-practice';
import { DRIVE_RULES, type DriveEvent, type DriveRace } from './game/drive/race';
import { DriveAI } from './game/drive/ai';
import { PRACTICE_NAMES, garageDrivers, garageRace } from './game/garage-grid';
import { RaceFeedTracker, storyFeedGoal } from './game/drive/standings';
import { GamepadRumble, SILENT, carRumble, strongest, type Rumble } from './game/drive/rumble';
import { BUTTON_MASK, combineControls, isAnalogSteering, sampleGamepad } from './game/drive/controls';
import { arcadeCourse, arcadeDriveEnvironmentAt, arcadeDriveRace, localArcadeCourse } from './game/drive/setup';
import type { DriveCourse } from './game/drive/course';
import { driveBrokenObjects, driveContacts, isDriveReplay, startDriveReplay, syncDriveState } from './game/drive/arcade';
import { drivePhysics } from './game/drive/mode';
import { decodeStreetReplay, encodeStreetReplay, STREET_REPLAY_TYPE, MAX_STREET_REPLAY_BYTES, type StreetReplay } from './game/street/replay';
import { STREET_ROUTES } from './game/street/assets';
import { BODIES, PAINTS, bodyInfo, liveryPaint, paintInfo, practiceCars, readCarBuild, stockBuild, storedCarBuild, storyCar, type CarBuild } from './game/car-builds';
import { CarBuilder } from './ui/car-builder';
import { DELIVERY_ROUTE } from './game/street/harbor-delivery';
import { streetRouteStyle } from './game/street/routes';

type View = 'soundtrack' | 'street' | 'home' | 'prove' | 'proofs' | 'story' | 'cutscene' | 'pit' | 'garage' | 'custom' | 'tuning' | 'shop' | 'lobby' | 'tournament' | 'room' | 'history' | 'settings' | 'race' | 'results';
const base = import.meta.env.BASE_URL;
const flag = `${base}assets/sora-flag.png`;
const escape = (v: unknown) => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const names = [...PRACTICE_NAMES];
const prefsKey = 'sora-cars:prefs:v1', historyKey = 'sora-cars:history:v1';
function storageRead<T>(key: string, fallback: T): T { try { const s = localStorage.getItem(key); return s ? JSON.parse(s) as T : fallback; } catch { return fallback; } }
const storyKey = 'sora-cars:story:sky-1986', storyOrderKey = 'sora-cars:story:order';
/** Progress counts chapters cleared in play order. A save from the twelve-chapter campaign resumes at
 * its next chapter's new place; the street-race chapters woven in before it stay open to play. */
function loadStoryProgress(): number {
  const saved = storyProgress(storageRead(storyKey, 0));
  const order = storageRead(storyOrderKey, 1);
  if (order >= 3) return saved;
  const migrated = migrateStoryProgress(saved, order);
  try { localStorage.setItem(storyKey, JSON.stringify(migrated)); localStorage.setItem(storyOrderKey, '3'); } catch { /* Offline story remains playable. */ }
  return migrated;
}
function saveStoryProgress(): void { try { localStorage.setItem(storyKey, JSON.stringify(unlockedChapter)); localStorage.setItem(storyOrderKey, '3'); } catch { /* Offline story remains playable. */ } }
let unlockedChapter = loadStoryProgress(), storyRun: number | null = null;
let storyResult: number | null = null;
/** The last street-race chapter's finishing order, for its results view. */
let storyStreet: StreetStoryResult | null = null;
const prefs = storageRead(prefsKey, { car: 0, track: 0, music: 30, effects: 35, torii: TAIRA_TORII_URL, field: 'club' as FieldId, rumble: true as boolean | undefined });
let carId = LIVERIES[prefs.car] ? prefs.car : 0, trackId = TRACKS[prefs.track] ? prefs.track : 0;
// The player's car as built in the garage (car-builds.ts): local races draw it, live races announce it to every racer.
const carBuildKey = 'sora-cars:car-build:v1';
let carBuild = readCarBuild(storageRead<unknown>(carBuildKey, null), carId);
/** Each grid slot's car in the current local race or replay (null for a slot that raced without one). Live and spectated
 * races take theirs from the signed packets each racer announces (drawnBuilds). */
let raceBuilds: (CarBuild | null)[] | null = null;
/** `?cars=stock` races every car as the factory hachiroku again, for comparison (docs/period-cars.md). */
const stockCars = new URLSearchParams(location.search).get('cars') === 'stock';
let view: View = 'home', previousView: View = 'home', paused = false, currentRace = createRace(trackId, 8), playerSlot = 6;
let skins = currentRace.cars.map(c => c.slot % 6), raceNames = [...names], inputs: number[][] = [];
let countdown = 3, lastCountdown = 4, accumulated = 0, elapsed = 0, lastTime = performance.now(), replay: LocalReplay | null = null;
// Garage races: per-slot tunes and drivers. Null tunes means the unchanged RaceV1 circuit.
const garageKey = 'sora-cars:garage:v1';
let garageSave = readGarage(storageRead<unknown>(garageKey, null));
let raceTunes: CarTune[] | null = null, raceRivals: (Rival | null)[] = [], raceField: FieldId | null = null;
// Local practice and story races run on the rigid-body driving model; RaceV1 stays for live races and old replays.
let driveRace: DriveRace | null = null, driveAI: DriveAI | null = null, driveTunes: CarTune[] = [];
let practiceProbeDriver = false;
/** The HUD's gaps, place changes, final-lap banner and story goal for the local race (drive/standings.ts). */
let raceFeed: RaceFeedTracker | null = null;
/** Crash events since the last drawn frame, for sparks and flying panels. */
let driveEvents: DriveEvent[] = [];
/** After the player's car is wrecked, the rest of the field races to the flag. */
let wreckFinish = false;
let raceStats = newRunStats(), lastAward: RaceAward | null = null;
const selectedField = (): FieldId => garageSave.stock || !garageSave.fields.includes(prefs.field) ? 'club' : prefs.field;
/** Settings -> Picture: the three race pictures (src/game/three/graphics.ts). */
const pictureChoices: readonly { id: Picture; en: string; ja: string; description: string }[] = [
  { id: 'real', en: 'REAL', ja: '実写', description: 'Detailed 3D streets in the story’s hand-drawn style, with light shafts and automatic HDR where supported. / <span lang="ja">物語の手描きのタッチで描く、光の差す精細な3Dの街並み。対応環境では自動でHDR表示になります。</span>' },
  { id: 'pixel', en: 'PIXEL', ja: 'ピクセル', description: 'Finishes the detailed 3D race as hand-drawn pixel art: one art grid and the cutscene colour palette. / <span lang="ja">精細な3Dレースを、カットシーンと同じ色の手描きドット絵に仕上げます。</span>' },
  { id: 'clean', en: 'CLEAN', ja: 'クリーン', description: 'The detailed 3D race with no finish, at display resolution. / <span lang="ja">仕上げをかけない、精細な3Dレースです。</span>' },
];
const pictureDescription = (picture: Picture): string => pictureChoices.find(choice => choice.id === picture)!.description;
let raceCamera: ReplayCamera = 'chase';
let replaySpeed = 1, resultSaved = false, manualClock = false, gamepadActive = false, controls = 0;
let lastRenderTime = 0;
let localScenePreparing = false, scenePreparationError = '';
let lastSoundTick = -1, lastSoundContactTick = -1;
let networkRace: MultiplayerRaceController | null = null, predictedRace: RaceState | null = null;
let spectator: RaceSpectator | null = null;
const keys = new Set<string>(), touch = new Set<string>();
/** The held keys with their event times, read tick by tick by local races (input-timeline.ts); `clock` is the race loop's
 * time (ms): the animation frame's, or the manual clock's under window.advanceTime. */
const input = new InputTimeline();
let clock = 0;
/** The local race's state one tick before currentRace: the picture is drawn between the two at the present moment. */
let previousTick: RaceState | null = null;
/** A key or touch event's time on the race loop's clock. Under the manual clock every event happens at its current time. */
function eventTime(event?: Event): number {
  if (manualClock) return clock;
  const now = performance.now(), stamp = event?.timeStamp ?? now;
  return Number.isFinite(stamp) && stamp > 0 && stamp <= now + 50 ? stamp : now;
}
/** The gamepad's controls as of the last frame: key and touch events record their change with these, so they never
 * read the gamepad themselves (and a page that may not use gamepads only fails where races always read it). */
let padSample = sampleGamepad();
function analogSteering(): boolean {
  return view === 'street' ? street.analogSteering
    : view === 'race' && !networkRace && !replay && driveRace !== null
      && driveRace.steeringSlot === playerSlot && isAnalogSteering(driveRace.steeringVersion);
}
/** Record the held controls after a key, touch, focus or view change. */
function syncInput(event?: Event): void { input.set(combineControls(keyControls(), padSample, analogSteering()), eventTime(event)); }
/** Set by resuming a paused local race: its next frame races nothing and the keys' timeline starts there. */
let resumed = false;
const drivingKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyX']);
const audio = new GameAudio(); audio.musicEnabled = true; audio.setVolumes(prefs.music / 100, prefs.effects / 100); audio.setTrack(trackId);
// OST: the course song cut for the race (GO on the downbeat, last-lap finale, a landing for the placing) and each screen's own song.
const raceMusic = new RaceMusic(audio, () => ({ view, trackId, preparing: localScenePreparing, countdown, replay: replay !== null, live: networkRace !== null || spectator !== null,
  race: currentRace, player: playerSlot, lapMm: () => drawnCourse().lapLength * 1000, laps: drawnCourse().laps }));
function unlockAudio(): void {
  if (audio.context?.state !== 'running') void audio.unlock().catch(() => { /* Retry on the next user gesture. */ });
}
// Play immediately where allowed; browser autoplay restrictions may require a gesture.
unlockAudio();
window.addEventListener('pointerup', unlockAudio, { capture: true });
window.addEventListener('click', unlockAudio, { capture: true });
window.addEventListener('keydown', unlockAudio, { capture: true });
let chain = makeChain();
const root = document.querySelector<HTMLElement>('#app')!;
root.innerHTML = `<canvas id="race-canvas" aria-label="Live arcade racing view"></canvas>
  <div class="world-shade"></div><div class="paper-grain"></div>
  <header class="header"><button class="brand" data-action="home" aria-label="SORA CARS home"><img src="${flag}" alt="SORA flag"><span>SORA<span class="brand-cars"> CARS</span></span></button>
  <nav aria-label="Main navigation"><button data-action="lobby">対戦 <span lang="en">MULTIPLAYER</span></button><button data-action="garage">車庫 <span lang="en">GARAGE</span></button><button data-action="story">物語 <span lang="en">STORY</span></button><button data-action="soundtrack">音楽 <span lang="en">MUSIC</span></button><button data-action="history">記録 <span lang="en">RECORDS</span></button><button data-action="proofs">証明 <span lang="en">PROOFS</span></button></nav>
  <div class="header-tools"><button class="sound-button" data-action="music" aria-label="Turn music off">♫ <span>MUSIC ON</span></button><button class="wallet-button" data-action="wallet">CONNECT WALLET <span>↗</span></button></div></header>
  <section id="screen" aria-live="polite"></section>
  <footer class="footer"><span class="network"><i></i> SORA NEXUS <b>${stockRelease.label}</b></span><span class="footer-center">THE ROAD IS YOURS. <span lang="ja">自由に走れ。</span></span><button data-action="settings" aria-label="Open settings">SETTINGS <span>⚙</span></button></footer>
  <div id="race-tools" hidden>
    <button type="button" data-action="race-camera" aria-keyshortcuts="C" hidden>
      <svg viewBox="0 0 24 20" width="18" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="1.5" y="3.5" width="14" height="13" rx="2"/><path d="M15.5 8 22 4v12l-6.5-4Z"/></svg>
      <kbd aria-hidden="true">C</kbd>
    </button>
    <button data-action="pause" aria-label="Pause race">Ⅱ</button><button data-action="music" aria-label="Toggle music">♫</button>
  </div>
  <div id="touch-controls" hidden><div class="steer-buttons"><button data-control="left" aria-label="Steer left">◀</button><button data-control="right" aria-label="Steer right">▶</button></div><div class="pedal-buttons"><button data-control="drift" class="drift-button">DRIFT</button><button data-control="boost" class="boost-button">TURBO</button><button data-control="brake" class="brake-button">BRAKE</button><button data-control="throttle" class="gas-button">GAS</button></div></div>
  <div id="toast" role="status"></div><dialog id="dialog"><div id="dialog-body"></div></dialog>`;
const screen = document.querySelector<HTMLElement>('#screen')!, canvas = document.querySelector<HTMLCanvasElement>('#race-canvas')!;
const cameraButton = root.querySelector<HTMLButtonElement>('[data-action="race-camera"]')!;
const sceneCover = new ScenePreparationCover(root);
const cutscene = new CutscenePlayer(screen);
const proofWorkshop = new ProofWorkshop(screen);
const nativeProof = new FinalizedProvingPanel(screen);
const presentation = new RacePresentation();
const renderer = new RaceRenderer(canvas), dialog = document.querySelector<HTMLDialogElement>('#dialog')!;
const observer = new ResizeObserver(() => view === 'street' ? street.resize() : renderer.resize()); observer.observe(canvas);
// A window moved between displays changes the device pixel ratio but not the canvas's CSS size, which is all the
// observer sees: a media query on the current ratio, re-armed on each change, resizes the backing store then too.
const watchPixelRatio = (): void => {
  matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`).addEventListener('change', () => {
    if (view === 'street') street.resize(); else renderer.resize();
    watchPixelRatio();
  }, { once: true });
};
watchPixelRatio();
const live = new LiveRacingPanel({
  client: () => chain, screen, showRoom: () => setView('room'), showDialog, notify: toast,
  carId: () => carId, appearance: () => garage.appearance, build: () => stockCars ? undefined : playerRaceBuild(), input: () => view === 'race' && !paused ? playerControls() : 0,
  begin: (controller, names, colors, slot) => {
    spectator?.close(); spectator = null; networkRace = controller; replay = null; currentRace = controller.state; predictedRace = controller.predictedState;
    driveRace = null; driveAI = null; driveEvents = [];
    trackId = currentRace.trackId; raceNames = names; skins = colors; playerSlot = slot; countdown = -1; raceBuilds = null;
    resultSaved = false; audio.setTrack(trackId); void audio.unlock(); setView('race');
  },
  state: (authoritative, predicted) => { currentRace = authoritative; predictedRace = predicted; },
  status: (phase, reason) => {
    if (!['racing', 'waiting'].includes(phase)) audio.stopDrive();
    const status = document.querySelector<HTMLElement>('#peer-status');
    if (status) { status.dataset.phase = phase; status.textContent = reason; japaneseInterface(status); }
  },
  finished: () => finishSession(),
  spectate: (feed, names, colors) => {
    networkRace = null; spectator = feed; replay = null; currentRace = feed.state; predictedRace = null;
    driveRace = null; driveAI = null; driveEvents = [];
    trackId = currentRace.trackId; raceNames = names; skins = colors; playerSlot = 0; countdown = -1; raceBuilds = null;
    resultSaved = true; audio.setTrack(trackId); setView('race');
  },
});

const garage = new ClubGarage({ client: () => chain, screen, active: () => view === 'shop', showDialog, closeDialog: () => dialog.close(), notify: toast });
function saveGarage(next: GarageSave): void {
  garageSave = next;
  try { localStorage.setItem(garageKey, JSON.stringify(next)); } catch { toast('保存領域がいっぱいです。進行はこのページを閉じるまで保たれます。 / Storage is full; garage progress lasts until this page closes.'); }
}
// The tech tree page, and the pre-race garage between a story chapter's cutscenes and its race.
const builder = new CarBuilder({ screen, active: () => view === 'custom', build: () => carBuild,
  commit: build => { saveCarBuild(build); if (view === 'garage') renderScreen(); } });
const tuning = new TechGarage({ screen, active: () => view === 'tuning' || view === 'pit', notify: toast, save: () => garageSave, commit: saveGarage,
  track: () => trackId, field: selectedField, setField: field => { prefs.field = field; savePrefs(); }, chapter: () => view === 'pit' ? storyRun : null });
const records = new MusicStore({ client: () => chain, screen, active: () => view === 'soundtrack', showDialog, closeDialog: () => dialog.close(), notify: toast });
const streetHistoryKey = 'sora-cars:street-history';
function getStreetHistory(): StreetReplay[] {
  try {
    const text = localStorage.getItem(streetHistoryKey); if (!text || text.length > 3_000_000) return [];
    const rows: unknown = JSON.parse(text); if (!Array.isArray(rows) || rows.length > 5) return [];
    return rows.flatMap(row => { try { return typeof row === 'string' ? [decodeStreetReplay(row)] : []; } catch { return []; } });
  } catch { return []; }
}
function syncCameraButton(): void {
  cameraButton.hidden = view === 'street' ? !street.activeInput : view !== 'race' || !!replay || paused;
  if (cameraButton.hidden) return;
  const camera = view === 'street' ? street.camera : raceCamera;
  cameraButton.dataset.camera = camera;
  cameraButton.title = `視点切替 / Switch camera (C) · ${cameraLabel(camera)} → ${cameraLabel(nextCamera(camera, false))}`;
  cameraButton.setAttribute('aria-label', cameraButton.title);
}
function syncStreetTools(): void {
  if (view !== 'street') return;
  syncCameraButton();
  document.querySelector<HTMLElement>('#race-tools')!.hidden = !['countdown', 'driving', 'paused'].includes(street.phase);
  document.querySelector<HTMLElement>('#touch-controls')!.hidden = !street.activeInput;
  if (street.activeInput) return;
  touch.clear(); syncInput(); document.querySelectorAll('[data-control].pressed').forEach(button => button.classList.remove('pressed'));
}
/** The street route last opened; the hash route and the practice screen follow it. */
let streetRoute = 'tokyo-1986';
const streetEntry = () => `<button class="street-entry" data-action="street-select">1986 街道・${STREET_ROUTES.map(route => streetRouteStyle(route.id).place.ja).join('・')} <small lang="en">STREET RUNS · ${STREET_ROUTES.map(route => streetRouteStyle(route.id).place.en).join(' · ')} →</small></button>`;
const streetRouteFromHash = (route: string) => STREET_ROUTES.find(item => route === `street/${item.id}`)?.id ?? null;
const street = new StreetPractice({ canvas, screen, audio, notify: toast, onChange: syncStreetTools, build: () => stockCars ? undefined : playerRaceBuild(),
  onExit: () => { currentRace = createRace(trackId, 8); setView('home'); },
  onStoryResult: result => finishStreetChapter(result),
  onRoute: routeId => { streetRoute = routeId; history.replaceState(null, '', `#/street/${routeId}`); },
  onSaved: record => {
    try { localStorage.setItem(streetHistoryKey, JSON.stringify([encodeStreetReplay(record), ...getStreetHistory().map(encodeStreetReplay)].slice(0, 5))); }
    catch { toast('記録の保存領域がいっぱいです。ダウンロードできます。 / Storage is full. Download this replay from the results.'); }
  },
});
async function startStreet(imported?: StreetReplay, routeId = streetRoute === DELIVERY_ROUTE ? 'tokyo-1986' : streetRoute): Promise<void> {
  if (networkRace && !['finished', 'stopped'].includes(networkRace.status.phase)) throw new Error('ライブ対戦を終了してから街道へ。 / Leave your live race before starting a street run.');
  spectator?.close(); spectator = null; networkRace?.stop(); networkRace = null; predictedRace = null;
  replay = null; storyRun = null; storyResult = null; storyStreet = null; audio.stopDrive();
  streetRoute = imported?.routeId ?? routeId;
  setView('street'); await street.open(streetRoute, carId, imported);
}


function makeChain(toriiUrl = prefs.torii): RaceChainClient {
  return new RaceChainClient({ toriiUrl, xorAssetDefinition: import.meta.env.VITE_XOR_ASSET_DEFINITION, nftCatalog: mergeNftCatalogs(releaseClubCatalog(import.meta.env.VITE_NFT_COLLECTION, import.meta.env.VITE_GAME_APPLICATION_ID, import.meta.env.VITE_XOR_ASSET_DEFINITION), releaseMusicCatalog(import.meta.env.VITE_MUSIC_COLLECTION, import.meta.env.VITE_GAME_APPLICATION_ID, import.meta.env.VITE_XOR_ASSET_DEFINITION)), nftMarketQualified: import.meta.env.VITE_NFT_MARKET_QUALIFIED === 'true', nftMarketProfileId: import.meta.env.VITE_NFT_MARKET_PROFILE_ID || undefined, networkId: releaseNetworkId(import.meta.env.VITE_TAIRA_NETWORK_ID), profileId: import.meta.env.VITE_EXECUTION_PROFILE_ID || undefined, applicationId: import.meta.env.VITE_GAME_APPLICATION_ID || undefined });
}
/** The cars on screen: a live race's or spectated feed's announced builds, else the local race's or replay's. */
function drawnBuilds(): (CarBuild | null)[] | undefined {
  if (stockCars) return undefined;
  return networkRace ? networkRace.builds : spectator ? spectator.builds : raceBuilds ?? undefined;
}
/** The player's build as raced: an equipped CLUB AERO 86 (catalog.ts) fits its chin lip on a period body too. */
function playerRaceBuild(): CarBuild {
  return garage.appearance.upgrade === 'club-aero-86' && carBuild.body !== 'hachiroku' && carBuild.front === 'stock' ? { ...carBuild, front: 'lip' } : carBuild;
}
function saveCarBuild(next: CarBuild): void {
  carBuild = next;
  const livery = paintInfo(next.paint).livery;
  if (livery !== undefined) { carId = livery; savePrefs(); }
  try { localStorage.setItem(carBuildKey, JSON.stringify(storedCarBuild(next))); } catch { /* Storage is optional for play. */ }
}
function savePrefs(): void { try { localStorage.setItem(prefsKey, JSON.stringify({ ...prefs, car: carId, track: trackId, music: audio.musicVolume * 100, effects: audio.effectsVolume * 100 })); } catch { /* Storage is optional for play. */ } }
let toastTimer: ReturnType<typeof setTimeout>;
function toast(message: string): void {
  const element = document.querySelector<HTMLElement>('#toast')!; element.textContent = message; japaneseInterface(element); element.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => element.classList.remove('show'), 5000);
}
function setView(next: View, shopChapter: number | null = null): void {
  if (next !== 'race') renderer.detachDisplay();
  stockListing?.abort(); stockListing = null;
  if (next !== 'lobby' && dialog.open && dialog.querySelector('#native-entry')) dialog.close();
  // End the purchase history before any race, including a race that might pay nothing.
  if (next !== view && (view === 'tuning' || view === 'pit')) tuning.endVisit();
  // Leaving the pre-race garage for anywhere but the start line drops the chapter.
  if (view === 'pit' && next !== 'pit' && next !== 'race') storyRun = null;
  if (next !== 'race' || networkRace || spectator) { localScenePreparing = false; scenePreparationError = ''; }
  if (networkRace || spectator) sceneCover.update(null);
  if (view === 'street' && next !== 'street') { street.close(); storyRun = null; }
  if (view === 'prove' && next !== 'prove') nativeProof.close();
  if (view === 'soundtrack' && next !== 'soundtrack') { records.close(); audio.setExternalMusic(false); }
  if (next === 'soundtrack') audio.setExternalMusic(true);
  if (next !== 'cutscene') { cutscene.stop(); audio.endCutscene(); }
  if (next !== 'race') audio.stopDrive();
  garage.setStoryChapter(next === 'shop' ? shopChapter : null);
  // Restarting the current drive must not forget keys that are still down.
  if (view !== 'race' || next !== 'race') keys.clear();
  presentation.reset(); previousTick = null; previousView = view; view = next; paused = false; controls = 0; touch.clear(); syncInput();
  if (view === 'race') raceCamera = 'chase';
  if (next !== 'room') live.deactivate();
  if (!['room', 'race', 'results', 'cutscene', 'pit'].includes(next)) history.replaceState(null, '', `#/${next === 'home' ? '' : next === 'shop' && shopChapter !== null ? `shop/story/${shopChapter}` : next}`);
  // Each view opens at its top: #screen scrolls on the phone home screen, and views that hide its overflow must not inherit that offset.
  if (previousView !== view) screen.scrollTop = 0;
  root.dataset.view = view; if (view === 'street') { history.replaceState(null, '', streetRoute === DELIVERY_ROUTE ? '#/story' : `#/street/${streetRoute}`); street.resize(); } else renderer.resize();
  document.querySelector<HTMLElement>('#race-tools')!.hidden = view !== 'race' || localScenePreparing;
  document.querySelector<HTMLElement>('#touch-controls')!.hidden = view !== 'race' || localScenePreparing || replay !== null || spectator !== null;
  renderScreen(); if (view === 'street') syncStreetTools(); else syncCameraButton();
}
/** Practice opponents for the next garage race; only unlocked fields cycle. */
function fieldPicker(): string {
  const field = practiceField(selectedField()), open = PRACTICE_FIELDS.filter(f => garageSave.fields.includes(f.id));
  const name = garageSave.stock ? { ja: '全車ノーマル', en: 'EQUAL CARS' } : field.name;
  const prize = yen(practicePrizes(field.id, trackId).win);
  const label = `${name.ja} · 優勝 ${prize}<small lang="en">${name.en} · WIN ${prize}</small>`;
  const arrows = !garageSave.stock && open.length > 1;
  return `<div class="field-picker">${arrows ? '<button data-action="field-prev" aria-label="Previous practice field">←</button>' : '<span></span>'}<div>${label}</div>${arrows ? '<button data-action="field-next" aria-label="Next practice field">→</button>' : '<span></span>'}</div>`;
}
// Keep the host's draft through circuit changes and wallet pairing, without
// ever using it as the expected stake for a different driver's race.
const raceSetup = { capacity: 8, stake: '1' };
const stockDeployment: Deployment = stockRelease.pins;
let stockListing: AbortController | null = null;
function renderScreen(): void {
  if (view === 'race' && localScenePreparing) {
    screen.innerHTML = `<div class="pause-panel scene-preparation-panel"><p class="eyebrow">SORA MOTOR CLUB / 出発の準備</p><h1>${scenePreparationError ? '映像を読み込めませんでした。' : 'もうすぐ、走り出せる。'}<small lang="en">${scenePreparationError ? 'THE SCENE DIDN’T LOAD.' : 'PREPARING YOUR DRIVE.'}</small></h1><p>${scenePreparationError ? escape(scenePreparationError) : '車と街並みを読み込んでいます。<br><span lang="en">Loading cars and scenery. Your drive begins when everything is ready.</span>'}</p>${sceneDownloadMarkup()}${scenePreparationError ? '<button class="primary" data-action="scene-reload">再試行 <small lang="en">RELOAD & RETRY ↻</small></button>' : ''}<button class="text-button" data-action="home">戻る <small lang="en">BACK TO THE CLUB →</small></button></div>`;
    updateSceneDownloadProgress(screen, readSceneReadiness(canvas));
    japaneseInterface(screen); return;
  }
  if (view === 'street') { street.render(); return; }
  if (view === 'home' || view === 'lobby') {
    screen.innerHTML = view === 'home' ? multiplayerHome(trackId, fieldPicker()) : multiplayerLobby(trackId);
    screen.querySelector<HTMLSelectElement>('#grid-size')!.value = String(raceSetup.capacity);
    screen.querySelector<HTMLInputElement>('#stake')!.value = raceSetup.stake;
    if (view === 'lobby') {
      refreshStock();
      const portable = screen.querySelector<HTMLDetailsElement>('.portable-grid')!;
      portable.addEventListener('toggle', () => { if (portable.open) void refreshPortable(); });
    }
  }
  else if (view === 'tournament') tournamentScreen(screen, dialog, showDialog, stockDeployment, {
    track: trackId, capacity: raceSetup.capacity, car: carId,
  });
  else if (view === 'proofs') proofWorkshop.render();
  else if (view === 'prove') nativeProof.render();
  else if (view === 'shop') garage.render();
  else if (view === 'tuning' || view === 'pit') tuning.render();
  else if (view === 'custom') builder.render();
  else if (view === 'soundtrack') records.render();
  else if (view === 'story') screen.innerHTML = storyMenu(unlockedChapter);
  else if (view === 'cutscene') { /* CutscenePlayer owns the dialogue scene. */ }
  else if (view === 'garage') {
    const body = bodyInfo(carBuild.body), paint = paintInfo(carBuild.paint);
    screen.innerHTML = `<canvas class="garage-car-view" data-car-view aria-label="${escape(body.name.en)} — ${escape(paint.name.en)}"></canvas><div class="garage-copy"><p class="eyebrow">THE GARAGE / ${BODIES.length}台の車種</p><h1>自分だけの<br><em>一台に。</em><span class="english-subtitle" lang="en">MAKE IT YOURS.</span></h1><p class="body-copy">車種と色を選んで、部品を組もう。<br><span lang="en">Pick a body and a colour, fit your parts. Live XOR races stay equal.</span></p><div class="car-name"><span>${String(BODIES.indexOf(body) + 1).padStart(2, '0')}</span><h2>${escape(body.name.ja)}<small lang="en">${escape(body.name.en)} · ${escape(paint.name.en)}</small></h2></div><div class="swatches" aria-label="Car colors">${PAINTS.map(p => `<button ${p.livery !== undefined ? `data-action="car-${p.livery}" aria-label="Select ${LIVERIES[p.livery]!.name}"` : `data-build="set:paint:${p.id}" aria-label="Paint ${escape(p.name.en)}"`} style="--swatch:${p.color}" class="${p.id === carBuild.paint ? 'active' : ''}" aria-pressed="${p.id === carBuild.paint}"></button>`).join('')}</div>${garageSummary(garageSave)}<button class="primary" data-action="practice">TAKE IT FOR A SPIN <span>↗</span></button>${streetEntry()}<button class="garage-shop-link garage-build-link" data-action="custom">カスタム工房 <small lang="en">BODIES, WHEELS, AERO & STANCE →</small></button><button class="garage-shop-link" data-action="shop">SORAカスタム工房 <small lang="en">LIVERIES & VISUAL UPGRADES →</small></button></div><div class="garage-caption"><img src="${flag}" alt="SORA flag"><span>SORA MOTOR CLUB<br><b>自分の道を走れ。</b></span></div>`;
    builder.attachViewer(screen);
  }
  else if (view === 'room') { live.activate(); }
  else if (view === 'history') {
    const history = getHistory(), streetHistory = getStreetHistory();
    screen.innerHTML = `<div class="workspace"><p class="eyebrow">YOUR SESSIONS / 記録</p><div class="section-heading"><h1>走りの記録。<small class="english-subtitle" lang="en">THE RECORD.</small></h1><label class="small-button upload-label">IMPORT REPLAY ↥<input type="file" id="replay-file" accept="application/json,.json" hidden></label></div><p class="body-copy">Every corner, every overtake. Run it back.</p><div class="history-list">${streetHistory.map((r, i) => `<div class="history-row"><span class="history-rank">${streetRouteStyle(r.routeId).place.ja.slice(0, 1)}<small>${streetRouteStyle(r.routeId).place.ja.slice(1, 2)}</small></span><div><h3>${STREET_ROUTES.find(route => route.id === r.routeId)?.japanese ?? r.routeId}<small lang="en">${STREET_ROUTES.find(route => route.id === r.routeId)?.name ?? ''}</small></h3><p>${new Date(r.savedAt).toLocaleDateString('ja-JP')} · ${formatTime(r.controls.length)} · ローカル記録</p></div><button class="small-button" data-action="street-history-${i}">再計算して再生 <small>VERIFY & REPLAY ↗</small></button><button class="icon-button" data-action="street-download-${i}" aria-label="Export ${STREET_ROUTES.find(route => route.id === r.routeId)?.name ?? r.routeId} replay">↓</button></div>`).join('')}${history.length ? history.map((r, i) => { const s = replayResult(r), you = Math.max(0, r.names.indexOf('YOU')), rank = raceResultPlaces(s).get(you)!; return `<div class="history-row"><span class="history-rank">${String(rank).padStart(2, '0')}<small>/${r.names.length}</small></span><div><h3>${TRACKS[r.trackId]!.japanese}${isGarageReplay(r) ? ' · チューン車' : ''}<small lang="en">${TRACKS[r.trackId]!.name}${isGarageReplay(r) ? ' · TUNED CARS' : ''}</small></h3><p>${new Date(r.savedAt).toLocaleDateString('ja-JP')} · ${r.source.toUpperCase()} · ${formatTime(s.tick)}</p></div><button class="small-button" data-action="replay-${i}">REPLAY ↗</button><button class="icon-button" data-action="export-${i}" aria-label="Export replay">↓</button></div>`; }).join('') : streetHistory.length ? '' : `<div class="empty-state"><span lang="ja">道</span><h3>YOUR STORY STARTS ON THE ROAD.</h3><p>Finish a practice session to save your first replay.</p><button class="text-button" data-action="practice">START DRIVING →</button></div>`}</div></div>`;
  } else if (view === 'settings') screen.innerHTML = `<div class="workspace settings"><p class="eyebrow">PIT WALL / 設定</p><h1>自分の設定。<small class="english-subtitle" lang="en">YOUR SETUP.</small></h1><div class="settings-grid"><section class="picture-settings" data-bilingual><h2>PICTURE / <span lang="ja">映像</span></h2><div class="picture-choice" role="group" aria-label="Picture" aria-describedby="picture-description">${pictureChoices.map(choice => `<button type="button" class="small-button picture-option" data-action="picture-${choice.id}" aria-pressed="${getPicture() === choice.id}"><span>${choice.en} / <span lang="ja">${choice.ja}</span></span></button>`).join('')}</div><p class="fine-print" id="picture-description">${pictureDescription(getPicture())}</p><p class="fine-print picture-credits"><a href="${base}assets/models/sora-ae86/PROVENANCE.md" target="_blank" rel="noopener">Vehicle art credits</a><a href="${base}assets/materials/PROVENANCE.json" target="_blank" rel="noopener">Scanned material credits</a></p></section><section><h2>SOUND SYSTEM</h2><label class="slider-label">MUSIC <output id="music-level">${Math.round(audio.musicVolume * 100)}%</output><input id="music-volume" type="range" min="0" max="100" value="${audio.musicVolume * 100}"></label><label class="slider-label">ENGINE & EFFECTS <output id="effects-level">${Math.round(audio.effectsVolume * 100)}%</output><input id="effects-volume" type="range" min="0" max="100" value="${audio.effectsVolume * 100}"></label><p class="fine-print">25 original 1980s Japanese electronic-inspired songs. Cutscene music follows the story and camera, with analog bass, FM bells and warm synth pads. Listen here or download the MIDI.</p><button class="record-secondary" data-action="soundtrack">SORA RECORDS · 音源と利用許諾 <small lang="en">THE SOUNDTRACK COLLECTION ↗</small></button><div class="music-downloads">${MUSIC_LIBRARY.map((song, i) => `<div class="radio-track"><button class="text-button" data-action="music-track-${i}">${song.japanese}<small lang="en">${song.name} ▶</small></button><a href="${base}assets/music/${song.file}.mid" download aria-label="${song.name} MIDI">MIDI ↓</a></div>`).join('')}</div></section><section><h2>DRIVER CONTROLS</h2><dl class="control-list"><div><dt>ACCELERATE / BRAKE</dt><dd>W / S <span>↑ / ↓</span></dd></div><div><dt>STEER</dt><dd>A / D <span>← / →</span></dd></div><div><dt>DRIFT</dt><dd>SPACE</dd></div><div><dt>BOOST</dt><dd>SHIFT / X</dd></div><div><dt data-bilingual><span lang="ja">視点切替</span> / CAMERA</dt><dd>C</dd></div><div><dt>PAUSE / FULLSCREEN</dt><dd>ESC / F</dd></div><div><dt>GAMEPAD</dt><dd>R2 gas · L2 brake · stick / D-pad steer · A boost · B drift</dd></div></dl><button type="button" class="small-button picture-toggle" data-action="rumble" aria-pressed="${prefs.rumble !== false}"><span>RUMBLE / <span lang="ja">振動</span></span><strong aria-hidden="true">${prefs.rumble !== false ? 'ON' : 'OFF'}</strong></button><p class="fine-print">Touch controls appear on mobile. Gamepads connect automatically and rumble with hits, rail scrapes and tyres past their grip. / <span lang="ja">衝突・ガードレール・タイヤの限界をコントローラーの振動で伝えます。</span></p></section><section class="network-settings"><h2>NETWORK</h2>${stockRelease.profile === 'minamoto' ? '<p data-bilingual>Stockの接続先はMinamotoメインネットに固定されています。<small lang="en">Stock uses Minamoto mainnet. The setting below only changes the portable Taira client.</small></p>' : ''}<label>TORII ENDPOINT<input id="torii-url" type="url" value="${escape(prefs.torii)}"></label><button class="small-button" data-action="save-network">SAVE ENDPOINT →</button><p class="fine-print">Endpoints provide transport. Native Iroha verifies race proofs and settles XOR. This build requires a release-pinned network identity before wallet signing.</p></section></div></div>`;
  else if (view === 'race') screen.innerHTML = spectator ? '<div class="peer-status" id="peer-status">Verifying the public feed…</div><div class="replay-controls"><span>SPECTATING / 観戦</span><button data-action="follow-next">FOLLOW NEXT CAR →</button><button data-action="room">SESSION ↗</button><button data-action="home">EXIT ↗</button></div>' : replay ? `<div class="replay-controls"><span>REPLAY / ${escape(replay.source.toUpperCase())}</span><button data-action="replay-camera" aria-keyshortcuts="C">${cameraLabel(raceCamera)} · C</button><button data-action="replay-speed">${replaySpeed}×</button><button data-action="home">EXIT ↗</button></div>` : `${networkRace ? '<div class="peer-status" id="peer-status">Connecting to the grid…</div><button class="session-button" data-action="room">SESSION / CONNECTIONS ↗</button>' : ''}<div class="race-start-hint ${currentRace.tick > 120 ? 'faded' : ''}">${navigator.getGamepads?.().some(pad => pad?.connected) ? '<span>R2 <b>ACCELERATE</b></span><span>L2 <b>BRAKE</b></span><span>STICK / D-PAD <b>STEER</b></span><span>B <b>DRIFT</b></span><span>A <b>BOOST</b></span>' : '<span>W / ↑ <b>ACCELERATE</b></span><span>S / ↓ <b>BRAKE</b></span><span>A D / ← → <b>STEER</b></span><span>SPACE <b>DRIFT</b></span><span>SHIFT <b>BOOST</b></span>'}</div>${!replay && !networkRace && !spectator && (raceField || raceTunes) ? '<div class="tune-hud" id="tune-hud" data-bilingual><span data-hud="sector" hidden></span><span data-hud="drift" hidden>ドリフト充電 · DRIFT CHARGE</span><span data-hud="draft" hidden>スリップストリーム · SLIPSTREAM</span></div>' : ''}`;
  else if (view === 'results' && storyStreet && storyResult === storyStreet.chapter) screen.innerHTML = streetStoryResults(storyStreet);
  else if (view === 'results') {
    const ranking = rankCars(currentRace), places = raceResultPlaces(currentRace), player = currentRace.cars[playerSlot]!, placement = places.get(playerSlot)!;
    const resultLabel = (car: typeof player) => car.finishTick !== null ? formatTime(car.finishTick) : car.dnf ? car.damage !== undefined ? '大破 / WRECKED' : 'FORFEIT' : currentRace.tick < RULES.maxTicks && car.damage === undefined ? 'TECHNICAL WIN' : `${Math.max(0, car.progress / 1000).toFixed(1)} m`;
    // A story race reports its chapter objective rather than a practice placing.
    const story = storyResult !== null && !replay && !networkRace ? { chapter: storyResult, cleared: player.finishTick !== null && storyObjectiveMet(storyResult, placement, places.get(7)), objective: storyObjective(storyResult) } : null;
    const podium = !story && !replay && !networkRace && !spectator && player.finishTick !== null && placement <= 3;
    const resultActions = story ? storyResultActions(story.chapter, story.cleared)
      : networkRace ? '<button class="primary" data-action="room">SESSION & SETTLEMENT <span>↗</span></button>'
      : replay || spectator ? '<button class="primary" data-action="rematch">RUN IT BACK <span>↗</span></button>'
      : `${raceForXorButton}<button class="text-button" data-action="rematch">RUN IT BACK →</button>`;
    const won = story ? story.cleared : placement === 1 && (player.finishTick !== null || !!(networkRace || spectator || replay) && !player.dnf);
    screen.innerHTML = `<div class="results-panel">${spectator ? '' : resultArtMarkup(won || podium)}<p class="eyebrow">${story ? `CH. ${String(story.chapter + 1).padStart(2, '0')} · ${story.cleared ? '章クリア / CHAPTER CLEARED' : '目標未達 / OBJECTIVE MISSED'}` : `${replay ? 'REPLAY COMPLETE' : networkRace ? 'LIVE RACE COMPLETE' : 'PRACTICE COMPLETE'} / お疲れ様でした`}</p><div class="result-title"><span>${String(placement).padStart(2, '0')}<small>/${currentRace.cars.length}</small></span><div><h1>${won ? 'いい走りだった。' : podium ? '表彰台に立った。' : 'もう一度、走ろう。'}</h1><p>${TRACKS[currentRace.trackId]!.name} · ${resultLabel(player)}</p>${story ? `<p>目標：${escape(story.objective.ja)} / ${escape(story.objective.en)}</p>` : ''}</div></div>${lastAward && !replay && !networkRace && !spectator ? prizeBox(lastAward, storyResult !== null, placement) : ''}<div class="results-list">${ranking.map(c => `<div class="result-row ${c.slot === playerSlot ? 'you' : ''}"><span>${String(places.get(c.slot)).padStart(2, '0')}</span><i style="background:${drawnBuilds()?.[c.slot] ? paintInfo(drawnBuilds()![c.slot]!.paint).color : LIVERIES[skins[c.slot] ?? 0]!.color}"></i><strong>${escape(raceNames[c.slot])}</strong><span>${resultLabel(c)}</span></div>`).join('')}</div><div class="result-actions">${resultActions}${storyResult !== null ?`<button class="text-button" data-action="story-workshop-${Math.min(unlockedChapter, CHAPTERS.length - 1)}">工房で一息 <span lang="en">VISIT THE WORKSHOP →</span></button>` : ''}<button class="text-button" data-action="watch-last">WATCH REPLAY →</button><button class="text-button" data-action="garage">ガレージへ <span lang="en">GARAGE</span></button><button class="text-button" data-action="story">物語へ <span lang="en">STORY →</span></button></div><p class="fine-print">${networkRace ? 'Certified simulation result · XOR settlement still requires an accepted native execution proof.' : replay?.source === 'multiplayer' ? 'Replay of a multiplayer session · This view does not authenticate ledger settlement.' : story ? '物語のレース・XORの預け入れや賞金はありません。 / Story race · No XOR was staked or awarded.' : 'Practice session · No XOR was staked or awarded.'}</p></div>`;
  }
  updateHeader(); japaneseInterface(root);
}
/** A street-race chapter's results: its objective, the finishing order and where the story goes next. */
function streetStoryResults(result: StreetStoryResult): string {
  const { chapter, place, ranking } = result, cleared = storyObjectiveMet(chapter, place), objective = storyObjective(chapter);
  const route = STREET_ROUTES.find(item => item.id === CHAPTERS[chapter]!.route), player = ranking.find(row => row.player), pad = (value: number) => String(value).padStart(2, '0');
  if (CHAPTERS[chapter]!.route === DELIVERY_ROUTE) {
    return `<div class="results-panel"><p class="eyebrow">CH. ${pad(chapter + 1)} · 配達記録 / DELIVERY SLIP</p><h1>${cleared ? '港へ帰着 / BACK AT THE DEPOT' : '未完走 / ROUND UNFINISHED'}</h1>
      ${cleared ? '<p>旧経路 2.4 km ／ 移転案 4.8 km<br>Previous round 2.4 km · Proposed round 4.8 km</p><p>外ふ頭受付印 06:30 / Outer-quay receiving stamp 06:30</p>' : '<p>荷物と伝票を配達所へ。 / Bring the bread and the stamped slip home.</p>'}
      <div class="result-actions">${storyResultActions(chapter, cleared)}<button class="text-button" data-action="story">物語へ / STORY →</button></div></div>`;
  }
  return `<div class="results-panel">${resultArtMarkup(cleared)}<p class="eyebrow">CH. ${pad(chapter + 1)} · ${cleared ? '章クリア / CHAPTER CLEARED' : '目標未達 / OBJECTIVE MISSED'}</p><div class="result-title"><span>${pad(place)}<small>/${ranking.length}</small></span><div><h1>${cleared ? 'いい走りだった。' : 'もう一度、走ろう。'}</h1><p>${escape(route?.name ?? '')} · ${escape(player?.time ?? '')}</p><p>目標：${escape(objective.ja)} / ${escape(objective.en)}</p></div></div>`
    + `<div class="results-list">${ranking.map(row => `<div class="result-row ${row.player ? 'you' : ''}"><span>${pad(row.rank)}</span><i style="background:${LIVERIES[row.skin]?.color ?? '#f3ede2'}"></i><strong>${escape(row.name)}</strong><span>${escape(row.time)}</span></div>`).join('')}</div>`
    + `<div class="result-actions">${storyResultActions(chapter, cleared)}<button class="text-button" data-action="story-workshop-${Math.min(unlockedChapter, CHAPTERS.length - 1)}">工房で一息 <span lang="en">VISIT THE WORKSHOP →</span></button><button class="text-button" data-action="street-history-0">走りを再生 <span lang="en">VERIFY & REPLAY →</span></button><button class="text-button" data-action="garage">ガレージへ <span lang="en">GARAGE</span></button><button class="text-button" data-action="story">物語へ <span lang="en">STORY →</span></button></div><p class="fine-print">物語の街道レース・同じ車で走り、賞金とXORの授受はありません。 / Story street race · Equal cars, no prize money or XOR.</p></div>`;
}
/** Clearing a chapter leads on to the next one; a miss goes straight back to the pre-race garage. */
function storyResultActions(chapter: number, cleared: boolean): string {
  const unlocked = chapter + 1 < CHAPTERS.length && unlockedChapter > chapter;
  if (cleared) return `${unlocked ? `<button class="primary" data-action="chapter-${chapter + 1}">次の章へ / NEXT CHAPTER →</button>` : '<button class="primary" data-action="story">物語へ戻る / BACK TO THE STORY →</button>'}<button class="text-button" data-action="chapter-${chapter}">この章をもう一度 <span lang="en">REPLAY THE CHAPTER →</span></button>`;
  return `<button class="primary" data-action="chapter-retry-${chapter}">もう一度走る / RETRY THE RACE <span>↗</span></button>${unlocked ? `<button class="text-button" data-action="chapter-${chapter + 1}">次の章へ <span lang="en">NEXT CHAPTER →</span></button>` : ''}`;
}
function prizeBox(award: RaceAward, story: boolean, place: number): string {
  if (!story) return practiceResult(garageSave, award, currentRace.trackId, raceField ?? 'club', raceStats, place);
  if (!award.total) return '<div class="prize-box"><span>未完走・完走すると賞金がもらえます <small lang="en">DNF · FINISH TO EARN PRIZE MONEY</small></span></div>';
  const parts = [['順位', 'PLACE', award.purse], ['クリーン走行', 'CLEAN RUN', award.clean], ['章クリア', 'CHAPTER CLEAR', award.chapter]].filter(([, , amount]) => amount);
  return `<div class="prize-box"><b>+${yen(award.total)}</b>${parts.map(([ja, en, amount]) => `<span>${ja} ${yen(amount as number)} <small lang="en">${en}</small></span>`).join('')}<span>所持 ${yen(garageSave.money)}・次の出走前に整備できる <small lang="en">SPEND IT IN THE PRE-RACE GARAGE</small></span>${tuningUsage(raceStats)}</div>`;
}
// The native account check is single-use. Retain only its public ID for display.
// It never installs a portable approval or a transaction signer on the client.
let stockAccount: string | null = null;
function disconnectWallet(): void {
  stockAccount = null;
  chain.disconnect();
}
function updateHeader(): void {
  const account = stockAccount ?? (stockRelease.profile === 'taira' ? chain.state.account : null);
  document.querySelector<HTMLButtonElement>('.wallet-button')!.innerHTML = account ? `${escape(account.slice(0, 7))}…${escape(account.slice(-4))} <span>●</span>` : `<span class="ui-bilingual" data-bilingual><span lang="ja">ウォレット接続</span><small lang="en">IROHA CONNECT · ${stockRelease.profile.toUpperCase()}</small></span><span>↗</span>`;
  const raceWallet = screen.querySelector<HTMLButtonElement>('.race-wallet');
  if (raceWallet) raceWallet.hidden = !!account;
  const sound = document.querySelector<HTMLButtonElement>('.sound-button')!;
  sound.innerHTML = `♫ <span>MUSIC ${audio.musicEnabled ? 'ON' : 'OFF'}</span>`; sound.setAttribute('aria-label', `Turn music ${audio.musicEnabled ? 'off' : 'on'}`);
  document.querySelectorAll<HTMLButtonElement>('.scene-music').forEach(button => {
    button.innerHTML = `♫ 音楽 ${audio.musicEnabled ? 'ON' : 'OFF'} <small lang="en">MUSIC · M</small>`;
    button.setAttribute('aria-pressed', String(audio.musicEnabled));
    button.setAttribute('aria-label', `Turn music ${audio.musicEnabled ? 'off' : 'on'}`);
  });
  document.querySelectorAll<HTMLButtonElement>('nav button').forEach(b => b.classList.toggle('active', b.dataset.action === view || b.dataset.action === 'lobby' && (view === 'home' || view === 'tournament' || view === 'room') || b.dataset.action === 'garage' && (view === 'shop' || view === 'tuning' || view === 'custom') || b.dataset.action === 'story' && view === 'pit'));
  japaneseInterface(document.querySelector('.header')!);
}
function chainStateChanged(): void { updateHeader(); japaneseInterface(root); if (view === 'room') live.render(); garage.invalidate(); if (view === 'shop') garage.render(); records.invalidate(); if (view === 'soundtrack') records.render(); }
chain.onState = chainStateChanged;
function startPractice(imported?: LocalReplay): void {
  if (imported) storyRun = null;
  if (networkRace && !['finished', 'stopped'].includes(networkRace.status.phase)) { toast('Leave your live session before starting another drive.'); return; }
  audio.stopDrive();
  storyResult = null; storyStreet = null;
  controls = 0; lastSoundTick = 0; lastSoundContactTick = -1;
  spectator?.close(); spectator = null;
  networkRace?.stop(); networkRace = null; predictedRace = null;
  replay = imported ?? null; trackId = imported?.trackId ?? trackId; raceMusic.startRace(trackId, storyRun === null ? null : CHAPTERS[storyRun]!.id);
  raceField = imported || storyRun !== null ? null : selectedField();
  // The grid (garage-grid.ts): names, the player's slot, the rivals, every car and driver. Garage races tune the player and
  // the rivals; equal cars put everyone in the stock car. A replay brings its own names and cars.
  const grid = imported ? null : garageRace(storyRun !== null ? { story: storyRun } : { field: raceField! }, garageSave.stock, garageTune(garageSave));
  const driveReplay = imported && isDriveReplay(imported) ? imported : null;
  raceNames = grid ? [...grid.names] : [...imported!.names];
  playerSlot = grid ? grid.playerSlot : driveReplay?.steeringSlot ?? Math.max(0, imported!.names.indexOf('YOU'));
  currentRace = createRace(trackId, raceNames.length); skins = imported ? [...imported.skins] : currentRace.cars.map(c => c.slot === playerSlot ? carId : (c.slot + 1) % 6);
  // The grid's cars: a replay's own, the story's drivers' cars, or a practice field of varied period cars.
  raceBuilds = stockCars ? null : imported ? 'builds' in imported && imported.builds ? imported.builds.map(build => build && { ...build }) : null
    : storyRun !== null ? raceNames.map((name, slot) => slot === playerSlot ? playerRaceBuild() : storyCar(name) ?? stockBuild(skins[slot]!))
    : practiceCars(raceField!, raceNames.length, playerSlot, playerRaceBuild());
  if (raceBuilds && !imported) skins = raceBuilds.map((build, slot) => (build && paintInfo(build.paint).livery) ?? skins[slot]!);
  raceRivals = grid ? [...grid.rivals] : [];
  const tunes = grid ? [...grid.tunes] : isGarageReplay(imported!) ? imported.tunes : null;
  // An all-stock grid gives everyone the driving model's stock car (`?physics=native`: the exact RaceV1 circuit).
  raceTunes = tunes?.some(tune => !isStockTune(tune)) ? tunes : null;
  driveRace = null; driveAI = null; raceFeed = null; wreckFinish = false; driveEvents = [];
  practiceProbeDriver = false;
  if (driveReplay || !imported && drivePhysics()) {
    driveTunes = (driveReplay?.tunes ?? tunes!).map(tune => ({ ...tune }));
    raceTunes = driveTunes.some(tune => !isStockTune(tune)) ? driveTunes : null;
    driveRace = driveReplay ? startDriveReplay(driveReplay) : arcadeDriveRace(trackId, driveTunes, localArcadeCourse(trackId), playerSlot);
    // Each rival races as its story self (garage-grid.ts, drivers.ts); a fresh seed makes every retry a different race (the replay records the controls).
    const seed = !imported && storyRun === null ? practiceProbeSeed() : undefined;
    practiceProbeDriver = seed !== undefined;
    driveAI = new DriveAI(grid ? grid.drivers : garageDrivers(raceNames, []), seed ?? Math.floor(Math.random() * 0x100000000));
    if (seed !== undefined) probe({ k:'course', seed, lap:driveRace.course.lapLength*1000, laps:driveRace.course.laps });
    raceFeed = new RaceFeedTracker(raceNames, playerSlot, storyRun !== null && !imported ? storyFeedGoal(storyRun) : undefined);
    syncDriveState(currentRace, driveRace);
  }
  raceStats = newRunStats(); lastAward = null;
  inputs = []; accumulated = 0; countdown = imported ? -1 : 3; lastCountdown = 4; resultSaved = false;
  // Prepare this selected course at its initial native snapshot. The existing
  // countdown and input handling begin only after a complete frame is drawn.
  localScenePreparing = true; scenePreparationError = '';
  void audio.unlock(); setView('race'); draw();
}
/** Rival drivers read their own tunes; everyone else is the unchanged practice AI. */
function aiControl(slot: number): number {
  if (driveRace && driveAI) return driveAI.control(driveRace, slot);
  const rival = raceRivals[slot];
  return rival ? garageBotControl(currentRace, slot, raceTunes?.[slot] ?? STOCK_TUNE, rival.skill) : botControl(currentRace, slot);
}
function advanceRace(row: readonly number[]): void {
  if (driveRace) {
    driveRace.step(row); syncDriveState(currentRace, driveRace); setEnvironmentContacts(currentRace, driveContacts(driveRace, currentRace.trackId));
    raceFeed?.update(driveRace);
    if (driveEvents.length < 400) driveEvents.push(...driveRace.events);
  }
  else if (raceTunes) stepTunedRace(currentRace, row, raceTunes); else stepRace(currentRace, row);
}
/** The race is over: every car finished or wrecked, or the clock ran out. */
function raceOver(): boolean { return driveRace ? driveRace.done : raceFinished(currentRace); }
/** The player's hardest hit this tick, for the crash sound: a heavy thud for a big hit, a clang for a knock. */
function playerImpact(): { tick: number; kind: 'tree' | 'sign' } | undefined {
  if (!driveRace) return undefined;
  let strongest = 0, tick = 0;
  for (const event of driveRace.events) if (event.slot === playerSlot && (event.kind === 'wall' || event.kind === 'car' || event.kind === 'prop') && event.strength > strongest) { strongest = event.strength; tick = event.tick; }
  return strongest > 1.5 ? { tick, kind: strongest > 9 ? 'tree' : 'sign' } : undefined;
}
/** Both interactive and automated local runs score the same ticks. No replay
 * or post-flag step can earn a sector or extend the player's tuning stats. */
function advancePlayer(row: readonly number[], showHud: boolean): void {
  const before = currentRace.cars[playerSlot]!;
  const active = before.finishTick === null && !before.dnf;
  const energyBefore = before.energy, tune = raceTunes?.[playerSlot];
  const nativeWake = !driveRace && !!tune?.draft && inWake(currentRace, playerSlot);
  advanceRace(row);
  const car = currentRace.cars[playerSlot]!, driver = driveRace?.cars[playerSlot];
  const impactsBefore = raceStats.impacts;
  const offroad = driveRace?.course.periodWidths ? driver!.offroad : Math.abs(car.x) > RULES.roadHalf;
  // Story retains its whole-race clean rule and the original watched-tick window.
  if (car.finishTick === null && offroad) raceStats.offroad++;
  if (driveRace) {
    if (!raceField) for (const event of driveRace.events) {
      if (event.slot === playerSlot && (event.kind === 'prop' || event.kind === 'wall' || event.kind === 'car') && event.strength > 4) raceStats.impacts++;
    }
  } else raceStats.impacts += environmentContacts(currentRace).filter(contact => contact.slot === playerSlot && contact.kind !== 'oil').length;

  const { sectors } = raceStats, prior = sectors.completed;
  if (active && raceField) {
    if (driveRace) sectors.recordDrive(driveRace, playerSlot);
    else sectors.record(car.progress, TRACKS[currentRace.trackId]!.length * RULES.laps, raceStats.impacts > impactsBefore, offroad);
    if (prior !== sectors.completed) raceStats.sectorTick = currentRace.tick;
  }
  let driftCharge = 0, drafting = false;
  if (active && tune) {
    if (driveRace) ({ driftCharge, drafting } = driveTuningFeedback(driveRace, playerSlot, energyBefore));
    else {
      drafting = nativeWake;
      if (tune.driftCharge) driftCharge = Math.max(0, car.energy - energyBefore - tune.boostRecharge);
    }
    raceStats.driftEnergy += driftCharge;
    if (drafting) raceStats.draftTicks++;
  }
  if (!showHud) return;
  const hud = document.querySelector<HTMLElement>('#tune-hud');
  if (!hud) return;
  hud.querySelector<HTMLElement>('[data-hud="drift"]')!.hidden = !driftCharge;
  hud.querySelector<HTMLElement>('[data-hud="draft"]')!.hidden = !drafting;
  const sector = hud.querySelector<HTMLElement>('[data-hud="sector"]')!;
  sector.hidden = currentRace.tick - raceStats.sectorTick >= RULES.hz * 2 || sectors.completed === PRACTICE_SECTORS;
  if (!sector.hidden && (prior !== sectors.completed || !sector.textContent)) {
    const status = sectors.sectors[sectors.completed - 1];
    const label = status === 'clean' ? 'クリーン · CLEAN' : status === 'damage' ? '衝突 · IMPACT' : 'コース外 · OFF ROAD';
    sector.textContent = `${sectors.completed}/${PRACTICE_SECTORS}  ${label}`;
    sector.classList.toggle('clean', status === 'clean');
  }
}
function chooseTrack(id: number): void {
  trackId = (id + TRACKS.length) % TRACKS.length; currentRace = createRace(trackId, 8); audio.setTrack(trackId); savePrefs(); renderScreen();
}
const padRumble = new GamepadRumble();
/** The car's feel on the connected controller (driving model only; Settings › RUMBLE turns it off). */
function rumbleFor(rumble: Rumble): void {
  padRumble.apply(navigator.getGamepads?.().find(g => g?.connected), prefs.rumble === false ? SILENT : rumble, performance.now());
}
function playerControls(): number {
  if (view === 'street' ? !street.activeInput : view !== 'race' || paused || replay || spectator) return 0;
  // The live session reads these controls directly, always as six buttons.
  return combineControls(keyControls(), padControls(), false);
}
/** The controls the keys and touch buttons hold. */
function keyControls(): number {
  let value = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp') || touch.has('throttle')) value |= C.throttle;
  if (keys.has('KeyS') || keys.has('ArrowDown') || touch.has('brake')) value |= C.brake;
  if (keys.has('KeyA') || keys.has('ArrowLeft') || touch.has('left')) value |= C.left;
  if (keys.has('KeyD') || keys.has('ArrowRight') || touch.has('right')) value |= C.right;
  if (keys.has('Space') || touch.has('drift')) value |= C.drift;
  if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyX') || touch.has('boost')) value |= C.boost;
  return value;
}
/** The first gamepad's controls (a gamepad has no events: it is read when needed). */
function padControls() {
  const pad = navigator.getGamepads?.().find(g => g?.connected);
  gamepadActive = !!pad;
  return sampleGamepad(pad);
}
function update(dt: number): void {
  elapsed += dt;
  raceMusic.frame();
  // When this frame runs, after the gamepad is read: the newest tick takes the keys held then, up to its end (a frame's
  // callback runs some milliseconds after its time, and keys handed over meanwhile belong to it, as they did when the
  // loop read the live keys). A gamepad has no events: its changes count from that read. Off the road no tick reads the
  // keys.
  const driving = view === 'street' || view === 'race' && !spectator;
  if (driving) padSample = padControls();
  const sampled = manualClock ? clock : Math.max(clock, performance.now());
  if (driving) input.set(combineControls(keyControls(), padSample, analogSteering()), sampled);
  else input.rebase(clock);
  if (view === 'street') { street.update(dt, input, clock, sampled); controls = street.controls; const felt = street.takeRumble(); if (felt) rumbleFor(felt); return; }
  if (view === 'garage' || ['settings', 'history', 'results', 'story', 'cutscene', 'pit', 'shop', 'custom', 'tuning', 'proofs', 'prove', 'soundtrack'].includes(view)) return;
  if (view === 'race') {
    if (spectator) { input.rebase(clock); audio.stopDrive(); return; }
    if (networkRace) { input.rebase(clock); updateDrivingSound(playerControls()); return; }
    // A replay races its recorded keys; the player's are not kept for later.
    if (replay) input.rebase(clock);
    // The race's own time: the end of its newest tick, on the loop's clock. While the race stands still (preparing,
    // paused, before the start) the keys' timeline moves with it, so taps made meanwhile are not raced afterwards; never
    // past the clock, so keys pressed after this frame (the race may stand up to a tick ahead) are raced.
    const edge = Math.min(clock, clock - accumulated * 1000);
    if (localScenePreparing || paused || resumed) { resumed = false; input.rebase(edge); audio.stopDrive(); return; }
    let raced = dt;
    if (countdown > -0.7) {
      countdown -= dt; const cue = Math.ceil(countdown);
      if (cue !== lastCountdown && cue >= 0) { audio.cue(cue === 0 ? 'go' : 'count'); lastCountdown = cue; }
      if (countdown > 0) { input.rebase(edge); return; }
      // The frame that crosses GO races only the time since GO.
      if (countdown + dt > 0) { raced = -countdown; input.rebase(clock + countdown * 1000); }
    }
    accumulated += raced * (replay ? replaySpeed : 1);
    const frameContacts: EnvironmentContact[] = [];
    let stepped = false, felt = SILENT;
    // Once the rest of the field is being run to the flag (below), no frame steps the player's race again: the clean-run
    // bookkeeping stops where it stopped, however many frames the fast-forward takes.
    // Each frame runs the ticks up to the one that holds the present moment (its end is at or after the clock), so the
    // picture can be drawn at the present between the last two ticks; each tick takes the keys of its own time.
    while (tickDue(accumulated) && view === 'race' && !wreckFinish) {
      accumulated -= TICK_SECONDS;
      let row: number[];
      if (replay) { if (!isGarageReplay(replay) && !isDriveReplay(replay)) applyReplayDnf(currentRace, replay); row = replay.inputs[currentRace.tick] ?? []; if (!row.length) { finishSession(); break; } }
      else {
        const sampledInput = input.tick(clock - accumulated * 1000, clock, sampled);
        controls = sampledInput & BUTTON_MASK;
        const playerInput = analogSteering() ? sampledInput : controls;
        row = currentRace.cars.map(c => c.slot === playerSlot && !practiceProbeDriver ? playerInput : aiControl(c.slot));
        if (practiceProbeDriver) controls = row[playerSlot]!;
        inputs.push(row);
      }
      previousTick = copyRace(currentRace);
      if (replay) advanceRace(row); else advancePlayer(row, true);
      const shownCar = currentRace.cars[playerSlot]!;
      probe({ k: 't', tick: currentRace.tick, bits: row[playerSlot] ?? 0, p: shownCar.progress, x: shownCar.x, psi: shownCar.heading ?? 0, v: shownCar.speed });
      if (driveRace && !replay) felt = strongest(felt, carRumble(driveRace, playerSlot));
      stepped = true; frameContacts.push(...environmentContacts(currentRace));
      if (raceOver()) { finishSession(); break; }
      // Three seconds after a wreck, or two after the flag, the rest of the field races on to the flag at once: no more
      // waiting twenty seconds at the line for the back of the field.
      if (!replay && driveRace && !watchingPlayer(driveRace.cars[playerSlot]!, driveRace.tick)) { wreckFinish = true; break; }
    }
    if (wreckFinish && driveRace && view === 'race') {
      for (let n = 0; n < 450 && !driveRace.done; n++) { const row = currentRace.cars.map(c => c.slot === playerSlot ? 0 : aiControl(c.slot)); inputs.push(row); advanceRace(row); }
      if (driveRace.done) finishSession();
    }
    if (stepped) setEnvironmentContacts(currentRace, frameContacts);
    if (stepped) rumbleFor(felt);
    if (currentRace.tick > 120) document.querySelector('.race-start-hint')?.classList.add('faded');
    // finishSession can change the view inside the fixed-tick loop. Never restart
    // the engine from the now-finished frame after the results/cutscene silenced it.
    updateDrivingSound(controls);
  } else if (!networkRace && !spectator && view !== 'room') {
    // The menus' attract race is RaceV1; leave the last local drive race behind.
    if (driveRace) { driveRace = null; driveAI = null; driveEvents = []; currentRace = createRace(trackId, 8); }
    accumulated += dt;
    while (accumulated >= TICK_SECONDS) {
      accumulated -= TICK_SECONDS;
      stepRace(currentRace, currentRace.cars.map(c => botControl(currentRace, c.slot)));
      if (raceFinished(currentRace)) currentRace = createRace(trackId, 8);
    }
  }
}
function draw(capture = false): void {
  if (dialog.open && dialog.querySelector('#native-drive')) { sceneCover.update(null); return; }
  sceneCover.setArt(loadingCoverArt(view, view === 'street' ? streetRoute : currentRace.trackId, storyRun));
  if (view === 'soundtrack') { sceneCover.update(null); return; }
  if (view === 'race' && localScenePreparing && scenePreparationError) {
    const state = readSceneReadiness(canvas); sceneCover.update(state); updateSceneDownloadProgress(screen, state); return;
  }
  if (view === 'street') {
    street.draw(elapsed);
    const state = readSceneReadiness(canvas), phase = street.phase;
    sceneCover.update(phase === 'loading' || phase === 'error' ? { ...state, status: phase === 'error' ? 'failed' : 'loading' } : state.status === 'ready' ? null : state);
    return;
  }
  if (view === 'proofs') { sceneCover.update(null); proofWorkshop.draw(elapsed); return; }
  if (view === 'cutscene') { sceneCover.update(null); cutscene.draw(elapsed); return; }
  // The garage's car turns on its own pixel-art turntable (car-viewer.ts) over the showroom floor.
  if (view === 'garage' || view === 'custom') { sceneCover.update(null); renderer.drawShowroom(carId, elapsed, garage.appearance, false, bodyInfo(carBuild.body).mark); return; }
  // A local race is drawn at the present moment between its last two ticks; live and spectated races ease toward the
  // newest state they have received.
  const local = view === 'race' && !networkRace && !spectator;
  const alpha = local && !manualClock ? tickBlend(accumulated) : 1;
  const shown = local ? blendRace(previousTick, currentRace, alpha)
    : presentation.sample(networkRace && predictedRace && view === 'race' ? predictedRace : currentRace, performance.now(), manualClock || paused);
  const raceSeconds = (shown.tick - (local && previousTick ? 1 - alpha : 0)) * TICK_SECONDS;
  if (view === 'race') probe({ k: 'd', p: shown.cars[playerSlot]!.progress, psi: shown.cars[playerSlot]!.heading ?? 0 });
  renderer.draw(shown, { directDisplay: view === 'race' && !manualClock && !capture, gridIntro: view === 'race' && countdown > 0, storySummer: view === 'race' && storyRun !== null, camera: view === 'race' ? raceCamera : 'chase', raceSeconds, contacts: environmentContacts(currentRace), broken: driveRace && view === 'race' ? driveBrokenObjects(driveRace, currentRace.trackId) : undefined, events: driveRace && view === 'race' ? driveEvents : undefined, feed: driveRace && raceFeed && view === 'race' ? raceFeed.feed(driveRace, driveRace.cars[playerSlot]!.wake && !raceTunes?.[playerSlot]?.draft) : undefined, playerSlot, names: raceNames, skins, appearances: networkRace ? networkRace.appearances : spectator ? spectator.appearances : replay ? replay.appearances : { [playerSlot]: garage.appearance }, builds: drawnBuilds(), course: drawnCourse(), controls: networkRace ? playerControls() : controls, attract: view !== 'race', paused: view === 'race' && paused, hud: view === 'race', countdown: view === 'race' && !replay && !networkRace && !spectator ? countdown : undefined, raceMode: spectator ? '観戦 / SPECTATING' : replay ? '再生 / REPLAY' : networkRace ? '対戦 / LIVE' : storyRun !== null ? `物語 / STORY ${storyRun + 1}` : '練習 / PRACTICE' }, elapsed);
  driveEvents = [];
  const state = readSceneReadiness(canvas);
  // Asset preparation is presentation-only; an authoritative live race or
  // spectator feed must never be hidden or paused by this local loading gate.
  sceneCover.update(networkRace || spectator || state.status === 'ready' ? null : state);
  const loadingHost = view === 'home' ? screen : view === 'lobby' ? screen.querySelector('.workspace') : null;
  let loadingNote = screen.querySelector<HTMLElement>('.scene-load-status');
  if (loadingHost && state.status !== 'ready' && !networkRace && !spectator) {
    if (!loadingNote) {
      loadingNote = document.createElement('div'); loadingNote.className = `scene-load-status${view === 'home' ? ' home-download' : ''}`;
      loadingNote.innerHTML = `${sceneDownloadMarkup()}<p class="scene-load-message" role="status"></p><button class="text-button" data-action="scene-reload" hidden>再試行 / RELOAD & RETRY ↻</button>`;
      loadingHost.insertBefore(loadingNote, view === 'home' ? screen.querySelector('.circuit-picker') : null);
    }
    const message = loadingNote.querySelector('.scene-load-message')!, retry = loadingNote.querySelector<HTMLButtonElement>('button')!;
    if (message.textContent !== (state.status === 'failed' ? state.message : '')) message.textContent = state.status === 'failed' ? state.message : '';
    retry.hidden = state.status !== 'failed';
  } else loadingNote?.remove();
  updateSceneDownloadProgress(screen, state);
  root.dataset.scenePreparation = localScenePreparing ? state.status : 'idle';
  if (localScenePreparing && state.status === 'ready') {
    localScenePreparing = false; scenePreparationError = ''; root.dataset.scenePreparation = 'ready';
    document.querySelector<HTMLElement>('#race-tools')!.hidden = false;
    document.querySelector<HTMLElement>('#touch-controls')!.hidden = replay !== null;
    syncCameraButton();
    renderScreen();
  } else if (localScenePreparing && state.status === 'failed' && scenePreparationError !== state.message) {
    scenePreparationError = state.message; renderScreen();
  }
}
function updateDrivingSound(input: number): void {
  const car = currentRace.cars[playerSlot]!;
  if (currentRace.tick < lastSoundTick) lastSoundContactTick = -1;
  lastSoundTick = currentRace.tick;
  const active = view === 'race' && !paused && !replay && !spectator && countdown <= 0
    && !car.dnf && car.finishTick === null && !raceOver()
    && (!networkRace || ['racing', 'waiting'].includes(networkRace.status.phase));
  if (!active) { audio.stopDrive(); return; }
  const contact = environmentContacts(currentRace).filter(event => event.slot === playerSlot && event.kind !== 'oil').at(-1);
  const crash = playerImpact();
  const impact = crash && crash.tick > lastSoundContactTick ? crash
    : contact && contact.kind !== 'oil' && contact.tick > lastSoundContactTick ? { tick: contact.tick, kind: contact.kind } : undefined;
  if (impact) lastSoundContactTick = impact.tick;
  audio.drive(car.speed, true, !!(input & C.boost) && car.energy >= 25, {
    controls: input, lateral: car.vx, offroad: driveRace ? driveRace.cars[playerSlot]!.offroad : Math.abs(car.x) > 6000,
    rain: arcadeEnvironmentAt(currentRace.trackId, currentRace.tick).rain,
    impact,
  });
}
/** Draw the geometry driving this race. Native play, its replays and the home-screen demo use the native road table. */
function drawnCourse(): DriveCourse {
  if (driveRace) return driveRace.course;
  return arcadeCourse(networkRace || spectator || replay ? currentRace.trackId : trackId);
}
function finishSession(): void {
  audio.stopDrive();
  if (!replay && !spectator && !resultSaved) {
    const appearances = currentRace.cars.map(c => c.slot === playerSlot ? garage.appearance : { skin: null, upgrade: null });
    const builds = raceBuilds && !networkRace ? { builds: raceBuilds.map(build => build && { ...build }) } : {};
    const record: LocalReplay = networkRace?.exportReplay() ?? (driveRace
      ? { version: 1, rules: DRIVE_RULES, trackId, roadRevision: driveRace.course.roadRevision, periodWidths: driveRace.course.periodWidths,
        steeringSlot: driveRace.steeringSlot, steeringVersion: isAnalogSteering(driveRace.steeringVersion) ? driveRace.steeringVersion : undefined,
        contactVersion: driveRace.contactVersion === 2 ? 2 : undefined,
        names: [...raceNames], skins: [...skins], tunes: driveTunes.map(tune => ({ ...tune })), appearances, ...builds, inputs: inputs.map(r => [...r]), savedAt: new Date().toISOString(), source: 'practice' }
      : raceTunes
      ? { version: 1, rules: GARAGE_RULES, baseRulesHash: RACE_RULES_HASH, trackId, names: [...raceNames], skins: [...skins], tunes: raceTunes.map(tune => ({ ...tune })), appearances, ...builds, inputs: inputs.map(r => [...r]), savedAt: new Date().toISOString(), source: 'practice' }
      : { version: 1, rules: 'RaceV1', rulesHash: RACE_RULES_HASH, trackId, names: [...raceNames], skins: [...skins], appearances, inputs: inputs.map(r => [...r]), savedAt: new Date().toISOString(), source: 'practice' });
    try { const history = getHistory(); localStorage.setItem(historyKey, JSON.stringify([record, ...history].slice(0, 10))); } catch { toast('Replay storage is full. Export this session from the results.'); }
    resultSaved = true;
  }
  audio.cue('finish');
  // Prize money for local practice and story; never for replays, spectating or live races.
  if (!replay && !networkRace && !spectator && !lastAward) {
    const places = raceResultPlaces(currentRace), place = places.get(playerSlot)!;
    // Even a wreck or timeout has a ranking. Only crossing the line earns money or clears a chapter.
    const finished = currentRace.cars[playerSlot]!.finishTick !== null;
    const chapterId = storyRun === null ? undefined : CHAPTERS[storyRun]!.id;
    const cleared = finished && storyRun !== null && storyObjectiveMet(storyRun, place, places.get(7));
    lastAward = raceAward(garageSave, {
      place, finished, cars: currentRace.cars.length, trackId: currentRace.trackId,
      field: storyRun === null ? raceField ?? 'club' : null, chapter: chapterId, objective: cleared,
      clean: raceStats.impacts === 0 && raceStats.offroad <= 30,
      cleanSectors: storyRun === null ? raceStats.sectors.clean : undefined,
    });
    if (finished) saveGarage(applyAward(garageSave, lastAward, chapterId));
    if (storyRun !== null) {
      const chapter = storyRun, objective = storyObjective(chapter);
      if (cleared) {
        unlockedChapter = completeStoryChapter(unlockedChapter, chapter, place, places.get(7));
        saveStoryProgress();
      }
      storyResult = chapter; storyRun = null;
      playCutscene(chapter, cleared ? CHAPTERS[chapter]!.victory : RETRY_SCENE, () => setView('results'), {
        continueLabel: { ja: '結果を見る', en: 'SEE THE RESULTS' },
        status: cleared ? { ja: `${place}位・章クリア`, en: `P${place} · CHAPTER CLEARED` }
          : { ja: `${finished ? `${place}位` : '未完走'}・目標は${objective.ja}`, en: `${finished ? `P${place}` : 'DNF'} · NEEDED: ${objective.en}` },
      });
      return;
    }
  }
  setView('results');
}
function playCutscene(chapter: number, lines: readonly Dialogue[], complete: () => void, options?: CutsceneOptions): void {
  setView('cutscene'); void audio.unlock();
  const phase = lines === RETRY_SCENE ? 'retry' : lines === CHAPTERS[chapter]!.victory ? 'victory' : 'intro';
  cutscene.show(CHAPTERS[chapter]!, lines, complete, line => raceMusic.cutsceneCue(resolveCutsceneCue(CHAPTERS[chapter]!.id, phase, line, resolveStoryShot(lines, line))), options);
  updateHeader();
}
/** Starting a chapter plays its introduction; retrying the race goes straight back to the pre-race garage. */
function startChapter(chapter: number, intro = true): void {
  if (!CHAPTERS[chapter] || chapter > unlockedChapter) throw new Error('前の章をクリアしよう。 / Clear the previous chapter first.');
  if (networkRace && !['finished', 'stopped'].includes(networkRace.status.phase)) throw new Error('ライブ対戦を終了してから物語を始めてください。 / Leave your live race before starting the story.');
  const { route, trackId: circuit } = CHAPTERS[chapter]!;
  storyRun = chapter;
  if (route) {
    // Street chapters race equal cars: no pre-race garage between the introduction and the start.
    if (intro) playCutscene(chapter, CHAPTERS[chapter]!.intro, () => startStoryStreet(chapter), { continueLabel: { ja: 'スタートラインへ', en: 'TO THE START LINE' } });
    else startStoryStreet(chapter);
    return;
  }
  trackId = circuit!;
  if (intro) playCutscene(chapter, CHAPTERS[chapter]!.intro, () => openPit(chapter), { continueLabel: { ja: '出走前の整備へ', en: 'TO THE PRE-RACE GARAGE' } });
  else openPit(chapter);
}
/** A street-race chapter's start line: the route with the chapter's names and objective. */
function startStoryStreet(chapter: number): void {
  const { route, title } = CHAPTERS[chapter]!, number = String(chapter + 1).padStart(2, '0');
  storyResult = null; storyStreet = null; streetRoute = route!;
  setView('street'); storyRun = chapter;
  void street.open(route!, carId, undefined, { chapter, names: storyStreetGrid(chapter), objective: storyObjective(chapter),
    label: { ja: `第${number}章　${title.ja}`, en: `CHAPTER ${number} · ${title.en.toUpperCase()}` } });
}
/** The street race decides the chapter, then its aftermath or the retry scene plays. */
function finishStreetChapter(result: StreetStoryResult): void {
  if (storyRun !== result.chapter || view !== 'street') return;
  const chapter = result.chapter, cleared = storyObjectiveMet(chapter, result.place), objective = storyObjective(chapter);
  unlockedChapter = completeStoryChapter(unlockedChapter, chapter, result.place);
  saveStoryProgress();
  storyRun = null; storyResult = chapter; storyStreet = result;
  playCutscene(chapter, cleared ? CHAPTERS[chapter]!.victory : RETRY_SCENE, () => setView('results'), {
    continueLabel: { ja: '結果を見る', en: 'SEE THE RESULTS' },
    status: CHAPTERS[chapter]!.route === DELIVERY_ROUTE ? (cleared ? { ja: '配達完了・章クリア', en: 'DELIVERY COMPLETE · CHAPTER CLEARED' }
      : { ja: '配達未完了', en: 'DELIVERY INCOMPLETE' }) : cleared ? { ja: `${result.place}位・章クリア`, en: `P${result.place} · CHAPTER CLEARED` } : { ja: `${result.place}位・目標は${objective.ja}`, en: `P${result.place} · NEEDED: ${objective.en}` },
  });
}
/** After the chapter's cutscenes, before its race: spend prize money with the crew. */
function openPit(chapter: number): void {
  tuning.select(pitBriefing(chapter, garageSave).pick?.id);
  setView('pit');
}
function getHistory(): LocalReplay[] { return storageRead<unknown[]>(historyKey, []).flatMap(item => { try { return [validateLocalReplay(item)]; } catch { return []; } }); }
function replayResult(r: LocalReplay): RaceState { return localReplayState(r); }
function exportReplay(r: LocalReplay): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(r)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = `sora-cars-${r.trackId}-${Date.parse(r.savedAt)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function togglePause(): void {
  if (view === 'street') { touch.clear(); syncInput(); street.action('street-pause'); return; }
  if (view !== 'race' || localScenePreparing) return;
  // Pause gates the output, not physical key state. Keyup still runs while
  // paused, so resuming never needs key repeat or another press to find ↑.
  paused = !paused; resumed = !paused; controls = 0; touch.clear(); syncInput();
  syncCameraButton();
  if (paused) { audio.stopDrive(); screen.innerHTML = `<div class="pause-panel"><p class="eyebrow">TAKE A BREATHER / 休憩</p><h1>IN THE PITS.</h1><button class="primary" data-action="pause">BACK TO THE ROAD <span>↗</span></button><button class="text-button" data-action="restart">RESTART SESSION</button><button class="text-button" data-action="home">LEAVE RACE</button></div>`; }
  else renderScreen();
  japaneseInterface(screen);
}
async function stockEntry(mode: 'join' | 'open' | 'drive' | 'match', hint?: EntryHint): Promise<void> {
  const lobby = screen.querySelector('.xor-lobby');
  if (!lobby || dialog.open) return;
  const { nativeEntryDialog } = await import('./ui/native-entry');
  if (lobby.isConnected && !dialog.open) nativeEntryDialog(showDialog, dialog, stockDeployment, {
    mode: mode === 'match' ? 'join' : mode, quickMatch: mode === 'match',
    track: trackId, capacity: raceSetup.capacity, car: carId,
    sessionId: hint?.sessionId, stake: mode === 'open' || mode === 'match' ? raceSetup.stake : hint?.stake,
  });
}
function refreshStock(): void {
  const rows = screen.querySelector<HTMLElement>('#stock-races');
  if (!rows) return;
  stockListing?.abort();
  stockListing = new AbortController();
  void loadStockRaces(rows, stockDeployment, stockListing.signal, hint => {
    void stockEntry('join', hint).catch(error => toast(japaneseError(error)));
  });
}
async function refreshPortable(): Promise<void> {
  const notice = screen.querySelector<HTMLElement>('#chain-status');
  if (!notice) return;
  const state = await chain.probe(); if (!notice.isConnected) return;
  notice.innerHTML = `<span class="status-dot ${chain.canStake ? 'ready' : ''}"></span><div><h3>${chain.canStake ? 'STARTING LIGHTS READY' : 'PORTABLE SCR1 ENTRY UNAVAILABLE'}</h3><p>${escape(state.reason ?? 'Native proof and settlement support are available.')}</p></div>`;
  const create = document.querySelector<HTMLButtonElement>('[data-action="create-race"]'); if (create) create.disabled = !chain.canStake || !chain.state.account;
  japaneseInterface(screen);
  if (chain.canReadSessions) {
    try { const rows = document.querySelector<HTMLElement>('#lobby-rows'); if (rows) await live.list(rows); } catch (e) { toast(japaneseError(e)); }
  }
}
let walletDialogClient: { disconnect(): void } | null = null, walletDialogGeneration = 0;
const walletHeading = `<p class="eyebrow" lang="en">SORA · IROHA CONNECT · ${stockRelease.label}</p>`;
function cancelWalletPairing(): void {
  ++walletDialogGeneration;
  const pending = walletDialogClient; walletDialogClient = null;
  pending?.disconnect();
  if (dialog.querySelector('.wallet-qr')) document.querySelector('#dialog-body')!.replaceChildren();
}
dialog.addEventListener('cancel', cancelWalletPairing);
dialog.addEventListener('close', () => { if (!dialog.open) cancelWalletPairing(); });
async function connectWallet(enterLobby = false): Promise<void> {
  const account = stockAccount ?? (stockRelease.profile === 'taira' ? chain.state.account : null);
  if (account) { showDialog(`${walletHeading}<h2>CONNECTED WALLET</h2><p class="account-address">${escape(account)}</p><p>Connection approved. Purchases and race entries need separate wallet approval.</p><button class="primary" data-action="disconnect">DISCONNECT</button>`); return; }
  showDialog(`${walletHeading}<h2>CONNECT YOUR WALLET.</h2><p id="wallet-message">Preparing a secure wallet connection…</p>`);
  const protocol = stockRelease.accountProtocol;
  const generation = walletDialogGeneration;
  const abort = new AbortController();
  const client = protocol === 'x25519' ? chain : { disconnect: () => abort.abort() };
  walletDialogClient = client;
  const current = () => walletDialogGeneration === generation && walletDialogClient === client && dialog.open;
  const onQr = async (uri: string) => {
    if (!current()) return;
    const qr = await QRCode.toDataURL(uri, { scale: protocol === 'ml-kem-768' ? 6 : 4, margin: 4, color: { dark: '#191421', light: '#f2ede4' } });
    if (!current()) return;
    const instructions = stockDeployment.connectTransport === TAIRA_MLKEM_RELAY
      ? 'Scan in the Taira desktop wallet and choose “Read only” to connect.'
      : stockRelease.profile === 'minamoto'
        ? 'Scan with an Iroha Connect wallet set to Minamoto mainnet.'
        : 'Scan with an Iroha Connect wallet set to Taira testnet.';
    document.querySelector('#dialog-body')!.innerHTML = `<button class="dialog-close" data-action="close-dialog" aria-label="Close">×</button>${walletHeading}<h2>SCAN TO CONNECT.</h2><img class="wallet-qr" src="${qr}" alt="Wallet pairing QR code"><p>${instructions}</p><a class="primary" href="${escape(uri)}">OPEN WALLET ↗</a><p class="fine-print">接続だけではXORは預けられません。対戦への参加は専用のQRコードで別途承認します。<small lang="en">Connecting doesn’t stake XOR. Approve race entry separately with its own QR code.</small></p>`;
    if (protocol === 'ml-kem-768') dialog.querySelector<HTMLImageElement>('.wallet-qr')!.style.width = 'min(100%, 480px)';
    japaneseInterface(dialog);
  };
  try {
    if (protocol === 'ml-kem-768') {
      const sdk = await import('virtual:sora-cars-stock-entry');
      if (!current()) return;
      if (!sdk.available) throw new Error('The native Stock wallet SDK is unavailable.');
      const id = await sdk.pairStockAccount(stockDeployment, { signal: abort.signal, onQr })
        .catch(error => { throw new Error(sdk.entryError(error)); });
      if (!current()) return;
      stockAccount = id;
      updateHeader();
    } else if (protocol === 'x25519') {
      const session = await chain.connect();
      await onQr(session.walletUri);
      await session.waitForApproval;
    } else {
      throw new Error('Unknown wallet registration protocol in this build.');
    }
    if (!current()) return;
    walletDialogClient = null;
    dialog.close();
    if (enterLobby && view === 'home') setView('lobby');
    if (view === 'lobby' && screen.querySelector('.portable-grid[open]')) void refreshPortable();
    toast('Wallet connected.');
  } catch (error) {
    if (!current()) return;
    const message = japaneseError(error);
    const guidance = protocol === 'x25519' ? '<p>Could not complete the wallet connection. Retry or choose another Taira endpoint in settings.</p>' : '';
    showDialog(`${walletHeading}<h2>CONNECTION UNAVAILABLE.</h2>${guidance}<p class="fine-print">${escape(message)}</p><button class="primary" data-action="${enterLobby ? 'race-wallet' : 'wallet'}">TRY AGAIN <span>↻</span></button>`);
  }
}
function showDialog(content: string): void { cancelWalletPairing(); document.querySelector('#dialog-body')!.innerHTML = `<button class="dialog-close" data-action="close-dialog" aria-label="Close">×</button>${content}`; dialog.showModal(); japaneseInterface(dialog); }
async function action(name: string): Promise<void> {
  if (name === 'soundtrack') { setView('soundtrack'); return; }
  if (name === 'street-select') { await startStreet(); return; }
  if (/^street-history-[0-4]$/.test(name)) { const item = getStreetHistory()[Number(name.at(-1))]; if (item) await startStreet(item); return; }
  if (/^street-download-[0-4]$/.test(name)) { const item = getStreetHistory()[Number(name.at(-1))]; if (item) downloadStreetReplay(item); return; }
  if (name.startsWith('street-') && view === 'street') { street.action(name); return; }

  if (name === 'scene-reload' && !networkRace && !spectator) {
    location.reload(); return;
  }
  if (name === 'home' || name === 'lobby') {
    if (networkRace && !['finished', 'stopped'].includes(networkRace.status.phase)) { showDialog(`<p class="eyebrow">LEAVE LIVE SESSION</p><h2>YOUR GRID IS STILL LIVE.</h2><p>Leaving stops your gameplay connection. Escrow stays on-chain, and a consensus deadline can forfeit a disconnected racer.</p><button class="primary" data-action="leave-live-${name}">LEAVE SESSION</button><button class="text-button" data-action="close-dialog">KEEP RACING</button>`); return; }
    spectator?.close(); spectator = null; networkRace?.stop(); networkRace = null; predictedRace = null; replay = null; if (['race', 'results', 'room'].includes(view)) currentRace = createRace(trackId, 8); setView(name);
  }
  else if (name === 'leave-live-home' || name === 'leave-live-lobby') {
    networkRace?.stop(); networkRace = null; predictedRace = null;
    dialog.close(); await action(name === 'leave-live-lobby' ? 'lobby' : 'home');
  }
  else if (name.startsWith('proof-') && view === 'proofs') proofWorkshop.action(name);
  else if (name.startsWith('story-workshop-')) {
    const chapter = storyWorkshopRoute(`shop/story/${name.slice(15)}`, unlockedChapter);
    if (chapter === null) throw new Error('この章の工房はまだ開いていません。 / This chapter is not available yet.');
    if (networkRace && !['finished', 'stopped'].includes(networkRace.status.phase)) throw new Error('ライブ対戦を終了してから工房へ。 / Leave your live race before visiting the workshop.');
    setView('shop', chapter);
  }
  else if (name === 'compare-fields' && view === 'results' && raceField && lastAward && !replay && !spectator && !networkRace) {
    const previous = previousPracticeField(garageSave, raceField);
    setView('tuning');
    if (previous) tuning.revealField(previous.id);
  }
  else if (name === 'tune-next' && view === 'results' && raceField && lastAward && !replay && !spectator && !networkRace) {
    const step = nextPracticeStep(garageSave, currentRace.trackId, raceField);
    tuning.select(step?.part.id);
    setView('tuning');
    if (step) tuning.revealSelection();
  }
  else if (['story', 'garage', 'tuning', 'shop', 'history', 'room', 'settings', 'proofs', 'prove'].includes(name)) setView(name as View);
  else if (name === 'field-prev' || name === 'field-next') {
    const open = PRACTICE_FIELDS.filter(field => garageSave.fields.includes(field.id)), index = open.findIndex(field => field.id === selectedField());
    prefs.field = open[(index + (name === 'field-next' ? 1 : open.length - 1)) % open.length]!.id; savePrefs(); renderScreen();
  }
  else if (name === 'practice' || name === 'rematch') { storyRun = null; startPractice(); }
  // Restarting from the pause menu, like R, races the same chapter again: it used to drop the story run, so a podium on the
  // restarted race silently earned no chapter credit.
  else if (name === 'restart') { if (view === 'race' && !networkRace && !spectator) startPractice(); }
  else if (name === 'pit-go') { if (view === 'pit' && storyRun !== null) startPractice(); }
  else if (name.startsWith('chapter-retry-')) startChapter(Number(name.slice(14)), false);
  else if (name.startsWith('chapter-')) startChapter(Number(name.slice(8)));
  else if (name === 'scene-next') cutscene.next();
  else if (name === 'scene-back') cutscene.previous();
  else if (name === 'scene-log') cutscene.openLog();
  else if (name === 'scene-log-close') cutscene.closeLog();
  else if (name === 'scene-pause') cutscene.pauseMotion();
  else if (name === 'scene-skip') cutscene.skip();
  else if (name === 'follow-next') { if (spectator) playerSlot = (playerSlot + 1) % currentRace.cars.length; }
  else if (name.startsWith('music-track-')) { const song = Number(name.slice(12)); if (MUSIC_LIBRARY[song]) { audio.setTrack(song); if (!audio.musicEnabled) await audio.toggleMusic(); updateHeader(); toast(`${MUSIC_LIBRARY[song]!.japanese} / ${MUSIC_LIBRARY[song]!.name}`); } }
  else if (name === 'music') { await audio.toggleMusic(); updateHeader(); }
  else if (name === 'wallet' || name === 'race-wallet') await connectWallet(name === 'race-wallet');
  else if (name === 'disconnect') { disconnectWallet(); dialog.close(); }
  else if (name === 'close-dialog') { cancelWalletPairing(); dialog.close(); }
  else if (name === 'track-prev') chooseTrack(trackId - 1);
  else if (name === 'track-next') chooseTrack(trackId + 1);
  else if (name.startsWith('track-')) chooseTrack(Number(name.slice(6)));
  else if (name.startsWith('car-')) { carId = Number(name.slice(4)); saveCarBuild({ ...carBuild, paint: liveryPaint(carId).id }); renderScreen(); }
  else if (name === 'custom') setView('custom');
  else if (name === 'pause') togglePause();
  else if (name === 'refresh') refreshStock();
  else if (name === 'refresh-portable') await refreshPortable();
  else if (name === 'tournament' && (view === 'home' || view === 'lobby')) setView('tournament');
  else if (name === 'stock-open' && (view === 'home' || view === 'lobby')) {
    if (view === 'home') setView('lobby');
    await stockEntry('open');
  }
  else if (name === 'stock-entry') await stockEntry('join');
  else if (name === 'stock-match') await stockEntry('match');
  else if (name === 'stock-drive') await stockEntry('drive');
  else if (name === 'stock-request' && view === 'lobby') stockRequestDialog(showDialog, stockDeployment.network);
  else if (name === 'create-race') live.createDialog(trackId, raceSetup.capacity, raceSetup.stake);
  else if (name === 'watch-last') { const r = getHistory()[0]; if (r) startPractice(r); }
  else if (name === 'race-camera' || name === 'replay-camera') {
    if (view === 'street') { street.action('street-camera'); return; }
    if (view !== 'race' || paused || localScenePreparing) return;
    raceCamera = nextCamera(raceCamera, !!replay);
    if (replay) screen.querySelector<HTMLButtonElement>('[data-action="replay-camera"]')!.textContent = `${cameraLabel(raceCamera)} · C`;
    else syncCameraButton();
  }
  else if (name === 'replay-speed') { replaySpeed = replaySpeed === 1 ? 2 : replaySpeed === 2 ? 4 : 1; renderScreen(); }
  else if (name.startsWith('replay-')) { const r = getHistory()[Number(name.slice(7))]; if (r) startPractice(r); }
  else if (name.startsWith('export-')) { const r = getHistory()[Number(name.slice(7))]; if (r) exportReplay(r); }
  else if (name === 'rumble' && view === 'settings') { prefs.rumble = prefs.rumble === false; savePrefs(); renderScreen(); }
  else if (name.startsWith('picture-') && view === 'settings') {
    const choice = pictureChoices.find(candidate => name === `picture-${candidate.id}`);
    if (choice) {
      setPicture(choice.id);
      for (const button of screen.querySelectorAll<HTMLButtonElement>('.picture-option')) button.setAttribute('aria-pressed', String(button.dataset.action === name));
      const description = screen.querySelector('#picture-description');
      if (description) description.innerHTML = pictureDescription(choice.id);
    }
  }
  else if (name === 'save-network') {
    const url = document.querySelector<HTMLInputElement>('#torii-url')!.value;
    try { const next = makeChain(url); disconnectWallet(); chain = next; chain.onState = chainStateChanged; prefs.torii = url; savePrefs(); toast('Network endpoint saved.'); } catch (e) { toast(japaneseError(e)); }
  }
}
root.addEventListener('click', e => { const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]'); if (target && !target.hasAttribute('disabled')) void action(target.dataset.action!).catch(e => toast(japaneseError(e))); });
// Keep native Space activation for menu controls instead of the driving shortcut.
root.addEventListener('keydown', e => {
  if (e.code === 'Space' && (e.target as HTMLElement).closest('.picture-option, [data-view=home] button, [data-view=lobby] button, [data-view=tournament] button, .portable-grid summary, [data-action="replay-camera"], [data-action^="street-camera-"]')) e.stopPropagation();
});
root.addEventListener('input', e => {
  const target = e.target as HTMLInputElement;
  if (target.id === 'stake') raceSetup.stake = target.value;
  if (target.id === 'grid-size') raceSetup.capacity = Number(target.value);
  if (target.id === 'proof-beta' && view === 'proofs') proofWorkshop.setBeta(Number(target.value));
  if (['music-volume', 'effects-volume'].includes(target.id)) {
    const music = Number(document.querySelector<HTMLInputElement>('#music-volume')!.value), effects = Number(document.querySelector<HTMLInputElement>('#effects-volume')!.value);
    audio.setVolumes(music / 100, effects / 100); document.querySelector('#music-level')!.textContent = `${music}%`; document.querySelector('#effects-level')!.textContent = `${effects}%`; savePrefs();
  }
});
root.addEventListener('change', e => {
  const target = e.target as HTMLInputElement;
  if (target.id === 'street-seek' && view === 'street') street.seek(Number(target.value));
  if (target.id === 'replay-file' && target.files?.[0]) {
    if (target.files[0].size > 1_048_576) { toast('Replay exceeds the 1 MiB limit.'); return; }
    void target.files[0].text().then(async text => { const raw = JSON.parse(text); if (raw?.type === STREET_REPLAY_TYPE) { if (target.files![0]!.size > MAX_STREET_REPLAY_BYTES) throw new Error('Tokyo replay exceeds its byte limit.'); await startStreet(decodeStreetReplay(text)); } else startPractice(validateLocalReplay(raw)); }).catch(e => toast(japaneseError(e)));
  }
  if (target.id === 'lobby-track') {
    trackId = Number(target.value); savePrefs();
    screen.querySelector('.host-art .circuit-card')!.outerHTML = circuitCardMarkup(trackId);
  }
});
document.querySelectorAll<HTMLElement>('[data-control]').forEach(button => {
  button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); touch.add(button.dataset.control!); syncInput(e); button.classList.add('pressed'); });
  const release = (e: Event) => { touch.delete(button.dataset.control!); syncInput(e); button.classList.remove('pressed'); };
  button.addEventListener('pointerup', release); button.addEventListener('pointercancel', release); button.addEventListener('lostpointercapture', release);
});
window.addEventListener('keydown', e => {
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName) || dialog.open) return;
  if (view === 'cutscene') {
    if (e.code === 'KeyM' && !cutscene.logOpen) { e.preventDefault(); if (!e.repeat) void action('music'); }
    else cutscene.key(e);
    return;
  }
  if (view === 'proofs') {
    if (['ArrowLeft', 'ArrowRight'].includes(e.code)) { e.preventDefault(); if (!e.repeat) proofWorkshop.action(e.code === 'ArrowRight' ? 'proof-next' : 'proof-prev'); }
    return;
  }
  if ((view === 'race' || view === 'street') && drivingKeys.has(e.code)) {
    // Reserve the whole driving chord, including Shift, for the game.
    e.preventDefault(); keys.add(e.code); syncInput(e); return;
  }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (!e.repeat) {
    if ((view === 'race' || view === 'street') && e.code === 'KeyC' && !e.ctrlKey && !e.metaKey && !e.altKey) { void action('race-camera'); return; }
    if (view === 'street' && e.code === 'KeyR') { street.action('street-restart'); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') { togglePause(); return; }
    if (e.code === 'KeyF') { if (document.fullscreenElement) void document.exitFullscreen(); else void root.requestFullscreen(); return; }
    if (e.code === 'KeyM') { void action('music'); return; }
    if (e.code === 'KeyR' && ['race', 'results'].includes(view) && !networkRace && !spectator) { if (view === 'results' && storyResult !== null) startChapter(storyResult, false); else startPractice(); return; }
  }
});
window.addEventListener('keyup', e => { keys.delete(e.code); syncInput(e); });
window.addEventListener('blur', () => { keys.clear(); touch.clear(); syncInput(); if (view === 'street') street.suspend(); if (view === 'race' && !paused) togglePause(); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  if (view === 'street') street.suspend();
  keys.clear(); touch.clear(); syncInput();
  if (view === 'race' && !paused) togglePause();
});
function frame(time: number): void {
  probe({ k: 'f', at: time, now: performance.now() });
  // Local races keep real time down to 4 fps (race-clock.ts); everything else keeps its old 0.1 s step.
  const local = view === 'street' || view === 'race' && !networkRace && !spectator;
  const dt = Math.min(local ? MAX_FRAME_SECONDS : 0.1, Math.max(0, (time - lastTime) / 1000)); lastTime = time;
  if (!manualClock) { clock = time; update(dt); }
  if (drawDue(time, lastRenderTime)) { draw(); lastRenderTime = nextDrawTime(time, lastRenderTime); }
  requestAnimationFrame(frame);
}
const initialRoute = location.hash.slice(2);
const initialWorkshop = storyWorkshopRoute(initialRoute, unlockedChapter);
setView(initialWorkshop !== null ? 'shop' : ['story', 'garage', 'custom', 'tuning', 'shop', 'lobby', 'tournament', 'history', 'settings', 'proofs', 'prove', 'soundtrack'].includes(initialRoute) ? initialRoute as View : 'home', initialWorkshop);
if (streetRouteFromHash(initialRoute)) void startStreet(undefined, streetRouteFromHash(initialRoute)!).catch(e => toast(japaneseError(e)));
if (initialRoute.startsWith('session/')) void live.open(decodeURIComponent(initialRoute.slice(8))).catch(e => toast(japaneseError(e)));
window.addEventListener('hashchange', () => {
  const route = location.hash.slice(2);
  const workshop = storyWorkshopRoute(route, unlockedChapter);
  if (streetRouteFromHash(route)) { if (view !== 'street' || streetRoute !== streetRouteFromHash(route)) void startStreet(undefined, streetRouteFromHash(route)!).catch(e => toast(japaneseError(e))); }
  else if (route.startsWith('session/')) void live.open(decodeURIComponent(route.slice(8))).catch(e => toast(japaneseError(e)));
  else if (workshop !== null) {
    if (networkRace && !['finished', 'stopped'].includes(networkRace.status.phase)) { toast('ライブ対戦を終了してから工房へ。 / Leave your live race before visiting the workshop.'); return; }
    setView('shop', workshop);
  }
  else if (['story', 'garage', 'custom', 'tuning', 'shop', 'lobby', 'tournament', 'history', 'settings', 'proofs', 'prove', 'soundtrack', ''].includes(route)) setView((route || 'home') as View);
});
requestAnimationFrame(frame);

declare global {
  interface Window {
    render_game_to_text: () => string;
    advanceTime: (ms: number) => void;
    soraCars: { captureFrame: () => string; startStreet: () => Promise<void>; finishStreetPractice: () => Promise<void>; state: () => RaceState; startPractice: () => void; setTrack: (id: number) => void; finishPractice: () => void; };
  }
}
window.render_game_to_text = () => {
  const streetState = view === 'street' ? street.state : null;
  const environment = arcadeDriveEnvironmentAt(currentRace.trackId, currentRace.tick, driveRace?.course);
  return JSON.stringify({
    mode: view, graphics: { ...readSceneReadiness(canvas), downloads: assetDownloadProgress(), preparing: localScenePreparing || streetState?.phase === 'loading' },
    nativeProof: view === 'prove' ? nativeProof.state : null, proofWorkshop: view === 'proofs' ? proofWorkshop.state : null,
    garage: garage.state, garageTech: { ...tuning.state, raceTuned: raceTunes !== null, raceField: networkRace || spectator ? null : raceField, award: networkRace || spectator ? null : lastAward,
      sectors: raceField && !replay && !networkRace && !spectator ? raceStats.sectors.sectors : null },
    soundtrack: records.state, story: { unlockedChapter, activeChapter: storyRun, resultChapter: storyResult, cutscene: view === 'cutscene' ? cutscene.state : null },
    camera: streetState?.camera ?? (view === 'race' ? raceCamera : null),
    paused, replay: !!replay, replayCamera: replay ? raceCamera : null, spectating: !!spectator,
    track: TRACKS[trackId]!.name, tick: currentRace.tick, countdown: Math.max(0, countdown),
    coordinates: 'progress:mm along track; x:mm rightward from road center; speed:mm/tick;30Hz',
    names: raceNames, playerSlot, player: currentRace.cars[playerSlot], cars: currentRace.cars, position: raceResultPlaces(currentRace).get(playerSlot),
    controls, gamepadActive, music: audio.musicEnabled, musicState: audio.musicState, raceMusic: raceMusic.state, drivingSound: audio.driveState,
    environment: { rain: environment.rain, wind: environment.wind, contacts: environmentContacts(currentRace),
      nearby: environment.objects.filter(object => Math.abs(object.progress - currentRace.cars[playerSlot]!.progress) < 100000) },
    network: chain.state.phase, stakeEnabled: chain.canStake, previousView, street: streetState,
    ...(streetState ? {
      tick: streetState.fullStreetState?.tick ?? 0, track: STREET_ROUTES.find(route => route.id === streetRoute)?.name ?? streetRoute,
      replay: streetState.replay, replayCamera: streetState.replay ? streetState.camera : null, playerSlot: streetState.playerSlot, names: streetState.names,
      coordinates: 'progressMm/lateralMm:mm; speedMmPerTick:mm/tick at30Hz; body/velocity yaw:microturn',
      position: streetState.fullStreetState?.cars[streetState.playerSlot]?.rank ?? null, player: streetState.fullStreetState?.cars[streetState.playerSlot] ?? null,
      cars: streetState.fullStreetState?.cars ?? [], paused: streetState.phase === 'paused', countdown: streetState.countdown, environment: null, stakeEnabled: false,
    } : {}),
  });
};
// Switching to the manual clock carries on from the page's time, so changes already stamped with it stay in order.
window.advanceTime = ms => { if (!manualClock) clock = Math.max(clock, performance.now()); manualClock = true; const steps = Math.max(1, Math.ceil(ms / (1000 / 60))); for (let i = 0; i < steps; i++) { clock += ms / steps; update(ms / 1000 / steps); } draw(); };
window.soraCars = {
  // A single composite frame for tools that need the race and the HUD as one PNG.
  captureFrame: () => { if (view === 'race') draw(true); return canvas.toDataURL('image/png'); },
  startStreet: () => startStreet(), finishStreetPractice: () => street.finishPractice(),
  state: () => copyRace(currentRace), startPractice: () => startPractice(), setTrack: chooseTrack,
  finishPractice: () => {
    if (view !== 'race' || replay || networkRace || spectator) return;
    countdown = -1;
    while (!raceOver()) {
      const row = currentRace.cars.map(c => c.slot === playerSlot && !driveAI ? botControl(currentRace, c.slot) : aiControl(c.slot));
      inputs.push(row);
      if (driveRace && !watchingPlayer(driveRace.cars[playerSlot]!, driveRace.tick)) advanceRace(row);
      else advancePlayer(row, false);
    }
    finishSession();
  },
};
