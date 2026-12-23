export type DesignValidationResult = {
  ok: boolean;
  errors: string[];
  warnings: string[];
};

export function validateDesignHtml(input: {
  html: string;
  css: string;
  widthPx?: number;
  heightPx?: number;
}): DesignValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const combined = `${input.html}\n${input.css}`.toLowerCase();

  if (!input.html.trim()) {
    errors.push("HTML body is empty.");
  }

  if (!input.css.trim() || input.css.includes("no styles extracted")) {
    errors.push("CSS is missing or empty.");
  }

  if (!combined.includes("canvas")) {
    errors.push('Missing `.canvas` root container.');
  }

  if (/<script[^>]+src\s*=\s*["']https?:/i.test(combined)) {
    errors.push("External script tags are not allowed.");
  }

  if (/<link[^>]+href\s*=\s*["']https?:/i.test(combined)) {
    errors.push("External stylesheets are not allowed.");
  }

  if (input.widthPx && input.heightPx) {
    const hasDimensions =
      combined.includes(String(input.widthPx)) ||
      combined.includes(String(input.heightPx));
    if (!hasDimensions) {
      warnings.push(
        `Canvas dimensions ${input.widthPx}×${input.heightPx} not found in CSS/HTML.`
      );
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
  };
}
