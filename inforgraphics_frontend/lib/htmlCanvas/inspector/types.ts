export type StyleOrigin = "inline" | "inherited" | "design" | "default";

export type PropertySnapshot = {
  key: string;
  css: string;
  computed: string;
  display: string | number;
  origin: StyleOrigin;
};

export type ElementRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ElementKind = "text" | "container";

export type ElementSnapshotFlags = {
  hasBackground: boolean;
  hasBorder: boolean;
  hasTextStroke: boolean;
  hasRadius: boolean;
  hasShadow: boolean;
};

export type TextRangeSnapshot = {
  active: boolean;
  preview: string;
  properties: Record<string, PropertySnapshot>;
};

export type ElementSnapshot = {
  uid: string;
  kind: ElementKind;
  tagName: string;
  label: string;
  rect: ElementRect;
  properties: Record<string, PropertySnapshot>;
  flags: ElementSnapshotFlags;
  textRange?: TextRangeSnapshot | null;
};

export const RND_MESSAGE_SOURCE = "rnd-html-canvas" as const;

export type RndMessageType =
  | "rnd:select"
  | "rnd:deselect"
  | "rnd:snapshot"
  | "rnd:apply"
  | "rnd:reset"
  | "rnd:delete"
  | "rnd:clearSelection";

export type RndOutboundMessage = {
  source: typeof RND_MESSAGE_SOURCE;
  type: "rnd:select" | "rnd:deselect" | "rnd:snapshot";
  snapshot?: ElementSnapshot;
};

export type RndInboundMessage = {
  source: typeof RND_MESSAGE_SOURCE;
  type:
    | "rnd:apply"
    | "rnd:reset"
    | "rnd:applyRange"
    | "rnd:resetRange"
    | "rnd:applyHighlight"
    | "rnd:resetHighlight"
    | "rnd:applyRangeHighlight"
    | "rnd:resetRangeHighlight"
    | "rnd:drillText"
    | "rnd:delete"
    | "rnd:clearSelection";
  uid?: string;
  css?: string;
  value?: string | null;
};

export type InspectorBridgeActions = {
  applyProperty: (uid: string, css: string, value: string | null) => void;
  resetProperty: (uid: string, css: string) => void;
  applyRangeProperty: (uid: string, css: string, value: string | null) => void;
  resetRangeProperty: (uid: string, css: string) => void;
  applyHighlight: (uid: string, value: string | null) => void;
  resetHighlight: (uid: string) => void;
  applyRangeHighlight: (uid: string, value: string | null) => void;
  resetRangeHighlight: (uid: string) => void;
  drillText: (uid: string) => void;
  clearSelection: () => void;
};

export function isRndMessage(data: unknown): data is RndOutboundMessage | RndInboundMessage {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { source?: string }).source === RND_MESSAGE_SOURCE &&
    typeof (data as { type?: string }).type === "string"
  );
}
