// James's palette: two grounds, two working colours.
// Paper and Space are the grounds and carry almost no colour; cobalt and ember
// are the only saturated colours and arrive in small doses. Mirrored as CSS
// variables in app/globals.css: keep the two in step.

export const PAPER = {
  paper: "#e9e1cf", // ground
  ink: "#1b1a17", // type
  muted: "#55503f", // secondary text
  line: "#c9bea3", // rules
} as const;

export const SPACE = {
  space: "#0b0d14", // ground
  cream: "#ede6d6", // type
  hi: "#f4eee0", // display type on space
  moon: "#a9b4d6", // secondary text
  faint: "#6a7396", // tertiary text, addresses
  line: "#2a3250", // rules
} as const;

export const WORKING = {
  indigo: "#16225c", // dither low
  cobalt: "#2a48be", // dither mid
  ember: "#e8742c", // dither peak, the one accent
} as const;

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];

// The four levels every dither on space uses, dark to light.
export const DITHER_SPACE = [SPACE.space, WORKING.indigo, WORKING.cobalt, WORKING.ember].map(rgb);

// Ordered 4×4 Bayer thresholds, 0..1.
export const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
/** Palette as 32-bit RGBA words for writing straight into ImageData. */
export function packPalette(cols: readonly (readonly [number, number, number])[]) {
  return Uint32Array.from(cols, ([r, g, b]) =>
    littleEndian ? ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0,
  );
}
