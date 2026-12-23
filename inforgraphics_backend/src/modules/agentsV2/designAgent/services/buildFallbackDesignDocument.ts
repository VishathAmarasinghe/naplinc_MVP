import type { DesignHandoff } from "./buildDesignHandoff";
import type { ExtractedDesignDocument } from "./extractDesignDocument";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderSection(section: DesignHandoff["agreementSections"][number]): string {
  const title = escapeHtml(section.title);
  if (section.columns?.length) {
    const cols = section.columns
      .map((col) => {
        const label = col.label
          ? `<h3 class="col-label">${escapeHtml(col.label)}</h3>`
          : "";
        const items = (col.bullets ?? [])
          .map((b) => `<li>${escapeHtml(b)}</li>`)
          .join("");
        return `<div class="col">${label}<ul>${items}</ul></div>`;
      })
      .join("");
    return `<section class="row"><h2>${title}</h2><div class="grid">${cols}</div></section>`;
  }

  const items = section.bullets
    .map((b) => `<li>${escapeHtml(b)}</li>`)
    .join("");
  return `<section class="row"><h2>${title}</h2><ul>${items}</ul></section>`;
}

/** Minimal styled HTML when LLM is unavailable. */
export function buildFallbackDesignDocument(
  handoff: DesignHandoff
): ExtractedDesignDocument {
  const { widthPx, heightPx } = handoff.canvas;
  const title = escapeHtml(handoff.blueprint.title);
  const sectionsHtml = handoff.agreementSections.map(renderSection).join("\n");

  const css = `
:root {
  --bg: #f8fafc;
  --primary: #1e293b;
  --accent: #2563eb;
  --muted: #64748b;
  --text: #0f172a;
}
.canvas {
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--bg);
  color: var(--text);
  font-family: system-ui, sans-serif;
  padding: 32px;
  box-sizing: border-box;
  display: grid;
  grid-template-rows: auto repeat(4, minmax(0, 1fr));
  gap: 16px;
}
.hero { font-size: 28px; font-weight: 700; color: var(--primary); }
.row h2 { font-size: 16px; margin: 0 0 8px; color: var(--primary); }
.row ul { margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.45; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.col-label { font-size: 12px; font-weight: 600; color: var(--accent); margin: 0 0 6px; }
`.trim();

  const html = `
<div class="canvas">
  <header class="hero">${title}</header>
  ${sectionsHtml}
</div>
`.trim();

  return { html, css, rawHtml: html };
}
