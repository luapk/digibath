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
  separation: number; // 0..1 subject isolation strength (0 = off)
  sepMode: "saliency" | "motion" | "both"; // how subject is detected
  bgWhite: number; // 0..1 how white/light background cells become
  centerBias: number; // 0..1 how much a centered position counts as "subject"
  feather: boolean; // soften the subject/background boundary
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
  separation: 0,
  sepMode: "saliency",
  bgWhite: 0.85,
  centerBias: 0.35,
  feather: false,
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
  // per-cell scratch buffers (allocated on resize)
  private aR = new Float32Array(0);
  private aG = new Float32Array(0);
  private aB = new Float32Array(0);
  private aL = new Float32Array(0); // luminance 0..1
  private aS = new Float32Array(0); // saturation 0..1
  private pL = new Float32Array(0); // previous-frame luminance (for motion)
  private mE = new Float32Array(0); // temporally-smoothed motion energy
  private aScore = new Float32Array(0); // per-cell subjectness
  private aScore2 = new Float32Array(0); // blurred scores (feather)
  private motionPrimed = false;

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
    this.motionPrimed = false;
    this.mE.fill(0);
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
    const n = cols * rows;
    this.aR = new Float32Array(n);
    this.aG = new Float32Array(n);
    this.aB = new Float32Array(n);
    this.aL = new Float32Array(n);
    this.aS = new Float32Array(n);
    this.pL = new Float32Array(n);
    this.mE = new Float32Array(n);
    this.aScore = new Float32Array(n);
    this.aScore2 = new Float32Array(n);
    this.motionPrimed = false;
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

    // ---- pass 1: adjusted colour + luminance + saturation grid (+ motion) ----
    const aR = this.aR,
      aG = this.aG,
      aB = this.aB,
      aL = this.aL,
      aS = this.aS,
      pL = this.pL,
      mE = this.mE;
    const N = cols * rows;
    const primed = this.motionPrimed;
    const mDecay = 0.9; // motion energy fades slowly so a moving subject stays lit
    for (let i = 0, q = 0; i < N; i++, q += 4) {
      const adj = this.adjust(data[q], data[q + 1], data[q + 2]);
      aR[i] = adj[0];
      aG[i] = adj[1];
      aB[i] = adj[2];
      const lum = (0.299 * adj[0] + 0.587 * adj[1] + 0.114 * adj[2]) / 255;
      aL[i] = lum;
      const mx = adj[0] > adj[1] ? (adj[0] > adj[2] ? adj[0] : adj[2]) : adj[1] > adj[2] ? adj[1] : adj[2];
      const mn = adj[0] < adj[1] ? (adj[0] < adj[2] ? adj[0] : adj[2]) : adj[1] < adj[2] ? adj[1] : adj[2];
      aS[i] = mx <= 0 ? 0 : (mx - mn) / mx;
      if (primed) {
        const d = Math.abs(lum - pL[i]);
        const decayed = mE[i] * mDecay;
        mE[i] = d > decayed ? d : decayed;
      }
      pL[i] = lum;
    }
    this.motionPrimed = true;

    // ---- subject isolation setup ----
    const doSep = p.separation > 0;
    const sepThresh = 0.1 + p.separation * 0.6; // higher separation -> more becomes background
    const invCols = cols > 1 ? 1 / (cols - 1) : 0;

    // ---- pass 1.5: per-cell subjectness score (saliency / motion / both) ----
    let scoreBuf = this.aScore;
    if (doSep) {
      const mode = p.sepMode;
      const useMotion = mode === "motion" || mode === "both";
      const useSal = mode === "saliency" || mode === "both";
      const mGain = 7;
      const aScore = this.aScore;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          let s = 0;
          if (useMotion) {
            const ms = mE[i] * mGain;
            s = ms > 1 ? 1 : ms;
          }
          if (useSal) {
            const lum = aL[i];
            let e = 0;
            if (x > 0) e += Math.abs(lum - aL[i - 1]);
            if (x < cols - 1) e += Math.abs(lum - aL[i + 1]);
            if (y > 0) e += Math.abs(lum - aL[i - cols]);
            if (y < rows - 1) e += Math.abs(lum - aL[i + cols]);
            const edgeN = e > 0.7 ? 1 : e / 0.7;
            const center = 1 - Math.abs(x * invCols - 0.5) * 2;
            const sal = clamp01(0.6 * aS[i] + 0.42 * edgeN + p.centerBias * center);
            s = mode === "both" ? (s > sal ? s : sal) : sal;
          }
          aScore[i] = s;
        }
      }
      // feather: box-blur the score grid so the boundary follows smooth contours
      if (p.feather) {
        const b2 = this.aScore2;
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            let sum = 0,
              cnt = 0;
            for (let dy = -1; dy <= 1; dy++) {
              const yy = y + dy;
              if (yy < 0 || yy >= rows) continue;
              for (let dx = -1; dx <= 1; dx++) {
                const xx = x + dx;
                if (xx < 0 || xx >= cols) continue;
                sum += aScore[yy * cols + xx];
                cnt++;
              }
            }
            b2[y * cols + x] = sum / cnt;
          }
        }
        scoreBuf = b2;
      }
    }

    // ---- pass 2: draw ----
    for (let y = 0; y < rows; y++) {
      const wordRowOffset = drift + y * 3;
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        let r = aR[i],
          g = aG[i],
          b = aB[i];
        const lum = aL[i];
        const sat = aS[i];

        const px0 = x * cw;
        const py = y * cw;

        // --- background isolation: light/white tiles with dark text ---
        let subA = 1; // subject opacity (feather blends the boundary)
        if (doSep) {
          const score = scoreBuf[i];
          let bgAmount: number;
          if (p.feather) {
            // smooth ramp centered on the threshold
            bgAmount = clamp01((sepThresh - score) / 0.14 + 0.5);
          } else {
            bgAmount = score < sepThresh ? 1 : 0;
          }
          if (bgAmount > 0) {
            const wt = p.bgWhite;
            const lr = r + (250 - r) * wt;
            const lg = g + (250 - g) * wt;
            const lb = b + (250 - b) * wt;
            ctx.shadowBlur = 0;
            const cwi = Math.ceil(cw) + 1;
            if (lum > 0.7) {
              // bright background -> solid light block
              ctx.globalAlpha = 1;
              ctx.fillStyle = `rgb(${lr | 0},${lg | 0},${lb | 0})`;
              ctx.fillRect(Math.round(px0), Math.round(py), cwi, cwi);
            } else {
              // white tile + dark glyph (high contrast vs the coloured subject)
              ctx.globalAlpha = 0.94;
              ctx.fillStyle = `rgb(${lr | 0},${lg | 0},${lb | 0})`;
              ctx.fillRect(Math.round(px0), Math.round(py), cwi, cwi);
              let bch: string;
              if (useWords) {
                bch = wordChars[(x + wordRowOffset) % wordChars.length];
                if (bch === " ") bch = "·";
              } else {
                let bi = Math.floor(lum * (rampLen - 1));
                bch = ramp[Math.min(rampLen - 1, Math.max(0, bi))] || "·";
                if (bch === " ") bch = "·";
              }
              const dk = 0.5 + 0.32 * (1 - lum);
              ctx.globalAlpha = 1;
              ctx.fillStyle = `rgb(${(lr * (1 - dk)) | 0},${(lg * (1 - dk)) | 0},${(lb * (1 - dk)) | 0})`;
              ctx.fillText(bch, px0 + cw / 2, py + cw / 2 + cw * 0.02);
            }
            if (bgAmount >= 0.999) continue;
            subA = 1 - bgAmount; // boundary: draw subject semi-transparent over white
          }
        }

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

        const px = px0 + jx;

        if (isBlock) {
          ctx.globalAlpha = subA;
          ctx.fillStyle = `rgb(${qr},${qg},${qb})`;
          ctx.fillRect(Math.round(px), Math.round(py), Math.ceil(cw) + 1, Math.ceil(cw) + 1);
          continue;
        }

        // text tile
        if (p.bgOn) {
          // subtle darkened tile bg from cell color for depth
          ctx.globalAlpha = 0.22 * subA;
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
        a = Math.min(1, a + boost) * subA;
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

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hash(n: number): number {
  let x = Math.sin(n) * 43758.5453;
  return x - Math.floor(x);
}
