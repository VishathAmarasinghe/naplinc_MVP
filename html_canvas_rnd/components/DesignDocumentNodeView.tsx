"use client";

import type { CSSProperties } from "react";
import React from "react";
import type { DesignNode, DesignTextNode } from "@/lib/designDocument/types";
import {
  DESIGN_DOCUMENT_BASE_FONT,
  fillsToBackground,
  paddingToCss,
  partialTextStyleToCss,
  textStyleToCss,
} from "@/lib/designDocument/renderStyles";

type DesignDocumentNodeViewProps = {
  node: DesignNode;
};

function nodeBoxStyle(
  node: { layout: { x: number; y: number; width: number; height: number } },
  extra?: CSSProperties
): CSSProperties {
  return {
    position: "absolute",
    left: node.layout.x,
    top: node.layout.y,
    width: node.layout.width,
    height: node.layout.height,
    ...extra,
  };
}

function TextView({ node }: { node: DesignTextNode }) {
  const content = node.content ?? "";
  const style = node.style;

  const runs = node.runs;
  const textBackground = style.background;
  const boxBackground = fillsToBackground(node.fills);

  const shouldCenterInBox = Boolean(
    node.fills?.length &&
      node.clip?.borderRadiusPx &&
      node.clip.borderRadiusPx >= Math.min(node.layout.width, node.layout.height) / 2
  );

  const renderRuns = () => {
    if (!runs?.length) return content;
    const out: Array<React.ReactNode> = [];
    let key = 0;
    for (const run of runs) {
      const parts = run.text.split("\n");
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        // Preserve spaces; only skip truly empty segments.
        if (part.length) {
          out.push(
            <span
              key={`r${key++}`}
              style={{
                ...textStyleToCss(style),
                ...partialTextStyleToCss(run.style),
              }}
            >
              {part}
            </span>
          );
        }
        if (i !== parts.length - 1) {
          out.push(<br key={`br${key++}`} />);
        }
      }
    }
    return out.length ? out : content;
  };

  return (
    <div
      className="pointer-events-none box-border"
      style={nodeBoxStyle(node, {
        fontFamily: DESIGN_DOCUMENT_BASE_FONT,
        background: boxBackground ?? (textBackground ? textBackground : undefined),
        padding: paddingToCss(style.padding as any),
        borderRadius: node.clip?.borderRadiusPx
          ? `${node.clip.borderRadiusPx}px`
          : style.borderRadius
            ? `${style.borderRadius}px`
            : undefined,
        overflow: "hidden",
        display: "flex",
        alignItems: shouldCenterInBox ? "center" : "flex-start",
        justifyContent:
          shouldCenterInBox || style.textAlign === "center"
            ? "center"
            : style.textAlign === "right"
              ? "flex-end"
              : "flex-start",
      })}
    >
      <p
        className="m-0 box-border w-full"
        style={{
          ...textStyleToCss(style),
          width: "100%",
          textAlign: shouldCenterInBox ? "center" : (style.textAlign as any),
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          overflowWrap: "anywhere",
        }}
      >
        {renderRuns()}
      </p>
    </div>
  );
}

function FrameView({ node }: { node: Extract<DesignNode, { type: "frame" | "group" }> }) {
  const background = fillsToBackground(node.fills);
  const overflowHidden = node.clip?.overflowHidden;

  return (
    <div
      className="pointer-events-none box-border"
      style={nodeBoxStyle(node, {
        background,
        border:
          node.strokes?.length && node.strokes[0]
            ? `${node.strokes[0].width}px solid ${node.strokes[0].color}`
            : undefined,
        borderRadius: node.clip?.borderRadiusPx
          ? `${node.clip.borderRadiusPx}px`
          : undefined,
        overflow: overflowHidden ? "hidden" : undefined,
        boxShadow: node.shadows?.[0]?.value,
      })}
    >
      {/* Children are rendered inside the parent to preserve containment/clipping. */}
      {node.children.map((child) => (
        <DesignDocumentNodeView key={child.id} node={child} />
      ))}
    </div>
  );
}

function ImageView({ node }: { node: Extract<DesignNode, { type: "image" }> }) {
  return (
    <div className="pointer-events-none overflow-hidden" style={nodeBoxStyle(node)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={node.src}
        alt=""
        className="h-full w-full"
        style={{ objectFit: (node.objectFit ?? "fill") as CSSProperties["objectFit"] }}
        draggable={false}
      />
    </div>
  );
}

export function DesignDocumentNodeView({ node }: DesignDocumentNodeViewProps) {
  if (node.visible === false) return null;

  if (node.type === "text") return <TextView node={node} />;
  if (node.type === "image") return <ImageView node={node} />;
  return <FrameView node={node} />;
}

