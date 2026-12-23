import type { NormalizedElementProbe } from "@/lib/htmlLayoutEngine/types";
import type { DomSnapshot } from "./types";

/** Back-compat probes derived from a DOM snapshot. */
export function probesFromSnapshot(snapshot: DomSnapshot): NormalizedElementProbe[] {
  return snapshot.nodes.map((node) => ({
    id: node.id,
    tagName: node.tagName,
    type: node.type,
    bbox: node.bbox,
  }));
}
