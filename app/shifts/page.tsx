"use client";

import { useEffect, useState } from "react";
import { formatDateLabel, todayISO } from "@/lib/date";
import { formatHours, formatMoney, shiftHours, shiftPay } from "@/lib/pay";
import { deleteShift, getSettings, getShifts, updateShift } from "@/lib/storage";
import type { Settings, Shift } from "@/lib/types";

export default function ShiftsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);

  useEffect(() => {
    setSettings(getSettings());
    setShifts(getShifts());
  }, []);

  function refresh() {
    setShifts(getShifts());
  }

  function bank(id: string) {
    updateShift(id, { status: "banked", bankedAt: new Date().toISOString() });
    refresh();
  }

  function remove(id: string) {
    if (confirm("Remove this shift?")) {
      deleteShift(id);
      refresh();
    }
  }

  if (!settings) return null;

  const today = todayISO();
  const pending = shifts.filter((s) => s.status === "pending").sort((a, b) => a.date.localeCompare(b.date));
  const needsBanking = pending.filter((s) => s.date <= today);
  const upcoming = pending.filter((s) => s.date > today);
  const banked = shifts
    .filter((s) => s.status === "banked")
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 10);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Your shifts</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Tap &quot;Bank it&quot; once a shift is finished to add it to your owed total.
        </p>
      </header>

      <ShiftSection
        title="Ready to bank"
        emptyText="Nothing to bank right now."
        shifts={needsBanking}
        settings={settings}
        onBank={bank}
        onRemove={remove}
      />

      <ShiftSection
        title="Upcoming"
        emptyText="No upcoming shifts. Upload a rota photo to add some."
        shifts={upcoming}
        settings={settings}
        onBank={bank}
        onRemove={remove}
      />

      {banked.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold text-zinc-700 dark:text-zinc-300">Recently banked</h2>
          <ul className="flex flex-col gap-2">
            {banked.map((shift) => (
              <li
                key={shift.id}
                className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm dark:border-zinc-800 dark:bg-zinc-900/50"
              >
                <div>
                  <p className="font-medium">{formatDateLabel(shift.date)}</p>
                  <p className="text-zinc-500 dark:text-zinc-400">
                    {shift.start} – {shift.end}
                  </p>
                </div>
                <div className="text-right text-zinc-500 dark:text-zinc-400">
                  <p>{formatMoney(shiftPay(shift, settings.hourlyRate))}</p>
                  <p>{shift.payoutId ? "Paid" : "Banked"}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function ShiftSection({
  title,
  emptyText,
  shifts,
  settings,
  onBank,
  onRemove,
}: {
  title: string;
  emptyText: string;
  shifts: Shift[];
  settings: Settings;
  onBank: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">{title}</h2>
      {shifts.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-300 p-3 text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
          {emptyText}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {shifts.map((shift) => (
            <li
              key={shift.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div>
                <p className="font-medium">{formatDateLabel(shift.date)}</p>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {shift.start} – {shift.end} · {formatHours(shiftHours(shift))} ·{" "}
                  {formatMoney(shiftPay(shift, settings.hourlyRate))}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  onClick={() => onBank(shift.id)}
                  className="rounded-full bg-teal-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-700"
                >
                  Bank it
                </button>
                <button
                  onClick={() => onRemove(shift.id)}
                  aria-label="Remove shift"
                  className="rounded-full px-2 py-1.5 text-sm text-zinc-400 hover:text-red-500"
                >
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
