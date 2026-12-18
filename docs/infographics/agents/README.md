# Infographics AI Agents — Documentation

| File | Use |
|------|-----|
| [AGENT1_CONTENT_STRATEGIST_PROMPT.md](./AGENT1_CONTENT_STRATEGIST_PROMPT.md) | System prompt for Agent 1 (load as single system string) |
| [AGENT2_LAYOUT_COMPILER_PROMPT.md](./AGENT2_LAYOUT_COMPILER_PROMPT.md) | System prompt for Agent 2 (load as single system string) |
| [INFOGRAPHICS_AGENT_IMPLEMENTATION_GUIDE.md](./INFOGRAPHICS_AGENT_IMPLEMENTATION_GUIDE.md) | Engineering: orchestrator, tools, grid, API, phases |
| `inforgraphics_backend/src/modules/agents/contentStrategist/` | **Agent 1 implementation** (LangChain ReAct) |

**Prompt structure:** Both agent prompts follow the modular system-prompt pattern in [good prompt_writing techniques.txt](../../../good%20prompt_writing%20techniques.txt) — Role, Goals, Reasoning, Output format, Tools, Safety, Style, Memory, Examples.

**Source thinking:** [Inforgraphics agentic_behavior.txt](../../Inforgraphics%20agentic_behavior.txt) (workflow and design rules preserved in §3 and examples).

**Architecture summary:** [INFOGRAPHICS_AI_AGENT_PLAN.md](../../../INFOGRAPHICS_AI_AGENT_PLAN.md).
