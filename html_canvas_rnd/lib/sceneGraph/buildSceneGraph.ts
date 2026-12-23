import type { DomSnapshot } from "@/lib/domSnapshot/types";
import { convertSnapshotToSceneGraph } from "./convertSnapshotToSceneGraph";
import { freezeSceneGraph } from "./freezeSceneGraph";
import type { SceneGraph } from "./types";

/** Full Phase 3 pipeline: snapshot → scene graph → frozen layout. */
export function buildSceneGraphFromSnapshot(snapshot: DomSnapshot): SceneGraph {
  const graph = convertSnapshotToSceneGraph(snapshot);
  return freezeSceneGraph(graph);
}
