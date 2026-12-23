"use client";

import type { ElementSnapshot, PropertySnapshot } from "@/lib/htmlCanvas/inspector/types";
import {
  getSnapshotProp,
  useInspectorActions,
} from "@/stores/htmlCanvasSessionStore";

export function useContainerInspectorApply(snapshot: ElementSnapshot) {
  const actions = useInspectorActions();
  const uid = snapshot.uid;

  const getProp = (key: string): PropertySnapshot | undefined =>
    getSnapshotProp(snapshot, key);

  const apply = (css: string, value: string | null) => {
    actions?.applyProperty(uid, css, value);
  };

  const reset = (css: string) => {
    actions?.resetProperty(uid, css);
  };

  const drillText = () => {
    actions?.drillText(uid);
  };

  return { apply, reset, getProp, drillText };
}
