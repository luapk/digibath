import type { Shift } from "./types";

/** Parses "HH:mm" into minutes since midnight. */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
}

/** Duration in hours for a shift, handling shifts that cross midnight. */
export function shiftHours(shift: Pick<Shift, "start" | "end">): number {
  const start = toMinutes(shift.start);
  let end = toMinutes(shift.end);
  if (end <= start) end += 24 * 60;
  return (end - start) / 60;
}

export function shiftPay(shift: Pick<Shift, "start" | "end">, hourlyRate: number): number {
  return shiftHours(shift) * hourlyRate;
}

/** Total owed = pay for banked shifts that haven't been included in a payout yet. */
export function totalOwed(shifts: Shift[], hourlyRate: number): number {
  return shifts
    .filter((s) => s.status === "banked" && !s.payoutId)
    .reduce((sum, s) => sum + shiftPay(s, hourlyRate), 0);
}

export function formatMoney(amount: number): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(amount);
}

export function formatHours(hours: number): string {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
