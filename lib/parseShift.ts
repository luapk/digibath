export type ParsedCell =
  | { kind: "shift"; start: string; end: string; inferredEnd: boolean }
  | { kind: "off" }
  | { kind: "unrecognized"; raw: string };

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

function normalizeTime(h: string, m: string): string {
  const hour = Math.min(23, parseInt(h, 10) || 0);
  const min = Math.min(59, parseInt(m, 10) || 0);
  return `${pad(hour)}:${pad(min)}`;
}

const OFF_PATTERN = /^(off|hol(iday)?|-|n\/a)\.?$/i;
const SHIFT_PATTERN = /^(\d{1,2})[:.](\d{2})\s*[-–—]\s*(?:(\d{1,2})[:.](\d{2})|cl(?:ose)?d?)$/i;

/** Interprets a single rota cell's raw text, e.g. "17:00 - cl" or "off". */
export function parseRotaCell(raw: string, defaultCloseTime: string): ParsedCell {
  const text = raw.trim();
  if (!text) return { kind: "off" };
  if (OFF_PATTERN.test(text)) return { kind: "off" };

  const match = text.match(SHIFT_PATTERN);
  if (match) {
    const [, sh, sm, eh, em] = match;
    const start = normalizeTime(sh, sm);
    if (eh && em) {
      return { kind: "shift", start, end: normalizeTime(eh, em), inferredEnd: false };
    }
    return { kind: "shift", start, end: defaultCloseTime, inferredEnd: true };
  }

  return { kind: "unrecognized", raw: text };
}
