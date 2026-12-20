// Signature 16-bit Arcade / PubQuiz jackpot & combo burst: white-hot pixel flash, staggered shock rings,
// 8-ray retro flare, spinning beveled gold coins bouncing with glints, and cascading arcade cross-stars.
import { Particles, Lights, P, Rng, fit, clamp, ease, sparkle, band, TAU, WHITE, mix } from "../../core/index.js";

export const meta = {
  name: "Arcade jackpot",
  desc: "A 16-bit quiz jackpot burst: a white-hot star flash, staggered neon-gold shock rings, spinning bevelled tokens arcing out and bouncing with glints, and twinkling pixel stars.",
  tags: ["ui", "arcade", "jackpot", "combo", "coins", "burst", "celebration", "one-shot"],
  size: [240, 168],
  origin: [120, 146],
  duration: 1.75,
  loop: false,
  fps: 30,
  bg: "ground",
  options: {
    palette: ["#10183a", "#1a3b8c", "#2672d9", "#28b8f0", "#68f0ff", "#d0ffff", "#ffffff"],
    accent: ["#2c1506", "#6b3808", "#b46810", "#e8a41e", "#ffd64a", "#fff3a6", "#ffffff"],
    count: 10,
    seed: 7,
  },
};

const CY = -42;
const GRAV = 335;

function drawCoin(p, x, y, spin, G, alpha) {
  if (alpha <= 0.05) return;
  const w = Math.max(0.95, Math.abs(Math.cos(spin)) * 3.6);
  const edge = Math.abs(Math.sin(spin));
  const rx = Math.round(x);
  const ry = Math.round(y);
  for (let dy = -3; dy <= 3; dy++) {
    const rowHalf = Math.sqrt(Math.max(0, 1 - (dy / 3.4) * (dy / 3.4))) * w;
    const hw = Math.round(rowHalf);
    for (let dx = -hw - 1; dx <= hw + 1; dx++) {
      const outer = Math.abs(dx) > hw || Math.abs(dy) === 3;
      if (outer && Math.abs(dx) > hw + 0.5) continue;
      let c;
      if (outer) c = G[1];
      else if (edge > 0.65 && dx >= hw - 1) c = G[5];
      else if (dx <= -hw + 1 && dy <= 0) c = G[5];
      else if (dx === 0 && Math.abs(dy) <= 1 && w > 2.2) c = G[6];
      else if (dy > 1 || dx > 1) c = G[2];
      else c = G[4];
      if (alpha >= 0.92) p.px(rx + dx, ry + dy, c);
      else p.dot(rx + dx, ry + dy, c, alpha);
    }
  }
  if (edge < 0.25 && alpha > 0.5) {
    p.px(rx - 1, ry - 1, WHITE);
    p.glow(rx, ry, 6, G[4], 0.36 * alpha);
  } else {
    p.glow(rx, ry, 4, G[3], 0.18 * alpha);
  }
}

export function create(o) {
  const C = fit(o.palette, 7);
  const G = fit(o.accent, 7);
  const R = new Rng(o.seed);
  const ps = new Particles({ rng: R, ground: () => 0, sparks: [WHITE, G[5], C[4], C[2]] });
  const lights = new Lights();

  lights.add(0, CY, 58, C[3], 0.72, 0.42);
  lights.add(0, CY, 34, G[4], 0.68, 0.24);
  lights.add(0, CY, 18, WHITE, 0.78, 0.08);
  lights.add(0, 0, 44, C[3], 0.38, 0.36);

  // Fountain of spinning pixel tokens arcing upward and bouncing cleanly on y = 0
  const nCoins = clamp(Math.round(o.count ?? 10), 4, 16);
  const coins = Array.from({ length: nCoins }, (_, i) => {
    const spread = ((i / Math.max(1, nCoins - 1)) - 0.5) * 1.32 + R.range(-0.12, 0.12);
    const speed = R.range(110, 168);
    return {
      x: R.range(-4, 4),
      y: CY + R.range(-3, 3),
      vx: Math.sin(spread) * speed,
      vy: -Math.cos(spread) * speed - R.range(16, 42),
      spin: R.range(0, TAU),
      vspin: (i % 2 ? 1 : -1) * R.range(12, 20),
      bounces: 0,
      life: R.range(1.15, 1.52),
      age: 0,
      tr: [],
    };
  });

  // Curving pixel cross-stars thrown wide
  const stars = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * TAU + R.range(-0.15, 0.15);
    const sp = R.range(120, 215) * (i % 2 === 0 ? 1.08 : 0.82);
    return {
      x: 0,
      y: CY,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 14,
      age: 0,
      life: R.range(0.62, 1.08),
      arm: i % 3 === 0 ? 3 : 2,
      col: i % 2 === 0 ? G[5] : C[4],
      tip: i % 2 === 0 ? G[3] : C[3],
      ph: R.range(0, TAU),
    };
  });

  const bounceGlints = [];

  for (let i = 0; i < 36; i++) {
    const a = R.range(0, TAU);
    const sp = R.range(65, 200);
    ps.spawn(P.SPARK, 0, CY, Math.cos(a) * sp, Math.sin(a) * sp - 28, R.range(0.22, 0.56));
  }

  let t = 0;
  return {
    update(dt) {
      t += dt;
      for (const c of coins) {
        if (c.age >= c.life) continue;
        c.age += dt;
        if (c.bounces === 0) {
          c.tr.unshift([c.x, c.y]);
          if (c.tr.length > 4) c.tr.pop();
        } else if (c.tr.length) {
          c.tr.pop();
        }
        c.vy += GRAV * dt;
        c.vx *= 1 - 0.55 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.spin += c.vspin * dt;
        if (c.y >= -3 && c.vy > 0) {
          c.y = -3;
          c.vy = -c.vy * (c.bounces === 0 ? 0.5 : 0.32);
          c.vx *= 0.7;
          c.vspin *= 0.72;
          if (c.bounces < 2) {
            bounceGlints.push({ x: c.x, y: -2, t0: t, life: 0.22 });
            ps.spawn(P.SPARK, c.x, -2, R.range(-38, 38), R.range(-52, -18), R.range(0.14, 0.28));
          }
          c.bounces++;
        }
      }
      for (const s of stars) {
        if (s.age >= s.life) continue;
        s.age += dt;
        s.vx -= s.vx * 3.9 * dt;
        s.vy -= s.vy * 3.9 * dt;
        s.vy += 22 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.y > -2) {
          s.y = -2;
          s.vy = -Math.abs(s.vy) * 0.4;
        }
      }
      for (let i = bounceGlints.length - 1; i >= 0; i--) {
        if (t > bounceGlints[i].t0 + bounceGlints[i].life) bounceGlints.splice(i, 1);
      }
      ps.update(dt);
      lights.update(dt);
    },
    draw(p) {
      // 1-2 frame white-hot hero flash + crisp starburst diamond
      if (t < 0.08) {
        const k = 1 - t / 0.08;
        p.circle(0, CY, 2.5 + 8.5 * k, WHITE);
        p.glow(0, CY, 24 * k + 6, WHITE, 0.68 * k);
      }
      if (t >= 0.03 && t < 0.17) {
        const u = (t - 0.03) / 0.14;
        const r = 4 + 13 * ease.outCubic(u);
        const a = 1 - u;
        for (let k = 0; k < 4; k++) {
          const ang = (k * TAU) / 4;
          p.line(
            Math.cos(ang) * r,
            CY + Math.sin(ang) * r,
            Math.cos(ang + Math.PI / 2) * r,
            CY + Math.sin(ang + Math.PI / 2) * r,
            u < 0.35 ? WHITE : G[5],
            a
          );
        }
      }

      // 8-ray rotating retro starburst flare
      if (t < 0.28) {
        const u = t / 0.28;
        const L = 42 * ease.outCubic(Math.min(1, t / 0.04 + 0.35)) * Math.pow(1 - u, 1.15);
        const rot = u * 0.45;
        for (let i = 0; i < 8; i++) {
          const diag = i % 2 === 1;
          const ang = rot + (i * TAU) / 8;
          const len = diag ? L * 0.56 : L;
          const x1 = Math.cos(ang) * len;
          const y1 = CY + Math.sin(ang) * len;
          p.line(
            0,
            CY,
            x1,
            y1,
            (q) => (q < 0.25 ? WHITE : diag ? (q < 0.65 ? G[5] : G[3]) : q < 0.6 ? C[5] : C[3]),
            (q) => (q < 0.55 ? 1 : (1 - q) * 2.1) * (1 - u * 0.65)
          );
        }
      }

      // Staggered neon-cyan outer ring + warm gold inner ring
      const u1 = t / 0.38;
      if (u1 < 1) {
        const r = 4 + 42 * ease.outExpo(u1);
        p.ring(0, CY, r, u1 < 0.2 ? 2 : 1, u1 < 0.22 ? WHITE : u1 < 0.6 ? C[5] : C[3], 1.25 - u1 * 1.25);
        p.glowRing(0, CY, r, 5, C[3], 0.44 * (1 - u1));
      }
      const u2 = (t - 0.05) / 0.46;
      if (u2 > 0 && u2 < 1) {
        const r = 3 + 30 * ease.outCubic(u2);
        p.ring(0, CY, r, Math.max(1, 2.2 * (1 - u2)), u2 < 0.3 ? G[5] : G[4], 1.1 - u2 * 1.1);
        p.glowRing(0, CY, r, 4, G[4], 0.34 * (1 - u2));
      }

      // Crisp 1px floor shock band (zero checkerboard!)
      const uf = (t - 0.05) / 0.44;
      if (uf > 0 && uf < 1) {
        const rx = 10 + 46 * ease.outCubic(uf);
        band(p, 0, 0, rx, 0.16, 1.3, 1 - uf, C, () => true, uf < 0.22);
      }

      // Spinning tokens + tiny golden ascent shimmer trail
      for (const c of coins) {
        if (c.age >= c.life) continue;
        const left = 1 - c.age / c.life;
        for (let i = 1; i < c.tr.length; i++) {
          const [tx, ty] = c.tr[i];
          p.dot(tx, ty, i === 1 ? G[5] : G[3], (1 - i / 4) * 0.65 * clamp(left * 2));
        }
        if (left < 0.22 && Math.sin(t * 50 + c.vx) < -0.1) continue;
        const a = clamp(left / 0.28);
        drawCoin(p, c.x, c.y, c.spin, G, a);
      }

      // Floor bounce glints
      for (const g of bounceGlints) {
        const u = (t - g.t0) / g.life;
        if (u < 0 || u > 1) continue;
        sparkle(p, g.x, g.y, 4.4 * Math.sin(u * Math.PI), WHITE, G[4], 0.58 * (1 - u));
      }

      // Twinkling cross-stars
      for (const s of stars) {
        if (s.age >= s.life) continue;
        const k = 1 - s.age / s.life;
        if (k < 0.28 && Math.sin(s.age * 42 + s.ph) < 0) continue;
        const tw = 0.65 + 0.35 * Math.sin(s.age * 24 + s.ph);
        const arm = s.arm * tw * clamp(k * 2.4);
        sparkle(p, s.x, s.y, arm, k > 0.65 ? WHITE : s.col, mix(s.col, s.tip, 0.5), 0.46 * k);
      }

      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}
