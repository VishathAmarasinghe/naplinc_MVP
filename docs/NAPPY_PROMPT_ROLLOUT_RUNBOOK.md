# Nappy Prompt Rollout Runbook

## Rollout strategy

Use phased promotion to reduce behavior regressions.

### Phase 0: Baseline lock

- Record current baseline snapshot (`docs/NAPPY_PROMPT_BASELINE.md`).
- Ensure prompt version and changelog are updated.

### Phase 1: Internal canary (feature flag `CONTENT_PLANNER_AGENTIC_V5`)

- Route a small percent of internal content-planning runs to `v5.0.0`.
- Monitor schema errors, policy blocks, and tool-call quality.

### Phase 2: Controlled production canary

- Expand to a limited subset of production workspaces.
- Compare key metrics against baseline:
  - schema validity
  - unsupported claims
  - finalize-with-gap
  - useful tool call ratio
  - fallback finalize usage
  - no-progress stall turns

### Phase 3: Full production

- Promote only if all thresholds pass for the canary window.
- Keep rollback package ready for one-click reversion.

## Monitoring signals

1. Runtime validation failures (invalid supervisor JSON shape)
2. Guardrail failures (disallowed tool/agent attempts)
3. Governance blocks by stage
4. Low-confidence loops without evidence gain
5. Finalization blocked by checklist repeatedly

## Alert thresholds

- Any non-zero invalid tool/agent selection in canary
- Finalize-with-failed-checklist count > 0
- Schema validity below 99%
- Unsupported claim rate >= 2%
- Fallback finalization usage > 5% for 24h
- Median `stall_no_progress_turns` > 1.0 for 24h

## Canary SLO gates

- `valid_final_artifact_rate >= 99.5%`
- `terminal_done_event_rate >= 99.9%` (excluding explicit cancellation)
- `fallback_finalize_used <= 5%`
- `useful_tool_call_ratio >= 0.65`
- `planner_loop_hard_fail_rate <= 0.5%`

## Rollback plan

1. Revert prompt registry version to previous stable.
2. Disable `CONTENT_PLANNER_AGENTIC_V5` feature flag and drain in-flight runs.
3. Restore prior supervisor schema contract.
4. Disable decision checklist finalize enforcement if needed for hot rollback.
5. Re-run sanity checks and confirm guardrail metrics normalize.

## Ownership

- Prompt owner: `naplinc-ai-platform`
- Runtime owner: content-planning backend maintainers
- Audit owner: governance and platform observability maintainers
