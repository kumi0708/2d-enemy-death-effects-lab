// README 用の画像・GIF を書き出す開発ツール
// 使い方:
//   (プロジェクト直下で) python3 -m http.server 8765
//   cd tools && npm install && node capture.mjs
// 環境変数 CHROME でブラウザのパスを指定可能（既定は macOS の Google Chrome）
import puppeteer from 'puppeteer-core';
import gifenc from 'gifenc';
const { GIFEncoder, quantize, applyPalette } = gifenc;
import { writeFileSync, mkdirSync } from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:8765';
const OUT = new URL('../docs/images/', import.meta.url).pathname;
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const only = process.argv[2];
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.setViewport({ width: 1400, height: 1000, deviceScaleFactor: 1 });

async function open(url) {
  await page.goto(BASE + url, { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.ready === true', { timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
}

// #view の一部を縮小なし/整数縮小で RGBA として取り出す
async function grab(crop, scale) {
  const b64 = await page.evaluate(([x, y, w, h, s]) => {
    const c = document.createElement('canvas');
    c.width = Math.round(w / s); c.height = Math.round(h / s);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = s > 1 ? true : false;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(window.lab.view, x, y, w, h, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let bin = '';
    for (let i = 0; i < d.length; i += 0x8000) bin += String.fromCharCode.apply(null, d.subarray(i, i + 0x8000));
    return btoa(bin);
  }, [...crop, scale]);
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

async function gif(name, { setup, ticks, every = 2, crop = [0, 0, 1280, 720], scale = 2, pre = 0 }) {
  if (only && !name.includes(only)) return;
  await page.evaluate(setup);
  if (pre) await page.evaluate((n) => window.lab.run(n), pre);
  const enc = GIFEncoder();
  const w = Math.round(crop[2] / scale), h = Math.round(crop[3] / scale);
  for (let t = 0; t < ticks; t += every) {
    await page.evaluate((n) => window.lab.run(n), every);
    const rgba = await grab(crop, scale);
    const palette = quantize(rgba, 256, { format: 'rgb565' });
    const index = applyPalette(rgba, palette, 'rgb565');
    enc.writeFrame(index, w, h, { palette, delay: Math.round((every / 60) * 1000) });
  }
  enc.finish();
  writeFileSync(OUT + name, enc.bytes());
  console.log('gif', name, (enc.bytes().length / 1024).toFixed(0) + 'KB');
}

const STYLES = ['animation', 'poof', 'knockdown', 'dissolve', 'sink', 'ghost'];

// ---- GIF ----
for (const lang of ['ja', 'en']) {
  await open(`/index.html?capture=1&lang=${lang}`);
  await gif(`hero-${lang}.gif`, { setup: () => { window.lab.set({ mode: 'compare', enemy: 0, auto: false }); window.lab.run(24); window.lab.attack(); }, ticks: 108, scale: 2 });
}
await open('/index.html?capture=1&lang=en');
await gif('compare-skeleton.gif', { setup: () => { window.lab.set({ mode: 'compare', enemy: 1, auto: false }); window.lab.run(24); window.lab.attack(); }, ticks: 108, scale: 2 });
await gif('compare-slime.gif', { setup: () => { window.lab.set({ mode: 'compare', enemy: 2, auto: false }); window.lab.run(24); window.lab.attack(); }, ticks: 108, scale: 2 });
for (const [i, s] of STYLES.entries()) {
  // 単体モード: 騎士が斬って敵が死ぬまでを切り出し
  await gif(`style-${s}.gif`, {
    setup: `window.lab.set({ mode: 'single', enemy: 0, style: ${i}, auto: false, debug: false }); window.lab.run(20); window.lab.attack();`,
    ticks: 120, crop: [88 * 4, 48 * 4, 136 * 4, 100 * 4], scale: 2,
  });
}
await gif('debug-dissolve.gif', { setup: `window.lab.set({ mode: 'single', enemy: 0, style: 3, auto: false, debug: true }); window.lab.run(20); window.lab.attack();`, ticks: 90, scale: 2 });
await gif('debug-knockdown.gif', { setup: `window.lab.set({ mode: 'single', enemy: 1, style: 2, auto: false, debug: true }); window.lab.run(20); window.lab.attack();`, ticks: 100, scale: 2 });

// ---- 画面全体のスクリーンショット ----
if (!only || only === 'ui') {
  for (const lang of ['ja', 'en']) {
    await open(`/index.html?capture=1&lang=${lang}`);
    await page.evaluate(() => { window.lab.set({ mode: 'single', enemy: 0, style: 3, auto: false }); window.lab.run(20); window.lab.attack(); window.lab.run(26); });
    await page.screenshot({ path: OUT + `ui-${lang}.png` });
    console.log('png', `ui-${lang}.png`);
  }
}

// ---- 解説図 ----
if (!only || only === 'fig') {
  for (const lang of ['ja', 'en']) {
    mkdirSync(OUT + lang, { recursive: true });
    await open(`/tools/figures.html?lang=${lang}`);
    const names = await page.$$eval('figure', (fs) => fs.map((f) => f.dataset.name));
    for (const n of names) {
      const el = await page.$(`figure[data-name="${n}"] canvas`);
      await el.screenshot({ path: `${OUT}${lang}/${n}.png` });
    }
    console.log('figures', lang, names.join(', '));
  }
}
await browser.close();
