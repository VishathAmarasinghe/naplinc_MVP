# Nappy Prompt Changelog

## v2.0.0 - 2026-04-29

### Summary

Introduced contract-based prompt architecture for Nappy content-planning agents with stricter tool-routing, evidence-grounding, and finalization gates.

### Major changes

1. Upgraded prompt registry version in `contentPlanning.prompts.ts` from `v1.0.0` to `v2.0.0`.
2. Added shared prompt policy blocks:
   - JSON output compliance
   - evidence policy
   - tool routing policy
   - confidence calibration
   - finalization gate
3. Expanded supervisor schema to include `decisionChecklist`:
   - `evidenceSufficient`
   - `citationCoverageSufficient`
   - `qualityGatePass`
   - `policySafe`
4. Hardened specialist prompts:
   - clarifier ambiguity taxonomy + next tool hint
   - insight evidence references
   - strategy retrieval fallback
   - planner anti-fabrication citation rule
   - critic rejection reasons
   - reflection `whyNotFinalize`
5. Added prompt metadata for governance:
   - `promptId`
   - `promptVersion`
   - `owner`
   - `lastUpdated`
   - `changeReason`

### Runtime alignment impact

1. `SupervisorDecision` now expects and coerces `decisionChecklist`.
2. Finalization is blocked in runtime when checklist gates fail.
3. Allowed action lists are synced to policy constants.

### Rollback note

If regressions occur, rollback strategy should restore:

- `PROMPT_REGISTRY_VERSION = v1.0.0`
- previous supervisor schema without decision checklist gate
- previous finalize behavior in the autonomous loop
