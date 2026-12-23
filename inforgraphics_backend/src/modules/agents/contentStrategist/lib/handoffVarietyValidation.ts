import type { StrategistHandoff } from "../types";

export function validateHandoffVariety(handoff: StrategistHandoff): string[] {
  const errors: string[] = [];
  const archetypeId =
    handoff.thinkingTrace.storyStructure?.archetypeId ??
    handoff.thinkingTrace.storyStructure?.primaryPattern;

  const iconNames: string[] = [];
  const walkBlocks = (sections: StrategistHandoff["sections"]) => {
    for (const section of sections) {
      for (const block of section.blocks) {
        if (block.iconSemantic?.name) {
          iconNames.push(block.iconSemantic.name);
        }
      }
      if (section.nestedSections?.length) {
        walkBlocks(section.nestedSections);
      }
    }
  };
  walkBlocks(handoff.sections);

  const uniqueIcons = new Set(iconNames);
  if (iconNames.length >= 3 && uniqueIcons.size < 2) {
    errors.push(
      "Use different iconSemantic.name values per icon block (call suggest_icons with distinct queries)."
    );
  }

  const topLevel = handoff.sections.length;
  if (topLevel < 2) {
    errors.push("At least 2 top-level sections required.");
  }

  const archetype = String(archetypeId ?? "");
  if (archetype.includes("feature") || archetype === "feature_list") {
    const features = handoff.sections.find(
      (s) => s.sectionKey === "features" || s.id === "features"
    );
    if (!features) {
      errors.push(
        "Archetype feature_list requires a top-level features section (layoutPatternId features_row_icons)."
      );
    }
    const featureBlocks =
      features?.blocks.filter(
        (b: StrategistHandoff["sections"][number]["blocks"][number]) =>
          b.blockType === "feature_block" ||
          (b.iconSemantic && b.textRole !== "stat")
      ) ?? [];
    if (featureBlocks.length < 2) {
      errors.push("Features section needs at least 2 feature_block entries with icons.");
    }
  }

  if (archetype.includes("syllabus") || archetype === "syllabus_breakdown") {
    const syllabus = handoff.sections.find(
      (s) => s.sectionKey === "syllabus" || s.id === "syllabus"
    );
    if (!syllabus) {
      errors.push(
        "Archetype syllabus_breakdown requires a top-level syllabus section (layoutPatternId syllabus_list)."
      );
    }
    const listBlocks =
      syllabus?.blocks.filter(
        (b: StrategistHandoff["sections"][number]["blocks"][number]) =>
          b.blockType === "list_item" || b.textRole === "label"
      ) ?? [];
    if (listBlocks.length < 3) {
      errors.push("Syllabus section needs at least 3 list_item blocks from the brief bullets.");
    }
  }

  if (archetype.includes("comparison") || archetype === "comparison_split") {
    const comparison = handoff.sections.find(
      (s) => s.sectionKey === "comparison" || s.id === "comparison"
    );
    if (!comparison) {
      errors.push(
        "Archetype comparison_split requires a comparison section (layoutPatternId comparison_two_column)."
      );
    }
  }

  const rowSum = handoff.sections.reduce((s, sec) => s + sec.rowSpanHint, 0);
  if (rowSum > 24) {
    errors.push(`Top-level rowSpanHint sum is ${rowSum}; must be ≤ 24.`);
  }

  return errors;
}
