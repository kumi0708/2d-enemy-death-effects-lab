// メインループ: 固定 60 TPS・ヒットストップ・スロー・描画合成・UI
import { W, H, FLOOR, Scene } from './scene.js';
import { ENEMIES, knight, idleFrame, hurtFrame, poseFrame } from './characters.js';
import { Death, STYLES, PHASES, compose, tick, TPS } from './effects.js';
import { Particles, softGlow } from './particles.js';
import { mulberry32 } from './raster.js';
import { UI, STYLE_TEXT } from './i18n.js';

const S = 4; // 表示倍率
const params = new URLSearchParams(location.search);
const CAPTURE = params.has('capture');

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const lo = mk(W, H), glow = mk(W, H);
const lctx = lo.getContext('2d'), gctx = glow.getContext('2d');
const view = document.getElementById('view');
view.width = W * S; view.height = H * S;
const vctx = view.getContext('2d');

const scene = new Scene();
const SPEEDS = [1, 0.5, 0.25];

export const state = {
  lang: params.get('lang') === 'en' ? 'en' : (localStorage.getItem('lang') || 'ja'),
  mode: params.get('mode') === 'compare' ? 'compare' : 'single',
  enemy: 0,
  style: 0,
  auto: !CAPTURE,
  debug: params.has('debug'),
  speed: 0,
};

let world;

// ------------------------------------------------------------------
// ワールド
// ------------------------------------------------------------------
function makeEnemy(char, x, style) {
  return { char, x, y: FLOOR, state: 'spawn', t: 0, spawnT: 0, goneT: 0, hitTicks: 0, death: null, fallDir: 1, style };
}

export function reset() {
  const rng = mulberry32(42);
  const char = ENEMIES[state.enemy];
  world = {
    rng,
    fx: new Particles(rng),
    time: 0,
    ambient: 0,
    hitstop: 0,
    slowmo: 0,
    shake: 0,
    slashes: [],
    idleWait: 0,
    kills: 0,
    player: { x: 134, y: FLOOR, state: 'idle', age: 0, hit: false, t: 0 },
    enemies: state.mode === 'single'
      ? [makeEnemy(char, 172, null)]
      : STYLES.map((s, i) => makeEnemy(char, 27 + i * 53, s.id)),
  };
}

const styleOf = (e) => e.style || STYLES[state.style].id;

export function attack() {
  const p = world.player;
  const ready = world.enemies.every((e) => e.state === 'idle');
  if (!ready || world.hitstop > 0) return false;
  if (state.mode === 'single') {
    if (p.state !== 'idle') return false;
    p.state = 'attack'; p.age = 0; p.hit = false;
  } else {
    hitAll(); // 比較モードはプレイヤー無しで全員に同時ヒット
  }
  world.idleWait = 0;
  return true;
}

// 致命的な一撃: 9 ティック（0.15 秒）フリーズ → 0.2 秒スロー → 死亡開始
function hitAll() {
  for (const e of world.enemies) {
    if (e.state !== 'idle') continue;
    e.state = 'hit';
    e.hitTicks = 0;
    const hx = e.x + e.char.hitPoint[0], hy = e.y + e.char.hitPoint[1];
    world.fx.sparks(hx, hy, 12, 1);
    world.fx.ring(hx, hy);
    world.slashes.push({ x: hx, y: hy, age: 0 });
  }
  world.hitstop = 9;
  world.shake = 3;
}

function startDeaths() {
  for (const e of world.enemies) {
    if (e.state !== 'hit') continue;
    e.state = 'dying';
    e.death = new Death(e, styleOf(e), world.fx);
  }
  world.kills++;
}

export function step() {
  world.ambient += 1 / TPS;
  world.shake = Math.max(0, world.shake - 0.25);
  if (world.hitstop > 0) {
    // ヒットストップ中はゲーム内時間を止める
    world.hitstop--;
    for (const e of world.enemies) if (e.state === 'hit') e.hitTicks++;
    if (world.hitstop === 0) { startDeaths(); world.slowmo = 12; }
    return;
  }
  const dt = (world.slowmo > 0 ? 0.5 : 1) / TPS; // ヒット後 0.2 秒は半速
  if (world.slowmo > 0) world.slowmo--;
  world.time += dt;

  // プレイヤー
  const p = world.player;
  p.t += dt;
  if (p.state === 'attack') {
    p.age += dt;
    const tk = tick(p.age);
    if (tk >= 6 && !p.hit) { p.hit = true; hitAll(); }
    if (tk >= 24) { p.state = 'idle'; p.t = 0; }
  }
  for (const s of world.slashes) s.age += dt;
  world.slashes = world.slashes.filter((s) => s.age < 0.16);

  // 敵
  for (const e of world.enemies) {
    e.t += dt;
    if (e.state === 'spawn') {
      if (e.spawnT === 0) {
        const b = idleFrame(e.char, 0).bounds;
        world.fx.twinkle(e.x, e.y - b.h / 2, '#ffffff');
      }
      e.spawnT += dt;
      if (e.spawnT >= 0.3) { e.state = 'idle'; e.t = 0; }
    } else if (e.state === 'dying') {
      e.death.update(dt);
      if (e.death.done) { e.state = 'gone'; e.goneT = 0; }
    } else if (e.state === 'gone') {
      e.goneT += dt;
    }
  }
  // 再出現
  const allGone = world.enemies.every((e) => e.state === 'gone');
  if (allGone && Math.min(...world.enemies.map((e) => e.goneT)) > 0.45) {
    for (const e of world.enemies) Object.assign(e, makeEnemy(e.char, e.x, e.style));
  }
  // 自動デモ
  const idle = world.enemies.every((e) => e.state === 'idle') && p.state === 'idle';
  world.idleWait = idle ? world.idleWait + dt : 0;
  if (state.auto && idle && world.idleWait > (state.mode === 'single' ? 0.55 : 0.8)) {
    if (state.mode === 'single' && world.kills > 0) { state.style = (state.style + 1) % STYLES.length; syncUI(); }
    attack();
  }
  world.fx.update(dt);
}

// ------------------------------------------------------------------
// 描画
// ------------------------------------------------------------------
function drawShadow(ctx, x, y, w, a) {
  if (a <= 0.02) return;
  ctx.globalAlpha = 0.5 * a;
  ctx.fillStyle = '#05030a';
  const hw = Math.round(w / 2);
  ctx.fillRect(x - hw + 2, y - 1, hw * 2 - 4, 3);
  ctx.fillRect(x - hw, y, hw * 2, 1);
  ctx.globalAlpha = 1;
}

// 斬撃の弧（1px 単位で描く）
function drawSlash(ctx, gl, s) {
  const k = s.age / 0.16;
  const cx = s.x - 10, cy = s.y + 2, R = 17;
  const a0 = -2.0, a1 = 0.9;
  const head = a0 + (a1 - a0) * Math.min(1, 0.35 + k * 2);
  for (let a = a0; a <= head; a += 0.025) {
    const u = (a - a0) / (a1 - a0);
    const w = Math.sin(u * Math.PI) * 3.2 * (1 - k * 0.8);
    for (let r = R - w; r <= R + w; r += 0.5) {
      const core = Math.abs(r - R) < w * 0.45;
      ctx.fillStyle = core ? '#ffffff' : '#9fdcff';
      ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
    }
  }
  softGlow(gl, s.x, s.y, 26, '#a8e0ff', 1 - k);
}

function drawPlayer() {
  const p = world.player;
  let f;
  if (p.state === 'attack') {
    const tk = tick(p.age);
    f = tk < 6 ? poseFrame(knight, 'windup') : tk < 9 ? poseFrame(knight, 'swing') : tk < 18 ? poseFrame(knight, 'follow') : idleFrame(knight, 0);
  } else f = idleFrame(knight, Math.floor(p.t * 5) % 4);
  drawShadow(lctx, p.x, p.y, 20, 1);
  lctx.drawImage(f.canvas, p.x - f.ox, p.y - f.oy);
}

function drawEnemies(infos) {
  for (const e of world.enemies) {
    const b = idleFrame(e.char, 0).bounds;
    let sh = 1;
    if (e.state === 'dying') sh = e.death.shadow();
    if (e.state === 'gone') sh = 0;
    if (e.state === 'spawn') sh = e.spawnT / 0.3;
    drawShadow(lctx, e.x, e.y, b.w * 0.8, sh);
  }
  for (const e of world.enemies) {
    let info = null;
    if (e.state === 'idle') {
      const f = idleFrame(e.char, Math.floor(e.t * 6) % 4);
      lctx.drawImage(f.canvas, e.x - f.ox, e.y - f.oy);
    } else if (e.state === 'spawn') {
      const k = e.spawnT / 0.3;
      compose(lctx, idleFrame(e.char, 0), { wx: e.x, wy: e.y, flash: 1 - k, alpha: Math.min(1, k * 1.5) });
    } else if (e.state === 'hit') {
      // 被弾ポーズ: 最初の 3 ティックは白、1px 後退
      compose(lctx, hurtFrame(e.char), { wx: e.x + 1, wy: e.y, flash: e.hitTicks < 3 ? 1 : 0 });
    } else if (e.state === 'dying') {
      info = e.death.draw(lctx, gctx, { heat: state.debug && e.death.style === 'dissolve' });
    }
    infos.push([e, info]);
  }
}

export function render() {
  const t = world.ambient;
  lctx.clearRect(0, 0, W, H);
  gctx.clearRect(0, 0, W, H);
  scene.drawBack(lctx, gctx, t);
  scene.drawTorches(lctx, gctx, t);
  if (state.mode === 'single') drawPlayer();
  const infos = [];
  drawEnemies(infos);
  for (const s of world.slashes) drawSlash(lctx, gctx, s);
  world.fx.draw(lctx, gctx);
  scene.drawFront(lctx, gctx, t);

  // ---- 合成（低解像度 → 整数倍拡大 + 発光レイヤーを加算） ----
  const sx = world.shake > 0 ? Math.round((world.rng() - 0.5) * 2 * world.shake) * S : 0;
  const sy = world.shake > 0 ? Math.round((world.rng() - 0.5) * 2 * world.shake) * S : 0;
  vctx.globalCompositeOperation = 'source-over';
  vctx.fillStyle = '#000'; vctx.fillRect(0, 0, view.width, view.height);
  vctx.imageSmoothingEnabled = false;
  vctx.drawImage(lo, sx, sy, W * S, H * S);
  vctx.imageSmoothingEnabled = true;
  vctx.globalCompositeOperation = 'lighter';
  vctx.globalAlpha = 0.85;
  vctx.drawImage(glow, sx, sy, W * S, H * S);
  vctx.globalAlpha = 1;
  vctx.globalCompositeOperation = 'source-over';
  // ビネット
  const vg = vctx.createRadialGradient(view.width / 2, view.height / 2, view.height * 0.35, view.width / 2, view.height / 2, view.height * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(4,0,12,0.6)');
  vctx.fillStyle = vg; vctx.fillRect(0, 0, view.width, view.height);

  if (state.mode === 'compare' && !params.has('nolabels')) drawLabels();
  if (world.hitstop > 0 || world.slowmo > 0) drawTimeBadge();
  if (state.debug) drawDebug(infos);
}

const FONT = (px) => `${px}px "DotGothic16", "Hiragino Kaku Gothic ProN", monospace`;
function textBox(str, x, y, color = '#fff', size = 22, align = 'center') {
  vctx.font = FONT(size);
  vctx.textAlign = align;
  vctx.textBaseline = 'middle';
  vctx.lineWidth = 5; vctx.strokeStyle = 'rgba(8,4,20,0.9)';
  vctx.strokeText(str, x, y);
  vctx.fillStyle = color;
  vctx.fillText(str, x, y);
}

function drawLabels() {
  world.enemies.forEach((e, i) => {
    const tx = STYLE_TEXT[e.style][state.lang];
    const x = Math.max(112, Math.min(view.width - 112, e.x * S));
    textBox(`${i + 1}. ${tx.name}`, x, 22 * S, '#ffffff', 19);
    textBox(tx.short, x, 29 * S, '#b8a8e8', 15);
  });
}

function drawTimeBadge() {
  const L = UI[state.lang];
  const s = world.hitstop > 0 ? `${L.hitstop} ${9 - world.hitstop}/9` : `${L.slowmo} ×0.5`;
  textBox(s, view.width - 24, view.height - 26, world.hitstop > 0 ? '#ffd27a' : '#9fdcff', 22, 'right');
}

function drawDebug(infos) {
  vctx.save();
  // 床ライン
  vctx.strokeStyle = 'rgba(255,80,120,0.9)';
  vctx.setLineDash([8, 6]);
  vctx.lineWidth = 2;
  vctx.beginPath(); vctx.moveTo(0, FLOOR * S); vctx.lineTo(view.width, FLOOR * S); vctx.stroke();
  vctx.setLineDash([]);
  for (const [e, info] of infos) {
    const f = idleFrame(e.char, 0), b = f.bounds;
    // 被弾点
    const hx = (e.x + e.char.hitPoint[0]) * S, hy = (e.y + e.char.hitPoint[1]) * S;
    vctx.strokeStyle = '#ff5a7a'; vctx.lineWidth = 2;
    vctx.beginPath(); vctx.moveTo(hx - 8, hy); vctx.lineTo(hx + 8, hy); vctx.moveTo(hx, hy - 8); vctx.lineTo(hx, hy + 8); vctx.stroke();
    // 足元（原点）
    vctx.fillStyle = '#7affc8';
    vctx.fillRect(e.x * S - 3, e.y * S - 3, 6, 6);
    if (e.state === 'idle' || e.state === 'hit') {
      vctx.strokeStyle = 'rgba(122,255,200,0.6)';
      vctx.strokeRect((e.x - f.ox + b.x0) * S, (e.y - f.oy + b.y0) * S, b.w * S, b.h * S);
    }
    if (!info || !e.death) continue;
    const d = e.death;
    const lines = [`${d.style}`, `t=${d.age.toFixed(3)}s  tick=${tick(d.age)}`];
    if (info.frame !== undefined) lines.push(`frame=${info.frame} alpha=${info.alpha.toFixed(2)}`);
    if (info.flash !== undefined) lines.push(`flash=${info.flash}`);
    if (info.puff !== undefined) lines.push(`puff p=${info.puff.toFixed(2)}`);
    if (info.deg !== undefined) {
      lines.push(`angle=${info.deg}°${info.hidden ? ' (hidden)' : ''}`);
      const [cx, cy] = info.center;
      vctx.fillStyle = '#ffd27a';
      vctx.beginPath(); vctx.arc(cx * S, cy * S, 5, 0, Math.PI * 2); vctx.fill();
    }
    if (info.t !== undefined) lines.push(`threshold t=${info.t.toFixed(3)}`);
    if (info.drop !== undefined) lines.push(`drop=${info.drop}px`);
    if (info.rise !== undefined) lines.push(`rise=${info.rise.toFixed(1)}px alpha=${info.alpha.toFixed(2)}`);
    const bx = state.mode === 'single' ? e.x * S + 70 : e.x * S;
    lines.forEach((l, i) => textBox(l, bx, (state.mode === 'single' ? 60 : 300) * 1 + i * 22, i ? '#cfe8ff' : '#7affc8', 17, state.mode === 'single' ? 'left' : 'center'));
  }
  // タイムライン（単体モード）
  if (state.mode === 'single') drawTimeline(infos[0] && infos[0][0]);
  vctx.restore();
}

function drawTimeline(e) {
  const style = e && e.death ? e.death.style : STYLES[state.style].id;
  const x0 = 120, x1 = view.width - 60, y = view.height - 46, total = 1.35;
  const px = (t) => x0 + ((t + 0.15) / total) * (x1 - x0);
  vctx.fillStyle = 'rgba(8,4,20,0.75)';
  vctx.fillRect(x0 - 110, y - 30, x1 - x0 + 160, 64);
  // ヒットストップ区間（ゲーム時間は止まるので幅は表示用）
  vctx.fillStyle = '#ffd27a'; vctx.fillRect(px(-0.15), y - 8, px(0) - px(-0.15), 16);
  const colors = ['#7affc8', '#9fdcff', '#c8a0ff', '#ffa0c8'];
  PHASES[style].forEach(([name, a, b], i) => {
    vctx.fillStyle = colors[i % colors.length];
    vctx.fillRect(px(a), y - 8 + (i % 2) * 2, px(b) - px(a), 12);
    textBox(name, (px(a) + px(b)) / 2, y + 20, colors[i % colors.length], 14);
  });
  textBox('hitstop', (px(-0.15) + px(0)) / 2, y + 20, '#ffd27a', 14);
  textBox(style, x0 - 100, y, '#ffffff', 16, 'left');
  for (let s = 0; s <= 1.2; s += 0.2) textBox(s.toFixed(1), px(s), y - 20, '#8a80b0', 12);
  let head = null;
  if (e && e.state === 'hit') head = -0.15 + (e.hitTicks / 9) * 0.15;
  if (e && e.death) head = e.death.age;
  if (head !== null) {
    vctx.fillStyle = '#ffffff';
    vctx.fillRect(px(head) - 1, y - 14, 3, 28);
  }
}

// ------------------------------------------------------------------
// UI
// ------------------------------------------------------------------
const $ = (s) => document.querySelector(s);
function buildUI() {
  const L = UI[state.lang];
  document.documentElement.lang = state.lang;
  $('#title').textContent = L.title;
  $('#subtitle').textContent = L.subtitle;
  $('#lbl-styles').textContent = L.styles;
  $('#lbl-enemy').textContent = L.enemy;
  $('#lbl-view').textContent = L.view;
  $('#keys').textContent = L.keys;
  $('#readme').textContent = L.readme;
  $('#readme').href = state.lang === 'ja' ? 'https://github.com/kumi0708/2d-enemy-death-effects-lab#readme' : 'https://github.com/kumi0708/2d-enemy-death-effects-lab/blob/main/README.en.md';
  $('#lang').textContent = state.lang === 'ja' ? 'English' : '日本語';
  const sb = $('#styles'); sb.innerHTML = '';
  STYLES.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'style-btn';
    b.innerHTML = `<span class="k">${s.key}</span><span class="n">${STYLE_TEXT[s.id][state.lang].name}</span><span class="s">${STYLE_TEXT[s.id][state.lang].short}</span>`;
    b.onclick = () => chooseStyle(i);
    sb.appendChild(b);
  });
  const eb = $('#enemies'); eb.innerHTML = '';
  ENEMIES.forEach((en, i) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = en.name[state.lang];
    b.onclick = () => { state.enemy = i; reset(); syncUI(); };
    eb.appendChild(b);
  });
  $('#attack').textContent = L.attack;
  $('#auto').textContent = L.auto;
  $('#compare').textContent = L.compare;
  $('#debug').textContent = L.debug;
  syncUI();
}

export function syncUI() {
  if (!document.getElementById('styles')) return;
  const L = UI[state.lang];
  document.querySelectorAll('.style-btn').forEach((b, i) => b.classList.toggle('on', state.mode === 'single' && i === state.style));
  document.querySelectorAll('#enemies .chip').forEach((b, i) => b.classList.toggle('on', i === state.enemy));
  $('#auto').classList.toggle('on', state.auto);
  $('#compare').classList.toggle('on', state.mode === 'compare');
  $('#debug').classList.toggle('on', state.debug);
  $('#speed').textContent = `${L.speed} ×${SPEEDS[state.speed]}`;
  const id = STYLES[state.style].id;
  const tx = STYLE_TEXT[id][state.lang];
  $('#info-name').textContent = `${state.style + 1}. ${tx.name}`;
  $('#info-desc').textContent = tx.desc;
  $('#info-spec').innerHTML = tx.spec.map((s) => `<li><code>${s}</code></li>`).join('');
}

function chooseStyle(i) {
  state.style = i;
  state.auto = false;
  if (state.mode === 'compare') { state.mode = 'single'; reset(); }
  syncUI();
  attack();
}

function bindUI() {
  $('#attack').onclick = () => attack();
  $('#auto').onclick = () => { state.auto = !state.auto; syncUI(); };
  $('#compare').onclick = () => { state.mode = state.mode === 'compare' ? 'single' : 'compare'; reset(); syncUI(); };
  $('#debug').onclick = () => { state.debug = !state.debug; syncUI(); };
  $('#speed').onclick = () => { state.speed = (state.speed + 1) % SPEEDS.length; syncUI(); };
  $('#lang').onclick = () => { state.lang = state.lang === 'ja' ? 'en' : 'ja'; localStorage.setItem('lang', state.lang); buildUI(); };
  view.addEventListener('pointerdown', () => attack());
  window.addEventListener('keydown', (ev) => {
    if (ev.target.tagName === 'INPUT') return;
    const n = parseInt(ev.key, 10);
    if (n >= 1 && n <= 6) chooseStyle(n - 1);
    else if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); attack(); }
    else if (ev.key === 'e' || ev.key === 'E') { state.enemy = (state.enemy + 1) % ENEMIES.length; reset(); syncUI(); }
    else if (ev.key === 'c' || ev.key === 'C') $('#compare').click();
    else if (ev.key === 'd' || ev.key === 'D') $('#debug').click();
    else if (ev.key === 's' || ev.key === 'S') $('#speed').click();
    else if (ev.key === 'a' || ev.key === 'A') $('#auto').click();
  });
}

// ------------------------------------------------------------------
// 起動
// ------------------------------------------------------------------
reset();
if (document.getElementById('styles')) { buildUI(); bindUI(); }

// キャプチャ・検証用 API（README 用の GIF はこれで決定論的に撮る）
window.lab = {
  state, reset, step, render, attack, syncUI, view,
  get world() { return world; },
  set(o) { Object.assign(state, o); reset(); syncUI(); },
  run(n) { for (let i = 0; i < n; i++) step(); render(); },
};

if (!CAPTURE) {
  let last = performance.now(), acc = 0;
  const loop = (now) => {
    acc += Math.min(0.1, (now - last) / 1000) * SPEEDS[state.speed];
    last = now;
    while (acc >= 1 / TPS) { step(); acc -= 1 / TPS; }
    render();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
} else render();
window.ready = true;
