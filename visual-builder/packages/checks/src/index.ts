export { runLayoutChecks, checkOverflow, checkMargins, checkTextSize, checkOverlap, checkContrastEstimate, pageColor, hasImageLayer } from './layout.ts';
export { autoFit, fitIssues, isFitIssue, type AutoFitArgs } from './autofit.ts';
export { runDesignChecks, checkSquashed, checkWidows, checkAlignment, checkTypeScale } from './design.ts';
export { parseNumbers, sameNumber, type ParsedNumber, type NumberLike, type NumberUnit } from './numbers.ts';
export { checkTypeScaleConsistency } from './consistency.ts';
