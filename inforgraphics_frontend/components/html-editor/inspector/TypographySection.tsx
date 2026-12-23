"use client";

import {
  FONT_WEIGHT_OPTIONS,
  TEXT_ALIGN_OPTIONS,
} from "@/lib/htmlCanvas/inspector/propertyCatalog";
import {
  parseFontFamily,
  parsePx,
  propDisplay,
} from "@/lib/htmlCanvas/inspector/styleParsers";
import type { ElementSnapshot } from "@/lib/htmlCanvas/inspector/types";
import { SidebarSection } from "@/components/infographics/layout/SidebarSection";
import { FontCombobox } from "@/components/infographics/sidebar/text-settings/FontCombobox";
import { useDesignFontStore } from "@/stores/designFontStore";
import { useInspectorApply } from "@/hooks/useInspectorApply";
import { useInspectorActions } from "@/stores/htmlCanvasSessionStore";
import { IconToggleGroup, StyleIcons, AlignIcons } from "./controls/IconToggleGroup";
import { NumberField } from "./controls/NumberField";
import { InspectorSelect } from "./controls/InspectorSelect";
import { InspectorSlider } from "./controls/InspectorSlider";

type TypographySectionProps = {
  snapshot: ElementSnapshot;
};

export function TypographySection({ snapshot }: TypographySectionProps) {
  const { apply, getProp, rangeActive } = useInspectorApply(snapshot);
  const actions = useInspectorActions();
  const uid = snapshot.uid;
  const headingFont = useDesignFontStore((s) => s.headingFontFamily);
  const bodyFont = useDesignFontStore((s) => s.bodyFontFamily);
  const fontOptions = Array.from(
    new Set([headingFont, bodyFont, "Georgia", "Inter", "Roboto", "Arial"])
  );

  const applyElement = (css: string, value: string | null) => {
    actions?.applyProperty(uid, css, value);
  };

  const fontFamily = parseFontFamily(
    getProp("fontFamily")?.computed ?? ""
  );
  const fontSize = parsePx(getProp("fontSize")?.computed ?? "16px");
  const fontWeight = Number(
    propDisplay("fontWeight", getProp("fontWeight")?.computed ?? "400")
  );
  const fontStyle = getProp("fontStyle")?.computed ?? "normal";
  const lineHeight = Number(
    propDisplay("lineHeight", getProp("lineHeight")?.computed ?? "1.2", fontSize)
  );
  const letterSpacing = parsePx(getProp("letterSpacing")?.computed ?? "0px");
  const textAlign = (getProp("textAlign")?.computed ?? "left").trim();
  const decoration = getProp("textDecorationLine")?.computed ?? "none";

  const isBold = fontWeight >= 600;
  const isItalic = fontStyle === "italic";
  const hasUnderline = decoration.includes("underline");
  const hasStrike = decoration.includes("line-through");

  const setDecoration = (underline: boolean, strike: boolean) => {
    if (!underline && !strike) apply("text-decoration-line", "none");
    else if (underline && strike) apply("text-decoration-line", "underline line-through");
    else if (underline) apply("text-decoration-line", "underline");
    else apply("text-decoration-line", "line-through");
  };

  return (
    <SidebarSection title="Typography" defaultOpen>
      <FontCombobox
        label="Font"
        value={fontFamily}
        options={fontOptions}
        compact
        onChange={(family) =>
          apply("font-family", `"${family}", system-ui, sans-serif`)
        }
      />

      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="Size"
          value={fontSize}
          unit="px"
          min={8}
          max={200}
          onChange={(n) => apply("font-size", `${n}px`)}
        />
        <InspectorSelect
          label="Weight"
          value={fontWeight}
          options={FONT_WEIGHT_OPTIONS.map((w) => ({
            value: w,
            label: String(w),
          }))}
          onChange={(v) => apply("font-weight", v)}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="Line"
          value={lineHeight}
          step={0.05}
          min={0.5}
          max={4}
          onChange={(n) => apply("line-height", String(n))}
        />
        <div className="min-w-0">
          <InspectorSlider
            id={`tracking-${snapshot.uid}`}
            label="Tracking"
            value={letterSpacing}
            min={-10}
            max={40}
            step={0.5}
            unit="px"
            onChange={(n) => apply("letter-spacing", `${n}px`)}
          />
        </div>
      </div>

      <div className="space-y-1">
        <p className="text-[10px] font-medium text-muted-foreground">Align</p>
        <IconToggleGroup
          items={TEXT_ALIGN_OPTIONS.map((align) => {
            const Icon = AlignIcons[align];
            return {
              id: align,
              label: align,
              icon: <Icon className="size-3.5" />,
              active: textAlign === align,
              onClick: () => applyElement("text-align", align),
            };
          })}
        />
      </div>

      <div className="space-y-1">
        <p className="text-[10px] font-medium text-muted-foreground">Style</p>
        <IconToggleGroup
          items={[
            {
              id: "bold",
              label: "Bold",
              icon: <StyleIcons.bold className="size-3.5" />,
              active: isBold,
              onClick: () => apply("font-weight", isBold ? "400" : "700"),
            },
            {
              id: "italic",
              label: "Italic",
              icon: <StyleIcons.italic className="size-3.5" />,
              active: isItalic,
              onClick: () => apply("font-style", isItalic ? "normal" : "italic"),
            },
            {
              id: "underline",
              label: "Underline",
              icon: <StyleIcons.underline className="size-3.5" />,
              active: hasUnderline,
              onClick: () => setDecoration(!hasUnderline, hasStrike),
            },
            {
              id: "strike",
              label: "Strikethrough",
              icon: <StyleIcons.strikethrough className="size-3.5" />,
              active: hasStrike,
              onClick: () => setDecoration(hasUnderline, !hasStrike),
            },
          ]}
        />
      </div>

      {rangeActive ? (
        <p className="text-[10px] text-muted-foreground">
          Style changes apply to the highlighted selection.
        </p>
      ) : null}
    </SidebarSection>
  );
}
