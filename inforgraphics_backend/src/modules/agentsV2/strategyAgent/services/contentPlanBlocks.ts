import type { ContentPlanSection } from "../../../agents/contentStrategist/schemas/contentPlan.schema";
import type { SemanticSection } from "../../shared/contracts/semanticLayoutSpec.schema";

type SemanticBlock = SemanticSection["blocks"][number];

/** Extract semantic blocks from a ContentPlan section (shared by legacy + blueprint bridge). */
export function contentToBlocksFromSection(
  section: ContentPlanSection
): SemanticBlock[] {
  const blocks: SemanticBlock[] = [];
  const c = section.content;
  const purpose = section.purpose;

  const pushText = (
    role: "title" | "subtitle" | "body" | "stat" | "label" | "caption",
    content: string
  ) => {
    if (!content.trim()) return;
    blocks.push({
      type: "text",
      role,
      content: content.trim(),
      blockPurpose: purpose,
    });
  };

  if (typeof c.title === "string") pushText("title", c.title);
  if (typeof c.subtitle === "string") pushText("subtitle", c.subtitle);
  if (typeof c.cta === "string") pushText("label", c.cta);
  if (typeof c.headline === "string") pushText("title", c.headline);

  if (Array.isArray(c.paragraphs)) {
    for (const p of c.paragraphs) {
      if (typeof p === "string") pushText("body", p);
    }
  }
  if (typeof c.body === "string") pushText("body", c.body);

  const columnHeading = (rec: Record<string, unknown>, fallback: string) => {
    if (typeof rec.title === "string") return rec.title;
    if (typeof rec.label === "string") return rec.label;
    if (typeof rec.headerLabel === "string") return rec.headerLabel;
    return fallback;
  };

  for (const colKey of ["leftColumn", "rightColumn"] as const) {
    const col = c[colKey];
    if (col && typeof col === "object") {
      const rec = col as Record<string, unknown>;
      pushText("title", columnHeading(rec, colKey === "leftColumn" ? "Left" : "Right"));
      if (Array.isArray(rec.items)) {
        for (const item of rec.items) {
          if (typeof item === "string" && item.trim()) {
            blocks.push({
              type: "list_item",
              content: item.trim().slice(0, 280),
              blockPurpose: purpose,
            });
          } else if (item && typeof item === "object") {
            const row = item as Record<string, unknown>;
            const line = [row.title, row.description, row.text]
              .filter((x) => typeof x === "string")
              .join(" — ");
            if (line.trim()) {
              blocks.push({
                type: "list_item",
                content: line.trim().slice(0, 280),
                blockPurpose: purpose,
              });
            }
          }
        }
      }
    }
  }

  if (Array.isArray(c.items)) {
    for (const item of c.items) {
      if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        const line = [rec.title, rec.description, rec.label, rec.text]
          .filter((x) => typeof x === "string")
          .join(" — ");
        if (line) {
          blocks.push({
            type: "list_item",
            content: line.slice(0, 280),
            blockPurpose: purpose,
          });
        }
      }
    }
  }

  if (Array.isArray(c.stats)) {
    for (const stat of c.stats) {
      if (stat && typeof stat === "object") {
        const rec = stat as Record<string, unknown>;
        blocks.push({
          type: "kpi",
          value: String(rec.value ?? rec.stat ?? "—").slice(0, 8),
          label: String(rec.label ?? rec.title ?? "Metric").slice(0, 28),
          blockPurpose: purpose,
        });
      }
    }
  }

  if (blocks.length === 0) {
    blocks.push({
      type: "text",
      role: "body",
      content: JSON.stringify(c).slice(0, 400),
      blockPurpose: purpose,
    });
  }

  return blocks;
}
