export { apply, type ApplyOptions, type ApplyOutcome } from './apply.ts';
export { findNode, findPage, walk, isElement, subtreeIds, type NodeHit, type WalkCtx } from './tree.ts';
export { allocId, bumpNextId, maxIdNumber } from './ids.ts';
export { touchedField, isLocked, isPlacement, fieldMatches, subtreeHasLock } from './locks.ts';
export { isAllowedPath, nodeKind, getAt, setAt } from './paths.ts';
export { deepEqual } from './inverse.ts';
export { describeOp, describeSkipped } from './describe.ts';
