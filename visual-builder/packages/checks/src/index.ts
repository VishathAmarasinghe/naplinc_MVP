export { runLayoutChecks, checkOverflow, checkMargins, checkTextSize, checkOverlap, checkFooterClear, checkContrastEstimate, pageColor, hasImageLayer } from './layout.ts';
export { autoFit, fitIssues, isFitIssue, type AutoFitArgs, type AutoFitResult } from './autofit.ts';
export { runDesignChecks, checkSquashed, checkWidows, checkAlignment, checkTypeScale } from './design.ts';
export { parseNumbers, sameNumber, type ParsedNumber, type NumberLike, type NumberUnit } from './numbers.ts';
export { checkTypeScaleConsistency } from './consistency.ts';
export {
  runCompositionChecks, checkFill, checkLargestGap, checkGroupOverlap, checkTypeRatio, checkRoleConsistency, checkWordBudget, checkMustInclude,
  topLevelGroups, pageTexts, designWords, type CheckMode, type CompositionOpts,
} from './composition.ts';
