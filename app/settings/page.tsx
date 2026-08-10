"use client";

import { useEffect, useState } from "react";
import { getSettings, saveSettings } from "@/lib/storage";
import type { Settings } from "@/lib/types";

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSettings(getSettings());
  }, []);

  if (!settings) return null;

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    saveSettings(settings);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          These control how your rota photos are read and how pay is calculated.
        </p>
      </header>

      <form onSubmit={handleSave} className="flex flex-col gap-5">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Your name on the rota</span>
          <input
            type="text"
            value={settings.name}
            onChange={(e) => setSettings({ ...settings, name: e.target.value })}
            className="rounded-xl border border-zinc-300 bg-white px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-900"
            required
          />
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Used to find your row when a rota photo is uploaded.
          </span>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Hourly rate (£)</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={settings.hourlyRate}
            onChange={(e) => setSettings({ ...settings, hourlyRate: parseFloat(e.target.value) || 0 })}
            className="rounded-xl border border-zinc-300 bg-white px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-900"
            required
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Default closing time</span>
          <input
            type="time"
            value={settings.defaultCloseTime}
            onChange={(e) => setSettings({ ...settings, defaultCloseTime: e.target.value })}
            className="rounded-xl border border-zinc-300 bg-white px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-900"
            required
          />
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Used when the rota just says &quot;cl&quot; (close) without an exact time. You can still
            edit any individual shift when reviewing an upload.
          </span>
        </label>

        <button
          type="submit"
          className="rounded-full bg-teal-600 px-4 py-2.5 font-medium text-white hover:bg-teal-700"
        >
          {saved ? "Saved ✓" : "Save settings"}
        </button>
      </form>
    </div>
  );
}
