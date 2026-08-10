export type Settings = {
  name: string;
  hourlyRate: number;
  defaultCloseTime: string; // "HH:mm", used when a shift ends with "cl" (close) and no time is given
};

export type ShiftStatus = "pending" | "banked";

export type Shift = {
  id: string;
  date: string; // "YYYY-MM-DD"
  start: string; // "HH:mm"
  end: string; // "HH:mm"
  rawLabel: string; // original text parsed from the rota, e.g. "17:00 - cl"
  status: ShiftStatus;
  bankedAt?: string; // ISO timestamp
  payoutId?: string;
};

export type Payout = {
  id: string;
  date: string; // ISO timestamp
  amount: number;
  shiftIds: string[];
};

export type ParsedRota = {
  matchedName: string | null;
  cells: string[];
  columnHeaders: string[];
};
