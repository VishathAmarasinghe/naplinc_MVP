const WEIGHT_SUFFIXES = [
  "Extra Bold",
  "Semi Bold",
  "Extra Light",
  "Black",
  "Bold",
  "Thin",
  "Light",
  "Medium",
  "Regular",
] as const;

const WEIGHT_TO_CSS: Record<string, string> = {
  Thin: "100",
  "Extra Light": "200",
  Light: "300",
  Regular: "400",
  Medium: "500",
  "Semi Bold": "600",
  Bold: "700",
  "Extra Bold": "800",
  Black: "900",
};

export function parseFontName(raw: string): { family: string; weight: string } {
  const trimmed = raw.trim();
  for (const suffix of WEIGHT_SUFFIXES) {
    if (trimmed.endsWith(` ${suffix}`)) {
      return {
        family: trimmed.slice(0, -(suffix.length + 1)).trim(),
        weight: WEIGHT_TO_CSS[suffix] ?? "400",
      };
    }
  }
  return { family: trimmed, weight: "400" };
}
