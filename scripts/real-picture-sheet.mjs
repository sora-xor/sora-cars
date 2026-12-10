#!/usr/bin/env node
// real-picture-sheet.mjs: lays labelled images side by side (and in rows) on one sheet for a before/after judgement
// (round 27; replaces the untracked tmp/pixel-art/sheet.mjs).
//
//   node scripts/real-picture-sheet.mjs --out output/r27/x/sheet.png --row "BEFORE=a.png,AFTER=b.png,TARGET=art/reference/real-target-v1.png"
//     [--row "..." (more rows)] [--width 960 (each cell's width in pixels)]
//     [--crop x,y,w,h (shares of each image, 0..1: every cell shows that part, enlarged; e.g. 0.3,0.5,0.4,0.4)]
//     [--title "text"]
// Each cell is `LABEL=path`. Images keep their aspect; a crop is taken from each image's own size.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { chromium } from 'playwright';

const rows = [];
const cfg = { out: 'output/r27/sheet.png', width: '960', crop: '', title: '' };
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i].replace(/^--/, ''), value = process.argv[i + 1];
  if (value === undefined) throw new Error(`Incomplete option ${process.argv[i]}`);
  if (key === 'row') rows.push(value); else if (key in cfg) cfg[key] = value; else throw new Error(`Unknown option ${process.argv[i]}`);
}
if (!rows.length) throw new Error('Give at least one --row "LABEL=path,LABEL=path"');
const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const cells = await Promise.all(rows.map(row => Promise.all(row.split(',').map(async cell => {
  const at = cell.indexOf('='), label = cell.slice(0, at), path = cell.slice(at + 1);
  const data = await readFile(resolve(path));
  return { label, src: `data:${mime[extname(path).toLowerCase()] ?? 'image/png'};base64,${data.toString('base64')}` };
}))));
const crop = cfg.crop ? cfg.crop.split(',').map(Number) : null;
const cell = Number(cfg.width);
let browser;
try { browser = await chromium.launch({ headless: true }); }
catch { browser = await chromium.launch({ headless: true, channel: 'chrome' }); }
try {
  const page = await browser.newPage({ viewport: { width: cell * Math.max(...cells.map(r => r.length)) + 16, height: 600 }, deviceScaleFactor: 1 });
  await page.setContent('<body style="margin:0;background:#111;color:#eee;font:600 18px system-ui,sans-serif"><div id="sheet" style="display:inline-block;padding:8px"></div></body>');
  await page.evaluate(async ({ cells, crop, cell, title }) => {
    const sheet = document.querySelector('#sheet');
    if (title) { const h = document.createElement('div'); h.textContent = title; h.style.cssText = 'padding:2px 4px 8px'; sheet.append(h); }
    for (const row of cells) {
      const line = document.createElement('div'); line.style.cssText = 'display:flex;gap:4px;margin-bottom:4px;align-items:flex-start';
      for (const { label, src } of row) {
        const image = new Image(); image.src = src; await image.decode();
        const [x, y, w, h] = crop ?? [0, 0, 1, 1];
        const sw = image.naturalWidth * w, sh = image.naturalHeight * h;
        const canvas = document.createElement('canvas'); canvas.width = cell; canvas.height = Math.round(cell * sh / sw);
        const ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = sw > cell; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, image.naturalWidth * x, image.naturalHeight * y, sw, sh, 0, 0, canvas.width, canvas.height);
        const box = document.createElement('div'); box.style.cssText = 'position:relative;line-height:0';
        const tag = document.createElement('div'); tag.textContent = label;
        tag.style.cssText = 'position:absolute;left:0;top:0;line-height:1.2;padding:3px 8px;background:rgba(0,0,0,.72)';
        box.append(canvas, tag); line.append(box);
      }
      sheet.append(line);
    }
  }, { cells, crop, cell, title: cfg.title });
  const out = resolve(cfg.out);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, await page.locator('#sheet').screenshot({ type: 'png' }));
  console.log(out);
} finally {
  await browser.close();
}
