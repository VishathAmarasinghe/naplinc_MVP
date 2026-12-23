"use client";

import { parsePx } from "@/lib/htmlCanvas/inspector/styleParsers";
import type { ElementSnapshot } from "@/lib/htmlCanvas/inspector/types";
import { SidebarSection } from "@/components/infographics/layout/SidebarSection";
import { useInspectorApply } from "@/hooks/useInspectorApply";
import { InspectorSelect } from "./controls/InspectorSelect";
import { InspectorSlider } from "./controls/InspectorSlider";

type AdvancedSectionProps = {
  snapshot: ElementSnapshot;
};

const TEXT_TRANSFORM_OPTIONS = ["none", "uppercase", "lowercase", "capitalize"];

export function AdvancedSection({ snapshot }: AdvancedSectionProps) {
  const { apply, getProp } = useInspectorApply(snapshot);

  const textTransform = getProp("textTransform")?.computed ?? "none";
  const wordSpacing = parsePx(getProp("wordSpacing")?.computed ?? "0px");
  const whiteSpace = getProp("whiteSpace")?.computed ?? "normal";
  const wordBreak = getProp("wordBreak")?.computed ?? "normal";
  const overflowWrap = getProp("overflowWrap")?.computed ?? "normal";
  const textOverflow = getProp("textOverflow")?.computed ?? "clip";

  return (
    <SidebarSection title="Advanced" defaultOpen={false}>
      <InspectorSelect
        label="Transform"
        value={textTransform}
        options={TEXT_TRANSFORM_OPTIONS.map((opt) => ({
          value: opt,
          label: opt,
        }))}
        onChange={(v) => apply("text-transform", v)}
      />

      <InspectorSlider
        id={`word-spacing-${snapshot.uid}`}
        label="Word spacing"
        value={wordSpacing}
        min={-10}
        max={40}
        step={0.5}
        unit="px"
        onChange={(n) => apply("word-spacing", `${n}px`)}
      />

      <InspectorSelect
        label="White space"
        value={whiteSpace}
        options={["normal", "nowrap", "pre", "pre-wrap", "pre-line"].map((v) => ({
          value: v,
          label: v,
        }))}
        onChange={(v) => apply("white-space", v)}
      />
      <InspectorSelect
        label="Word break"
        value={wordBreak}
        options={["normal", "break-all", "keep-all", "break-word"].map((v) => ({
          value: v,
          label: v,
        }))}
        onChange={(v) => apply("word-break", v)}
      />
      <InspectorSelect
        label="Overflow wrap"
        value={overflowWrap}
        options={["normal", "break-word", "anywhere"].map((v) => ({
          value: v,
          label: v,
        }))}
        onChange={(v) => apply("overflow-wrap", v)}
      />
      <InspectorSelect
        label="Text overflow"
        value={textOverflow}
        options={["clip", "ellipsis"].map((v) => ({ value: v, label: v }))}
        onChange={(v) => apply("text-overflow", v)}
      />
    </SidebarSection>
  );
}
