"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CellEngine, CellParams, DEFAULT_PARAMS } from "@/lib/engine";
import { PALETTES } from "@/lib/palettes";
import { GLYPH_SETS, DEFAULT_WORDS } from "@/lib/glyphs";

type Preset = { name: string; patch: Partial<CellParams> };

const PRESETS: Preset[] = [
  {
    name: "Reference",
    patch: {
      palette: "blood",
      glyphSet: "words",
      customText: DEFAULT_WORDS,
      mode: "mix",
      blockThreshold: 0.36,
      cell: 16,
      contrast: 0.28,
      saturation: 1.25,
      depth: 0.7,
      jitter: 0.12,
      flow: 0.25,
      scanlines: true,
      glow: 0.12,
      inkMode: "cell",
    },
  },
  {
    name: "Terminal",
    patch: {
      palette: "amber",
      glyphSet: "ascii",
      mode: "text",
      cell: 13,
      contrast: 0.35,
      saturation: 0.6,
      depth: 0.85,
      jitter: 0.05,
      flow: 0,
      scanlines: true,
      glow: 0.25,
      inkMode: "cell",
    },
  },
  {
    name: "Neon Blocks",
    patch: {
      palette: "neon",
      glyphSet: "blocks",
      mode: "mix",
      blockThreshold: 0.3,
      cell: 18,
      contrast: 0.2,
      saturation: 1.5,
      depth: 0.55,
      jitter: 0.18,
      flow: 0.2,
      scanlines: false,
      glow: 0.35,
      inkMode: "cell",
    },
  },
  {
    name: "Mono Type",
    patch: {
      palette: "mono",
      glyphSet: "ascii",
      mode: "text",
      cell: 12,
      contrast: 0.4,
      saturation: 0,
      depth: 0.9,
      jitter: 0.04,
      flow: 0,
      scanlines: true,
      glow: 0,
      inkMode: "cell",
    },
  },
  {
    name: "Vapor Dots",
    patch: {
      palette: "vapor",
      glyphSet: "dots",
      mode: "mix",
      blockThreshold: 0.45,
      cell: 20,
      contrast: 0.15,
      saturation: 1.6,
      depth: 0.5,
      jitter: 0.1,
      flow: 0.35,
      scanlines: false,
      glow: 0.4,
      inkMode: "cell",
    },
  },
  {
    name: "Datamosh",
    patch: {
      palette: "blood",
      glyphSet: "runes",
      mode: "mix",
      blockThreshold: 0.28,
      cell: 15,
      contrast: 0.3,
      saturation: 1.3,
      depth: 0.4,
      jitter: 0.5,
      flow: 0.6,
      scanlines: true,
      glow: 0.2,
      inkMode: "cell",
      separation: 0,
    },
  },
  {
    name: "Isolate",
    patch: {
      palette: "blood",
      glyphSet: "words",
      customText: DEFAULT_WORDS,
      mode: "mix",
      blockThreshold: 0.34,
      cell: 15,
      contrast: 0.34,
      saturation: 1.45,
      depth: 0.6,
      jitter: 0.08,
      flow: 0.2,
      scanlines: true,
      glow: 0.12,
      inkMode: "cell",
      separation: 0.55,
      sepMode: "saliency",
      bgWhite: 0.92,
      centerBias: 0.4,
      feather: true,
    },
  },
  {
    name: "Motion Cut",
    patch: {
      palette: "blood",
      glyphSet: "words",
      customText: DEFAULT_WORDS,
      mode: "mix",
      blockThreshold: 0.34,
      cell: 15,
      contrast: 0.32,
      saturation: 1.4,
      depth: 0.6,
      jitter: 0.08,
      flow: 0.18,
      scanlines: true,
      glow: 0.12,
      inkMode: "cell",
      separation: 0.45,
      sepMode: "motion",
      bgWhite: 0.92,
      feather: true,
    },
  },
];

const QUALITY = [
  { name: "SD", v: 480 },
  { name: "HD", v: 720 },
  { name: "Full", v: 1080 },
];

export default function CellStudio() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const engineRef = useRef<CellEngine | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const recTimerRef = useRef<number | null>(null);

  const [params, setParams] = useState<CellParams>({ ...DEFAULT_PARAMS });
  const [hasSource, setHasSource] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [activePreset, setActivePreset] = useState<string>("Reference");
  const [recording, setRecording] = useState(false);
  const [recSecs, setRecSecs] = useState(0);
  const [fps, setFps] = useState(0);
  const [canRecord, setCanRecord] = useState(true);

  // init engine
  useEffect(() => {
    if (!canvasRef.current) return;
    const eng = new CellEngine(canvasRef.current);
    eng.onFps = setFps;
    eng.setParams(applyPreset({ ...DEFAULT_PARAMS }, PRESETS[0].patch));
    engineRef.current = eng;
    eng.start();
    setParams({ ...eng.params });
    setCanRecord(
      typeof MediaRecorder !== "undefined" &&
        !!(HTMLCanvasElement.prototype as any).captureStream
    );
    return () => eng.stop();
  }, []);

  const update = useCallback((patch: Partial<CellParams>) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.setParams(patch);
    setParams({ ...eng.params });
  }, []);

  const choosePreset = (p: Preset) => {
    setActivePreset(p.name);
    // presets that don't opt into isolation should turn it off
    update({ separation: 0, sepMode: "saliency", feather: false, ...p.patch });
  };

  // ---- source loading ----
  const loadFile = (file: File) => {
    const url = URL.createObjectURL(file);
    const v = videoRef.current!;
    v.srcObject = null;
    v.src = url;
    v.loop = true;
    v.muted = true;
    v.playsInline = true;
    v.play().catch(() => {});
    v.onloadeddata = () => {
      engineRef.current?.setSource(v);
      setHasSource(true);
    };
  };

  const openCamera = async (facing: "user" | "environment" = "environment") => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const v = videoRef.current!;
      v.src = "";
      v.srcObject = stream;
      v.muted = true;
      v.playsInline = true;
      await v.play();
      streamRef.current = stream;
      engineRef.current?.setSource(v);
      setHasSource(true);
    } catch (e) {
      alert("Camera unavailable. Load a clip instead.");
    }
  };

  // ---- export ----
  const pickMime = () => {
    const opts = [
      "video/mp4;codecs=h264",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
    ];
    for (const o of opts)
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(o))
        return o;
    return "";
  };

  const startRec = () => {
    const canvas = canvasRef.current!;
    const cap = (canvas as any).captureStream?.(Math.max(24, params.fps));
    if (!cap) {
      alert("Recording is not supported in this browser. Use Snapshot instead.");
      return;
    }
    // attach source audio if available (from a loaded file)
    const v = videoRef.current!;
    try {
      const vs = (v as any).captureStream?.();
      const track = vs?.getAudioTracks?.()[0];
      if (track && !v.muted) cap.addTrack(track);
    } catch {}
    const mime = pickMime();
    const rec = new MediaRecorder(cap, mime ? { mimeType: mime, videoBitsPerSecond: 12_000_000 } : undefined);
    chunksRef.current = [];
    rec.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mime || "video/webm" });
      const ext = (mime || "video/webm").includes("mp4") ? "mp4" : "webm";
      downloadBlob(blob, `cell-vfx-${stamp()}.${ext}`);
    };
    rec.start();
    recRef.current = rec;
    setRecording(true);
    setRecSecs(0);
    recTimerRef.current = window.setInterval(
      () => setRecSecs((s) => s + 1),
      1000
    );
  };

  const stopRec = () => {
    recRef.current?.stop();
    recRef.current = null;
    setRecording(false);
    if (recTimerRef.current) window.clearInterval(recTimerRef.current);
  };

  const snapshot = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const url = eng.snapshot();
    const a = document.createElement("a");
    a.href = url;
    a.download = `cell-vfx-${stamp()}.png`;
    a.click();
  };

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="app">
      <video ref={videoRef} className="hidden" playsInline muted />
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && loadFile(e.target.files[0])}
      />

      {/* Stage */}
      <div className="stage">
        <div className="topbar">
          <div className="brand">
            CELL<b>·</b>VFX
          </div>
          <div className="spacer" />
          <button className="iconBtn" onClick={() => openCamera("environment")}>
            ◉ Camera
          </button>
          <button
            className="iconBtn solid"
            onClick={() => fileInputRef.current?.click()}
          >
            ↑ Clip
          </button>
        </div>

        <div className="canvasWrap">
          <canvas ref={canvasRef} className="view" />
          {!hasSource && (
            <div className="emptyHint">
              <div className="big">
                Load a clip or open the camera to reinterpret it with a cell
                treatment.
              </div>
              <button
                className="iconBtn solid cta"
                onClick={() => fileInputRef.current?.click()}
              >
                ↑ Load a clip
              </button>
            </div>
          )}
          {recording && (
            <div className="recDot">
              <span className="blink" /> REC {fmtTime(recSecs)}
            </div>
          )}
          <div className="fps">{fps} fps</div>
        </div>
      </div>

      {/* Controls sheet */}
      <div className="sheet">
        <div className="grab" onClick={() => setExpanded((e) => !e)} />

        <div className="chips">
          {PRESETS.map((p) => (
            <button
              key={p.name}
              className={`chip ${activePreset === p.name ? "active" : ""}`}
              onClick={() => choosePreset(p)}
            >
              {p.name}
            </button>
          ))}
        </div>

        <div className="actions">
          {!recording ? (
            <button
              className="btn rec"
              onClick={startRec}
              disabled={!canRecord}
            >
              ● Record
            </button>
          ) : (
            <button className="btn stop" onClick={stopRec}>
              ■ Stop &amp; Save
            </button>
          )}
          <button className="btn" onClick={snapshot}>
            ▣ Snap
          </button>
          <button
            className="btn ghost"
            onClick={() => setExpanded((e) => !e)}
          >
            {expanded ? "▾" : "▴"} Tune
          </button>
        </div>

        {expanded && (
          <>
            <div className="expander">
              <span>Smart controls</span>
              <button onClick={() => update(PRESETS.find(p=>p.name===activePreset)?.patch || {})}>
                reset preset
              </button>
            </div>
            <div className="controls">
              <div className="group">
                <div className="groupTitle">Look</div>
                <div className="selWrap">
                  <div className="field">
                    <label>Palette</label>
                    <select
                      value={params.palette}
                      onChange={(e) => {
                        const pal = PALETTES.find(p=>p.key===e.target.value);
                        update({ palette: e.target.value, bgColor: pal?.bg || params.bgColor });
                      }}
                    >
                      {PALETTES.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Glyphs</label>
                    <select
                      value={params.glyphSet}
                      onChange={(e) => update({ glyphSet: e.target.value })}
                    >
                      {GLYPH_SETS.map((g) => (
                        <option key={g.key} value={g.key}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {params.glyphSet === "words" && (
                  <div className="field">
                    <label>Tile text (words wrap across cells)</label>
                    <input
                      className="textInput"
                      value={params.customText}
                      onChange={(e) => update({ customText: e.target.value })}
                      placeholder="type words to tile…"
                    />
                  </div>
                )}

                <div className="field">
                  <label>Cell mode</label>
                  <div className="segmented">
                    {(["mix", "text", "block"] as const).map((m) => (
                      <button
                        key={m}
                        className={params.mode === m ? "on" : ""}
                        onClick={() => update({ mode: m })}
                      >
                        {m === "mix" ? "Mix" : m === "text" ? "Text" : "Blocks"}
                      </button>
                    ))}
                  </div>
                </div>

                {params.mode === "mix" && (
                  <Range
                    label="Blocks ⟷ Text"
                    value={params.blockThreshold}
                    min={0}
                    max={1}
                    step={0.01}
                    fmt={(v) => `${Math.round((1 - v) * 100)}% blocks`}
                    onChange={(v) => update({ blockThreshold: v })}
                  />
                )}
              </div>

              <div className="group">
                <div className="groupTitle">Grid</div>
                <Range
                  label="Cell size"
                  value={params.cell}
                  min={6}
                  max={40}
                  step={1}
                  fmt={(v) => `${v}px`}
                  onChange={(v) => update({ cell: v })}
                />
                <div className="field">
                  <label>Resolution</label>
                  <div className="segmented">
                    {QUALITY.map((q) => (
                      <button
                        key={q.v}
                        className={params.quality === q.v ? "on" : ""}
                        onClick={() => update({ quality: q.v })}
                      >
                        {q.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label>Framing</label>
                  <div className="segmented">
                    {(["cover", "contain"] as const).map((f) => (
                      <button
                        key={f}
                        className={params.fit === f ? "on" : ""}
                        onClick={() => update({ fit: f })}
                      >
                        {f === "cover" ? "Fill 9:16" : "Fit"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="group">
                <div className="groupTitle">Image</div>
                <Range
                  label="Contrast"
                  value={params.contrast}
                  min={-0.5}
                  max={1}
                  step={0.01}
                  fmt={(v) => v.toFixed(2)}
                  onChange={(v) => update({ contrast: v })}
                />
                <Range
                  label="Brightness"
                  value={params.brightness}
                  min={-0.5}
                  max={0.5}
                  step={0.01}
                  fmt={(v) => v.toFixed(2)}
                  onChange={(v) => update({ brightness: v })}
                />
                <Range
                  label="Saturation"
                  value={params.saturation}
                  min={0}
                  max={2}
                  step={0.01}
                  fmt={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => update({ saturation: v })}
                />
                {params.palette === "original" && (
                  <Range
                    label="Posterize"
                    value={params.posterize}
                    min={0}
                    max={8}
                    step={1}
                    fmt={(v) => (v < 2 ? "off" : `${v} lvls`)}
                    onChange={(v) => update({ posterize: v })}
                  />
                )}
              </div>

              <div className="group">
                <div className="groupTitle">Subject / Background</div>
                <Range
                  label="Separation"
                  value={params.separation}
                  min={0}
                  max={1}
                  step={0.01}
                  fmt={(v) => (v <= 0 ? "off" : `${Math.round(v * 100)}%`)}
                  onChange={(v) => update({ separation: v })}
                />
                <div className="field">
                  <label>Detect subject by</label>
                  <div className="segmented">
                    {(
                      [
                        ["saliency", "Detail"],
                        ["motion", "Motion"],
                        ["both", "Both"],
                      ] as const
                    ).map(([m, lbl]) => (
                      <button
                        key={m}
                        className={params.sepMode === m ? "on" : ""}
                        onClick={() => update({ sepMode: m })}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <Range
                  label="Background whiteness"
                  value={params.bgWhite}
                  min={0}
                  max={1}
                  step={0.01}
                  fmt={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => update({ bgWhite: v })}
                />
                {params.sepMode !== "motion" && (
                  <Range
                    label="Center bias"
                    value={params.centerBias}
                    min={0}
                    max={1}
                    step={0.01}
                    fmt={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => update({ centerBias: v })}
                  />
                )}
                <div className="toggles">
                  <button
                    className={`toggle ${params.feather ? "on" : ""}`}
                    onClick={() => update({ feather: !params.feather })}
                  >
                    Feather edge <span className="pip" />
                  </button>
                </div>
                <p className="note">
                  <b>Motion</b> keeps moving areas as the coloured subject and turns
                  static areas to white cells — best for handheld clips or a still
                  camera. <b>Detail</b> uses saturation, edges &amp; centering.
                  <b> Feather</b> softens the subject/background boundary.
                </p>
              </div>

              <div className="group">
                <div className="groupTitle">Animation</div>
                <Range
                  label="Depth (subject pop)"
                  value={params.depth}
                  min={0}
                  max={1}
                  step={0.01}
                  fmt={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => update({ depth: v })}
                />
                <Range
                  label="Glitch / jitter"
                  value={params.jitter}
                  min={0}
                  max={1}
                  step={0.01}
                  fmt={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => update({ jitter: v })}
                />
                <Range
                  label="Flow drift"
                  value={params.flow}
                  min={0}
                  max={1}
                  step={0.01}
                  fmt={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => update({ flow: v })}
                />
                <Range
                  label="Glow"
                  value={params.glow}
                  min={0}
                  max={1}
                  step={0.01}
                  fmt={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => update({ glow: v })}
                />
                <Range
                  label="Render FPS"
                  value={params.fps}
                  min={12}
                  max={60}
                  step={1}
                  fmt={(v) => `${v}`}
                  onChange={(v) => update({ fps: v })}
                />
              </div>

              <div className="group">
                <div className="groupTitle">Ink &amp; toggles</div>
                <div className="field">
                  <label>Ink color</label>
                  <div className="segmented">
                    <button
                      className={params.inkMode === "cell" ? "on" : ""}
                      onClick={() => update({ inkMode: "cell" })}
                    >
                      From cell
                    </button>
                    <button
                      className={params.inkMode === "fixed" ? "on" : ""}
                      onClick={() => update({ inkMode: "fixed" })}
                    >
                      Fixed
                    </button>
                  </div>
                </div>
                {params.inkMode === "fixed" && (
                  <div className="swatches">
                    <input
                      type="color"
                      value={params.inkColor}
                      onChange={(e) => update({ inkColor: e.target.value })}
                    />
                    <span className="note">Glyph ink color</span>
                  </div>
                )}
                <div className="swatches">
                  <input
                    type="color"
                    value={params.bgColor}
                    onChange={(e) => update({ bgColor: e.target.value })}
                  />
                  <span className="note">Background</span>
                </div>
                <div className="toggles">
                  <button
                    className={`toggle ${params.bgOn ? "on" : ""}`}
                    onClick={() => update({ bgOn: !params.bgOn })}
                  >
                    Tile bg <span className="pip" />
                  </button>
                  <button
                    className={`toggle ${params.scanlines ? "on" : ""}`}
                    onClick={() => update({ scanlines: !params.scanlines })}
                  >
                    Scanlines <span className="pip" />
                  </button>
                  <button
                    className={`toggle ${params.invert ? "on" : ""}`}
                    onClick={() => update({ invert: !params.invert })}
                  >
                    Invert <span className="pip" />
                  </button>
                </div>
                <p className="note">
                  Recording captures the canvas live. On iOS, if Record is
                  unavailable use Snap for stills. Exports are {" "}
                  {canRecord ? "MP4/WebM" : "PNG"} at 9:16.
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Range(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  fmt: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="row">
      <div className="lbl">
        <b>{props.label}</b>
        <span>{props.fmt(props.value)}</span>
      </div>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(parseFloat(e.target.value))}
      />
    </div>
  );
}

function applyPreset(base: CellParams, patch: Partial<CellParams>): CellParams {
  return { ...base, ...patch };
}
function fmtTime(s: number) {
  const m = Math.floor(s / 60);
  const ss = s % 60;
  return `${m}:${ss.toString().padStart(2, "0")}`;
}
function stamp() {
  const d = new Date();
  const p = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(
    d.getHours()
  )}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
