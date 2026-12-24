export { runLayoutChecks, checkOverflow, checkMargins, checkTextSize, checkOverlap, checkLineThrough, checkFooterClear, checkContrastEstimate, checkWordsOnPicture, readableOn, checkWordPixels, pageColor, hasImageLayer, hasPicture, type PictureShots } from './layout.ts';
export { autoFit, fitIssues, isFitIssue, type AutoFitArgs, type AutoFitResult } from './autofit.ts';
export { runDesignChecks, checkSquashed, checkWidows, checkAlignment, checkTypeScale } from './design.ts';
export { parseNumbers, sameNumber, type ParsedNumber, type NumberLike, type NumberUnit } from './numbers.ts';
export { applyStyleSheet, checkStyleSheet, restyleDesign, retoneLayers, sheetTone, sheetTypeScale, turnsOver } from './styleSheet.ts';
export {
  runCompositionChecks, checkFill, checkLargestGap, checkHollowPanels, contentBands, checkGroupOverlap, checkTypeRatio, checkRoleConsistency, checkWordBudget, checkMustInclude, checkPageRepeats, checkCoverItems, checkBodySize, checkEmptyRows,
  topLevelGroups, pageTexts, designWords, type CheckMode, type CompositionOpts, type PagePlan, type ContentBand, type SpaceOpts,
} from './composition.ts';
