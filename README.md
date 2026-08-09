# Cell VFX Studio

Reinterpret video clips with a **cell / text‑tile treatment** — the mosaic-of-glyphs
look where vivid areas of the frame become solid quantized colour blocks and flatter
areas turn into colour-tinted text tiles (words, ASCII, blocks…), posterized to a
tight palette with a glitchy, scanline feel.

Built as a mobile-first, **9:16** web app that runs entirely in the browser
(Next.js + Canvas), with live smart controls and one-tap export. Deploys to Vercel.

<p align="center"><em>Load a clip → tune → Record / Snap.</em></p>

## Features

- **Real-time cell engine** — samples each frame into a grid, quantizes to a palette,
  and renders every cell as either a **solid block** (mosaic) or a **glyph tile**.
- **Smart controls** that adapt the animation live:
  - **Cell mode** — Mix / Text / Blocks, with a single `Blocks ⟷ Text` slider that
    decides how much of the frame is solid colour vs. text (driven by saturation, so
    a red dress stays blocky while flat backgrounds turn to type — like the reference).
  - **Palettes** — Blood (reference), Mono, Terminal, Amber CRT, Neon, Vapor, Ice, or
    Original with adjustable **posterize**.
  - **Glyphs** — ASCII, Blocks, Dots, Binary, Hatch, Runes, or **Words**: type your own
    text (defaults to the reference’s Arabic tile-words) and it wraps across cells.
  - **Subject / Background** — isolate the subject so the background turns to
    white text cells for strong colour contrast. Detect the subject by **Detail**
    (saturation + edges + centering), **Motion** (moving areas stay coloured,
    static areas go white — great for handheld clips or a fixed camera), or
    **Both**. Controls: Separation, Background whiteness, Center bias, and a
    **Feather** toggle to soften the subject/background boundary.
  - **Grid** — cell size, resolution (SD/HD/Full), and 9:16 framing (Fill / Fit).
  - **Image** — contrast, brightness, saturation, invert.
  - **Animation** — depth (subject pop), glitch/jitter, flow drift, glow, render FPS.
  - **Ink** — glyph colour from the cell or a fixed colour; background colour; scanlines.
- **Presets** — Reference, Terminal, Neon Blocks, Mono Type, Vapor Dots, Datamosh,
  Isolate, Motion Cut.
- **Export**
  - **Record** the live canvas to **MP4/WebM** (with source audio when available).
  - **Snap** a full-resolution **PNG** still.
- **Sources** — load a video file or use the device **camera** (front/back).
- **Mobile-first** — full-screen portrait stage, bottom-sheet controls, safe-area aware,
  no pinch-zoom jitter.

## Run locally

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start   # production
```

## Deploy to Vercel

This is a standard Next.js app — import the repo in Vercel (or `vercel` CLI) and deploy.
No environment variables or backend required; all processing is client-side.

## How it works

`lib/engine.ts` holds the `CellEngine`:

1. The source frame is drawn into a tiny `cols × rows` canvas (the browser’s downscale
   averages each cell’s colour).
2. Each cell is colour-adjusted (contrast/brightness/saturation/invert), then quantized
   to the active palette (or posterized).
3. Cells above the saturation threshold render as **solid blocks**; the rest render a
   **glyph** whose character comes from a luminance ramp (or your words) and whose ink
   and alpha come from the cell — brighter cells pop, giving depth.
4. Optional jitter, flow drift, glow and scanlines add motion and grain.

The render loop is throttled to the chosen FPS to save battery, and `captureStream()` +
`MediaRecorder` power the export.

## Notes

- Recording uses `MediaRecorder`; browsers vary in codecs (MP4 vs WebM) — the app picks a
  supported one automatically. On some iOS versions recording may be unavailable; use
  **Snap** for stills there.
- Nothing is uploaded — clips are processed locally in the browser.
