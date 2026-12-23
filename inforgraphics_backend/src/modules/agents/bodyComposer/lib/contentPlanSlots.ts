import type { ContentPlan, ContentPlanSection } from "../../contentStrategist/schemas/contentPlan.schema";

export function slotsFromSectionContent(
  section: ContentPlanSection
): Record<string, unknown> {
  const c = section.content;
  const slots: Record<string, unknown> = {};

  if (typeof c.title === "string") slots.title = c.title;
  if (typeof c.subtitle === "string") slots.subtitle = c.subtitle;
  if (typeof c.body === "string") slots.body = c.body;
  if (typeof c.cta === "string") slots.cta = c.cta;
  if (typeof c.headline === "string") slots.headline = c.headline;
  if (typeof c.lead === "string") slots.lead = c.lead;
  if (typeof c.highlight === "string") slots.highlight = c.highlight;
  if (typeof c.trail === "string") slots.trail = c.trail;

  if (Array.isArray(c.items)) {
    slots.items = c.items;
    slots.nodes = c.items;
    slots.features = c.items;
  }
  if (Array.isArray(c.stats)) slots.stats = c.stats;
  if (Array.isArray(c.paragraphs)) {
    slots.body = (c.paragraphs as string[]).join("\n\n");
  }

  return slots;
}

export function headerSlotsFromPlan(plan: ContentPlan): Record<string, unknown> {
  const header = plan.sections.find((s) => s.band === "header");
  if (!header) {
    return { title: plan.title, subtitle: plan.thinkingTrace.memorySentence };
  }
  return slotsFromSectionContent(header);
}

export function footerSlotsFromPlan(plan: ContentPlan): Record<string, unknown> {
  const footer = plan.sections.find((s) => s.band === "footer");
  if (!footer) {
    return {
      headline: plan.thinkingTrace.memorySentence,
      cta: "Learn more",
    };
  }
  return slotsFromSectionContent(footer);
}
