const ROLE_LIMITS: Record<string, { min: number; max: number; base: number }> = {
  title: { min: 22, max: 56, base: 48 },
  subtitle: { min: 16, max: 32, base: 24 },
  body: { min: 12, max: 20, base: 16 },
  bullet: { min: 12, max: 18, base: 15 },
  stat: { min: 28, max: 64, base: 48 },
  stat_label: { min: 11, max: 16, base: 13 },
  icon_label: { min: 11, max: 14, base: 12 },
  default: { min: 12, max: 20, base: 16 },
};

export function scaleFontSize(text: string, role: string, maxWidth: number, maxHeight: number): number {
  const limits = ROLE_LIMITS[role] ?? ROLE_LIMITS.default;
  const len = text.length;
  let size = limits.base;

  if (len > 80) size -= 12;
  else if (len > 50) size -= 8;
  else if (len > 30) size -= 4;

  const widthFactor = Math.min(1, maxWidth / 400);
  size = Math.round(size * widthFactor);

  return Math.max(limits.min, Math.min(limits.max, size));
}

export function truncateText(text: string, maxChars: number): { text: string; truncated: boolean } {
  if (text.length <= maxChars) return { text, truncated: false };
  return { text: `${text.slice(0, maxChars - 1)}…`, truncated: true };
}
