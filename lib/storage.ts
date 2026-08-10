import type { Payout, Settings, Shift } from "./types";

const KEYS = {
  settings: "digibath:settings",
  shifts: "digibath:shifts",
  payouts: "digibath:payouts",
} as const;

export const DEFAULT_SETTINGS: Settings = {
  name: "Rejina",
  hourlyRate: 11.5,
  defaultCloseTime: "22:00",
};

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function write<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function getSettings(): Settings {
  return { ...DEFAULT_SETTINGS, ...read<Partial<Settings>>(KEYS.settings, {}) };
}

export function saveSettings(settings: Settings) {
  write(KEYS.settings, settings);
}

export function getShifts(): Shift[] {
  return read<Shift[]>(KEYS.shifts, []);
}

export function saveShifts(shifts: Shift[]) {
  write(KEYS.shifts, shifts);
}

export function addShifts(newShifts: Shift[]) {
  const existing = getShifts();
  saveShifts([...existing, ...newShifts]);
}

export function updateShift(id: string, patch: Partial<Shift>) {
  const shifts = getShifts().map((s) => (s.id === id ? { ...s, ...patch } : s));
  saveShifts(shifts);
}

export function deleteShift(id: string) {
  saveShifts(getShifts().filter((s) => s.id !== id));
}

export function getPayouts(): Payout[] {
  return read<Payout[]>(KEYS.payouts, []);
}

export function savePayouts(payouts: Payout[]) {
  write(KEYS.payouts, payouts);
}

export function addPayout(payout: Payout) {
  savePayouts([...getPayouts(), payout]);
}

export function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
