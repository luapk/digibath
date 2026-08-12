"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { addDays, mondayOfWeek } from "@/lib/date";
import { compressImageToBase64 } from "@/lib/image";
import { parseRotaCell } from "@/lib/parseShift";
import { getSettings, getShifts, makeId, saveShifts } from "@/lib/storage";
import type { Settings, Shift } from "@/lib/types";

type Row = {
  date: string;
  raw: string;
  include: boolean;
  start: string;
  end: string;
  inferredEnd: boolean;
  needsReview: boolean;
};

type Stage = "idle" | "working" | "review" | "error";

export default function UploadPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [stage, setStage] = useState<Stage>("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [weekStart, setWeekStart] = useState(mondayOfWeek());
  const [rows, setRows] = useState<Row[]>([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSettings(getSettings());
  }, []);

  if (!settings) return null;
  const currentSettings = settings;

  function buildRows(cells: string[], startDate: string): Row[] {
    return cells.map((raw, i) => {
      const parsed = parseRotaCell(raw, currentSettings.defaultCloseTime);
      return {
        date: addDays(startDate, i),
        raw,
        include: parsed.kind === "shift",
        start: parsed.kind === "shift" ? parsed.start : "17:00",
        end: parsed.kind === "shift" ? parsed.end : currentSettings.defaultCloseTime,
        inferredEnd: parsed.kind === "shift" ? parsed.inferredEnd : false,
        needsReview: parsed.kind === "unrecognized",
      };
    });
  }

  async function handleFile(file: File) {
    setStage("working");
    setErrorMessage("");
    try {
      const { base64, mediaType } = await compressImageToBase64(file);
      const res = await fetch("/api/parse-rota", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: base64, mediaType, name: currentSettings.name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong.");

      if (!data.cells || data.cells.length === 0) {
        setErrorMessage(
          `Couldn't find "${currentSettings.name}" on this rota. Try a clearer, straighter photo, or check the name in Settings.`,
        );
        setStage("error");
        return;
      }

      setRows(buildRows(data.cells, weekStart));
      setStage("review");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Something went wrong.");
      setStage("error");
    }
  }

  function updateRow(index: number, patch: Partial<Row>) {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  function handleWeekStartChange(newStart: string) {
    setWeekStart(newStart);
    setRows((prev) => prev.map((r, i) => ({ ...r, date: addDays(newStart, i) })));
  }

  function handleSave() {
    const toAdd: Shift[] = rows
      .filter((r) => r.include)
      .map((r) => ({
        id: makeId(),
        date: r.date,
        start: r.start,
        end: r.end,
        rawLabel: r.raw,
        status: "pending" as const,
      }));

    // Replace any existing, not-yet-banked shift on the same date rather than duplicating it.
    const replacedDates = new Set(toAdd.map((s) => s.date));
    const kept = getShifts().filter((s) => !(replacedDates.has(s.date) && s.status === "pending"));
    saveShifts([...kept, ...toAdd]);
    setSaved(true);
  }

  if (stage === "review" && !saved) {
    const includedCount = rows.filter((r) => r.include).length;
    return (
      <div className="flex flex-col gap-5">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight">Review shifts</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Check the times look right before saving — the photo can be misread.
          </p>
        </header>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Week starting (Monday)</span>
          <input
            type="date"
            value={weekStart}
            onChange={(e) => handleWeekStartChange(e.target.value)}
            className="rounded-xl border border-zinc-300 bg-white px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-900"
          />
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            If the days below look off by one, adjust this date.
          </span>
        </label>

        <ul className="flex flex-col gap-3">
          {rows.map((row, i) => (
            <li
              key={i}
              className={`rounded-xl border p-3 ${
                row.needsReview
                  ? "border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950"
                  : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={row.include}
                    onChange={(e) => updateRow(i, { include: e.target.checked })}
                    className="h-4 w-4"
                  />
                  {new Date(row.date).toLocaleDateString("en-GB", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })}
                </label>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">&quot;{row.raw || "—"}&quot;</span>
              </div>

              {row.include && (
                <div className="mt-2 flex items-center gap-2 pl-6">
                  <input
                    type="time"
                    value={row.start}
                    onChange={(e) => updateRow(i, { start: e.target.value })}
                    className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                  />
                  <span className="text-zinc-400">–</span>
                  <input
                    type="time"
                    value={row.end}
                    onChange={(e) => updateRow(i, { end: e.target.value, inferredEnd: false })}
                    className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                  />
                  {row.inferredEnd && (
                    <span className="text-xs text-amber-600 dark:text-amber-400">close time guessed</span>
                  )}
                </div>
              )}
              {row.needsReview && (
                <p className="mt-1 pl-6 text-xs text-amber-700 dark:text-amber-300">
                  Couldn&apos;t read this one — check the box and set times manually if you worked this day.
                </p>
              )}
            </li>
          ))}
        </ul>

        <button
          onClick={handleSave}
          className="rounded-full bg-teal-600 px-4 py-3 font-medium text-white hover:bg-teal-700"
        >
          Save {includedCount} shift{includedCount === 1 ? "" : "s"} to my rota
        </button>
        <button
          onClick={() => {
            setStage("idle");
            setRows([]);
          }}
          className="text-sm font-medium text-zinc-500 dark:text-zinc-400"
        >
          Start over
        </button>
      </div>
    );
  }

  if (saved) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="text-4xl">✅</p>
        <h1 className="text-xl font-semibold">Shifts saved</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Your rota has been updated.</p>
        <Link href="/" className="rounded-full bg-teal-600 px-4 py-2.5 font-medium text-white hover:bg-teal-700">
          Back to home
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Upload rota</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Take a photo of the weekly rota and we&apos;ll pull out {settings.name}&apos;s shifts.
        </p>
      </header>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
      />

      {stage === "working" ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-teal-400 p-10 text-center dark:border-teal-700">
          <p className="animate-pulse text-3xl">🔎</p>
          <p className="font-medium text-teal-700 dark:text-teal-300">Reading the rota…</p>
        </div>
      ) : (
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-teal-400 p-10 text-center hover:bg-teal-50 dark:border-teal-700 dark:hover:bg-teal-950"
        >
          <span className="text-3xl">📷</span>
          <span className="font-medium text-teal-700 dark:text-teal-300">Take or choose a photo</span>
        </button>
      )}

      {stage === "error" && (
        <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
          {errorMessage}
        </div>
      )}
    </div>
  );
}
