// Signature chalkboard pub ambient loop: gentle drifting warm chalk-dust motes & subtle
// overhead pub lantern halos designed to keep chalkboard typography ultra-readable.
import { fit, clamp, rand, mix, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Chalk motes",
  desc: "Subtle chalkboard pub ambience: soft warm overhead lantern pools and lazy floating chalk-dust motes that glint gently near the margins without cluttering the board.",
  tags: ["weather", "chalk", "dust", "motes", "pub", "ambient", "lantern", "loop"],
  size: [320, 180],
  origin: [160, 172],
  duration: 6,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#24201a", "#524634", "#8a7652", "#c8ae78", "#ebd8a8", "#f7f1de", "#ffffff"],
    density: 1,
    seed: 19,
  },
};

const D = meta.duration;

// Two soft overhead pub-pendant pools near upper left & right corners
const LANTERNS = [
  { x: -108, y: -146, r: 58, ph: 0 },
  { x: 108, y: -146, r: 58, ph: 2.2 },
];

function beamBoost(x, y) {
  let e = 0.26;
  for (const L of LANTERNS) {
    const dx = (x - L.x) * 0.72;
    const dy = (y - (L.y + 30)) * 0.42;
    const d = Math.hypot(dx, dy) / (L.r * 1.45);
    if (d < 1.15) e += (1.15 - d) * 0.75;
  }
  return clamp(e, 0.22, 1.0);
}

const moteSpecCache = new Map();
function getMoteSpecs(S, count) {
  const key = `${S}:${count}`;
  let specs = moteSpecCache.get(key);
  if (specs) return specs;
  specs = new Array(count);
  for (let i = 0; i < count; i++) {
    const R = (k) => rand(S, i + 50, k);
    const perimeter = R(1) < 0.74;
    let bx, by;
    if (perimeter) {
      const side = R(2) < 0.5 ? -1 : 1;
      bx = side * (72 + R(3) * 78);
      by = -160 + R(4) * 150;
    } else {
      bx = (R(3) * 2 - 1) * 138;
      by = -160 + R(4) * 58;
    }
    specs[i] = {
      bx,
      by,
      n1: 1 + Math.floor(R(5) * 2),
      n2: 1 + Math.floor(R(6) * 2),
      ampX: 5 + R(7) * 9,
      ampY: 4 + R(8) * 7,
      ph1: R(9) * TAU,
      ph2: R(10) * TAU,
      bMul: 1 + (i % 2),
      bPh: R(11) * TAU,
      isChalkFlake: R(12) < 0.32,
    };
  }
  if (moteSpecCache.size >= 16) moteSpecCache.delete(moteSpecCache.keys().next().value);
  moteSpecCache.set(key, specs);
  return specs;
}

export function draw(p, t, o) {
  const C = fit(o.palette, 7);
  const S = o.seed;
  const dens = clamp(o.density ?? 1, 0.25, 1.5);
  const ph = (t / D) * TAU;

  // Soft warm overhead pendant light pools (strictly inside frame bounds, zero spill)
  for (let i = 0; i < LANTERNS.length; i++) {
    const L = LANTERNS[i];
    const br = 0.86 + 0.1 * Math.sin(ph + L.ph) + 0.04 * Math.sin(ph * 2 + i);
    p.glow(L.x, L.y + 18, 42, C[3], 0.19 * br);
    p.glow(L.x, L.y + 8, 22, C[4], 0.2 * br);
    p.glow(L.x, L.y + 4, 10, C[5], 0.18 * br);
    // Warm pinpoint lamp filament bead
    p.dot(L.x, L.y + 2, C[5], 0.55 * br);
    p.dot(L.x, L.y + 3, WHITE, 0.35 * br);
  }

  // Lazy drifting chalk-dust motes on seamless periodic Lissajous orbits
  const specs = getMoteSpecs(S, Math.round(48 * dens));
  const midFlake = mix(C[4], C[5], 0.5);
  for (let i = 0; i < specs.length; i++) {
    const m = specs[i];
    const x = m.bx + Math.sin(ph * m.n1 + m.ph1) * m.ampX;
    const y = m.by + Math.cos(ph * m.n2 + m.ph2) * m.ampY;
    if (x < -154 || x > 154 || y < -166 || y > 2) continue;

    const lit = beamBoost(x, y);
    const breath = 0.42 + 0.58 * Math.sin(ph * m.bMul + m.bPh);
    const vis = lit * (0.3 + 0.65 * breath);
    if (vis < 0.16) continue;

    const col = vis > 0.78 ? WHITE : vis > 0.54 ? C[5] : vis > 0.36 ? C[4] : C[3];

    if (m.isChalkFlake && vis > 0.52) {
      p.px(x, y, col);
      p.dot(x + 1, y, midFlake, vis * 0.62);
      if (vis > 0.82) {
        p.dot(x - 1, y, C[4], 0.5);
        p.dot(x + 1, y, C[4], 0.5);
        p.dot(x, y - 1, C[4], 0.5);
        p.dot(x, y + 1, C[4], 0.5);
      }
      p.glow(x + 0.5, y + 0.5, 5, C[4], 0.28 * vis);
    } else {
      p.dot(x, y, col, clamp(vis * 1.15));
      if (vis > 0.44) p.glow(x + 0.5, y + 0.5, 3.5, C[3], 0.2 * vis);
    }
  }
}
