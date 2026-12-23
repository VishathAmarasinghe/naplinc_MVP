import type { HeaderSlotKey, HeaderSlotPayload } from "./types";
import generatedSampleSlots from "./generatedSampleSlots.json";

/** Default slot content for gallery previews and dev testing. */
export const HEADER_TEMPLATE_SAMPLE_SLOTS: Record<string, HeaderSlotPayload> =
  generatedSampleSlots as Record<string, HeaderSlotPayload>;

export function getSampleSlotsForTemplate(
  templateId: string,
  required: HeaderSlotKey[],
  optional: HeaderSlotKey[] = []
): HeaderSlotPayload {
  const preset = HEADER_TEMPLATE_SAMPLE_SLOTS[templateId] ?? {};
  const keys = [...required, ...optional];
  const result: HeaderSlotPayload = { ...preset };

  for (const key of keys) {
    if (result[key]?.trim()) continue;
    result[key] = fallbackSlotValue(key);
  }

  return result;
}

function fallbackSlotValue(key: HeaderSlotKey): string {
  const fallbacks: Record<HeaderSlotKey, string> = {
    title: "Your Headline Here",
    subtitle: "Supporting subtitle text",
    category: "MARKETING",
    author: "By Jane Doe",
    icon: "🚀",
    logo: "N",
    highlight: "HIGHLIGHT",
    lead: "The future of",
    trail: "starts here",
    number: "5",
    badge: "#01",
    metric: "327%",
    metricFrom: "0",
    metricTo: "10K",
    label: "Growth",
    keyword1: "CREATE",
    keyword2: "GROW",
    keyword3: "MONETIZE",
    left: "Good Content",
    right: "Great Content",
    vs: "vs",
    year: "2026",
    timelineFrom: "2024",
    timelineTo: "2026",
    reportLabel: "REPORT",
    arrow: "→",
    caseLabel: "CASE STUDY",
  };
  return fallbacks[key] ?? key;
}
