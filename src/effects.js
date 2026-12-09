// 6 種類の死亡エフェクト本体
// すべて「ゲーム内時間（秒）」で進み、ティックへの換算は tick() で行う。
// ピクセル単位の処理は compose() に集約している（GPU のフラグメントシェーダーと同じ考え方）。
import { hurtFrame, idleFrame, deathFrame } from './characters.js';
import { hash2, hexToRgb } from './raster.js';
import { pixelCircle, softGlow } from './particles.js';

export const TPS = 60;
// 秒 → ステップ数。+1e-6 が無いと 4/60 秒が 3 になる（浮動小数点の誤差対策）
export const tick = (t, size = 1 / TPS) => Math.floor(t / size + 1e-6);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export const STYLES = [
  { id: 'animation', key: '1' },
  { id: 'poof', key: '2' },
  { id: 'knockdown', key: '3' },
  { id: 'dissolve', key: '4' },
  { id: 'sink', key: '5' },
  { id: 'ghost', key: '6' },
];

// 各スタイルのフェーズ（タイムライン表示用、ゲーム内秒）
export const PHASES = {
  animation: [['anim', 0, 0.525], ['lie', 0.525, 0.92], ['fade', 0.92, 1.18]],
  poof: [['flash', 0, 0.36], ['puff', 0.36, 0.98]],
  knockdown: [['fall', 0, 0.15], ['lie', 0.15, 0.6], ['blink', 0.6, 1.04]],
  dissolve: [['dissolve', 0, 0.38], ['embers', 0.38, 0.93]],
  sink: [['hop', 0, 0.107], ['sink', 0.107, 0.37]],
  ghost: [['tint', 0, 0.067], ['rise', 0.06, 0.48]],
};

// ------------------------------------------------------------------
// ピクセル合成（シェーダー相当）
// ------------------------------------------------------------------
const work = document.createElement('canvas');
const wctx = work.getContext('2d');
const GHOST_TINT = [110 / 255, 150 / 255, 190 / 255];

/**
 * src: フレーム, u: ユニフォーム
 *  wx, wy  : 回転中心（回転なしなら足元）のワールド座標
 *  cx, cy  : フレーム内の回転中心（省略時は足元 ox, oy）
 *  rot     : 回転角（ラジアン）
 *  flash   : 0〜1 白への混合
 *  ghost   : 0〜1 淡い青への混合
 *  alpha   : 全体の不透明度
 *  floorY  : このワールド y 以下（下側）は描かない（沈み込み）
 *  dissolve: { v: Float32Array, t, prevT, edge:[外,内], onEmber(x,y) }
 *  heat    : デバッグ用に v をヒートマップ表示
 */
export function compose(ctx, src, u) {
  const rot = u.rot || 0;
  const cx = u.cx ?? src.ox, cy = u.cy ?? src.oy;
  let ow = src.w, oh = src.h, ocx = cx, ocy = cy;
  if (rot) {
    const D = Math.ceil(Math.hypot(src.w, src.h)) + 2;
    ow = oh = D; ocx = ocy = D / 2;
  }
  const dstX = Math.round(u.wx - ocx), dstY = Math.round(u.wy - ocy);
  if (work.width < ow || work.height < oh) { work.width = Math.max(work.width, ow); work.height = Math.max(work.height, oh); }
  const img = wctx.createImageData(ow, oh);
  const out = img.data, sd = src.data;
  const c = Math.cos(rot), s = Math.sin(rot);
  const flash = u.flash || 0, ghost = u.ghost || 0, alpha = u.alpha ?? 1;
  const floorY = u.floorY ?? Infinity;
  const dz = u.dissolve;
  const e0 = dz && hexToRgb(dz.edge[0]), e1 = dz && hexToRgb(dz.edge[1]);

  for (let y = 0; y < oh; y++) {
    // 床より下はワールド y で切る（UV で切るとスプライトと一緒に動いてしまう）
    if (dstY + y >= floorY) break;
    for (let x = 0; x < ow; x++) {
      let sx = x, sy = y;
      if (rot) {
        // 出力ピクセル → 逆回転 → 元フレームの最近傍ピクセル
        const dx = x + 0.5 - ocx, dy = y + 0.5 - ocy;
        sx = Math.floor(c * dx + s * dy + cx);
        sy = Math.floor(-s * dx + c * dy + cy);
        if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
      }
      const si = sy * src.w + sx;
      if (sd[si * 4 + 3] === 0) continue;
      let r = sd[si * 4] / 255, g = sd[si * 4 + 1] / 255, b = sd[si * 4 + 2] / 255;

      if (dz) {
        const v = dz.v[si];
        // このフレームで閾値を越えたピクセルは 14 個に 1 個の割合で火の粉になる
        if (v > dz.prevT && v <= dz.t && hash2(sx, sy, 99) < 1 / 14) dz.onEmber(dstX + x, dstY + y);
        if (u.heat) {
          // デバッグ表示: v を青→黄で塗り、閾値付近を白く
          const near = Math.abs(v - dz.t) < 0.02;
          r = near ? 1 : v; g = near ? 1 : v * 0.8; b = near ? 1 : 1 - v;
          if (v <= dz.t) { r *= 0.25; g *= 0.25; b *= 0.25; }
        } else {
          if (v <= dz.t) continue; // discard
          if (v <= dz.t + 0.035) { r = e0[0] / 255; g = e0[1] / 255; b = e0[2] / 255; }
          else if (v <= dz.t + 0.075) { r = e1[0] / 255; g = e1[1] / 255; b = e1[2] / 255; }
        }
      }
      if (ghost > 0) {
        // 明るさを保ったまま淡い青に寄せる
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const k = 0.55 + lum * 1.1;
        r += (Math.min(1, GHOST_TINT[0] * k) - r) * ghost;
        g += (Math.min(1, GHOST_TINT[1] * k) - g) * ghost;
        b += (Math.min(1, GHOST_TINT[2] * k) - b) * ghost;
      }
      if (flash > 0) { r += (1 - r) * flash; g += (1 - g) * flash; b += (1 - b) * flash; }
      const o = (y * ow + x) * 4;
      out[o] = r * 255; out[o + 1] = g * 255; out[o + 2] = b * 255;
      out[o + 3] = alpha * 255 * (ghost > 0 ? 1 - 0.4 * ghost : 1);
    }
  }
  wctx.clearRect(0, 0, work.width, work.height);
  wctx.putImageData(img, 0, 0);
  ctx.drawImage(work, 0, 0, ow, oh, dstX, dstY, ow, oh);
  return { x: dstX, y: dstY, w: ow, h: oh };
}

// 回転後、中心から最も下にある不透明ピクセルまでの距離（角度ごとにキャッシュ）
const halfCache = new Map();
export function rotatedHalfY(src, cx, cy, r) {
  const key = src.canvas ? src : null;
  let m = key && halfCache.get(key);
  if (!m) { m = new Map(); if (key) halfCache.set(key, m); }
  const k = r.toFixed(4) + ':' + cx + ':' + cy;
  if (m.has(k)) return m.get(k);
  const c = Math.cos(r), s = Math.sin(r);
  let best = 0;
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    if (src.data[(y * src.w + x) * 4 + 3] === 0) continue;
    for (const dx of [x - cx, x + 1 - cx]) for (const dy of [y - cy, y + 1 - cy]) best = Math.max(best, s * dx + c * dy);
  }
  m.set(k, best);
  return best;
}

// ディゾルブ用の値 v = 0.3 × ノイズ + 0.7 × 被弾点からの正規化距離
export function dissolveField(f, hx, hy) {
  const v = new Float32Array(f.w * f.h).fill(2);
  let dmin = Infinity, dmax = -Infinity;
  const d = new Float32Array(f.w * f.h);
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
    const i = y * f.w + x;
    if (f.data[i * 4 + 3] === 0) continue;
    d[i] = Math.hypot(x + 0.5 - hx, y + 0.5 - hy);
    dmin = Math.min(dmin, d[i]); dmax = Math.max(dmax, d[i]);
  }
  const noise = new Float32Array(f.w * f.h), dist = new Float32Array(f.w * f.h);
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
    const i = y * f.w + x;
    if (f.data[i * 4 + 3] === 0) continue;
    // 3px セルのブロックノイズ 85% + 1px ノイズ 15%
    noise[i] = 0.85 * hash2(Math.floor(x / 3), Math.floor(y / 3), 7) + 0.15 * hash2(x, y, 13);
    dist[i] = (d[i] - dmin) / (dmax - dmin || 1);
    v[i] = 0.3 * noise[i] + 0.7 * dist[i];
  }
  return { v, noise, dist };
}

// 白点滅＋煙の「煙」: 輪郭付きの丸い塊 7 個を奥から順に描く
const PUFF = [[-8, 2, 6], [7, 3, 6], [0, -6, 7], [-4, 6, 5.5], [5, -2, 6.5], [-7, -5, 5], [2, 5, 6]];
export function drawPuff(ctx, glow, x, y, p, size = 1) {
  const rise = 7 * p;
  const blobs = PUFF.map(([bx, by, br], i) => {
    // 最初の 18% で最大まで膨らみ、その後 1 個ずつずらして縮む
    const grow = p < 0.18 ? 1 - Math.pow(1 - p / 0.18, 3) : 1;
    const start = 0.18 + i * 0.07;
    const shrink = 1 - smooth(start, Math.min(1, start + 0.45), p);
    return [x + bx * size * (0.7 + 0.3 * grow), y + by * size - rise, br * size * grow * shrink];
  });
  for (const [bx, by, br] of blobs) {
    if (br <= 0.4) continue;
    ctx.fillStyle = '#2b2238';
    pixelCircle(ctx, bx, by, br + 1); // 1px の輪郭
    ctx.fillStyle = '#9c94b4';
    pixelCircle(ctx, bx, by, br);
    ctx.fillStyle = '#d6d2e6';
    pixelCircle(ctx, bx - br * 0.18, by - br * 0.2, br * 0.78);
    ctx.fillStyle = '#ffffff';
    pixelCircle(ctx, bx - br * 0.38, by - br * 0.42, br * 0.32);
  }
  if (p < 0.3) softGlow(glow, x, y - rise, 26 * size, '#cfc8ff', (0.3 - p) * 1.6);
}

// ------------------------------------------------------------------
// Death: 1 体の敵の死亡演出
// ------------------------------------------------------------------
export class Death {
  constructor(enemy, style, fx) {
    this.e = enemy;
    this.style = style;
    this.fx = fx;
    this.age = 0;
    this.prevAge = 0;
    this.done = false;
    this.src = hurtFrame(enemy.char);
    const ch = enemy.char;
    if (style === 'knockdown') this.src = idleFrame(ch, 0); // 記事どおりアイドル画像を回すだけ
    if (style === 'dissolve') {
      const [hx, hy] = ch.hitPoint;
      this.hit = [this.src.ox + hx, this.src.oy + hy];
      this.field = dissolveField(this.src, this.hit[0], this.hit[1]);
    }
    this.events = new Set();
  }
  once(name, fn) { if (!this.events.has(name)) { this.events.add(name); fn(); } }

  update(dt) {
    this.prevAge = this.age;
    this.age += dt;
    const a = this.age, e = this.e, b = this.src.bounds;
    switch (this.style) {
      case 'animation':
        if (Math.min(7, tick(a, 0.075)) >= e.char.landFrame) this.once('land', () => this.fx.dust(e.x, e.y, 8, 10));
        if (a >= 1.18) this.done = true;
        break;
      case 'poof':
        if (a >= 0.36) this.once('puff', () => this.fx.twinkle(e.x, e.y - b.h / 2 - 4, '#e8e4ff'));
        if (a >= 0.98) this.done = true;
        break;
      case 'knockdown':
        if (tick(a) >= 9) this.once('land', () => this.fx.dust(e.x + 8, e.y, 7, 12, 1));
        if (a >= 1.04) this.done = true;
        break;
      case 'dissolve':
        if (a >= 0.38 + 0.56) this.done = true;
        break;
      case 'sink': {
        const drop = this.drop(a);
        if (drop > 0) this.once('cross', () => { this.fx.dust(e.x - b.w / 2, e.y, 3, 2, -1); this.fx.dust(e.x + b.w / 2, e.y, 3, 2, 1); });
        if (drop >= this.src.oy - b.y0 + 1) this.done = true;
        break;
      }
      case 'ghost': {
        const v = clamp01((a - 0.06) / 0.42);
        if (v > 0 && v < 0.85 && tick(a) % 3 === 0) this.fx.wisp(e.x + this.fx.r(-b.w / 3, b.w / 3), e.y - 34 * Math.pow(v, 1.6) - this.fx.r(4, b.h));
        if (a >= 0.48) this.done = true;
        break;
      }
    }
  }

  // 沈み込みの落下量（下向き +）: 初速 150px/s で上に跳ね、重力 1400px/s² で落ちる
  drop(t) { return Math.round(-150 * t + 0.5 * 1400 * t * t); }

  // 影の濃さ（0〜1）
  shadow() {
    const a = this.age;
    switch (this.style) {
      case 'animation': return 1 - clamp01((a - 0.92) / 0.26);
      case 'poof': return a < 0.36 ? 1 : 1 - clamp01((a - 0.36) / 0.2);
      case 'knockdown': return 1;
      case 'dissolve': return 1 - clamp01(a / 0.38);
      case 'sink': return 1 - clamp01(this.drop(a) / 20);
      case 'ghost': return 1 - clamp01(a / 0.3);
    }
    return 1;
  }

  draw(ctx, glow, opts = {}) {
    const a = this.age, e = this.e, ch = e.char, src = this.src;
    const info = { phase: '' };
    switch (this.style) {
      case 'animation': {
        const idx = Math.min(7, tick(a, 0.075)); // 8 フレーム × 0.075 秒
        const f = deathFrame(ch, idx);
        const alpha = 1 - clamp01((a - 0.92) / 0.26); // 0.92 秒横たわり 0.26 秒でフェード
        if (alpha > 0) compose(ctx, f, { wx: e.x, wy: e.y, alpha });
        info.frame = idx; info.alpha = alpha;
        break;
      }
      case 'poof': {
        if (a < 0.36) {
          const flash = Math.floor(tick(a) / 4) % 2 === 0 ? 1 : 0; // 4 ティック白 / 4 ティック通常
          compose(ctx, src, { wx: e.x, wy: e.y, flash });
          if (flash) softGlow(glow, e.x, e.y - src.bounds.h / 2, 18, '#ffffff', 0.45);
          info.flash = flash;
        } else {
          const p = clamp01((a - 0.36) / 0.62);
          const b = src.bounds;
          drawPuff(ctx, glow, e.x + (b.x0 + b.w / 2 - src.ox), e.y + (b.y0 + b.h / 2 - src.oy), p, Math.max(0.8, b.h / 30));
          info.puff = p;
        }
        break;
      }
      case 'knockdown': {
        const tk = tick(a);
        const deg = tk < 3 ? 15 : tk < 6 ? 35 : tk < 9 ? 60 : 90; // 3 ティックずつ 15°, 35°, 60° → 90°
        const r = (deg * Math.PI) / 180 * e.fallDir;
        const b = src.bounds;
        // 回転は中心基準。最下点がちょうど床に乗るよう中心の高さを決める
        // 記事の式は外接矩形の角を使う half_y = |w/2·sin a| + |h/2·cos a|。
        // 棍棒のように突き出た形だと角が透明で浮くため、ここでは実ピクセルの最下点を使う
        const halfY = rotatedHalfY(src, b.x0 + b.w / 2, b.y0 + b.h / 2, r);
        let lift = 0;
        // 着地直後 3 ティックは 1px 浮かせて跳ね、その後 3px 沈める（耳のはみ出し分）。
        // このゴブリンは耳が長いので kdSink で追加分を沈める
        const sink = 3 + (ch.kdSink || 0);
        if (deg === 90) lift = tk < 12 ? 1 - sink : -sink;
        const cx = b.x0 + b.w / 2, cy = b.y0 + b.h / 2;
        // 0.6 秒から 4 ティック消える / 4 ティック見える の点滅
        const hidden = a >= 0.6 && Math.floor((tk - 36) / 4) % 2 === 1;
        if (!hidden) compose(ctx, src, { wx: e.x + (cx - src.ox) + 0.5, wy: e.y - halfY - lift, cx, cy, rot: r });
        info.deg = deg; info.hidden = hidden; info.center = [e.x + (cx - src.ox), e.y - halfY - lift];
        break;
      }
      case 'dissolve': {
        const t = (a / 0.38) * 1.24 - 0.12; // -0.12 → 1.12 を 0.38 秒で
        const prevT = (this.prevAge / 0.38) * 1.24 - 0.12;
        if (t < 1.12 || opts.heat) {
          compose(ctx, src, {
            wx: e.x, wy: e.y, heat: opts.heat,
            dissolve: {
              v: this.field.v, t, prevT: this.drawnT ?? prevT, edge: ch.edge,
              onEmber: (x, y) => this.fx.ember(x, y, ch.ember),
            },
          });
          this.drawnT = t;
        }
        info.t = t;
        break;
      }
      case 'sink': {
        const drop = this.drop(a);
        compose(ctx, src, { wx: e.x, wy: e.y + drop, floorY: e.y });
        info.drop = drop;
        break;
      }
      case 'ghost': {
        const k = clamp01(a / (4 / 60)); // 4 ティックで完全にゴースト色
        const v = clamp01((a - 0.06) / 0.42);
        const rise = 34 * Math.pow(v, 1.6);
        const alpha = 1 - Math.pow(v, 1.3);
        const yy = e.y - Math.round(rise);
        compose(ctx, src, { wx: e.x, wy: yy, ghost: k, alpha });
        softGlow(glow, e.x, yy - src.bounds.h / 2, 22, '#6f9cff', alpha * k * 0.55);
        info.rise = rise; info.alpha = alpha;
        break;
      }
    }
    return info;
  }
}
