import { DAMAGE_LIMIT } from './damage';
import type { CornerCue, RaceFeed } from './standings';

/** Body damage as the HUD shows it: front, rear, left and right zone points, and the total. */
export interface DamageReadout { readonly front: number; readonly rear: number; readonly left: number; readonly right: number; readonly total: number }

const ZONE_SCALE = 35;
export function damageFlash(total: number, time: number): boolean {
  return total / DAMAGE_LIMIT >= .75 && Math.floor(time * 4) % 2 === 0;
}
function zoneColour(points: number): string {
  const share = points / ZONE_SCALE;
  return share < 0.15 ? '#e9e2d1' : share < 0.45 ? '#f2c45a' : share < 0.8 ? '#ef7a3c' : '#e0373c';
}

/** A top-down car whose panels redden where it has been hit, and a damage bar to the wreck limit.
 * (x, y) is the gauge's lower-left corner in HUD pixels. */
export function drawDamageGauge(ctx: CanvasRenderingContext2D, x: number, y: number, damage: DamageReadout, time: number, compact: boolean): void {
  const share = Math.min(1, damage.total / DAMAGE_LIMIT), critical = share >= 0.75;
  const width = compact ? 9 : 12, length = compact ? 17 : 23, top = y - length;
  ctx.save();
  ctx.shadowColor = 'rgba(12,16,28,.8)'; ctx.shadowBlur = 4;
  // Body shell, then the four panels over it.
  ctx.fillStyle = '#2a2236'; ctx.fillRect(x - 1, top - 1, width + 2, length + 2);
  ctx.shadowBlur = 0;
  const cap = Math.round(length * 0.24), side = Math.max(2, Math.round(width * 0.26));
  ctx.fillStyle = zoneColour(damage.front); ctx.fillRect(x, top, width, cap);
  ctx.fillStyle = zoneColour(damage.rear); ctx.fillRect(x, top + length - cap, width, cap);
  ctx.fillStyle = zoneColour(damage.left); ctx.fillRect(x, top + cap, side, length - cap * 2);
  ctx.fillStyle = zoneColour(damage.right); ctx.fillRect(x + width - side, top + cap, side, length - cap * 2);
  ctx.fillStyle = '#4b5469'; ctx.fillRect(x + side, top + cap + 1, width - side * 2, length - cap * 2 - 2);
  // Bar and reading.
  const barX = x + width + (compact ? 6 : 8), barWidth = compact ? 64 : 104, barY = y - 6;
  ctx.fillStyle = '#2b2136'; ctx.fillRect(barX, barY, barWidth, 6);
  const flash = damageFlash(damage.total, time);
  ctx.fillStyle = share < 0.4 ? '#e9e2d1' : share < 0.75 ? '#f2c45a' : flash ? '#ffd0c0' : '#e0373c';
  ctx.fillRect(barX, barY, barWidth * share, 6);
  ctx.textAlign = 'left'; ctx.font = `${compact ? 7 : 10}px SoraJP, LabJP, monospace`; ctx.fillStyle = critical ? '#ffb4a4' : '#d9d1df';
  ctx.fillText(`車体 / DAMAGE  ${Math.round(share * 100)}%`, barX, barY - 5);
  ctx.restore();
}

/** Facing more than this far from the road's direction (rad) reads as the wrong way. */
export const WRONG_WAY = 1.75;
/** Ticks without gaining ground before the HUD counts down to the marshals' recovery. */
export const RECOVERY_NOTICE = 60;

/** Upper banner while the player's car points the wrong way or is about to be recovered. */
export function drawRecoveryBanner(ctx: CanvasRenderingContext2D, width: number, height: number, wrongWay: boolean, seconds: number | undefined, time: number): void {
  if (!wrongWay && seconds === undefined) return;
  const compact = width < 400, y = height * (compact ? 0.3 : 0.26), band = compact ? 44 : 54;
  ctx.save();
  ctx.fillStyle = '#211b30'; ctx.globalAlpha = 0.8; ctx.fillRect(0, y, width, band); ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = wrongWay && Math.floor(time * 3) % 2 === 0 ? '#fff0cb' : '#ff9c84';
  ctx.font = `bold ${compact ? 17 : 23}px SoraJP, LabJP, sans-serif`;
  ctx.fillText(wrongWay ? '逆走' : '立ち往生', width / 2, y + (compact ? 21 : 26));
  ctx.fillStyle = '#fff0cb'; ctx.font = `${compact ? 8 : 10}px Sora, LabSora, sans-serif`;
  const recovery = seconds === undefined ? '' : `マーシャル救済まで ${Math.ceil(seconds)} · MARSHALS IN ${Math.ceil(seconds)}`;
  ctx.fillText(wrongWay ? `WRONG WAY${recovery ? ` — ${recovery}` : ' — TURN AROUND'}` : `STUCK — ${recovery}`, width / 2, y + (compact ? 36 : 45));
  ctx.restore();
}

/** Centre banner for the player's wreck. */
export function drawWreckBanner(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.save();
  ctx.fillStyle = '#211b30'; ctx.globalAlpha = 0.86; ctx.fillRect(0, height * 0.39, width, 80); ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.fillStyle = '#ff9c84'; ctx.font = 'bold 31px SoraJP, LabJP, sans-serif';
  ctx.fillText('大破', width / 2, height * 0.39 + 36);
  ctx.fillStyle = '#fff0cb'; ctx.font = '11px Sora, LabSora, sans-serif';
  ctx.fillText('WRECKED · リタイア — THE FIELD RACES ON', width / 2, height * 0.39 + 60);
  ctx.restore();
}

/** The gap and goal blocks already own a saved state. Only the fill
 * needs their text shadow. Keep the stroke settings for the next line. */
function ink(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, compact: boolean, maxWidth?: number): void {
  ctx.shadowColor = 'transparent'; ctx.lineJoin = 'round'; ctx.lineWidth = compact ? 2.5 : 3; ctx.strokeStyle = 'rgba(12,16,28,.82)';
  ctx.strokeText(text, x, y, maxWidth);
  ctx.shadowColor = 'rgba(12,16,28,.85)';
  ctx.fillText(text, x, y, maxWidth);
}

const gapTime = (seconds: number) => seconds.toFixed(seconds < 10 ? 2 : 1) + 's';
function gapRowKey(row: RaceFeed['ahead']) {
  // The colour can change even if both gaps round to 1.00 s.
  return row ? row.name.length + ':' + row.name + (row.seconds < 1 ? '<' : '=') + gapTime(row.seconds) : '';
}
export function gapStampKey(feed: RaceFeed) {
  return gapRowKey(feed.ahead) + '/' + gapRowKey(feed.behind);
}

/** The time to the car just ahead and just behind, with their names, from (x, y) down. */
export function drawGaps(ctx: CanvasRenderingContext2D, x: number, y: number, feed: RaceFeed, compact: boolean): void {
  if (!feed.ahead && !feed.behind) return;
  ctx.save(); ctx.textAlign = 'left'; ctx.shadowBlur = 4;
  ctx.font = `bold ${compact ? 8 : 11}px SoraJP, LabJP, monospace`;
  for (let i = 0; i < 2; i++) {
    const row = i === 0 ? feed.ahead : feed.behind;
    if (!row) continue;
    ctx.fillStyle = row.seconds < 1 ? '#ffe29b' : '#e9e2d1';
    ink(ctx, `${i === 0 ? '↑ 前' : '↓ 後'} ${row.name}`, x, y, compact, compact ? 68 : 150);
    ctx.textAlign = 'right'; ink(ctx, gapTime(row.seconds), x + (compact ? 104 : 205), y, compact); ctx.textAlign = 'left';
    y += compact ? 11 : 15;
  }
  ctx.restore();
}

/** A place just won (green ▲) or lost (red ▼), beside the position, for two seconds. */
export function drawMoved(ctx: CanvasRenderingContext2D, x: number, y: number, feed: RaceFeed, compact: boolean): void {
  if (!feed.moved || feed.moved.by === 0) return;
  ctx.save(); ctx.globalAlpha = Math.min(1, 2 - feed.moved.age); ctx.textAlign = 'left';
  ctx.font = `900 ${compact ? 13 : 20}px Sora, SoraJP, sans-serif`; ctx.fillStyle = feed.moved.by > 0 ? '#9fe3a4' : '#ff8f7e';
  ctx.shadowColor = 'rgba(12,16,28,.85)'; ctx.shadowBlur = 4;
  ctx.fillText(`${feed.moved.by > 0 ? '▲' : '▼'}${Math.abs(feed.moved.by)}`, x, y);
  ctx.restore();
}

/** A story chapter's goal and how it stands, green while it is met; `oneLine` leaves out the English line (a phone's
 * top band). */
export function drawGoal(ctx: CanvasRenderingContext2D, x: number, y: number, align: CanvasTextAlign, feed: RaceFeed, compact: boolean, maxWidth?: number, oneLine = false): void {
  const goal = feed.goal;
  if (!goal) return;
  ctx.save(); ctx.textAlign = align; ctx.shadowBlur = 4;
  ctx.font = `bold ${compact ? 8 : 11}px SoraJP, LabJP, sans-serif`; ctx.fillStyle = goal.met ? '#9fe3a4' : '#ffcf8a';
  ink(ctx, `${goal.met ? '✓' : '目標'} ${goal.ja} · ${goal.note.ja}`, x, y, compact, maxWidth);
  if (!oneLine) {
    ctx.font = `${compact ? 7 : 9}px Sora, LabSora, sans-serif`; ctx.fillStyle = '#e9e2d1';
    ink(ctx, `GOAL: ${goal.en} · ${goal.note.en}`, x, y + (compact ? 10 : 13), compact, maxWidth);
  }
  ctx.restore();
}

/** The final lap or the last kilometre: a banner across the upper screen that fades after three seconds. */
export function drawRaceBanner(ctx: CanvasRenderingContext2D, width: number, height: number, feed: RaceFeed): void {
  const banner = feed.banner;
  if (!banner) return;
  const compact = width < 400, y = height * (compact ? 0.33 : 0.3), alpha = Math.min(1, banner.age * 4, (3 - banner.age) * 2);
  ctx.save(); ctx.globalAlpha = 0.78 * alpha; ctx.fillStyle = '#211b30'; ctx.fillRect(0, y, width, compact ? 40 : 52);
  ctx.globalAlpha = alpha; ctx.textAlign = 'center'; ctx.fillStyle = '#ffe29b';
  ctx.font = `900 italic ${compact ? 17 : 24}px SoraJP, LabJP, sans-serif`; ctx.fillText(banner.ja, width / 2, y + (compact ? 20 : 26));
  ctx.fillStyle = '#fff0cb'; ctx.font = `${compact ? 8 : 10}px Sora, LabSora, sans-serif`; ctx.fillText(banner.en, width / 2, y + (compact ? 33 : 44));
  ctx.restore();
}

/** In another car's slipstream: a small tag above the turbo meter. */
export function drawSlipstream(ctx: CanvasRenderingContext2D, x: number, y: number, feed: RaceFeed, compact: boolean, time: number): void {
  if (!feed.slipstream) return;
  ctx.save(); ctx.textAlign = 'left'; ctx.font = `bold ${compact ? 7 : 10}px SoraJP, LabJP, monospace`;
  ctx.fillStyle = Math.floor(time * 6) % 2 ? '#9ee6ff' : '#d9f5ff'; ctx.shadowColor = 'rgba(12,16,28,.85)'; ctx.shadowBlur = 4;
  ctx.fillText('≫ スリップストリーム / SLIPSTREAM', x, y);
  ctx.restore();
}

/** The bend ahead (standings.ts `cornerCue`): its side and kind, and either how far to brake for it or a reminder to
 * line up. It names the bend and leaves the technique, drift or grip, to the driver. */
export function drawCornerCue(ctx: CanvasRenderingContext2D, x: number, y: number, cue: CornerCue | undefined, compact: boolean, align: CanvasTextAlign = 'center', maxWidth?: number): void {
  if (!cue) return;
  const kind = cue.hairpin ? 'ヘアピン' : 'カーブ', metres = Math.max(5, Math.round(cue.metres / 5) * 5);
  ctx.save(); ctx.textAlign = align; ctx.fillStyle = cue.brake ? '#ffac8b' : '#ffe4a1';
  ctx.shadowColor = 'rgba(12,16,28,.85)'; ctx.shadowBlur = 4;
  ctx.font = `bold ${compact ? 15 : 22}px SoraJP, LabJP, monospace`;
  ctx.fillText(cue.side > 0 ? `›› 右${kind}` : `左${kind} ‹‹`, x, y, maxWidth);
  ctx.font = `${compact ? 7 : 10}px SoraJP, LabJP, monospace`;
  ctx.fillText(cue.brake ? `減速 · ${metres} m / BRAKE · ${cue.hairpin ? 'HAIRPIN' : 'BEND'} IN ${metres} M` : '進入ラインを整える / SET YOUR LINE', x, y + (compact ? 12 : 15), maxWidth);
  ctx.restore();
}
