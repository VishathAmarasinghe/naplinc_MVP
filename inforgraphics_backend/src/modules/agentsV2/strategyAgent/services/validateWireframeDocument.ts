const FORBIDDEN_HTML = /<script\b|<iframe\b|javascript:|on\w+\s*=/i;

export function validateWireframeHtml(html: string): string[] {
  const errors: string[] = [];
  if (FORBIDDEN_HTML.test(html)) {
    errors.push("Wireframe HTML must not include script, iframe, or inline event handlers.");
  }
  if (!html.includes("wireframe-root")) {
    errors.push('Wireframe HTML must include a root element with class "wireframe-root".');
  }
  if (/<html\b|<body\b|<head\b/i.test(html)) {
    errors.push("Wireframe HTML must be a fragment only (no html/head/body tags).");
  }
  return errors;
}

export function validateWireframeCss(css: string): string[] {
  const errors: string[] = [];
  if (FORBIDDEN_HTML.test(css)) {
    errors.push("Wireframe CSS contains forbidden content.");
  }
  if (!css.includes("wireframe-root")) {
    errors.push('Wireframe CSS should style ".wireframe-root" to fill the canvas.');
  }
  return errors;
}
