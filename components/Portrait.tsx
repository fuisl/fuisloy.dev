"use client";

// A photo, ordered-dithered (Bayer 4×4) into the Space palette, that behaves like
// a living thing rather than a framed picture:
//  - edge: no rectangle. The photo dissolves into the ground through a soft
//    elliptical boundary that wobbles, with a faint dithered rim like the hero ring;
//  - resolve: on first view the shape grows out from the face while the cells
//    step from coarse to fine;
//  - idle: the boundary boils at 12 fps, the dither twinkles only inside the
//    edge band (the face stays still), and loose pixels shed off the rim and drift;
//  - pointer: a soft light lifts nearby cells a level and pulls the dissolved
//    edge back in where it passes; a click or tap sends a ripple through it.
// The canvas bleeds past the layout box so the edge and dust have room; it takes
// no pointer events itself, so the overhang never blocks the links.

import { useEffect, useRef } from "react";
import { BAYER4, DITHER_SPACE, packPalette } from "@/lib/palette";

// Level 0 is the ground itself: leave it transparent so the overhang never covers text.
const PACKED = packPalette(DITHER_SPACE);
PACKED[0] = 0;
const RESOLVE = [24, 16, 12, 8, 6, 4]; // px per cell, coarse to fine; the last is the resting size
const STEP_MS = 110;
const REVEAL_MS = 1300;
const IDLE_MS = 1000 / 12; // boil, twinkle and dust run on twelves
const BLEED = 0.14; // canvas overhang on each side, as a fraction of the box
const CONTRAST = 1.3, GAIN = 1.04;
const FOCUS_Y = 0.3; // crop anchor when the box is wider than the photo
// Boundary: an ellipse in photo coords (0..1), centred on the face.
const CX = 0.5, CY = 0.46, RX = 0.54, RY = 0.6;
const SOFT = 0.3; // width of the fade into the ground
const RIM = 0.22; // brightness of the dithered rim
const LIGHT = 0.55, LIGHT_SIZE = 0.012;
const MAX_DUST = 60;

type Dust = { x: number; y: number; vx: number; vy: number; life: number; decay: number; hot: boolean };
type Ripple = { x: number; y: number; t0: number };
type Grid = {
  key: string; cell: number; gw: number; gh: number; bx: number; by: number; pw: number; ph: number;
  L: Float32Array; D: Float32Array; S3: Float32Array; C3: Float32Array; S5: Float32Array; C5: Float32Array; S9: Float32Array; C9: Float32Array;
  lv: Uint8Array; img: ImageData;
};

export default function Portrait({ src, alt }: { src: string; alt: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const box = boxRef.current, cv = cvRef.current;
    const ctx = cv?.getContext("2d");
    if (!box || !cv || !ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const off = document.createElement("canvas");
    const octx = off.getContext("2d", { willReadFrequently: true })!;
    const grids = new Map<string, Grid>();
    const light = { x: 0.5, y: 0.5, life: 0, on: false };
    const dust: Dust[] = [];
    const ripples: Ripple[] = [];
    let img: HTMLImageElement | null = null;
    let raf = 0, visible = false, started = reduce, t0 = 0, lastDraw = 0, lastIdle = 0, idleFrame = 0, lastT = 0, spawnAcc = 0;

    // Everything that depends only on size: photo luminance (clamped past its edges),
    // distance inside the ellipse, and the sin/cos of each cell's angle for the wobble.
    const grid = (cell: number): Grid | null => {
      const W = box.clientWidth, H = box.clientHeight;
      if (!W || !H || !img) return null;
      const pw = Math.ceil(W / cell), ph = Math.ceil(H / cell), bx = Math.ceil((W * BLEED) / cell), by = Math.ceil((H * BLEED) / cell);
      const key = `${cell}:${pw}x${ph}`;
      const hit = grids.get(key);
      if (hit) return hit;
      const gw = pw + 2 * bx, gh = ph + 2 * by, n = gw * gh;
      const s = Math.max(pw / img.naturalWidth, ph / img.naturalHeight), dw = img.naturalWidth * s, dh = img.naturalHeight * s;
      off.width = pw; off.height = ph;
      octx.imageSmoothingQuality = "high";
      octx.drawImage(img, (pw - dw) / 2, (ph - dh) * FOCUS_Y, dw, dh);
      const d = octx.getImageData(0, 0, pw, ph).data;
      const g: Grid = {
        key, cell, gw, gh, bx, by, pw, ph,
        L: new Float32Array(n), D: new Float32Array(n),
        S3: new Float32Array(n), C3: new Float32Array(n), S5: new Float32Array(n), C5: new Float32Array(n), S9: new Float32Array(n), C9: new Float32Array(n),
        lv: new Uint8Array(n), img: ctx.createImageData(gw, gh),
      };
      for (let y = 0, k = 0; y < gh; y++) for (let x = 0; x < gw; x++, k++) {
        const px = Math.min(pw - 1, Math.max(0, x - bx)), py = Math.min(ph - 1, Math.max(0, y - by)), q = (py * pw + px) * 4;
        const v = (0.2126 * d[q] + 0.7152 * d[q + 1] + 0.0722 * d[q + 2]) / 255;
        g.L[k] = (v * GAIN - 0.5) * CONTRAST + 0.5;
        const X = ((x - bx + 0.5) / pw - CX) / RX, Y = ((y - by + 0.5) / ph - CY) / RY, a = Math.atan2(Y, X);
        g.D[k] = Math.sqrt(X * X + Y * Y);
        g.S3[k] = Math.sin(3 * a); g.C3[k] = Math.cos(3 * a);
        g.S5[k] = Math.sin(5 * a); g.C5[k] = Math.cos(5 * a);
        g.S9[k] = Math.sin(9 * a); g.C9[k] = Math.cos(9 * a);
      }
      if (grids.size > 12) grids.clear();
      grids.set(key, g);
      return g;
    };

    const ease = (x: number) => 1 - (1 - x) ** 3;

    const render = (ts: number, step: number) => {
      const g = grid(RESOLVE[step]);
      if (!g) return;
      const { cell, gw, gh, bx, by, pw, ph, L, D, lv } = g;
      if (cv.width !== gw || cv.height !== gh) { cv.width = gw; cv.height = gh; }
      cv.style.width = `${gw * cell}px`; cv.style.height = `${gh * cell}px`;
      cv.style.left = `${-bx * cell}px`; cv.style.top = `${-by * cell}px`;

      const t = reduce ? 0 : (ts - t0) / 1000;
      const reveal = reduce || !started ? (started ? 1 : 0.15) : 0.15 + 0.85 * ease(Math.min(1, (ts - t0) / REVEAL_MS));
      // wobble of the boundary, folded with angle-addition so it costs no trig per cell
      const tb = reduce ? 0 : Math.floor(t * 12) / 12; // the boundary moves on twelves
      const a3 = 0.07 * Math.cos(0.5 * tb), b3 = 0.07 * Math.sin(0.5 * tb);
      const a5 = 0.045 * Math.cos(-0.8 * tb), b5 = 0.045 * Math.sin(-0.8 * tb);
      const a9 = 0.025 * Math.cos(1.3 * tb), b9 = 0.025 * Math.sin(1.3 * tb);
      const ox = idleFrame & 3, oy = (idleFrame >> 2) & 3; // twinkle offset for the edge band
      const asp = pw / ph, amp = light.life * LIGHT;
      const lxc = light.x * pw + bx, lyc = light.y * ph + by; // light centre in cells
      const lr = Math.ceil(Math.sqrt(LIGHT_SIZE * 6) * ph); // its reach in cells
      const rings = ripples.map((r) => {
        const age = (ts - r.t0) / 1000;
        return { x: r.x, y: r.y, R: age * 0.75, a: 0.5 * Math.exp(-age * 1.6) };
      });

      for (let y = 0, k = 0; y < gh; y++) {
        const v0 = (y - by + 0.5) / ph;
        for (let x = 0; x < gw; x++, k++) {
          const edge = reveal * (1 + g.S3[k] * a3 + g.C3[k] * b3 + g.S5[k] * a5 + g.C5[k] * b5 + g.S9[k] * a9 + g.C9[k] * b9);
          const dd = D[k] - edge;
          let m = 0.5 - dd / SOFT;
          m = m < 0 ? 0 : m > 1 ? 1 : m;
          let lift = 0;
          if (amp > 0.005 && Math.abs(x - lxc) < lr && Math.abs(y - lyc) < lr) {
            const dx = ((x - bx + 0.5) / pw - light.x) * asp, dy = v0 - light.y;
            lift = amp * Math.exp(-(dx * dx + dy * dy) / LIGHT_SIZE);
          }
          for (let i = 0; i < rings.length; i++) {
            const r = rings[i], dx = ((x - bx + 0.5) / pw - r.x) * asp, dy = v0 - r.y;
            const e = Math.sqrt(dx * dx + dy * dy) - r.R;
            if (e > -0.12 && e < 0.12) lift += r.a * Math.exp(-(e * e) / 0.0012);
          }
          if (lift > m) m = lift > 1 ? 1 : lift; // the light and ripples pull the edge back in
          let v = L[k] * m + lift;
          if (dd > -0.15 && dd < 0.15) v += RIM * reveal * Math.exp(-(dd * dd) / 0.0025);
          const s = v < 0 ? 0 : v > 0.999 ? 0.999 : v;
          const th = m < 0.98 && !reduce ? BAYER4[((y + oy) & 3) * 4 + ((x + ox) & 3)] : BAYER4[(y & 3) * 4 + (x & 3)];
          const l = Math.floor(s * 3 + th);
          lv[k] = l > 3 ? 3 : l;
        }
      }
      for (const p of dust) {
        const x = Math.floor(p.x * pw) + bx, y = Math.floor(p.y * ph) + by;
        if (x < 0 || y < 0 || x >= gw || y >= gh) continue;
        const want = p.hot && p.life > 0.6 ? 3 : p.life > 0.45 ? 2 : 1, k = y * gw + x;
        if (want > lv[k]) lv[k] = want;
      }
      const px = new Uint32Array(g.img.data.buffer);
      for (let k = 0; k < lv.length; k++) px[k] = PACKED[lv[k]];
      ctx.putImageData(g.img, 0, 0);
    };

    // Pixels shed off the rim and drift outward and up, stepping on twelves.
    const stepDust = (dt: number, ts: number) => {
      spawnAcc += dt * (visible ? 7 : 0);
      while (spawnAcc >= 1 && dust.length < MAX_DUST) {
        spawnAcc -= 1;
        const a = Math.random() * Math.PI * 2, wob = 1 + 0.08 * Math.sin(3 * a + (ts - t0) / 2000);
        const x = CX + Math.cos(a) * RX * wob, y = CY + Math.sin(a) * RY * wob, sp = 0.03 + Math.random() * 0.05;
        dust.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.025, life: 1, decay: 0.25 + Math.random() * 0.3, hot: Math.random() < 0.15 });
      }
      if (spawnAcc > 1) spawnAcc = 1;
      for (let i = dust.length - 1; i >= 0; i--) {
        const p = dust[i];
        p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.decay * dt;
        if (p.life <= 0) dust.splice(i, 1);
      }
    };

    const step = () => {
      if (!started) return 0;
      return Math.min(RESOLVE.length - 1, Math.floor((performance.now() - t0) / STEP_MS));
    };

    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (!img) return;
      const s = reduce ? RESOLVE.length - 1 : step();
      const target = light.on ? 1 : 0;
      const dtL = Math.min(0.1, (ts - (lastT || ts)) / 1000);
      lastT = ts;
      light.life += (target - light.life) * (reduce ? 1 : Math.min(1, dtL * 12));
      if (Math.abs(target - light.life) < 0.01) light.life = target;
      for (let i = ripples.length - 1; i >= 0; i--) if (ts - ripples[i].t0 > 1800) ripples.splice(i, 1);

      const settling = s < RESOLVE.length - 1 || ts - t0 < REVEAL_MS;
      const busy = settling || light.life > 0 || ripples.length > 0;
      const idleDue = ts - lastIdle >= IDLE_MS;
      if (idleDue && !reduce) {
        stepDust(Math.min(0.25, (ts - (lastIdle || ts)) / 1000), ts);
        idleFrame++; lastIdle = ts;
      }
      if (reduce && !busy && lastDraw) { cancelAnimationFrame(raf); raf = 0; return; }
      if (busy || idleDue || !lastDraw) { render(ts, s); lastDraw = ts; }
    };

    const run = () => { if (!raf) { lastT = 0; raf = requestAnimationFrame(loop); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const begin = () => {
      if (!img || !visible) return;
      if (!started) { started = true; t0 = performance.now(); }
      run();
    };

    const im = new Image();
    im.decoding = "async";
    im.onload = () => { img = im; begin(); };
    im.src = src;

    const io = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      if (visible) begin(); else stop();
    }, { threshold: 0.2 });
    io.observe(box);
    const ro = new ResizeObserver(() => { grids.clear(); lastDraw = 0; if (visible) run(); });
    ro.observe(box);

    const at = (e: PointerEvent) => {
      const r = box.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    };
    const move = (e: PointerEvent) => { const p = at(e); light.x = p.x; light.y = p.y; light.on = true; run(); };
    const down = (e: PointerEvent) => {
      move(e);
      if (!reduce) { const p = at(e); ripples.push({ ...p, t0: performance.now() }); if (ripples.length > 4) ripples.shift(); }
    };
    const leave = () => { light.on = false; run(); };
    const up = (e: PointerEvent) => { if (e.pointerType !== "mouse") leave(); };
    box.addEventListener("pointermove", move);
    box.addEventListener("pointerdown", down);
    box.addEventListener("pointerleave", leave);
    box.addEventListener("pointerup", up);
    box.addEventListener("pointercancel", leave);

    return () => {
      stop(); io.disconnect(); ro.disconnect();
      box.removeEventListener("pointermove", move); box.removeEventListener("pointerdown", down);
      box.removeEventListener("pointerleave", leave); box.removeEventListener("pointerup", up);
      box.removeEventListener("pointercancel", leave);
    };
  }, [src]);

  return (
    <div ref={boxRef} className="portrait" role="img" aria-label={alt}>
      <canvas ref={cvRef} aria-hidden="true" />
    </div>
  );
}
