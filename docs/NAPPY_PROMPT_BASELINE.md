# Nappy Prompt Baseline Snapshot

## Snapshot metadata

- Date: 2026-04-29
- Agent: Nappy (`contentPlanning` stack)
- Prompt registry version: `v1.0.0`
- Scope: content-planning supervisor and specialist prompts + tool-calling loop

## Baseline inventory

- Prompt definitions:
  - `backend/src/modules/contentPlanning/contentPlanning.prompts.ts`
- Runtime orchestration:
  - `backend/src/modules/contentPlanning/contentPlanning.agents.ts`
- Policy and guardrails:
  - `backend/src/modules/contentPlanning/contentPlanning.policy.ts`
  - `backend/src/modules/contentPlanning/contentPlanning.executor.ts`
- Tool contracts:
  - `backend/src/modules/contentPlanning/contentPlanning.tools.ts`
  - `backend/src/modules/contentPlanning/contentPlanning.knowledgeTools.ts`

## Baseline behavior observations

1. Prompts define role-level instructions and JSON expectations but do not use shared policy blocks.
2. Supervisor decision output contains `nextAction`, `targetName`, `args`, `reason`, `decisionIntent`, `reasoningState`.
3. Runtime has policy enforcement and guarded executor, but finalize gating from prompt output is not strict checklist-based.
4. Tool routing supports core + knowledge tools through LangChain-compatible wrappers.
5. Evidence grounding guidance exists, but contradiction handling and anti-fabrication rules are not consistently enforced in every prompt.

## Baseline quality risks

- Inconsistent action justifications and finalize behavior under low confidence.
- No explicit prompt-level prohibition of finalization when evidence/coverage checks fail.
- No prompt metadata governance fields per prompt entry.
- No dedicated prompt regression scenarios for hallucinated IDs or malformed action payloads.

## Baseline launch targets (to measure against)

- Supervisor schema-valid decision rate: target `>= 99%`.
- Invalid tool or agent selection rate: target `0`.
- Unsupported claim rate in generated items: target `< 2%`.
- Finalize-with-gap rate: target `0`.
- Useful tool call ratio: target `>= 0.70`.

## Notes

This snapshot is used as a fixed comparison point for the prompt hardening rollout described in:

- `docs/CONTENT_PLANNING_PROMPT_HARDENING_GUIDE.md`
- `docs/NAPPY_PROMPT_CHANGELOG.md` (to be introduced during hardening)
