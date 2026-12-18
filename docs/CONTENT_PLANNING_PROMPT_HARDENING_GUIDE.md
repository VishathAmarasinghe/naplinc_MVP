# Content Planning Prompt Hardening Guide

## Why this document exists

Your current prompts are already structured and workable, but they are still "instructional" more than "operational."  
For real agentic behavior in production, prompts should enforce:

- explicit decision protocols
- tool-use sequencing and stop conditions
- confidence-calibrated fallback behavior
- evidence and citation requirements
- machine-parseable outputs and repair paths

This guide consolidates patterns observed across 12 production prompt/tooling references:

- Google Gemini AI Studio prompt
- Cursor agent prompt and tool schema
- Lovable prompt and tool schema
- Notion AI prompt and tool schema
- Windsurf prompt and tools
- Codex CLI prompt
- Cline prompt
- Replit assistant prompt

## What is currently missing in your prompts

In `backend/src/modules/contentPlanning/contentPlanning.prompts.ts`, your prompts define roles and outputs, but they do not yet fully enforce:

1. deterministic tool policy at prompt level (not just code policy)
2. explicit "when to call which tool" routing grammar
3. mandatory evidence sufficiency checks before finalization
4. strict JSON schema contracts and retry/repair behavior
5. uncertainty handling (what to do when confidence is low)
6. anti-hallucination refusal behavior for unknown IDs/sources
7. bounded loop behavior and clear terminal states

## Prompt architecture to adopt

Use a fixed prompt skeleton for every agent:

1. **Role**: what this agent optimizes for
2. **Inputs**: exact fields agent can use
3. **Allowed Actions**: allowed tools/agents only
4. **Decision Policy**: when to retrieve, when to reason, when to stop
5. **Quality Gates**: required checks before completion
6. **Output Schema**: strict JSON only
7. **Failure Policy**: what to do on missing data, invalid IDs, low confidence

This mirrors strongest production systems where prompt + tool schema + runtime policy all agree.

## Agent-level hardening requirements

### Supervisor prompt hardening

Add hard rules:

- must choose exactly one of `TOOL_CALL | AGENT_CALL | FINALIZE`
- must never invent tool/agent names
- must include confidence and missing evidence rationale
- must prefer tool calls when unknowns are non-empty
- must block FINALIZE if evidence coverage is below threshold
- must output a machine-parseable `decisionChecklist`

Recommended additions:

- `decisionChecklist.evidenceSufficient` (boolean)
- `decisionChecklist.citationCoverageSufficient` (boolean)
- `decisionChecklist.qualityGatePass` (boolean)
- `decisionChecklist.policySafe` (boolean)

If any is false, FINALIZE is forbidden.

### Clarifier prompt hardening

Clarifier should not only list questions. It should classify ambiguity:

- input ambiguity
- objective ambiguity
- audience ambiguity
- evidence ambiguity

And provide `nextBestTool` suggestions tied to your knowledge tools.

### Insight prompt hardening

Require every insight to include:

- supporting chunk/document references
- confidence per insight
- contradiction flags

No ungrounded insight should be allowed in final plan memory.

### Strategy prompt hardening

Force strategy claims to be evidence-backed:

- each pillar must cite evidence IDs
- each opportunity/risk must cite at least one evidence reference
- if missing, output should mark `needsRetrieval=true`

### Planner prompt hardening

Current planner asks for citation chunk IDs; strengthen by adding:

- novelty checks against prior items
- audience-intent linkage per item
- evidence provenance requirement per item
- "do not fabricate citations" rule

### Critic prompt hardening

Require critic to score each item against gates:

- support quality
- uniqueness
- audience relevance
- execution clarity

Critic must return explicit `rejectionReasons` for any weak item.

### Reflection prompt hardening

Reflection should decide next action from fixed enum tied to runtime:

- `retrieve_more`
- `clarify`
- `revise_strategy`
- `replan_items`
- `finalize`

Also include "why not finalize" reasons when not finalizing.

## Tool-calling prompt contract (critical)

Production systems converge on this pattern:

1. First retrieve evidence
2. Then inspect context
3. Then synthesize
4. Then gap-check
5. Then decide if enough to finalize

For your tools, encode this canonical chain:

- `queryPlanKnowledgeTool` -> `getDocumentByIdTool` / `getChunkContextTool`
- `summarizeSourceTool` / `extractStructuredFactsTool`
- `findCoverageGapsTool`
- then agent decision

Prompt-level rules:

- never call summarization/fact extraction without known source IDs
- never finalize if `findCoverageGapsTool` returns missing required themes
- never cite chunk IDs that were not retrieved in the current run memory

## Evidence-grounding policy text to add

Add a reusable block to all relevant prompts:

- "Every claim must be supported by at least one retrieved chunk or document ID."
- "If support is unavailable, say insufficient evidence and request retrieval."
- "Do not infer facts not present in retrieved evidence."
- "If two sources conflict, report conflict explicitly and lower confidence."

## Confidence calibration policy

Require confidence to be derived from measurable indicators:

- source count
- source diversity (notes/links/files)
- citation density
- contradiction count
- unresolved gaps count

Simple calibration:

- **high**: no major gaps, no unresolved contradictions, citations complete
- **medium**: minor gaps or low source diversity
- **low**: critical missing themes, weak citations, or conflicting evidence

When confidence is low, prompt must force tool-based follow-up.

## Strict JSON discipline

Adopt explicit output contract language in each prompt:

- "Output exactly one JSON object."
- "No markdown, no prose, no code fences."
- "Keys must match schema exactly."
- "If uncertain, still return valid JSON with explicit uncertainty fields."

Add a repair instruction to all prompts:

- "If previous response failed schema validation, return corrected JSON only."

## Anti-hallucination and refusal policy

Add explicit refusal behaviors:

- unknown tool -> return policy-safe alternate action
- unknown doc/chunk IDs -> request retrieval instead of guessing
- out-of-scope user asks -> return constrained safe response

This should align with runtime `assertActionAllowed`.

## Stop conditions and loop discipline

Add prompt constraints to prevent shallow loops:

- max repeated same-tool call count without new evidence
- if no new evidence after N retrieval attempts, escalate to clarifier
- if quality gate fails after critic pass, require targeted gap retrieval before retry

## Prompt versioning and governance

Introduce these metadata fields per prompt:

- `prompt_id`
- `prompt_version`
- `last_updated`
- `owner`
- `change_reason`

Store this in prompt comments and audit records to support regressions and A/B.

## Recommended concrete updates for your current files

### `backend/src/modules/contentPlanning/contentPlanning.prompts.ts`

Add:

- a shared `EVIDENCE_POLICY_BLOCK`
- a shared `JSON_OUTPUT_BLOCK`
- a shared `TOOL_ROUTING_POLICY_BLOCK`
- stronger per-agent quality gate language

### `backend/src/modules/contentPlanning/contentPlanning.agents.ts`

Ensure:

- supervisor receives and reasons over coverage metrics
- retry/repair for invalid JSON is standardized for all agents
- finalization checks include explicit evidence sufficiency gates

### `backend/src/modules/contentPlanning/contentPlanning.knowledgeTools.ts`

Align tool descriptions with prompt language so model intent and tool contracts match exactly.

## Suggested "drop-in" policy blocks

You can reuse these exact blocks in prompts with minor tuning:

### Shared evidence policy block

"You must ground every non-trivial claim in retrieved evidence.  
For each claim, provide supporting `chunkId` or `documentId`.  
If evidence is insufficient, do not guess. Request retrieval with a concrete tool action."

### Shared tool policy block

"You may only use tools listed in `allowedActions.tools`.  
Never invent tool names.  
When confidence is low or unknowns remain, prioritize tool calls over finalization."

### Shared finalize gate block

"You may choose `FINALIZE` only if all are true:  
1) required themes are covered,  
2) citation coverage is sufficient,  
3) no unresolved high-impact contradictions,  
4) policy and quality checks pass."

### Shared JSON compliance block

"Return exactly one JSON object matching the required schema.  
No markdown, no commentary, no extra keys."

## Evaluation upgrades for prompt quality

Add prompt-specific eval scenarios:

1. sparse evidence
2. contradictory evidence
3. noisy/irrelevant evidence
4. tempting hallucination scenario (missing data but user asks for certainty)
5. tool misuse scenario (invalid tool names in context)

Track:

- schema validity rate
- grounded citation rate
- unsupported claim rate
- finalization-with-gap rate
- tool-call efficiency (useful calls / total calls)

## Practical rollout plan

1. Add shared policy blocks in prompt file
2. Upgrade supervisor + planner + critic prompts first
3. Run regression dataset and compare quality metrics
4. Tune only one variable at a time (prompt block changes)
5. Lock prompt versions and audit IDs once improved

## Bottom line

To become truly agentic in production, your prompts must shift from "describe tasks" to "enforce operating protocol."  
The strongest systems combine:

- strict prompt contracts
- strict tool schemas
- strict runtime policy checks
- strict evaluation loops

You already have most runtime scaffolding. The next quality jump will come from stronger decision, grounding, and failure-handling prompt policies.
