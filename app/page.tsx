"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatDateLabel, todayISO } from "@/lib/date";
import { formatHours, formatMoney, shiftHours, shiftPay, totalOwed } from "@/lib/pay";
import { getSettings, getShifts } from "@/lib/storage";
import type { Settings, Shift } from "@/lib/types";

export default function Home() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);

  useEffect(() => {
    setSettings(getSettings());
    setShifts(getShifts());
  }, []);

  if (!settings) return null;

  const owed = totalOwed(shifts, settings.hourlyRate);
  const today = todayISO();

  const upcoming = shifts
    .filter((s) => s.status === "pending" && s.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);

  const needsBanking = shifts
    .filter((s) => s.status === "pending" && s.date < today)
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Hi {settings.name} 👋</p>
        <h1 className="text-2xl font-semibold tracking-tight">Shift Bank</h1>
      </header>

      <section className="rounded-2xl bg-teal-600 p-5 text-white shadow-sm">
        <p className="text-sm text-teal-100">You&apos;re owed</p>
        <p className="text-4xl font-bold tracking-tight">{formatMoney(owed)}</p>
        <div className="mt-3 flex gap-2">
          <Link
            href="/history"
            className="rounded-full bg-white/15 px-3 py-1.5 text-sm font-medium hover:bg-white/25"
          >
            View history
          </Link>
        </div>
      </section>

      {needsBanking.length > 0 && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-950">
          <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
            {needsBanking.length} past shift{needsBanking.length > 1 ? "s" : ""} not banked yet
          </p>
          <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">
            Worked these already? Bank them so they&apos;re counted.
          </p>
          <Link
            href="/shifts"
            className="mt-2 inline-block rounded-full bg-amber-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-700"
          >
            Go bank shifts
          </Link>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Upcoming shifts</h2>
          <Link href="/shifts" className="text-sm font-medium text-teal-600 dark:text-teal-400">
            See all
          </Link>
        </div>

        {upcoming.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 p-4 text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
            No upcoming shifts yet.{" "}
            <Link href="/upload" className="font-medium text-teal-600 underline dark:text-teal-400">
              Upload a photo of your rota
            </Link>{" "}
            to add this week.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {upcoming.map((shift) => (
              <li
                key={shift.id}
                className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div>
                  <p className="font-medium">{formatDateLabel(shift.date)}</p>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    {shift.start} – {shift.end}
                  </p>
                </div>
                <div className="text-right text-sm text-zinc-500 dark:text-zinc-400">
                  <p>{formatHours(shiftHours(shift))}</p>
                  <p>{formatMoney(shiftPay(shift, settings.hourlyRate))}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Link
        href="/upload"
        className="rounded-2xl border-2 border-dashed border-teal-400 p-4 text-center font-medium text-teal-700 hover:bg-teal-50 dark:border-teal-700 dark:text-teal-300 dark:hover:bg-teal-950"
      >
        📷 Upload this week&apos;s rota
      </Link>
    </div>
  );
}
