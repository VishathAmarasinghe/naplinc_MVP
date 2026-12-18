"use client";

import type { TextRenderStyles } from "@/types/textTypography";
import { cn } from "@/lib/utils";

type TextRenderNodeProps = {
  zIndex: number;
  text: string;
  styles: TextRenderStyles;
  /** Scale design-space px (1080 canvas) to artboard preview size */
  displayScale: number;
  bboxPercent: {
    left: string;
    top: string;
    width: string;
    height: string;
  };
};

function flexAlign(textAlign: TextRenderStyles["textAlign"]) {
  if (textAlign === "center") return "center";
  if (textAlign === "right") return "flex-end";
  return "flex-start";
}

function TextContent({ text, highlighted }: { text: string; highlighted: boolean }) {
  if (!highlighted) {
    return <>{text}</>;
  }

  return (
    <span
      className="box-decoration-clone rounded-sm bg-amber-200/90 px-0.5 py-px [-webkit-box-decoration-break:clone]"
      style={{ boxDecorationBreak: "clone" }}
    >
      {text}
    </span>
  );
}

export function TextRenderNode({
  zIndex,
  text,
  styles,
  displayScale,
  bboxPercent,
}: TextRenderNodeProps) {
  const fontSizePx = Math.max(8, Math.round(styles.fontSize * displayScale));
  const lineHeight = styles.lineHeight;
  const singleLine = styles.maxLines === 1;

  const textStyle = {
    fontSize: `${fontSizePx}px`,
    fontWeight: styles.fontWeight,
    fontStyle: styles.fontStyle,
    lineHeight,
    textTransform: styles.textTransform as React.CSSProperties["textTransform"],
    textDecoration: styles.textDecoration,
    fontFamily: styles.fontFamily,
    color: styles.color,
  };

  return (
    <div
      className="pointer-events-none absolute box-border flex px-1 py-0.5"
      style={{
        zIndex,
        ...bboxPercent,
        justifyContent: flexAlign(styles.textAlign),
        alignItems: "center",
        overflow: "hidden",
      }}
    >
      <p
        className={cn(
          "m-0 max-w-full",
          !styles.color && "text-slate-900",
          styles.highlighted ? "w-fit" : "w-full",
          !styles.highlighted && singleLine && "whitespace-nowrap",
          !styles.highlighted && styles.textAlign === "center" && "text-center",
          !styles.highlighted && styles.textAlign === "right" && "text-right",
          !styles.highlighted && styles.textAlign === "justified" && "text-justify"
        )}
        style={textStyle}
      >
        <TextContent text={text} highlighted={styles.highlighted} />
      </p>
    </div>
  );
}
