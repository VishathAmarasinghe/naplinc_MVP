import type { CanvasPreset } from "@/lib/canvas/presets";
import { parseHtmlFixture } from "./parseHtmlFixture";

export type DesignFixture = {
  name: string;
  html: string;
  css: string;
  defaultPreset: CanvasPreset;
};

/**
 * Loads a single HTML fixture file (markup + embedded <style> blocks).
 */
export async function loadDesignFixture(
  baseName = "sample-design-levels"
): Promise<DesignFixture> {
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
