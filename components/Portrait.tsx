"use client";

// A photo, ordered-dithered (Bayer 4×4) into the Space palette on the client.
// Two pixel effects, both cheap because the grid is small (~120×150 cells):
//  - resolve: on first view the cells step from coarse to fine, like a mosaic sharpening;
//  - light: a soft light follows the pointer and lifts nearby cells a level (cobalt → ember).
// The render loop only runs while one of them is moving.

import { useEffect, useRef } from "react";
import { BAYER4, DITHER_SPACE, packPalette } from "@/lib/palette";

const PACKED = packPalette(DITHER_SPACE);
const RESOLVE = [32, 24, 16, 12, 8, 6, 4]; // px per cell, coarse to fine; the last one is the resting size
const STEP_MS = 90;
const CONTRAST = 1.3;
const GAIN = 1.04;
const FOCUS_Y = 0.3; // where to keep the crop when the box is wider than the photo (0 top, 1 bottom)
const LIGHT = 0.55; // how much the pointer light adds, in luminance
const LIGHT_SIZE = 0.012; // its spread (squared, normalised height)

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
    const cache = new Map<string, Float32Array>();
    const light = { x: 0.5, y: 0.5, life: 0, on: false };
    let img: HTMLImageElement | null = null;
    let raf = 0, step = reduce ? RESOLVE.length - 1 : 0, lastStep = 0, visible = false, started = reduce;

    // Luminance of the photo, cover-cropped to a gw×gh grid, with the tone curve applied.
    const luminance = (gw: number, gh: number) => {
      const key = `${gw}x${gh}`;
      const hit = cache.get(key);
      if (hit) return hit;
      const im = img!, s = Math.max(gw / im.naturalWidth, gh / im.naturalHeight);
      const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
      off.width = gw; off.height = gh;
      octx.imageSmoothingQuality = "high";
      octx.drawImage(im, (gw - dw) / 2, (gh - dh) * FOCUS_Y, dw, dh);
      const d = octx.getImageData(0, 0, gw, gh).data, L = new Float32Array(gw * gh);
      for (let k = 0; k < L.length; k++) {
        const v = (0.2126 * d[k * 4] + 0.7152 * d[k * 4 + 1] + 0.0722 * d[k * 4 + 2]) / 255;
        L[k] = (v * GAIN - 0.5) * CONTRAST + 0.5;
      }
      if (cache.size > 24) cache.clear();
      cache.set(key, L);
      return L;
    };

    const draw = () => {
      if (!img) return;
      const W = box.clientWidth, H = box.clientHeight;
      if (!W || !H) return;
      const cell = RESOLVE[step], gw = Math.ceil(W / cell), gh = Math.ceil(H / cell);
      const L = luminance(gw, gh);
      if (cv.width !== gw || cv.height !== gh) { cv.width = gw; cv.height = gh; }
      cv.style.width = `${gw * cell}px`;
      cv.style.height = `${gh * cell}px`;
      const out = ctx.createImageData(gw, gh), px = new Uint32Array(out.data.buffer);
      const asp = gw / gh, amp = light.life * LIGHT;
      for (let y = 0, k = 0; y < gh; y++) {
        const dy = y / gh - light.y;
        for (let x = 0; x < gw; x++, k++) {
          let v = L[k];
          if (amp > 0.005) { const dx = (x / gw - light.x) * asp; v += amp * Math.exp(-(dx * dx + dy * dy) / LIGHT_SIZE); }
          const s = v < 0 ? 0 : v > 0.999 ? 0.999 : v;
          const lv = Math.floor(s * 3 + BAYER4[(y & 3) * 4 + (x & 3)]);
          px[k] = PACKED[lv > 3 ? 3 : lv];
        }
      }
      ctx.putImageData(out, 0, 0);
    };

    const tick = (ts: number) => {
      raf = 0;
      let more = false;
      if (started && step < RESOLVE.length - 1) {
        if (ts - lastStep >= STEP_MS) { step++; lastStep = ts; }
        more = step < RESOLVE.length - 1;
      }
      const target = light.on ? 1 : 0;
      light.life += (target - light.life) * (reduce ? 1 : 0.2);
      if (Math.abs(target - light.life) < 0.01) light.life = target; else more = true;
      draw();
      if (more) raf = requestAnimationFrame(tick);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
    const start = () => {
      if (started || !img || !visible) return;
      started = true; lastStep = performance.now(); kick();
    };

    const im = new Image();
    im.decoding = "async";
    im.onload = () => { img = im; draw(); start(); };
    im.src = src;

    const io = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      start();
    }, { threshold: 0.3 });
    io.observe(box);
    const ro = new ResizeObserver(() => kick());
    ro.observe(box);

    const move = (e: PointerEvent) => {
      const r = box.getBoundingClientRect();
      light.x = (e.clientX - r.left) / r.width; light.y = (e.clientY - r.top) / r.height; light.on = true;
      kick();
    };
    const leave = () => { light.on = false; kick(); };
    const up = (e: PointerEvent) => { if (e.pointerType !== "mouse") leave(); };
    box.addEventListener("pointermove", move);
    box.addEventListener("pointerdown", move);
    box.addEventListener("pointerleave", leave);
    box.addEventListener("pointerup", up);
    box.addEventListener("pointercancel", leave);

    return () => {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
      box.removeEventListener("pointermove", move); box.removeEventListener("pointerdown", move);
      box.removeEventListener("pointerleave", leave); box.removeEventListener("pointercancel", leave);
      box.removeEventListener("pointerup", up);
    };
  }, [src]);

  return (
    <div ref={boxRef} className="portrait" role="img" aria-label={alt}>
      <canvas ref={cvRef} aria-hidden="true" />
    </div>
  );
}
