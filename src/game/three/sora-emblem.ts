import * as THREE from 'three';

/** A car's emblem decals: matte vinyl mirroring little of the sky, so a bright dawn sky cannot wash the red disc out. */
export const EMBLEM_ROUGHNESS = 0.9, EMBLEM_SKY = 0.3;

/** The emblem's circle inside branding/sora-emblem-source.png (an opaque white square around it). */
export const EMBLEM_CIRCLE = { x: 263, y: 188, size: 1071 } as const;

/**
 * Round 21: SORA's emblem mark inside the master's circle (branding/sora-emblem-source.png, sora-emblem.ts
 * EMBLEM_CIRCLE), as fractions of the circle's square with y down: two equal bars, the connector between them (never
 * above the top bar), and two straight legs from under the lower bar through the rim. tests/finish-pass-r21-cars.test.ts
 * holds emblemMarkAt against the artwork's own pixels.
 */
export const EMBLEM_MARK = {
  barLeft: 0.194, barRight: 0.8055, topBar: [0.25, 0.332], bottomBar: [0.417, 0.4995],
  connectorHalf: 0.04125,
  /** A leg covers |x - 0.5| from legSlope (y - legInnerFrom) to legOuterAt + legSlope (y - bottomBar[1]). */
  legSlope: 0.67, legOuterAt: 0.0415, legInnerFrom: 0.5836,
} as const;

/**
 * Whether a point of the master circle's square lies on the white mark. `hx`, `hy` are half an art cell in the same
 * units: where a bar, the gap between the bars, the connector or a leg is thinner than a cell it is widened to exactly
 * one cell (the bars move apart about their own midpoint, which moves down until a cell of disc shows above the top
 * bar, and the legs start under the moved lower bar), so the drawn emblem keeps every stroke. With 0, 0 this is the
 * artwork's own geometry.
 */
export function emblemMarkAt(x: number, y: number, hx = 0, hy = 0): boolean {
  const m = EMBLEM_MARK;
  const c1 = (m.topBar[0] + m.topBar[1]) / 2, c2 = (m.bottomBar[0] + m.bottomBar[1]) / 2, mid = (c1 + c2) / 2;
  const barHalf = Math.max((m.topBar[1] - m.topBar[0]) / 2, hy), halfSep = Math.max((c2 - c1) / 2, 2 * hy);
  // A cell of red disc stays above the top bar (else the bar joins the roundel's white ring).
  const centre = Math.min(Math.max(mid, 2 * hy + halfSep + barHalf), 0.52);
  const top = centre - halfSep - barHalf, bottom = centre + halfSep + barHalf, a = Math.abs(x - 0.5);
  if (y < top) return false;
  if (y < bottom) {
    // Half-open bars: a row centre on a bar's lower edge belongs to the gap, so a one-cell bar is one row at any phase.
    const upper = y - (centre - halfSep), lower = y - (centre + halfSep);
    if (x >= m.barLeft && x <= m.barRight && ((upper >= -barHalf && upper < barHalf) || (lower >= -barHalf && lower < barHalf))) return true;
    return a <= Math.max(m.connectorHalf, hx);
  }
  const v = m.bottomBar[1] + (y - bottom) * (1 - m.bottomBar[1]) / Math.max(1 - bottom, 1e-3);
  const inner = m.legSlope * (v - m.legInnerFrom), outer = Math.max(m.legOuterAt + m.legSlope * (v - m.bottomBar[1]), inner + 2 * hx);
  return a >= inner && a <= outer;
}

/**
 * The exact SORA emblem as a roundel: the source circle, clipped, inside a
 * white ring `ring` of the radius wide (thin by default), transparent outside.
 * It fills in once the image loads.
 */
export function soraEmblemTexture(url: string, size = 512, ring = .1): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; texture.name = 'SORA emblem roundel';
  // The pixel-art car stage reads the ring's share to place the master circle inside the roundel (pixel-art/cars.ts).
  texture.userData.ring = THREE.MathUtils.clamp(ring, 0, .5);
  const image = new Image();
  image.onload = () => {
    const context = canvas.getContext('2d')!, r = size / 2, inner = r * (1 - THREE.MathUtils.clamp(ring, 0, .5));
    context.fillStyle = '#ffffff'; context.beginPath(); context.arc(r, r, r, 0, Math.PI * 2); context.fill();
    context.save(); context.beginPath(); context.arc(r, r, inner, 0, Math.PI * 2); context.clip();
    context.drawImage(image, EMBLEM_CIRCLE.x, EMBLEM_CIRCLE.y, EMBLEM_CIRCLE.size, EMBLEM_CIRCLE.size, r - inner, r - inner, inner * 2, inner * 2);
    context.restore();
    texture.needsUpdate = true;
  };
  image.src = url;
  return texture;
}

/** A die-cut racing transfer. Its keyline keeps the white letters clear on
 * light paint. The same artwork also fits the narrower rear bumper. */
export function soraWordmarkTexture(url: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 164;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = 'SORA racing wordmark';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const image = new Image(), font = '800 160px Sora, sans-serif';
  const paint = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const edge = '#191e26', paper = '#fffaf2';
    if (image.naturalWidth) {
      ctx.save();
      ctx.beginPath(); ctx.arc(90, 82, 77, 0, Math.PI * 2);
      ctx.fillStyle = edge; ctx.fill();
      ctx.beginPath(); ctx.arc(90, 82, 71, 0, Math.PI * 2);
      ctx.fillStyle = paper; ctx.fill();
      ctx.beginPath(); ctx.arc(90, 82, 64, 0, Math.PI * 2); ctx.clip();
      const { x, y, size } = EMBLEM_CIRCLE;
      ctx.drawImage(image, x, y, size, size, 26, 18, 128, 128);
      ctx.restore();
    }
    ctx.save();
    ctx.font = font;
    const metrics = ctx.measureText('SORA');
    const height = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
    // A modest forward rake and a wide stance echo the window banner.
    ctx.translate(202, 140); ctx.transform(1, 0, -.18, 1, 0, 0);
    ctx.scale(622 / metrics.width, 116 / height);
    ctx.lineJoin = 'round'; ctx.lineWidth = 13; ctx.strokeStyle = edge;
    ctx.strokeText('SORA', 0, -metrics.actualBoundingBoxDescent);
    ctx.fillStyle = paper; ctx.fillText('SORA', 0, -metrics.actualBoundingBoxDescent);
    ctx.restore();
    ctx.save(); ctx.transform(1, 0, -.18, 1, 0, 0);
    ctx.fillStyle = edge; ctx.fillRect(889, 17, 129, 130);
    ctx.fillStyle = '#e82330'; ctx.fillRect(896, 24, 69, 116);
    ctx.fillStyle = paper; ctx.fillRect(975, 24, 36, 116);
    ctx.restore();
    texture.needsUpdate = true;
  };
  paint();
  image.onload = paint;
  image.src = url;
  if (document.fonts && !document.fonts.check(font, 'SORA')) void document.fonts.load(font, 'SORA').then(paint, () => {});
  return texture;
}

/**
 * A club strip for a car's rear window (1024 x `height`, 160 by default) or
 * an airship's side: the exact emblem in the centre on a white roundel, a
 * word either side, as on the street banners.
 */
export function soraStripTexture(url: string, left = 'SORA', right = 'MOTOR CLUB', height = 160): THREE.CanvasTexture {
  const width = 1024, canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; texture.name = `SORA strip (${left} ${right})`;
  const k = height / 160;
  const paint = (image: HTMLImageElement | null) => {
    const context = canvas.getContext('2d')!, cx = width / 2, cy = height / 2;
    context.fillStyle = '#f4f1e8'; context.fillRect(0, 0, width, height);
    context.fillStyle = '#c8312b'; context.fillRect(0, 8 * k, width, 8 * k); context.fillRect(0, height - 16 * k, width, 8 * k);
    context.fillStyle = '#ffffff'; context.beginPath(); context.arc(cx, cy, 66 * k, 0, Math.PI * 2); context.fill();
    if (image) {
      const r = 58 * k;
      context.save(); context.beginPath(); context.arc(cx, cy, r, 0, Math.PI * 2); context.clip();
      context.drawImage(image, EMBLEM_CIRCLE.x, EMBLEM_CIRCLE.y, EMBLEM_CIRCLE.size, EMBLEM_CIRCLE.size, cx - r, cy - r, r * 2, r * 2);
      context.restore();
    }
    context.fillStyle = '#b3261f'; context.textAlign = 'center'; context.textBaseline = 'middle';
    context.font = `900 ${Math.round(84 * k)}px "Hiragino Kaku Gothic ProN", SoraJP, "Noto Sans JP", sans-serif`;
    context.fillText(left, cx / 2 - 30 * k, cy + 4 * k, cx - 150 * k); context.fillText(right, cx + cx / 2 + 30 * k, cy + 4 * k, cx - 150 * k);
    texture.needsUpdate = true;
  };
  paint(null);
  const image = new Image();
  image.onload = () => paint(image);
  image.src = url;
  return texture;
}
