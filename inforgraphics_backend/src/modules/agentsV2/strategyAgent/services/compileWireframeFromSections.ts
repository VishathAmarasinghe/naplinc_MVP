import type { StrategyAgreementSection } from "../../shared/contracts/strategyAgreement.schema";

export const DEFAULT_WIREFRAME_CSS = `/* Compiled wireframe — fills canvas */
.wireframe-root {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 100%;
  gap: 12px;
  padding: 16px;
  box-sizing: border-box;
  font-family: system-ui, sans-serif;
  color: #000;
}
.wireframe-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
}
.block {
  background: #e0e0e0;
  border: 1px solid #767676;
  border-radius: 2px;
  padding: 12px;
  box-sizing: border-box;
}
.block-filled { text-align: left; }
.block h1 { font-size: 1.25rem; margin: 0 0 4px; font-weight: 600; }
.block h2 { font-size: 1rem; margin: 0 0 6px; font-weight: 600; }
.block h3 { font-size: 0.85rem; margin: 8px 0 4px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.02em; }
.block p { margin: 0 0 8px; font-size: 0.9rem; }
.block ul { margin: 0; padding-left: 1.2em; font-size: 0.85rem; color: #333; }
.block li { margin-bottom: 2px; }
.grid-two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; min-height: 0; }
.grid-three { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; min-height: 0; }
.grid-four { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; min-height: 0; }
.metric-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; }
.metric-cell { background: #d0d0d0; border: 1px solid #767676; padding: 8px; font-size: 0.8rem; min-height: 48px; }
.zone-top-split { flex: 0.4; min-height: 0; }
.zone-body-grid { flex: 1; min-height: 0; }
.row-flex { flex: 1; min-height: 0; }
.row-compact { flex: 0 0 auto; }
.header-block, .footer-block {
  flex-shrink: 0;
  min-height: 64px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
}
`;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderBullets(bullets: string[]): string {
  if (!bullets.length) return "";
  const items = bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("");
  return `<ul>${items}</ul>`;
}

function splitBulletsEvenly(
  bullets: string[],
  parts: number
): Array<{ bullets: string[] }> {
  if (parts <= 1) return [{ bullets }];
  const size = Math.ceil(bullets.length / parts);
  const out: Array<{ bullets: string[] }> = [];
  for (let i = 0; i < parts; i++) {
    out.push({ bullets: bullets.slice(i * size, (i + 1) * size) });
  }
  return out;
}

function flexClass(section: StrategyAgreementSection): string {
  const pct = section.heightPct;
  if (pct !== undefined && pct <= 22) return "row-compact";
  if (pct !== undefined && pct >= 38) return "row-flex";
  return "row-flex";
}

function renderColumnCell(col: { label?: string; bullets: string[] }): string {
  const heading = col.label
    ? `<h3>${escapeHtml(col.label)}</h3>`
    : "";
  return `<div class="block block-filled">${heading}${renderBullets(col.bullets)}</div>`;
}

function renderTwoColumnSection(section: StrategyAgreementSection): string {
  const flex = flexClass(section);
  const cols =
    section.columns && section.columns.length >= 2
      ? section.columns.slice(0, 2)
      : splitBulletsEvenly(section.bullets, 2);

  const titleRow = `<div class="block row-compact"><h2>${escapeHtml(section.title)}</h2></div>`;
  const grid = `<div class="grid-two ${flex}">
    ${cols.map((col) => renderColumnCell(col)).join("\n    ")}
  </div>`;
  return titleRow + grid;
}

function renderThreeColumnSection(section: StrategyAgreementSection): string {
  const flex = flexClass(section);
  const cols =
    section.columns && section.columns.length >= 3
      ? section.columns.slice(0, 3)
      : splitBulletsEvenly(section.bullets, 3);

  const titleRow = `<div class="block row-compact"><h2>${escapeHtml(section.title)}</h2></div>`;
  const grid = `<div class="grid-three ${flex}">
    ${cols.map((col) => renderColumnCell(col)).join("\n    ")}
  </div>`;
  return titleRow + grid;
}

function renderFullWidthSection(section: StrategyAgreementSection): string {
  const flex = flexClass(section);
  return `<div class="block ${flex}"><h2>${escapeHtml(section.title)}</h2>${renderBullets(section.bullets)}</div>`;
}

function renderBodySection(section: StrategyAgreementSection): string {
  switch (section.layout) {
    case "heading":
    case "footer":
      return "";
    case "two_column":
      return renderTwoColumnSection(section);
    case "three_column":
      return renderThreeColumnSection(section);
    case "full_width":
    default:
      return renderFullWidthSection(section);
  }
}

function renderHeader(section: StrategyAgreementSection): string {
  const subtitle =
    section.bullets.length === 1
      ? `<p>${escapeHtml(section.bullets[0]!)}</p>`
      : renderBullets(section.bullets);
  return `<div class="block header-block"><h1>${escapeHtml(section.title)}</h1>${subtitle}</div>`;
}

function renderFooter(section: StrategyAgreementSection): string {
  return `<div class="block footer-block"><h3>${escapeHtml(section.title)}</h3>${renderBullets(section.bullets)}</div>`;
}

/**
 * Deterministic wireframe HTML/CSS from agreement sections.
 * Sections are the source of truth — model-authored HTML is not trusted for layout.
 */
export function compileWireframeFromSections(
  sections: StrategyAgreementSection[]
): { html: string; css: string } {
  const headingIdx = sections.findIndex((s) => s.layout === "heading");
  const footerIdx = sections.findIndex((s) => s.layout === "footer");

  const heading =
    headingIdx >= 0 ? sections[headingIdx]! : sections[0]!;
  const footer = footerIdx >= 0 ? sections[footerIdx]! : undefined;

  const bodySections = sections.filter(
    (s, i) => i !== headingIdx && i !== footerIdx
  );

  const bodyHtml = bodySections.map(renderBodySection).join("\n    ");

  const html = `<div class="wireframe-root">
  ${renderHeader(heading)}
  <div class="wireframe-main">
    ${bodyHtml}
  </div>
  ${footer ? renderFooter(footer) : ""}
</div>`;

  return { html, css: DEFAULT_WIREFRAME_CSS };
}
