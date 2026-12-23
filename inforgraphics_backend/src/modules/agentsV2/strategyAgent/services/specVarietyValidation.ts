import type { SemanticLayoutSpec } from "../../shared/contracts/semanticLayoutSpec.schema";

export function validateSpecVariety(spec: SemanticLayoutSpec): string[] {
  const errors: string[] = [];
  const { archetypeId } = spec;

  const iconNames = Object.values(spec.icons).map((i) => i.name);
  const uniqueIcons = new Set(iconNames);
  if (iconNames.length >= 3 && uniqueIcons.size < 2) {
    errors.push(
      "Use different icon names per icon block (call suggest_icons with distinct queries)."
    );
  }

  if (spec.sections.length < 2) {
    errors.push("At least 2 sections required.");
  }

  const featureBlocks = spec.sections.flatMap((s) =>
    s.blocks.filter((b) => b.type === "feature")
  );
  const listBlocks = spec.sections.flatMap((s) =>
    s.blocks.filter((b) => b.type === "list_item")
  );
  const comparisonTitles = spec.sections.flatMap((s) =>
    s.blocks.filter((b) => b.type === "text" && b.role === "title")
  );

  if (archetypeId === "feature_list" && featureBlocks.length < 2) {
    errors.push("feature_list archetype needs at least 2 feature blocks across sections.");
  }

  if (archetypeId === "syllabus_breakdown" && listBlocks.length < 3) {
    errors.push("syllabus_breakdown archetype needs at least 3 list_item blocks.");
  }

  if (archetypeId === "comparison_split") {
    const comparisonReady = spec.sections.some((sec) => {
      const titles = sec.blocks.filter(
        (b) => b.type === "text" && b.role === "title"
      ).length;
      const lists = sec.blocks.filter((b) => b.type === "list_item").length;
      return titles >= 2 || lists >= 4;
    });
    if (!comparisonReady && comparisonTitles.length < 2) {
      errors.push(
        "comparison_split archetype needs at least 2 title blocks for comparison."
      );
    }
  }

  const rowSum = spec.sections.reduce((s, sec) => s + sec.rowSpanHint, 0);
  if (rowSum > 24) {
    errors.push(`Top-level rowSpanHint sum is ${rowSum}; must be ≤ 24.`);
  }

  return errors;
}
