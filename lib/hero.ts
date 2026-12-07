// The dithered hero field, rendered on the CPU into a small canvas.
// Everything that depends only on a pixel's position (polar coords, the
// sin/cos of its angle, its Bayer threshold) is computed once per size, so a
// frame is just a few multiply-adds per pixel; the time terms are folded in
// with the angle-addition identities.

export type TrailPoint = { x: number; y: number; life: number };

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const PAL = [[11, 13, 20], [22, 34, 92], [42, 72, 190], [232, 116, 44]];
// Gaussians are skipped once their exponent passes this (exp(-24) ≈ 4e-11).
const CUT = 24;
// A trail blob only reaches this far (normalised height units) before it is negligible.
const TRAIL_R = 0.2;

const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
const PACKED = Uint32Array.from(PAL, ([r, g, b]) =>
  littleEndian ? ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0,
);

export function createHero(w: number, h: number) {
  const n = w * h, asp = w / h;
  const R = new Float32Array(n), TH = new Float32Array(n);
  const S2 = new Float32Array(n), C2 = new Float32Array(n);
  const S3 = new Float32Array(n), C3 = new Float32Array(n);
  const S5 = new Float32Array(n), C5 = new Float32Array(n);
  const S1 = new Float32Array(n), C1 = new Float32Array(n);
  const field = new Float32Array(n);

  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) {
    const X = (x / w - 0.5) * asp, Y = y / h - 0.5, a = Math.atan2(Y, X);
    R[k] = Math.sqrt(X * X + Y * Y);
    TH[k] = BAYER[(y & 3) * 4 + (x & 3)];
    S1[k] = Math.sin(a); C1[k] = Math.cos(a);
    S2[k] = Math.sin(2 * a); C2[k] = Math.cos(2 * a);
    S3[k] = Math.sin(3 * a); C3[k] = Math.cos(3 * a);
    S5[k] = Math.sin(5 * a); C5[k] = Math.cos(5 * a);
  }

  /** Render one frame into `out` (RGBA bytes, length w*h*4). t in seconds, pp = scroll progress 0..1. */
  function render(out: Uint8ClampedArray, t: number, pp: number, trail: readonly TrailPoint[]) {
    const px = new Uint32Array(out.buffer, out.byteOffset, n);
    const base = 0.1 + 0.3 * pp, width = 0.05 + 0.04 * pp, iw2 = 1 / (width * width);
    // sin(3a + .7t), sin(5a - 1.1t), sin(2a + 9pp), sin(t + a)
    const c3 = Math.cos(t * 0.7) * 0.045, s3 = Math.sin(t * 0.7) * 0.045;
    const c5 = Math.cos(t * 1.1) * 0.03, s5 = Math.sin(t * 1.1) * 0.03;
    const c2 = Math.cos(pp * 9) * 0.02, s2 = Math.sin(pp * 9) * 0.02;
    const ct = Math.cos(t) * 0.4, st = Math.sin(t) * 0.4;

    for (let k = 0; k < n; k++) {
      const r = R[k];
      const rr = base + S3[k] * c3 + C3[k] * s3 + S5[k] * c5 - C5[k] * s5 + S2[k] * c2 + C2[k] * s2;
      const dr = r - rr, z1 = dr * dr * iw2;
      let v = z1 < CUT ? 0.95 * Math.exp(-z1) : 0;
      const q = r / (rr * 0.8 + 0.01), z2 = q * q;
      if (z2 < CUT) v += 0.32 * Math.exp(-z2) * (0.6 + S1[k] * ct + C1[k] * st);
      field[k] = v;
    }

    // Pointer trail: each blob only touches its own small box.
    for (let i = 0; i < trail.length; i++) {
      const p = trail[i], amp = p.life * 0.8;
      const x0 = Math.max(0, Math.floor((p.x - TRAIL_R / asp) * w)), x1 = Math.min(w - 1, Math.ceil((p.x + TRAIL_R / asp) * w));
      const y0 = Math.max(0, Math.floor((p.y - TRAIL_R) * h)), y1 = Math.min(h - 1, Math.ceil((p.y + TRAIL_R) * h));
      for (let y = y0; y <= y1; y++) {
        const dy = y / h - p.y, dy2 = dy * dy;
        for (let x = x0, k = y * w + x0; x <= x1; x++, k++) {
          const dx = (x / w - p.x) * asp;
          field[k] += amp * Math.exp(-(dx * dx + dy2) / 0.004);
        }
      }
    }

    for (let k = 0; k < n; k++) {
      let s = field[k] * 0.78;
      s = s < 0 ? 0 : s > 0.999 ? 0.999 : s;
      let lv = (s * 3 + TH[k]) | 0;
      if (lv > 3) lv = 3;
      px[k] = PACKED[lv];
    }
  }

  return { w, h, render };
}
