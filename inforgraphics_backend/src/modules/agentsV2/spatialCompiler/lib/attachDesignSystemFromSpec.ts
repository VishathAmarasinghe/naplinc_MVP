import type { SemanticLayoutSpec } from "../../shared/contracts/semanticLayoutSpec.schema";
import type { LayoutDocument } from "../../../agents/layoutCompiler/types";
import { getColorPresetFullById, getFontComboById } from "../../shared/catalog";

export function attachDesignSystemFromSpec(
  doc: LayoutDocument,
  spec: SemanticLayoutSpec
): LayoutDocument {
  const preset = getColorPresetFullById(spec.designIntent.colorPresetId ?? "");
  const combo = getFontComboById(spec.designIntent.fontComboId ?? "");
  const next = JSON.parse(JSON.stringify(doc)) as LayoutDocument;

  next.meta.designSystem = {
    colorPresetId: preset?.id ?? spec.designIntent.colorPresetId ?? "corporate-corporate-blue-light",
    colorPresetName: preset?.name,
    fontComboId: combo?.id ?? spec.designIntent.fontComboId ?? "modern-inter-roboto",
    fontComboLabel: combo?.label,
    colors: preset?.colors ?? {
      background: "#FFFFFF",
      surface: "#F5F5F5",
      primary: "#2563EB",
      secondary: "#64748B",
      accent: "#0EA5E9",
      textPrimary: "#0F172A",
      textSecondary: "#475569",
      border: "#E2E8F0",
      chart: ["#2563EB", "#0EA5E9", "#64748B"],
    },
    fonts: {
      headingFontFamily: combo?.headingFontFamily ?? "Inter",
      headingFontWeight: combo?.headingFontWeight ?? "700",
      bodyFontFamily: combo?.bodyFontFamily ?? "Roboto",
      bodyFontWeight: combo?.bodyFontWeight ?? "400",
    },
  };

  return next;
}
