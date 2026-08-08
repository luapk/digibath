export interface GlyphSet {
  key: string;
  name: string;
  // ordered from "dense/dark" -> "light/sparse". Brightest cells pick index 0.
  ramp: string;
  usesCustom?: boolean;
}

export const GLYPH_SETS: GlyphSet[] = [
  { key: "ascii", name: "ASCII", ramp: "@%#*+=-:. " },
  { key: "blocks", name: "Blocks", ramp: "█▓▒░ " },
  { key: "dots", name: "Dots", ramp: "●◉◍◎○· " },
  { key: "binary", name: "Binary", ramp: "01 " },
  { key: "shade", name: "Hatch", ramp: "▓▒░╱╲ " },
  { key: "runes", name: "Runes", ramp: "░■▪▫· " },
  // "words" cycles the user's custom text horizontally across cells
  { key: "words", name: "Words", ramp: "", usesCustom: true },
];

export function getGlyphSet(key: string): GlyphSet {
  return GLYPH_SETS.find((g) => g.key === key) || GLYPH_SETS[0];
}

// Default word bank inspired by the reference (Arabic tile-words). Users can replace it.
export const DEFAULT_WORDS = "دام درا منظره الفيت وجهي يا ترى شكلي أفت";
