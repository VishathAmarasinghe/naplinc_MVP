"use client";

import React, { useCallback, useEffect, useMemo, useRef } from "react";
import type { CSSProperties } from "react";
import type { DesignNode, DesignTextNode } from "@/lib/designDocument/types";
import {
  DESIGN_DOCUMENT_BASE_FONT,
  fillsToBackground,
  paddingToCss,
  partialTextStyleToCss,
  textStyleToCss,
} from "@/lib/designDocument/renderStyles";

type Props = {
  node: DesignNode;
  selectedId: string | null;
  editingId: string | null;
  onSelectText: (id: string) => void;
  onStartEdit: (id: string) => void;
  onCommitText: (id: string, text: string) => void;
  onStopEdit: () => void;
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

function renderRuns(node: DesignTextNode): React.ReactNode {
  if (!node.runs?.length) return node.content ?? "";
  const base = node.style;
  const out: Array<React.ReactNode> = [];
  let key = 0;
  for (const run of node.runs) {
    const parts = run.text.split("\n");
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (part.length) {
        out.push(
          <span
            key={`r${key++}`}
            style={{
              ...textStyleToCss(base),
              ...partialTextStyleToCss(run.style),
            }}
          >
            {part}
          </span>
        );
      }
      if (i !== parts.length - 1) out.push(<br key={`br${key++}`} />);
    }
  }
  return out.length ? out : (node.content ?? "");
}

function TextNode({
  node,
  isSelected,
  isEditing,
  onSelect,
  onStartEdit,
  onCommit,
  onStopEdit,
}: {
  node: DesignTextNode;
  isSelected: boolean;
  isEditing: boolean;
  onSelect: () => void;
  onStartEdit: () => void;
  onCommit: (text: string) => void;
  onStopEdit: () => void;
}) {
  const style = node.style;
  const textBackground = style.background;
  const boxBackground = fillsToBackground(node.fills);

  const shouldCenterInBox = Boolean(
    node.fills?.length &&
      node.clip?.borderRadiusPx &&
      node.clip.borderRadiusPx >= Math.min(node.layout.width, node.layout.height) / 2
  );

  const editableRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isEditing) return;
    const el = editableRef.current;
    if (!el) return;
    el.focus();
    // Move caret to end.
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }, [isEditing]);

  const onMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      // First click selects. Second click starts editing.
      if (!isSelected) onSelect();
      else if (!isEditing) onStartEdit();
    },
    [isSelected, isEditing, onSelect, onStartEdit]
  );

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!isEditing) {
        if (e.key === "Enter") {
          e.preventDefault();
          onStartEdit();
        }
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        onStopEdit();
      }
      // Let Enter create new lines naturally in contentEditable.
    },
    [isEditing, onStartEdit, onStopEdit]
  );

  const outline = useMemo(() => {
    if (!isSelected) return undefined;
    return isEditing ? "2px solid rgb(79, 70, 229)" : "2px solid rgba(79, 70, 229, 0.55)";
  }, [isSelected, isEditing]);

  const boxStyle: CSSProperties = nodeBoxStyle(node, {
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
    outline,
    pointerEvents: "auto",
    cursor: isEditing ? "text" : "default",
  });

  const baseTextStyle: CSSProperties = {
    ...textStyleToCss(style),
    width: "100%",
    textAlign: shouldCenterInBox ? "center" : (style.textAlign as any),
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    overflowWrap: "anywhere",
  };

  if (isEditing) {
    return (
      <div style={boxStyle} onMouseDown={onMouseDown} onKeyDown={onKeyDown}>
        <div
          ref={editableRef}
          contentEditable
          suppressContentEditableWarning
          style={{
            ...baseTextStyle,
            minHeight: "1em",
            outline: "none",
          }}
          onInput={(e) => {
            const text = (e.currentTarget.textContent ?? "").replace(/\u00a0/g, " ");
            onCommit(text);
          }}
          onBlur={() => onStopEdit()}
        >
          {node.content ?? ""}
        </div>
      </div>
    );
  }

  return (
    <div style={boxStyle} onMouseDown={onMouseDown} onKeyDown={onKeyDown} tabIndex={0}>
      <p className="m-0 box-border w-full" style={baseTextStyle}>
        {renderRuns(node)}
      </p>
    </div>
  );
}

function FrameNode({ node, children }: { node: Extract<DesignNode, { type: "frame" | "group" }>; children: React.ReactNode }) {
  const background = fillsToBackground(node.fills);
  const overflowHidden = node.clip?.overflowHidden;
  return (
    <div
      className="box-border"
      style={nodeBoxStyle(node, {
        background,
        border:
          node.strokes?.length && node.strokes[0]
            ? `${node.strokes[0].width}px solid ${node.strokes[0].color}`
            : undefined,
        borderRadius: node.clip?.borderRadiusPx ? `${node.clip.borderRadiusPx}px` : undefined,
        overflow: overflowHidden ? "hidden" : undefined,
        boxShadow: node.shadows?.[0]?.value,
      })}
    >
      {children}
    </div>
  );
}

function ImageNode({ node }: { node: Extract<DesignNode, { type: "image" }> }) {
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

export function InteractiveDesignNodeView({
  node,
  selectedId,
  editingId,
  onSelectText,
  onStartEdit,
  onCommitText,
  onStopEdit,
}: Props) {
  if (node.visible === false) return null;

  if (node.type === "text") {
    const isSelected = selectedId === node.id;
    const isEditing = editingId === node.id;
    return (
      <TextNode
        node={node}
        isSelected={isSelected}
        isEditing={isEditing}
        onSelect={() => onSelectText(node.id)}
        onStartEdit={() => onStartEdit(node.id)}
        onCommit={(text) => onCommitText(node.id, text)}
        onStopEdit={onStopEdit}
      />
    );
  }

  if (node.type === "image") return <ImageNode node={node} />;

  return (
    <FrameNode node={node}>
      {node.children.map((child) => (
        <InteractiveDesignNodeView
          key={child.id}
          node={child}
          selectedId={selectedId}
          editingId={editingId}
          onSelectText={onSelectText}
          onStartEdit={onStartEdit}
          onCommitText={onCommitText}
          onStopEdit={onStopEdit}
        />
      ))}
    </FrameNode>
  );
}

