import type { StrategyAgreementSection } from "../../shared/contracts/strategyAgreement.schema";

function splitEvenly(
  bullets: string[],
  parts: number
): Array<{ bullets: string[] }> {
  if (parts <= 0) return [];
  if (!bullets.length) {
    return Array.from({ length: parts }, () => ({ bullets: [] }));
  }
  const size = Math.ceil(bullets.length / parts);
  return Array.from({ length: parts }, (_, i) => ({
    bullets: bullets.slice(i * size, (i + 1) * size),
  }));
}

/**
 * Fill missing column bullets from section-level bullets before HTML compile.
 */
export function enrichWireframeSections(
  sections: StrategyAgreementSection[]
): StrategyAgreementSection[] {
  return sections.map((section) => {
    if (
      section.layout !== "two_column" &&
      section.layout !== "three_column"
    ) {
      return section;
    }

    const colCount = section.layout === "two_column" ? 2 : 3;
    const cols = section.columns?.length
      ? [...section.columns]
      : splitEvenly(section.bullets, colCount);

    while (cols.length < colCount) {
      cols.push({ bullets: [] });
    }

    const needsBullets = cols.some((c) => !(c.bullets?.length ?? 0));
    if (!needsBullets) {
      return { ...section, columns: cols.slice(0, colCount) };
    }

    const distributed = splitEvenly(section.bullets, colCount);
    const merged = cols.slice(0, colCount).map((col, i) => ({
      label: col.label,
      bullets:
        col.bullets?.length ? col.bullets : (distributed[i]?.bullets ?? []),
    }));

    return { ...section, columns: merged };
  });
}

export function validateWireframeSectionRichness(
  sections: StrategyAgreementSection[]
): string[] {
  const errors: string[] = [];

  for (const section of sections) {
    if (section.layout === "heading") {
      if (section.bullets.length < 2) {
        errors.push(
          `Section "${section.title}" (heading) needs at least 2 concrete intro bullets.`
        );
      }
      continue;
    }

    if (section.layout === "two_column" || section.layout === "three_column") {
      const cols = section.columns ?? [];
      if (cols.length < (section.layout === "two_column" ? 2 : 3)) {
        errors.push(
          `Section "${section.title}" must include columns[] with bullets for each column.`
        );
        continue;
      }
      for (const col of cols) {
        const count = col.bullets?.length ?? 0;
        if (count < 2) {
          errors.push(
            `Section "${section.title}" column "${col.label ?? "column"}" needs at least 2 specific discussion bullets (not just a label).`
          );
        }
      }
      continue;
    }

    if (section.layout === "footer") {
      if (section.bullets.length < 2) {
        errors.push(
          `Footer "${section.title}" needs at least 2 takeaway bullets.`
        );
      }
      continue;
    }

    if (section.bullets.length < 3) {
      errors.push(
        `Section "${section.title}" needs at least 3 specific content bullets.`
      );
    }
  }

  return errors;
}
