// 背景（夜の遺跡）を手続き生成する。静的レイヤーは起動時に 1 回だけ描いてキャッシュ。
import { mulberry32, hash2 } from './raster.js';
import { pixelCircle, softGlow } from './particles.js';

export const W = 320, H = 180, FLOOR = 142;

function layer() {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  return c;
}

export class Scene {
  constructor() {
    const rng = mulberry32(1234);
    this.rng = rng;
    this.back = layer();
    this.front = layer();
    this.stars = Array.from({ length: 70 }, () => [Math.floor(rng() * W), Math.floor(rng() * 95), rng() * 6.28, rng()]);
    this.flies = Array.from({ length: 14 }, () => ({ x: rng() * W, y: 75 + rng() * 62, ph: rng() * 6.28, sp: 0.4 + rng() * 0.8 }));
    this.torches = [[40, FLOOR - 38], [280, FLOOR - 38]];
    this.buildBack(rng);
    this.buildFront(rng);
  }

  buildBack(rng) {
    const ctx = this.back.getContext('2d');
    // 空: 帯状のグラデーションをディザで繋ぐ
    const sky = ['#07061a', '#0d0b26', '#151032', '#1f1440', '#2c1a4a', '#3d2150', '#522a56'];
    for (let y = 0; y < 128; y++) {
      const f = (y / 128) * (sky.length - 1);
      const i = Math.floor(f), fr = f - i;
      for (let x = 0; x < W; x++) {
        const th = hash2(x & 3, y & 3, 3);
        ctx.fillStyle = sky[Math.min(sky.length - 1, fr > th ? i + 1 : i)];
        ctx.fillRect(x, y, 1, 1);
      }
    }
    // 月
    const mx = 266, my = 54;
    ctx.fillStyle = '#3d2a58'; pixelCircle(ctx, mx, my, 22);
    ctx.fillStyle = '#5a4272'; pixelCircle(ctx, mx, my, 18.5);
    ctx.fillStyle = '#e9dcc0'; pixelCircle(ctx, mx, my, 15);
    ctx.fillStyle = '#fff6e0'; pixelCircle(ctx, mx - 2, my - 2, 12.5);
    ctx.fillStyle = '#d8c8a8';
    for (const [dx, dy, r] of [[-5, 2, 3], [4, -5, 2], [5, 5, 2.5], [-1, -7, 1.5]]) pixelCircle(ctx, mx + dx, my + dy, r);
    // 遠くの山
    const ridge = (base, amp, f1, f2, color, seed) => {
      ctx.fillStyle = color;
      for (let x = 0; x < W; x++) {
        const h = base - amp * (0.55 * Math.sin(x * f1 + seed) + 0.3 * Math.sin(x * f2 + seed * 2) + 0.15 * Math.sin(x * 0.11 + seed));
        ctx.fillRect(x, Math.round(h), 1, H);
      }
    };
    ridge(98, 20, 0.018, 0.047, '#241a44', 1);
    ridge(110, 14, 0.025, 0.061, '#1c1538', 4);
    // 霧の帯
    for (let y = 92; y < 128; y++) {
      ctx.globalAlpha = 0.18 * Math.sin(((y - 92) / 36) * Math.PI);
      ctx.fillStyle = '#7a5c9a';
      ctx.fillRect(0, y, W, 1);
    }
    ctx.globalAlpha = 1;
    // 城の廃墟シルエット
    ctx.fillStyle = '#140f2a';
    const tower = (x, w, h, crenel = true) => {
      ctx.fillRect(x, FLOOR - h, w, h);
      if (crenel) for (let i = 0; i < w; i += 4) ctx.fillRect(x + i, FLOOR - h - 3, 2, 3);
    };
    tower(112, 15, 76); tower(127, 52, 48); tower(179, 12, 88); tower(191, 34, 54); tower(225, 10, 64);
    ctx.fillRect(182, FLOOR - 100, 6, 12);
    ctx.beginPath(); ctx.moveTo(177, FLOOR - 88); ctx.lineTo(185, FLOOR - 104); ctx.lineTo(193, FLOOR - 88); ctx.fill();
    // 窓の灯り（後で発光レイヤーにも足す）
    this.windows = [[118, FLOOR - 62], [184, FLOOR - 76], [184, FLOOR - 58], [145, FLOOR - 36], [203, FLOOR - 40], [229, FLOOR - 50]];
    for (const [x, y] of this.windows) {
      ctx.fillStyle = '#ffb054'; ctx.fillRect(x, y, 2, 3);
      ctx.fillStyle = '#ffe2a0'; ctx.fillRect(x, y, 1, 1);
    }
    // 木々（丸い樹冠を重ねる）
    const tree = (x, y, s, dark, mid) => {
      ctx.fillStyle = dark;
      ctx.fillRect(x - 1, y, 3, FLOOR - y);
      for (let i = 0; i < 7; i++) {
        const a = rng() * 6.28, d = rng() * 7 * s;
        pixelCircle(ctx, x + Math.cos(a) * d, y - 8 * s + Math.sin(a) * d * 0.7, (6 + rng() * 4) * s);
      }
      ctx.fillStyle = mid;
      for (let i = 0; i < 4; i++) pixelCircle(ctx, x - 3 * s + rng() * 4, y - 12 * s + rng() * 4, (3 + rng() * 2) * s);
    };
    for (let x = -10; x < W + 10; x += 22 + rng() * 18) {
      if (x > 100 && x < 245) continue;
      tree(x, FLOOR - 26 - rng() * 14, 1 + rng() * 0.5, '#100c22', '#1a1636');
    }
    // 柱と松明
    for (const [tx] of this.torches) {
      ctx.fillStyle = '#1a1428'; ctx.fillRect(tx - 6, FLOOR - 34, 12, 34);
      ctx.fillStyle = '#2e2640'; ctx.fillRect(tx - 5, FLOOR - 34, 10, 34);
      ctx.fillStyle = '#3e3456'; ctx.fillRect(tx - 5, FLOOR - 34, 3, 34);
      for (let y = FLOOR - 30; y < FLOOR; y += 7) { ctx.fillStyle = '#1a1428'; ctx.fillRect(tx - 5, y, 10, 1); }
      ctx.fillStyle = '#1a1428'; ctx.fillRect(tx - 8, FLOOR - 37, 16, 4);
      ctx.fillStyle = '#4a3f66'; ctx.fillRect(tx - 7, FLOOR - 37, 14, 1);
      ctx.fillStyle = '#5a3a1e'; ctx.fillRect(tx - 3, FLOOR - 41, 6, 4);
      ctx.fillStyle = '#2a1a10'; ctx.fillRect(tx - 3, FLOOR - 38, 6, 1);
    }
    // 地面: 石畳 + 土
    for (let y = FLOOR; y < H; y++) {
      const t = (y - FLOOR) / (H - FLOOR);
      ctx.fillStyle = t < 0.5 ? '#2a2036' : '#1d1628';
      ctx.fillRect(0, y, W, 1);
    }
    let x = 0, row = 0;
    for (let y = FLOOR; y < FLOOR + 22; y += 7, row++) {
      x = row % 2 ? -6 : 0;
      while (x < W) {
        const w = 10 + Math.floor(rng() * 8);
        const shade = rng();
        ctx.fillStyle = '#140e1e'; ctx.fillRect(x, y, w, 7);
        ctx.fillStyle = shade < 0.5 ? '#3a2e4a' : '#42354f'; ctx.fillRect(x + 1, y + 1, w - 2, 5);
        ctx.fillStyle = '#56486a'; ctx.fillRect(x + 1, y + 1, w - 2, 1);
        ctx.fillStyle = '#2c2238'; ctx.fillRect(x + 1, y + 5, w - 2, 1);
        if (rng() < 0.25) { ctx.fillStyle = '#2c2238'; ctx.fillRect(x + 2 + Math.floor(rng() * (w - 4)), y + 2, 1, 2); }
        x += w;
      }
    }
    ctx.fillStyle = '#6a5a80'; ctx.fillRect(0, FLOOR, W, 1);
    // 床の縁の草
    for (let gx = 0; gx < W; gx++) {
      const h = hash2(gx, 0, 5);
      if (h < 0.55) continue;
      const gh = 1 + Math.floor(hash2(gx, 1, 5) * 3);
      ctx.fillStyle = h > 0.85 ? '#5a8a4a' : '#2f5a3e';
      ctx.fillRect(gx, FLOOR - gh, 1, gh);
    }
    for (let i = 0; i < 9; i++) {
      const fx = Math.floor(rng() * W);
      ctx.fillStyle = ['#f0a0c8', '#a0c8f0', '#f6e08a'][i % 3];
      ctx.fillRect(fx, FLOOR - 3, 1, 1);
    }
  }

  buildFront(rng) {
    const ctx = this.front.getContext('2d');
    // 手前の草むら（シルエット）
    ctx.fillStyle = '#0a0714';
    for (const [cx, w] of [[0, 56], [W, 64]]) {
      for (let i = 0; i < w; i++) {
        const x = cx === 0 ? i : W - i;
        const h = (1 - i / w) * 26 + hash2(x, 3, 9) * 10;
        ctx.fillRect(x, H - h, 1, h);
      }
    }
    for (let i = 0; i < 26; i++) {
      const x = rng() < 0.5 ? rng() * 60 : W - rng() * 66;
      const h = 10 + rng() * 22;
      ctx.beginPath(); ctx.moveTo(x - 2, H); ctx.lineTo(x + (rng() - 0.5) * 10, H - h); ctx.lineTo(x + 2, H); ctx.fill();
    }
  }

  drawBack(ctx, glow, t) {
    ctx.drawImage(this.back, 0, 0);
    // 星のまたたき
    for (const [x, y, ph, b] of this.stars) {
      const tw = 0.5 + 0.5 * Math.sin(t * (1 + b * 2) + ph);
      if (tw < 0.25) continue;
      ctx.fillStyle = tw > 0.85 && b > 0.7 ? '#ffffff' : b > 0.5 ? '#b8b0e0' : '#7a70a8';
      ctx.fillRect(x, y, 1, 1);
    }
    softGlow(glow, 266, 54, 60, '#6a5aa0', 0.5);
    for (const [x, y] of this.windows) softGlow(glow, x + 1, y + 1, 6, '#ff9a40', 0.5 + 0.2 * Math.sin(t * 3 + x));
  }

  // 松明の炎（ピクセルで揺らす）
  drawTorches(ctx, glow, t) {
    for (const [tx, ty] of this.torches) {
      const fl = Math.sin(t * 13 + tx) * 0.5 + Math.sin(t * 7.3 + tx * 2) * 0.5;
      const h = 9 + fl * 2;
      const cols = ['#c0301c', '#ff7a1c', '#ffc040', '#fff2b0'];
      for (let i = 0; i < cols.length; i++) {
        const k = 1 - i * 0.22;
        ctx.fillStyle = cols[i];
        for (let y = 0; y < h * k; y++) {
          const w = Math.max(0, (1 - y / (h * k)) * 3.4 * k);
          const sway = Math.round(Math.sin(t * 10 + y * 0.6 + tx) * (y / h) * 1.5);
          ctx.fillRect(Math.round(tx - w + sway), ty - 4 - y + i, Math.max(1, Math.round(w * 2)), 1);
        }
      }
      softGlow(glow, tx, ty - 8, 46 + fl * 4, '#ff8a3a', 0.75);
      softGlow(glow, tx, ty - 8, 12, '#ffe0a0', 0.8);
      // 地面に落ちる光
      ctx.globalAlpha = 0.12 + fl * 0.02;
      ctx.fillStyle = '#ff9a50';
      for (let y = FLOOR; y < FLOOR + 14; y++) {
        const w = 40 - (y - FLOOR) * 1.2;
        ctx.fillRect(Math.round(tx - w), y, Math.round(w * 2), 1);
      }
      ctx.globalAlpha = 1;
    }
  }

  drawFront(ctx, glow, t) {
    // 蛍
    for (const f of this.flies) {
      const x = f.x + Math.sin(t * f.sp + f.ph) * 18;
      const y = f.y + Math.cos(t * f.sp * 1.3 + f.ph) * 8;
      const on = 0.5 + 0.5 * Math.sin(t * 2.2 + f.ph * 3);
      if (on < 0.2) continue;
      ctx.fillStyle = '#e8ff9a';
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      softGlow(glow, x + 0.5, y + 0.5, 5, '#c8ff6a', on * 0.8);
    }
    ctx.drawImage(this.front, 0, 0);
  }
}
