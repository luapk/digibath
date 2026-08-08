import { getPalette, hexToRgb, nearest, RGB } from "./palettes";
import { getGlyphSet, DEFAULT_WORDS } from "./glyphs";

export interface CellParams {
  cell: number; // target cell size in output px (smaller = denser grid)
  quality: number; // internal output width in px (height derived from aspect)
  aspect: number; // width/height ratio, e.g. 9/16
  fit: "cover" | "contain";
  glyphSet: string;
  customText: string;
  palette: string;
  posterize: number; // levels per channel when palette = original (2..8), 0 = off
  inkMode: "cell" | "fixed";
  inkColor: string;
  bgOn: boolean;
  bgColor: string;
  contrast: number; // -1..1
  brightness: number; // -1..1
  saturation: number; // 0..2
  invert: boolean;
  mode: "mix" | "text" | "block";
  blockThreshold: number; // 0..1 saturation cutoff for solid blocks (mix mode)
  depth: number; // 0..1 how much brightness fades glyph alpha
  jitter: number; // 0..1 glitch / sparkle amount
  flow: number; // 0..1 horizontal word/scan drift speed
  scanlines: boolean;
  glow: number; // 0..1 glyph glow
  fps: number; // render throttle
}

export const DEFAULT_PARAMS: CellParams = {
  cell: 16,
  quality: 720,
  aspect: 9 / 16,
  fit: "cover",
  glyphSet: "words",
  customText: DEFAULT_WORDS,
  palette: "blood",
  posterize: 0,
  inkMode: "cell",
  inkColor: "#f5f5f7",
  bgOn: true,
  bgColor: "#0a0a0c",
  contrast: 0.28,
  brightness: 0.02,
  saturation: 1.25,
  invert: false,
  mode: "mix",
  blockThreshold: 0.36,
  depth: 0.7,
  jitter: 0.12,
  flow: 0.25,
  scanlines: true,
  glow: 0.15,
  fps: 30,
};

type Source = HTMLVideoElement | HTMLImageElement | null;

export class CellEngine {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  sample: HTMLCanvasElement;
  sctx: CanvasRenderingContext2D;
  params: CellParams;
  source: Source = null;
  private raf = 0;
  private running = false;
  private lastFrame = 0;
  private t0 = 0;
  cols = 0;
  rows = 0;
  cw = 0;
  onFps?: (fps: number) => void;
  private fpsAcc = 0;
  private fpsCount = 0;
  private fpsLast = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.sample = document.createElement("canvas");
    this.sctx = this.sample.getContext("2d", { willReadFrequently: true })!;
    this.params = { ...DEFAULT_PARAMS };
    this.t0 = performance.now();
    this.resize();
  }

  setParams(p: Partial<CellParams>) {
    const prev = this.params;
    this.params = { ...prev, ...p };
    if (
      p.quality !== undefined ||
      p.cell !== undefined ||
      p.aspect !== undefined
    ) {
      this.resize();
    }
  }

  setSource(src: Source) {
    this.source = src;
  }

  resize() {
    const { quality, aspect, cell } = this.params;
    const W = Math.max(120, Math.round(quality));
    const cols = Math.max(2, Math.round(W / cell));
    const cw = W / cols;
    const H = Math.round(W / aspect);
    const rows = Math.max(2, Math.floor(H / cw));
    this.cols = cols;
    this.rows = rows;
    this.cw = cw;
    this.canvas.width = Math.round(cols * cw);
    this.canvas.height = Math.round(rows * cw);
    this.sample.width = cols;
    this.sample.height = rows;
  }

  private sourceSize(): [number, number] {
    const s = this.source as any;
    if (!s) return [0, 0];
    if (s.videoWidth !== undefined) return [s.videoWidth, s.videoHeight];
    return [s.naturalWidth || s.width, s.naturalHeight || s.height];
  }

  // draw source into the tiny sample canvas with cover/contain crop
  private drawSample() {
    const [sw, sh] = this.sourceSize();
    const { cols, rows } = this;
    this.sctx.imageSmoothingEnabled = true;
    if (!this.source || !sw || !sh) {
      // animated fallback so the tool is never blank
      const t = (performance.now() - this.t0) / 1000;
      const img = this.sctx.createImageData(cols, rows);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = (y * cols + x) * 4;
          const v =
            Math.sin(x * 0.35 + t * 1.3) +
            Math.sin(y * 0.3 - t) +
            Math.sin((x + y) * 0.2 + t * 0.7);
          const n = (v + 3) / 6;
          img.data[i] = 40 + n * 210;
          img.data[i + 1] = 20 + (1 - n) * 120;
          img.data[i + 2] = 60 + Math.sin(t + x * 0.1) * 60 + n * 80;
          img.data[i + 3] = 255;
        }
      }
      this.sctx.putImageData(img, 0, 0);
      return;
    }
    const dstAspect = cols / rows;
    const srcAspect = sw / sh;
    let sx = 0,
      sy = 0,
      cwid = sw,
      chei = sh;
    if (this.params.fit === "cover") {
      if (srcAspect > dstAspect) {
        cwid = sh * dstAspect;
        sx = (sw - cwid) / 2;
      } else {
        chei = sw / dstAspect;
        sy = (sh - chei) / 2;
      }
      this.sctx.clearRect(0, 0, cols, rows);
      this.sctx.drawImage(this.source, sx, sy, cwid, chei, 0, 0, cols, rows);
    } else {
      // contain
      this.sctx.fillStyle = this.params.bgColor;
      this.sctx.fillRect(0, 0, cols, rows);
      let dw = cols,
        dh = rows,
        dx = 0,
        dy = 0;
      if (srcAspect > dstAspect) {
        dh = cols / srcAspect;
        dy = (rows - dh) / 2;
      } else {
        dw = rows * srcAspect;
        dx = (cols - dw) / 2;
      }
      this.sctx.drawImage(this.source, 0, 0, sw, sh, dx, dy, dw, dh);
    }
  }

  private adjust(r: number, g: number, b: number): RGB {
    const p = this.params;
    // brightness
    r += p.brightness * 255;
    g += p.brightness * 255;
    b += p.brightness * 255;
    // contrast around 128
    const c = 1 + p.contrast;
    r = (r - 128) * c + 128;
    g = (g - 128) * c + 128;
    b = (b - 128) * c + 128;
    // saturation
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    r = lum + (r - lum) * p.saturation;
    g = lum + (g - lum) * p.saturation;
    b = lum + (b - lum) * p.saturation;
    if (p.invert) {
      r = 255 - r;
      g = 255 - g;
      b = 255 - b;
    }
    return [clamp8(r), clamp8(g), clamp8(b)];
  }

  private quantize(rgb: RGB): RGB {
    const pal = getPalette(this.params.palette);
    if (pal.colors.length) return nearest(pal.colors, rgb[0], rgb[1], rgb[2]);
    const lv = this.params.posterize;
    if (lv >= 2) {
      const step = 255 / (lv - 1);
      return [
        Math.round(Math.round(rgb[0] / step) * step),
        Math.round(Math.round(rgb[1] / step) * step),
        Math.round(Math.round(rgb[2] / step) * step),
      ];
    }
    return rgb;
  }

  renderFrame() {
    const p = this.params;
    const { cols, rows, cw } = this;
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const time = (performance.now() - this.t0) / 1000;

    this.drawSample();
    const data = this.sctx.getImageData(0, 0, cols, rows).data;

    const gs = getGlyphSet(p.glyphSet);
    const words = (p.customText || "").replace(/\s+/g, " ").trim();
    const wordChars = words.length ? Array.from(words) : ["·"];
    const useWords = gs.usesCustom;
    const ramp = gs.ramp || "";
    const rampLen = ramp.length;

    // background wipe
    ctx.fillStyle = p.bgOn ? p.bgColor : "#000000";
    ctx.fillRect(0, 0, W, H);

    const fontPx = cw * 1.02;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.font = `${fontPx.toFixed(1)}px "Courier New", ui-monospace, monospace`;

    const inkFixed = p.inkMode === "fixed" ? hexToRgb(p.inkColor) : null;
    const drift = Math.floor(time * p.flow * 6);
    const glowPx = p.glow * cw * 0.9;

    for (let y = 0; y < rows; y++) {
      const wordRowOffset = drift + y * 3;
      for (let x = 0; x < cols; x++) {
        const idx = (y * cols + x) * 4;
        let [r, g, b] = this.adjust(data[idx], data[idx + 1], data[idx + 2]);
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255; // 0..1
        // saturation estimate
        const mx = Math.max(r, g, b);
        const mn = Math.min(r, g, b);
        const sat = mx <= 0 ? 0 : (mx - mn) / mx;

        // jitter / sparkle
        let jx = 0;
        let boost = 0;
        if (p.jitter > 0) {
          const h = hash(x * 92821 + y * 68917 + Math.floor(time * 12));
          if (h < p.jitter * 0.09) {
            jx = ((h * 1e6) % 1) * cw * 2 * p.jitter - cw * p.jitter;
            boost = 0.5;
          }
        }

        const [qr, qg, qb] = this.quantize([r, g, b]);

        const isBlock =
          p.mode === "block" ||
          (p.mode === "mix" && sat >= p.blockThreshold);

        const px = x * cw + jx;
        const py = y * cw;

        if (isBlock) {
          ctx.globalAlpha = 1;
          ctx.fillStyle = `rgb(${qr},${qg},${qb})`;
          ctx.fillRect(Math.round(px), Math.round(py), Math.ceil(cw) + 1, Math.ceil(cw) + 1);
          continue;
        }

        // text tile
        if (p.bgOn) {
          // subtle darkened tile bg from cell color for depth
          ctx.globalAlpha = 0.22;
          ctx.fillStyle = `rgb(${qr},${qg},${qb})`;
          ctx.fillRect(Math.round(px), Math.round(py), Math.ceil(cw) + 1, Math.ceil(cw) + 1);
        }

        let ch: string;
        if (useWords) {
          ch = wordChars[(x + wordRowOffset) % wordChars.length];
          if (ch === " ") ch = "·";
        } else {
          let bi = Math.floor((1 - lum) * (rampLen - 1)); // brightest -> dense(idx0)
          bi = Math.min(rampLen - 1, Math.max(0, (rampLen - 1) - bi));
          ch = ramp[bi] || " ";
        }
        if (ch === " ") {
          ctx.globalAlpha = 1;
          continue;
        }

        const ink = inkFixed || [qr, qg, qb];
        let a = p.depth > 0 ? 0.28 + (1 - p.depth) * 0.72 + lum * p.depth * 0.72 : 1;
        a = Math.min(1, a + boost);
        ctx.globalAlpha = a;
        ctx.fillStyle = `rgb(${ink[0]},${ink[1]},${ink[2]})`;
        if (glowPx > 0.2) {
          ctx.shadowColor = ctx.fillStyle as string;
          ctx.shadowBlur = glowPx;
        } else {
          ctx.shadowBlur = 0;
        }
        ctx.fillText(ch, px + cw / 2, py + cw / 2 + cw * 0.02);
      }
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;

    if (p.scanlines) {
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = "#000000";
      const step = Math.max(2, Math.round(cw / 2));
      for (let y = 0; y < H; y += step * 2) {
        ctx.fillRect(0, y, W, step);
      }
      ctx.globalAlpha = 1;
    }
  }

  private loop = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const interval = 1000 / Math.max(1, this.params.fps);
    if (now - this.lastFrame < interval) return;
    const dt = now - this.lastFrame;
    this.lastFrame = now;
    this.renderFrame();
    // fps meter
    if (this.onFps) {
      this.fpsAcc += 1000 / Math.max(1, dt);
      this.fpsCount++;
      if (now - this.fpsLast > 500) {
        this.onFps(Math.round(this.fpsAcc / this.fpsCount));
        this.fpsAcc = 0;
        this.fpsCount = 0;
        this.fpsLast = now;
      }
    }
  };

  start() {
    if (this.running) return;
    this.running = true;
    this.lastFrame = 0;
    this.fpsLast = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  snapshot(): string {
    this.renderFrame();
    return this.canvas.toDataURL("image/png");
  }
}

function clamp8(v: number) {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function hash(n: number): number {
  let x = Math.sin(n) * 43758.5453;
  return x - Math.floor(x);
}
