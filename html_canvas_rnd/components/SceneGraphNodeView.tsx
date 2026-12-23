"use client";

import type { SceneGraphNode } from "@/lib/sceneGraph/types";
import {
  isTextHighlightStyle,
  nodeBoxStyle,
  textHighlightStyleToCss,
  textStyleToCss,
} from "@/lib/sceneGraph/renderStyles";

type SceneGraphNodeViewProps = {
  node: SceneGraphNode;
};

function TextHighlightView({ node }: SceneGraphNodeViewProps) {
  if (!node.style) return null;
  const content = node.content?.trim() ?? "";
  if (!content && !node.style.background) return null;

  return (
    <div
      className="pointer-events-none"
      style={{
        position: "absolute",
        left: node.x,
        top: node.y,
        zIndex: node.zIndex,
        opacity: node.opacity,
      }}
    >
      <span style={textHighlightStyleToCss(node.style)}>{node.content}</span>
    </div>
  );
}

function TextBlockView({ node }: SceneGraphNodeViewProps) {
  if (!node.style) return null;

  const hasBoxFill = Boolean(node.fills?.length);
  const content = node.content?.trim() ?? "";
  if (!content && !hasBoxFill) return null;

  return (
    <div
      className="pointer-events-none box-border"
      style={{
        ...nodeBoxStyle(node),
        display: "flex",
        alignItems: "flex-start",
        justifyContent:
          node.style.textAlign === "center"
            ? "center"
            : node.style.textAlign === "right"
              ? "flex-end"
              : "flex-start",
      }}
    >
      {content ? (
        <p
          className="m-0 box-border w-full"
          style={{
            ...textStyleToCss(node.style),
            width: "100%",
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            overflowWrap: "anywhere",
          }}
        >
          {node.content}
        </p>
      ) : null}
    </div>
  );
}

function TextNodeView({ node }: SceneGraphNodeViewProps) {
  if (!node.style) return null;
  if (isTextHighlightStyle(node.style)) {
    return <TextHighlightView node={node} />;
  }
  return <TextBlockView node={node} />;
}

function VisualNodeView({ node }: SceneGraphNodeViewProps) {
  const isStructuralOnly =
    (node.type === "frame" || node.type === "group") &&
    !node.fills?.length &&
    !node.strokes?.length &&
    !node.effects?.length &&
    !node.cornerRadius;

  if (isStructuralOnly) return null;

  return (
    <div
      className="pointer-events-none box-border"
      style={nodeBoxStyle(node)}
      aria-hidden={node.type === "group"}
    />
  );
}

function ImageNodeView({ node }: SceneGraphNodeViewProps) {
  if (!node.src) return null;

  return (
    <div className="pointer-events-none overflow-hidden" style={nodeBoxStyle(node)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={node.src}
        alt=""
        className="h-full w-full"
        style={{ objectFit: node.objectFit as React.CSSProperties["objectFit"] }}
        draggable={false}
      />
    </div>
  );
}

export function SceneGraphNodeView({ node }: SceneGraphNodeViewProps) {
  if (!node.visible) return null;

  if (node.type === "text") return <TextNodeView node={node} />;
  if (node.type === "image") return <ImageNodeView node={node} />;
  return <VisualNodeView node={node} />;
}
