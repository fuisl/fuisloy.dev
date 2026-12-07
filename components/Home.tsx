"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createHero, type TrailPoint } from "@/lib/hero";
import { LINKS, SHOW_NOTES, WORDS } from "@/lib/site";

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
// Cap the hero at ~60 fps so 120/144 Hz screens don't pay double.
const FRAME_MS = 1000 / 60 - 2;

// How far through a pinned section we are, 0..1
function progress(el: HTMLElement | null) {
  if (!el) return 0;
  const r = el.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, r.height - window.innerHeight), 0, 0.9999);
}

export default function Home() {
  const [night, setNight] = useState(false);
  const [leak, setLeak] = useState(false);
  const [word, setWord] = useState(0);

  const introRef = useRef<HTMLElement>(null);
  const heroRef = useRef<HTMLCanvasElement>(null);
  const p = useRef(0);
  const trail = useRef<TrailPoint[]>([]);
  const reduce = useRef(false);

  useEffect(() => {
    reduce.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saved = localStorage.getItem("night");
    if (saved === "1") setNight(true);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = night ? "night" : "day";
  }, [night]);

  // Scroll drives the intro words.
  useEffect(() => {
    const onScroll = () => {
      p.current = progress(introRef.current);
      setWord(Math.min(WORDS.length - 1, Math.floor(p.current * WORDS.length)));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, []);

  // Dithered hero. Runs only while the canvas is on screen.
  useEffect(() => {
    const c = heroRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    let raf = 0, last = -Infinity, lastT = NaN, lastP = NaN, hadTrail = false;
    let hero: ReturnType<typeof createHero> | null = null, img: ImageData | null = null;

    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      const dt = ts - last;
      if (dt < FRAME_MS) return;
      const step = Math.min(dt, 100) / 1000;
      last = ts;

      const tr = trail.current;
      // Same fade as before (×0.965 per 60 fps frame), but by time, not by frame.
      const fade = Math.pow(0.965, step * 60);
      for (let i = tr.length - 1; i >= 0; i--) { tr[i].life *= fade; if (tr[i].life < 0.03) tr.splice(i, 1); }

      const t = reduce.current ? 0 : ts / 1000, pp = p.current;
      const w = Math.round(c.clientWidth / 4), h = Math.round(c.clientHeight / 4);
      if (!w || !h) return;
      if (!hero || hero.w !== w || hero.h !== h) {
        c.width = w; c.height = h;
        hero = createHero(w, h); img = ctx.createImageData(w, h); lastT = NaN;
      }
      if (t === lastT && pp === lastP && tr.length === 0 && !hadTrail) return; // nothing moved (reduced motion)
      lastT = t; lastP = pp; hadTrail = tr.length > 0;
      hero.render(img!.data, t, pp, tr);
      ctx.putImageData(img!, 0, 0);
    };

    const io = new IntersectionObserver((entries) => {
      cancelAnimationFrame(raf);
      if (entries[entries.length - 1].isIntersecting) { last = -Infinity; lastT = NaN; raf = requestAnimationFrame(loop); }
    });
    io.observe(c);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  const paint = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    trail.current.push({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, life: 1 });
    if (trail.current.length > 24) trail.current.shift();
  }, []);

  const toggleNight = () => {
    const next = !night;
    setNight(next);
    try { localStorage.setItem("night", next ? "1" : "0"); } catch {}
    if (!reduce.current) { setLeak(true); setTimeout(() => setLeak(false), 650); }
  };

  const links = LINKS.filter((l) => l.href);

  return (
    <div className="page">
      {leak && <div className="leak" aria-hidden="true" />}

      <header className="bar">
        <a href="#top">james</a>
        <nav>
          {SHOW_NOTES && <a href="#notes">notes</a>}
          <a href="#contact">contact</a>
          <button onClick={toggleNight} aria-pressed={night} aria-label="Switch between paper and space">
            {night ? "☼" : "☾"}
          </button>
        </nav>
      </header>

      <section id="top" ref={introRef} className="intro">
        <div className="stage">
          <canvas ref={heroRef} className="hero" onPointerMove={paint} onPointerDown={paint} aria-hidden="true" />
          <div className="hero-word">
            <h1 className="weave">{WORDS[word]}</h1>
          </div>
        </div>
      </section>

      {SHOW_NOTES && (
        <section id="notes" className="notes paper">
          <div className="wrap"><h2>Notes</h2></div>
        </section>
      )}

      <footer id="contact" className="foot">
        <nav aria-label="Links">
          {links.map((l) => (
            <a key={l.label} href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">{l.label}</a>
          ))}
        </nav>
      </footer>
    </div>
  );
}
