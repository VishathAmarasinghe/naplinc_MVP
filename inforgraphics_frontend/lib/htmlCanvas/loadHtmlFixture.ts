import type { CanvasPreset } from "@/types/infographic";
import { parseHtmlFixture } from "./parseHtmlFixture";

export type HtmlDesignFixture = {
  name: string;
  html: string;
  css: string;
  defaultPreset: CanvasPreset;
};

/**
 * Loads a single HTML fixture file (markup + embedded <style> blocks).
 */
export async function loadHtmlDesignFixture(
  baseName = "sample-design-levels"
): Promise<HtmlDesignFixture> {
  const res = await fetch(`/fixtures/${baseName}.html`);

  if (!res.ok) {
    throw new Error(`Failed to load /fixtures/${baseName}.html`);
  }

  const raw = await res.text();
  const { html, css } = parseHtmlFixture(raw);

  return {
    name: baseName,
    html,
    css,
    defaultPreset: "linkedin_1_1",
  };
}
