"use client";

import type { ElementSnapshot, PropertySnapshot } from "@/lib/htmlCanvas/inspector/types";
import {
  getSnapshotProp,
  useInspectorActions,
} from "@/stores/htmlCanvasSessionStore";

export function useInspectorApply(snapshot: ElementSnapshot) {
  const actions = useInspectorActions();
  const uid = snapshot.uid;
  const rangeActive = snapshot.textRange?.active ?? false;

  const getProp = (key: string): PropertySnapshot | undefined => {
    if (rangeActive && snapshot.textRange?.properties[key]) {
      return snapshot.textRange.properties[key];
    }
    return getSnapshotProp(snapshot, key);
  };

  const apply = (css: string, value: string | null) => {
    if (rangeActive) {
      actions?.applyRangeProperty(uid, css, value);
    } else {
      actions?.applyProperty(uid, css, value);
    }
  };

  const applyElement = (css: string, value: string | null) => {
    actions?.applyProperty(uid, css, value);
  };

  const reset = (css: string) => {
    if (rangeActive) {
      actions?.resetRangeProperty(uid, css);
    } else {
      actions?.resetProperty(uid, css);
    }
  };

  const applyHighlight = (value: string | null) => {
    // Iframe prefers savedRange (partial selection) when available, else whole text.
    actions?.applyHighlight(uid, value);
  };

  const resetHighlight = () => {
    actions?.resetHighlight(uid);
  };

  return {
    apply,
    applyElement,
    reset,
    applyHighlight,
    resetHighlight,
    getProp,
    rangeActive,
    rangePreview: snapshot.textRange?.preview ?? "",
  };
}
