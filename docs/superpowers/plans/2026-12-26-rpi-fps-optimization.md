# Raspberry Pi-Grade FPS Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate every remaining CPU, GPU-compositor, and main-thread frame bottleneck across `/tv` and shared VFX/UI components so QuizLive sustains smooth, jank-free FPS with 20 players across all 5 themes even on Raspberry Pi-class hardware, with zero changes to visual craft or game mechanics.

**Architecture:** We optimize the four measured runtime hotspots in priority order without altering visual output or game rules: (1) PixelFX software renderer (`composite` 32-bit fast path, 30fps native cadence, `Ghosts` periodic frame cache, `fire/_lib` precomputed specs, `Painter.glow` clipped loop), (2) Huashu painterly Christmas engine (eliminate eager 330–580ms impasto prebuild stall, cache static atmosphere gradients/snow sprites/beam sprites, restrict gold-leaf sweep to corner bounds, `{ alpha: false }` + `imageSmoothingQuality = 'medium'`), (3) GPU-composited TV CSS/DOM effects (`BorderBeam` rotating conic-gradient, `RetroGrid` bounded texture, `SparklesText` CSS keyframes, `TvLobby` `Marquee repeat={2}`, `MagicCard` zero-overhead TV mode, `Particles` 30fps `dpr=1`, Apple Studio radial gradients without `blur-3xl`), and (4) TV React render hot paths (`TvTimer` ref-driven SVG/bar with 1Hz state, `TvQuestion` `React.memo` + `Set` lookup + ref-driven `BlurRevealImage`, `NumberTicker` lightweight count-up). Every task is verified by unit tests and before/after Microsoft Edge CDP benchmarks (1× native + 4× Raspberry Pi CPU throttle + 60 rapid transitions with 20 bots).

**Tech Stack:** React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, HTML5 Canvas 2D, Express + Socket.IO, Vitest, Microsoft Edge CDP (`scratch/cdp-bench.mjs`).

**Spec:** User requirements + Baseline Edge CDP Stress Test (2026-12-26, 20 bots, 60 question transitions, 1256×628 viewport, `/tv` + `/host` both open):
- Baseline 4× RPi throttle: `lobby_pub_arcade` **16.2 FPS** (`p95 264.9ms`, `747` DOM nodes), `pub_arcade` **32.3 FPS** (`p95 40.1ms`), `pub_tavern` **43.1 FPS** (`p95 30.1ms`), `christmas` **70.5 FPS** with **330.1ms freeze** (`259.9ms` even on 1× laptop), `stress60` **20 Long Tasks (`2,362ms` total, max `579ms`)**.
- Targets (4× RPi throttle, `/tv` + `/host` both open):
  - `lobby_pub_arcade`: **>= 55 FPS** (was 16.2), `p95 <= 25ms` (was 264.9ms), DOM nodes **<= 420** (was 747)
  - `pub_arcade` & `pub_tavern`: **>= 58 FPS** (was 32.3 / 43.1), `p95 <= 22ms`
  - `christmas`: **>= 58 FPS**, `maxMs <= 60ms` steady-state (was 330.1ms!)
  - `stress60` (60 rapid transitions × 20 bots): max Long Task **<= 150ms** (was 579ms), JS heap flat, `0` leaked canvases/DOM nodes.

## Global Constraints

- **Zero visual or gameplay regression:** Do NOT remove effects, simplify aesthetics, lower visual fidelity perceptibly, or alter scoring, timers, rerolls, power-ups, or quiz mechanics.
- **Keep `Sfeer-effecten` OFF invariant:** When `Sfeer-effecten` is toggled off, canvas count stays `0`, canvas pixels stay `0`, and animations remain stopped.
- **No new npm dependencies:** Pure TypeScript/JS/CSS/Canvas optimizations only.
- **Windows PowerShell compatibility:** Use `npm.cmd run build` and `npm.cmd test`; never corrupt user quiz files under `server/data/quizzes/` or `server/data/uploads/` (restore `server/data/active-quiz.json` and `server/data/ui-theme.json` after test runs).
- **Ponytail discipline:** Smallest complete change per task; zero speculative abstractions or unused flags.

## Review Focus

1. **PixelFX visual parity across `flip`, `angle`, `bg !== null`, and `lightK !== 1`:** Optimizing `composite()` (32-bit fast path) and `Painter.glow()` (bounds clamping) must produce byte-identical RGBA output to the reference implementation for transparent, solid-color, and `Uint32Array` backgrounds, as well as edge-clipped glows. *(Pinned in Task 1)*
2. **PixelFX seamless periodic loop wraparound & cache eviction:** Caching `Ghosts.at(t)` slots and `fire/_lib` specs must wrap seamlessly across `t = 0` / `t = D`, never mutate shared cached particle objects across frames, and bound cache size so switching themes repeatedly cannot leak memory. *(Pinned in Task 2)*
3. **Huashu Christmas Finale transition & resize lifecycle:** Removing eager `scheduleFinalePrebuild` must still build the Van Gogh impasto plate smoothly when entering `FINALE_*`, dispose all newly cached atmosphere/sprite/beam offscreen canvases on disable/unmount/resize, and render cleanly in `prefers-reduced-motion` static mode. *(Pinned in Task 3)*
4. **TV non-interactive vs Host/Player interactive surfaces:** Disabling `MagicCard` pointer-spotlight layers on `/tv` (`data-tv-stage="true"`) must preserve hover spotlights on `/host` and `/play`; `BorderBeam` GPU rotation must stay clipped strictly to the border ring across light and dark themes and unmount on Host Studio or reduced motion. *(Pinned in Task 4)*
5. **Timer & Leaderboard accuracy under pause, resume, and 20-player bursts:** Ref-driven `TvTimer` must snap accurately on pause/resume, urgent `<= 5s` state transitions, and question jumps (`questionStartedAt`/`questionEndsAt` changes), and 20-player `AnimatedLeaderboard` + `TvQuestion` must never show stale scores or missed answers. *(Pinned in Task 5)*

---

### Task 1: Optimize PixelFX Core Renderer (`composite`, `Painter.glow`, 30fps Native Cadence)

**Files:**
- Modify: `client/src/vfx/pixelfx/engine/core/fx.js:90-131`
- Modify: `client/src/vfx/pixelfx/engine/core/painter.js:250-290`
- Modify: `client/src/vfx/pixelfx/PixelFxStage.tsx:355-375`
- Test: `server/test/pixelfx-core.test.ts` (new Vitest suite importing the pure JS core modules directly)

**Interfaces:**
- Consumes: `createFrame`, `clearFrame`, `painterFor`, `composite` from `client/src/vfx/pixelfx/engine/core/index.js`
- Produces: Same exact exported signatures `composite(f, out, bg = null, lightK = 1)` and `Painter.prototype.glow(x, y, r, c, k = 0.5)` with byte-identical output and ~5–8× faster throughput; `PixelFxStage` runs TV at native `30` FPS (`1000 / 30`) and mobile at `24` FPS (`1000 / 24`).

- [ ] **Step 1: Write the parity & edge-case test in `server/test/pixelfx-core.test.ts`**

Test assertions:
- `composite_transparent_fast_path_matches_reference`: create a `64x48` frame, paint opaque pixels, translucent `blendPx` pixels, additive `glow` pixels (including out-of-bounds clip coordinates `(-4, -4)` and `(62, 46)`), and leave >80% empty; assert `composite(frame, out, null, 0.85)` matches a local reference implementation byte-for-byte across all `64 * 48 * 4` bytes.
- `composite_solid_and_array_bg_matches_reference`: verify `bg = 0xff112233` (number) and `bg = new Uint32Array(w * h)` both match byte-for-byte.
- `painter_glow_bounds_clipping`: draw `p.glow(-5, 10, 12, 0xff44aaee, 0.7)` and `p.glow(66, 49, 15, 0xffffffff, 1.0)` with non-zero `frame.ox = -3, frame.oy = 2`; assert no out-of-bounds wrap-around and exact center/edge intensity match.

- [ ] **Step 2: Run test to verify test harness loads the PixelFX core**

Run: `npm.cmd test -- pixelfx-core`
Expected: PASS on current reference behavior (establishing our byte-exact parity oracle before optimizing).

- [ ] **Step 3: Optimize `composite()` in `client/src/vfx/pixelfx/engine/core/fx.js`**

- When `out.byteOffset % 4 === 0` and little-endian (standard on x86/ARM/Pi), create a `Uint32Array(out.buffer, out.byteOffset, n)` view once per call (or reuse cached `WeakMap<Uint8ClampedArray, Uint32Array>` so zero allocations per frame!).
- Fast path for `bg === null`:
  - `if ((c | l) === 0) { out32[i] = 0; continue; }` (skips ~88% of pixels in 1 instruction!)
  - `if (l === 0) { out32[i] = c; continue; }` (skips bit-unpacking & repacking for non-lit pixels!)
- Keep exact math for translucent + lit pixels and non-null `bg` paths so RGBA output is byte-identical (rounding via `Uint8ClampedArray` truncation/clamp equivalence).

- [ ] **Step 4: Optimize `Painter.glow()` in `client/src/vfx/pixelfx/engine/core/painter.js`**

- Clamp `x0/x1` to `[this.ox, this.ox + this.w - 1]` and `y0/y1` to `[this.oy, this.oy + this.h - 1]` BEFORE entering the nested loop (eliminates wasted iterations on off-canvas glow radii).
- Pre-multiply `const effK = k * this.fade * this.lightK;` once; return early if `effK <= 0.004`.
- Pre-extract `cr = c & 255`, `cg = (c >>> 8) & 255`, `cb = (c >>> 16) & 255`, `invR = 1 / r`, and write directly into `this.L[rowOffset + (sx - ox)]` avoiding per-pixel method call overhead (`this.add`).

- [ ] **Step 5: Match `PixelFxStage.tsx` TV cadence to native `meta.fps` (30fps)**

- Change `minFrameMs` in `client/src/vfx/pixelfx/PixelFxStage.tsx:359` from `surface === 'mobile' ? 1000 / 32 : 1000 / 48` to `surface === 'mobile' ? 1000 / 24 : 1000 / 30`.
- Also clamp `dt` accumulator cleanly (`accumMs %= minFrameMs` or `Math.min(0.06, accumMs / 1000)`) so animation playback speed stays 100% identical to before.

- [ ] **Step 6: Run parity tests and verify**

Run: `npm.cmd test -- pixelfx-core`
Expected: PASS (100% byte-identical output + zero errors).

- [ ] **Step 7: Commit**

```bash
git add client/src/vfx/pixelfx/engine/core/fx.js client/src/vfx/pixelfx/engine/core/painter.js client/src/vfx/pixelfx/PixelFxStage.tsx server/test/pixelfx-core.test.ts
git commit -m "perf(pixelfx): fast-path composite, clipped glow loop, and native 30fps cadence"
```

---

### Task 2: Eliminate PixelFX Per-Frame Physics Re-Simulation & Allocations (`Ghosts`, `energy-core`, `teleporter-pad`, `fire/_lib`)

**Files:**
- Modify: `client/src/vfx/pixelfx/engine/fx/scifi/_lib.js:75-136`
- Modify: `client/src/vfx/pixelfx/engine/fx/scifi/energy-core.js:44-206`
- Modify: `client/src/vfx/pixelfx/engine/fx/scifi/teleporter-pad.js:24-116`
- Modify: `client/src/vfx/pixelfx/engine/fx/fire/_lib.js:246-326`
- Modify: `client/src/vfx/pixelfx/engine/fx/fire/torch.js:75-91`
- Modify: `client/src/vfx/pixelfx/engine/fx/fire/candle.js:73-120`
- Modify: `client/src/vfx/pixelfx/engine/fx/fire/tavern-hearth.js:35-46`
- Modify: `client/src/vfx/pixelfx/engine/fx/weather/chalk-motes.js:35-55`
- Test: `server/test/pixelfx-loops.test.ts`

**Interfaces:**
- Consumes: `Ghosts` (`scifi/_lib.js`), `burn` (`fire/_lib.js`), `EFFECT_MODULES` (`registry.js`).
- Produces:
  - `Ghosts.prototype.at(t)`: lazily caches quantized 30fps frame snapshots (`Math.round(this.D * 30)` slots) on first visit so subsequent loop cycles do `O(1)` lookup with zero `1/240s` re-simulation; caps `energy-core`/`teleporter-pad` module `cache` Maps at `16` entries.
  - `burn(p, t, T, o)`: caches static tongue table `TT`, colors (`SMOKE`, `EMB`, `GLOW`), and precomputed periodic particle specs (`smokeSpecs`, `puffSpecs`, `lickSpecs`, `emberSpecs`) in a bounded `Map` (max `32` entries) keyed by `(S, D, height, spread, smoke, puffs, licks, embers, H[0], H[6])`.
  - Palette ramp helper `cachedFit(palette, n)` in `core/color.js` (or module-level bounded cache) so `fit(o.palette, N)` / `hotFirst(F)` never re-parses hex strings every frame.

- [ ] **Step 1: Write loop wraparound, immutability, and perf regression tests in `server/test/pixelfx-loops.test.ts`**

Test assertions:
- `ghosts_at_wraps_seamlessly_and_caches_slots`: instantiate `Ghosts(2.4)` with 40 particles; assert `g.at(0)` and `g.at(2.4)` return identical particle coordinates/counts, and calling `g.at(t)` across 150 frames renders without mutating cached particle state.
- `arcade_and_tavern_ambient_frame_budget`: render 60 consecutive frames of `pub_arcade` ambients (2 `teleporter-pad` + 2 `energy-core` + `chalk-motes`) and `pub_tavern` ambients (`tavern-hearth` + 2 `torch`) into a `320x180` frame; assert non-zero rendered pixels AND average per-frame JS render time stays low (warm loop 2nd cycle is at least 3× faster than cold uncached work or `< 4ms/frame` on host Node).
- `scifi_and_fire_caches_are_bounded`: invoke with 50 distinct seeds and assert internal cache size never exceeds its cap.

- [ ] **Step 2: Run test to verify current baseline / test behavior**

Run: `npm.cmd test -- pixelfx-loops`
Expected: Fails on bounded-cache / fast-warm-loop assertion.

- [ ] **Step 3: Add lazy 30fps slot cache to `Ghosts.at(t)` in `client/src/vfx/pixelfx/engine/fx/scifi/_lib.js`**

- In `Ghosts` constructor: `this.fps = opts.fps ?? 30; this.slots = Math.max(1, Math.round(period * this.fps)); this._frames = new Array(this.slots);`
- In `add(...)`: invalidate `this._frames.fill(undefined)`.
- In `at(t)`: compute `const wrapped = ((t % this.D) + this.D) % this.D; const slot = Math.floor((wrapped / this.D) * this.slots) % this.slots;`. If `this._frames[slot]` is undefined, compute the particle list once for `slotT = (slot / this.slots) * this.D` and store it. Set `this.ps.list = this._frames[slot]; this.ps.t = wrapped; return this.ps;`. (Note: `Particles.draw()` is read-only over `this.list`, so sharing the cached array per slot is completely safe!)

- [ ] **Step 4: Cache parsed palettes/ramps & bound module caches in `scifi/energy-core.js`, `scifi/teleporter-pad.js`, `fire/torch.js`, `fire/candle.js`, `fire/tavern-hearth.js`, `weather/chalk-motes.js`**

- Bound `cache` Maps in `energy-core.js` and `teleporter-pad.js` to max `16` entries (`if (cache.size >= 16) cache.delete(cache.keys().next().value)`), and include cached `H = fit(o.metal, 6)` inside `setup(o)` so `drawBack` and `draw` do zero `fit()` calls per frame.
- In `energy-core.js`: cache the `core()` plasma `tileFbm` or quantize `ph` to 30fps (`Math.floor(t * 30)`) and cache the `30x30` plinth/cap static pixel shapes or hoist invariant expressions out of the pixel callback (`invR = 1 / R`, `R2`, etc.).
- In `fire/torch.js`, `fire/candle.js`, `fire/tavern-hearth.js`, `weather/chalk-motes.js`: cache `fit()` / `hotFirst()` ramps per palette array reference (`WeakMap`) so zero hex parsing runs per frame.
- In `weather/chalk-motes.js`: precompute the `count` mote descriptors once per `(S, dens)` instead of calling `rand(S, i + 50, k)` 12 times × 48 motes = **576 hash calls per frame**.

- [ ] **Step 5: Precompute static specs in `burn()` (`client/src/vfx/pixelfx/engine/fx/fire/_lib.js`)**

- Cache `TT`, `SMOKE`, `EMB`, `GLOW`, and the 4 static `looped()` particle arrays (`smokeSpecs`, `puffSpecs`, `lickSpecs`, `emberSpecs`) in a bounded `Map` (max `32` entries).
- Replace per-frame `looped(...)` closure + `rng(seed, i)` creation inside `burn()` with tight `for` loops over the precomputed spec arrays — zero object/closure allocations per frame, bit-identical flame motion!

- [ ] **Step 6: Run tests to verify pass**

Run: `npm.cmd test -- pixelfx-loops pixelfx-core`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add client/src/vfx/pixelfx/engine/fx/ server/test/pixelfx-loops.test.ts
git commit -m "perf(pixelfx): cache periodic Ghosts frames and precompute fire/mote specs"
```

---

### Task 3: Eliminate Huashu Christmas 330–580ms Stall & Per-Frame Canvas Allocations

**Files:**
- Modify: `client/src/vfx/huashu/HuashuChristmasCanvas.tsx:200-460`
- Modify: `client/src/vfx/huashu/painterlyLib.ts:1630-2339`
- Test: `server/test/huashu-perf.test.ts`

**Interfaces:**
- Consumes: `buildStorybookWinterPlate`, `buildGoldFiligreePlate`, `buildStarryImpastoPlate`, `drawPhaseAtmosphere`, `drawPaintedSnowflakes`, `drawGoldLeafSweep`, `drawDiagonalLightBeams`, `drawGoldLeafMotes`, `drawRisingHearthEmbers` from `client/src/vfx/huashu/painterlyLib.ts`.
- Produces:
  - `HuashuChristmasCanvas`: opaque 2D context `{ alpha: false }`, `ctx.imageSmoothingQuality = 'medium'`, **NO eager `scheduleFinalePrebuild` during non-finale phases** (only builds `impastoPlate` lazily when `finaleMix > 0.01`, or incrementally without blocking `LOBBY`/`QUESTION_ACTIVE`!), disposes all cached atmosphere plates on resize/disable/unmount.
  - `painterlyLib.ts`:
    - `createAtmospherePlates(w, h)` (or tiny cached `256x144` offscreen canvases for vignette, celebration halo, finale scrim, and hearth underglow) drawn with `ctx.globalAlpha` + `ctx.drawImage` — **0 gradient allocations/frame**.
    - Pre-baked 3 snowflake sprites (`24x24` offscreen canvases matching gouache dab, 6-arm crystal, and petal) + cached per-seed flake/mote/ember descriptor arrays — **0 `mulberry32` + 0 path rasterization/frame**.
    - Pre-baked diagonal light beam sprite (`64x256`) — **0 gradient allocations/frame**.
    - `drawGoldLeafSweep`: clips/blits only the 4 corner regions (`cornerSize = Math.ceil(Math.min(w, h) * 0.28)`) instead of clearing/masking/blitting the entire `1440×810` `sweepScratch` canvas — **~75% less overdraw**.

- [ ] **Step 1: Write unit tests in `server/test/huashu-perf.test.ts`**

Test assertions:
- `snowflake_and_mote_descriptors_are_deterministic_and_cached`: verify the exported descriptor builders return identical coordinates for the same `(count, seed)` and return the same cached array reference on repeat calls.
- `corner_sweep_rects_cover_all_four_corners`: verify the corner rect helper returns 4 non-overlapping rectangles inside `[0, w] × [0, h]` whose combined area is `< 35%` of `w * h` on 16:9 viewports and contains every glint anchor.

- [ ] **Step 2: Run test to verify it fails before implementation**

Run: `npm.cmd test -- huashu-perf`
Expected: FAIL (helpers not yet exported).

- [ ] **Step 3: Optimize hot-loop renderers in `client/src/vfx/huashu/painterlyLib.ts`**

- Export `getSnowflakeSpecs(count, seed)`, `getGoldMoteSpecs(count, mode)`, `getHearthEmberSpecs(count)` (bounded `Map` cache, max `12` entries) so `mulberry32` runs once instead of 28×/sec.
- Add 3 tiny pre-baked snowflake sprites + 1 diagonal light beam sprite + 1 hearth-underglow sprite + 3 low-res (`256×144`) atmosphere plates (vignette, celebrationHalo, finaleScrim) to `getGlowSprites()` (with a `disposeGlowSprites()` or zero-leak static reuse of <350KB total VRAM).
- Rewrite `drawDiagonalLightBeams`, `drawPaintedSnowflakes`, `drawRisingHearthEmbers`, `drawPhaseAtmosphere` to draw those cached sprites/plates with `globalAlpha`, preserving identical palette colors, sizes, rotations, and opacity curves.
- Export `getFiligreeCornerRects(w, h)` and update `drawGoldLeafSweep` to clear, gradient-fill, `destination-in` mask, and `lighter`-blit ONLY those 4 corner rects!

- [ ] **Step 4: Remove eager `scheduleFinalePrebuild` & use opaque context in `client/src/vfx/huashu/HuashuChristmasCanvas.tsx`**

- Change `canvas.getContext('2d')` to `canvas.getContext('2d', { alpha: false })`.
- Change `ctx.imageSmoothingQuality = 'high'` to `'medium'`.
- Remove `scheduleFinalePrebuild` on mount/resize so switching to `christmas` during `LOBBY` or `QUESTION_ACTIVE` NEVER causes a 260–580ms main-thread stall; `ensureImpastoPlate` builds it strictly on demand when entering `FINALE_*`!

- [ ] **Step 5: Run tests & TypeScript build check**

Run: `npm.cmd test -- huashu-perf`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add client/src/vfx/huashu/HuashuChristmasCanvas.tsx client/src/vfx/huashu/painterlyLib.ts server/test/huashu-perf.test.ts
git commit -m "perf(huashu): eliminate 330ms impasto stall and cache per-frame sprites/gradients"
```

---

### Task 4: Move TV CSS/DOM Effects to GPU Compositor & Cut 20-Player Lobby DOM in Half

**Files:**
- Modify: `client/src/components/magic/BorderBeam.tsx:1-67`
- Modify: `client/tailwind.config.js:100-156`
- Modify: `client/src/components/magic/SparklesText.tsx:1-101`
- Modify: `client/src/components/magic/MagicCard.tsx:1-102`
- Modify: `client/src/components/magic/RetroGrid.tsx:1-54`
- Modify: `client/src/components/magic/Particles.tsx:70-220`
- Modify: `client/src/components/tv/TvLobby.tsx:260-300`
- Modify: `client/src/components/tv/TvThemeBackdrop.tsx:180-275`

**Interfaces:**
- Consumes: `useOptionalTheme` (`theme/ThemeProvider.tsx`), existing `BorderBeamProps`, `SparklesTextProps`, `MagicCardProps`, `RetroGridProps`, `ParticlesProps`.
- Produces: 100% backwards-compatible component props and visuals:
  - `BorderBeam`: renders the exact same glowing beam tracing the container border using a GPU-composited `transform: rotate(360deg)` `conic-gradient` masked to the `border-width` ring (0ms main-thread paint; replaces `offset-distance`).
  - `SparklesText`: animates the exact same 4-point SVG sparkles using pure CSS `animate-sparkle-pop` keyframes instead of 6–7 JS Framer Motion `<motion.svg>` loops.
  - `MagicCard`: checks `themeCtx?.isTvStage` (or `document.documentElement.dataset.tvStage === 'true'`) and skips pointer-hover `useMotionValue` + 2 `motion.div` mask-composite overlay layers on non-interactive `/tv` (keeps hover spotlight intact on `/host` and `/play`).
  - `RetroGrid`: shrinks inner scrolling grid div from `[height:300vh] [width:600vw]` (37M px!) to `[height:200vh] [width:240vw]` with `[margin-left:-70%]` — visually identical perspective floor with **~4× less GPU texture memory**.
  - `Particles`: caps rAF to `30 FPS`, uses `dpr = 1`, eliminates per-particle `ctx.save()/translate()/restore()` and per-particle `rgba(...)` string allocations (sets `ctx.fillStyle` once and varies `ctx.globalAlpha`).
  - `TvLobby`: passes `repeat={2}` to both 20-player `<Marquee>` rows (cuts Lobby DOM from **747 → ~410 nodes**, 100% seamless infinite loop!).
  - `TvThemeBackdrop`: replaces `blur-3xl` (`filter: blur(64px)`) on the 3 Apple Studio `34rem` glow divs with smoother soft radial gradients (identical luminous Keynote aura, zero 64px blur GPU passes).

- [ ] **Step 1: Upgrade `BorderBeam.tsx` and `tailwind.config.js` to GPU-composited rotation**

- Add `'border-beam-spin': { from: { transform: 'rotate(0deg)' }, to: { transform: 'rotate(360deg)' } }` and animation `'border-beam-spin': 'border-beam-spin calc(var(--duration, 12) * 1s) linear infinite'` in `client/tailwind.config.js`.
- In `client/src/components/magic/BorderBeam.tsx`: render a border-masked wrapper (`padding: calc(var(--border-width) * 1px)`, `mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)`, `maskComposite: 'exclude'`, `WebkitMaskComposite: 'xor'`) containing a centered oversized square (`inset-[-100%]`) with `conic-gradient(from 0deg, transparent 0deg, transparent 285deg, var(--color-from) 330deg, var(--color-to) 352deg, transparent 360deg)` animated with `animate-border-beam-spin` (with `animationDelay: var(--delay)`). Zero `offset-distance` main-thread repaints!

- [ ] **Step 2: Move `SparklesText.tsx` off JS Framer Motion onto CSS `animate-sparkle-pop`**

- Replace `<motion.svg>` with standard `<svg>` styled with `animate-sparkle-pop` and inline `animationDuration: '${sparkle.duration}s'`, `animationDelay: '${sparkle.delay}s'`, and `--sparkle-scale: sparkle.scale` (update `sparkle-pop` keyframe in `tailwind.config.js` to use `scale(var(--sparkle-scale, 1))`). Removes 6–7 infinite JS animation loops on Lobby, Round Intro, and Leaderboard headers!

- [ ] **Step 3: Zero-overhead TV mode in `MagicCard.tsx`**

- Split `MagicCard` cleanly: check `const isTvStage = typeof document !== 'undefined' && document.documentElement.dataset.tvStage === 'true';`. When `reducedMotion || isTvStage`, render the plain `<div className="group relative overflow-hidden theme-surface-card transition-colors duration-200 ..."><div className="relative z-10 h-full w-full">{children}</div></div>` WITHOUT mounting `MagicCardInteractive` (zero `useMotionValue`, zero `useMotionTemplate`, zero mask-composite overlays on `/tv`!). Keep interactive hover spotlight unchanged for `/host` and `/play`.

- [ ] **Step 4: Optimize `RetroGrid.tsx`, `Particles.tsx`, `TvLobby.tsx`, and `TvThemeBackdrop.tsx`**

- `RetroGrid.tsx`: change `[height:300vh] [inset:0%_0px] [margin-left:-50%] [transform-origin:100%_0_0] [width:600vw]` → `[height:200vh] [inset:0%_0px] [margin-left:-70%] [transform-origin:50%_0_0] [width:240vw]`.
- `Particles.tsx`: use `dpr = 1`, cap `animate` to `minFrameMs = 1000 / 30`, skip `pointermove` listener when `document.documentElement.dataset.tvStage === 'true'`, set `ctx.fillStyle = 'rgb(...)'` once per frame, and draw each circle via `ctx.globalAlpha = c.alpha; ctx.beginPath(); ctx.arc(c.x + c.translateX, c.y + c.translateY, c.size, 0, Math.PI * 2); ctx.fill();`.
- `TvLobby.tsx`: add `repeat={2}` to both `<Marquee>` components when `useMarqueeLayout` is true.
- `TvThemeBackdrop.tsx`: remove `blur-3xl` from the 5 Apple Studio background aura divs and widen their radial-gradient fade stops (`transparent 72%` → `transparent 70%` with soft mid-stop) so the visual aura stays identical with zero 64px blur filter passes.

- [ ] **Step 5: Verify client build compiles cleanly**

Run: `npm.cmd run build`
Expected: Exit code 0, clean Vite + TypeScript production build.

- [ ] **Step 6: Commit**

```bash
git add client/tailwind.config.js client/src/components/magic/ client/src/components/tv/TvLobby.tsx client/src/components/tv/TvThemeBackdrop.tsx
git commit -m "perf(tv): GPU-composited BorderBeam/SparklesText, bounded RetroGrid, repeat=2 Lobby marquee"
```

---

### Task 5: Optimize TV React Hot Paths (`TvTimer`, `TvQuestion`, `TvReveal`, `AnimatedLeaderboard`, `NumberTicker`)

**Files:**
- Modify: `client/src/components/tv/TvTimer.tsx:1-201`
- Modify: `client/src/components/tv/TvQuestion.tsx:1-265,330-585`
- Modify: `client/src/components/tv/AnimatedLeaderboard.tsx:1-263`
- Modify: `client/src/components/magic/NumberTicker.tsx:1-101`
- Modify: `client/src/components/tv/TvReveal.tsx:80-150`
- Modify: `client/src/components/tv/TvLobby.tsx:66-70`

**Interfaces:**
- Consumes: `PublicGameState`, `TvTimerProps`, `NumberTickerProps`.
- Produces:
  - `TvTimer`: wrapped in `React.memo`; updates SVG `circleRef.current.style.strokeDashoffset` and progress `barRef.current.style.transform` directly via DOM refs every 100ms while only updating React state `remainingSec` at **1Hz** (only when integer second changes!) — cuts timer React re-renders by **5×** and makes the progress bar even smoother!
  - `TvQuestion`, `TvReveal`, `TvLobby`, `AnimatedLeaderboard`: wrapped in `React.memo`; `TvQuestion` builds `answeredSet = useMemo(() => new Set(state.answeredPlayerIds), [state.answeredPlayerIds])` (`O(1)` lookup with 20 players), updates `BlurRevealImage` via `imgRef.current.style.filter` directly (0 React re-renders during blur reveal!), and restricts `backdrop-blur-md` on small pills to `apple_studio` only (avoiding live-canvas readback blur on dark pub/christmas themes!).
  - `NumberTicker`: short-circuits Framer Motion spring/observer creation when `reducedMotion` is true or `value === initialNumeric` and uses a single shared `Intl.NumberFormat` cache per `(locale, decimalPlaces)` so 20 leaderboard rows never construct 20 separate `Intl.NumberFormat` instances.
  - `AnimatedLeaderboard`: replaces per-row `layoutId` spring layout thrashing on rows `#4..#20` (keeps smooth `layout` animation for all rows when `players.length <= 12`, and uses lightweight CSS transitions for ranks `> 10` when 20 players are active, preserving top-10 smooth rank-climb motion!).

- [ ] **Step 1: Refactor `TvTimer.tsx` to direct DOM refs + 1Hz integer state**

- Keep `remainingSec` in `useState` (updated only when `Math.ceil(rem / 1000)` changes!).
- Store `circleRef = useRef<SVGCircleElement>(null)` and `barRef = useRef<HTMLDivElement>(null)`.
- Inside `useEffect`, update `circleRef.current.style.strokeDashoffset` and `barRef.current.style.transform = 'scaleX(' + ratio + ')'` directly on each 100ms tick (and immediately on pause/resume/question change). Remove `transition-[stroke-dashoffset] duration-200` jank and wrap `TvTimer` in `memo(...)`.

- [ ] **Step 2: Optimize `TvQuestion.tsx` (`BlurRevealImage`, `Set` lookup, dark-theme pill readbacks, `React.memo`)**

- In `BlurRevealImage`: drive `imgRef.current.style.filter` directly inside `useEffect` (200ms interval, snapping cleanly on pause/unmount) with zero `setState` ticks.
- Memoize `answeredSet = useMemo(() => new Set(state.answeredPlayerIds), [state.answeredPlayerIds])` and replace all 3 `state.answeredPlayerIds.includes(p.id)` calls with `answeredSet.has(p.id)`.
- Remove `backdrop-blur-md` from the 4 small pill badges in `TvQuestion.tsx` when `themeId !== 'apple_studio'` (avoids 4 Chromium canvas-readback blur passes per frame over animated PixelFX/Huashu canvases while keeping exact dark pill look).
- Wrap `TvQuestion`, `TvReveal`, and `TvLobby` in `memo(...)`.

- [ ] **Step 3: Optimize `NumberTicker.tsx` and `AnimatedLeaderboard.tsx` for 20-player bursts**

- In `NumberTicker.tsx`: add a module-level `FORMATTER_CACHE = new Map<string, Intl.NumberFormat>()` keyed by `${locale}:${decimalPlaces}`. Skip `setTimeout` when `delay === 0` (`motionValue.set(targetNumeric)` directly).
- In `AnimatedLeaderboard.tsx`: wrap in `memo(...)`, memoize `sorted` + `maxClimb` + `maxStreak` with `useMemo`, and disable expensive Framer Motion `layout` measurement on off-screen rows (`idx >= 10` inside the `max-h-[520px]` scroll container, where only ~8–9 rows are visible at once anyway — zero visible difference, half the FLIP layout calculations!).

- [ ] **Step 4: Build & run full test suite**

Run: `npm.cmd run build; if ($LASTEXITCODE -eq 0) { npm.cmd test }`
Expected: Build exit 0 and all Vitest tests PASS.

- [ ] **Step 5: Commit**

```bash
git add client/src/components/tv/TvTimer.tsx client/src/components/tv/TvQuestion.tsx client/src/components/tv/TvReveal.tsx client/src/components/tv/TvLobby.tsx client/src/components/tv/AnimatedLeaderboard.tsx client/src/components/magic/NumberTicker.tsx
git commit -m "perf(tv): ref-driven TvTimer/BlurReveal, O(1) answer lookups, and 20-player leaderboard tuning"
```

---

### Task 6: Post-Optimization Verification & Before/After Raspberry Pi Stress Benchmark

**Files:**
- Run: `C:\Users\Kai20\.gemini\antigravity\brain\cdfa8844-cfd9-4dd2-9685-e1eea127b72a\scratch\stress-driver.mjs`
- Run: `C:\Users\Kai20\.gemini\antigravity\brain\cdfa8844-cfd9-4dd2-9685-e1eea127b72a\scratch\cdp-bench.mjs`
- Restore: `server/data/active-quiz.json`, `server/data/ui-theme.json`

**Interfaces:**
- Consumes: Freshly built `server/dist` and `client/dist` from Tasks 1–5.
- Produces: Complete before-vs-after comparison table (1× native Edge, 4× Raspberry Pi CPU throttle across all 5 themes + 20-player Lobby + `Sfeer-effecten` OFF + 60 rapid question transitions with 20 simultaneous bots + Host tab).

- [ ] **Step 1: Build clean production artifacts & run all unit/integration tests**

Run: `npm.cmd run build; if ($LASTEXITCODE -eq 0) { npm.cmd test }`
Expected: Exit code 0, all tests passing.

- [ ] **Step 2: Run full Edge CDP benchmark (1× Native + 4× RPi throttle + 60 transitions × 20 bots)**

Start `stress-driver.mjs` and run `cdp-bench.mjs` (full mode, without `ONLY_STRESS`).
Expected pass criteria (4× RPi throttle):
- `lobby_pub_arcade`: **>= 55 FPS**, DOM nodes **<= 420**
- `pub_arcade`, `pub_tavern`, `christmas`, `apple_studio`, `pub_chalkboard`: **>= 58 FPS**, `maxMs <= 60ms`
- `sfeer_off`: `0` canvases, `0` canvas pixels
- `stress60`: `60` transitions completed, `20` bots, max Long Task **<= 150ms**, JS heap stable, `0` leaked DOM nodes/canvases.

- [ ] **Step 3: Stop stress server & restore `server/data/active-quiz.json` and `server/data/ui-theme.json`**

Ensure `git status` shows only intended optimization + test commits and zero untracked temp files in the workspace.
