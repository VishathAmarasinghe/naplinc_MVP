"use client";

import { CARD_VARIANT_PRESETS } from "@/lib/cards/cardPresets";
import type { CardVariant } from "@/types/cardStyles";

const VARIANT_LABELS: Record<CardVariant, string> = {
  flat: "Flat",
  elevated: "Elevated",
  glass: "Glass",
  outline: "Outline",
  gradient: "Gradient",
  split: "Split",
  image: "Image",
  statistic: "Statistic",
  feature: "Feature",
};

const VARIANT_ORDER: CardVariant[] = [
  "flat",
  "elevated",
  "outline",
  "gradient",
  "glass",
  "statistic",
  "feature",
  "split",
  "image",
];

export function CardPresetsPanel() {
  return (
    <div className="space-y-2">
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        Use{" "}
        <code className="rounded bg-muted px-1 py-0.5 font-mono text-[9px]">
          type: &quot;card&quot;
        </code>{" "}
        on the section grid. Set{" "}
        <code className="rounded bg-muted px-1 py-0.5 font-mono text-[9px]">
          card.variant
        </code>
        ,{" "}
        <code className="rounded bg-muted px-1 py-0.5 font-mono text-[9px]">
          card.layout
        </code>
        , and child components inside.
      </p>
      <ul className="space-y-1.5">
        {VARIANT_ORDER.map((variant) => {
          const preset = CARD_VARIANT_PRESETS[variant];
          return (
            <li
              key={variant}
              className="rounded-md border border-border px-2 py-1.5 text-[10px]"
            >
              <span className="font-medium text-foreground">
                {VARIANT_LABELS[variant]}
              </span>
              <span className="text-muted-foreground">
                {" "}
                — {preset.subgrid?.columns}×{preset.subgrid?.rows} subgrid,{" "}
                {preset.defaultLayout ?? "vertical"} layout
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
