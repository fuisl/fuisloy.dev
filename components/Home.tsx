"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ROLES } from "@/lib/drawings";
import { LINKS, SHOW_NOTES, WORDS } from "@/lib/site";

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const PAL = [[11, 13, 20], [22, 34, 92], [42, 72, 190], [232, 116, 44]];
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);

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
  const [active, setActive] = useState(0);

  const introRef = useRef<HTMLElement>(null);
  const workRef = useRef<HTMLElement>(null);
  const heroRef = useRef<HTMLCanvasElement>(null);
  const grainRef = useRef<HTMLCanvasElement>(null);
  const p = useRef(0);
  const trail = useRef<{ x: number; y: number; life: number }[]>([]);
  const reduce = useRef(false);

  useEffect(() => {
    reduce.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saved = localStorage.getItem("night");
    if (saved === "1") setNight(true);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = night ? "night" : "day";
  }, [night]);

  // Scroll drives the intro words and the role list.
  useEffect(() => {
    const onScroll = () => {
      p.current = progress(introRef.current);
      setWord(Math.min(WORDS.length - 1, Math.floor(p.current * WORDS.length)));
      setActive(Math.floor(progress(workRef.current) * ROLES.length));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, []);

  // Film grain + dithered hero, one animation loop.
  useEffect(() => {
    let raf = 0, frame = 0, img: ImageData | null = null, gimg: ImageData | null = null;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      const t = reduce.current ? 0 : ts / 1000;
      frame++;
      const g = grainRef.current;
      if (g && frame % 2 === 0 && !reduce.current) {
        const S = 512;
        if (g.width !== S) { g.width = S; g.height = S; }
        const gx = g.getContext("2d")!;
        if (!gimg) gimg = gx.createImageData(S, S);
        const dd = gimg.data;
        for (let i = 0; i < dd.length; i += 4) {
          const n = 128 + (Math.random() + Math.random() + Math.random() - 1.5) * 70;
          dd[i] = dd[i + 1] = dd[i + 2] = n; dd[i + 3] = 255;
        }
        gx.putImageData(gimg, 0, 0);
      }
      const c = heroRef.current;
      if (!c || !c.clientWidth) return;
      const r0 = c.getBoundingClientRect();
      if (r0.bottom < 0 || r0.top > window.innerHeight) return;
      const w = Math.round(c.clientWidth / 4), h = Math.round(c.clientHeight / 4);
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; img = null; }
      const ctx = c.getContext("2d")!;
      if (!img) img = ctx.createImageData(w, h);
      const d = img.data, asp = w / h, pp = p.current, tr = trail.current, R = 0.1 + 0.3 * pp;
      for (let i = tr.length - 1; i >= 0; i--) { tr[i].life *= 0.965; if (tr[i].life < 0.03) tr.splice(i, 1); }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = x / w, v = y / h, X = (u - 0.5) * asp, Y = v - 0.5, r = Math.sqrt(X * X + Y * Y), a = Math.atan2(Y, X);
        const rr = R + 0.045 * Math.sin(3 * a + t * 0.7) + 0.03 * Math.sin(5 * a - t * 1.1) + 0.02 * Math.sin(2 * a + pp * 9);
        let val = 0.95 * Math.exp(-Math.pow((r - rr) / (0.05 + 0.04 * pp), 2))
          + 0.32 * Math.exp(-Math.pow(r / (rr * 0.8 + 0.01), 2)) * (0.6 + 0.4 * Math.sin(t + a));
        for (let i = 0; i < tr.length; i++) {
          const dx = (u - tr[i].x) * asp, dy = v - tr[i].y;
          val += tr[i].life * 0.8 * Math.exp(-(dx * dx + dy * dy) / 0.004);
        }
        const lv = clamp(Math.floor(clamp(val * 0.78, 0, 0.999) * 3 + BAYER[(y & 3) * 4 + (x & 3)]), 0, 3);
        const col = PAL[lv], k = (y * w + x) * 4;
        d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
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

  const goToRole = (i: number) => {
    const el = workRef.current; if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY, span = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + (span * (i + 0.5)) / ROLES.length, behavior: reduce.current ? "auto" : "smooth" });
  };

  const cur = ROLES[active] ?? ROLES[0];
  const links = LINKS.filter((l) => l.href);

  return (
    <div className="page">
      <Filters />
      <canvas ref={grainRef} className="grain" aria-hidden="true" />
      {leak && <div className="leak" aria-hidden="true" />}

      <header className="bar">
        <a href="#top">james</a>
        <nav>
          <a href="#work">work</a>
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

      <section id="work" ref={workRef} className="work paper" style={{ height: `calc(100svh + ${ROLES.length} * 45svh)` }}>
        <div className="stage work-stage">
          <div className="wrap">
            <h2>What I do</h2>
            <div className="work-grid">
              <div className="drawing">
                <svg viewBox="0 0 300 200" role="img" aria-label={cur.alt}>
                  <rect width="300" height="200" fill={cur.ground} />
                  <rect width="300" height="200" filter="url(#tooth)" />
                  {cur.variants.map((items, v) => (
                    <g key={`${cur.title}-${v}`} className={`bv bv${v}`}>
                      {items.map((it, i) => (
                        <path key={i} d={it.d} fill={it.fill} stroke={it.stroke} strokeWidth={it.sw} strokeOpacity={it.so}
                          strokeLinecap="round" strokeLinejoin="round" filter={it.filter} />
                      ))}
                    </g>
                  ))}
                </svg>
              </div>
              <ol className="roles">
                {ROLES.map((r, i) => (
                  <li key={r.title}>
                    <button onClick={() => goToRole(i)} aria-current={i === active} className={i === active ? "on" : ""}>
                      <span className="role-title">{r.title}</span>
                      {i === active && <span className="role-line">{r.line}</span>}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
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

function Filters() {
  const rough = (id: number, seed: number) => (
    <filter id={`rough${id}`} x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={seed} result="n" />
      <feDisplacementMap in="SourceGraphic" in2="n" scale={2.4} xChannelSelector="R" yChannelSelector="G" />
    </filter>
  );
  return (
    <svg aria-hidden="true" width="0" height="0" style={{ position: "absolute" }}>
      <defs>
        {rough(0, 3)}{rough(1, 11)}{rough(2, 27)}
        <filter id="wash" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={3} seed={5} result="t" />
          <feDisplacementMap in="SourceGraphic" in2="t" scale={7} xChannelSelector="R" yChannelSelector="G" result="d" />
          <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves={2} seed={9} result="g" />
          <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.6 1.15" result="ga" />
          <feComposite in="d" in2="ga" operator="in" />
        </filter>
        <filter id="tooth">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={1} seed={4} result="s" />
          <feColorMatrix in="s" type="matrix" values="0 0 0 0 0.1  0 0 0 0 0.09  0 0 0 0 0.08  0 0 0 -0.5 0.3" />
        </filter>
      </defs>
    </svg>
  );
}
