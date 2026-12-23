import type { SvgDiagramSlotPayload } from "./types";
import generatedSamples from "./generatedSampleSlots.json";

const GENERATED = generatedSamples as Record<string, SvgDiagramSlotPayload>;

const PILOT_DEFAULT: SvgDiagramSlotPayload = {
  title: "How AI Streamlines Creative Execution",
  placeholders: {
    step_text_1: "Automate Iterations",
    step_text_2: "Generate Concepts",
    step_text_3: "Smart Suggestions",
  },
  icons: {
    icon_1: "🔄",
    icon_2: "✨",
    icon_3: "🧠",
  },
};

export function getSampleSlotsForSvgDiagram(
  templateId: string,
  placeholderKeys: string[] = []
): SvgDiagramSlotPayload {
  const base = GENERATED[templateId] ?? PILOT_DEFAULT;
  const placeholders = { ...base.placeholders };
  const icons = { ...(base.icons ?? {}) };

  for (const key of placeholderKeys) {
    if (key.startsWith("icon_")) {
      if (!icons[key] && !placeholders[key]) {
        icons[key] = ["🔄", "✨", "🧠", "📈", "🎯"][
          (parseInt(key.replace(/\D/g, ""), 10) - 1) % 5
        ] ?? "●";
      }
    } else if (!placeholders[key]) {
      if (key.includes("title")) {
        placeholders[key] = base.title ?? "Section Title";
      } else if (key.includes("text") || key.startsWith("step_")) {
        const n = key.match(/\d+/)?.[0] ?? "1";
        placeholders[key] = `Step ${n} description`;
      } else {
        placeholders[key] = `Sample ${key}`;
      }
    }
  }

  return {
    title: base.title,
    subtitle: base.subtitle,
    placeholders,
    icons: Object.keys(icons).length ? icons : undefined,
  };
}
