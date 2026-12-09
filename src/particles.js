// パーティクル（埃・火花・火の粉・霊気など）と、ピクセル単位の描画ヘルパー

// 1px 単位の塗りつぶし円（アンチエイリアスなし）
export function pixelCircle(ctx, cx, cy, r) {
  if (r <= 0.3) return;
  const x0 = Math.floor(cx - r), x1 = Math.ceil(cx + r);
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    const dy = y + 0.5 - cy;
    const span = r * r - dy * dy;
    if (span < 0) continue;
    const s = Math.sqrt(span);
    const a = Math.max(x0, Math.round(cx - s)), b = Math.min(x1, Math.round(cx + s));
    if (b > a) ctx.fillRect(a, y, b - a, 1);
  }
}

// 発光レイヤー用のやわらかい円
export function softGlow(ctx, x, y, r, color, a = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = a;
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

export class Particles {
  constructor(rng) {
    this.rng = rng;
    this.list = [];
  }
  r(a, b) { return a + (b - a) * this.rng(); }

  // 着地・床抜けの埃
  dust(x, y, n = 6, spread = 8, dir = 0) {
    for (let i = 0; i < n; i++) {
      this.list.push({
        type: 'dust', x: x + this.r(-spread, spread), y: y - this.r(0, 2),
        vx: this.r(-14, 14) + dir * 18, vy: this.r(-16, -4), r: this.r(1.6, 3.4),
        life: this.r(0.35, 0.6), age: 0,
      });
    }
  }
  // 斬撃の火花
  sparks(x, y, n = 10, dir = 1) {
    for (let i = 0; i < n; i++) {
      const a = this.r(-1.2, 1.2) + (dir > 0 ? 0 : Math.PI);
      const sp = this.r(70, 190);
      this.list.push({ type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: this.r(0.12, 0.3), age: 0 });
    }
  }
  // 衝撃リング
  ring(x, y, color = '#ffffff') {
    this.list.push({ type: 'ring', x, y, life: 0.22, age: 0, color });
  }
  // ディゾルブの火の粉（記事: 12〜24 px/s で上昇、寿命 0.3〜0.55 秒）
  ember(x, y, color) {
    this.list.push({ type: 'ember', x, y, vx: this.r(-4, 4), vy: -this.r(12, 24), life: this.r(0.3, 0.55), age: 0, color, ph: this.r(0, 6.28) });
  }
  // ゴーストの霊気
  wisp(x, y) {
    this.list.push({ type: 'wisp', x, y, vx: this.r(-5, 5), vy: -this.r(14, 30), life: this.r(0.4, 0.8), age: 0, r: this.r(0.8, 1.8) });
  }
  // 出現時のきらめき
  twinkle(x, y, color = '#ffffff') {
    this.list.push({ type: 'twinkle', x, y, life: 0.35, age: 0, color });
  }

  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      switch (p.type) {
        case 'dust':
          p.vx *= Math.pow(0.02, dt); p.vy *= Math.pow(0.05, dt);
          p.x += p.vx * dt; p.y += p.vy * dt; break;
        case 'spark':
          p.vy += 420 * dt; p.vx *= Math.pow(0.1, dt);
          p.x += p.vx * dt; p.y += p.vy * dt; break;
        case 'ember':
          p.x += (p.vx + Math.sin(p.ph + p.age * 14) * 6) * dt; p.y += p.vy * dt; break;
        case 'wisp':
          p.x += (p.vx + Math.sin(p.age * 9 + p.r * 5) * 8) * dt; p.y += p.vy * dt; break;
      }
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  draw(lo, glow) {
    for (const p of this.list) {
      const k = p.age / p.life;
      switch (p.type) {
        case 'dust': {
          const r = p.r * (1 + k * 0.6);
          lo.globalAlpha = 1 - k * k;
          lo.fillStyle = '#3a3044';
          pixelCircle(lo, p.x, p.y, r + 0.8);
          lo.fillStyle = k < 0.5 ? '#a89a90' : '#7c6e70';
          pixelCircle(lo, p.x, p.y, r);
          lo.fillStyle = '#d8ccc0';
          pixelCircle(lo, p.x - r * 0.3, p.y - r * 0.35, r * 0.45);
          lo.globalAlpha = 1;
          break;
        }
        case 'spark': {
          const len = 0.03;
          lo.strokeStyle = k < 0.4 ? '#ffffff' : '#ffe08a';
          lo.lineWidth = 1;
          lo.beginPath();
          lo.moveTo(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5);
          lo.lineTo(Math.round(p.x - p.vx * len) + 0.5, Math.round(p.y - p.vy * len) + 0.5);
          lo.stroke();
          softGlow(glow, p.x, p.y, 5, '#ffd27a', 1 - k);
          break;
        }
        case 'ring': {
          const r = 3 + k * 16;
          glow.globalAlpha = 1 - k;
          glow.strokeStyle = p.color;
          glow.lineWidth = 2 * (1 - k) + 0.5;
          glow.beginPath(); glow.arc(p.x, p.y, r, 0, Math.PI * 2); glow.stroke();
          glow.globalAlpha = 1;
          break;
        }
        case 'ember': {
          lo.globalAlpha = 1 - k * k;
          lo.fillStyle = k < 0.5 ? '#ffffff' : p.color;
          lo.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
          lo.globalAlpha = 1;
          softGlow(glow, p.x + 0.5, p.y + 0.5, 3.5, p.color, (1 - k) * 0.9);
          break;
        }
        case 'wisp': {
          lo.globalAlpha = (1 - k) * 0.7;
          lo.fillStyle = '#bfe0ff';
          pixelCircle(lo, p.x, p.y, p.r * (1 - k * 0.5));
          lo.globalAlpha = 1;
          softGlow(glow, p.x, p.y, 5, '#7fb6ff', (1 - k) * 0.6);
          break;
        }
        case 'twinkle': {
          const s = Math.sin(k * Math.PI) * 5;
          lo.fillStyle = p.color;
          lo.fillRect(Math.round(p.x - s), Math.round(p.y), Math.round(s * 2) + 1, 1);
          lo.fillRect(Math.round(p.x), Math.round(p.y - s), 1, Math.round(s * 2) + 1);
          softGlow(glow, p.x, p.y, 7, p.color, 1 - k);
          break;
        }
      }
    }
  }
}
