"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DesignDocument, DesignNode } from "@/lib/designDocument/types";
import { useArtboardPreviewSize } from "@/hooks/useArtboardPreviewSize";
import { ArtboardScaledFrame } from "./ArtboardScaledFrame";
import { DESIGN_DOCUMENT_BASE_FONT } from "@/lib/designDocument/renderStyles";
import { InteractiveDesignNodeView } from "./InteractiveDesignNodeView";

type InteractiveDesignDocumentPreviewProps = {
  document: DesignDocument;
  maxDisplayWidth?: number;
};

function updateNodeText(nodes: DesignNode[], id: string, text: string): DesignNode[] {
  return nodes.map((n) => {
    if (n.type === "frame" || n.type === "group") {
      return { ...n, children: updateNodeText(n.children, id, text) };
    }
    if (n.type === "text" && n.id === id) {
      // When user edits, make plain text authoritative and drop runs (runs are derived from DOM).
      const next = { ...n, content: text, runs: undefined };
      return next;
    }
    return n;
  });
}

export function InteractiveDesignDocumentPreview({
  document,
  maxDisplayWidth = 520,
}: InteractiveDesignDocumentPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widthPx = document.canvas.width;
  const heightPx = document.canvas.height;
  const { displayW, displayH, scale } = useArtboardPreviewSize(
    containerRef,
    widthPx,
    heightPx,
    maxDisplayWidth
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [draft, setDraft] = useState<DesignDocument>(document);

  useEffect(() => {
    setDraft(document);
    setSelectedId(null);
    setEditingId(null);
  }, [document]);

  const onBackgroundClick = useCallback(() => {
    setSelectedId(null);
    setEditingId(null);
  }, []);

  const onSelectText = useCallback((id: string) => {
    setSelectedId(id);
  }, []);

  const onStartEdit = useCallback((id: string) => {
    setSelectedId(id);
    setEditingId(id);
  }, []);

  const onCommitText = useCallback(
    (id: string, text: string) => {
      setDraft((prev) => ({
        ...prev,
        nodes: updateNodeText(prev.nodes, id, text),
      }));
    },
    []
  );

  const onStopEdit = useCallback(() => {
    setEditingId(null);
  }, []);

  return (
    <div ref={containerRef} className="flex w-full min-w-0 flex-col gap-2">
      <ArtboardScaledFrame
        designWidth={widthPx}
        designHeight={heightPx}
        displayW={displayW}
        displayH={displayH}
        scale={scale}
        className="rounded-xl border border-emerald-200 bg-white shadow-sm"
      >
        <div
          className="relative overflow-hidden"
          style={{
            width: widthPx,
            height: heightPx,
            fontFamily: DESIGN_DOCUMENT_BASE_FONT,
            background: draft.canvas.background || "#ffffff",
          }}
          onMouseDown={onBackgroundClick}
        >
          {draft.nodes.map((node) => (
            <InteractiveDesignNodeView
              key={node.id}
              node={node}
              selectedId={selectedId}
              editingId={editingId}
              onSelectText={onSelectText}
              onStartEdit={onStartEdit}
              onCommitText={onCommitText}
              onStopEdit={onStopEdit}
            />
          ))}
        </div>
      </ArtboardScaledFrame>
      <p className="text-xs text-slate-500">
        Click text to select. Click again (or press Enter) to edit.
      </p>
    </div>
  );
}

