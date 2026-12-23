import type { FooterSlotKey, FooterSlotPayload } from "./types";
import generatedSampleSlots from "./generatedSampleSlots.json";

export const FOOTER_TEMPLATE_SAMPLE_SLOTS: Record<string, FooterSlotPayload> =
  generatedSampleSlots as Record<string, FooterSlotPayload>;

export function getSampleSlotsForTemplate(
  templateId: string,
  required: FooterSlotKey[],
  optional: FooterSlotKey[] = []
): FooterSlotPayload {
  const preset = FOOTER_TEMPLATE_SAMPLE_SLOTS[templateId] ?? {};
  const keys = [...required, ...optional];
  const result: FooterSlotPayload = { ...preset };

  for (const key of keys) {
    if (result[key]?.trim()) continue;
    result[key] = fallbackSlotValue(key);
  }

  return result;
}

function fallbackSlotValue(key: FooterSlotKey): string {
  const fallbacks: Record<FooterSlotKey, string> = {
    headline: "Your closing takeaway goes here.",
    subline: "Supporting line for the footer.",
    body: "Quiet footer note text.",
    cta: "Take action today →",
    ctaUrl: "#",
    hook: "Want the full version?",
    linkLabel: "example.com/subscribe",
    linkUrl: "#",
    followPrompt: "Follow",
    authorName: "Jane Doe for more.",
    handle: "@creator",
    tagline: "Tips on design, AI, and growth.",
    prompt: "Save this post for later.",
    highlight: "one thing",
    lead: "Start with",
    metric: "3×",
    label: "faster output",
    metric2: "47%",
    label2: "less rework",
    proofLine: "Used by 500+ teams",
    source: "Source: Internal study 2026",
    credit: "Framework by Jane Doe",
    disclaimer: "Not financial advice.",
    badge: "FRAMEWORK #12",
    logo: "N",
  };
  return fallbacks[key] ?? key;
}
