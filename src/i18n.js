// 画面の文言（日本語 / 英語）
export const UI = {
  ja: {
    title: '2D 敵の死亡エフェクト ラボ',
    subtitle: '同じ一撃で、6 通りの「死に方」を比べる',
    styles: 'エフェクト',
    enemy: '敵',
    view: '表示',
    attack: '斬る',
    auto: '自動デモ',
    compare: '6 種比較',
    debug: 'デバッグ表示',
    speed: '速度',
    keys: 'キー: 1〜6 スタイル選択 / Space 斬る / E 敵切替 / C 比較 / D デバッグ / S 速度 / A 自動',
    readme: '技術解説 (README)',
    hitstop: 'ヒットストップ',
    slowmo: 'スロー',
  },
  en: {
    title: '2D Enemy Death Effects Lab',
    subtitle: 'One sword hit, six ways to die',
    styles: 'Effect',
    enemy: 'Enemy',
    view: 'View',
    attack: 'Strike',
    auto: 'Auto demo',
    compare: 'Compare all 6',
    debug: 'Debug overlay',
    speed: 'Speed',
    keys: 'Keys: 1–6 style / Space strike / E enemy / C compare / D debug / S speed / A auto',
    readme: 'How it works (README)',
    hitstop: 'hitstop',
    slowmo: 'slow-mo',
  },
};

export const STYLE_TEXT = {
  animation: {
    ja: {
      name: '死亡アニメーション',
      short: '専用フレーム',
      desc: '敵ごとの専用フレームを 8 枚、1 枚 0.075 秒で再生。最後のフレームで埃を出し、0.92 秒まで横たわってから 0.26 秒でフェードアウトします。',
      spec: ['8 フレーム × 0.075 秒', '着地フレームで埃', '0.92 秒〜 alpha = 1 − (t−0.92)/0.26', '消滅 1.18 秒'],
    },
    en: {
      name: 'Death animation',
      short: 'Own frames',
      desc: 'Eight enemy-specific frames at 0.075 s each. Dust on the landing frame, lies still until 0.92 s, then fades out over 0.26 s.',
      spec: ['8 frames × 0.075 s', 'Dust on landing frame', 'from 0.92 s: alpha = 1 − (t−0.92)/0.26', 'gone at 1.18 s'],
    },
  },
  poof: {
    ja: {
      name: '白点滅＋煙',
      short: '追加アート不要',
      desc: '4 ティック白 / 4 ティック通常で 0.36 秒点滅。その後、輪郭付きの丸い塊 7 個を奥から描いた煙が 0.62 秒で膨らみ・昇り・1 個ずつ縮んで消えます。',
      spec: ['点滅: floor(tick/4) % 2', '煙: 塊 7 個・1px 輪郭', '最初の 18% で最大 → 7px 上昇', '消滅 0.98 秒'],
    },
    en: {
      name: 'Flash & poof',
      short: 'No extra art',
      desc: 'Blinks white (4 ticks white / 4 ticks normal) for 0.36 s, then a 0.62 s puff made of seven outlined blobs drawn back-to-front grows, rises and shrinks one blob at a time.',
      spec: ['Blink: floor(tick/4) % 2', 'Puff: 7 blobs, 1px outline', 'Full size at 18%, rises 7px', 'gone at 0.98 s'],
    },
  },
  knockdown: {
    ja: {
      name: 'ノックダウン',
      short: '回転だけ',
      desc: 'アイドル画像を「中心」で 15°→35°→60°（各 3 ティック）→90° と回し、最下点が床に乗るよう高さを補正。着地で 1px 跳ねて 3px 沈み、0.6 秒から点滅して消えます。',
      spec: ['half_y = |w/2·sin a| + |h/2·cos a|', '着地 3 ティック +1px、その後 −3px', '0.6 秒〜 4 ティック毎に点滅', '消滅 1.04 秒'],
    },
    en: {
      name: 'Knockdown',
      short: 'Rotation only',
      desc: 'Rotates the idle sprite about its CENTER: 15°→35°→60° (3 ticks each) →90°, lifting it so the lowest point sits on the floor. Bounces 1px, settles 3px, blinks from 0.6 s.',
      spec: ['half_y = |w/2·sin a| + |h/2·cos a|', '+1px for 3 ticks, then −3px', 'blink every 4 ticks from 0.6 s', 'gone at 1.04 s'],
    },
  },
  dissolve: {
    ja: {
      name: 'ディゾルブ',
      short: 'ピクセルシェーダー',
      desc: 'ピクセルごとに v = 0.3×ノイズ + 0.7×被弾点からの距離 を計算し、閾値 t を −0.12→1.12 まで 0.38 秒で動かして v ≤ t を破棄。縁を白く光らせ、消えたピクセルの 1/14 が火の粉になります。',
      spec: ['ノイズ = 85% 3px セル + 15% 1px', '縁 t+0.035 白 / t+0.075 淡色', '火の粉 12〜24px/s・0.3〜0.55 秒', '本体消滅 0.38 秒'],
    },
    en: {
      name: 'Dissolve',
      short: 'Pixel shader',
      desc: 'Per pixel v = 0.3·noise + 0.7·distance-from-hit. A threshold t sweeps −0.12→1.12 in 0.38 s and discards v ≤ t. The edge glows white and 1 in 14 vanished pixels becomes an ember.',
      spec: ['noise = 85% 3px cells + 15% 1px', 'edge t+0.035 white / t+0.075 tint', 'embers 12–24 px/s, 0.3–0.55 s', 'body gone at 0.38 s'],
    },
  },
  sink: {
    ja: {
      name: '床に沈む',
      short: 'ワールド座標で切る',
      desc: '初速 150px/s で小さく跳ね、重力 1400px/s² で床へ落ちていきます。床より下のピクセルは「ワールド y」で破棄するので、床のラインがその場に残ります。',
      spec: ['drop = round(−150t + ½·1400·t²)', '0.1 秒付近で約 8px 跳ねる', '床を越える瞬間に左右へ埃', '0.37 秒で全身が床下へ'],
    },
    en: {
      name: 'Sink through floor',
      short: 'Cut in world space',
      desc: 'Hops up at 150 px/s, then gravity (1400 px/s²) pulls it through the floor. Pixels below the floor are discarded by WORLD y, so the cut line stays put while the sprite moves.',
      spec: ['drop = round(−150t + ½·1400·t²)', '~8px hop around 0.1 s', 'dust on both sides when crossing', 'fully under at 0.37 s'],
    },
  },
  ghost: {
    ja: {
      name: 'ゴースト',
      short: '同じ絵が昇天',
      desc: '4 ティックで明るさを保ったまま淡い青 (110,150,190) に寄せ、不透明度を 60% に。その後 0.42 秒で 34px 昇りながら消えます。別の幽霊画像は使いません。',
      spec: ['色: 輝度を保って青に混合', 'alpha × (1 − 0.4k)', '上昇 34·v^1.6 / alpha × (1 − v^1.3)', '消滅 0.48 秒'],
    },
    en: {
      name: 'Ghost',
      short: 'Same sprite rises',
      desc: 'In 4 ticks the sprite shifts to pale blue (110,150,190) keeping its brightness and drops to 60% opacity, then rises 34 px while fading over 0.42 s. No separate ghost art.',
      spec: ['tint toward blue, keep luminance', 'alpha × (1 − 0.4k)', 'rise 34·v^1.6, alpha × (1 − v^1.3)', 'gone at 0.48 s'],
    },
  },
};
