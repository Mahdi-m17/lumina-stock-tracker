import type { RGB } from "@/lib/css-color";
import { mulberry32 } from "@/lib/glass-shatter";

export type ScenePalette = {
  brand: RGB;
  deep: RGB;
  gold: RGB;
  dusk: RGB;
  foam: RGB;
  paper: RGB;
};

export const SCENE_COUNT = 6;
/** Photo area of a card, in CSS px. */
export const PHOTO_W = 116;
export const PHOTO_H = 88;

const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const c = (v: RGB, a = 1) => `rgba(${Math.round(v[0])},${Math.round(v[1])},${Math.round(v[2])},${a})`;

function sky(ctx: CanvasRenderingContext2D, top: RGB, bottom: RGB) {
  const g = ctx.createLinearGradient(0, 0, 0, PHOTO_H);
  g.addColorStop(0, c(top));
  g.addColorStop(1, c(bottom));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, PHOTO_W, PHOTO_H);
}

/** Small illustrated "photos" in the site's own palette – used when no real photos are listed. */
export function drawScene(ctx: CanvasRenderingContext2D, kind: number, p: ScenePalette) {
  const rng = mulberry32(1000 + kind * 77);
  const W = PHOTO_W;
  const H = PHOTO_H;

  switch (kind % SCENE_COUNT) {
    case 0: {
      // sunrise over hills
      sky(ctx, mix(p.dusk, p.foam, 0.6), mix(p.gold, p.foam, 0.5));
      const glow = ctx.createRadialGradient(72, 50, 2, 72, 50, 36);
      glow.addColorStop(0, c(p.foam, 0.85));
      glow.addColorStop(1, c(p.foam, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = c(p.gold);
      ctx.beginPath();
      ctx.arc(72, 50, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c(mix(p.brand, p.foam, 0.25));
      ctx.beginPath();
      ctx.moveTo(0, 66);
      ctx.bezierCurveTo(30, 44, 60, 70, W, 54);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.fill();
      ctx.fillStyle = c(p.deep);
      ctx.beginPath();
      ctx.moveTo(0, 78);
      ctx.bezierCurveTo(36, 60, 70, 86, W, 68);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.fill();
      break;
    }
    case 1: {
      // candlestick chart
      sky(ctx, mix(p.paper, p.foam, 0.6), mix(p.paper, p.brand, 0.12));
      ctx.strokeStyle = c(p.deep, 0.12);
      ctx.lineWidth = 1;
      for (let y = 16; y < H; y += 18) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      let v = 56;
      const pts: Array<[number, number]> = [];
      for (let i = 0; i < 9; i++) {
        const x = 8 + i * 12.5;
        const o = v;
        v = Math.max(18, Math.min(70, v + (rng() - 0.55) * 16));
        const up = v < o;
        const col = up ? p.brand : p.dusk;
        ctx.strokeStyle = c(col);
        ctx.fillStyle = c(col);
        ctx.beginPath();
        ctx.moveTo(x, Math.min(o, v) - 6);
        ctx.lineTo(x, Math.max(o, v) + 6);
        ctx.stroke();
        ctx.fillRect(x - 3.5, Math.min(o, v), 7, Math.max(3, Math.abs(o - v)));
        pts.push([x, (o + v) / 2]);
      }
      ctx.strokeStyle = c(p.gold);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y - 4) : ctx.moveTo(x, y - 4)));
      ctx.stroke();
      break;
    }
    case 2: {
      // layered waves
      sky(ctx, mix(p.foam, p.brand, 0.18), mix(p.gold, p.foam, 0.6));
      ctx.fillStyle = c(p.gold, 0.9);
      ctx.beginPath();
      ctx.arc(30, 28, 9, 0, Math.PI * 2);
      ctx.fill();
      for (let l = 0; l < 4; l++) {
        const y0 = 40 + l * 12;
        ctx.fillStyle = c(mix(p.brand, p.deep, l / 3), 0.55 + l * 0.14);
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 4) ctx.lineTo(x, y0 + Math.sin(x * 0.09 + l * 1.7) * 4);
        ctx.lineTo(W, H);
        ctx.fill();
      }
      break;
    }
    case 3: {
      // skyline at dusk
      sky(ctx, p.dusk, mix(p.gold, p.foam, 0.4));
      ctx.fillStyle = c(p.deep);
      let x = -2;
      while (x < W) {
        const bw = 10 + rng() * 12;
        const bh = 22 + rng() * 40;
        ctx.fillRect(x, H - bh, bw, bh);
        ctx.fillStyle = c(p.gold, 0.85);
        for (let wy = H - bh + 5; wy < H - 4; wy += 7) {
          for (let wx = x + 3; wx < x + bw - 3; wx += 5) if (rng() > 0.45) ctx.fillRect(wx, wy, 2, 3);
        }
        ctx.fillStyle = c(p.deep);
        x += bw + 1;
      }
      break;
    }
    case 4: {
      // mountains and moon
      sky(ctx, p.deep, mix(p.dusk, p.brand, 0.4));
      ctx.fillStyle = c(p.foam);
      ctx.beginPath();
      ctx.arc(84, 24, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c(mix(p.brand, p.deep, 0.5));
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, 58);
      ctx.lineTo(30, 30);
      ctx.lineTo(54, 56);
      ctx.lineTo(78, 36);
      ctx.lineTo(W, 62);
      ctx.lineTo(W, H);
      ctx.fill();
      ctx.fillStyle = c(p.deep);
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, 74);
      ctx.lineTo(40, 54);
      ctx.lineTo(70, 76);
      ctx.lineTo(W, 60);
      ctx.lineTo(W, H);
      ctx.fill();
      break;
    }
    default: {
      // concentric sun rings (Lumina mark)
      sky(ctx, p.brand, p.deep);
      for (let r = 40; r > 4; r -= 7) {
        ctx.strokeStyle = c(r % 14 === 0 ? p.gold : p.foam, 0.28 + (40 - r) * 0.012);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = c(p.gold);
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
