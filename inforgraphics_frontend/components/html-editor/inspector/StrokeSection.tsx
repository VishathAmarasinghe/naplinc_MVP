"use client";

import { colorToRgba, parsePx } from "@/lib/htmlCanvas/inspector/styleParsers";
import type { ElementSnapshot } from "@/lib/htmlCanvas/inspector/types";
import { SidebarSection } from "@/components/infographics/layout/SidebarSection";
import {
  getSnapshotProp,
  useInspectorActions,
} from "@/stores/htmlCanvasSessionStore";
import { FillRow } from "./controls/FillRow";
import { NumberField } from "./controls/NumberField";

type StrokeSectionProps = {
  snapshot: ElementSnapshot;
};

export function StrokeSection({ snapshot }: StrokeSectionProps) {
  const actions = useInspectorActions();
  const uid = snapshot.uid;

  if (!snapshot.flags.hasBorder && !snapshot.flags.hasTextStroke) return null;

  const borderW = getSnapshotProp(snapshot, "borderTopWidth");
  const borderColor = getSnapshotProp(snapshot, "borderTopColor");
  const textStrokeW = getSnapshotProp(snapshot, "webkitTextStrokeWidth");
  const textStrokeColor = getSnapshotProp(snapshot, "webkitTextStrokeColor");

  const apply = (css: string, value: string | null) =>
    actions?.applyProperty(uid, css, value);

  return (
    <SidebarSection title="Stroke" defaultOpen>
      {snapshot.flags.hasBorder && borderW && borderColor ? (
        <>
          <NumberField
            label="Width"
            value={parsePx(borderW.computed)}
            unit="px"
            min={0}
            max={20}
            onChange={(n) => {
              apply("border-width", `${n}px`);
              apply("border-style", "solid");
            }}
          />
          <FillRow
            label="Color"
            computed={borderColor.computed}
            origin={borderColor.origin}
            onChange={(hex, opacity) =>
              apply("border-color", colorToRgba(hex, opacity))
            }
            onReset={() => {
              actions?.resetProperty(uid, "border-color");
              actions?.resetProperty(uid, "border-width");
            }}
          />
        </>
      ) : null}

      {snapshot.flags.hasTextStroke && textStrokeW && textStrokeColor ? (
        <>
          <NumberField
            label="Text stroke"
            value={parsePx(textStrokeW.computed)}
            unit="px"
            min={0}
            max={10}
            onChange={(n) =>
              apply("-webkit-text-stroke-width", `${n}px`)
            }
          />
          <FillRow
            label="Stroke color"
            computed={textStrokeColor.computed}
            origin={textStrokeColor.origin}
            onChange={(hex, opacity) =>
              apply(
                "-webkit-text-stroke-color",
                colorToRgba(hex, opacity)
              )
            }
            onReset={() => {
              actions?.resetProperty(uid, "-webkit-text-stroke-width");
              actions?.resetProperty(uid, "-webkit-text-stroke-color");
            }}
          />
        </>
      ) : null}
    </SidebarSection>
  );
}
