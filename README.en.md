# 2D Enemy Death Effects Lab

[日本語](README.md) | **English**

### ▶ [Play in your browser (GitHub Pages)](https://kumi0708.github.io/2d-enemy-death-effects-lab/)

![Six death effects side by side](docs/images/hero-en.gif)

One sword hit, **six ways for an enemy to die**.
This is a from-scratch **vanilla JavaScript + Canvas 2D** implementation of the numbers and steps described in SpriteCook's article [6 ways an enemy can die in a 2D game](https://www.spritecook.ai/blog/2d-enemy-death-effects-dissolve-knockdown-ghost) (written for Godot 4).

- **Zero image files.** The knight, goblin, skeleton, slime and the moonlit castle are all generated pixel by pixel in code
- No build step. Open `index.html` and it runs (ES modules)
- Fixed 60 TPS tick, hitstop, slow-mo, a glow layer and a debug overlay

---

## Contents

1. [Controls](#controls)
2. [The six effects](#the-six-effects)
3. [Architecture](#architecture)
4. [Shared: the hit before the death, and counting time](#shared-the-hit-before-the-death-and-counting-time)
5. [compose(): a fragment shader on the CPU](#compose-a-fragment-shader-on-the-cpu)
6. [Procedural pixel art](#procedural-pixel-art)
7. [How each effect works](#how-each-effect-works)
8. [Background, particles and glow](#background-particles-and-glow)
9. [Debug overlay](#debug-overlay)
10. [How the README images are made](#how-the-readme-images-are-made)
11. [Differences from the article](#differences-from-the-article)
12. [Run locally](#run-locally)

---

## Controls

| Input | Action |
|---|---|
| `1`–`6` / buttons | Pick an effect and strike immediately |
| `Space` / `Enter` / click | Strike |
| `E` | Switch enemy (goblin / skeleton / slime) |
| `C` | Compare mode: six enemies die six different ways at once |
| `D` | Debug overlay (floor line, hit point, pivot, threshold, timeline) |
| `S` | Speed ×1 / ×0.5 / ×0.25 |
| `A` | Toggle the auto demo |

![UI](docs/images/ui-en.png)

---

## The six effects

| | | |
|:-:|:-:|:-:|
| **1. Death animation**<br>![](docs/images/style-animation.gif) | **2. Flash & poof**<br>![](docs/images/style-poof.gif) | **3. Knockdown**<br>![](docs/images/style-knockdown.gif) |
| Eight dedicated frames | No extra art | Just rotates the idle sprite |
| **4. Dissolve**<br>![](docs/images/style-dissolve.gif) | **5. Sink through floor**<br>![](docs/images/style-sink.gif) | **6. Ghost**<br>![](docs/images/style-ghost.gif) |
| Per-pixel threshold discard | Cut below the floor in world space | The same sprite turns blue and rises |

| Style | Art needed | Main technique | Gone after |
|---|---|---|---|
| Death animation | Per-enemy frames | Frame stepping + fade | 1.18 s |
| Flash & poof | None | White flash + 7 outlined circles | 0.98 s |
| Knockdown | None | Center pivot + floor contact | 1.04 s |
| Dissolve | None | Noise × distance threshold shader + embers | 0.38 s (embers until ~0.93 s) |
| Sink | None | Parabola + world-y clip | 0.37 s |
| Ghost | None | Luminance-preserving tint + rising fade | 0.48 s |

The same code works unchanged on the skeleton and the slime.

| Skeleton | Slime |
|:-:|:-:|
| ![](docs/images/compare-skeleton.gif) | ![](docs/images/compare-slime.gif) |

---

## Architecture

```mermaid
flowchart LR
  subgraph Gen["Generated once at startup"]
    P["Part definitions<br>ellipse / capsule / polygon<br>characters.js"] --> R["rasterize()<br>joint matrices → 1px tests<br>shading, dither, outline"]
    R --> F["Frame cache<br>idle / hurt / death×8"]
    BG["scene.js<br>sky, moon, castle, trees, cobbles"] --> BL["Static layers"]
  end
  subgraph Loop["Every tick (60 TPS)"]
    I["Input / auto demo"] --> H["Hit<br>9-tick hitstop"]
    H --> SL["0.2 s at half speed"]
    SL --> D["Death.update(dt)<br>game time"]
  end
  subgraph Draw["Every frame"]
    D --> C["compose()<br>CPU fragment shader"]
    F --> C
    C --> LO["Low-res 320×180"]
    BL --> LO
    PT["Particles"] --> LO
    PT --> GL["Glow layer"]
    LO --> V["×4 nearest-neighbor<br>+ additive glow<br>+ vignette"]
    GL --> V
  end
```

| File | Role |
|---|---|
| [`src/raster.js`](src/raster.js) | Procedural pixel-art rasterizer (joint matrices, shading, dithering, outlines), hash and RNG |
| [`src/characters.js`](src/characters.js) | Part definitions and poses for the knight, goblin, skeleton and slime (idle, hurt, 8 death frames) |
| [`src/effects.js`](src/effects.js) | **The six death effects** (`Death` class) and the pixel compositor `compose()` |
| [`src/particles.js`](src/particles.js) | Dust, sparks, impact rings, embers, wisps, twinkles |
| [`src/scene.js`](src/scene.js) | Night castle background, torches, fireflies, stars |
| [`src/main.js`](src/main.js) | Fixed-tick loop, hitstop, compositing, debug overlay, UI |
| [`tools/figures.js`](tools/figures.js) | Page that draws the diagrams in this README |
| [`tools/capture.mjs`](tools/capture.mjs) | Dev tool that deterministically exports the GIFs / PNGs |

---

## Shared: the hit before the death, and counting time

![Hitstop](docs/images/en/hitstop.png)

When a lethal hit lands, things happen in the order the article describes:

1. **Freeze for 9 ticks (0.15 s).** The enemy shows its hurt pose, fully white for the first 3 ticks, knocked back 1px. Sparks, an impact ring, the slash arc and screen shake are spawned here
2. **Half speed for 0.2 s** (slow-mo)
3. The death effect starts the moment the freeze ends

```js
// main.js — game time does not advance during hitstop
if (world.hitstop > 0) {
  world.hitstop--;
  if (world.hitstop === 0) { startDeaths(); world.slowmo = 12; } // 0.2 s = 12 ticks
  return;
}
const dt = (world.slowmo > 0 ? 0.5 : 1) / TPS; // half speed during slow-mo
```

Every death effect counts **game time in seconds**, so slow-mo slows the effect too. Converting seconds to ticks has a small trap:

```js
// effects.js — without +1e-6, 4/60 s becomes 3 ticks (floating-point error)
export const tick = (t, size = 1 / TPS) => Math.floor(t / size + 1e-6);
```

![Timeline](docs/images/en/timeline.png)

A killed enemy is not removed right away. Its hitbox and AI stop immediately, but the object stays until the effect finishes (`death.done`, the article's `gone` signal) and is removed after that.

---

## compose(): a fragment shader on the CPU

The article packs white flash, ghost tint, dissolve and the floor cut into one Godot `canvas_item` shader. Here the same work happens **one pixel at a time on the CPU** in `compose()`. Sprites are only about 64×52px, so looping over a few thousand pixels per frame in JS is fast enough, and it gives identical results everywhere without WebGL.

```js
// effects.js (excerpt) — per pixel
if (dstY + y >= floorY) break;                 // floor cut: discard by world y
const v = dz.v[si];
if (v > dz.prevT && v <= dz.t && hash2(sx, sy, 99) < 1 / 14) dz.onEmber(...); // embers
if (v <= dz.t) continue;                       // dissolve: discard
if (v <= dz.t + 0.035) color = edgeOuter;      // white edge
else if (v <= dz.t + 0.075) color = edgeInner; // tinted edge
color = mix(color, ghostBlue(lum), ghost);     // ghost tint
color = mix(color, white, flash);              // white flash
```

Its "uniforms" are `flash / ghost / alpha / rot / floorY / dissolve`. Rotation works by **inverse-rotating each output pixel and picking the nearest source pixel**, so rotated sprites stay crisp.

---

## Procedural pixel art

![Rasterizer stages](docs/images/en/raster.png)

A character is not an image but **a list of parts**:

```js
// characters.js (excerpt) — the goblin's head
{ g: 'head', shape: 'ellipse', cx: -2, cy: -28, rx: 7, ry: 6.2, ramp: G.skin },
{ g: 'head', shape: 'poly', pts: [[-6, -30], [-17, -35], [-15, -31], [-7, -26]], ramp: G.skin }, // ear
```

For the center of each pixel, `rasterize()`:

1. **Joint hierarchy.** Parts belong to groups such as `body → head`. A pose gives each group `rot / dx / dy / sx / sy`, which are combined parent-first into 2×3 affine matrices. Each pixel is mapped back into a group's local space with the inverse matrix before testing shapes
2. **Shape test and pseudo-normal.** Inside/outside tests for ellipse, capsule, rect and polygon. An ellipse uses `(u, v, √(1−u²−v²))` as its normal
3. **Shading.** Lambert against a top-left-front light, `0.38 + 0.62·(n·L)`, plus a **4×4 Bayer dither**, quantized into the part's 4–5 color ramp
4. **Inner lines.** A pixel touching a part in front of it takes its own darkest color
5. **Selective outline.** The outer 1px ring is "35% neighbor's darkest color + 65% outline color", which reads softer than pure black

The eight death-animation frames are just eight poses with different joint angles:

![Death frames](docs/images/en/death-frames.png)

---

## How each effect works

### 1. Death animation

![](docs/images/en/film-animation.png)

- Eight dedicated frames at **0.075 s each** (~13 fps): `idx = min(7, tick(age, 0.075))`
- Dust is spawned once (`once('land')`) when the landing frame (frame 7 for the goblin) starts
- **Lies still until 0.92 s, then fades over 0.26 s**: `alpha = 1 − clamp((age − 0.92) / 0.26)` → gone at 1.18 s
- The art needed is per-enemy frames whose feet line up with the idle sprite, or the enemy jumps when the animation starts. Here every frame is generated in the same "feet = origin" space, so they line up for free

### 2. Flash & poof

![](docs/images/en/film-poof.png)

- **Blink**: for the first 0.36 s, `flash = 1` when `floor(tick / 4) % 2 == 0` (4 ticks white, 4 ticks normal)
- **Puff**: for the next 0.62 s, seven outlined round blobs drawn **back to front**. Each blob is four fills (`outline circle r+1` → `body` → `lit side` → `highlight`) for a bit of volume
- It reaches full size in the first 18% (ease-out) and rises 7px while **the blobs shrink one at a time, staggered**. Shrinking them together looks like "circles vanished"; staggering looks like "smoke dispersed"

![](docs/images/en/poof-curve.png)

### 3. Knockdown

![](docs/images/en/film-knockdown.png)

- No extra art: **only rotates the idle sprite**
- Angles go **15° → 35° → 60° (3 ticks each) → 90°**. Snapping without interpolation suits pixel art
- **The pivot is the sprite's center.** Rotating around the feet buries half the body in the floor (left of the image below)
- The center height is chosen so the lowest point after rotation sits on the floor. The article's formula uses the bounding box corners: `half_y = |w/2·sin a| + |h/2·cos a|`
- Once flat, it sinks 3px (the ears stick out and would hold the body up). For the first 3 ticks after landing it is raised 1px for a tiny bounce
- From 0.6 s it is **hidden 4 ticks, shown 4 ticks**, gone at 1.04 s. Dust on landing

![](docs/images/en/knockdown-pivot.png)

### 4. Dissolve

![](docs/images/en/film-dissolve.png)

Each pixel gets a value `v` in 0–1. Pixels at or below a rising threshold `t` are discarded.

```js
// effects.js — dissolveField()
noise = 0.85 * hash2(floor(x / 3), floor(y / 3)) + 0.15 * hash2(x, y); // 3px blocks + 1px grain
dist  = (d − dmin) / (dmax − dmin);       // distance from the hit, normalized over opaque pixels
v     = 0.3 * noise + 0.7 * dist;
// threshold sweeps −0.12 → 1.12 in 0.38 s
t = age / 0.38 * 1.24 − 0.12;
```

![](docs/images/en/dissolve-field.png)

- **3px noise cells** are the key. Pure 1px noise looks like TV static and fights the pixel-art grain
- **70% distance** makes the body crumble away from where the sword hit
- Edge: `v ≤ t + 0.035` is white, `v ≤ t + 0.075` is a per-enemy pale tint. As the article warns, **avoid orange**: it reads as burning
- **Embers**: among the pixels that crossed the threshold this frame (`prevT < v ≤ t`), those whose coordinate hash is `< 1/14` emit one ember. Embers wobble upward at 12–24 px/s and live 0.3–0.55 s. Because it uses a coordinate hash instead of a random roll, they come from the same spots every replay
- The body is gone at 0.38 s; the effect lasts until the last ember dies

### 5. Sink through the floor

![](docs/images/en/film-sink.png)

```js
// up at 150 px/s, gravity 1400 px/s² (down is +)
drop(t) = round(−150·t + ½·1400·t²)
```

![](docs/images/en/sink-curve.png)

- The article's first version (just sliding down) didn't read as falling, so it **hops first**. The apex is `150² / (2·1400) ≈ 8px` at about 0.107 s
- Pixels below the floor are discarded by **world y** (`dstY + y >= floorY`). Cutting in UV (sprite) space would move the cut line along with the sprite, and it would not look like sinking into the floor
- Two small dust puffs on either side when the feet cross the floor line
- A ~35px sprite is fully under the floor at 0.37 s

### 6. Ghost

![](docs/images/en/film-ghost.png)

- **In 4 ticks** the sprite shifts to pale blue `(110, 150, 190)`. Instead of replacing the color, brightness follows the original luminance `0.299R + 0.587G + 0.114B`, so the face and clothing shading survive
- Opacity drops to `1 − 0.4k` (60% at the end)
- Then over 0.42 s with `v = clamp((age − 0.06) / 0.42)`: **rise `34·v^1.6`px** and **`alpha × (1 − v^1.3)`**. Exponents above 1 make it "leave slowly, then drift up"
- As the article concludes, raising **the same sprite in the same pose** looks more natural than spawning separate ghost art. This demo adds a soft blue light on the glow layer and a few wisp particles

![](docs/images/en/ghost-curve.png)

---

## Background, particles and glow

- **Two low-res canvases**: `lo` (320×180) for regular art and `glow` for anything that emits light. At the end `lo` is scaled **×4 nearest-neighbor**, and `glow` is scaled **×4 smoothly and added** (`lighter`). Crisp pixels, soft light
- **Background**: a banded sky gradient dithered with Bayer thresholds; the moon, mountain ridges (summed sines), the castle silhouette (its windows also glow), trees made of overlapping round canopies, cobblestones and grass, all drawn once at startup with a seeded RNG and cached
- **Animated**: torch flames (four color layers wobbling every frame) and the light they cast on the ground, twinkling stars, fireflies
- **Particles**: dust (outlined circles), sparks (lines with gravity), impact rings, embers, wisps, spawn twinkles
- **Slash arc**: pixels plotted along an arc with thickness `sin(πu)`, white core and light-blue rim

---

## Debug overlay

Press `D` to show the floor line, hit point (red cross), feet (green dot), knockdown pivot (yellow), live values and a timeline. During a dissolve, `v` is drawn as a **heat map** with the threshold band in white.

| Dissolve (v heat map) | Knockdown (pivot and angle) |
|:-:|:-:|
| ![](docs/images/debug-dissolve.gif) | ![](docs/images/debug-knockdown.gif) |

---

## How the README images are made

Opening `index.html?capture=1` stops the real-time loop and only exposes the `window.lab` API. The RNG is seeded (mulberry32) and dissolve embers come from a coordinate hash, so **every capture produces the same GIF**.

```js
lab.set({ mode: 'compare', enemy: 0 }); // reset state
lab.run(24);                             // advance 24 ticks and render
lab.attack();                            // strike
```

[`tools/capture.mjs`](tools/capture.mjs) drives this API in headless Chrome (puppeteer-core), grabs the canvas every 2 ticks and encodes GIFs with [gifenc](https://github.com/mattdesl/gifenc). The diagrams are drawn by [`tools/figures.html`](tools/figures.html), which runs the real `Death` class.

```bash
python3 -m http.server 8765
```

```bash
cd tools && npm install && node capture.mjs
```

---

## Differences from the article

- **Engine**: the article uses Godot 4 (GDScript + a `canvas_item` shader). This uses browser Canvas 2D and per-pixel work on the CPU
- **Knockdown floor contact**: the bounding-box formula makes sprites with protruding shapes (like a club) float, because the box corner is transparent. This demo computes **the lowest actual pixel after rotation** (cached per angle). The long-eared goblin adds extra sink via `kdSink`
- **Ember spawning**: decided by a coordinate hash rather than a random roll, and tested over the interval "threshold last drawn → threshold now" so it doesn't depend on how often frames are drawn
- **Art**: the article uses sprite images; here every character is procedural, so the death animation is just a set of joint angles
- **Extra polish**: slash arc, sparks, impact rings, screen shake, glow layer and ghost wisps, all without changing the core of each effect

## Run locally

It uses ES modules, so serve it from a local server instead of `file://`:

```bash
python3 -m http.server 8765
```

Then open `http://localhost:8765/`.

## Credits

- Effect numbers and steps: SpriteCook Blog, "[6 ways an enemy can die in a 2D game, from a death animation to a ghost](https://www.spritecook.ai/blog/2d-enemy-death-effects-dissolve-knockdown-ghost)"
- Font: [DotGothic16](https://fonts.google.com/specimen/DotGothic16) (SIL Open Font License)
- Code: [MIT License](LICENSE)
