"use client";

import { useEffect, useState } from "react";
import { formatDateLabel } from "@/lib/date";
import { formatMoney, totalOwed } from "@/lib/pay";
import { addPayout, getPayouts, getSettings, getShifts, makeId, saveShifts } from "@/lib/storage";
import type { Payout, Settings, Shift } from "@/lib/types";

export default function HistoryPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);

  useEffect(() => {
    setSettings(getSettings());
    setShifts(getShifts());
    setPayouts(getPayouts());
  }, []);

  if (!settings) return null;

  const owed = totalOwed(shifts, settings.hourlyRate);
  const unpaidBanked = shifts.filter((s) => s.status === "banked" && !s.payoutId);

  function markAsPaid() {
    if (!settings || unpaidBanked.length === 0) return;
    if (!confirm(`Mark ${formatMoney(owed)} as paid?`)) return;

    const payout: Payout = {
      id: makeId(),
      date: new Date().toISOString(),
      amount: owed,
      shiftIds: unpaidBanked.map((s) => s.id),
    };
    addPayout(payout);

    const paidIds = new Set(payout.shiftIds);
    saveShifts(getShifts().map((s) => (paidIds.has(s.id) ? { ...s, payoutId: payout.id } : s)));

    setShifts(getShifts());
    setPayouts(getPayouts());
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Money</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Track what you&apos;re owed and log when you get paid.
        </p>
      </header>

      <section className="rounded-2xl bg-teal-600 p-5 text-white shadow-sm">
        <p className="text-sm text-teal-100">Currently owed</p>
        <p className="text-3xl font-bold tracking-tight">{formatMoney(owed)}</p>
        <p className="mt-1 text-sm text-teal-100">
          from {unpaidBanked.length} banked shift{unpaidBanked.length === 1 ? "" : "s"}
        </p>
        <button
          onClick={markAsPaid}
          disabled={unpaidBanked.length === 0}
          className="mt-3 rounded-full bg-white px-4 py-2 font-medium text-teal-700 disabled:opacity-50"
        >
          Mark as paid
        </button>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Payout history</h2>
        {payouts.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 p-3 text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
            No payouts logged yet.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {[...payouts]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((payout) => (
                <li
                  key={payout.id}
                  className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div>
                    <p className="font-medium">{formatMoney(payout.amount)}</p>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      {payout.shiftIds.length} shift{payout.shiftIds.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    {formatDateLabel(payout.date.slice(0, 10))}
                  </p>
                </li>
              ))}
          </ul>
        )}
      </section>
    </div>
  );
}
