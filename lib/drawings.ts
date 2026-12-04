// Hand-drawn "marker + wash" drawings, generated in code.
// Each role is a skeleton of strokes; it is redrawn three times with different
// hand seeds (A, B, C) and the three are cycled at 12 fps on twos to make the line "boil".

type Pt = [number, number];
type Stroke =
  | { l: Pt[]; d?: 1 } // marker line through points (d = detail weight)
  | { o: number[]; d?: 1 } // loop [cx, cy, rx, ry, start?, sweep?]
  | { w: Pt[]; c: "e" | "b" } // wash polygon
  | { wc: [number, number, number]; c: "e" | "b" }; // wash circle

export type PathItem = { d: string; fill: string; stroke: string; sw: number; so: number; filter: string };
export type Role = { title: string; line: string; alt: string; ground: string; variants: PathItem[][] };

const INK = "#1B1A17";
const WASH = { e: ["#E8742C", "#B4501A"], b: ["#3756C2", "#1E3A8A"] } as const;
const GROUND = { apricot: "#F4B27A", peri: "#BCC9EE", cream: "#F3EDDF" } as const;

const ROLE_SPECS: { title: string; line: string; alt: string; g: keyof typeof GROUND; s: Stroke[] }[] = [
  { title: "Student", line: "A lifelong learner. I studied Computer Science at VGU and Frankfurt UAS.", alt: "An open book", g: "apricot", s: [
    { w: [[146,80],[115,69],[80,72],[80,130],[112,127],[144,138]], c: "b" },
    { l: [[150,72],[115,60],[72,64],[72,138],[112,134],[150,148]] },
    { l: [[150,72],[185,60],[228,64],[228,138],[188,134],[150,148]] },
    { l: [[150,74],[150,146]] },
    { l: [[170,90],[210,85]], d: 1 }, { l: [[170,106],[212,101]], d: 1 }, { l: [[170,122],[200,118]], d: 1 } ] },
  { title: "Researcher", line: "Multi-agent reinforcement learning and world models at CAIR, VinUniversity.", alt: "A traffic light", g: "peri", s: [
    { wc: [150,64,12], c: "e" },
    { l: [[122,38],[178,38],[180,150],[120,150],[122,38]] },
    { o: [150,64,15,15] }, { o: [150,94,15,15] }, { o: [150,124,15,15] },
    { l: [[150,152],[150,190]] },
    { l: [[196,54],[212,46]], d: 1 }, { l: [[199,68],[216,68]], d: 1 } ] },
  { title: "Teaching assistant", line: "Data Science and AI at VinUniversity.", alt: "A chalkboard on an easel", g: "cream", s: [
    { w: [[90,54],[210,52],[212,116],[88,118]], c: "b" },
    { l: [[80,45],[220,44],[222,125],[78,126],[80,45]] },
    { l: [[110,126],[95,186]] }, { l: [[190,126],[205,186]] },
    { l: [[104,98],[122,72],[140,98],[160,72],[180,98]], d: 1 } ] },
  { title: "Engineer", line: "LLM agents for ERP automation, built with LangGraph on Google Cloud.", alt: "A light bulb", g: "peri", s: [
    { wc: [150,84,33], c: "e" },
    { o: [150,84,42,42,2.15,5.15] },
    { l: [[130,120],[132,140]] }, { l: [[170,120],[168,140]] },
    { l: [[130,143],[170,143]] }, { l: [[134,153],[166,153]] }, { l: [[141,163],[159,163]] },
    { l: [[138,106],[145,84],[150,100],[155,84],[162,106]], d: 1 },
    { l: [[150,30],[150,16]], d: 1 }, { l: [[100,46],[89,36]], d: 1 }, { l: [[200,46],[211,36]], d: 1 } ] },
  { title: "Builder", line: "I build things I find beautiful and fun to play with.", alt: "Three stacked blocks", g: "apricot", s: [
    { w: [[128,74],[166,73],[167,113],[127,114]], c: "b" },
    { l: [[95,120],[145,121],[145,170],[95,170],[95,120]] },
    { l: [[151,120],[201,120],[200,170],[150,170],[151,120]] },
    { l: [[122,68],[172,68],[172,118],[122,118],[122,68]] },
    { l: [[68,174],[232,172]], d: 1 } ] },
  { title: "Photographer", line: "I take photos and post them on Instagram.", alt: "A camera", g: "cream", s: [
    { wc: [150,110,25], c: "b" },
    { l: [[80,70],[220,70],[222,152],[78,152],[80,70]] },
    { l: [[115,70],[122,54],[160,54],[167,70]] },
    { o: [150,110,31,31] },
    { l: [[190,61],[206,61]], d: 1 }, { l: [[226,46],[238,38]], d: 1 } ] },
  { title: "Outside", line: "I love sports and getting outdoors.", alt: "A sun over two hills", g: "peri", s: [
    { wc: [196,70,24], c: "e" },
    { l: [[40,160],[90,112],[132,146],[176,100],[230,150],[262,132]] },
    { l: [[40,172],[262,170]], d: 1 },
    { l: [[196,30],[196,20]], d: 1 }, { l: [[232,70],[244,70]], d: 1 }, { l: [[160,40],[152,32]], d: 1 }, { l: [[226,42],[234,34]], d: 1 } ] },
];

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmull(pts: Pt[], closed: boolean): Pt[] {
  const out: Pt[] = [], n = pts.length, segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], p1 = pts[i], p2 = pts[(i + 1) % n];
    const p3 = pts[closed ? (i + 2) % n : Math.min(n - 1, i + 2)];
    const steps = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 5));
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      const f = (k: 0 | 1) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
      out.push([f(0), f(1)]);
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

function wobble(pts: Pt[], r: () => number): Pt[] {
  const ph = r() * 6.28; let s = 0;
  return pts.map((p, i) => {
    if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const off = 1.3 * Math.sin((s / 30) * 6.28 + ph) + 0.35 * (r() - 0.5);
    return [p[0] - (dy / len) * off, p[1] + (dx / len) * off];
  });
}

function loopPts(o: number[], r: () => number): Pt[] {
  const [cx, cy, rx, ry] = o, partial = o.length > 4;
  const a0 = partial ? o[4] : r() * 6.28, sweep = partial ? o[5] : 6.28 + 0.26;
  const ph = r() * 6.28, ph2 = r() * 6.28, n = Math.ceil((sweep * Math.max(rx, ry)) / 5), out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (sweep * i) / n, k = 1 + 0.04 * Math.sin(2 * a + ph) + 0.02 * Math.sin(3 * a + ph2);
    out.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return out;
}

const toD = (pts: Pt[], close: boolean) =>
  "M" + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" L") + (close ? " Z" : "");

function draw(spec: (typeof ROLE_SPECS)[number], variant: number): PathItem[] {
  const r = rng(97 + variant * 131 + spec.title.length * 7);
  return spec.s.map((st) => {
    if ("w" in st || "wc" in st) {
      const col = WASH[st.c];
      const pts = "w" in st
        ? catmull(st.w.map((p) => [p[0] + (r() - 0.5) * 8, p[1] + (r() - 0.5) * 8] as Pt), true)
        : loopPts([st.wc[0] + (r() - 0.5) * 4, st.wc[1] + (r() - 0.5) * 4, st.wc[2], st.wc[2], 0, 6.28], r);
      return { d: toD(pts, true), fill: col[0], stroke: col[1], sw: 2.5, so: 0.55, filter: "url(#wash)" };
    }
    const pts = "o" in st ? loopPts(st.o, r) : catmull(st.l.map((p) => [p[0] + (r() - 0.5) * 2, p[1] + (r() - 0.5) * 2] as Pt), false);
    return { d: toD(wobble(pts, r), false), fill: "none", stroke: INK, sw: st.d ? 5.2 : 6.2, so: 1, filter: `url(#rough${variant})` };
  });
}

export const ROLES: Role[] = ROLE_SPECS.map((spec) => ({
  title: spec.title, line: spec.line, alt: spec.alt, ground: GROUND[spec.g],
  variants: [draw(spec, 0), draw(spec, 1), draw(spec, 2)],
}));
