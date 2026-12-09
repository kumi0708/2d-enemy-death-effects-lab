// キャラクター定義（すべて手続き的パーツで構成。画像ファイルは使わない）
// 座標系: 原点 = 足元中央、y は下向きが正（上は負）
import { rasterize, frameToCanvas, opaqueBounds } from './raster.js';

const legGroups = (lx, rx) => ({
  thighL: { parent: 'root', pivot: [lx, -11] },
  shinL: { parent: 'thighL', pivot: [lx - 1, -6] },
  thighR: { parent: 'root', pivot: [rx, -11] },
  shinR: { parent: 'thighR', pivot: [rx, -6] },
});

// ------------------------------------------------------------------
// ゴブリン（左向き）
// ------------------------------------------------------------------
const G = {
  skin: ['#1f3d22', '#356b2c', '#5a9a3a', '#8cc850', '#c4ea7a'],
  skinB: ['#142a18', '#26502a', '#3f7a34', '#62a044'],
  cloth: ['#3a2216', '#5e3822', '#87552f', '#ad7a48'],
  belt: ['#24160e', '#432a1a', '#63422c'],
  wood: ['#3b2414', '#5e3c20', '#83592f', '#a8784a'],
  metal: ['#2c3440', '#56606e', '#8d97a5', '#d0d8e2'],
};
const goblinDef = {
  frame: [64, 52],
  outline: '#0e0a14',
  groups: {
    root: {},
    body: { parent: 'root', pivot: [0, -11] },
    head: { parent: 'body', pivot: [-1, -22] },
    armB: { parent: 'body', pivot: [4, -20] },
    armF: { parent: 'body', pivot: [-3, -20] },
    club: { parent: 'root', pivot: [-9, -12] },
    ...legGroups(-3, 3),
  },
  parts: [
    { g: 'head', shape: 'poly', pts: [[3, -29], [14, -35], [12, -31], [5, -25]], ramp: G.skinB },
    { g: 'armB', shape: 'capsule', x1: 4, y1: -20, x2: 7, y2: -14, r1: 2.3, r2: 2, ramp: G.skinB },
    { g: 'armB', shape: 'ellipse', cx: 7.5, cy: -12.5, rx: 2.3, ry: 2.3, ramp: G.skinB },
    { g: 'thighR', shape: 'capsule', x1: 3, y1: -11, x2: 3, y2: -6, r1: 2.5, ramp: G.skinB },
    { g: 'shinR', shape: 'capsule', x1: 3, y1: -6, x2: 3, y2: -2, r1: 2.1, ramp: G.skinB },
    { g: 'shinR', shape: 'ellipse', cx: 1, cy: -1.3, rx: 3.3, ry: 1.7, ramp: G.skinB },
    { g: 'body', shape: 'ellipse', cx: 0, cy: -16, rx: 7, ry: 7.5, ramp: G.skin },
    { g: 'body', shape: 'poly', pts: [[-7, -13], [7, -13], [6, -9], [3, -6], [0, -9], [-3, -5], [-6, -9]], ramp: G.cloth },
    { g: 'body', shape: 'rect', x: -7.5, y: -14.5, w: 15, h: 2.6, ramp: G.belt },
    { g: 'body', shape: 'rect', x: -2.5, y: -14.8, w: 3, h: 3, ramp: G.metal, flat: 2, line: false },
    { g: 'thighL', shape: 'capsule', x1: -3, y1: -11, x2: -4, y2: -6, r1: 2.6, ramp: G.skin },
    { g: 'shinL', shape: 'capsule', x1: -4, y1: -6, x2: -4, y2: -2, r1: 2.2, ramp: G.skin },
    { g: 'shinL', shape: 'ellipse', cx: -6, cy: -1.3, rx: 3.5, ry: 1.8, ramp: G.skin },
    { g: 'head', shape: 'ellipse', cx: -2, cy: -28, rx: 7, ry: 6.2, ramp: G.skin },
    { g: 'head', shape: 'ellipse', cx: -9.2, cy: -26.6, rx: 2.8, ry: 1.9, rot: 0.25, ramp: G.skin },
    { g: 'head', shape: 'poly', pts: [[-6, -30], [-17, -35], [-15, -31], [-7, -26]], ramp: G.skin },
    { g: 'head', shape: 'poly', pts: [[-8.5, -32.5], [-2.5, -31.5], [-2.5, -30.3], [-8.5, -31]], ramp: ['#16240f'], flat: 0, line: false },
    { g: 'head', shape: 'ellipse', cx: -5, cy: -28.8, rx: 1.9, ry: 1.5, ramp: ['#f2e8b0'], flat: 0, line: false },
    { g: 'head', shape: 'rect', x: -6.6, y: -29.8, w: 1.2, h: 1.8, ramp: ['#ff2a3c'], flat: 0, line: false },
    { g: 'head', shape: 'rect', x: -8.5, y: -24.8, w: 5.5, h: 1.1, ramp: ['#24090e'], flat: 0, line: false },
    { g: 'head', shape: 'rect', x: -6.2, y: -24.8, w: 1.1, h: 1.6, ramp: ['#f6f0da'], flat: 0, line: false },
    { g: 'club', shape: 'capsule', x1: -9, y1: -12, x2: -18, y2: -2.5, r1: 1.3, r2: 3.4, ramp: G.wood },
    { g: 'club', shape: 'ellipse', cx: -16.5, cy: -7, rx: 1.1, ry: 1.1, ramp: G.metal, flat: 3, line: false },
    { g: 'club', shape: 'ellipse', cx: -19.5, cy: -4.5, rx: 1.1, ry: 1.1, ramp: G.metal, flat: 3, line: false },
    { g: 'club', shape: 'ellipse', cx: -15, cy: -2.6, rx: 1.1, ry: 1.1, ramp: G.metal, flat: 2, line: false },
    { g: 'armF', shape: 'capsule', x1: -3, y1: -20, x2: -7.5, y2: -14, r1: 2.5, r2: 2.2, ramp: G.skin },
    { g: 'armF', shape: 'ellipse', cx: -9, cy: -12.6, rx: 2.5, ry: 2.5, ramp: G.skin },
  ],
};
const goblin = {
  id: 'goblin',
  name: { ja: 'ゴブリン', en: 'Goblin' },
  def: goblinDef,
  idle: [{}, { body: { dy: 0.5 }, head: { rot: 0.03 } }, { body: { dy: 1 }, head: { rot: 0.05 }, armF: { rot: 0.05 }, club: { rot: 0.04 } }, { body: { dy: 0.5 }, head: { rot: 0.03 } }],
  hurt: { body: { rot: 0.2, dx: 1 }, head: { rot: 0.3 }, armF: { rot: -0.6 }, armB: { rot: 0.5 }, club: { rot: 0.35, dx: 1 } },
  death: [
    { body: { rot: 0.22, dx: 1 }, head: { rot: 0.35 }, armF: { rot: -0.9 }, armB: { rot: 0.6 }, club: { rot: 0.5, dx: 1, dy: 1 } },
    { body: { rot: 0.12 }, head: { rot: 0.2 }, armF: { rot: -1.5 }, armB: { rot: 0.3 }, club: { rot: -0.6, dx: -3, dy: 5 } },
    { body: { rot: -0.18, dy: 1 }, head: { rot: -0.3 }, armF: { rot: 1.3 }, armB: { rot: -1.1 }, club: { rot: -1.25, dx: -2, dy: 9 } },
    { body: { rot: -0.3, dy: 3 }, thighL: { rot: 0.55, dy: 2 }, shinL: { rot: -1.0 }, thighR: { rot: 0.4, dy: 2 }, shinR: { rot: -0.9 }, head: { rot: -0.4 }, armF: { rot: 1.4 }, armB: { rot: -0.9 }, club: { rot: -1.25, dx: -2, dy: 9 } },
    { body: { rot: -0.38, dy: 6 }, thighL: { rot: 1.25, dy: 4 }, shinL: { rot: -2.3 }, thighR: { rot: 1.1, dy: 4 }, shinR: { rot: -2.2 }, head: { rot: -0.45 }, armF: { rot: 1.3 }, armB: { rot: -0.8 }, club: { rot: -1.25, dx: -2, dy: 9 } },
    { body: { rot: -0.85, dy: 7, dx: -1 }, thighL: { rot: 1.35, dy: 4.5 }, shinL: { rot: -2.0 }, thighR: { rot: 1.2, dy: 4.5 }, shinR: { rot: -1.9 }, head: { rot: -0.3 }, armF: { rot: 0.4 }, armB: { rot: 0.5 }, club: { rot: -1.25, dx: -2, dy: 9 } },
    { body: { rot: -1.3, dy: 7, dx: 1 }, thighL: { rot: -0.4, dy: 6, dx: 2 }, shinL: { rot: -0.9 }, thighR: { rot: -0.2, dy: 6, dx: 2 }, shinR: { rot: -0.9 }, head: { rot: -0.15 }, armF: { rot: -0.4 }, armB: { rot: 1.0 }, club: { rot: -1.25, dx: -2, dy: 9 } },
    { body: { rot: -1.57, dy: 8, dx: 3 }, thighL: { rot: -1.45, dy: 8, dx: 3 }, shinL: { rot: 0.2 }, thighR: { rot: -1.35, dy: 7, dx: 3 }, shinR: { rot: 0.3 }, head: { rot: -0.05 }, armF: { rot: -0.2 }, armB: { rot: 1.4 }, club: { rot: -1.25, dx: -2, dy: 9 } },
  ],
  landFrame: 7,
  kdSink: 5,
  hitPoint: [-6, -18],
  edge: ['#ffffff', '#d8f5b8'],
  ember: '#e8ffd0',
};

// ------------------------------------------------------------------
// スケルトン（左向き）
// ------------------------------------------------------------------
const S = {
  bone: ['#3e3646', '#7c7484', '#bdb5b8', '#ece6d6'],
  boneB: ['#2c2634', '#5a5262', '#8c8490'],
  blade: ['#3a3640', '#6e6a74', '#a8a4ac', '#d8d4dc'],
  rust: ['#3a2216', '#6e3e22', '#9a6034'],
};
const skeletonDef = {
  frame: [64, 52],
  outline: '#0c0810',
  groups: {
    root: {},
    body: { parent: 'root', pivot: [0, -12] },
    head: { parent: 'body', pivot: [0, -24] },
    armB: { parent: 'body', pivot: [3, -22] },
    armF: { parent: 'body', pivot: [-2, -22] },
    foreF: { parent: 'armF', pivot: [-4, -16] },
    sword: { parent: 'root', pivot: [-6.5, -11] },
    ...legGroups(-2, 2),
  },
  parts: [
    { g: 'armB', shape: 'capsule', x1: 3, y1: -22, x2: 5, y2: -16, r1: 1.2, ramp: S.boneB },
    { g: 'armB', shape: 'capsule', x1: 5, y1: -16, x2: 4, y2: -11, r1: 1.1, ramp: S.boneB },
    { g: 'thighR', shape: 'capsule', x1: 2, y1: -11, x2: 2, y2: -6, r1: 1.3, ramp: S.boneB },
    { g: 'shinR', shape: 'capsule', x1: 2, y1: -6, x2: 2, y2: -2, r1: 1.2, ramp: S.boneB },
    { g: 'shinR', shape: 'ellipse', cx: 0.5, cy: -1.1, rx: 2.4, ry: 1.1, ramp: S.boneB },
    { g: 'body', shape: 'capsule', x1: 0.5, y1: -12, x2: 0.5, y2: -23, r1: 1.2, ramp: S.bone },
    { g: 'body', shape: 'capsule', x1: -4, y1: -21, x2: 4, y2: -21, r1: 1.05, ramp: S.bone },
    { g: 'body', shape: 'capsule', x1: -4, y1: -18.5, x2: 4, y2: -18.5, r1: 1, ramp: S.bone },
    { g: 'body', shape: 'capsule', x1: -3.2, y1: -16, x2: 3.2, y2: -16, r1: 0.95, ramp: S.bone },
    { g: 'body', shape: 'capsule', x1: -4.5, y1: -23.2, x2: 4.5, y2: -23.2, r1: 0.9, ramp: S.bone },
    { g: 'body', shape: 'ellipse', cx: 0, cy: -11, rx: 4, ry: 2.2, ramp: S.bone },
    { g: 'body', shape: 'rect', x: -5, y: -12, w: 10, h: 3, ramp: S.rust },
    { g: 'thighL', shape: 'capsule', x1: -2, y1: -11, x2: -2.5, y2: -6, r1: 1.35, ramp: S.bone },
    { g: 'shinL', shape: 'capsule', x1: -3, y1: -6, x2: -3, y2: -2, r1: 1.25, ramp: S.bone },
    { g: 'shinL', shape: 'ellipse', cx: -4.5, cy: -1.1, rx: 2.6, ry: 1.1, ramp: S.bone },
    { g: 'head', shape: 'ellipse', cx: -0.5, cy: -29, rx: 5.2, ry: 4.9, ramp: S.bone },
    { g: 'head', shape: 'rect', x: -5, y: -26, w: 6.5, h: 2.8, ramp: S.bone },
    { g: 'head', shape: 'ellipse', cx: -2.8, cy: -29, rx: 1.5, ry: 1.7, ramp: ['#0e0610'], flat: 0, line: false },
    { g: 'head', shape: 'rect', x: -3.4, y: -29.4, w: 1, h: 1, ramp: ['#8ff6ff'], flat: 0, line: false },
    { g: 'head', shape: 'rect', x: -5.2, y: -27, w: 1, h: 1, ramp: ['#0e0610'], flat: 0, line: false },
    { g: 'head', shape: 'rect', x: -4.5, y: -24.4, w: 5, h: 0.7, ramp: ['#2a2230'], flat: 0, line: false },
    { g: 'sword', shape: 'capsule', x1: -6.5, y1: -11, x2: -19, y2: -22, r1: 1, r2: 0.6, ramp: S.blade },
    { g: 'sword', shape: 'capsule', x1: -4.3, y1: -14, x2: -8.5, y2: -8.6, r1: 0.8, ramp: S.rust },
    { g: 'sword', shape: 'capsule', x1: -6, y1: -10.5, x2: -4.5, y2: -9, r1: 0.7, ramp: S.rust },
    { g: 'armF', shape: 'capsule', x1: -2, y1: -22, x2: -4, y2: -16, r1: 1.2, ramp: S.bone },
    { g: 'foreF', shape: 'capsule', x1: -4, y1: -16, x2: -6, y2: -11.5, r1: 1.1, ramp: S.bone },
    { g: 'foreF', shape: 'ellipse', cx: -6.6, cy: -10.8, rx: 1.6, ry: 1.5, ramp: S.bone },
  ],
};
const skeleton = {
  id: 'skeleton',
  name: { ja: 'スケルトン', en: 'Skeleton' },
  def: skeletonDef,
  idle: [{}, { body: { dy: 0.5 }, head: { rot: -0.04 } }, { body: { dy: 1 }, head: { rot: -0.08 }, sword: { rot: 0.04 } }, { body: { dy: 0.5 }, head: { rot: -0.04 } }],
  hurt: { body: { rot: 0.22, dx: 1 }, head: { rot: 0.4, dx: 1 }, armF: { rot: -0.7 }, sword: { rot: 0.4 } },
  death: [
    { body: { rot: 0.25, dx: 1 }, head: { rot: 0.5, dx: 1 }, armF: { rot: -0.9 }, sword: { rot: 0.5 } },
    { body: { rot: 0.1 }, head: { rot: 0.7, dx: 2, dy: -1 }, armF: { rot: -1.4 }, foreF: { rot: -0.6 }, sword: { rot: -0.7, dx: -3, dy: 5 } },
    { body: { rot: -0.1, dy: 2 }, thighL: { rot: 0.5, dy: 2 }, shinL: { rot: -0.9 }, thighR: { rot: 0.4, dy: 2 }, shinR: { rot: -0.8 }, head: { rot: 0.2, dy: 1 }, armF: { rot: 0.6 }, armB: { rot: -0.5 }, sword: { rot: -1.3, dx: -1, dy: 10 } },
    { body: { rot: -0.25, dy: 6 }, thighL: { rot: 1.2, dy: 6 }, shinL: { rot: -2.2 }, thighR: { rot: 1.0, dy: 6 }, shinR: { rot: -2.0 }, head: { rot: -0.3, dy: 2 }, armF: { rot: 1.4 }, armB: { rot: -1.2 }, sword: { rot: -1.3, dx: -1, dy: 10 } },
    { body: { rot: 0.4, dy: 10, sy: 0.85 }, thighL: { rot: 1.55, dy: 9 }, shinL: { rot: -2.6 }, thighR: { rot: -1.5, dy: 9 }, shinR: { rot: 2.4 }, head: { rot: -0.9, dx: -2, dy: 3 }, armF: { rot: 2.2 }, armB: { rot: -2.0 }, sword: { rot: -1.3, dx: -1, dy: 10 } },
    { body: { rot: 1.1, dy: 13, dx: 2, sy: 0.8 }, thighL: { rot: 1.57, dy: 10, dx: -2 }, shinL: { rot: 0 }, thighR: { rot: -1.57, dy: 10, dx: 3 }, shinR: { rot: 0 }, head: { rot: -1.6, dx: -4, dy: 4 }, armF: { rot: 2.6 }, armB: { rot: -2.4 }, sword: { rot: -1.3, dx: -1, dy: 10 } },
    { body: { rot: 1.45, dy: 15, dx: 3, sy: 0.75 }, thighL: { rot: 1.57, dy: 10, dx: -4 }, shinL: { rot: 0 }, thighR: { rot: -1.57, dy: 10, dx: 5 }, shinR: { rot: 0 }, head: { rot: -2.6, dx: -7, dy: 2 }, armF: { rot: 2.8 }, armB: { rot: -2.9 }, sword: { rot: -1.3, dx: -1, dy: 10 } },
    { body: { rot: 1.57, dy: 16, dx: 4, sy: 0.75 }, thighL: { rot: 1.57, dy: 10, dx: -4 }, shinL: { rot: 0 }, thighR: { rot: -1.57, dy: 10, dx: 5 }, shinR: { rot: 0 }, head: { rot: -3.1, dx: -9, dy: 1 }, armF: { rot: 3.0 }, armB: { rot: -3.0 }, sword: { rot: -1.3, dx: -1, dy: 10 } },
  ],
  landFrame: 5,
  hitPoint: [-4, -20],
  edge: ['#ffffff', '#b8f4ff'],
  ember: '#c8faff',
};

// ------------------------------------------------------------------
// スライム
// ------------------------------------------------------------------
const SL = ['#2a0c3c', '#561c7a', '#8a34b0', '#c06ad8', '#f0b8f4'];
const slimeDef = {
  frame: [72, 44],
  outline: '#12061a',
  groups: {
    root: {},
    blob: { parent: 'root', pivot: [0, 0] },
    face: { parent: 'blob', pivot: [-3, -9] },
  },
  parts: [
    { g: 'blob', shape: 'ellipse', cx: 0, cy: -9, rx: 12.5, ry: 9.5, ramp: SL },
    { g: 'blob', shape: 'rect', x: -12.5, y: -9, w: 25, h: 9.2, ramp: SL, bias: -0.1 },
    { g: 'blob', shape: 'ellipse', cx: 3.5, cy: -6, rx: 3.4, ry: 2.6, ramp: ['#3a1052', '#5e2080', '#7c34a0'], line: false },
    { g: 'blob', shape: 'ellipse', cx: 7, cy: -12, rx: 1.2, ry: 1.2, ramp: ['#e8a8f0'], flat: 0, line: false },
    { g: 'blob', shape: 'ellipse', cx: -6.5, cy: -14.5, rx: 2.8, ry: 1.6, rot: -0.4, ramp: ['#fff0ff'], flat: 0, line: false },
    { g: 'face', shape: 'ellipse', cx: -6.5, cy: -9.5, rx: 1.7, ry: 2.5, ramp: ['#16061e'], flat: 0, line: false },
    { g: 'face', shape: 'ellipse', cx: -1, cy: -9.5, rx: 1.7, ry: 2.5, ramp: ['#16061e'], flat: 0, line: false },
    { g: 'face', shape: 'rect', x: -7, y: -11, w: 1, h: 1, ramp: ['#ffffff'], flat: 0, line: false },
    { g: 'face', shape: 'rect', x: -1.5, y: -11, w: 1, h: 1, ramp: ['#ffffff'], flat: 0, line: false },
    { g: 'face', shape: 'poly', pts: [[-5, -6], [-2.5, -6], [-3.7, -4.6]], ramp: ['#16061e'], flat: 0, line: false },
  ],
};
const slime = {
  id: 'slime',
  name: { ja: 'スライム', en: 'Slime' },
  def: slimeDef,
  idle: [{}, { blob: { sx: 1.03, sy: 0.96 } }, { blob: { sx: 1.06, sy: 0.92 }, face: { dy: 0.6 } }, { blob: { sx: 1.03, sy: 0.96 } }],
  hurt: { blob: { sx: 0.86, sy: 1.12, rot: 0.12 }, face: { dx: 1 } },
  death: [
    { blob: { sx: 0.84, sy: 1.16, rot: 0.14 }, face: { dx: 1 } },
    { blob: { sx: 0.8, sy: 1.25, rot: 0.05 }, face: { dy: -1 } },
    { blob: { sx: 1.2, sy: 0.86 } },
    { blob: { sx: 1.42, sy: 0.66 } },
    { blob: { sx: 1.62, sy: 0.5 } },
    { blob: { sx: 1.8, sy: 0.38 } },
    { blob: { sx: 1.95, sy: 0.27 } },
    { blob: { sx: 2.05, sy: 0.2 } },
  ],
  landFrame: 4,
  hitPoint: [-9, -10],
  edge: ['#ffffff', '#f6c8ff'],
  ember: '#ffd8ff',
};

// ------------------------------------------------------------------
// 騎士（プレイヤー・右向き）
// ------------------------------------------------------------------
const K = {
  steel: ['#1a2030', '#34405a', '#5e6e8e', '#9aaccb', '#e4eeff'],
  steelB: ['#121624', '#252e46', '#43506c', '#6c7a98'],
  cape: ['#3a0d18', '#6e1626', '#a82838', '#d85050'],
  tabard: ['#121c44', '#22387a', '#3656ae', '#6a8ae0'],
  gold: ['#5a3a10', '#9a6a20', '#d8a838', '#fff0a0'],
  blade: ['#4a5468', '#9aa8c0', '#dce6f4', '#ffffff'],
  leather: ['#24160e', '#432a1a', '#63422c'],
};
const knightDef = {
  frame: [80, 60],
  outline: '#0a0a14',
  groups: {
    root: {},
    body: { parent: 'root', pivot: [0, -12] },
    head: { parent: 'body', pivot: [1, -23] },
    cape: { parent: 'body', pivot: [-2, -22] },
    armB: { parent: 'body', pivot: [-3, -21] },
    armF: { parent: 'body', pivot: [2, -21] },
    foreF: { parent: 'armF', pivot: [5, -16] },
    sword: { parent: 'foreF', pivot: [7.5, -11.5] },
    ...legGroups(-2, 2),
  },
  parts: [
    { g: 'cape', shape: 'poly', pts: [[-1, -23], [-5, -23], [-11, -5], [-8, -3.5], [-4, -5], [0, -12]], ramp: K.cape },
    { g: 'armB', shape: 'capsule', x1: -3, y1: -21, x2: -5, y2: -15, r1: 2.3, ramp: K.steelB },
    { g: 'armB', shape: 'ellipse', cx: -6.5, cy: -14, rx: 2.6, ry: 5.6, ramp: K.tabard },
    { g: 'thighR', shape: 'capsule', x1: 2, y1: -11, x2: 2.5, y2: -6, r1: 2.4, ramp: K.steelB },
    { g: 'shinR', shape: 'capsule', x1: 2, y1: -6, x2: 2.5, y2: -2, r1: 2.2, ramp: K.steelB },
    { g: 'shinR', shape: 'ellipse', cx: 4, cy: -1.3, rx: 3.3, ry: 1.7, ramp: K.steelB },
    { g: 'body', shape: 'ellipse', cx: 0, cy: -16.5, rx: 6.5, ry: 7, ramp: K.steel },
    { g: 'body', shape: 'poly', pts: [[-5, -20], [5, -20], [6, -9], [3, -5.5], [-3, -5.5], [-6, -9]], ramp: K.tabard },
    { g: 'body', shape: 'ellipse', cx: 0.5, cy: -15, rx: 1.8, ry: 1.8, ramp: K.gold, flat: 2, line: false },
    { g: 'body', shape: 'rect', x: -6, y: -12.5, w: 12.5, h: 2.2, ramp: K.leather },
    { g: 'body', shape: 'rect', x: -0.5, y: -12.7, w: 2.4, h: 2.6, ramp: K.gold, flat: 3, line: false },
    { g: 'thighL', shape: 'capsule', x1: -2, y1: -11, x2: -2, y2: -6, r1: 2.6, ramp: K.steel },
    { g: 'shinL', shape: 'capsule', x1: -3, y1: -6, x2: -2, y2: -2, r1: 2.3, ramp: K.steel },
    { g: 'shinL', shape: 'ellipse', cx: 0, cy: -1.3, rx: 3.5, ry: 1.8, ramp: K.steel },
    { g: 'head', shape: 'poly', pts: [[-1, -33], [3, -35.5], [-2, -37], [-9, -34], [-10, -28], [-6, -30]], ramp: K.cape },
    { g: 'head', shape: 'ellipse', cx: 1, cy: -28.5, rx: 5.7, ry: 6, ramp: K.steel },
    { g: 'head', shape: 'rect', x: -4.6, y: -25.2, w: 11.2, h: 1.5, ramp: K.steelB },
    { g: 'head', shape: 'rect', x: 2.2, y: -29.4, w: 5, h: 1.2, ramp: ['#05060c'], flat: 0, line: false },
    { g: 'head', shape: 'rect', x: 4, y: -29.4, w: 1, h: 1.2, ramp: ['#7fd0ff'], flat: 0, line: false },
    { g: 'sword', shape: 'capsule', x1: 7, y1: -10, x2: 8.6, y2: -13.4, r1: 0.9, ramp: K.leather },
    { g: 'sword', shape: 'ellipse', cx: 6.6, cy: -9.2, rx: 1.1, ry: 1.1, ramp: K.gold },
    { g: 'sword', shape: 'capsule', x1: 9, y1: -14.5, x2: 17, y2: -33, r1: 1.4, r2: 0.6, ramp: K.blade },
    { g: 'sword', shape: 'capsule', x1: 5.6, y1: -15.4, x2: 11.6, y2: -12.8, r1: 0.9, ramp: K.gold },
    { g: 'armF', shape: 'capsule', x1: 2, y1: -21, x2: 5, y2: -16, r1: 2.5, ramp: K.steel },
    { g: 'foreF', shape: 'capsule', x1: 5, y1: -16, x2: 7, y2: -12.5, r1: 2.3, ramp: K.steel },
    { g: 'foreF', shape: 'ellipse', cx: 7.6, cy: -11.6, rx: 2.4, ry: 2.4, ramp: K.steel },
  ],
};
export const knight = {
  id: 'knight',
  def: knightDef,
  idle: [{}, { body: { dy: 0.5 }, cape: { rot: 0.03 } }, { body: { dy: 1 }, cape: { rot: 0.06 }, armF: { rot: 0.04 } }, { body: { dy: 0.5 }, cape: { rot: 0.03 } }],
  poses: {
    windup: { body: { rot: -0.15, dx: -1 }, head: { rot: -0.08 }, armF: { rot: -1.3 }, foreF: { rot: -0.35 }, sword: { rot: -0.25 }, cape: { rot: 0.2 }, armB: { rot: 0.4 }, thighL: { rot: 0.15 }, thighR: { rot: -0.25 } },
    swing: { body: { rot: 0.2, dx: 3 }, head: { rot: 0.08 }, armF: { rot: 0.6 }, foreF: { rot: 0.3 }, sword: { rot: 0.3 }, cape: { rot: -0.35 }, armB: { rot: -0.5 }, thighL: { rot: -0.45 }, shinL: { rot: 0.3 }, thighR: { rot: 0.35 }, shinR: { rot: -0.2 } },
    follow: { body: { rot: 0.25, dx: 3, dy: 1 }, head: { rot: 0.1 }, armF: { rot: 0.8 }, foreF: { rot: 0.4 }, sword: { rot: 0.25 }, cape: { rot: -0.25 }, armB: { rot: -0.6 }, thighL: { rot: -0.5, dy: 1 }, shinL: { rot: 0.4 }, thighR: { rot: 0.45, dy: 1 }, shinR: { rot: -0.3 } },
  },
};

export const ENEMIES = [goblin, skeleton, slime];

// ---- フレームキャッシュ ----
const cache = new Map();
export function frame(char, key, pose) {
  const k = char.id + ':' + key;
  let f = cache.get(k);
  if (!f) {
    f = rasterize(char.def, pose);
    f.canvas = frameToCanvas(f);
    f.bounds = opaqueBounds(f);
    cache.set(k, f);
  }
  return f;
}
export const idleFrame = (c, i) => frame(c, 'idle' + i, c.idle[i % c.idle.length]);
export const hurtFrame = (c) => frame(c, 'hurt', c.hurt);
export const deathFrame = (c, i) => frame(c, 'death' + i, c.death[i]);
export const poseFrame = (c, name) => frame(c, name, c.poses[name]);
