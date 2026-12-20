// Signature pub tavern ambient loop: rising warm hearth embers, subtle golden tavern sparkles,
// and soft breathing amber corner glow that leaves the center clear for quiz UI.
import { fit, clamp, mix, cycle, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Tavern hearth",
  desc: "Warm pub hearth ambience: rising curling embers, golden tavern sparkles that bloom and wink out, and soft breathing amber corner glow keeping the center clear.",
  tags: ["fire", "tavern", "pub", "embers", "ambient", "sparkle", "loop"],
  size: [320, 180],
  origin: [160, 172],
  duration: 3,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#2a0e08", "#641e0e", "#a83814", "#df661a", "#ff9d2e", "#ffd466", "#fff4b8", "#ffffff"],
    density: 1,
    seed: 11,
  },
};

const D = meta.duration;

function drawCross(p, x, y, arm, core, tip, glowC, glowK) {
  const a = Math.round(arm);
  p.px(x, y, core);
  if (a >= 1) {
    for (let d = 1; d <= a; d++) {
      const c = d === 1 && a >= 2 ? core : tip;
      p.px(x + d, y, c);
      p.px(x - d, y, c);
      p.px(x, y + d, c);
      p.px(x, y - d, c);
    }
  }
  if (glowK > 0.02) p.glow(x + 0.5, y + 0.5, 4 + a * 2, glowC, glowK);
}

export function draw(p, t, o) {
  const C = fit(o.palette, 8);
  const S = o.seed;
  const dens = clamp(o.density ?? 1, 0.25, 1.5);
  const ph = (t / D) * TAU;

  // Soft breathing hearth glow kept strictly inside canvas bounds (left/right warm bar corners)
  const breathA = 0.78 + 0.14 * Math.sin(ph) + 0.08 * Math.sin(ph * 2 + 1.1);
  const breathB = 0.78 + 0.14 * Math.sin(ph + 2.1) + 0.08 * Math.sin(ph * 3 + 0.4);
  p.glow(-112, -24, 30, C[3], 0.24 * breathA);
  p.glow(-112, -16, 18, C[4], 0.22 * breathA);
  p.glow(112, -24, 30, C[3], 0.24 * breathB);
  p.glow(112, -16, 18, C[4], 0.22 * breathB);
  p.glow(0, -18, 24, C[2], 0.14 * (0.5 * breathA + 0.5 * breathB));

  // Rising hearth embers on seamless cycle(), evenly balanced on left/right pub margins
  const emberCount = Math.round(40 * dens);
  cycle(t, D, emberCount, S + 100, (r) => r.range(1.6, 2.8), (age, L, r, i) => {
    const u = age / L;
    const edgeBias = r.next() < 0.8;
    const side = i % 2 === 0 ? -1 : 1;
    const baseX = edgeBias ? side * r.range(64, 148) : r.range(-138, 138);
    const startY = -r.range(4, 18);
    const riseH = r.range(72, 148);
    const swayAmp = r.range(4, 11);
    const swayFreq = r.chance(0.5) ? 1 : 2;
    const swayPh = r.range(0, TAU);
    const hot = r.chance(0.38);

    const rise = riseH * (u * 0.75 + u * u * 0.25);
    const x = baseX + Math.sin(u * TAU * swayFreq + swayPh) * swayAmp;
    const y = startY - rise;
    if (x < -154 || x > 154 || y < -164 || y > 2) return;

    const fadeIn = clamp(u / 0.12);
    const fadeOut = clamp((1 - u) / 0.28);
    const vis = fadeIn * fadeOut;
    if (vis <= 0.05) return;
    if (u > 0.72 && Math.sin(age * 38 + i * 7.3) < -0.15) return;

    const c = u < 0.2 ? (hot ? C[7] : C[6]) : u < 0.5 ? C[5] : u < 0.78 ? C[4] : C[2];
    const tailC = u < 0.45 ? C[3] : C[1];

    // Tiny vertical streak tail behind rising ember
    p.dot(x, y + 1.5, tailC, vis * 0.8);
    if (hot && u < 0.52) {
      p.px(x, y, c);
      p.dot(x, y + 1, C[4], vis * 0.85);
      p.dot(x + (side > 0 ? -1 : 1), y, C[5], vis * 0.45);
    } else {
      p.dot(x, y, c, clamp(vis * 1.4));
    }
    p.glow(x + 0.5, y + 0.5, hot ? 6 : 4, u < 0.48 ? C[4] : C[3], (hot ? 0.45 : 0.28) * vis);
  });

  // Subtle golden tavern sparkles blooming & twinkling near the margins and upper rafters
  const sparkCount = Math.round(16 * dens);
  cycle(t, D, sparkCount, S + 307, (r) => r.range(1.1, 2.0), (age, L, r, i) => {
    const u = age / L;
    const side = i % 2 === 0 ? -1 : 1;
    const inCorner = r.chance(0.76);
    const x0 = inCorner ? side * r.range(76, 146) : r.range(-126, 126);
    const y0 = inCorner ? -r.range(24, 144) : -r.range(122, 158);
    const wph = r.range(0, TAU);

    const env = Math.sin(u * Math.PI);
    const tw = 0.6 + 0.4 * Math.sin(u * TAU * 3 + wph);
    const strength = env * tw;
    if (strength < 0.16) return;

    const x = x0 + Math.sin(ph + i * 1.7) * 2.2;
    const y = y0 - u * 12;
    if (x < -154 || x > 154 || y < -166 || y > 2) return;

    const arm = strength > 0.74 ? 2 : strength > 0.36 ? 1 : 0;
    const core = strength > 0.78 ? WHITE : C[6];
    const tip = mix(C[4], C[5], strength);
    drawCross(p, x, y, arm, core, tip, C[5], 0.4 * strength);
  });
}
