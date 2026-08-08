export type RGB = [number, number, number];

export interface Palette {
  key: string;
  name: string;
  colors: RGB[]; // empty => keep source color (posterize/original)
  bg: string; // default tile background
}

// Ordered roughly dark -> light within each set so quantization reads well.
export const PALETTES: Palette[] = [
  {
    key: "original",
    name: "Original",
    colors: [], // no quantization, use adjusted source color
    bg: "#000000",
  },
  {
    key: "blood",
    name: "Blood", // matches the reference clip
    colors: [
      [8, 8, 10],
      [24, 22, 24],
      [120, 14, 22],
      [200, 24, 34],
      [232, 60, 66],
      [40, 148, 150],
      [210, 210, 214],
      [246, 246, 248],
    ],
    bg: "#0a0a0c",
  },
  {
    key: "mono",
    name: "Mono",
    colors: [
      [6, 6, 6],
      [64, 64, 64],
      [128, 128, 128],
      [192, 192, 192],
      [245, 245, 245],
    ],
    bg: "#000000",
  },
  {
    key: "amber",
    name: "Terminal",
    colors: [
      [4, 8, 4],
      [8, 40, 16],
      [30, 120, 40],
      [90, 200, 80],
      [180, 255, 150],
    ],
    bg: "#020602",
  },
  {
    key: "amberCRT",
    name: "Amber CRT",
    colors: [
      [10, 5, 0],
      [60, 30, 0],
      [150, 80, 0],
      [230, 140, 20],
      [255, 200, 90],
    ],
    bg: "#0a0500",
  },
  {
    key: "neon",
    name: "Neon",
    colors: [
      [10, 4, 24],
      [90, 12, 120],
      [220, 30, 130],
      [40, 200, 230],
      [250, 240, 120],
      [245, 245, 255],
    ],
    bg: "#080418",
  },
  {
    key: "vapor",
    name: "Vapor",
    colors: [
      [18, 10, 40],
      [120, 40, 160],
      [230, 90, 180],
      [90, 200, 240],
      [250, 220, 240],
    ],
    bg: "#0d0722",
  },
  {
    key: "ice",
    name: "Ice",
    colors: [
      [4, 10, 20],
      [20, 60, 100],
      [40, 140, 200],
      [120, 210, 240],
      [235, 250, 255],
    ],
    bg: "#02060c",
  },
];

export function getPalette(key: string): Palette {
  return PALETTES.find((p) => p.key === key) || PALETTES[0];
}

export function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  const s = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToCss([r, g, b]: RGB): string {
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// nearest palette color (weighted for perceptual luminance)
export function nearest(colors: RGB[], r: number, g: number, b: number): RGB {
  let best = colors[0];
  let bestD = Infinity;
  for (let i = 0; i < colors.length; i++) {
    const c = colors[i];
    const dr = (r - c[0]) * 0.5;
    const dg = (g - c[1]) * 0.9;
    const db = (b - c[2]) * 0.4;
    const d = dr * dr + dg * dg + db * db;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}
