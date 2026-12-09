// 手続き的ピクセルアート・ラスタライザ
// 楕円・カプセル・多角形などの「パーツ」を、ポーズ（関節の回転・移動）付きで
// 1px 単位にラスタライズし、陰影ディザ・セレクティブアウトラインまで自動でかける。
// 画像ファイルを一切使わずにキャラクターのフレームを生成するための仕組み。

// 4x4 Bayer 行列（-0.5〜+0.5 に正規化）: 陰影の階調をディザで混ぜる
export const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

export function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// 光源は左上手前
const L = (() => {
  const v = [-0.55, -0.72, 0.42];
  const m = Math.hypot(...v);
  return v.map((x) => x / m);
})();

// ---- 2x3 アフィン行列 ----
const mul = (a, b) => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];
const tr = (x, y) => [1, 0, 0, 1, x, y];
const rot = (r) => [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0];
const scl = (x, y) => [x, 0, 0, y, 0, 0];
function inv(m) {
  const det = m[0] * m[3] - m[1] * m[2];
  const a = m[3] / det, b = -m[1] / det, c = -m[2] / det, d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}

// ---- 形状判定: 内側なら疑似法線 [nx, ny] を返す ----
function hitShape(s, x, y) {
  switch (s.shape) {
    case 'ellipse': {
      let dx = x - s.cx, dy = y - s.cy;
      if (s.rot) {
        const c = Math.cos(-s.rot), si = Math.sin(-s.rot);
        [dx, dy] = [dx * c - dy * si, dx * si + dy * c];
      }
      const u = dx / s.rx, v = dy / s.ry;
      const d = u * u + v * v;
      return d <= 1 ? [u, v] : null;
    }
    case 'capsule': {
      const vx = s.x2 - s.x1, vy = s.y2 - s.y1;
      const len2 = vx * vx + vy * vy || 1;
      let t = ((x - s.x1) * vx + (y - s.y1) * vy) / len2;
      t = Math.max(0, Math.min(1, t));
      const r = s.r1 + ((s.r2 ?? s.r1) - s.r1) * t;
      const px = x - (s.x1 + vx * t), py = y - (s.y1 + vy * t);
      const d = Math.hypot(px, py);
      return d <= r ? [px / r, py / r] : null;
    }
    case 'rect': {
      if (x < s.x || y < s.y || x > s.x + s.w || y > s.y + s.h) return null;
      return [((x - s.x) / s.w) * 1.2 - 0.6, ((y - s.y) / s.h) * 1.2 - 0.6];
    }
    case 'poly': {
      const p = s.pts;
      let inside = false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [xi, yi] = p[i], [xj, yj] = p[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (!inside) return null;
      if (!s._bb) {
        const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
        s._bb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      }
      const [x0, y0, x1, y1] = s._bb;
      return [((x - x0) / (x1 - x0 || 1)) * 1.1 - 0.55, ((y - y0) / (y1 - y0 || 1)) * 1.3 - 0.65];
    }
  }
  return null;
}

// グループ（関節）のワールド行列を親から順に求める
function groupMatrices(def, pose) {
  const out = {};
  const solve = (name) => {
    if (out[name]) return out[name];
    const g = def.groups[name];
    const p = (pose && pose[name]) || {};
    const parent = g.parent ? solve(g.parent) : [1, 0, 0, 1, 0, 0];
    const [px, py] = g.pivot || [0, 0];
    let m = mul(parent, tr(px + (p.dx || 0), py + (p.dy || 0)));
    m = mul(m, rot(p.rot || 0));
    m = mul(m, scl(p.sx ?? 1, p.sy ?? 1));
    m = mul(m, tr(-px, -py));
    out[name] = m;
    return m;
  };
  for (const name in def.groups) solve(name);
  const invs = {};
  for (const name in out) invs[name] = inv(out[name]);
  return invs;
}

/**
 * キャラクター定義とポーズからフレームを生成する
 * 戻り値: { w, h, ox, oy, data(RGBA), part(Int16 パーツID) }
 * ox, oy はフレーム内での「足元（原点）」の位置
 */
export function rasterize(def, pose = {}, opts = {}) {
  const w = opts.w ?? def.frame[0], h = opts.h ?? def.frame[1];
  const ox = opts.ox ?? Math.floor(w / 2), oy = opts.oy ?? h - 3;
  const invs = groupMatrices(def, pose);
  // 描画順（後ろ→前）。ポーズで z を上書きできる
  const parts = def.parts
    .map((p, i) => ({ p, i, z: (p.z ?? i) + ((pose[p.g] && pose[p.g].z) || 0) }))
    .sort((a, b) => b.z - a.z);
  const ramps = def.parts.map((p) => p.ramp.map(hexToRgb));
  const outlineRgb = hexToRgb(def.outline || '#140c1c');

  const N = w * h;
  const colorIdx = new Int16Array(N).fill(-1);
  const partId = new Int16Array(N).fill(-1);
  const zOf = new Float32Array(N);

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const wx = px - ox + 0.5, wy = py - oy + 0.5;
      for (const { p, i, z } of parts) {
        const m = invs[p.g];
        const lx = m[0] * wx + m[2] * wy + m[4];
        const ly = m[1] * wx + m[3] * wy + m[5];
        const n = hitShape(p, lx, ly);
        if (!n) continue;
        const k = py * w + px;
        const ramp = ramps[i];
        let idx;
        if (p.flat !== undefined) idx = p.flat;
        else {
          const nx = Math.max(-1, Math.min(1, n[0])), ny = Math.max(-1, Math.min(1, n[1]));
          const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
          const lam = nx * L[0] + ny * L[1] + nz * L[2];
          let s = 0.38 + 0.62 * lam + (p.bias || 0);
          s += BAYER4[(py & 3) * 4 + (px & 3)] * 0.28; // 階調の境目をディザで混ぜる
          idx = Math.max(0, Math.min(ramp.length - 1, Math.floor(s * ramp.length)));
        }
        colorIdx[k] = idx;
        partId[k] = i;
        zOf[k] = z;
        break;
      }
    }
  }

  const data = new Uint8ClampedArray(N * 4);
  for (let k = 0; k < N; k++) {
    const pi = partId[k];
    if (pi < 0) continue;
    let c = ramps[pi][colorIdx[k]];
    if (opts.mode === 'parts') c = PART_COLORS[pi % PART_COLORS.length];
    // 内側の線: 手前のパーツと接している奥のピクセルを 1 段暗くする
    const px = k % w, py = (k / w) | 0;
    if (def.parts[pi].noInner !== true && (opts.mode === undefined || opts.mode === 'inner')) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x2 = px + dx, y2 = py + dy;
        if (x2 < 0 || y2 < 0 || x2 >= w || y2 >= h) continue;
        const k2 = y2 * w + x2;
        const pj = partId[k2];
        if (pj >= 0 && pj !== pi && zOf[k2] > zOf[k] && def.parts[pj].line !== false && def.parts[pj].flat === undefined) {
          c = ramps[pi][0];
          break;
        }
      }
    }
    data[k * 4] = c[0]; data[k * 4 + 1] = c[1]; data[k * 4 + 2] = c[2]; data[k * 4 + 3] = 255;
  }
  // 外側のアウトライン（セレクティブ: 隣のパーツの最暗色をさらに暗くした色）
  const outline = new Uint8ClampedArray(data);
  if (opts.mode) return { w, h, ox, oy, data, part: partId };
  for (let k = 0; k < N; k++) {
    if (partId[k] >= 0) continue;
    const px = k % w, py = (k / w) | 0;
    let nb = -1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x2 = px + dx, y2 = py + dy;
      if (x2 < 0 || y2 < 0 || x2 >= w || y2 >= h) continue;
      if (partId[y2 * w + x2] >= 0) { nb = partId[y2 * w + x2]; break; }
    }
    if (nb < 0) continue;
    const d = ramps[nb][0];
    outline[k * 4] = (d[0] * 0.35 + outlineRgb[0] * 0.65) | 0;
    outline[k * 4 + 1] = (d[1] * 0.35 + outlineRgb[1] * 0.65) | 0;
    outline[k * 4 + 2] = (d[2] * 0.35 + outlineRgb[2] * 0.65) | 0;
    outline[k * 4 + 3] = 255;
    partId[k] = -2; // アウトライン
  }
  return { w, h, ox, oy, data: outline, part: partId };
}

// パーツ ID の可視化用カラー
const PART_COLORS = ['#ff6b6b', '#ffd93d', '#6bcB77', '#4d96ff', '#c77dff', '#ff9f68', '#2ec4b6', '#f72585', '#b5e48c', '#90e0ef', '#ffafcc', '#e9c46a'].map(hexToRgb);

// ImageData 化したキャンバスを作る（描画用キャッシュ）
export function frameToCanvas(f) {
  const c = document.createElement('canvas');
  c.width = f.w; c.height = f.h;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(f.data), f.w, f.h), 0, 0);
  return c;
}

// 不透明ピクセルの外接矩形
export function opaqueBounds(f) {
  let x0 = f.w, y0 = f.h, x1 = -1, y1 = -1;
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++)
      if (f.data[(y * f.w + x) * 4 + 3] > 0) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
  return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// 決定論的な疑似乱数
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 整数座標ハッシュ（0〜1）。シェーダーの hash 関数と同じ役割
export function hash2(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
